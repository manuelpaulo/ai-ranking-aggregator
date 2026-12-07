// Community pages: submit a ranking, report one, the rules, privacy, and the 404 page.
import { page, esc, SITE } from './render.ts';
import type { Aggregate } from './aggregate.ts';

const head = (root: string, crumb: string, title: string, lede: string) => `<div class="page-head">
<p class="crumbs"><a href="${root}">Home</a> / ${crumb}</p>
<h1>${title}</h1>
<p class="lede">${lede}</p>
</div>`;

const prose = (html: string) => `<section class="in sect prose">${html}</section>`;

export function renderSubmit(a: Aggregate): string {
  const root = '../';
  const band = head(root, 'Submit', 'Submit your ranking', 'Your ranking stays on your own site. Listing it here puts your models on the shared scales, gives you a creator page, and lets people vote for it.');
  const body = prose(`
<h2>Before you submit</h2>
<ol class="plist">
<li><strong>Make your ranking</strong> with <a href="${SITE.framework}">my-ai-leaderboard</a>. No install: <a href="https://github.com/manuelpaulo/my-ai-leaderboard-template">start from the template</a>.</li>
<li><strong>Use your own results.</strong> Remove the template’s examples (<code>npm run clear-examples</code>) and add what the models really made.</li>
<li><strong>Publish it</strong>, for example on GitHub Pages: your site has a <code>ranking.json</code> next to its <code>index.html</code>.</li>
<li><strong>Show it is yours.</strong> Either the site is on <code>&lt;your-github&gt;.github.io</code>, or <code>ranking.yaml</code> has <code>author: { github: &lt;your-github&gt; }</code>.</li>
<li><strong>Follow the <a href="${root}rules/">rules</a>.</strong> Rankings that break them are removed.</li>
</ol>
<h2>Submit</h2>
<form id="submit-form" class="cform" novalidate>
<label for="submit-url">Address of your ranking site</label>
<input id="submit-url" name="url" type="url" inputmode="url" required placeholder="https://you.github.io/my-ai-tests/" autocomplete="url">
<button type="submit">Submit</button>
<p id="submit-msg" class="cmsg" role="status" aria-live="polite"></p>
</form>
<p class="note" id="submit-signin" hidden><a href="/api/login.php?return=%2Fsubmit%2F">Sign in with GitHub</a> to submit. We only read your public profile.</p>
<p class="note">We check your <code>ranking.json</code> right away; the ranking’s page appears here within a few minutes, then updates every hour from your site. To leave, remove it from your site or ask through <a href="${root}report/?r=site">Report</a>.</p>`);
  return page({ root, title: `Submit your ranking · ${SITE.name}`, description: 'List your my-ai-leaderboard ranking on the shared scales: free, your data stays on your site.', path: 'submit/', sample: false, band, script: 'community.js' }, body);
}

const REASONS: Array<[string, string]> = [
  ['illegal', 'Illegal content'],
  ['minors', 'Sexual content involving minors'],
  ['sexual', 'Sexual or explicit content'],
  ['hate', 'Hate, harassment or threats'],
  ['violence', 'Graphic violence'],
  ['personal_data', 'Someone’s personal data'],
  ['copyright', 'Copyright or trademark'],
  ['malware', 'Malware, phishing or a scam'],
  ['misleading', 'Fake or misleading results'],
  ['spam', 'Spam'],
  ['other', 'Something else (including privacy requests)'],
];

export function renderReport(a: Aggregate): string {
  const root = '../';
  const options = a.sources.map((s) => `<option value="${esc(s.slug)}">${esc(s.title)} · ${esc(s.author.label)}</option>`).join('');
  const band = head(root, 'Report', 'Report a problem', 'Something on this site that should not be here? Tell us. You don’t need an account.');
  const body = prose(`
<form id="report-form" class="cform" novalidate>
<label for="report-ranking">What</label>
<select id="report-ranking" name="ranking" required><option value="">Choose a ranking…</option><option value="site">The site itself, or a privacy request</option>${options}</select>
<label for="report-reason">Why</label>
<select id="report-reason" name="reason" required><option value="">Choose a reason…</option>${REASONS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
<label for="report-details">Details</label>
<textarea id="report-details" name="details" rows="5" required maxlength="4000" placeholder="What is wrong, and where (which test or picture)."></textarea>
<label for="report-contact">Your e-mail <span class="opt">(optional, only if you want an answer)</span></label>
<input id="report-contact" name="contact" type="email" autocomplete="email" maxlength="200">
<div class="trap" aria-hidden="true"><label for="report-website">Leave empty</label><input id="report-website" name="website" tabindex="-1" autocomplete="off"></div>
<button type="submit">Send report</button>
<p id="report-msg" class="cmsg" role="status" aria-live="polite"></p>
</form>
<p class="note">A moderator reads every report. Rankings that break the <a href="${root}rules/">rules</a> are removed within minutes of the decision. For sexual content involving minors, also report it to the police or to <a href="https://www.inhope.org/EN" rel="noopener">INHOPE</a>.</p>`);
  return page({ root, title: `Report a problem · ${SITE.name}`, description: 'Report a ranking that breaks the rules.', path: 'report/', sample: false, band, script: 'community.js', noindex: true }, body);
}

export function renderRules(): string {
  const root = '../';
  const band = head(root, 'Rules', 'Rules', 'What can be listed here. Short, so people read it.');
  const body = prose(`
<h2>Be honest</h2>
<ul>
<li>Show what the models really made. No edited, invented or cherry-picked results passed off as real: if you picked the best of several attempts, say so (<code>selection</code> in your tests).</li>
<li>Say how you got each result (<code>interface</code>: API, chat app or agent), and label example data as example data.</li>
<li>Vote on rankings for what they are. No vote trading, extra accounts or paid votes.</li>
</ul>
<h2>Not allowed</h2>
<ul>
<li>Anything illegal, and above all sexual content involving minors (reported to the authorities).</li>
<li>Sexual or explicit content, and graphic violence.</li>
<li>Hate, harassment, threats, or content that targets a person.</li>
<li>Other people’s personal data.</li>
<li>Malware, phishing, scams, or links to them. Playable results run on your own site, never here.</li>
<li>Work you have no right to publish.</li>
<li>Pretending to be someone else, or spam.</li>
</ul>
<h2>What happens</h2>
<p>Anyone can <a href="${root}report/">report a ranking</a>. A moderator decides; a ranking that breaks these rules is removed from this site and cannot be submitted again, and the account that listed it may be blocked. Your own site is yours: we only stop listing it. If you think a decision was wrong, use the same form.</p>`);
  return page({ root, title: `Rules · ${SITE.name}`, description: 'What rankings can be listed on AI Ranking Aggregator.', path: 'rules/', sample: false, band }, body);
}

export function renderPrivacy(): string {
  const root = '../';
  const band = head(root, 'Privacy', 'Privacy', 'What this site keeps about you, and why. No ads, no trackers, no analytics.');
  const body = prose(`
<h2>Reading the site</h2>
<p>Nothing is stored about visitors. There are no cookies until you sign in, no analytics and no third-party scripts. Posts from X, YouTube or Reddit in a ranking load only when you click them, and then those sites’ own policies apply. The server keeps ordinary access logs for a short time to keep it running and safe.</p>
<h2>Signing in with GitHub</h2>
<p>Signing in is only needed to vote and to submit a ranking. We receive your GitHub account’s public profile and keep:</p>
<ul>
<li>your GitHub id, login and the date your account was created (accounts younger than 30 days cannot vote, against fake accounts);</li>
<li>your votes, with their time;</li>
<li>for each vote, a short salted hash of your network address, to spot vote campaigns; it is cleared after 90 days;</li>
<li>a session cookie (<code>agg</code>, 30 days), needed to stay signed in.</li>
</ul>
<p>Per-ranking vote totals are shown only to people who voted on that ranking; who voted for what is never shown.</p>
<h2>Submitting and reporting</h2>
<p>A submitted ranking is public: its address and the GitHub account that listed it. A report keeps what you write, the e-mail you give (optional), and a salted hash of your network address, to limit abuse; reports are deleted a year after they are sent.</p>
<h2>Your rights</h2>
<p id="forget-box">You can delete your votes and account record at any time: sign in, then <button type="button" id="forget-btn" class="linkish">delete my data</button>. <span id="forget-msg" role="status" aria-live="polite"></span></p>
<p>For anything else (a copy of your data, a correction, a question), use <a href="${root}report/?r=site">this form</a> with “Something else”. You may also complain to your data protection authority (in Portugal, the <a href="https://www.cnpd.pt" rel="noopener">CNPD</a>).</p>
<p class="note">Data is kept on the server that runs this site and copied there once a day for backup (last 14 days). It is not sold or shared.</p>`);
  return page({ root, title: `Privacy · ${SITE.name}`, description: 'What AI Ranking Aggregator keeps about you, and why.', path: 'privacy/', sample: false, band, script: 'community.js' }, body);
}

export function render404(): string {
  const root = '/';
  const band = head(root, 'Not found', 'Page not found', 'This page does not exist, or the ranking was removed.');
  const body = prose(`<p><a href="/">Back to the home page</a> · <a href="/#creators">All rankings</a> · <a href="/#scales">The scales</a></p>`);
  return page({ root, title: `Not found · ${SITE.name}`, description: 'Page not found.', path: '404.html', sample: false, band, noindex: true }, body);
}
