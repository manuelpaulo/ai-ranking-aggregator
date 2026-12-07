<?php
// Moderation, for the GitHub accounts in "admins" (oauth.json; default: the site owner).
// GET: open reports, submitted rankings, hidden rankings. POST: hide, unhide, resolve.
// Hiding writes /community/moderation.json and asks for a rebuild: the pages go
// within minutes, and the ranking cannot be submitted again.
require __DIR__ . '/_lib.php';
header('cache-control: no-store');
header('x-robots-tag: noindex');
header("content-security-policy: default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
if (!enabled()) { http_response_code(503); exit('Sign-in is not set up.'); }
start_session();
$u = current_user();
if (!$u) { header('location: /api/login.php?return=' . rawurlencode('/api/admin.php')); exit; }
if (!is_admin($u)) { http_response_code(403); exit('Moderators only.'); }
$db = db();
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES);

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
  if (($_SERVER['HTTP_ORIGIN'] ?? '') !== origin() || !hash_equals($_SESSION['csrf'], (string) ($_POST['csrf'] ?? ''))) { http_response_code(403); exit('Reload the page and try again.'); }
  $slug = (string) ($_POST['slug'] ?? '');
  $note = mb_substr(trim((string) ($_POST['note'] ?? '')), 0, 500);
  switch ($_POST['action'] ?? '') {
    case 'hide':
      $db->prepare('INSERT INTO moderation (slug, hidden, note, by, at) VALUES (?, 1, ?, ?, ?) ON CONFLICT (slug) DO UPDATE SET hidden = 1, note = excluded.note, by = excluded.by, at = excluded.at')->execute([$slug, $note, $u['login'], time()]);
      $db->prepare("UPDATE submissions SET status = 'hidden' WHERE slug = ?")->execute([$slug]);
      $db->prepare("UPDATE reports SET status = 'resolved' WHERE ranking = ? AND status = 'open'")->execute([$slug]);
      write_community();
      break;
    case 'unhide':
      $db->prepare('UPDATE moderation SET hidden = 0, note = ?, by = ?, at = ? WHERE slug = ?')->execute([$note, $u['login'], time(), $slug]);
      $db->prepare("UPDATE submissions SET status = 'listed' WHERE slug = ?")->execute([$slug]);
      write_community();
      break;
    case 'resolve':
      $db->prepare("UPDATE reports SET status = 'resolved' WHERE id = ?")->execute([(int) ($_POST['id'] ?? 0)]);
      break;
  }
  header('location: /api/admin.php', true, 303);
  exit;
}

$csrf = $h($_SESSION['csrf']);
$form = fn(string $action, string $slug, string $label, string $extra = '') => "<form method=post><input type=hidden name=csrf value=\"$csrf\"><input type=hidden name=action value=\"$action\"><input type=hidden name=slug value=\"{$h($slug)}\">$extra<button>$label</button></form>";
$noteField = '<input name=note placeholder="Reason (kept private)" maxlength=500>';
$reports = $db->query("SELECT * FROM reports WHERE status = 'open' ORDER BY at DESC")->fetchAll();
$subs = $db->query('SELECT * FROM submissions ORDER BY at DESC LIMIT 200')->fetchAll();
$hidden = $db->query('SELECT * FROM moderation WHERE hidden = 1 ORDER BY at DESC')->fetchAll();
$when = fn($t) => gmdate('Y-m-d H:i', (int) $t) . ' UTC';
?><!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Moderation · AI Ranking Aggregator</title>
<link rel="stylesheet" href="/assets/site.css"><style>main.adm{display:block;max-width:64rem;margin:0 auto;padding:2rem 1rem 4rem}.adm h1{margin:0 0 .5rem}.adm h2{margin:2rem 0 .75rem}.adm table{width:100%;border-collapse:collapse;font-size:14px}.adm td,.adm th{border-bottom:1px solid var(--rule);padding:8px;text-align:left;vertical-align:top}.adm form{display:flex;gap:6px;flex-wrap:wrap}.adm input{font:inherit;padding:4px 6px}.adm button{font:inherit;padding:4px 10px;cursor:pointer}.adm .d{white-space:pre-wrap;max-width:28rem}.adm .m{color:var(--muted)}</style></head>
<body><main class="adm">
<p><a href="/">← Site</a> · signed in as <?= $h($u['login']) ?></p>
<h1>Moderation</h1>
<p class="m">Hiding removes a ranking’s pages within minutes and blocks it from being submitted again. The reason stays here, private.</p>

<h2>Open reports (<?= count($reports) ?>)</h2>
<?php if (!$reports): ?><p class="m">None.</p><?php else: ?>
<table><tr><th>When</th><th>Ranking</th><th>Reason</th><th>Details</th><th>Contact</th><th></th></tr>
<?php foreach ($reports as $r): ?><tr><td><?= $when($r['at']) ?></td><td><a href="/r/<?= $h($r['ranking']) ?>/"><?= $h($r['ranking']) ?></a></td><td><?= $h($r['reason']) ?></td><td class="d"><?= $h($r['details']) ?></td><td><?= $h($r['contact']) ?></td>
<td><?= $r['ranking'] !== 'site' ? $form('hide', $r['ranking'], 'Hide ranking', $noteField) : '' ?><form method=post><input type=hidden name=csrf value="<?= $csrf ?>"><input type=hidden name=action value=resolve><input type=hidden name=id value="<?= (int) $r['id'] ?>"><button>Dismiss</button></form></td></tr>
<?php endforeach ?></table><?php endif ?>

<h2>Submitted rankings</h2>
<?php if (!$subs): ?><p class="m">None yet.</p><?php else: ?>
<table><tr><th>When</th><th>Ranking</th><th>By</th><th>Status</th><th></th></tr>
<?php foreach ($subs as $s): ?><tr><td><?= $when($s['at']) ?></td><td><a href="<?= $h($s['url']) ?>" rel="noopener"><?= $h($s['url']) ?></a></td><td><a href="https://github.com/<?= $h($s['login']) ?>" rel="noopener"><?= $h($s['login']) ?></a></td><td><?= $h($s['status']) ?></td>
<td><?= $s['status'] === 'listed' ? $form('hide', $s['slug'], 'Hide', $noteField) : '' ?></td></tr>
<?php endforeach ?></table><?php endif ?>

<h2>Hidden</h2>
<?php if (!$hidden): ?><p class="m">None.</p><?php else: ?>
<table><tr><th>When</th><th>Ranking</th><th>By</th><th>Reason</th><th></th></tr>
<?php foreach ($hidden as $m): ?><tr><td><?= $when($m['at']) ?></td><td><?= $h($m['slug']) ?></td><td><?= $h($m['by']) ?></td><td class="d"><?= $h($m['note']) ?></td><td><?= $form('unhide', $m['slug'], 'Unhide', '<input type=hidden name=note value="">') ?></td></tr>
<?php endforeach ?></table><?php endif ?>
<h2>Hide any ranking</h2>
<form method=post><input type=hidden name=csrf value="<?= $csrf ?>"><input type=hidden name=action value=hide><input name=slug placeholder="slug, e.g. someone-github-io-tests" required size=36><?= $noteField ?><button>Hide</button></form>
</main></body></html>
