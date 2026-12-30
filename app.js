'use strict';

/* =========================================================
   קווי טבריה – אפליקציית PWA (JS רגיל, בלי שלב בנייה)
   ========================================================= */

const API = 'https://fcegntdrefsqvxesvkfx.supabase.co/functions/v1/kavim';
const LS = {
  key: 'kavim.key',
  mock: 'kavim.mock',
  runs: 'kavim.runs2',              // רשימת הריצות (30 יום, בלי diff מלא)
  pending: 'kavim.pending',         // בדיקה ידנית שהופעלה וממתינה לתוצאה
  mockTriggers: 'kavim.mockTriggers2',
  mockTemplates: 'kavim.mockTemplates',
  mockVideo: 'kavim.mockVideo',     // מצב סרטונים מדומה אחרי "צור מחדש"
  mockPush: 'kavim.mockPush',
  watch: 'kavim.videoWatch',        // קבוצות שממתינות לסרטון
  mockLineVideos: 'kavim.mockLineVideos'
};
const OLD_KEYS = ['kavim.runs', 'kavim.mockTriggers'];
const DAY = 86400000;
const KEEP_DAYS = 30;
const POLL_MS = 15000;
const MOCK_POLL_MS = 2000;
const MOCK_DELAY_MS = 5000;
const POLL_CAP_MS = 10 * 60 * 1000;
const VIDEO_WATCH_MS = 20 * 60 * 1000;
const TZ = 'Asia/Jerusalem';

const STATUS = {
  running:        { cls: 'st-info', short: 'רצה עכשיו',    long: 'הבדיקה רצה בענן…' },
  no_new_file:    { cls: 'st-ok',   short: 'אין קובץ חדש', long: 'אין קובץ חדש ממשרד התחבורה' },
  no_changes:     { cls: 'st-ok',   short: 'אין שינויים',  long: 'אין שינויים בקווי טבריה' },
  changes:        { cls: 'st-warn', short: 'יש שינויים',   long: 'נמצאו שינויים בקווים' },
  first_snapshot: { cls: 'st-info', short: 'עותק ראשון',   long: 'נשמר עותק ראשון להשוואה' },
  error:          { cls: 'st-err',  short: 'שגיאה',        long: 'הבדיקה נכשלה' }
};
const stInfo = (s) => STATUS[s] || { cls: 'st-info', short: s || '?', long: s || '' };
const ITEM_KIND = {
  start: 'תחנת מוצא', end: 'תחנת יעד', first_board: 'עלייה ראשונה',
  stops_added: 'נוספו', stops_removed: 'בוטלו', pickup: 'עלייה', dropoff: 'ירידה',
  rename: 'שם', shape: 'מסלול', frequency: 'תדירות', route_added: 'כיוון חדש', route_removed: 'כיוון בוטל'
};
const PLACEHOLDERS = [
  ['{lines}', 'קווים'], ['{city}', 'עיר'], ['{added}', 'נוספו'],
  ['{removed}', 'בוטלו'], ['{date}', 'תאריך'], ['{directions}', 'הוראות נסיעה'], ['{other}', 'שינויים אחרים']
];

/* ---------- אייקונים ---------- */
const ICON = {
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
};

/* ---------- עזרים ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const readJSON = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };
const writeJSON = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const getKey = () => localStorage.getItem(LS.key) || '';
const isMock = () => localStorage.getItem(LS.mock) === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const dfTime = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dfDay = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const dfFull = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dfDate = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d)); // YYYY-MM-DD
function dayLabel(d) {
  const k = dayKey(d);
  if (k === dayKey(Date.now())) return 'היום';
  if (k === dayKey(Date.now() - DAY)) return 'אתמול';
  return dfDay.format(new Date(d));
}
const whenShort = (d) => { const dt = new Date(d); return isNaN(dt) ? '' : `${dayLabel(dt)} · ${dfTime.format(dt)}`; };
const fmtFull = (d) => { const dt = new Date(d); return isNaN(dt) ? esc(d || '') : dfFull.format(dt); };
const fmtEffective = (s) => { if (!s) return ''; const dt = new Date(`${s}T00:00:00Z`); return isNaN(dt) ? s : dfDate.format(dt); };
const kb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} מ״ב` : `${Math.max(0.1, b / 1024).toFixed(1)} ק״ב`);
const sortLines = (a) => [...new Set(a || [])].sort((x, y) => (parseInt(x, 10) || 0) - (parseInt(y, 10) || 0) || String(x).localeCompare(String(y)));
const waFormat = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>');
const triggerLabel = (t) => (t === 'schedule' ? '🌙 נבדק אוטומטית בלילה' : '👆 בדיקה ידנית');

/* ---------- טוסטים ---------- */
function toast(msg, type = '', ms = 3200) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}

/* =========================================================
   API (אמיתי + מצב הדגמה)
   ========================================================= */
class ApiError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

async function realApi(action, { method = 'GET', params = {}, body } = {}) {
  const key = getKey(); // נשלח רק אם נשמר (נדרש רק לפעולות ניהול)
  const qs = new URLSearchParams({ action, ...params });
  let res;
  try {
    res = await fetch(`${API}?${qs}`, {
      method,
      headers: { ...(key ? { 'x-app-key': key } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
  } catch {
    throw new ApiError('אין חיבור לשרת. בדוק את החיבור לאינטרנט.', 'network');
  }
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  if (res.status === 401 || res.status === 403) throw new ApiError((data && data.error) || (key ? 'מפתח המנהל שגוי.' : 'הפעולה הזו דורשת מפתח מנהל.'), 'auth');
  if (res.status === 429) throw new ApiError((data && data.error) || 'יותר מדי בקשות. נסה שוב בעוד כמה דקות.', 'rate');
  if (!res.ok) throw new ApiError((data && (data.error || data.message)) || `שגיאת שרת (${res.status})`, 'server');
  return data || {};
}

/* ----- הדגמה: נתונים מקובץ sample-runs.json, מוזזים כך שהבדיקה האחרונה היא הלילה ----- */
let sampleCache = null;
async function sampleRuns() {
  if (!sampleCache) {
    const res = await fetch('sample-runs.json');
    const raw = (await res.json()).runs || [];
    const newest = Math.max(...raw.map((r) => Date.parse(r.created_at)));
    const shift = Math.floor((Date.now() - newest) / DAY) * DAY;
    sampleCache = raw.map((r) => ({ ...r, created_at: new Date(Date.parse(r.created_at) + shift).toISOString() }));
  }
  return JSON.parse(JSON.stringify(sampleCache));
}
const MOCK_DEFAULTS = {
  message: '🚌 *{city}: שינוי בקווים {lines}*\n📅 {date}\n\n✅ *נוספו:*\n{added}\n\n❌ *בוטלו:*\n{removed}\n\n{other}',
  narration: 'שימו לב, שינוי בקווים {lines} ב{city}, {date}. נוספו התחנות: {added}. בוטלו התחנות: {removed}. {other}'
};
function applyMockVideo(g) {
  const mv = readJSON(LS.mockVideo, {})[g.id];
  if (!mv) return g;
  if (Date.now() - mv.at < 6000) return { ...g, video_status: 'pending' };
  return { ...g, video_status: 'ready', video_bytes: 17717, video_seconds: 4 };
}
async function mockAllRuns() {
  const base = await sampleRuns();
  const now = Date.now();
  const cycle = ['no_changes', 'changes', 'no_new_file'];
  const extra = [];
  let id = Math.max(0, ...base.map((r) => r.id));
  readJSON(LS.mockTriggers, []).forEach((t, i) => {
    id += 1;
    if (now < t + MOCK_DELAY_MS) {
      extra.push({ id, created_at: new Date(t).toISOString(), status: 'running', trigger: 'manual', summary: 'הבדיקה רצה בענן', groups: [], lines_changed: [] });
      return;
    }
    const status = cycle[i % cycle.length];
    const created = new Date(t + MOCK_DELAY_MS).toISOString();
    if (status === 'changes') {
      const r = JSON.parse(JSON.stringify(base[0]));
      r.groups = r.groups.map((g, j) => ({ ...g, id: id * 100 + j, video_status: (now - t < 15000) ? 'pending' : 'ready', video_bytes: 17717, video_seconds: 4 }));
      extra.push({ ...r, id, created_at: created, trigger: 'manual' });
    } else {
      extra.push({ id, created_at: created, status, trigger: 'manual', summary: STATUS[status].long, gtfs_modified: base[0].gtfs_modified, lines_changed: [], groups: [] });
    }
  });
  const made = readJSON(LS.mockLineVideos, {});
  return [...extra.reverse(), ...base].map((r) => {
    const lv = [...(r.line_videos || [])];
    for (const [k, v] of Object.entries(made)) {
      const [run, line] = k.split('|');
      if (String(run) !== String(r.id) || lv.some((x) => String(x.line) === line)) continue;
      const msgs = (r.groups || []).filter((g) => (g.lines || []).includes(line)).map((g) => g.message).filter(Boolean);
      lv.push({ id: v.id, line, video_status: Date.now() - v.at < 6000 ? 'pending' : 'ready', video_bytes: 17717, video_seconds: 4,
        message: `🚌 *כל השינויים בקו ${line}*\n\n${msgs.join('\n\n➖➖➖\n\n')}` });
    }
    return { ...r, groups: (r.groups || []).map(applyMockVideo), line_videos: lv.map(applyMockVideo) };
  });
}
async function mockApi(action, { method = 'GET', params = {}, body } = {}) {
  await sleep(250);
  switch (action) {
    case 'runs': return { runs: (await mockAllRuns()).map(({ diff, ...r }) => r) };
    case 'run': {
      const r = (await mockAllRuns()).find((x) => String(x.id) === String(params.id));
      if (!r) throw new ApiError('הריצה לא נמצאה', 'server');
      if (!r.diff && r.status === 'changes') r.diff = (await sampleRuns())[0].diff;
      return { run: r };
    }
    case 'video': return { url: 'sample-video.mp4' };
    case 'trigger': {
      const t = readJSON(LS.mockTriggers, []); t.push(Date.now()); writeJSON(LS.mockTriggers, t.slice(-6)); return { ok: true };
    }
    case 'rerender': {
      const mv = readJSON(LS.mockVideo, {}); mv[params.group] = { at: Date.now() }; writeJSON(LS.mockVideo, mv); return { ok: true };
    }
    case 'line_video': {
      const made = readJSON(LS.mockLineVideos, {});
      const k = `${params.run}|${params.line}`;
      if (!made[k]) made[k] = { id: 9000 + Object.keys(made).length + 1, at: Date.now() };
      writeJSON(LS.mockLineVideos, made);
      return { id: made[k].id, line: String(params.line), run_id: Number(params.run), video_status: 'pending' };
    }
    case 'templates':
      if (method === 'POST') { writeJSON(LS.mockTemplates, body); return { ok: true, templates: body, defaults: MOCK_DEFAULTS }; }
      return { templates: readJSON(LS.mockTemplates, null) || MOCK_DEFAULTS, defaults: MOCK_DEFAULTS };
    case 'vapid': return { publicKey: '' };
    case 'subscribe': localStorage.setItem(LS.mockPush, '1'); return { ok: true };
    case 'unsubscribe': localStorage.removeItem(LS.mockPush); return { ok: true };
    case 'test_push': {
      const reg = await swReady();
      if (reg && Notification.permission === 'granted') {
        await reg.showNotification('שינויים בקווי טבריה', { body: 'התראת בדיקה (מצב הדגמה)', icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'he', data: { url: './#run/9' } });
      }
      return { ok: true };
    }
    default: throw new ApiError('פעולה לא מוכרת', 'server');
  }
}
const api = (action, opts) => (isMock() ? mockApi(action, opts) : realApi(action, opts));

/* =========================================================
   מצב
   ========================================================= */
const state = {
  runs: null,                 // null = עוד לא נטען
  runDetails: new Map(),      // id -> run עם diff
  videoUrls: new Map(),       // groupId -> {url, at}
  videoBlobs: new Map(),      // groupId -> Blob (לשיתוף מהיר)
  loadError: null
};
function cacheRuns(runs) {
  const cutoff = Date.now() - KEEP_DAYS * DAY;
  const keep = (runs || []).filter((r) => Date.parse(r.created_at) >= cutoff && r.status !== 'running').map(({ diff, ...r }) => r);
  try { writeJSON(LS.runs, keep); } catch { /* מקום מלא – לא נורא */ }
}
const cachedRuns = () => readJSON(LS.runs, []);
const allRuns = () => state.runs || cachedRuns();
const doneRuns = () => allRuns().filter((r) => r.status !== 'running');
function findGroup(gid) {
  for (const r of [...allRuns(), ...state.runDetails.values()]) {
    const g = [...(r.groups || []), ...(r.line_videos || [])].find((x) => String(x.id) === String(gid));
    if (g) return { g, run: r };
  }
  return null;
}

async function refreshRuns() {
  const res = await api('runs');
  state.runs = res.runs || [];
  state.loadError = null;
  cacheRuns(state.runs);
  return state.runs;
}

/* =========================================================
   בדיקה ידנית ומעקב
   ========================================================= */
let pollTimer = null;
const pending = () => readJSON(LS.pending, null);
const pollEvery = () => (isMock() ? MOCK_POLL_MS : POLL_MS);

async function startCheck() {
  if (pending()) return;
  const btn = $('#checkBtn');
  if (btn) btn.disabled = true;
  try {
    const ids = allRuns().map((r) => r.id);
    await api('trigger', { method: 'POST' });
    writeJSON(LS.pending, { at: Date.now(), ids });
    toast('הבדיקה התחילה בענן. אפשר לסגור את האפליקציה ולחזור.');
    updateHomeTop();
    schedulePoll(pollEvery());
  } catch (e) {
    if (btn) btn.disabled = false;
    toast(e.message, 'err', 5000);
  }
}

const seenWatch = new Set(); // קבוצות שכבר נכנסו למעקב פעם אחת
function videoWatch() {
  const w = readJSON(LS.watch, {});
  const now = Date.now();
  for (const k of Object.keys(w)) if (now - w[k] > VIDEO_WATCH_MS) delete w[k];
  // קבוצות חדשות שעוד בהכנה (ריצה מהשעה האחרונה)
  for (const r of allRuns()) {
    if (now - Date.parse(r.created_at) > 60 * 60 * 1000) continue;
    for (const g of [...(r.groups || []), ...(r.line_videos || [])]) if (g.video_status === 'pending' && !(g.id in w) && !seenWatch.has(String(g.id))) { w[g.id] = now; seenWatch.add(String(g.id)); }
  }
  writeJSON(LS.watch, w);
  return w;
}
const needsPoll = () => !!pending() || Object.keys(videoWatch()).length > 0;

function schedulePoll(ms) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(pollOnce, ms);
}

async function pollOnce() {
  const p = pending();
  if (p && Date.now() - p.at > POLL_CAP_MS) {
    localStorage.removeItem(LS.pending);
    toast('הבדיקה לוקחת יותר מ-10 דקות. נסה לרענן מאוחר יותר.', 'err', 6000);
    updateHomeTop();
  }
  try {
    await refreshRuns();
    const pp = pending();
    if (pp) {
      const fresh = state.runs.find((r) => !pp.ids.includes(r.id) && r.status !== 'running');
      if (fresh) {
        localStorage.removeItem(LS.pending);
        toast(fresh.status === 'changes' ? 'הבדיקה הסתיימה: נמצאו שינויים' : `הבדיקה הסתיימה: ${stInfo(fresh.status).short}`, fresh.status === 'error' ? 'err' : 'ok');
        if (route().name === 'home') { renderHome(); return afterPoll(); }
      }
    }
    // עדכון סטטוס סרטונים
    const w = readJSON(LS.watch, {});
    for (const gid of Object.keys(w)) {
      const f = findGroup(gid);
      if (f && f.g.video_status !== 'pending' && Date.now() - w[gid] > 4000) {
        delete w[gid];
        const name = f.g.title || (f.g.line != null ? `קו ${f.g.line}` : 'השינוי');
        if (f.g.video_status === 'ready') toast(`הסרטון "${name}" מוכן`, 'ok');
        if (f.g.video_status === 'failed') toast(`יצירת הסרטון "${name}" נכשלה`, 'err');
      }
    }
    writeJSON(LS.watch, w);
    updateGroupSlots();
    refreshLineSections();
    if (route().name === 'home') updateHomeTop();
  } catch (e) {
    if (e.code === 'auth') { localStorage.removeItem(LS.pending); toast(e.message, 'err', 5000); updateHomeTop(); return; }
  }
  afterPoll();
}
function afterPoll() { if (needsPoll()) schedulePoll(pollEvery()); }

/* =========================================================
   ניתוב
   ========================================================= */
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [a, b] = h.split('/');
  if (a === 'run' && b) return { name: 'run', id: b, tab: 'history' };
  if (a === 'history') return { name: 'history', tab: 'history' };
  if (a === 'settings') return { name: 'settings', tab: 'settings' };
  return { name: 'home', tab: 'home' };
}
function setChrome(title, subtitle, back = false) {
  $('#title').textContent = title;
  $('#subtitle').textContent = subtitle || '';
  $('#subtitle').hidden = !subtitle;
  $('#backBtn').hidden = !back;
  $('#mockChip').hidden = !isMock();
  document.title = title === 'קווי טבריה' ? title : `${title} · קווי טבריה`;
  const tab = route().tab;
  $$('.tab').forEach((t) => { const on = t.dataset.tab === tab; t.classList.toggle('active', on); t.toggleAttribute('aria-current', on); });
}

let videoObserver = null;
function render() {
  if (videoObserver) videoObserver.disconnect();
  $$('video').forEach((v) => v.pause());
  const r = route();
  if (r.name === 'settings') return renderSettings();
  if (r.name === 'history') return renderHistory();
  if (r.name === 'run') return renderRun(r.id);
  return renderHome({ refresh: true });
}

/* =========================================================
   רכיבים
   ========================================================= */
const skeletonCard = () => `<div class="card"><div class="skel w40"></div><div class="skel h"></div><div class="skel"></div><div class="skel w40"></div></div>`;
const lineChips = (lines) => sortLines(lines).map((l) => `<span class="line-num" aria-label="קו ${esc(l)}">${esc(l)}</span>`).join('');

function videoSlotInner(g) {
  const st = g.video_status || 'none';
  if (st === 'ready') {
    return `<div class="v-msg"><div class="spinner"></div><span class="muted">טוען סרטון…</span></div>`;
  }
  if (st === 'pending') {
    return `<div class="v-msg"><div class="spinner"></div><b>הסרטון בהכנה בענן</b><span class="muted">בדרך כלל לוקח 2–4 דקות. המסך יתעדכן לבד.</span></div>`;
  }
  if (st === 'failed') {
    return `<div class="v-msg"><span class="v-ico">⚠️</span><b>יצירת הסרטון נכשלה</b><button class="btn sm" data-act="rerender" data-gid="${esc(g.id)}">${ICON.redo} צור מחדש</button></div>`;
  }
  return `<div class="v-msg"><span class="v-ico">🎬</span><b>אין סרטון לשינוי הזה</b><button class="btn sm" data-act="rerender" data-gid="${esc(g.id)}">${ICON.redo} צור סרטון</button></div>`;
}

function groupCard(g0) {
  const isLine = !g0.lines && g0.line != null;
  const g = isLine ? { ...g0, title: g0.title || `כל השינויים בקו ${g0.line}`, lines: [String(g0.line)] } : g0;
  const st = g.video_status || 'none';
  const ready = st === 'ready';
  const meta = [
    g.city ? `<span class="chip">📍 ${esc(g.city)}</span>` : '',
    g.effective_from ? `<span class="chip">📅 בתוקף מ-${esc(fmtEffective(g.effective_from))}</span>` : '',
    ready && g.video_seconds ? `<span class="chip">🎬 ${Math.round(g.video_seconds)} שנ׳${g.video_bytes ? ` · ${kb(g.video_bytes)}` : ''}</span>` : ''
  ].join('');
  const msg = g.message || '';
  const long = msg.split('\n').length > 7 || msg.length > 260;
  return `
  <article class="card gcard" data-gid="${esc(g.id)}">
    <div class="g-head">
      <h3>${esc(g.title || 'שינוי בקווים')}</h3>
      <div class="lines">${isLine ? lineChips(g.lines) : sortLines(g.lines).map((l) => `<button type="button" class="line-num tap" data-act="pick-line" data-line="${esc(l)}" aria-label="סרטון לקו ${esc(l)}">${esc(l)}</button>`).join('')}</div>
      ${isLine ? '<div class="g-meta"><span class="chip">🎬 סרטון לקו אחד עם כל השינויים שלו</span></div>' : `<div class="g-meta">${meta}</div>`}
    </div>
    <div class="g-body">
      <div class="vslot ${ready ? '' : 'compact'}" data-gid="${esc(g.id)}" data-status="${esc(st)}">${videoSlotInner(g)}</div>
      ${msg ? `
      <div class="msg-box">
        <div class="label"><span>הודעה מוכנה לוואטסאפ</span>${long ? `<button class="linkbtn small" data-act="expand">הצג הכל</button>` : ''}</div>
        <div class="msg-text ${long ? 'clamped' : ''}">${waFormat(msg)}</div>
      </div>` : ''}
      <button class="btn wa" data-act="share" data-gid="${esc(g.id)}">${ICON.wa} שתף בוואטסאפ</button>
      <div class="btn-row">
        <button class="btn secondary sm" data-act="copy" data-gid="${esc(g.id)}" ${msg ? '' : 'disabled'}>${ICON.copy} העתק טקסט</button>
        <button class="btn secondary sm" data-act="download" data-gid="${esc(g.id)}" ${ready ? '' : 'disabled'}>${ICON.dl} הורד סרטון</button>
      </div>
      ${ready ? `<button class="linkbtn small" data-act="rerender" data-gid="${esc(g.id)}">${ICON.redo} צור מחדש סרטון וטקסט (אחרי שינוי תבנית)</button>` : ''}
    </div>
  </article>`;
}

/* ---------- סרטון לקו מסוים ---------- */
state.linePick = {}; // runId -> קו שנבחר
const runLines = (r) => sortLines((r.groups || []).flatMap((g) => g.lines || []));
function lineSlotHTML(r, line) {
  if (!line) return `<div class="muted small">בחר קו כדי לראות או ליצור סרטון אחד עם כל השינויים שלו.</div>`;
  const lv = (r.line_videos || []).find((x) => String(x.line) === String(line));
  if (lv) return groupCard(lv);
  const n = (r.groups || []).filter((g) => (g.lines || []).includes(String(line))).length;
  return `<div class="card stack" style="margin:0">
      <div>לקו <b>${esc(line)}</b> יש ${n === 1 ? 'שינוי אחד' : `${n} שינויים`} בבדיקה הזו.</div>
      <button class="btn" data-act="make-line" data-run="${esc(r.id)}" data-line="${esc(line)}">🎬 צור סרטון לקו ${esc(line)} עם כל השינויים שלו</button>
    </div>`;
}
function lineSectionHTML(r) {
  const lines = runLines(r);
  if (!lines.length) return '';
  const sel = state.linePick[r.id];
  return `<section class="line-pick" data-run="${esc(r.id)}">
      <div class="section-title"><h2>סרטון לקו מסוים</h2></div>
      <div class="lines" style="margin-block:8px">${lines.map((l) => `<button type="button" class="line-num tap ${String(sel) === l ? 'sel' : 'outline'}" data-act="pick-line" data-line="${esc(l)}" aria-pressed="${String(sel) === l}">${esc(l)}</button>`).join('')}</div>
      <div class="line-slot">${lineSlotHTML(r, sel)}</div>
    </section>`;
}
const runById = (id) => allRuns().find((x) => String(x.id) === String(id)) || state.runDetails.get(String(id));
function redrawLineSection(sec) {
  const r = runById(sec.dataset.run);
  if (!r) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = lineSectionHTML(r);
  const n = tmp.firstElementChild;
  sec.replaceWith(n);
  observeVideos(n);
  return n;
}
function pickLine(el) {
  const line = el.dataset.line;
  let sec = el.closest('.line-pick');
  if (!sec) {
    const card = el.closest('.gcard');
    const f = card && findGroup(card.dataset.gid);
    if (!f) return;
    const scope = el.closest('details.run-item') || document;
    sec = $(`.line-pick[data-run="${CSS.escape(String(f.run.id))}"]`, scope);
    if (!sec) return;
  }
  const runId = sec.dataset.run;
  state.linePick[runId] = String(state.linePick[runId]) === line && el.closest('.line-pick') ? null : line;
  const n = redrawLineSection(sec);
  if (n && !el.closest('.line-pick')) n.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function makeLineVideo(el) {
  const { run, line } = el.dataset;
  el.disabled = true;
  el.innerHTML = `<span class="spinner"></span> שולח…`;
  try {
    const res = await api('line_video', { method: 'POST', params: { run, line } });
    const row = res.line_video || res.row || res;
    const r = runById(run);
    if (r && row && row.id != null) {
      r.line_videos = (r.line_videos || []).filter((x) => String(x.line) !== String(line));
      r.line_videos.push({ line, video_status: 'pending', ...row });
      const w = readJSON(LS.watch, {}); w[row.id] = Date.now(); writeJSON(LS.watch, w);
    }
    toast(`יצירת סרטון לקו ${line} התחילה. זה לוקח כמה דקות.`);
    const sec = el.closest('.line-pick'); if (sec) redrawLineSection(sec);
    schedulePoll(pollEvery());
  } catch (e) {
    el.disabled = false;
    el.textContent = `🎬 צור סרטון לקו ${line} עם כל השינויים שלו`;
    toast(e.message, 'err', 5000);
  }
}
function refreshLineSections() {
  $$('.line-pick').forEach((sec) => {
    const r = runById(sec.dataset.run);
    const line = r && state.linePick[r.id];
    if (!line) return;
    // אם נוצרה שורה חדשה בשרת (או השתנה מצב), מציירים מחדש רק כשאין כרטיס פתוח עם אותו מצב
    const lv = (r.line_videos || []).find((x) => String(x.line) === String(line));
    const card = $('.line-slot .gcard', sec);
    if (lv && !card) redrawLineSection(sec);
  });
}

/* ---------- טעינת סרטון כשהכרטיס נראה ---------- */
async function getVideoUrl(gid) {
  const c = state.videoUrls.get(String(gid));
  if (c && Date.now() - c.at < 50 * 60 * 1000) return c.url;
  const { url } = await api('video', { params: { group: gid } });
  if (!url) throw new ApiError('לא התקבל קישור לסרטון', 'server');
  state.videoUrls.set(String(gid), { url, at: Date.now() });
  return url;
}
async function loadVideoInto(slot) {
  if (slot.dataset.loaded) return;
  slot.dataset.loaded = '1';
  const gid = slot.dataset.gid;
  try {
    const url = await getVideoUrl(gid);
    slot.innerHTML = `<video controls playsinline preload="metadata" src="${esc(url)}"></video>`;
    $('video', slot).addEventListener('error', () => {
      state.videoUrls.delete(String(gid));
      slot.innerHTML = `<div class="v-msg"><span class="v-ico">⚠️</span><b>לא הצלחתי לנגן את הסרטון</b><button class="btn sm" data-act="reload-video" data-gid="${esc(gid)}">נסה שוב</button></div>`;
      delete slot.dataset.loaded;
    }, { once: true });
  } catch (e) {
    delete slot.dataset.loaded;
    slot.innerHTML = `<div class="v-msg"><span class="v-ico">⚠️</span><b>${esc(e.message)}</b><button class="btn sm" data-act="reload-video" data-gid="${esc(gid)}">נסה שוב</button></div>`;
  }
}
function observeVideos(root = document) {
  const slots = $$('.vslot[data-status="ready"]:not([data-loaded])', root);
  if (!slots.length) return;
  if (!('IntersectionObserver' in window)) { slots.forEach(loadVideoInto); return; }
  if (!videoObserver) {
    videoObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { videoObserver.unobserve(en.target); loadVideoInto(en.target); } });
    }, { rootMargin: '200px' });
  }
  slots.forEach((s) => videoObserver.observe(s));
}
function updateGroupSlots() {
  $$('.gcard[data-gid]').forEach((card) => {
    const f = findGroup(card.dataset.gid);
    if (!f) return;
    const slot = $('.vslot', card);
    if (slot && slot.dataset.status !== (f.g.video_status || 'none')) {
      const open = card.closest('details');
      const tmp = document.createElement('div');
      tmp.innerHTML = groupCard(f.g);
      card.replaceWith(tmp.firstElementChild);
      if (!open || open.open) observeVideos();
    }
  });
}

/* ---------- פעולות על קבוצה ---------- */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* נפילה לשיטה ישנה */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
  return ok;
}
const fileName = (g) => `kav-${sortLines(g.lines).join('-') || g.id}.mp4`;
async function getVideoBlob(g) {
  const k = String(g.id);
  if (state.videoBlobs.has(k)) return state.videoBlobs.get(k);
  const url = await getVideoUrl(g.id);
  const res = await fetch(url);
  if (!res.ok) throw new ApiError('הורדת הסרטון נכשלה', 'server');
  const blob = await res.blob();
  state.videoBlobs.clear(); // שומרים בזיכרון רק סרטון אחד
  state.videoBlobs.set(k, blob);
  return blob;
}
function openWhatsAppText(text) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}
async function shareGroup(g, btn) {
  const text = g.message || g.title || '';
  const ready = g.video_status === 'ready';
  if (ready && navigator.canShare) {
    const had = state.videoBlobs.has(String(g.id));
    let file = null;
    try {
      if (!had) { btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> מכין סרטון לשיתוף…`; }
      const blob = await getVideoBlob(g);
      file = new File([blob], fileName(g), { type: 'video/mp4' });
    } catch (e) {
      toast(`${e.message}. משתף טקסט בלבד.`, 'err');
    } finally {
      btn.disabled = false; btn.innerHTML = `${ICON.wa} שתף בוואטסאפ`;
    }
    if (file && navigator.canShare({ files: [file], text })) {
      copyText(text); // גיבוי: חלק מהגרסאות של וואטסאפ מתעלמות מהטקסט
      try {
        await navigator.share({ files: [file], text });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
        if (e.name === 'NotAllowedError') { toast('הסרטון מוכן – לחץ שוב על "שתף בוואטסאפ"', '', 4500); return; }
      }
    }
  }
  if (!ready && navigator.share && navigator.canShare && navigator.canShare({ text })) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  openWhatsAppText(text);
  if (ready) toast('הטלפון לא תומך בשיתוף סרטון ישיר. הורד את הסרטון וצרף אותו בוואטסאפ.', '', 6000);
}
async function downloadGroup(g, btn) {
  btn.disabled = true;
  const label = btn.innerHTML;
  btn.innerHTML = `<span class="spinner dark"></span> מוריד…`;
  try {
    const blob = await getVideoBlob(g);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fileName(g);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    toast('הסרטון נשמר בהורדות', 'ok');
  } catch {
    try {
      const url = await getVideoUrl(g.id);
      window.open(url + (url.includes('?') ? '&' : '?') + `download=${encodeURIComponent(fileName(g))}`, '_blank', 'noopener');
    } catch (e) { toast(e.message, 'err'); }
  } finally { btn.disabled = false; btn.innerHTML = label; }
}
async function rerenderGroup(g, btn) {
  if (btn) btn.disabled = true;
  try {
    await api('rerender', { method: 'POST', params: { group: g.id } });
    g.video_status = 'pending';
    state.videoUrls.delete(String(g.id)); state.videoBlobs.delete(String(g.id));
    const w = readJSON(LS.watch, {}); w[g.id] = Date.now(); writeJSON(LS.watch, w);
    toast('יצירה מחדש התחילה. זה לוקח כמה דקות.');
    updateGroupSlots();
    schedulePoll(pollEvery());
  } catch (e) {
    if (btn) btn.disabled = false;
    toast(e.message, 'err', 5000);
  }
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'expand') {
    const t = $('.msg-text', el.closest('.msg-box'));
    const c = t.classList.toggle('clamped');
    el.textContent = c ? 'הצג הכל' : 'הצג פחות';
    return;
  }
  if (act === 'pick-line') { pickLine(el); return; }
  if (act === 'make-line') { makeLineVideo(el); return; }
  const f = el.dataset.gid ? findGroup(el.dataset.gid) : null;
  if (!f) return;
  const g = f.g;
  if (act === 'copy') { (await copyText(g.message || '')) ? toast('הטקסט הועתק', 'ok') : toast('ההעתקה נכשלה', 'err'); }
  else if (act === 'share') shareGroup(g, el);
  else if (act === 'download') downloadGroup(g, el);
  else if (act === 'rerender') rerenderGroup(g, el);
  else if (act === 'reload-video') { const s = el.closest('.vslot'); delete s.dataset.loaded; s.innerHTML = videoSlotInner(g); loadVideoInto(s); }
});

/* =========================================================
   מסך בית
   ========================================================= */
function lastCheckCard(run) {
  if (!run) return `<div class="card empty"><span class="big">🚌</span>עוד לא בוצעה בדיקה.<br>לחץ על "בדוק עכשיו".</div>`;
  const s = stInfo(run.status);
  const groups = run.groups || [];
  let headline = s.long;
  if (run.status === 'changes') headline = groups.length ? `נמצאו ${groups.length === 1 ? 'שינוי אחד' : `${groups.length} שינויים`} בקווים` : s.long;
  return `
  <div class="card last-card ${s.cls}-b">
    <div class="row spread">
      <span class="pill ${s.cls}">${esc(s.short)}</span>
      <span class="muted small">${esc(whenShort(run.created_at))}</span>
    </div>
    <div class="headline">${esc(headline)}</div>
    ${run.summary && run.summary !== s.long && run.status !== 'changes' ? `<div>${esc(run.summary)}</div>` : ''}
    ${run.status === 'error' && run.error ? `<div class="err-text">${esc(run.error)}</div>` : ''}
    ${(run.lines_changed || []).length ? `<div class="lines">${lineChips(run.lines_changed)}</div>` : ''}
    <div class="row" style="margin-block-start:10px">
      <span class="chip">${triggerLabel(run.trigger)}</span>
      ${run.gtfs_modified ? `<span class="chip">📄 קובץ משרד התחבורה: ${esc(dayLabel(run.gtfs_modified))}</span>` : ''}
    </div>
  </div>`;
}
function checkButton() {
  const p = pending();
  if (!p) return `<button class="btn check-btn" id="checkBtn">${ICON.search} בדוק עכשיו</button>`;
  const sec = Math.max(0, Math.floor((Date.now() - p.at) / 1000));
  return `<button class="btn check-btn running" id="checkBtn" disabled aria-busy="true">
      <span class="spinner"></span> <span>בודק… <span id="elapsed">${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</span></span>
      <span class="bar"></span>
    </button>
    <div class="notice info small">מוריד את קובץ משרד התחבורה ומשווה. בדרך כלל 3–5 דקות. אפשר לסגור את האפליקציה ולחזור.</div>`;
}
function homeTopHTML() {
  const runs = doneRuns();
  const running = allRuns().find((r) => r.status === 'running' && Date.now() - Date.parse(r.created_at) < 30 * 60 * 1000);
  return `
    ${state.loadError ? `<div class="notice warn">${esc(state.loadError)}${runs.length ? ' מוצגים הנתונים השמורים.' : ''}</div>` : ''}
    ${state.runs === null && !runs.length && !state.loadError ? skeletonCard() : lastCheckCard(runs[0])}
    ${running && !pending() ? `<div class="notice info">בדיקה רצה עכשיו בענן (${esc(triggerLabel(running.trigger))})…</div>` : ''}
    ${checkButton()}
    <div class="next-check">${ICON.moon}<span>הבדיקה האוטומטית הבאה: הלילה ב-01:00. אם יהיו שינויים, תגיע התראה ב-06:00.</span></div>`;
}
let tickTimer = null;
function updateHomeTop() {
  const top = $('#homeTop');
  if (!top) return;
  top.innerHTML = homeTopHTML();
  const b = $('#checkBtn'); if (b && !pending()) b.onclick = startCheck;
  clearInterval(tickTimer);
  if (pending()) {
    tickTimer = setInterval(() => {
      const p = pending(), el = $('#elapsed');
      if (!p || !el) { clearInterval(tickTimer); return; }
      const sec = Math.floor((Date.now() - p.at) / 1000);
      el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }, 1000);
  }
}
function homeChangesHTML() {
  const runs = doneRuns();
  if (state.runs === null && !runs.length) return `<div class="section-title"><h2>השינויים האחרונים</h2></div>${skeletonCard()}`;
  const ch = runs.find((r) => r.status === 'changes' && (r.groups || []).length);
  if (!ch) {
    return runs.length ? `<div class="section-title"><h2>השינויים האחרונים</h2></div><div class="card empty"><span class="big">✅</span>לא נמצאו שינויים ב-30 הימים האחרונים.</div>` : '';
  }
  const isLatest = ch === runs[0];
  return `
    <div class="section-title"><h2>${ch.groups.length === 1 ? 'השינוי' : 'השינויים'} ${isLatest ? 'מהבדיקה האחרונה' : 'האחרונים'}</h2>
      <a class="linkbtn small" href="#run/${esc(ch.id)}">פרטים</a></div>
    ${isLatest ? '' : `<div class="muted small" style="margin-inline:4px">מהבדיקה של ${esc(whenShort(ch.created_at))}</div>`}
    ${ch.groups.map(groupCard).join('')}
    ${lineSectionHTML(ch)}`;
}
async function renderHome({ refresh = false } = {}) {
  setChrome('קווי טבריה', 'שינויים בקווים לפי משרד התחבורה');
  const changesHTML = homeChangesHTML();
  $('#view').innerHTML = `<div id="homeTop"></div><div id="homeChanges">${changesHTML}</div>`;
  $('#homeChanges').dataset.html = changesHTML;
  updateHomeTop();
  observeVideos();
  if (!refresh) return;
  try {
    await refreshRuns();
  } catch (e) {
    state.loadError = e.message;
    if (state.runs === null) state.runs = cachedRuns().length ? null : [];
  }
  if (route().name !== 'home') return;
  updateHomeTop();
  const box = $('#homeChanges');
  const html = homeChangesHTML();
  if (box && box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; observeVideos(); }
  if (needsPoll()) schedulePoll(pending() ? 0 : pollEvery());
}

/* =========================================================
   היסטוריה
   ========================================================= */
function runSummaryLine(r) {
  const n = (r.groups || []).length;
  if (r.status === 'changes') return n ? `${n === 1 ? 'שינוי אחד' : `${n} שינויים`} · קווים ${sortLines(r.lines_changed).join(', ')}` : (r.summary || '');
  if (r.status === 'error') return r.error || r.summary || '';
  return r.summary || stInfo(r.status).long;
}
function runHeaderHTML(r) {
  const s = stInfo(r.status);
  return `
    <div class="stack">
      <div class="row"><span class="pill ${s.cls}">${esc(s.short)}</span><span class="chip">${triggerLabel(r.trigger)}</span></div>
      <div class="muted small">${esc(fmtFull(r.created_at))}</div>
      ${r.summary ? `<div>${esc(r.summary)}</div>` : ''}
      ${r.error ? `<div class="notice err">${esc(r.error)}</div>` : ''}
      ${r.gtfs_modified ? `<div class="muted small">קובץ משרד התחבורה עודכן: ${esc(fmtFull(r.gtfs_modified))}</div>` : ''}
      ${r.github_run_url ? `<a class="linkbtn small" href="${esc(r.github_run_url)}" target="_blank" rel="noopener">יומן הריצה ב-GitHub</a>` : ''}
    </div>`;
}
const techDetailsHTML = (r) => (r.status === 'changes'
  ? `<details class="tech" data-run="${esc(r.id)}"><summary>פרטים טכניים (השינויים המלאים לפי קו)</summary><div class="tech-body"><div class="skel"></div><div class="skel w40"></div></div></details>`
  : '');
const runBodyHTML = (r) => `<div style="margin-block-start:12px">${runHeaderHTML(r)}</div>${(r.groups || []).map(groupCard).join('')}${lineSectionHTML(r)}${techDetailsHTML(r)}`;
function renderHistory() {
  setChrome('היסטוריה', 'בדיקות מ-30 הימים האחרונים');
  const draw = () => {
    const runs = allRuns().filter((r) => Date.parse(r.created_at) >= Date.now() - KEEP_DAYS * DAY);
    if (state.runs === null && !runs.length && !state.loadError) { $('#view').innerHTML = skeletonCard() + skeletonCard(); return; }
    if (!runs.length) { $('#view').innerHTML = `${state.loadError ? `<div class="notice warn">${esc(state.loadError)}</div>` : ''}<div class="card empty"><span class="big">🗓️</span>אין בדיקות בחודש האחרון.</div>`; return; }
    const open = new Set($$('details.run-item[open]').map((d) => d.dataset.run));
    const days = new Map();
    runs.forEach((r) => { const k = dayKey(r.created_at); if (!days.has(k)) days.set(k, []); days.get(k).push(r); });
    $('#view').innerHTML = (state.loadError ? `<div class="notice warn">${esc(state.loadError)} מוצגים הנתונים השמורים.</div>` : '') +
      [...days.values()].map((list) => `
        <div class="day-title">${esc(dayLabel(list[0].created_at))}</div>
        ${list.map((r) => {
          const s = stInfo(r.status);
          return `<details class="run-item" data-run="${esc(r.id)}" ${open.has(String(r.id)) ? 'open' : ''}>
            <summary>
              <span class="run-dot ${s.cls}"></span>
              <span class="run-main"><span class="t">${esc(dfTime.format(new Date(r.created_at)))} · ${esc(s.short)}</span>
                <span class="s" style="display:block">${r.trigger === 'schedule' ? '🌙 ' : '👆 '}${esc(runSummaryLine(r))}</span></span>
              ${ICON.chev}
            </summary>
            <div class="run-body">${open.has(String(r.id)) ? runBodyHTML(r) : ''}</div>
          </details>`;
        }).join('')}`).join('');
    $$('details.run-item').forEach((d) => {
      d.addEventListener('toggle', () => {
        if (!d.open) { $$('video', d).forEach((v) => v.pause()); return; }
        const body = $('.run-body', d);
        if (!body.innerHTML.trim()) {
          const r = allRuns().find((x) => String(x.id) === d.dataset.run);
          body.innerHTML = runBodyHTML(r);
          bindTech(body);
        }
        observeVideos(d);
      });
      if (d.open) { bindTech(d); observeVideos(d); }
    });
  };
  draw();
  refreshRuns().then(() => { if (route().name === 'history') draw(); })
    .catch((e) => { state.loadError = e.message; if (route().name === 'history') draw(); });
}

/* ---------- פרטים טכניים (diff מלא) ---------- */
async function getRunDetail(id) {
  if (state.runDetails.has(String(id))) return state.runDetails.get(String(id));
  const res = await api('run', { params: { id } });
  const run = res.run || res;
  if (run && run.diff) { delete run.diff.old; delete run.diff.new; }
  state.runDetails.set(String(id), run);
  return run;
}
function techHTML(diff) {
  const changes = (diff && diff.changes) || [];
  if (!changes.length) return '<div class="muted">אין פרטים טכניים לריצה הזו.</div>';
  const byLine = new Map();
  changes.forEach((c) => { const k = String(c.line); if (!byLine.has(k)) byLine.set(k, []); byLine.get(k).push(c); });
  return sortLines([...byLine.keys()]).map((line) => byLine.get(line).map((c) => `
    <div class="tech-line">
      <h4><span class="line-num">${esc(line)}</span><span>${esc(c.name || `קו ${line}`)}</span></h4>
      <div class="rd">${esc(c.route_desc || '')}</div>
      <ul class="items">${(c.items || []).map((it) => `<li><span class="badge k-${esc(it.kind)}">${esc(ITEM_KIND[it.kind] || it.kind)}</span><span>${esc(it.text)}</span></li>`).join('')}</ul>
    </div>`).join('')).join('');
}
function bindTech(root) {
  $$('details.tech', root).forEach((t) => {
    if (t.dataset.bound) return;
    t.dataset.bound = '1';
    t.addEventListener('toggle', async () => {
      if (!t.open || t.dataset.loaded) return;
      const body = $('.tech-body', t);
      try {
        const run = await getRunDetail(t.dataset.run);
        body.innerHTML = techHTML(run.diff);
        t.dataset.loaded = '1';
      } catch (e) {
        body.innerHTML = `<div class="notice err">${esc(e.message)}</div>`;
      }
    });
  });
}

/* =========================================================
   ריצה בודדת (#run/<id>) – גם מלחיצה על התראה
   ========================================================= */
async function renderRun(id) {
  setChrome('תוצאות בדיקה', '', true);
  const show = (r) => {
    if (route().name !== 'run') return;
    $('#view').innerHTML = `<div class="card">${runHeaderHTML(r)}</div>${(r.groups || []).map(groupCard).join('')}${lineSectionHTML(r)}${techDetailsHTML(r)}`;
    setChrome(`בדיקה · ${whenShort(r.created_at)}`, '', true);
    bindTech($('#view'));
    observeVideos();
  };
  const local = allRuns().find((r) => String(r.id) === String(id));
  if (local) show(local); else $('#view').innerHTML = skeletonCard() + skeletonCard();
  try {
    const r = await getRunDetail(id);
    if (r && (!local || JSON.stringify(local.groups) !== JSON.stringify(r.groups))) show(r);
  } catch (e) {
    if (!local && route().name === 'run') $('#view').innerHTML = `<div class="notice err">${esc(e.message)}</div><a class="btn secondary" href="#history">להיסטוריה</a>`;
  }
}

/* =========================================================
   הגדרות
   ========================================================= */
const swReady = async () => { if (!('serviceWorker' in navigator)) return null; try { return await navigator.serviceWorker.ready; } catch { return null; } };
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function b64urlToBytes(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function pushIsOn() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  if (isMock()) return localStorage.getItem(LS.mockPush) === '1';
  const reg = await swReady();
  return !!(reg && await reg.pushManager.getSubscription());
}
async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new ApiError('לא ניתנה הרשאה להתראות. אפשר לשנות בהגדרות הדפדפן.', 'perm');
  if (isMock()) { await api('subscribe', { method: 'POST', body: { subscription: null } }); return; }
  const reg = await swReady();
  if (!reg) throw new ApiError('Service Worker לא זמין', 'sw');
  const { publicKey } = await api('vapid');
  if (!publicKey) throw new ApiError('השרת עוד לא הוגדר להתראות', 'server');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(publicKey) });
  await api('subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
}
async function disablePush() {
  if (isMock()) { await api('unsubscribe', { method: 'POST', body: { subscription: null } }); return; }
  const reg = await swReady();
  const sub = reg && await reg.pushManager.getSubscription();
  if (!sub) return;
  try { await api('unsubscribe', { method: 'POST', body: { subscription: sub.toJSON() } }); } catch { /* ממשיכים לבטל מקומית */ }
  await sub.unsubscribe();
}

async function storageNote() {
  let ls = 0;
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('kavim.')) ls += (k.length + (localStorage.getItem(k) || '').length) * 2; }
  let total = '';
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      if (est.usage) total = `\nסך הכל לאפליקציה בטלפון (כולל קבצי האפליקציה): ${kb(est.usage)}`;
    }
  } catch { /* ignore */ }
  return `רשימת בדיקות שמורה בטלפון: ${kb(ls)} (${cachedRuns().length} בדיקות מ-30 הימים האחרונים)${total}\nהסרטונים נשמרים בענן ל-30 יום ולא תופסים מקום בטלפון.`;
}

const switchHTML = (id, title, desc, checked, disabled) => `
  <label class="switch-row" for="${id}">
    <span class="txt"><b>${title}</b>${desc ? `<br><span class="muted small">${desc}</span>` : ''}</span>
    <span class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span class="tr"></span></span>
  </label>`;

function insertAtCursor(ta, text) {
  const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
  ta.value = ta.value.slice(0, s) + text + ta.value.slice(e);
  ta.focus();
  ta.selectionStart = ta.selectionEnd = s + text.length;
}

async function renderSettings(opts = {}) {
  setChrome('הגדרות', '');
  const key = getKey();
  const supported = pushSupported();
  const admin = !!key || isMock();
  const chips = (id) => `<div class="ph-chips" data-for="${id}">${PLACEHOLDERS.map(([p, n]) => `<button type="button" class="ph-chip" data-ph="${p}" ${admin ? '' : 'disabled'}>${n} <bdi dir="ltr">${p}</bdi></button>`).join('')}</div>`;
  $('#view').innerHTML = `
    ${opts.notice ? `<div class="notice info">${esc(opts.notice)}</div>` : ''}
    <div class="section-title"><h2>התראות</h2></div>
    <div class="card stack">
      ${switchHTML('pushToggle', 'התראה כשיש שינויים', supported ? 'הבדיקה רצה כל לילה ב-01:00. אם נמצאו שינויים, תגיע התראה ב-06:00.' : 'הטלפון או הדפדפן הזה לא תומכים בהתראות. התקן את האפליקציה למסך הבית ונסה שוב.', false, !supported)}
      <div class="muted small" id="pushState"></div>
    </div>

    <div class="section-title"><h2>כללי</h2></div>
    <div class="card stack">
      ${switchHTML('mockToggle', 'מצב הדגמה', 'נתונים לדוגמה מקובץ מקומי במקום מהענן. בדיקה מדומה מסתיימת אחרי כ-5 שניות.', isMock(), false)}
    </div>
    <div class="card stack">
      <h3>אחסון</h3>
      <div class="muted small" id="storageInfo" style="white-space:pre-line">מחשב…</div>
      <button class="btn danger sm" id="clearData">מחק נתונים שמורים בטלפון</button>
    </div>

    <details class="admin" id="adminBox" ${opts.adminOpen ? 'open' : ''}>
      <summary><span>${admin ? '🔓' : '🔒'} ניהול (למנהל בלבד)</span>${ICON.chev}</summary>
      <div class="admin-body">
        ${admin ? '' : `<div class="notice info small">עריכת תבניות ושליחת התראת בדיקה דורשות מפתח מנהל. כל שאר האפליקציה עובדת בלי מפתח.</div>`}
        <div class="card stack">
          <div class="field">
            <label for="keyInput">מפתח מנהל</label>
            <div class="input-wrap">
              <input type="password" id="keyInput" autocomplete="off" spellcheck="false" value="${esc(key)}" placeholder="הדבק כאן את המפתח" dir="ltr">
              <button class="eye" id="showKey" type="button" aria-label="הצג מפתח">${ICON.eye}</button>
            </div>
            <div class="muted small" style="margin-block-start:6px">המפתח נשמר רק בטלפון הזה.</div>
          </div>
          <button class="btn" id="saveKey">שמור מפתח</button>
        </div>
        <div class="card stack">
          <h3>התראת בדיקה</h3>
          <div class="muted small">שולחת התראה לכל הטלפונים שהפעילו התראות.</div>
          <button class="btn secondary sm" id="testPush" ${admin ? '' : 'disabled'}>${admin ? '' : '🔒 '}שלח התראת בדיקה</button>
        </div>
        <div class="card stack" id="tplCard">
          <h3>${admin ? '' : '🔒 '}תבניות טקסט</h3>
          <div class="muted small">נוסח ההודעה לוואטסאפ והקריינות בסרטון. לחץ על תגית כדי להוסיף אותה במקום הסמן. התבנית תחול על שינויים חדשים, או אחרי "צור מחדש" בשינוי קיים.</div>
          <div class="field">
            <label for="tplMessage">הודעה לוואטסאפ</label>
            ${chips('tplMessage')}
            <textarea id="tplMessage" dir="rtl" disabled placeholder="טוען…"></textarea>
          </div>
          <div class="field">
            <label for="tplNarration">קריינות בסרטון</label>
            ${chips('tplNarration')}
            <textarea id="tplNarration" dir="rtl" disabled placeholder="טוען…" style="min-block-size:120px"></textarea>
          </div>
          <div class="btn-row">
            <button class="btn" id="saveTpl" disabled>שמור תבניות</button>
            <button class="btn ghost" id="resetTpl" disabled>שחזר ברירת מחדל</button>
          </div>
        </div>
      </div>
    </details>`;

  // מפתח מנהל
  $('#showKey').onclick = () => { const i = $('#keyInput'); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('#saveKey').onclick = () => {
    const v = $('#keyInput').value.trim();
    if (v) localStorage.setItem(LS.key, v); else localStorage.removeItem(LS.key);
    toast(v ? 'המפתח נשמר' : 'המפתח נמחק', 'ok');
    renderSettings({ adminOpen: true });
  };

  // התראות
  const setPushUI = (on) => {
    $('#pushToggle').checked = on;
    $('#pushState').textContent = !supported ? '' : (Notification.permission === 'denied' ? 'ההתראות חסומות בהגדרות הדפדפן לאתר הזה.' : (on ? 'ההתראות פעילות בטלפון הזה ✓' : 'ההתראות כבויות.'));
  };
  if (supported) {
    pushIsOn().then(setPushUI).catch(() => setPushUI(false));
    $('#pushToggle').onchange = async (e) => {
      const want = e.target.checked;
      e.target.disabled = true;
      try {
        if (want) { await enablePush(); toast('ההתראות הופעלו', 'ok'); } else { await disablePush(); toast('ההתראות כובו'); }
      } catch (err) { toast(err.message, 'err', 5000); }
      e.target.disabled = false;
      setPushUI(await pushIsOn().catch(() => false));
    };
  }
  $('#testPush').onclick = async (e) => {
    if (!admin) return;
    e.target.disabled = true;
    try { await api('test_push', { method: 'POST' }); toast('נשלחה התראת בדיקה', 'ok'); } catch (err) { toast(err.message, 'err', 5000); }
    e.target.disabled = false;
  };

  // תבניות (קריאה פתוחה לכולם, עריכה רק למנהל)
  let defaults = null;
  async function loadTemplates() {
    const m = $('#tplMessage'), n = $('#tplNarration');
    if (!m) return;
    try {
      const res = await api('templates');
      defaults = res.defaults || null;
      const t = res.templates || defaults || {};
      m.value = t.message || ''; n.value = t.narration || '';
      if (admin) {
        [m, n, $('#saveTpl')].forEach((x) => { x.disabled = false; });
        $('#resetTpl').disabled = !defaults;
      }
    } catch (err) {
      m.placeholder = n.placeholder = `לא נטען: ${err.message}`;
    }
  }
  $$('.ph-chips').forEach((box) => box.addEventListener('click', (e) => {
    const b = e.target.closest('.ph-chip'); if (!b) return;
    const ta = $(`#${box.dataset.for}`); if (ta.disabled) return;
    insertAtCursor(ta, b.dataset.ph);
  }));
  $('#saveTpl').onclick = async (e) => {
    const body = { message: $('#tplMessage').value, narration: $('#tplNarration').value };
    if (!body.message.trim()) { toast('ההודעה לא יכולה להיות ריקה', 'err'); return; }
    e.target.disabled = true;
    try { await api('templates', { method: 'POST', body }); toast('התבניות נשמרו', 'ok'); } catch (err) { toast(err.message, 'err', 5000); }
    e.target.disabled = false;
  };
  $('#resetTpl').onclick = () => {
    if (!defaults) return;
    $('#tplMessage').value = defaults.message || ''; $('#tplNarration').value = defaults.narration || '';
    toast('שוחזרה ברירת המחדל. לחץ "שמור תבניות" כדי לאשר.');
  };
  loadTemplates();

  // הדגמה ואחסון
  $('#mockToggle').onchange = (e) => {
    localStorage.setItem(LS.mock, e.target.checked ? '1' : '0');
    [LS.runs, LS.pending, LS.watch].forEach((k) => localStorage.removeItem(k));
    state.runs = null; state.runDetails.clear(); state.videoUrls.clear(); state.videoBlobs.clear(); state.loadError = null;
    toast(e.target.checked ? 'מצב הדגמה הופעל' : 'מצב הדגמה כובה');
    renderSettings();
  };
  $('#clearData').onclick = async () => {
    [LS.runs, LS.pending, LS.watch, LS.mockTriggers, LS.mockVideo, ...OLD_KEYS].forEach((k) => localStorage.removeItem(k));
    state.runs = null; state.runDetails.clear(); state.videoBlobs.clear();
    toast('הנתונים השמורים נמחקו', 'ok');
    $('#storageInfo').textContent = await storageNote();
  };
  $('#storageInfo').textContent = await storageNote();
}

/* =========================================================
   אתחול
   ========================================================= */
OLD_KEYS.forEach((k) => localStorage.removeItem(k));
$('#backBtn').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#history'; };
window.addEventListener('hashchange', () => { clearInterval(tickTimer); render(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (needsPoll()) schedulePoll(0);
  else if (route().name === 'home') renderHome({ refresh: true });
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  // לחיצה על התראה כשהאפליקציה כבר פתוחה
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'open' && e.data.url) {
      const h = new URL(e.data.url, location.href).hash;
      if (h) location.hash = h;
    }
  });
}
render();
