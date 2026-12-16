/* La Salle Weight Room Schedule — live weekly calendar backed by Supabase. */
(() => {
'use strict';
const SB_URL = 'https://pwzvfcxsnyggsfafiqmb.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB3enZmY3hzbnlnZ3NmYWZpcW1iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MDg5NjUsImV4cCI6MjEwOTk4NDk2NX0.BoRDPNyv0DP9YN9JhuX9_9F3G9vH9adii0ajnN-Lcyg';
const VAPID = 'BKlj6VGR3BWEeOFuuUBswu84DcKmVxCh_x1atL8prWUAn79PdI0cj-7K6PrzWl5jNkK8OHVnOGkdAAL8EwqcQFs';
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

/* ---------- constants ---------- */
const SPORTS = [
  { k: 'football',   n: 'Football',      a: 'FB',    c: '#1f4e9c' },
  { k: 'lacrosse',   n: 'Lacrosse',      a: 'LAX',   c: '#b98900' },
  { k: 'basketball', n: 'Basketball',    a: 'BBALL', c: '#d9622b' },
  { k: 'wrestling',  n: 'Wrestling',     a: 'WREST', c: '#6b46c1' },
  { k: 'swimming',   n: 'Swimming',      a: 'SWIM',  c: '#0891b2' },
  { k: 'track',      n: 'Track & Field', a: 'T&F',   c: '#c53030' },
  { k: 'squash',     n: 'Squash',        a: 'SQSH',  c: '#2f855a' },
];
const SP = Object.fromEntries(SPORTS.map(s => [s.k, s]));
const sp = k => SP[k] || { n: 'Other', a: 'OTHER', c: '#64748b' };
const WD = [0, 1, 2, 3, 4];
const BANDS = [{ label: 'Morning', sub: 'Weekdays 6–7:30 AM · Saturday 8–10 AM', a: 360, b: 600 }, { label: 'After school', sub: 'Weekdays 2:45–8 PM', a: 885, b: 1200 }];
const OPEN = [...WD.map(() => [[360, 450], [885, 1200]]), [[480, 600]]];
/* No-school days (first to last): open 6 AM–8 PM. Keep in step with wr_private.check_row in the database. */
const BREAK = { from: '2026-12-21', to: '2027-01-07' };
const ALLDAY = [[360, 1200]];
const BREAK_BANDS = [{ label: 'All day', sub: '6 AM–8 PM · No school', a: 360, b: 1200 }];
const STEP = 15, ND = 6;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const tm = m => { let h = Math.floor(m / 60); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + pad(m % 60) + ' ' + ap; };
const rng = (a, b) => { const A = tm(a), B = tm(b); return A.slice(-2) === B.slice(-2) ? A.slice(0, -3) + '–' + B : A + '–' + B; };
const short = (a, b) => rng(a, b).replace(/ [AP]M/g, '').replace(/:00/g, '');
const lab = m => { const h = Math.floor(m / 60) % 12 || 12; return m % 60 ? h + ':' + pad(m % 60) : h + (m < 720 ? ' AM' : ' PM'); };
const md = s => parse(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const breakDay = d => { const k = addDays(S.week, d); return k >= BREAK.from && k <= BREAK.to; };
const isBreak = () => [0, 1, 2, 3, 4, 5].some(breakDay), fullBreak = () => [0, 1, 2, 3, 4, 5].every(breakDay);
const hours = () => OPEN.map((o, d) => breakDay(d) ? ALLDAY : o);
const winOf = (m, d) => { const r = (edHours()[d] || []).find(([a, b]) => m >= a && m < b); return r ? { a: r[0], b: r[1] } : { a: m, b: m + 60 }; };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
const ago = t => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
const mq = matchMedia('(max-width:640px)');
const okEmail = e => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(e || '').trim());

/* ---------- state ---------- */
const today = new Date();
const weekOf = s => { const d = parse(s); return addDays(s, -((d.getDay() + 6) % 7)); };
const monthOf = s => s.slice(0, 8) + '01';
const dayIdx = s => (parse(s).getDay() + 6) % 7;
const noSun = s => (parse(s).getDay() === 0 ? addDays(s, 1) : s);
const todayD = noSun(ymd(today));
const thisMon = weekOf(todayD), thisMonth = monthOf(ymd(today));
const qWeek = new URLSearchParams(location.search).get('week');
const validWeek = qWeek && /^\d{4}-\d{2}-\d{2}$/.test(qWeek) && parse(qWeek).getDay() === 1;
let me = null; try { me = JSON.parse(ls.get('wr-coach') || 'null'); } catch (e) {}
const VIEWS = ['day', 'week', 'month'];
const S = {
  view: VIEWS.includes(ls.get('wr-view')) ? ls.get('wr-view') : 'week',
  date: validWeek ? qWeek : todayD, week: '', month: '',
  base: [], byWeek: new Map(), skips: new Set(), items: [], changes: [],
  filter: ls.get('wr-filter') || '', seen: Number(ls.get('wr-seen')) || 0, edit: null, loaded: false,
};
function setDate(d) { S.date = noSun(d); S.week = weekOf(S.date); S.month = monthOf(S.date); }
setDate(S.date);
if (validWeek && S.view === 'day') S.view = 'week';

/* ---------- data ---------- */
const setStatus = t => { $('#st').textContent = t || ''; };
const row = (r, kind) => ({ id: kind[0] + ':' + r.id, rid: r.id, rec: kind === 'base', day: Number(r.day), sport: String(r.sport), start: Number(r.start_min), end: Number(r.end_min), note: String(r.note || ''), by: String(r.updated_by || '') });
const okRow = x => x.day >= 0 && x.day < ND && x.end > x.start;
function monthWeeks() {
  const f = parse(S.month), last = new Date(f.getFullYear(), f.getMonth() + 1, 0), ws = [];
  for (let w = weekOf(S.month); parse(w) <= last; w = addDays(w, 7)) ws.push(w);
  return ws;
}
let loadSeq = 0;
async function load() {
  const seq = ++loadSeq, weeks = S.view === 'month' ? monthWeeks() : [];
  if (!weeks.includes(S.week)) weeks.push(S.week);
  if (!S.loaded) setStatus('Loading schedule…');
  try {
    const [b, w, k] = await Promise.all([
      sb.from('wr_base').select('*'),
      sb.from('wr_bookings').select('*').in('week', weeks),
      sb.from('wr_skips').select('week,base_id').in('week', weeks),
    ]);
    if (seq !== loadSeq) return;
    if (b.error || w.error || k.error) throw b.error || w.error || k.error;
    S.base = b.data.map(r => row(r, 'base'));
    S.byWeek = new Map(weeks.map(wk => {
      const sk = new Set(k.data.filter(x => String(x.week) === wk).map(x => x.base_id));
      const items = [...S.base.filter(x => !sk.has(x.rid)), ...w.data.filter(x => String(x.week) === wk).map(r => row(r, 'week'))].filter(okRow);
      return [wk, { items, skips: sk }];
    }));
    const cur = S.byWeek.get(S.week); S.items = cur.items; S.skips = cur.skips;
    S.loaded = true; setStatus('');
    render();
  } catch (e) {
    if (seq === loadSeq) setStatus('Could not load the schedule. Check your connection and refresh.');
  }
}
async function loadChanges() {
  const { data, error } = await sb.from('wr_changes').select('*').order('at', { ascending: false }).limit(40);
  if (error) return;
  S.changes = data.map(c => ({ id: c.id, at: Date.parse(c.at), who: String(c.who || ''), text: String(c.text || ''), sport: String(c.sport || ''), week: c.week ? String(c.week) : '' }));
  renderFeed(); renderBell();
}
let deb = null;
const reload = () => { clearTimeout(deb); deb = setTimeout(load, 250); };
sb.channel('wr-live')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'wr_base' }, reload)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'wr_bookings' }, reload)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'wr_skips' }, reload)
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wr_changes' }, p => {
    const c = p.new || {};
    if (!(me && c.who === me.name)) toast({ text: String(c.text || ''), who: String(c.who || ''), week: c.week ? String(c.week) : '' });
    loadChanges();
  })
  .subscribe();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); loadChanges(); } });

/* ---------- layout ---------- */
function lanes(list) {
  const m = new Map(); let group = [], gEnd = -1, ends = [];
  const flush = () => { const n = Math.max(1, ends.length); group.forEach(b => (m.get(b.id).n = n)); group = []; ends = []; };
  for (const b of list) {
    if (group.length && b.start >= gEnd) flush();
    let l = ends.findIndex(e => e <= b.start);
    if (l < 0) { l = ends.length; ends.push(b.end); } else ends[l] = b.end;
    m.set(b.id, { l, n: 1 }); group.push(b); gEnd = Math.max(gEnd, b.end);
  }
  flush(); return m;
}

/* ---------- render ---------- */
function setTitle() {
  let t;
  if (S.view === 'day') t = parse(S.date).toLocaleDateString(undefined, mq.matches ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  else if (S.view === 'month') t = parse(S.month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  else {
    const end = addDays(S.week, 5), a = parse(S.week), z = parse(end);
    t = a.getMonth() === z.getMonth() ? a.toLocaleDateString(undefined, { month: 'short' }) + ' ' + a.getDate() + ' – ' + z.getDate() + ', ' + z.getFullYear() : md(S.week) + ' – ' + md(end) + ', ' + z.getFullYear();
  }
  $('#wk').textContent = t;
  $('#now').disabled = S.view === 'day' ? S.date === todayD : S.view === 'week' ? S.week === thisMon : S.month === thisMonth;
  $('#prev').setAttribute('aria-label', 'Previous ' + S.view); $('#next').setAttribute('aria-label', 'Next ' + S.view);
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === S.view)));
}
function render() {
  setTitle();
  $('#key').hidden = S.view === 'month'; $('#keyoff').hidden = fullBreak();
  if (S.view === 'month') renderMonth(); else renderGrid(S.view === 'day' ? [dayIdx(S.date)] : [0, 1, 2, 3, 4, 5]);
  renderSide();
}
function renderGrid(days) {
  const single = days.length === 1, narrow = mq.matches, tight = narrow && !single;
  const HRS = hours();
  const ROW = narrow ? 16 : 20, tk = ymd(today), nowMin = today.getHours() * 60 + today.getMinutes();
  let h = '<div class="dh g"></div>' + days.map(i => { const k = addDays(S.week, i); return single ? `<div class="dh${k === tk ? ' td' : ''}"><span>${DAYL[i]}</span><b>${parse(k).getDate()}</b></div>` : `<button type="button" class="dh go${k === tk ? ' td' : ''}" data-date="${k}" aria-label="Open ${DAYL[i]} ${md(k)}"><span>${DAYS[i]}</span><b>${parse(k).getDate()}</b></button>`; }).join('');
  for (const w of days.some(breakDay) ? BREAK_BANDS : BANDS) {
    if (single && !(HRS[days[0]] || []).some(([a, b]) => a < w.b && b > w.a)) continue;
    const lo = single ? Math.max(w.a, Math.min(...HRS[days[0]].filter(([a, b]) => a < w.b && b > w.a).map(r => r[0]))) : w.a;
    const hi = single ? Math.min(w.b, Math.max(...HRS[days[0]].filter(([a, b]) => a < w.b && b > w.a).map(r => r[1]))) : w.b;
    const rows = (hi - lo) / STEP, y = m => (m - lo) / STEP * ROW;
    h += `<div class="bl">${w.label} <em>${tight ? '' : single ? rng(lo, hi) : w.sub + (w === BREAK_BANDS[0] && !fullBreak() ? ' through ' + md(BREAK.to) : '')}</em></div>`;
    h += `<div class="gt" style="height:${rows * ROW}px">${Array.from({ length: rows }, (_, r) => { const m = lo + r * STEP; return m % 30 ? '' : `<span style="top:${y(m)}px">${tight ? lab(m).replace(/ [AP]M/, '') : lab(m)}</span>`; }).join('')}</div>`;
    for (const i of days) {
      const k = addDays(S.week, i);
      let off = '', cur = lo;
      for (const [oa, ob] of (HRS[i] || []).filter(([oa, ob]) => oa < hi && ob > lo)) { if (oa > cur) off += `<div class="off" style="top:${y(cur)}px;height:${y(oa) - y(cur)}px"></div>`; cur = Math.max(cur, ob); }
      if (cur < hi) off += `<div class="off" style="top:${y(cur)}px;height:${y(hi) - y(cur)}px"></div>`;
      const slots = Array.from({ length: rows }, (_, r) => { const m = lo + r * STEP; return HRS[i].some(([p, q]) => m >= p && m < q) ? `<button type="button" class="slot${m % 60 ? '' : ' hr'}" style="top:${y(m)}px;height:${ROW}px" data-day="${i}" data-at="${m}" aria-label="Book ${DAYL[i]} ${tm(m)}"></button>` : ''; }).join('');
      const list = S.items.filter(b => b.day === i && b.start >= lo && b.start < hi).sort((p, q) => p.start - q.start || p.end - q.end);
      const L = lanes(list);
      const evs = list.map(b => {
        const s = sp(b.sport), p = L.get(b.id), e2 = Math.min(b.end, hi), compact = tight || (p.n > 1 && !single);
        const ht = Math.max(2 * ROW - 2, y(e2) - y(b.start) - 2);
        const note = b.note && !tight && (single || ht > 3 * ROW) ? `<em>${esc(b.note)}</em>` : '';
        return `<button type="button" class="ev${b.rec ? '' : ' one'}${single ? ' wide' : ''}${S.filter && S.filter !== b.sport ? ' dim' : ''}" data-id="${esc(b.id)}" title="${esc(s.n + ' · ' + rng(b.start, b.end) + (b.note ? ' · ' + b.note : '') + (b.rec ? '' : ' · this week only'))}" style="--c:${s.c};top:${y(b.start) + 1}px;height:${ht}px;left:calc(${p.l / p.n * 100}% + 2px);width:calc(${100 / p.n}% - 4px)"><b>${esc(compact ? s.a : s.n)}</b><span>${tight ? short(b.start, b.end) : rng(b.start, b.end)}${single && !b.rec ? ' · this week only' : ''}</span>${note}</button>`;
      }).join('');
      const nl = k === tk && nowMin >= lo && nowMin < hi ? `<div class="now" style="top:${y(nowMin)}px"></div>` : '';
      h += `<div class="col${k === tk && !single ? ' tc' : ''}" style="height:${rows * ROW}px">${off}${slots}${evs}${nl}</div>`;
    }
  }
  const c = $('#cal'); c.className = 'cal'; c.style.gridTemplateColumns = `var(--gut) repeat(${days.length},minmax(0,1fr))`; c.innerHTML = h;
}
function renderMonth() {
  const mth = parse(S.month).getMonth(), narrow = mq.matches, tk = ymd(today), max = narrow ? 3 : 4;
  let h = DAYS.map(d => `<div class="mh">${d}</div>`).join('');
  for (const wk of monthWeeks()) {
    const items = S.byWeek.get(wk)?.items || [];
    for (let i = 0; i < ND; i++) {
      const k = addDays(wk, i), out = parse(k).getMonth() !== mth;
      const list = items.filter(b => b.day === i).sort((p, q) => p.start - q.start);
      const chips = list.slice(0, max).map(b => { const s = sp(b.sport); return `<span class="mc${b.rec ? '' : ' one'}${S.filter && S.filter !== b.sport ? ' dim' : ''}" style="--c:${s.c}">${narrow ? esc(s.a) : `<i>${tm(b.start).replace(' AM', 'a').replace(' PM', 'p')}</i> ${esc(s.n)}`}</span>`; }).join('')
        + (list.length > max ? `<span class="more">+${list.length - max} more</span>` : '');
      h += `<button type="button" class="md${out ? ' out' : ''}${k === tk ? ' td' : ''}" data-date="${k}" aria-label="${esc(DAYL[i] + ' ' + md(k) + ', ' + list.length + ' sessions')}"><b>${parse(k).getDate()}</b>${chips}</button>`;
    }
  }
  const c = $('#cal'); c.className = 'mon'; c.style.gridTemplateColumns = ''; c.innerHTML = h;
}

function renderSide() {
  $('#totwk').textContent = S.week === thisMon ? 'this week' : 'week of ' + md(S.week);
  const hrs = SPORTS.map(s => { const l = S.items.filter(b => b.sport === s.k); return { s, h: l.reduce((t, b) => t + (b.end - b.start) / 60, 0), n: l.length }; });
  const max = Math.max(1, ...hrs.map(x => x.h)), tot = hrs.reduce((t, x) => t + x.h, 0);
  $('#tot').innerHTML = hrs.map(({ s, h, n }) => `<div class="tr"><span class="nm"><i class="dot" style="background:${s.c}"></i>${s.n}</span><span class="m"><i style="width:${h / max * 100}%;background:${s.c}"></i></span><span class="v">${h ? (+h.toFixed(2)) + ' hr' : '—'}</span></div>`).join('')
    + `<div class="tsum">${+tot.toFixed(2)} hours · ${S.items.length} sessions</div>`;
  const off = S.base.filter(b => S.skips.has(b.rid)).sort((p, q) => p.day - q.day || p.start - q.start);
  $('#offcard').hidden = !off.length;
  $('#offwk').textContent = S.week === thisMon ? 'this week' : 'week of ' + md(S.week);
  $('#off').innerHTML = off.map(b => `<div class="offr"><i class="dot" style="background:${sp(b.sport).c}"></i><span>${esc(sp(b.sport).n)} · ${DAYS[b.day]} ${short(b.start, b.end)}</span><button type="button" class="btn ghost" data-restore="${esc(b.rid)}">Restore</button></div>`).join('');
}

/* ---------- changes + alerts ---------- */
const unread = () => S.changes.filter(c => !(me && c.who === me.name) && (S.seen ? c.at > S.seen : Date.now() - c.at < 3 * 864e5));
function renderBell() { const n = unread().length, b = $('#badge'); b.hidden = !n; b.textContent = n > 9 ? '9+' : n; }
const feedHTML = list => list.length ? list.map(c => `<div class="fi${unread().includes(c) ? ' new' : ''}"><i class="dot" style="background:${c.sport ? sp(c.sport).c : 'var(--gold)'}"></i><div><p>${esc(c.text)}</p><small>${esc(c.who || 'A coach')} · ${ago(c.at)}${c.week ? ' · week of ' + esc(md(c.week)) : ' · every week'}</small></div></div>`).join('') : '<p class="empty">No changes yet.</p>';
function renderFeed() { $('#recent').innerHTML = feedHTML(S.changes.slice(0, 5)); $('#feed').innerHTML = feedHTML(S.changes); }
function markSeen() { S.seen = Date.now(); ls.set('wr-seen', S.seen); renderBell(); }
let tT = null, tWeek = null;
function toast(c) {
  $('#tt').innerHTML = '<b>Schedule change</b> — ' + esc(c.text) + (c.who ? ' <span style="opacity:.75">(' + esc(c.who) + ')</span>' : '');
  tWeek = c.week; $('#toast').hidden = false;
  clearTimeout(tT); tT = setTimeout(() => ($('#toast').hidden = true), 10000);
}
$('#tgo').addEventListener('click', () => { $('#toast').hidden = true; if (tWeek && tWeek !== S.week) { if (S.view === 'day') S.view = 'week'; go(tWeek); } openOv('ch'); markSeen(); });
$('#bell').addEventListener('click', () => { renderFeed(); openOv('ch'); markSeen(); });
$('#allch').addEventListener('click', () => { renderFeed(); openOv('ch'); markSeen(); });

const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(ch => ch.charCodeAt(0))); };
let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(r => { swReg = r; alertsUI(); }).catch(() => {});
async function currentSub() { try { return swReg ? await swReg.pushManager.getSubscription() : null; } catch (e) { return null; } }
function setTop(on) {
  const tb = $('#alt'); tb.hidden = false; tb.classList.toggle('on', on);
  tb.querySelector('.al-d').textContent = on ? 'Alerts on' : 'Turn on alerts';
  tb.querySelector('.al-m').textContent = on ? 'On' : 'Alerts';
  tb.setAttribute('aria-label', on ? 'Alerts are on for this device' : 'Turn on alerts');
}
async function alertsUI() {
  const btn = $('#alerts'), t = $('#altext');
  if (isIOS && !standalone) { t.textContent = 'On iPhone: tap the Share button, choose "Add to Home Screen", then open Weight Room from your home screen and turn on alerts there.'; btn.hidden = true; setTop(false); return; }
  if (!pushOK) { t.textContent = 'This browser can’t show alerts. Tap Email alerts at the top to get emails instead.'; btn.hidden = true; $('#alt').hidden = true; return; }
  const sub = await currentSub();
  btn.hidden = false;
  if (sub && Notification.permission === 'granted') { t.textContent = 'Alerts are on for this device. You’ll be notified whenever any team’s time changes.'; btn.textContent = 'Turn off alerts'; btn.className = 'btn ghost wide'; btn.dataset.on = '1'; setTop(true); }
  else if (Notification.permission === 'denied') { t.textContent = 'Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.'; btn.textContent = 'Turn on alerts'; btn.className = 'btn pri wide'; btn.dataset.on = ''; setTop(false); }
  else { t.textContent = 'Get a notification on your phone or computer whenever any team’s weight room time changes.'; btn.textContent = 'Turn on alerts'; btn.className = 'btn pri wide'; btn.dataset.on = ''; setTop(false); }
}
$('#alt').addEventListener('click', () => {
  if (isIOS && !standalone) return openOv('ios');
  if ($('#alt').classList.contains('on')) return document.querySelector('.alerts').scrollIntoView({ behavior: 'smooth', block: 'center' });
  toggleAlerts();
});
$('#alerts').addEventListener('click', () => toggleAlerts());
async function toggleAlerts() {
  const btn = $('#alerts'); btn.disabled = true;
  try {
    if (btn.dataset.on) {
      const sub = await currentSub();
      if (sub) { await sb.rpc('wr_unsubscribe', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
    } else {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        const reg = swReg || await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
        const j = sub.toJSON();
        const { error } = await sb.rpc('wr_subscribe', { p_endpoint: j.endpoint, p_sub: j });
        if (error) throw error;
        fetch(SB_URL + '/functions/v1/wr-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, body: JSON.stringify({ test: true, endpoint: j.endpoint }) }).catch(() => {});
      }
    }
  } catch (e) { $('#altext').textContent = 'Could not change alerts on this device. Please try again.'; btn.disabled = false; alertsUI(); return; }
  btn.disabled = false; alertsUI();
}

/* ---------- overlays ---------- */
function openOv(n) { $('#ov-' + n).hidden = false; }
function closeOv(n) { $('#ov-' + n).hidden = true; if (n === 'ed') S.edit = null; }
document.querySelectorAll('.ov').forEach(ov => {
  const n = ov.id.slice(3);
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) closeOv(n); });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.ov').forEach(o => { if (!o.hidden) closeOv(o.id.slice(3)); }); });

/* ---------- coach sign-in ---------- */
const sportOpts = SPORTS.map(s => `<option value="${s.k}">${s.n}</option>`).join('');
$('#ss').innerHTML += sportOpts; $('#filter').innerHTML += sportOpts; $('#fs').innerHTML = sportOpts;
$('#filter').value = SP[S.filter] ? S.filter : '';
function acctUI() { $('#acctl').textContent = me ? me.name : 'Email alerts'; }
let after = null;
function needSignIn(then) { after = then || null; $('#sn').value = me?.name || ''; $('#sem').value = me?.email || ''; $('#sal').checked = me ? me.alerts !== false : true; $('#ss').value = me?.sport || ''; $('#sc').value = ''; $('#swarn').textContent = ''; openOv('in'); setTimeout(() => $('#sn').focus(), 50); }
$('#acct').addEventListener('click', () => {
  if (!me) return needSignIn();
  $('#acn').textContent = me.name; $('#acs').textContent = (me.sport ? sp(me.sport).n + ' · ' : '') + 'Signed in on this device for email alerts.';
  $('#acem').value = me.email || ''; $('#acal').checked = !!(me.email && me.alerts !== false);
  $('#acwarn').textContent = ''; $('#pc1').value = $('#pc2').value = ''; openOv('ac');
});
$('#signin').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#sn').value.trim().slice(0, 40), email = $('#sem').value.trim(), code = $('#sc').value, sport = $('#ss').value, alerts = $('#sal').checked;
  const w = $('#swarn'); w.className = 'warn err';
  if (!name) { w.textContent = 'Enter your name so other coaches know who made a change.'; return; }
  if (!okEmail(email)) { w.textContent = 'Enter a valid email address.'; return; }
  if (!code) { w.textContent = 'Enter the coaches passcode.'; return; }
  $('#sgo').disabled = true;
  const { data, error } = await sb.rpc('wr_register', { p_code: code, p_name: name, p_email: email, p_sport: sport, p_alerts: alerts });
  $('#sgo').disabled = false;
  if (error) { w.textContent = /passcode/i.test(error.message) ? 'That passcode isn’t right.' : /email/i.test(error.message) ? 'Enter a valid email address.' : 'Could not reach the server. Try again.'; return; }
  me = { name, code, sport, email: data.email, alerts }; ls.set('wr-coach', JSON.stringify(me));
  acctUI(); closeOv('in');
  const f = after; after = null; if (f) f();
});
$('#acsave').addEventListener('click', async () => {
  const w = $('#acwarn'); w.className = 'warn err';
  if (!okEmail($('#acem').value)) { w.textContent = 'Enter a valid email address.'; return; }
  const on = $('#acal').checked;
  $('#acsave').disabled = true;
  const { data, error } = await sb.rpc('wr_register', { p_code: me.code, p_name: me.name, p_email: $('#acem').value.trim(), p_sport: me.sport || '', p_alerts: on });
  $('#acsave').disabled = false;
  if (error) { w.textContent = /passcode/i.test(error.message) ? 'The coaches passcode has changed. Sign out and sign back in.' : 'Could not save. Try again.'; return; }
  me.email = data.email; me.alerts = on; ls.set('wr-coach', JSON.stringify(me));
  w.className = 'warn'; w.textContent = on ? 'Saved. You\u2019ll get an email whenever the schedule changes.' : 'Saved. Email alerts are off.';
});
$('#out').addEventListener('click', () => { me = null; ls.del('wr-coach'); acctUI(); closeOv('ac'); });
$('#pcgo').addEventListener('click', async () => {
  const w = $('#acwarn'); w.className = 'warn err';
  const { error } = await sb.rpc('wr_set_code', { p_old: $('#pc1').value, p_new: $('#pc2').value });
  if (error) { w.textContent = /6 characters/.test(error.message) ? 'New passcode must be at least 6 characters.' : 'Current passcode isn’t right.'; return; }
  me.code = $('#pc2').value; ls.set('wr-coach', JSON.stringify(me));
  w.className = 'warn'; w.textContent = 'Passcode updated. Share the new one with the other coaches.';
});

/* ---------- editor ---------- */
const fs = $('#fs'), fd = $('#fd'), fa = $('#fa'), fb = $('#fb'), fn = $('#fn'), fall = $('#fall'), frep = $('#frep');
const when = (d, a, b) => `${DAYS[d]} ${md(addDays(S.week, d))}, ${rng(a, b)}`;
const every = (d, a, b) => `${DAYL[d]}s ${rng(a, b)}`;
const scopeVal = () => (document.querySelector('input[name=sc]:checked') || {}).value || 'week';
// Sessions that repeat every week always use the regular hours, even when edited from a no-school week.
const everyWeek = () => S.edit ? (S.edit[0] === 'b' && scopeVal() === 'all') : frep.checked;
// A Monday–Friday booking has to fit all five days, so it uses the regular hours if any of them is a school day.
const mixedWeek = () => isBreak() && !WD.every(breakDay);
const edHours = () => everyWeek() || (fall.checked && mixedWeek()) ? OPEN : hours();
function fillDays() { fd.innerHTML = DAYL.map((d, i) => `<option value="${i}">${d}, ${md(addDays(S.week, i))}</option>`).join(''); }
function fillStarts(want) {
  const d = +fd.value, st = (edHours()[d] || []).flatMap(([a, b]) => Array.from({ length: (b - a) / STEP }, (_, r) => a + r * STEP));
  fa.innerHTML = st.map(m => `<option value="${m}">${tm(m)}</option>`).join('');
  fa.value = String(st.includes(want) ? want : (st.includes(900) ? 900 : st[0]));
  $('#allw').hidden = !!S.edit || d === 5; if (d === 5) fall.checked = false;
}
function fillEnd(want) {
  const a = +fa.value, w = winOf(a, +fd.value), opts = [];
  for (let m = a + STEP; m <= w.b; m += STEP) opts.push(m);
  fb.innerHTML = opts.map(m => `<option value="${m}">${tm(m)}</option>`).join('');
  fb.value = String(opts.includes(want) ? want : (opts.includes(a + 60) ? a + 60 : opts[opts.length - 1]));
}
function check() {
  const day = +fd.value, a = +fa.value, b = +fb.value, sport = fs.value;
  const ds = fall.checked && !S.edit ? WD : [day];
  const hit = S.items.filter(x => x.id !== S.edit && ds.includes(x.day) && x.start < b && a < x.end);
  const same = hit.filter(x => x.sport === sport), other = hit.filter(x => x.sport !== sport);
  let t = isBreak() && everyWeek() ? 'Every-week times use the regular school hours. ' : fall.checked && mixedWeek() ? 'This week has a school day, so Monday–Friday uses the regular hours. ' : '';
  if (same.length) t += `${sp(sport).n} already has time that overlaps this. `;
  if (other.length) t += `Shares the room with ${[...new Set(other.map(x => sp(x.sport).n + ' (' + DAYS[x.day] + ' ' + short(x.start, x.end) + ')'))].join(', ')}.`;
  const w = $('#warn'); w.className = 'warn'; w.textContent = t;
}
function openEditor(o) {
  $('#whow').hidden = !!me; $('#fw').value = ls.get('wr-name') || '';
  fillDays();
  const b = o.id ? S.items.find(x => x.id === o.id) : null;
  S.edit = b ? b.id : null;
  $('#edt').textContent = b ? (b.rec ? 'Edit base-schedule session' : 'Edit this week’s session') : 'Book the weight room';
  $('#fdel').hidden = !b; fall.checked = false; frep.checked = false;
  $('#repw').hidden = !!b; $('#scope').hidden = !(b && b.rec); $('#scw').textContent = md(S.week);
  document.querySelector('input[name=sc][value=week]').checked = true;
  fs.value = b ? (SP[b.sport] ? b.sport : 'football') : (me?.sport || S.filter || 'football');
  fd.value = String(b ? b.day : (o.day ?? 0));
  fillStarts(b ? b.start : (o.at ?? 900)); fillEnd(b ? b.end : undefined);
  fn.value = b ? b.note : '';
  check(); openOv('ed');
}
fa.addEventListener('change', () => { fillEnd(+fb.value); check(); });
fd.addEventListener('change', () => { fillStarts(+fa.value); fillEnd(+fb.value); check(); });
frep.addEventListener('change', () => { fillStarts(+fa.value); fillEnd(+fb.value); check(); });
document.querySelectorAll('input[name=sc]').forEach(x => x.addEventListener('change', () => { fillStarts(+fa.value); fillEnd(+fb.value); check(); }));
fall.addEventListener('change', () => { fillStarts(+fa.value); fillEnd(+fb.value); check(); });
[fs, fb].forEach(el => el.addEventListener('change', check));

function diffText(old, sport, day, start, end, note, fmt) {
  const moved = old.day !== day || old.start !== start || old.end !== end;
  if (old.sport !== sport) return `${sp(old.sport).n} slot ${fmt(old.day, old.start, old.end)} is now ${sp(sport).n}${moved ? ' at ' + fmt(day, start, end) : ''}`;
  if (moved) return `${sp(sport).n} moved from ${fmt(old.day, old.start, old.end)} to ${fmt(day, start, end)}`;
  return `${sp(sport).n} updated ${fmt(day, start, end)}${note ? ' — ' + note : ''}`;
}
const whoami = () => me ? me.name : ($('#fw').value.trim().slice(0, 40) || ls.get('wr-name') || 'Someone');
async function apply(ops, msg, sport, week) {
  const who = whoami();
  if (!me && who !== 'Someone') ls.set('wr-name', who);
  const { error } = await sb.rpc('wr_apply', { p_code: '', p_who: who, p_ops: ops, p_msg: msg, p_sport: sport || '', p_week: week || null });
  if (error) throw new Error(error.message || 'Could not save.');
  load(); loadChanges();
}
const busy = v => { $('#fsave').disabled = v; $('#fdel').disabled = v; $('#fsave').textContent = v ? 'Saving…' : 'Save'; };
const fail = e => { const w = $('#warn'); w.className = 'warn err'; w.textContent = e.message; };

$('#ed').addEventListener('submit', async e => {
  e.preventDefault();
  const sport = fs.value, day = +fd.value, start = +fa.value, end = +fb.value, note = fn.value.trim().slice(0, 60);
  if (!(end > start)) return;
  const r = { sport, day, start_min: start, end_min: end, note };
  busy(true);
  try {
    if (S.edit) {
      const old = S.items.find(x => x.id === S.edit);
      if (old.rec && scopeVal() === 'all') await apply([{ t: 'base', op: 'upsert', row: { ...r, id: old.rid } }], diffText(old, sport, day, start, end, note, every) + ' (every week)', sport, null);
      else if (old.rec) await apply([{ t: 'skip', row: { week: S.week, base_id: old.rid } }, { t: 'booking', op: 'upsert', row: { ...r, week: S.week } }], diffText(old, sport, day, start, end, note, when) + ' (this week only)', sport, S.week);
      else await apply([{ t: 'booking', op: 'upsert', row: { ...r, id: old.rid, week: S.week } }], diffText(old, sport, day, start, end, note, when), sport, S.week);
    } else {
      const ds = fall.checked && day < 5 ? WD : [day], rep = frep.checked;
      const ops = ds.map(d => rep ? { t: 'base', op: 'upsert', row: { ...r, day: d } } : { t: 'booking', op: 'upsert', row: { ...r, day: d, week: S.week } });
      const msg = rep ? `${sp(sport).n} added to the base schedule: ${ds.length > 1 ? 'Mon–Fri' : DAYL[day] + 's'}, ${rng(start, end)} (every week)`
        : ds.length > 1 ? `${sp(sport).n} booked Mon–Fri, ${rng(start, end)} (week of ${md(S.week)})` : `${sp(sport).n} booked ${when(day, start, end)}`;
      await apply(ops, msg, sport, rep ? null : S.week);
    }
    closeOv('ed'); setStatus('Saved. Everyone has been notified.'); setTimeout(() => setStatus(''), 4000);
  } catch (err) { fail(err); }
  busy(false);
});
$('#fdel').addEventListener('click', async () => {
  const old = S.items.find(x => x.id === S.edit); if (!old) return;
  busy(true);
  try {
    if (old.rec && scopeVal() === 'all') await apply([{ t: 'base', op: 'delete', row: { id: old.rid } }], `${sp(old.sport).n} removed from the base schedule: ${every(old.day, old.start, old.end)} (every week)`, old.sport, null);
    else if (old.rec) await apply([{ t: 'skip', row: { week: S.week, base_id: old.rid } }], `${sp(old.sport).n} off ${when(old.day, old.start, old.end)} this week only — time is open`, old.sport, S.week);
    else await apply([{ t: 'booking', op: 'delete', row: { id: old.rid } }], `${sp(old.sport).n} removed ${when(old.day, old.start, old.end)} — time is open`, old.sport, S.week);
    closeOv('ed'); setStatus('Removed. Everyone has been notified.'); setTimeout(() => setStatus(''), 4000);
  } catch (err) { fail(err); }
  busy(false);
});
$('#off').addEventListener('click', async e => {
  const id = e.target.closest('[data-restore]')?.dataset.restore; if (!id) return;
  const b = S.base.find(x => x.rid === id); if (!b) return;
  const go = async () => { try { await apply([{ t: 'unskip', row: { week: S.week, base_id: id } }], `${sp(b.sport).n} back on ${when(b.day, b.start, b.end)}`, b.sport, S.week); } catch (err) { setStatus(err.message); } };
  go();
});

/* ---------- toolbar ---------- */
function go(d) {
  const wk = S.week, mo = S.month; setDate(d);
  if (location.search) history.replaceState(null, '', location.pathname);
  if (S.week !== wk || S.month !== mo) { S.loaded = false; S.items = []; S.skips = new Set(); S.byWeek = new Map(); render(); load(); } else render();
}
function setView(v) { S.view = v; ls.set('wr-view', v); if (v === 'week' && S.date === S.week && S.week === thisMon) S.date = todayD; render(); load(); }
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
function step(dir) {
  if (S.view === 'day') { let d = addDays(S.date, dir); if (parse(d).getDay() === 0) d = addDays(d, dir); go(d); }
  else if (S.view === 'week') go(addDays(S.date, 7 * dir));
  else { const f = parse(S.month); go(ymd(new Date(f.getFullYear(), f.getMonth() + dir, 1))); }
}
$('#cal').addEventListener('click', e => {
  const mdc = e.target.closest('[data-date]'); if (mdc) { S.view = 'day'; ls.set('wr-view', 'day'); go(mdc.dataset.date); load(); return; }
  const ev = e.target.closest('.ev'); if (ev) return openEditor({ id: ev.dataset.id });
  const sl = e.target.closest('.slot'); if (sl) openEditor({ day: +sl.dataset.day, at: +sl.dataset.at });
});
$('#add').addEventListener('click', () => openEditor({ day: S.view === 'day' || S.week === thisMon ? dayIdx(S.date) : 0, at: 900 }));
$('#prev').addEventListener('click', () => step(-1));
$('#next').addEventListener('click', () => step(1));
$('#now').addEventListener('click', () => go(todayD));
$('#filter').addEventListener('change', e => { S.filter = e.target.value; ls.set('wr-filter', S.filter); render(); });
$('#print').addEventListener('click', () => window.print());
$('#share').addEventListener('click', async () => {
  let t = `La Salle Weight Room — week of ${md(S.week)}\n`;
  for (let i = 0; i < ND; i++) {
    const l = S.items.filter(b => b.day === i).sort((p, q) => p.start - q.start);
    t += `\n${DAYL[i]} ${md(addDays(S.week, i))}\n` + (l.length ? l.map(b => `• ${rng(b.start, b.end)} – ${sp(b.sport).n}${b.note ? ' (' + b.note + ')' : ''}`).join('\n') : '• Open') + '\n';
  }
  t += `\nLive schedule: ${location.origin}`;
  try { await navigator.clipboard.writeText(t); setStatus('Copied. Paste it into the coaches’ group text or email.'); }
  catch (e) { setStatus('Your browser blocked copying.'); }
  setTimeout(() => setStatus(''), 4000);
});
const barH = () => document.documentElement.style.setProperty('--bar', $('.bar').offsetHeight + 'px');
(mq.addEventListener ? mq.addEventListener('change', () => { render(); barH(); }) : mq.addListener(render));
addEventListener('resize', barH);
setInterval(() => { today.setTime(Date.now()); render(); renderFeed(); }, 60000);

/* ---------- start ---------- */
acctUI(); render(); barH(); load(); loadChanges(); alertsUI();
const unsubTok = new URLSearchParams(location.search).get('unsub');
if (unsubTok && /^[0-9a-f-]{36}$/i.test(unsubTok)) {
  history.replaceState(null, '', location.pathname);
  sb.rpc('wr_email_unsub', { p_token: unsubTok }).then(({ data }) => {
    $('#tt').textContent = data ? `Done \u2014 ${data} won\u2019t get weight room emails anymore. Tap Email alerts at the top to turn them back on.` : 'That link has already been used. You\u2019re not getting weight room emails.';
    tWeek = null; $('#tgo').textContent = 'OK'; $('#toast').hidden = false;
  });
}
})();
