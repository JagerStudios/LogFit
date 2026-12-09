// LogFit admin panel. No dependencies: Supabase Auth (Google, PKCE) and RPCs over fetch.
// Every admin_* function checks the caller is in private.admins on the server; this page only reads.

const URL_ = 'https://bdbqijuhrtkjovehnnbj.supabase.co';
const KEY = 'sb_publishable_06K5bF53vHCNX87h1jlESQ_aBKDnsjg';
const GOALS = { kcalMax: 2000, stepsMin: 5000 };
const S = sessionStorage; // tab-scoped: closing the tab signs out

const $ = (id) => document.getElementById(id);

/** Builds an element; strings become text nodes (never HTML). */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const svg = (tag, attrs = {}) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

// ---------- auth ----------

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const here = () => location.origin + location.pathname;

async function signIn() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  S.setItem('lf_verifier', verifier);
  const q = new URLSearchParams({ provider: 'google', redirect_to: here(), code_challenge: challenge, code_challenge_method: 's256', prompt: 'select_account' });
  location.assign(`${URL_}/auth/v1/authorize?${q}`);
}

async function tokenRequest(grant, body) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: KEY, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || `Auth error ${r.status}`);
  return j;
}

function store(session) {
  const s = { access: session.access_token, refresh: session.refresh_token, exp: Date.now() + (session.expires_in - 60) * 1000, email: session.user?.email ?? '' };
  S.setItem('lf_session', JSON.stringify(s));
  return s;
}

async function session() {
  const raw = S.getItem('lf_session');
  if (!raw) return null;
  let s = JSON.parse(raw);
  if (Date.now() > s.exp) {
    try {
      s = { ...store(await tokenRequest('refresh_token', { refresh_token: s.refresh })), email: s.email };
    } catch (e) {
      console.error('refresh failed', e);
      S.removeItem('lf_session');
      return null;
    }
  }
  return s;
}

/** Handles ?code=… after the Google redirect. */
async function finishRedirect() {
  const q = new URLSearchParams(location.search);
  const err = q.get('error_description') || q.get('error');
  const code = q.get('code');
  if (!code && !err) return;
  history.replaceState(null, '', here());
  if (err) throw new Error(err);
  const verifier = S.getItem('lf_verifier');
  S.removeItem('lf_verifier');
  if (!verifier) throw new Error('Sign-in expired. Try again.');
  store(await tokenRequest('pkce', { auth_code: code, code_verifier: verifier }));
}

async function signOut() {
  const s = await session();
  S.removeItem('lf_session');
  if (s) await fetch(`${URL_}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${s.access}` } }).catch((e) => console.error('logout failed', e));
  location.replace(here());
}

async function rpc(fn, args = {}) {
  const s = await session();
  if (!s) throw new Error('Signed out');
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${s.access}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.message || `${fn} failed (${r.status})`);
  return j;
}

// ---------- formatting ----------

const fmtDate = (v) => (v ? new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtDay = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtAgo = (v) => {
  if (!v) return '—';
  const m = Math.round((Date.now() - new Date(v).getTime()) / 60000);
  if (m < 60) return `${Math.max(m, 0)} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};
const age = (iso) => {
  if (!iso) return null;
  const b = new Date(`${iso}T00:00:00`), n = new Date();
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
};
const avatar = (path, size = '') =>
  path ? h('img', { class: `avatar ${size}`, src: `${URL_}/storage/v1/object/public/avatars/${path.split('/').map(encodeURIComponent).join('/')}`, alt: '', loading: 'lazy' }) : h('div', { class: 'avatar' });
const num = (v) => (v == null ? '—' : Number(v).toLocaleString());

// ---------- views ----------

let USERS = [];

function tiles(users) {
  const week = Date.now() - 7 * 864e5;
  const items = [
    ['Users', users.length],
    ['Profile complete', users.filter((u) => u.username).length],
    ['Consented', users.filter((u) => u.consent_version).length],
    ['Active last 7 days', users.filter((u) => u.last_update && new Date(u.last_update).getTime() > week).length],
    ['Days logged (all)', users.reduce((a, u) => a + Number(u.days_logged || 0), 0)],
  ];
  $('tiles').replaceChildren(...items.map(([l, n]) => h('div', { class: 'tile' }, h('div', { class: 'n' }, num(n)), h('div', { class: 'l' }, l))));
}

function bars(title, rows, key) {
  const max = Math.max(1, ...rows.map((r) => Number(r[key])));
  const total = rows.reduce((a, r) => a + Number(r[key]), 0);
  const W = 300, H = 64, gap = 2, bw = W / rows.length - gap;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${title}: ${total} in the last ${rows.length} days` });
  rows.forEach((r, i) => {
    const v = Number(r[key]);
    const bh = v ? Math.max(2, (v / max) * (H - 2)) : 1;
    const rect = svg('rect', { x: i * (bw + gap), y: H - bh, width: bw, height: bh, rx: 1.5, fill: v ? '#FFFAFA' : 'rgba(255,250,250,.14)' });
    rect.append(Object.assign(svg('title'), { textContent: `${fmtDay(r.day)}: ${v}` }));
    s.append(rect);
  });
  return h('div', { class: 'chart' }, h('div', { class: 'head' }, h('span', {}, title), h('span', {}, `${num(total)} · 30 days`)), s);
}

function userRow(u) {
  const cell = (label, value, cls = '') => h('div', { class: `cell ${cls}` }, h('small', {}, label), value);
  const row = h(
    'div',
    { class: 'user', role: 'listitem', tabindex: '0', onclick: () => openUser(u), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openUser(u)) },
    avatar(u.avatar_path),
    h('div', { class: 'name' }, h('b', {}, u.username ? `@${u.username}` : '(no profile yet)'), h('span', { class: 'muted' }, u.email || '—')),
    cell('Joined', fmtDate(u.created_at)),
    cell('Last sign-in', fmtAgo(u.last_sign_in_at)),
    cell('Last entry', fmtDay(u.last_entry)),
    cell('Days', num(u.days_logged)),
    cell('Consent', u.consent_version ? h('span', { class: 'green' }, `v${u.consent_version}`) : h('span', { class: 'red' }, 'none')),
  );
  return row;
}

function renderUsers() {
  const q = $('search').value.trim().toLowerCase();
  const list = q ? USERS.filter((u) => `${u.username ?? ''} ${u.email ?? ''}`.toLowerCase().includes(q)) : USERS;
  const head = h('div', { class: 'user head', 'aria-hidden': 'true' }, h('div'), h('div', {}, 'User'), ...['Joined', 'Last sign-in', 'Last entry', 'Days', 'Consent'].map((t) => h('div', {}, t)));
  $('users').replaceChildren(head, ...list.map(userRow), ...(list.length ? [] : [h('p', { class: 'muted' }, 'No users match.')]));
}

function download(name, text, type) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

async function openUser(u) {
  const d = $('detail');
  const close = () => {
    d.hidden = true;
    document.body.style.overflow = '';
    removeEventListener('keydown', esc);
  };
  const esc = (e) => e.key === 'Escape' && close();
  addEventListener('keydown', esc);
  document.body.style.overflow = 'hidden';
  d.hidden = false;
  const body = h('div', { class: 'body' }, h('p', { class: 'muted' }, 'Loading entries…'));
  const back = h('button', { type: 'button', onclick: close }, '← Back');
  d.replaceChildren(h('div', { class: 'top' }, back, h('b', {}, u.username ? `@${u.username}` : u.email)), body);
  back.focus();

  let entries;
  try {
    entries = await rpc('admin_entries', { target: u.id });
  } catch (e) {
    console.error(e);
    body.replaceChildren(h('p', { class: 'red' }, e.message));
    return;
  }
  const a = age(u.birth_date);
  const fact = (label, value) => h('div', {}, h('span', {}, label), value);
  const weights = entries.filter((e) => e.weight_kg != null);
  const ig = u.instagram ? h('a', { href: `https://instagram.com/${encodeURIComponent(u.instagram)}`, target: '_blank', rel: 'noopener noreferrer' }, `@${u.instagram}`) : '—';

  const csv = () => {
    const cols = ['date', 'weight_kg', 'kcal', 'steps', 'sport', 'sport_name', 'sport_minutes', 'updated_at'];
    const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    return [cols.join(','), ...entries.map((e) => cols.map((c) => esc(e[c])).join(','))].join('\n');
  };

  body.replaceChildren(
    h('div', { class: 'profile' }, avatar(u.avatar_path), h('div', {}, h('h2', {}, u.username ? `@${u.username}` : '(no profile yet)'), h('div', { class: 'muted' }, u.email))),
    h(
      'div',
      { class: 'facts' },
      fact('Sign-in', u.provider || '—'),
      fact('Joined', fmtDate(u.created_at)),
      fact('Last sign-in', fmtAgo(u.last_sign_in_at)),
      fact('Birth date', u.birth_date ? `${fmtDay(u.birth_date)} (${a})` : '—'),
      fact('Instagram', ig),
      fact('Friends', num(u.friends)),
      fact('Consent', u.consent_version ? `v${u.consent_version} · ${fmtDate(u.consented_at)}` : 'none'),
      fact('Current weight', weights[0] ? `${weights[0].weight_kg} kg` : '—'),
      fact('Days logged', num(entries.length)),
    ),
    h(
      'div',
      { class: 'actions' },
      h('button', { type: 'button', onclick: () => download(`logfit-${u.username || u.id}.json`, JSON.stringify({ user: u, entries }, null, 2), 'application/json') }, 'Download JSON'),
      h('button', { type: 'button', onclick: () => download(`logfit-${u.username || u.id}.csv`, csv(), 'text/csv') }, 'Download CSV'),
    ),
    entries.length
      ? h(
          'table',
          {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', { class: 'num' }, 'Weight'), h('th', { class: 'num' }, 'kcal'), h('th', { class: 'num' }, 'Steps'), h('th', { class: 'hide-sm' }, 'Workout'))),
          h(
            'tbody',
            {},
            entries.map((e) =>
              h(
                'tr',
                {},
                h('td', {}, fmtDay(e.date)),
                h('td', { class: 'num' }, e.weight_kg != null ? `${e.weight_kg} kg` : '—'),
                h('td', { class: `num ${e.kcal != null ? (e.kcal > GOALS.kcalMax ? 'red' : 'green') : ''}` }, num(e.kcal)),
                h('td', { class: `num ${e.steps != null ? (e.steps < GOALS.stepsMin ? 'red' : 'green') : ''}` }, num(e.steps)),
                h('td', { class: 'hide-sm' }, e.sport ? `${e.sport === 'other' ? e.sport_name || 'other' : e.sport}${e.sport_minutes ? ` · ${e.sport_minutes} min` : ''}` : '—'),
              ),
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'No entries.'),
  );
}

async function load() {
  const [users, daily] = await Promise.all([rpc('admin_users'), rpc('admin_daily', { days: 30 })]);
  USERS = users;
  tiles(users);
  $('charts').replaceChildren(bars('Sign-ups', daily, 'signups'), bars('Active users', daily, 'active'), bars('Days logged', daily, 'entries'));
  renderUsers();
}

function gate(msg, showSignIn) {
  $('app').hidden = true;
  $('gate').hidden = false;
  $('gate-msg').textContent = msg;
  $('signin').hidden = !showSignIn;
}

async function main() {
  $('signin').addEventListener('click', () => signIn().catch((e) => gate(e.message, true)));
  $('signout').addEventListener('click', signOut);
  $('refresh').addEventListener('click', () => load().catch((e) => (console.error(e), alert(e.message))));
  $('search').addEventListener('input', renderUsers);

  try {
    await finishRedirect();
  } catch (e) {
    console.error(e);
    return gate(`Sign-in failed: ${e.message}`, true);
  }
  const s = await session();
  if (!s) return gate('Admins only. Sign in with the admin Google account.', true);

  $('who').hidden = false;
  $('email').textContent = s.email;
  let ok = false;
  try {
    ok = await rpc('admin_check');
  } catch (e) {
    console.error(e);
    return gate(e.message, false);
  }
  if (!ok) return gate(`${s.email} is not an admin. Sign out and use the admin account.`, false);

  $('gate').hidden = true;
  $('app').hidden = false;
  try {
    await load();
  } catch (e) {
    console.error(e);
    gate(e.message, false);
  }
}

main();
