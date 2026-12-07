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
  $db->exec('CREATE TABLE IF NOT EXISTS submissions (slug TEXT PRIMARY KEY, url TEXT NOT NULL, user_id INTEGER NOT NULL, login TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL)');
  $db->exec('CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, ranking TEXT NOT NULL, reason TEXT NOT NULL, details TEXT NOT NULL, contact TEXT NOT NULL, user_id INTEGER, origin TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT \'open\')');
  $db->exec('CREATE TABLE IF NOT EXISTS moderation (slug TEXT PRIMARY KEY, hidden INTEGER NOT NULL, note TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL)');
  backup_daily($db);
  return $db;
}

/** One copy of the database a day in private/backups, the last 14 kept; network origins older than 90 days are forgotten. */
function backup_daily(PDO $db): void {
  $dir = priv_dir() . '/backups';
  $file = "$dir/votes-" . gmdate('Y-m-d') . '.sqlite';
  if (is_file($file)) return;
  if (!is_dir($dir)) @mkdir($dir, 0700);
  try {
    $db->exec("UPDATE events SET origin = '' WHERE at < " . (time() - 90 * 86400));
    $db->exec('DELETE FROM reports WHERE at < ' . (time() - 365 * 86400));
    $db->exec('VACUUM INTO ' . $db->quote($file));
    $old = glob("$dir/votes-*.sqlite") ?: [];
    sort($old);
    foreach (array_slice($old, 0, max(0, count($old) - 14)) as $f) @unlink($f);
  } catch (Throwable $e) { error_log('backup failed: ' . $e->getMessage()); }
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

// ---- Community: submitted rankings, reports, moderation ----------------------
// Public files written here, read by the hourly build and by the pages:
//   /community/listed.json      rankings people submitted (url, slug, who, when)
//   /community/moderation.json  slugs hidden by a moderator (no reasons, no names)
//   /community/rebuild          touched when the build should run soon (deploy.sh looks every 5 minutes)

const MAX_SUBMISSIONS_PER_DAY = 10;
const MAX_REPORTS_PER_HOUR = 5;   // per network origin (salted hash)
const MAX_RANKING_BYTES = 8_000_000;

function community_dir(): string {
  $d = web_root() . '/community';
  if (!is_dir($d)) mkdir($d, 0755);
  return $d;
}
function write_public(string $name, array $body): void {
  $d = community_dir();
  $tmp = "$d/.$name." . getmypid();
  file_put_contents($tmp, json_encode($body, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n");
  chmod($tmp, 0644);
  rename($tmp, "$d/$name");
}
function request_rebuild(): void { touch(community_dir() . '/rebuild'); @chmod(community_dir() . '/rebuild', 0644); }

/** Same as slugOf in src/fetch.ts: "https://someone.github.io/pelican/" → "someone-github-io-pelican". */
function slug_of(string $base): string {
  $p = parse_url($base);
  $raw = strtolower(($p['host'] ?? '') . (isset($p['port']) ? ':' . $p['port'] : '') . ($p['path'] ?? '/'));
  return substr(trim(preg_replace('/[^a-z0-9]+/', '-', $raw), '-'), 0, 80);
}

/** The site's base URL (https, trailing slash), or null. Accepts the page address or its ranking.json. */
function normalize_site(string $url): ?string {
  $url = trim($url);
  if (!preg_match('#^https://#i', $url)) return null;
  $p = parse_url($url);
  if (!$p || empty($p['host']) || isset($p['user']) || isset($p['pass']) || (isset($p['port']) && $p['port'] !== 443)) return null;
  $host = strtolower($p['host']);
  if (filter_var($host, FILTER_VALIDATE_IP) || !str_contains($host, '.')) return null;
  $path = preg_replace('#(ranking\.json|index\.html)$#', '', $p['path'] ?? '/');
  $path = rtrim($path, '/') . '/';
  return "https://$host$path";
}

/** Public IPv4/IPv6 addresses of a host; empty if any of them is private or reserved (no requests into our own network). */
function public_ips(string $host): array {
  $ips = [];
  foreach (dns_get_record($host, DNS_A | DNS_AAAA) ?: [] as $r) $ips[] = $r['ip'] ?? $r['ipv6'] ?? null;
  $ips = array_values(array_filter($ips));
  foreach ($ips as $ip) if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return [];
  return $ips;
}

/** Downloads <base>ranking.json: https only, no redirects, pinned to a checked public address, size and time limits. */
function fetch_ranking(string $base): array {
  $host = parse_url($base, PHP_URL_HOST);
  $ips = public_ips($host);
  if (!$ips) return ['error' => 'That address does not lead to a public website.'];
  $buf = '';
  $ip = $ips[0];
  $ch = curl_init($base . 'ranking.json');
  curl_setopt_array($ch, [
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_RESOLVE => ["$host:443:" . (str_contains($ip, ':') ? "[$ip]" : $ip)], CURLOPT_USERAGENT => 'airankingaggregator.com (submission check)',
    CURLOPT_HTTPHEADER => ['Accept: application/json'],
    CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$buf) { $buf .= $chunk; return strlen($buf) > MAX_RANKING_BYTES ? 0 : strlen($chunk); },
  ]);
  curl_exec($ch);
  $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_errno($ch);
  curl_close($ch);
  if (strlen($buf) > MAX_RANKING_BYTES) return ['error' => 'ranking.json is too large.'];
  if ($status >= 300 && $status < 400) return ['error' => 'The address redirects. Give the final address of the site (open it in a browser and copy it from there).'];
  if ($err || $status !== 200) return ['error' => "No ranking.json at {$base}ranking.json" . ($status ? " (HTTP $status)" : '') . '. Is the site published, and is this its address?'];
  $j = json_decode($buf, true);
  if (!is_array($j)) return ['error' => 'ranking.json is not valid JSON.'];
  return ['ranking' => $j];
}

/** Rankings people submitted (newest first) and slugs hidden by moderation. */
function listed(): array {
  return db()->query("SELECT url, slug, login, at FROM submissions WHERE status = 'listed' ORDER BY at DESC")->fetchAll();
}
function hidden_slugs(): array {
  return array_column(db()->query("SELECT slug FROM moderation WHERE hidden = 1 ORDER BY slug")->fetchAll(), 'slug');
}
function write_community(): void {
  write_public('listed.json', ['updated' => gmdate('c'), 'rankings' => array_map(fn($r) => ['url' => $r['url'], 'slug' => $r['slug'], 'by' => $r['login'], 'added' => gmdate('c', (int) $r['at'])], listed())]);
  write_public('moderation.json', ['updated' => gmdate('c'), 'hidden' => hidden_slugs()]);
  request_rebuild();
}

function origin_hash(): string {
  $salt = config()['salt'] ?? hash('sha256', (string) filemtime(__FILE__));
  return substr(hash('sha256', $salt . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 16);
}

/** GitHub logins that may moderate: "admins" in oauth.json, or the site owner. */
function is_admin(?array $u): bool {
  $admins = array_map('strtolower', config()['admins'] ?? ['manuelpaulo']);
  return $u !== null && in_array(strtolower($u['login']), $admins, true);
}

/** Optional e-mail to the moderators ("notify_email" in oauth.json). */
function notify(string $subject, string $text): void {
  $to = config()['notify_email'] ?? '';
  if ($to && filter_var($to, FILTER_VALIDATE_EMAIL)) @mail($to, "[airankingaggregator] $subject", $text, 'From: noreply@airankingaggregator.com');
}
