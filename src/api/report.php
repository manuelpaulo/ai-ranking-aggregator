<?php
// POST {"ranking": "<slug>", "reason": "...", "details": "...", "contact": "", "website": ""}
// Anyone can report, signed in or not. "website" is a trap field: people leave it empty.
require __DIR__ . '/_lib.php';
const REASONS = ['illegal', 'minors', 'sexual', 'hate', 'violence', 'personal_data', 'copyright', 'malware', 'misleading', 'spam', 'other'];
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(405, ['error' => 'method', 'message' => 'Use POST.']);
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== origin()) json_out(403, ['error' => 'origin', 'message' => 'Reports are only taken from this site.']);
$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
if (!empty($in['website'])) json_out(200, ['ok' => true]);
$slug = (string) ($in['ranking'] ?? '');
$reason = (string) ($in['reason'] ?? '');
$details = trim(mb_substr((string) ($in['details'] ?? ''), 0, 4000));
$contact = trim(mb_substr((string) ($in['contact'] ?? ''), 0, 200));
if (!in_array($reason, REASONS, true)) json_out(400, ['error' => 'reason', 'message' => 'Pick a reason.']);
if (mb_strlen($details) < 10) json_out(400, ['error' => 'details', 'message' => 'Tell us what is wrong and where (at least a sentence).']);
$known = rankings();
if ($slug !== 'site' && !array_key_exists($slug, $known)) json_out(404, ['error' => 'ranking', 'message' => 'Unknown ranking.']);
$db = db();
$o = origin_hash();
$s = $db->prepare('SELECT COUNT(*) FROM reports WHERE origin = ? AND at > ?');
$s->execute([$o, time() - 3600]);
if ((int) $s->fetchColumn() >= MAX_REPORTS_PER_HOUR) json_out(429, ['error' => 'rate', 'message' => 'Too many reports in the last hour. Try again later.']);
$uid = null;
if (enabled() && isset($_COOKIE['agg'])) { start_session(); $uid = current_user()['id'] ?? null; }
$db->prepare('INSERT INTO reports (ranking, reason, details, contact, user_id, origin, at) VALUES (?, ?, ?, ?, ?, ?, ?)')->execute([$slug, $reason, $details, $contact, $uid, $o, time()]);
notify("Report: $reason on $slug", "$details\n\nContact: " . ($contact ?: '(none)') . "\nPage: " . origin() . "/r/$slug/\nModerate: " . origin() . '/api/admin.php');
json_out(200, ['ok' => true, 'message' => 'Thank you. A moderator will look at it.']);
