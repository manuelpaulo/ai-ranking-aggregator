<?php
// Who is signed in, their votes, and the totals of the rankings they voted on.
require __DIR__ . '/_lib.php';
if (!enabled()) json_out(200, ['enabled' => false]);
start_session();
$u = current_user();
if (!$u) json_out(200, ['enabled' => true, 'user' => null]);
$s = db()->prepare('SELECT ranking, value FROM votes WHERE user_id = ?');
$s->execute([$u['id']]);
$votes = [];
foreach ($s as $r) $votes[$r['ranking']] = (int) $r['value'];
json_out(200, ['enabled' => true, 'user' => ['login' => $u['login']], 'csrf' => $_SESSION['csrf'], 'votes' => (object) $votes, 'totals' => (object) totals(array_keys($votes))]);
