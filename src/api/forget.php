<?php
// POST {"csrf": "..."}: deletes the signed-in account's votes and record, then signs out.
// Rankings it submitted stay listed (they are public sites); ask a moderator to remove them.
require __DIR__ . '/_lib.php';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(405, ['error' => 'method', 'message' => 'Use POST.']);
if (!enabled()) json_out(503, ['error' => 'closed', 'message' => 'Sign-in is not open.']);
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== origin()) json_out(403, ['error' => 'origin', 'message' => 'Only from this site.']);
start_session();
$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$u = current_user();
if (!$u) json_out(401, ['error' => 'signin', 'message' => 'Sign in first.']);
if (!hash_equals($_SESSION['csrf'], (string) ($in['csrf'] ?? ''))) json_out(403, ['error' => 'csrf', 'message' => 'Reload the page and try again.']);
$db = db();
$db->beginTransaction();
foreach (['DELETE FROM votes WHERE user_id = ?', 'DELETE FROM events WHERE user_id = ?', 'UPDATE reports SET user_id = NULL WHERE user_id = ?', 'DELETE FROM users WHERE id = ?'] as $q) $db->prepare($q)->execute([$u['id']]);
$db->commit();
write_lists();
$_SESSION = [];
session_destroy();
json_out(200, ['ok' => true, 'message' => 'Your votes and account record were deleted.']);
