<?php
// POST {"ranking": "<slug>", "value": 1 | -1 | 0, "csrf": "..."}: 0 withdraws the vote.
require __DIR__ . '/_lib.php';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(405, ['error' => 'method', 'message' => 'Use POST.']);
if (!enabled()) json_out(503, ['error' => 'closed', 'message' => 'Voting is not open yet.']);
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== origin()) json_out(403, ['error' => 'origin', 'message' => 'Votes are only taken from this site.']);
start_session();
$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$u = current_user();
if (!$u) json_out(401, ['error' => 'signin', 'message' => 'Sign in with GitHub to vote.']);
if (!hash_equals($_SESSION['csrf'], (string) ($in['csrf'] ?? ''))) json_out(403, ['error' => 'csrf', 'message' => 'Reload the page and try again.']);
$slug = (string) ($in['ranking'] ?? '');
$value = $in['value'] ?? null;
if (!in_array($value, [1, -1, 0], true)) json_out(400, ['error' => 'value', 'message' => 'A vote is up, down or withdrawn.']);
$known = rankings();
if (!array_key_exists($slug, $known)) json_out(404, ['error' => 'ranking', 'message' => 'Unknown ranking.']);
if (in_array(strtolower($u['login']), $known[$slug], true)) json_out(403, ['error' => 'own', 'message' => 'You cannot vote on your own ranking.']);
if (strtotime($u['created_at']) > time() - MIN_ACCOUNT_DAYS * 86400) json_out(403, ['error' => 'new_account', 'message' => 'GitHub accounts younger than ' . MIN_ACCOUNT_DAYS . ' days cannot vote yet.']);
$db = db();
$now = time();
$s = $db->prepare('SELECT COUNT(*) FROM events WHERE user_id = ? AND at > ?');
$s->execute([$u['id'], $now - 3600]);
if ((int) $s->fetchColumn() >= MAX_VOTES_PER_HOUR) json_out(429, ['error' => 'rate', 'message' => 'Too many votes in the last hour. Try again later.']);

$db->beginTransaction();
if ($value === 0) {
  $db->prepare('DELETE FROM votes WHERE user_id = ? AND ranking = ?')->execute([$u['id'], $slug]);
} else {
  $db->prepare('INSERT INTO votes (user_id, ranking, value, at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, ranking) DO UPDATE SET value = excluded.value, at = excluded.at')->execute([$u['id'], $slug, $value, $now]);
}
// Where votes come from, kept only as a salted hash, to spot campaigns.
$salt = config()['salt'] ?? hash('sha256', (string) filemtime(__FILE__));
$db->prepare('INSERT INTO events (user_id, ranking, value, at, origin) VALUES (?, ?, ?, ?, ?)')->execute([$u['id'], $slug, $value, $now, substr(hash('sha256', $salt . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 16)]);
$db->commit();

$s = $db->prepare('SELECT COUNT(*) FROM events WHERE ranking = ? AND at > ?');
$s->execute([$slug, $now - 3600]);
if ((int) $s->fetchColumn() === SPIKE_PER_HOUR) error_log(gmdate('c') . " spike: $slug got " . SPIKE_PER_HOUR . " votes in an hour\n", 3, priv_dir() . '/spikes.log');

write_lists();
json_out(200, ['ranking' => $slug, 'value' => $value, 'totals' => totals([$slug])[$slug]]);
