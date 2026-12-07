<?php
// MCP server for AI agents: https://airankingaggregator.com/mcp
// Read-only, no sign-in, no state. Streamable HTTP transport with plain JSON
// responses (no SSE stream). It reads the same files the site publishes:
// data/aggregate.json (the scales) and data/rankings.json (the rankings read).
declare(strict_types=1);

final class RpcError extends Exception {
  public function __construct(int $code, string $message) { parent::__construct($message, $code); }
}

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SITE = 'https://airankingaggregator.com';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id');
header('X-Content-Type-Options: nosniff');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') { http_response_code(204); exit; }
if ($method === 'GET') {
  $accept = $_SERVER['HTTP_ACCEPT'] ?? '';
  if (str_contains($accept, 'text/html')) { page(); exit; }
  header('Allow: POST, OPTIONS');
  http_response_code(405);
  exit;
}
if ($method !== 'POST') { header('Allow: POST, OPTIONS'); http_response_code(405); exit; }

$raw = (string) file_get_contents('php://input', false, null, 0, 1_000_000);
$msg = json_decode($raw, true);
if (!is_array($msg)) reply(400, rpc_error(null, -32700, 'Parse error: send one JSON-RPC 2.0 message'));
if (array_is_list($msg)) reply(400, rpc_error(null, -32600, 'Batches are not supported: send one message per request'));
if (!isset($msg['id'])) { http_response_code(202); exit; } // a notification or a response: nothing to answer

$id = $msg['id'];
$params = is_array($msg['params'] ?? null) ? $msg['params'] : [];
try {
  $result = match ($msg['method'] ?? '') {
    'initialize' => initialize($params),
    'ping' => new stdClass(),
    'tools/list' => ['tools' => tools()],
    'tools/call' => call((string) ($params['name'] ?? ''), is_array($params['arguments'] ?? null) ? $params['arguments'] : []),
    default => throw new RpcError(-32601, 'Method not found: ' . (string) ($msg['method'] ?? '')),
  };
  reply(200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
} catch (RpcError $e) {
  reply(200, rpc_error($id, $e->getCode(), $e->getMessage()));
} catch (Throwable $e) {
  reply(200, rpc_error($id, -32603, 'Internal error'));
}

function reply(int $status, array $body): never {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
  exit;
}
function rpc_error($id, int $code, string $message): array {
  return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]];
}

function initialize(array $p): array {
  $asked = (string) ($p['protocolVersion'] ?? '');
  return [
    'protocolVersion' => in_array($asked, PROTOCOLS, true) ? $asked : PROTOCOLS[0],
    'capabilities' => ['tools' => ['listChanged' => false]],
    'serverInfo' => ['name' => 'airankingaggregator', 'title' => 'AI Ranking Aggregator', 'version' => '0.1.0'],
    'instructions' => 'Community AI model rankings ("vibe tests": SVG pictures, 3D scenes, games, music) put on shared scales. '
      . 'A scale is one test with the same prompt across rankings; scores are Bradley-Terry estimates (0-100) with a 95% interval, sorted by the lower bound. '
      . 'Always give the interval with a score, and say so when results are example data (example_data: true): those are not real models.',
  ];
}

function data(string $name): array { // the web root is the parent of api/
  static $cache = [];
  if (!isset($cache[$name])) {
    $f = dirname(__DIR__) . '/data/' . $name;
    $cache[$name] = is_file($f) ? (json_decode((string) file_get_contents($f), true) ?: []) : [];
  }
  return $cache[$name];
}

function tools(): array {
  $ro = ['readOnlyHint' => true, 'openWorldHint' => false];
  return [
    ['name' => 'list_scales', 'title' => 'List the scales',
      'description' => 'Every shared scale (one test, same prompt, across rankings): its key, title, category, how many rankings and comparisons feed it, and the current leader.',
      'inputSchema' => ['type' => 'object', 'properties' => ['category' => ['type' => 'string', 'description' => 'Only this category, e.g. svg, threejs, game']]],
      'annotations' => $ro],
    ['name' => 'get_scale', 'title' => 'Get one scale',
      'description' => 'The full ranking of models on one scale: rank, model id, score 0-100 with its 95% interval (lo, hi), number of comparisons and of rankings behind it.',
      'inputSchema' => ['type' => 'object', 'properties' => ['scale' => ['type' => 'string', 'description' => 'The scale key (canon/svg/pelican-bicycle@1) or its slug (svg-pelican-bicycle-1), from list_scales']], 'required' => ['scale']],
      'annotations' => $ro],
    ['name' => 'find_model', 'title' => 'Find a model',
      'description' => 'Where a model stands on every scale it appears on. Matches the models.dev id (anthropic/claude-fable-5-2) or part of the name.',
      'inputSchema' => ['type' => 'object', 'properties' => ['query' => ['type' => 'string', 'description' => 'Model id or part of its name']], 'required' => ['query']],
      'annotations' => $ro],
    ['name' => 'list_rankings', 'title' => 'List the rankings',
      'description' => 'The rankings people published (each one a site of its own): title, address, author, trust level, tests and whether it is example data.',
      'inputSchema' => ['type' => 'object', 'properties' => ['author' => ['type' => 'string', 'description' => 'Only rankings by this author, e.g. @user1.demo']]],
      'annotations' => $ro],
  ];
}

function call(string $name, array $a): array {
  $agg = data('aggregate.json');
  $example = !empty($agg['example_data']);
  $out = match ($name) {
    'list_scales' => list_scales($agg, (string) ($a['category'] ?? '')),
    'get_scale' => get_scale($agg, (string) ($a['scale'] ?? '')),
    'find_model' => find_model($agg, (string) ($a['query'] ?? '')),
    'list_rankings' => list_rankings($agg, (string) ($a['author'] ?? '')),
    default => throw new RpcError(-32602, 'Unknown tool: ' . $name),
  };
  if (isset($out['error'])) return ['isError' => true, 'content' => [['type' => 'text', 'text' => $out['error']]]];
  $out = ['example_data' => $example, 'generated_at' => $agg['generated_at'] ?? null] + $out;
  return ['content' => [['type' => 'text', 'text' => json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)]], 'structuredContent' => $out];
}

function scale_url(array $t): string { return SITE . '/t/' . $t['slug'] . '/'; }
function row(array $r): array {
  return ['rank' => $r['rank'], 'model' => $r['model'] ?? $r['key'], 'name' => $r['name'], 'variant' => $r['key'],
    'score' => round((float) $r['score'], 1), 'lo' => round((float) $r['lo'], 1), 'hi' => round((float) $r['hi'], 1),
    'comparisons' => $r['n'], 'rankings' => $r['rankings']];
}

function list_scales(array $agg, string $cat): array {
  $out = [];
  foreach ($agg['tests'] ?? [] as $t) {
    if ($cat !== '' && strcasecmp($t['category'] ?? '', $cat) !== 0) continue;
    $top = $t['rows'][0] ?? null;
    $out[] = ['key' => $t['key'], 'slug' => $t['slug'], 'title' => $t['title'], 'category' => $t['category'] ?? null,
      'rankings' => count($t['rankings'] ?? []), 'comparisons' => $t['pairs'] ?? 0, 'models' => count($t['rows'] ?? []),
      'leader' => $top ? row($top) : null, 'url' => scale_url($t)];
  }
  return ['scales' => $out];
}

function get_scale(array $agg, string $q): array {
  foreach ($agg['tests'] ?? [] as $t) {
    if ($q === $t['key'] || $q === $t['slug']) {
      return ['key' => $t['key'], 'title' => $t['title'], 'category' => $t['category'] ?? null, 'criterion' => $t['criterion'] ?? null,
        'rankings' => $t['rankings'] ?? [], 'comparisons' => $t['pairs'] ?? 0, 'url' => scale_url($t),
        'rows' => array_map('row', $t['rows'] ?? [])];
    }
  }
  return ['error' => "No scale \"$q\". Call list_scales for the keys."];
}

function find_model(array $agg, string $q): array {
  $q = trim($q);
  if ($q === '') return ['error' => 'Give a model id or part of its name.'];
  $hits = [];
  foreach ($agg['tests'] ?? [] as $t) {
    $total = count($t['rows'] ?? []);
    foreach ($t['rows'] ?? [] as $r) {
      if (stripos($r['model'] ?? '', $q) === false && stripos($r['name'] ?? '', $q) === false && stripos($r['key'] ?? '', $q) === false) continue;
      $hits[] = ['scale' => $t['key'], 'title' => $t['title'], 'of' => $total, 'url' => scale_url($t)] + row($r);
    }
  }
  return $hits ? ['results' => $hits] : ['error' => "No model matching \"$q\" on any scale."];
}

function list_rankings(array $agg, string $author): array {
  $out = [];
  foreach ($agg['sources'] ?? [] as $s) {
    $label = $s['author']['label'] ?? '';
    if ($author !== '' && strcasecmp(ltrim($label, '@'), ltrim($author, '@')) !== 0) continue;
    $url = $s['url'] ?? '';
    $out[] = ['title' => $s['title'] ?? $s['slug'], 'url' => str_starts_with($url, '/') ? SITE . $url : $url,
      'page' => SITE . '/r/' . $s['slug'] . '/', 'author' => $label, 'author_confirmed' => !empty($s['author']['confirmed']),
      'trust' => $s['trust'] ?? null, 'example_data' => !empty($s['example']), 'in_scale' => !empty($s['inScale']),
      'tests' => array_map(fn($t) => ['id' => $t['id'], 'title' => $t['title'] ?? $t['id'], 'scale' => $t['canonical'] ?? null], $s['tests'] ?? []),
      'license' => $s['license'] ?? null, 'updated' => $s['generated_at'] ?? null];
  }
  return ['rankings' => $out];
}

function page(): void {
  header('Content-Type: text/html; charset=utf-8');
  $u = SITE . '/mcp';
  echo <<<HTML
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MCP server · AI Ranking Aggregator</title><link rel="stylesheet" href="/assets/site.css">
<style>main.mcp{display:block;max-width:46rem;margin:0 auto;padding:2.5rem 1.25rem 4rem;line-height:1.6}.mcp>*{margin:0 0 .9rem}.mcp h1{margin-top:1.5rem}.mcp h2{margin-top:2rem}.mcp pre{padding:.75rem 1rem;border-radius:8px;background:rgba(127,127,127,.12);overflow-x:auto}.mcp pre code{background:none;padding:0}.mcp ul{padding-left:1.2rem}.mcp li{margin:.3rem 0}</style></head>
<body><main class="mcp">
<p><a href="/">← AI Ranking Aggregator</a></p>
<h1>MCP server</h1>
<p>Let an AI assistant read the community scales: “which model draws the best SVG pelican?”, “where does this model stand?”. Read-only, free, no sign-in.</p>
<p>Address: <code>$u</code> (Streamable HTTP)</p>
<h2>Connect</h2>
<p><strong>Claude Code</strong>:</p><pre><code>claude mcp add --transport http airankingaggregator $u</code></pre>
<p><strong>Claude (claude.ai or the desktop app)</strong>: Settings → Connectors → Add custom connector, and paste the address.</p>
<p><strong>Other clients</strong> (Cursor, VS Code…): add a server of type <code>http</code> with this address.</p>
<h2>Tools</h2>
<ul>
<li><code>list_scales</code>: every scale, with its leader.</li>
<li><code>get_scale</code>: the full order of one scale, scores with 95% intervals.</li>
<li><code>find_model</code>: where a model stands on every scale.</li>
<li><code>list_rankings</code>: the rankings people published, by author.</li>
</ul>
<p>The same data as files: <a href="/data/aggregate.json">aggregate.json</a> and <a href="/data/rankings.json">rankings.json</a>. While the site shows example data, so does the server (<code>example_data: true</code>).</p>
</main></body></html>
HTML;
}
