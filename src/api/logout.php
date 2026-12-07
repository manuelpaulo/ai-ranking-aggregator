<?php
require __DIR__ . '/_lib.php';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_out(405, ['error' => 'method']);
if (enabled()) {
  start_session();
  $in = json_decode((string) file_get_contents('php://input'), true) ?: [];
  if (!hash_equals($_SESSION['csrf'], (string) ($in['csrf'] ?? ''))) json_out(403, ['error' => 'csrf']);
  $_SESSION = [];
  session_destroy();
}
json_out(200, ['ok' => true]);
