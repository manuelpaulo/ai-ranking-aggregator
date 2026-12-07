<?php
// Community votes on rankings (not on models: votes never touch the scales).
// One vote per GitHub account per ranking: +1, -1, or withdrawn. Totals are
// only shown to people who have voted on that ranking. The Trending and Top
// orders (no per-ranking counts) and the community totals are written to
// /votes/lists.json after every vote.
//
// Settings and data live outside the web root, in ../../private:
//   oauth.json    {"client_id": "...", "client_secret": "..."}  (written by the owner)
//   votes.sqlite  created here
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const MIN_ACCOUNT_DAYS = 30;   // younger GitHub accounts cannot vote
const MAX_VOTES_PER_HOUR = 30; // per account
const SPIKE_PER_HOUR = 40;     // votes on one ranking in an hour that get logged for a look
const TRENDING_DAYS = 7;
const TRENDING_HALF_LIFE_H = 48;

function priv_dir(): string { return getenv('AGG_PRIVATE') ?: dirname(__DIR__, 2) . '/private'; }
function web_root(): string { return dirname(__DIR__); }

function config(): array {
  static $c = null;
  if ($c !== null) return $c;
  $f = priv_dir() . '/oauth.json';
  $c = is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
  return $c;
}
/** Local testing only: a fake sign-in, allowed when the settings ask for it and the request comes from this machine. */
function dev_login(): bool {
  return !empty(config()['dev_login']) && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
}
function enabled(): bool { return (!empty(config()['client_id']) && !empty(config()['client_secret'])) || dev_login(); }
function https(): bool { return ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' || ($_SERVER['SERVER_PORT'] ?? '') === '443'; }
function origin(): string { return (https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'airankingaggregator.com'); }

function start_session(): void {
  session_name('agg');
  session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 30, 'path' => '/api/', 'secure' => https(), 'httponly' => true, 'samesite' => 'Lax']);
  ini_set('session.gc_maxlifetime', (string) (60 * 60 * 24 * 30));
  session_start();
  if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

function db(): PDO {
  static $db = null;
  if ($db) return $db;
  $db = new PDO('sqlite:' . priv_dir() . '/votes.sqlite');
  $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
  $db->exec('PRAGMA busy_timeout = 3000');
  $db->exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, login TEXT NOT NULL, created_at TEXT NOT NULL, seen_at TEXT NOT NULL)');
  $db->exec('CREATE TABLE IF NOT EXISTS votes (user_id INTEGER NOT NULL, ranking TEXT NOT NULL, value INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, ranking))');
  $db->exec('CREATE TABLE IF NOT EXISTS events (user_id INTEGER NOT NULL, ranking TEXT NOT NULL, value INTEGER NOT NULL, at INTEGER NOT NULL, origin TEXT NOT NULL)');
  $db->exec('CREATE INDEX IF NOT EXISTS events_at ON events (at)');
  return $db;
}

function json_out(int $status, array $body): never {
  http_response_code($status);
  header('content-type: application/json; charset=utf-8');
  header('cache-control: no-store');
  header('x-content-type-options: nosniff');
  echo json_encode($body, JSON_UNESCAPED_SLASHES);
  exit;
}

/** Rankings this site lists, from the last build: slug => GitHub accounts that own it. */
function rankings(): array {
  $f = web_root() . '/data/rankings.json';
  $out = [];
  foreach (is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [] as $r) {
    if (isset($r['slug'])) $out[$r['slug']] = array_map('strtolower', $r['owners'] ?? []);
  }
  return $out;
}

function current_user(): ?array {
  if (empty($_SESSION['uid'])) return null;
  $s = db()->prepare('SELECT id, login, created_at FROM users WHERE id = ?');
  $s->execute([$_SESSION['uid']]);
  return $s->fetch() ?: null;
}

/** Up and down totals for the given rankings. */
function totals(array $slugs): array {
  if (!$slugs) return [];
  $in = implode(',', array_fill(0, count($slugs), '?'));
  $s = db()->prepare("SELECT ranking, SUM(value > 0) AS up, SUM(value < 0) AS down FROM votes WHERE ranking IN ($in) GROUP BY ranking");
  $s->execute(array_values($slugs));
  $out = [];
  foreach ($s as $r) $out[$r['ranking']] = ['up' => (int) $r['up'], 'down' => (int) $r['down']];
  foreach ($slugs as $k) $out[$k] ??= ['up' => 0, 'down' => 0];
  return $out;
}

/** Lower bound of the 95% Wilson interval of the share of up votes. */
function wilson_lo(int $up, int $n): float {
  if ($n === 0) return 0.0;
  $z = 1.96; $p = $up / $n;
  return ($p + $z * $z / (2 * $n) - $z * sqrt(($p * (1 - $p) + $z * $z / (4 * $n)) / $n)) / (1 + $z * $z / $n);
}

/** Recomputes Trending and Top and writes their order (no counts) for the pages. */
function write_lists(): array {
  $now = time();
  $top = [];
  foreach (db()->query('SELECT ranking, SUM(value > 0) AS up, COUNT(*) AS n FROM votes GROUP BY ranking') as $r) {
    $top[] = ['slug' => $r['ranking'], 'lo' => wilson_lo((int) $r['up'], (int) $r['n']), 'n' => (int) $r['n']];
  }
  usort($top, fn($a, $b) => [$b['lo'], $b['n'], $a['slug']] <=> [$a['lo'], $a['n'], $b['slug']]);
  $trend = [];
  $s = db()->prepare('SELECT ranking, value, at FROM votes WHERE at >= ?');
  $s->execute([$now - TRENDING_DAYS * 86400]);
  foreach ($s as $r) {
    $trend[$r['ranking']] = ($trend[$r['ranking']] ?? 0) + (int) $r['value'] * 0.5 ** (($now - (int) $r['at']) / 3600 / TRENDING_HALF_LIFE_H);
  }
  $trend = array_filter($trend, fn($v) => $v > 0);
  arsort($trend);
  $lists = [
    'updated' => gmdate('Y-m-d\TH:i:s\Z', $now),
    'top' => array_values(array_map(fn($r) => $r['slug'], array_filter($top, fn($r) => $r['lo'] > 0))),
    'trending' => array_keys($trend),
    // Community totals only: per-ranking counts stay hidden until you vote.
    'voters' => (int) db()->query('SELECT COUNT(DISTINCT user_id) FROM votes')->fetchColumn(),
    'votes' => (int) db()->query('SELECT COUNT(*) FROM votes')->fetchColumn(),
  ];
  $dir = web_root() . '/votes';
  if (!is_dir($dir)) mkdir($dir, 0755);
  $tmp = "$dir/.lists." . getmypid();
  file_put_contents($tmp, json_encode($lists, JSON_UNESCAPED_SLASHES) . "\n");
  chmod($tmp, 0644);
  rename($tmp, "$dir/lists.json");
  return $lists;
}

/** A local path to return to after signing in: only this site, never another host. */
function safe_return(?string $p): string {
  return is_string($p) && preg_match('#^/(?!/)[A-Za-z0-9/_\-.\#]*$#', $p) ? $p : '/';
}
