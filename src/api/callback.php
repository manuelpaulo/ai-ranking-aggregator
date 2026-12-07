<?php
// GitHub sends the visitor back here. The access token is used once to read
// the public profile (id, login, account age) and then dropped.
require __DIR__ . '/_lib.php';
if (!enabled()) { header('location: /'); exit; }
start_session();
$fail = function (string $why): never {
  http_response_code(400);
  header('content-type: text/plain; charset=utf-8');
  echo "Sign-in failed: $why\nGo back to https://airankingaggregator.com/ and try again.\n";
  exit;
};
if (empty($_GET['state']) || empty($_SESSION['state']) || !hash_equals($_SESSION['state'], (string) $_GET['state'])) $fail('the request expired.');
unset($_SESSION['state']);
if (empty($_GET['code'])) $fail('GitHub did not confirm the sign-in.');
$post = function (string $url, array $fields): ?array {
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query($fields), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_HTTPHEADER => ['accept: application/json', 'user-agent: airankingaggregator.com']]);
  $r = curl_exec($ch);
  return is_string($r) ? json_decode($r, true) : null;
};
$get = function (string $url, string $token): ?array {
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_HTTPHEADER => ['accept: application/vnd.github+json', 'authorization: Bearer ' . $token, 'user-agent: airankingaggregator.com']]);
  $r = curl_exec($ch);
  return is_string($r) ? json_decode($r, true) : null;
};
$tok = $post('https://github.com/login/oauth/access_token', ['client_id' => config()['client_id'], 'client_secret' => config()['client_secret'], 'code' => (string) $_GET['code'], 'redirect_uri' => origin() . '/api/callback.php']);
if (empty($tok['access_token'])) $fail('GitHub did not accept the sign-in.');
$me = $get('https://api.github.com/user', $tok['access_token']);
if (empty($me['id']) || empty($me['login']) || empty($me['created_at'])) $fail('could not read your GitHub profile.');
db()->prepare('INSERT INTO users (id, login, created_at, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET login = excluded.login, seen_at = excluded.seen_at')->execute([(int) $me['id'], (string) $me['login'], (string) $me['created_at'], gmdate('c')]);
session_regenerate_id(true);
$_SESSION['uid'] = (int) $me['id'];
header('location: ' . safe_return($_SESSION['return'] ?? '/'));
