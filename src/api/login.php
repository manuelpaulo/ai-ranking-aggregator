<?php
// Starts "Sign in with GitHub". No scope is asked: only the public profile is read.
require __DIR__ . '/_lib.php';
if (!enabled()) { header('location: /'); exit; }
start_session();
$return = safe_return($_GET['return'] ?? '/');
if (dev_login() && isset($_GET['dev'])) {
  // Local testing: sign in as a made-up account (an old one, or a new one with ?dev=new-...).
  $login = preg_replace('/[^A-Za-z0-9-]/', '', (string) $_GET['dev']) ?: 'tester';
  $created = str_starts_with($login, 'new-') ? gmdate('c', time() - 86400) : '2015-01-01T00:00:00Z';
  $id = crc32($login);
  db()->prepare('INSERT INTO users (id, login, created_at, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET seen_at = excluded.seen_at')->execute([$id, $login, $created, gmdate('c')]);
  session_regenerate_id(true);
  $_SESSION['uid'] = $id;
  header('location: ' . $return);
  exit;
}
$_SESSION['state'] = bin2hex(random_bytes(16));
$_SESSION['return'] = $return;
header('location: https://github.com/login/oauth/authorize?' . http_build_query([
  'client_id' => config()['client_id'] ?? '',
  'redirect_uri' => origin() . '/api/callback.php',
  'state' => $_SESSION['state'],
  'allow_signup' => 'true',
]));
