<?php
// POST {"url": "https://…", "csrf": "…"}: lists a ranking on the site.
// The person signed in must own it: the site is on <their login>.github.io, or
// its ranking.json names their GitHub account (author.github).
require __DIR__ . '/_lib.php';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(405, ['error' => 'method', 'message' => 'Use POST.']);
if (!enabled()) json_out(503, ['error' => 'closed', 'message' => 'Submissions are not open yet.']);
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== origin()) json_out(403, ['error' => 'origin', 'message' => 'Submissions are only taken from this site.']);
start_session();
$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$u = current_user();
if (!$u) json_out(401, ['error' => 'signin', 'message' => 'Sign in with GitHub to submit a ranking.']);
if (!hash_equals($_SESSION['csrf'], (string) ($in['csrf'] ?? ''))) json_out(403, ['error' => 'csrf', 'message' => 'Reload the page and try again.']);
if (strtotime($u['created_at']) > time() - MIN_ACCOUNT_DAYS * 86400) json_out(403, ['error' => 'new_account', 'message' => 'GitHub accounts younger than ' . MIN_ACCOUNT_DAYS . ' days cannot submit yet.']);
$db = db();
$s = $db->prepare('SELECT COUNT(*) FROM submissions WHERE user_id = ? AND at > ?');
$s->execute([$u['id'], time() - 86400]);
if ((int) $s->fetchColumn() >= MAX_SUBMISSIONS_PER_DAY) json_out(429, ['error' => 'rate', 'message' => 'Too many submissions today. Try again tomorrow.']);

$base = normalize_site((string) ($in['url'] ?? ''));
if (!$base) json_out(400, ['error' => 'url', 'message' => 'Give the https address of your ranking site, for example https://you.github.io/my-ai-tests/']);
$slug = slug_of($base);
if (in_array($slug, hidden_slugs(), true)) json_out(403, ['error' => 'hidden', 'message' => 'This ranking was removed by a moderator and cannot be listed again.']);
if (array_key_exists($slug, rankings())) json_out(409, ['error' => 'listed', 'message' => 'This ranking is already listed.', 'page' => "/r/$slug/"]);

$got = fetch_ranking($base);
if (isset($got['error'])) json_out(422, ['error' => 'fetch', 'message' => $got['error']]);
$r = $got['ranking'];
if (($r['spec'] ?? '') !== 'ranking/0.1') json_out(422, ['error' => 'spec', 'message' => 'This ranking.json is not in the ranking/0.1 format. Build the site with my-ai-leaderboard.']);
if (!empty($r['example_data'])) json_out(422, ['error' => 'example', 'message' => 'This ranking still has the template’s example data. Run "npm run clear-examples", add your own results, publish, and submit again.']);
if (empty($r['contenders']) || empty($r['tests'])) json_out(422, ['error' => 'empty', 'message' => 'This ranking has no results yet.']);

$login = strtolower($u['login']);
$host = parse_url($base, PHP_URL_HOST);
$author = strtolower(ltrim((string) ($r['author']['github'] ?? ''), '@'));
if ($host !== "$login.github.io" && $author !== $login) {
  json_out(403, ['error' => 'owner', 'message' => "We could not confirm this ranking is yours. Publish it on $login.github.io, or set author.github to \"$login\" in ranking.yaml and publish again."]);
}

$db->prepare("INSERT INTO submissions (slug, url, user_id, login, at, status) VALUES (?, ?, ?, ?, ?, 'listed') ON CONFLICT (slug) DO UPDATE SET url = excluded.url, user_id = excluded.user_id, login = excluded.login, at = excluded.at, status = 'listed'")
  ->execute([$slug, $base, $u['id'], $u['login'], time()]);
write_community();
notify('New ranking listed', "{$u['login']} listed $base\n" . origin() . "/r/$slug/ (in a few minutes)\nModerate: " . origin() . '/api/admin.php');
json_out(200, ['ok' => true, 'slug' => $slug, 'title' => (string) ($r['title'] ?? $base), 'page' => "/r/$slug/", 'message' => 'Listed. Its page appears within a few minutes.']);
