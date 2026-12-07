// Submit, report and "delete my data" forms. No framework, no third parties.
(() => {
  const $ = (id) => document.getElementById(id);
  const post = async (url, body) => {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    let j = {};
    try { j = await r.json(); } catch {}
    return { ok: r.ok, ...j };
  };
  const me = () => fetch('/api/me.php', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).catch(() => ({ enabled: false }));
  const say = (el, text, ok) => { el.textContent = text; el.className = 'cmsg ' + (ok ? 'ok' : 'err'); };

  const submit = $('submit-form');
  if (submit) {
    let who = null;
    me().then((m) => {
      who = m;
      if (!m.enabled) say($('submit-msg'), 'Submissions open soon.', false);
      else if (!m.user) $('submit-signin').hidden = false;
    });
    submit.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('submit-msg');
      const url = $('submit-url').value.trim();
      if (!/^https:\/\//i.test(url)) return say(msg, 'Give the https address of your ranking site.', false);
      if (who && who.enabled && !who.user) { location.href = '/api/login.php?return=%2Fsubmit%2F'; return; }
      const btn = submit.querySelector('button');
      btn.disabled = true;
      say(msg, 'Checking your ranking.json…', true);
      const r = await post('/api/submit.php', { url, csrf: who && who.csrf });
      btn.disabled = false;
      if (r.ok) {
        msg.className = 'cmsg ok';
        msg.textContent = `“${r.title}” is listed. Its page appears within a few minutes: `;
        const a = document.createElement('a');
        a.href = r.page; a.textContent = location.origin + r.page;
        msg.append(a);
      } else if (r.error === 'signin') location.href = '/api/login.php?return=%2Fsubmit%2F';
      else say(msg, r.message || 'Something went wrong. Try again in a minute.', false);
    });
  }

  const report = $('report-form');
  if (report) {
    const pre = new URLSearchParams(location.search).get('r');
    if (pre) report.ranking.value = pre;
    report.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('report-msg');
      const f = report;
      if (!f.ranking.value) return say(msg, 'Choose what you are reporting.', false);
      if (!f.reason.value) return say(msg, 'Choose a reason.', false);
      if (f.details.value.trim().length < 10) return say(msg, 'Tell us what is wrong and where (at least a sentence).', false);
      const btn = f.querySelector('button');
      btn.disabled = true;
      const r = await post('/api/report.php', { ranking: f.ranking.value, reason: f.reason.value, details: f.details.value, contact: f.contact.value, website: f.website.value });
      btn.disabled = false;
      if (r.ok) { say(msg, r.message || 'Thank you.', true); f.reset(); } else say(msg, r.message || 'Something went wrong. Try again in a minute.', false);
    });
  }

  const forget = $('forget-btn');
  if (forget) {
    forget.addEventListener('click', async () => {
      const msg = $('forget-msg');
      const m = await me();
      if (!m.enabled || !m.user) { location.href = '/api/login.php?return=%2Fprivacy%2F'; return; }
      if (!confirm(`Delete the votes and account record of ${m.user.login}? This cannot be undone.`)) return;
      const r = await post('/api/forget.php', { csrf: m.csrf });
      say(msg, r.ok ? r.message : r.message || 'Something went wrong.', r.ok);
    });
  }
})();
