// The only script on this site: videos in the wall play while the pointer is
// on them, and votes on rankings. Without it (or while voting is closed) the
// pages work the same, minus those two.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  for (const f of document.querySelectorAll('.th-hover')) {
    const v = f.querySelector('video');
    if (!v) continue;
    const on = () => v.play().catch(() => {});
    const off = () => v.pause();
    f.addEventListener('mouseenter', on);
    f.addEventListener('mouseleave', off);
    f.addEventListener('focusin', on);
    f.addEventListener('focusout', off);
  }
}
(async () => {
  const widgets = [...document.querySelectorAll('.vote[data-slug]')];
  const bar = document.getElementById('vote-bar');
  if (!widgets.length && !bar) return;

  // Live order of Trending and Top: the page is rebuilt hourly, the lists after every vote.
  const reorder = (lists) => {
    if ((lists.trending ?? []).length || (lists.top ?? []).length) document.querySelector('.votes-none')?.remove();
    for (const ol of document.querySelectorAll('ol[data-list]')) {
      const order = lists[ol.dataset.list] ?? [];
      const items = [...ol.children];
      const pos = (li) => { const i = order.indexOf(li.dataset.slug); return i < 0 ? 1e9 + items.indexOf(li) : i; };
      items.sort((a, b) => pos(a) - pos(b)).forEach((li) => ol.append(li));
    }
  };
  fetch('/votes/lists.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((l) => l && reorder(l)).catch(() => {});

  let me;
  try {
    me = await (await fetch('/api/me.php', { credentials: 'same-origin', cache: 'no-store' })).json();
  } catch {
    return;
  }
  if (!me.enabled) return;
  document.documentElement.classList.add('votes-on');
  const here = () => location.pathname + location.hash;
  const signIn = (hash) => { location.href = `/api/login.php?return=${encodeURIComponent(location.pathname + (hash ? `#${hash}` : ''))}`; };

  if (bar) {
    bar.hidden = false;
    if (me.user) {
      bar.innerHTML = '';
      const who = document.createElement('span');
      who.textContent = `Signed in as @${me.user.login}. Totals show once you have voted.`;
      const out = document.createElement('button');
      out.type = 'button';
      out.className = 'linkish';
      out.textContent = 'Sign out';
      out.onclick = async () => {
        await fetch('/api/logout.php', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ csrf: me.csrf }) });
        location.reload();
      };
      bar.append(who, ' ', out);
    } else {
      bar.querySelector('a')?.setAttribute('href', `/api/login.php?return=${encodeURIComponent(here())}`);
    }
  }

  const paint = (w) => {
    const slug = w.dataset.slug;
    const v = me.votes?.[slug] ?? 0;
    for (const b of w.querySelectorAll('button[data-v]')) b.setAttribute('aria-pressed', String(Number(b.dataset.v) === v));
    const t = me.totals?.[slug];
    w.querySelector('.tally').textContent = v && t ? `${t.up} ▲ · ${t.down} ▼` : '';
  };

  for (const w of widgets) {
    w.hidden = false;
    paint(w);
    w.addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      if (!me.user) return signIn(w.closest('[id]')?.id);
      const slug = w.dataset.slug;
      const value = (me.votes?.[slug] ?? 0) === Number(b.dataset.v) ? 0 : Number(b.dataset.v);
      const msg = w.querySelector('.vote-msg');
      msg.textContent = '';
      w.setAttribute('aria-busy', 'true');
      try {
        const r = await fetch('/api/vote.php', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ranking: slug, value, csrf: me.csrf }) });
        const j = await r.json();
        if (!r.ok) {
          if (j.error === 'signin') return signIn(w.closest('[id]')?.id);
          msg.textContent = j.message ?? 'The vote did not go through.';
          return;
        }
        me.votes = { ...me.votes, [slug]: value };
        if (!value) delete me.votes[slug];
        me.totals = { ...me.totals, [slug]: j.totals };
        for (const other of widgets) if (other.dataset.slug === slug) paint(other);
        fetch('/votes/lists.json', { cache: 'no-store' }).then((x) => x.json()).then(reorder).catch(() => {});
      } catch {
        msg.textContent = 'The vote did not go through. Check your connection.';
      } finally {
        w.removeAttribute('aria-busy');
      }
    });
  }
})();
