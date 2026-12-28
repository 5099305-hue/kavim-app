'use strict';

/* ---------- קבועים ---------- */
const API = 'https://fcegntdrefsqvxesvkfx.supabase.co/functions/v1/kavim';
const LS = {
  key: 'kavim.key',
  mock: 'kavim.mock',
  runs: 'kavim.runs',          // 2 התוצאות האחרונות בלבד
  pending: 'kavim.pending',    // בדיקה שהופעלה וממתינה לתוצאה
  mockTriggers: 'kavim.mockTriggers'
};
const KEEP_RUNS = 2;
const POLL_MS = 15000;
const MOCK_POLL_MS = 2000;
const MOCK_DELAY_MS = 5000;
const POLL_CAP_MS = 10 * 60 * 1000;

const STATUS_LABEL = {
  running: 'הבדיקה רצה בענן…',
  no_new_file: 'אין קובץ חדש ממשרד התחבורה מאז הבדיקה הקודמת',
  no_changes: 'יש קובץ חדש, אבל אין שינויים בקווי טבריה',
  changes: 'נמצאו שינויים בקווים',
  first_snapshot: 'נשמר עותק ראשון להשוואה (בבדיקה הבאה יוצגו שינויים)',
  error: 'הבדיקה נכשלה'
};
const STATUS_SHORT = {
  running: 'רצה', no_new_file: 'אין קובץ חדש', no_changes: 'אין שינויים',
  changes: 'יש שינויים', first_snapshot: 'עותק ראשון', error: 'שגיאה'
};
const ITEM_KIND = {
  start: 'תחנת מוצא', end: 'תחנת יעד', first_board: 'עלייה ראשונה',
  stops_added: 'תחנות נוספו', stops_removed: 'תחנות בוטלו',
  pickup: 'עלייה', dropoff: 'ירידה', rename: 'שינוי שם',
  shape: 'מסלול', frequency: 'תדירות',
  route_added: 'כיוון חדש', route_removed: 'כיוון בוטל'
};
const CHANGE_KIND = { changed: 'שונה', route_added: 'כיוון חדש', route_removed: 'כיוון בוטל' };

/* ---------- עזרים ---------- */
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => {
  const dt = new Date(d);
  if (isNaN(dt)) return esc(d || '');
  return new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(dt);
};
const getKey = () => localStorage.getItem(LS.key) || '';
// מצב הדגמה פעיל כברירת מחדל עד שהשרת מוכן; אפשר לכבות בהגדרות
const isMock = () => localStorage.getItem(LS.mock) === '1'; // ברירת מחדל: נתונים אמיתיים
const readJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };

/* ---------- אחסון מינימלי: רק 2 הריצות האחרונות ---------- */
function slimRun(r) {
  if (!r) return r;
  const copy = { ...r };
  if (copy.diff) {
    // old/new הם תמונות מלאות ולא נחוצים לתצוגה; לא שומרים אותם בטלפון
    const { old, new: _n, ...rest } = copy.diff;
    copy.diff = rest;
  }
  return copy;
}
function saveRuns(runs) {
  const slim = (runs || []).slice(0, KEEP_RUNS).map(slimRun);
  localStorage.setItem(LS.runs, JSON.stringify(slim));
  return slim;
}
const cachedRuns = () => readJSON(LS.runs, []);

/* ---------- מצב הדגמה ---------- */
let sampleCache = null;
async function mockRuns() {
  if (!sampleCache) {
    const res = await fetch('sample-diff.json', { cache: 'no-store' });
    sampleCache = (await res.json()).runs || [];
  }
  const base = sampleCache;
  const triggers = readJSON(LS.mockTriggers, []);
  const now = Date.now();
  const cycle = ['changes', 'no_new_file', 'no_changes'];
  const extra = [];
  let id = Math.max(0, ...base.map((r) => r.id));
  triggers.forEach((t, i) => {
    id += 1;
    const created = new Date(t + MOCK_DELAY_MS).toISOString();
    if (now < t + MOCK_DELAY_MS) {
      extra.push({ id, created_at: new Date(t).toISOString(), status: 'running', summary: 'הבדיקה רצה בענן' });
      return;
    }
    const status = cycle[i % cycle.length];
    if (status === 'changes') {
      extra.push({ ...JSON.parse(JSON.stringify(base[0])), id, created_at: created });
    } else {
      extra.push({ id, created_at: created, status, gtfs_modified: base[0].gtfs_modified, summary: STATUS_LABEL[status], lines_changed: [], diff: null });
    }
  });
  return [...extra.reverse(), ...base].slice(0, 10);
}

/* ---------- API ---------- */
class ApiError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

async function apiFetch(action, method = 'GET') {
  const key = getKey();
  if (!key) throw new ApiError('חסר מפתח אפליקציה', 'nokey');
  let res;
  try {
    res = await fetch(`${API}?action=${action}`, { method, headers: { 'x-app-key': key } });
  } catch {
    throw new ApiError('אין חיבור לשרת. בדוק את החיבור לאינטרנט.', 'network');
  }
  if (res.status === 401 || res.status === 403) throw new ApiError('המפתח שגוי. עדכן אותו בהגדרות.', 'auth');
  let body = null;
  try { body = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new ApiError((body && (body.error || body.message)) || `שגיאת שרת (${res.status})`, 'server');
  return body || {};
}

async function fetchRuns() {
  const runs = isMock() ? await mockRuns() : ((await apiFetch('runs')).runs || []);
  // שומרים רק ריצות שהסתיימו (לא running) כדי שהשוואה תהיה על תוצאות
  saveRuns(runs.filter((r) => r.status !== 'running'));
  return runs;
}

async function triggerCheck() {
  if (isMock()) {
    const t = readJSON(LS.mockTriggers, []);
    t.push(Date.now());
    localStorage.setItem(LS.mockTriggers, JSON.stringify(t.slice(-5)));
    return { ok: true };
  }
  return apiFetch('trigger', 'POST');
}

/* ---------- מעקב אחרי בדיקה שהופעלה ---------- */
let pollTimer = null;
let lastRuns = null; // הרשימה המלאה מהבקשה האחרונה (בזיכרון בלבד)

function pending() { return readJSON(LS.pending, null); }

async function startCheck() {
  const btn = $('#checkBtn');
  if (btn) btn.disabled = true;
  try {
    const before = lastRuns || cachedRuns();
    await triggerCheck();
    localStorage.setItem(LS.pending, JSON.stringify({ at: Date.now(), ids: before.map((r) => r.id) }));
    renderHome();
    schedulePoll(isMock() ? MOCK_POLL_MS : POLL_MS);
  } catch (e) {
    if (btn) btn.disabled = false;
    showError(e);
  }
}

function schedulePoll(ms) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(pollOnce, ms);
}

async function pollOnce() {
  const p = pending();
  if (!p) return;
  if (Date.now() - p.at > POLL_CAP_MS) {
    localStorage.removeItem(LS.pending);
    if (route().name === 'home') renderHome({ notice: 'הבדיקה לוקחת יותר מ-10 דקות. נסה לרענן מאוחר יותר.' });
    return;
  }
  try {
    const runs = await fetchRuns();
    lastRuns = runs;
    const fresh = runs.find((r) => !p.ids.includes(r.id) && r.status !== 'running');
    if (fresh) {
      localStorage.removeItem(LS.pending);
      if (route().name === 'home') renderHome();
      return;
    }
  } catch (e) {
    if (e.code === 'auth' || e.code === 'nokey') { localStorage.removeItem(LS.pending); showError(e); return; }
    // תקלת רשת זמנית: ממשיכים לנסות
  }
  if (route().name === 'home') updateProgress();
  schedulePoll(isMock() ? MOCK_POLL_MS : POLL_MS);
}

/* ---------- ניתוב ---------- */
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const parts = h.split('/');
  if (parts[0] === 'report') return { name: 'report', id: parts[1] };
  if (parts[0] === 'video') return { name: 'video', line: parts[1], dir: parts.slice(2).join('/') };
  if (parts[0] === 'settings') return { name: 'settings' };
  return { name: 'home' };
}
const go = (hash) => { location.hash = hash; };

function setChrome(title, showBack) {
  $('#title').textContent = title;
  $('#backBtn').hidden = !showBack;
  $('#mockBanner').hidden = !isMock();
  document.title = title === 'בדיקת קווים טבריה' ? title : `${title} · קווים`;
}

function render() {
  const r = route();
  if (r.name !== 'settings' && !isMock() && !getKey()) {
    return renderSettings({ notice: 'כדי להתחיל, הזן את מפתח האפליקציה.' });
  }
  if (r.name === 'report') return renderReport(r.id);
  if (r.name === 'video') return renderVideo(r.line, r.dir);
  if (r.name === 'settings') return renderSettings();
  return renderHome({ refresh: true });
}

function showError(e) {
  const box = $('#errorBox');
  const msg = esc(e && e.message ? e.message : String(e));
  if (box) { box.innerHTML = msg; box.hidden = false; } else alert(e.message || e);
}

/* ---------- מסך בית ---------- */
function runCard(run, { full = true } = {}) {
  if (!run) return '<div class="card empty">עוד לא בוצעה בדיקה. לחץ על "בדוק עכשיו".</div>';
  const st = run.status || 'error';
  const lines = (run.lines_changed || []).length ? `<div class="row"><span class="muted">קווים:</span> ${(run.lines_changed).map((l) => `<span class="line-num" style="min-width:36px;height:36px;font-size:1rem">${esc(l)}</span>`).join('')}</div>` : '';
  const hasReport = st === 'changes' && run.diff && (run.diff.changes || []).length;
  return `
    <div class="card stack">
      <div class="row"><span class="status ${esc(st)}">${esc(STATUS_SHORT[st] || st)}</span><span class="muted">${fmtDate(run.created_at)}</span></div>
      <h2>${esc(STATUS_LABEL[st] || st)}</h2>
      ${run.summary && run.summary !== STATUS_LABEL[st] ? `<div>${esc(run.summary)}</div>` : ''}
      ${full ? lines : ''}
      ${full && run.gtfs_modified ? `<div class="muted">קובץ משרד התחבורה עודכן: ${fmtDate(run.gtfs_modified)}</div>` : ''}
      ${hasReport ? `<button class="btn small" data-go="#report/${esc(run.id)}">לדוח השינויים</button>` : ''}
    </div>`;
}

function progressHTML() {
  const p = pending();
  if (!p) return '';
  const sec = Math.floor((Date.now() - p.at) / 1000);
  const mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
  return `<div class="card progress" id="progressCard">
      <div class="spinner" aria-hidden="true"></div>
      <h2>הבדיקה רצה בענן</h2>
      <div>מוריד את קובץ משרד התחבורה ומשווה. זה לוקח בדרך כלל 3–5 דקות.</div>
      <div class="muted" id="elapsed">עברו ${mm}:${ss} דקות · אפשר לסגור את האפליקציה ולחזור</div>
    </div>`;
}
function updateProgress() {
  const el = $('#elapsed');
  if (!el || !pending()) return;
  const sec = Math.floor((Date.now() - pending().at) / 1000);
  el.textContent = `עברו ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} דקות · אפשר לסגור את האפליקציה ולחזור`;
}
let tickTimer = null;

async function renderHome(opts = {}) {
  setChrome('בדיקת קווים טבריה', false);
  const runs = lastRuns || cachedRuns();
  const p = pending();
  const done = runs.filter((r) => r.status !== 'running');
  $('#view').innerHTML = `
    <button class="btn big" id="checkBtn" ${p ? 'disabled' : ''}>${p ? 'בודק…' : 'בדוק עכשיו'}</button>
    <div class="notice" id="errorBox" ${opts.notice ? '' : 'hidden'}>${esc(opts.notice || '')}</div>
    ${progressHTML()}
    <h3 style="margin:20px 0 0">הבדיקה האחרונה</h3>
    ${runCard(done[0])}
    ${done[1] ? `<h3 style="margin:20px 0 0">הבדיקה הקודמת</h3>${runCard(done[1], { full: false })}` : ''}
  `;
  $('#checkBtn').onclick = startCheck;
  clearInterval(tickTimer);
  if (p) tickTimer = setInterval(updateProgress, 1000);

  if (opts.refresh) {
    try {
      lastRuns = await fetchRuns();
      if (route().name === 'home') renderHome();
    } catch (e) {
      if (route().name !== 'home') return;
      const msg = runs.length ? `${e.message} מוצגת התוצאה השמורה.` : e.message;
      const box = $('#errorBox'); box.textContent = msg; box.hidden = false;
    }
    if (p) schedulePoll(0);
  }
}

/* ---------- דוח ---------- */
function findRun(id) {
  const all = [...(lastRuns || []), ...cachedRuns()];
  return all.find((r) => String(r.id) === String(id));
}

function renderReport(id) {
  setChrome('דוח שינויים', true);
  const run = findRun(id);
  if (!run || !run.diff) {
    $('#view').innerHTML = `<div class="card empty">הדוח לא נמצא. בטלפון נשמרות רק 2 הבדיקות האחרונות.</div>`;
    return;
  }
  const changes = run.diff.changes || [];
  const groups = new Map();
  changes.forEach((c) => { const k = String(c.line); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); });
  const sorted = [...groups.keys()].sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b, 'he'));

  const html = sorted.map((line) => `
    <section class="line-group">
      <div class="line-head"><span class="line-num">${esc(line)}</span><h2>קו ${esc(line)}</h2><span class="muted">${groups.get(line).length === 1 ? 'כיוון אחד' : `${groups.get(line).length} כיוונים`}</span></div>
      ${groups.get(line).map((c) => `
        <div class="card">
          <div class="row" style="justify-content:space-between">
            <h3>${esc(c.name || `קו ${line}`)}</h3>
            <span class="badge k-${esc(c.kind)}">${esc(CHANGE_KIND[c.kind] || c.kind)}</span>
          </div>
          <div class="muted" dir="ltr" style="text-align:right">${esc(c.route_desc)}</div>
          <ul class="items">
            ${(c.items || []).map((it) => `<li><span class="badge k-${esc(it.kind)}">${esc(ITEM_KIND[it.kind] || it.kind)}</span><span class="txt">${esc(it.text)}</span></li>`).join('')}
          </ul>
          <button class="btn small secondary" data-go="#video/${encodeURIComponent(line)}/${encodeURIComponent(c.route_desc)}">🎬 הכן סרטון</button>
        </div>`).join('')}
    </section>`).join('');

  $('#view').innerHTML = `
    <div class="card"><div class="row"><span class="status ${esc(run.status)}">${esc(STATUS_SHORT[run.status] || run.status)}</span><span class="muted">${fmtDate(run.created_at)}</span></div>
      <div style="margin-top:6px">${esc(run.summary || '')}</div></div>
    ${html || '<div class="card empty">אין שינויים להצגה.</div>'}`;
}

/* ---------- סרטון (בקרוב) ---------- */
function renderVideo(line, dir) {
  setChrome(`סרטון לקו ${line}`, true);
  $('#view').innerHTML = `
    <div class="card placeholder">
      <div class="big-emoji">🎬</div>
      <h2>בקרוב</h2>
      <p>הכנת סרטון לקו <b>${esc(line)}</b> תתווסף בהמשך.</p>
      <p class="muted">כיוון: <span dir="ltr" style="display:inline-block">${esc(dir)}</span></p>
    </div>`;
}

/* ---------- הגדרות ---------- */
const kb = (b) => `${(b / 1024).toFixed(1)}\u00a0ק״ב`;
async function storageNote() {
  let ls = 0;
  for (const k of Object.values(LS)) { const v = localStorage.getItem(k); if (v) ls += (k.length + v.length) * 2; }
  let total = '';
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      if (est.usage) total = `\nסך הכל לאפליקציה (כולל קבצי האפליקציה): ${kb(est.usage)}`;
    }
  } catch { /* ignore */ }
  return `נתוני בדיקות שמורים: ${kb(ls)} (רק 2 הבדיקות האחרונות)${total}`;
}

async function renderSettings(opts = {}) {
  setChrome('הגדרות', !!(isMock() || getKey()));
  const key = getKey();
  $('#view').innerHTML = `
    ${opts.notice ? `<div class="notice info">${esc(opts.notice)}</div>` : ''}
    <div class="card stack">
      <div class="field">
        <label for="keyInput">מפתח אפליקציה</label>
        <input type="password" id="keyInput" autocomplete="off" spellcheck="false" value="${esc(key)}" placeholder="הדבק כאן את המפתח">
        <div class="muted">המפתח נשמר רק בטלפון הזה.</div>
      </div>
      <label class="toggle"><span><b>הצג מפתח</b></span><input type="checkbox" id="showKey"></label>
      <button class="btn" id="saveKey">שמור</button>
      <div id="savedMsg" class="muted" hidden>נשמר ✓</div>
    </div>
    <div class="card stack">
      <label class="toggle"><span><b>מצב הדגמה</b><br><span class="muted">משתמש בקובץ לדוגמה במקום בענן. בדיקה מדומה מסתיימת אחרי כ-5 שניות.</span></span>
        <input type="checkbox" id="mockToggle" ${isMock() ? 'checked' : ''}></label>
    </div>
    <div class="card stack">
      <h3>אחסון</h3>
      <div class="muted" id="storageInfo" style="white-space:pre-line">מחשב…</div>
      <button class="btn small secondary" id="clearData">מחק נתונים שמורים</button>
    </div>`;
  $('#showKey').onchange = (e) => { $('#keyInput').type = e.target.checked ? 'text' : 'password'; };
  $('#saveKey').onclick = () => {
    const v = $('#keyInput').value.trim();
    if (v) localStorage.setItem(LS.key, v); else localStorage.removeItem(LS.key);
    $('#savedMsg').hidden = false;
    setChrome('הגדרות', !!(isMock() || getKey()));
  };
  $('#mockToggle').onchange = (e) => {
    localStorage.setItem(LS.mock, e.target.checked ? '1' : '0');
    // מעבר בין מצבים: מנקים תוצאות כדי לא לערבב הדגמה עם נתונים אמיתיים
    localStorage.removeItem(LS.runs); localStorage.removeItem(LS.pending); lastRuns = null;
    renderSettings();
  };
  $('#clearData').onclick = () => {
    [LS.runs, LS.pending, LS.mockTriggers].forEach((k) => localStorage.removeItem(k));
    lastRuns = null;
    renderSettings();
  };
  $('#storageInfo').textContent = await storageNote();
}

/* ---------- אתחול ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-go]');
  if (t) { e.preventDefault(); go(t.getAttribute('data-go')); }
});
$('#backBtn').onclick = () => { if (history.length > 1) history.back(); else go('#home'); };
$('#settingsBtn').onclick = () => go('#settings');
window.addEventListener('hashchange', () => { clearInterval(tickTimer); render(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && pending()) schedulePoll(0); });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
render();
