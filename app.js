/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
const fmt = (n) => (n || 0).toLocaleString('ar-EG');
/* أي رقم لاتيني جاي من الداتا (زي «جزء 2/3») بيتحوّل عربي قبل ما يترسم */

/* ================= لوحة تغذية راجعة موحّدة ================= */
/* fbPanel({tone:'ok'|'warn'|'neutral', title, lines:[string | {text, kind:'mine'|'right'|'rule'|'model'}], tip, actions:[{label, kind:'continue'|'replay'|'close'}]}) */
function fbPanel(o) {
  o = o || {};
  const tone = (o.tone === 'ok' || o.tone === 'warn') ? o.tone : 'neutral';
  const acts = (o.actions || []).filter((a) => a && a.label);
  const ic = tone === 'ok' ? 'check' : tone === 'warn' ? 'bolt' : 'brain';
  const lines = (o.lines || []).map((l) => {
    if (l == null) return '';
    const text = typeof l === 'string' ? l : (l.text || '');
    if (!String(text).trim()) return '';
    const kind = typeof l === 'string' ? '' : (l.kind || '');
    const cls = kind ? ' fbp-line-' + kind : '';
    const raw = kind === 'model' ? text : bdi(text);
    return '<span class="fbp-line' + cls + '">' + raw + '</span>';
  }).join('');
  return '<div class="fbp fbp-' + tone + '" role="status" aria-live="polite">' +
    '<div class="fbp-body">' +
    '<div class="fbp-head"><span class="fbp-ico">' + ico(ic, 16) + '</span><b class="fbp-title">' + bdi(o.title || '') + '</b></div>' +
    (lines ? '<div class="fbp-lines">' + lines + '</div>' : '') +
    (o.tip ? '<p class="fbp-tip">' + bdi(o.tip) + '</p>' : '') +
    '</div>' +
    (acts.length ? '<div class="fbp-acts">' + acts.map((a) => '<button class="btn ' + (a.kind === 'continue' ? 'primary' : 'ghost') + ' fbp-act fbp-act-' + (a.kind || 'close') + '" data-fbact="' + (a.kind || 'close') + '"' + (a.next ? ' data-next' : '') + '>' + bdi(a.label) + '</button>').join('') + '</div>' : '') +
  '</div>';
}
function cnt(n, kind) {
  const N = Math.abs(Math.round(+n || 0));
  const F = {
    word: ['كلمة واحدة', 'كلمتين', 'كلمات', 'كلمة'],
    lesson: ['درس واحد', 'درسين', 'دروس', 'درس'],
    q: ['سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال'],
    day: ['يوم واحد', 'يومين', 'أيام', 'يوم'],
    min: ['دقيقة واحدة', 'دقيقتين', 'دقايق', 'دقيقة']
  }[kind];
  if (!F) return fmt(n);
  if (N === 0) return '٠ ' + F[3];
  if (N === 1) return F[0];
  if (N === 2) return F[1];
  if (N <= 10) return fmt(N) + ' ' + F[2];
  return fmt(N) + ' ' + F[3];
}
const arDigits = (t) => String(t == null ? '' : t).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
try { if (typeof UNITS !== 'undefined') UNITS.forEach((u) => { if (u && typeof u.title === 'string') u.title = arDigits(u.title).replace(/ \+ /g, ' و'); }); } catch (e) {}
/* stable word ids: keep whatever the data ships, otherwise derive from the pair */
WORDS.forEach((w, i) => { if (w.id === undefined || w.id === null) w.id = w.t + '|' + w.en; });
const todayKey = () => new Date().toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));


/* ---------- sound + haptics ---------- */
let AC = null;
function tone(freq, dur, type = 'sine', gain = .045) {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    o.connect(g); g.connect(AC.destination);
    g.gain.setValueAtTime(0, AC.currentTime);
    g.gain.linearRampToValueAtTime(gain, AC.currentTime + .012);
    g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + dur);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) {}
}
function sfx(kind) {
  if (kind === 'ok') { tone(680, .11); setTimeout(() => tone(920, .13), 85); }
  else if (kind === 'no') { tone(190, .2, 'sawtooth', .035); }
  else if (kind === 'level') { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, .2), i * 95)); }
  else if (kind === 'tap') { tone(420, .06, 'triangle', .025); }
}
function haptic(ms = 12) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

/* ---------- storage ---------- */
const KEY = 'a1_words_v1';
const DEFAULT = () => ({
  xp: 0, streak: 0, lastDay: null, days: {}, goal: 20, sound: true, theme: 'light', plan: { days: 60, min: 20 },
  words: {}, seen: {}, mistakes: {}, created: todayKey(),
});
let S = load();
const THEME_COLOR = { light: '#F5F7FC', white: '#FFFFFF', dark: '#080B18' };
function applyTheme() {
  const t = THEME_COLOR[S.theme] ? S.theme : 'light';
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME_COLOR[t]);
}
/* ================= طبقة التخزين الوحيدة ================= */
/* كل قراءة/كتابة للتقدم تعدّي من هنا. دلوقتي localStorage، وبعد كده IndexedDB أو السحابة
   بنفس الواجهة من غير ما الشاشات تتغير. */
const Store = {
  adapter: 'local',
  read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  },
  write(raw) {
    try { localStorage.setItem(KEY, raw); return true; } catch (e) { return false; }
  },
  clear() {
    try { localStorage.removeItem(KEY); return true; } catch (e) { return false; }
  },
  load() {
    const raw = this.read();
    if (!raw) return DEFAULT();
    const st = { ...DEFAULT(), ...JSON.parse(raw) };
    /* v1.x wrote progress under a single "undefined" key before ids were kept; drop that junk once */
    if (st.words && Object.prototype.hasOwnProperty.call(st.words, 'undefined')) {
      delete st.words['undefined'];
      this.write(JSON.stringify(st));
    }
    return st;
  },
  save(state) { return this.write(JSON.stringify(state)); },

  /* ---------- نسخة IndexedDB (كتابة موازية للقرص) ----------
     localStorage هي المسار السريع المتزامن، وIndexedDB نسخة متينة:
     لو المتصفح مسح localStorage، بنرجّع من IDB عند الإقلاع. */
  idb: null,
  idbOpen() {
    if (this.idb) return Promise.resolve(this.idb);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open('kalimati-a1', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('state')) db.createObjectStore('state');
          if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
        };
        req.onsuccess = () => { this.idb = req.result; resolve(this.idb); };
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  },
  idbPut(store, value, key) {
    return this.idbOpen().then((db) => new Promise((resolve) => {
      if (!db) return resolve(false);
      try {
        const tx = db.transaction(store, 'readwrite');
        const os = tx.objectStore(store);
        if (key === undefined) os.put(value); else os.put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    }));
  },
  idbGet(store, key) {
    return this.idbOpen().then((db) => new Promise((resolve) => {
      if (!db) return resolve(null);
      try {
        const tx = db.transaction(store, 'readonly');
        const r = tx.objectStore(store).get(key);
        r.onsuccess = () => resolve(r.result == null ? null : r.result);
        r.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    }));
  },
  /* بنكتب في IDB بعد localStorage — بدون ما نعطّل الواجهة */
  mirror(raw) {
    try { this.idbPut('state', raw, 'current'); } catch (e) {}
  },
  /* عند الإقلاع: لو localStorage فاضي، نرجّع من IDB */
  hydrate() {
    if (this.read()) return Promise.resolve(false);
    return this.idbGet('state', 'current').then((raw) => {
      if (!raw) return false;
      this.write(raw);
      return true;
    });
  }
};
function save() { try { Store.save(S); Store.mirror(JSON.stringify(S)); } catch (e) {} }
function load() {
  try { return Store.load(); } catch (e) { return DEFAULT(); }
}


/* ---------- تصدير واستيراد التقدم (ملف حقيقي، مش مخزن في المتصفح) ---------- */
const EXPORT_FORMAT = 'kalimati-a1/progress';
const EXPORT_VERSION = 1;
function progressSnapshot() {
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    appVersion: (typeof APP_VER !== 'undefined' ? APP_VER : ''),
    exportedAt: new Date().toISOString(),
    state: S
  };
}
function exportProgress() {
  try {
    const snap = progressSnapshot();
    const text = JSON.stringify(snap, null, 2);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kalimati-a1-progress-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} a.remove(); }, 1500);
    toast('التقدم اتصدّر في ملف');
    return snap;
  } catch (e) { toast('التصدير مش ناجح'); return null; }
}
/* ملخص الاستيراد قبل أي استبدال — أرقام من الملف نفسه */
function importSummary(snap) {
  const st = snap && snap.state ? snap.state : null;
  if (!st) return null;
  const wordsN = st.words ? Object.keys(st.words).length : 0;
  const misN = st.mistakes ? Object.keys(st.mistakes).length : 0;
  const daysN = st.days ? Object.keys(st.days).length : 0;
  const skN = st.sk ? Object.keys(st.sk).length : 0;
  return {
    words: wordsN, mistakes: misN, days: daysN, skills: skN,
    xp: Number(st.xp || 0), goal: Number(st.goal || 0),
    exportedAt: snap.exportedAt || '', appVersion: snap.appVersion || '',
    valid: (snap.format === EXPORT_FORMAT)
  };
}
/* استيراد: بيقرا الملف، يعرض الملخص، ويسأل قبل ما يلمس أي حاجة */
let IMP = null;
function importPick(file) {
  if (!file) return;
  const fr = new FileReader();
  fr.onload = () => {
    let snap = null;
    try { snap = JSON.parse(String(fr.result)); } catch (e) { toast('الملف مش JSON صالح'); return; }
    const sum = importSummary(snap);
    if (!sum) { toast('الملف مش فيه تقدم'); return; }
    IMP = { snap: snap, sum: sum };
    render();
  };
  fr.onerror = () => toast('مش قادر أقرا الملف');
  fr.readAsText(file);
}
function importApply() {
  if (!IMP || !IMP.snap || !IMP.snap.state) { toast('مفيش ملف مستورد'); return; }
  const before = { words: Object.keys(S.words || {}).length, xp: S.xp || 0 };
  Store.save({ ...DEFAULT(), ...IMP.snap.state });
  S = load();
  IMP = null;
  save();
  render();
  toast('اتستورد: ' + cnt(Object.keys(S.words || {}).length, 'word') + ' (كان ' + fmt(before.words) + ')');
}
function importCancel() { IMP = null; render(); }

/* عزل الكلمات الإنجليزية جوّه الجملة العربية — عشان الحروف اللاتينية ما تتقلبش */
function bdi(t, plain) {
  const s = String(t == null ? '' : t);
  if (!/[A-Za-z]/.test(s)) return s;
  const ar = !plain && /[\u0600-\u06FF]/.test(s);
  const iso = (x) => `<bdi dir="ltr" style="display:inline-block">${x}</bdi>`;
  /* الأجزاء اللي بين «» بتتعزل زي ما هي — من غير أي تنصيص زيادة ومن غير تقطيع */
  return s.split(/(«[^»]*»)/).map((seg) => {
    if (/^«[^»]*»$/.test(seg)) return /[A-Za-z]/.test(seg) ? iso(seg) : seg;
    return seg.replace(/(?<![A-Za-z0-9'’\-\/.])[A-Za-z][A-Za-z0-9'’\-\/.]*(?: [A-Za-z0-9'’\-\/.]+)*[.!?،؛]?(?![A-Za-z])/g, (m) => iso(ar ? '«' + m + '»' : m));
  }).join('');
}

/* ---------- دفتر الأخطاء ---------- */
const BOOK_GOAL = 3;
function bookCount() { return S.mistakes ? Object.keys(S.mistakes).length : 0; }
function bookHas(id) { return !!(S.mistakes && S.mistakes[id]); }
function bookAdd(id, sent) {
  if (!S.mistakes) S.mistakes = {};
  const cur = S.mistakes[id];
  S.mistakes[id] = { c: 0, t: cur ? cur.t : Date.now(), s: (sent ? String(sent).slice(0, 160) : (cur && cur.s) || '') };
  save();
}
function bookRight(id) {
  const e = S.mistakes && S.mistakes[id];
  if (!e) return false;
  e.c = (e.c || 0) + 1;
  const done = e.c >= BOOK_GOAL;
  if (done) delete S.mistakes[id];
  save();
  return done;
}
function bookDrop(id) { if (S.mistakes && S.mistakes[id]) { delete S.mistakes[id]; save(); } }
function bookWords() { return WORDS.filter((w) => bookHas(w.id)); }

/* ---------- SRS: مراجعة متباعدة (1/3/7/14/30/60) ---------- */
const INTERVALS = [1, 3, 7, 14, 30, 60];
function wstate(id) { return S.words[id] || { box: -1, due: todayKey(), reps: 0, lapses: 0, ok: 0, bad: 0, last: null }; }
function studiedWordIds() {
  const nu = nextUnit(), maxN = nu ? nu.n : UNITS.length, ok = {};
  UNITS.forEach((u) => { if (u.n <= maxN || unitPassed(u.id)) unitWords(u).forEach((w) => { ok[w.id] = 1; }); });
  return ok;
}
/* وزن الكلمة من سجل أخطائه: اللي بيغلط فيها أكتر بترجع الأول */
function wWeak(w) {
  const s = (S.words && S.words[w.id]) || {};
  const bad = (s.bad || 0), ok = (s.ok || 0), lap = (s.lapses || 0);
  const book = (S.mistakes && S.mistakes[w.id]) ? 1 : 0;
  return bad * 3 + lap * 2 + book * 2 - ok;
}
function dueWords() {
  const t = todayKey(), okIds = studiedWordIds();
  const list = WORDS.filter((w) => {
    const s = S.words[w.id];
    return s && s.reps > 0 && s.due <= t && okIds[w.id];
  });
  return list.sort((a, b) => wWeak(b) - wWeak(a));
}
function newWords(limit) {
  const out = [];
  for (const w of WORDS) { if (!S.words[w.id]) out.push(w); if (out.length >= limit) break; }
  return out;
}
function srsSet(id, box, hit) {
  const st = wstate(id), t = todayKey();
  const d = new Date(); d.setDate(d.getDate() + INTERVALS[box]);
  S.words[id] = { ...st, box: box, due: d.toISOString().slice(0, 10), reps: (st.reps || 0) + 1,
    ok: (st.ok || 0) + (hit ? 1 : 0), bad: (st.bad || 0) + (hit ? 0 : 1), last: t };
  return box;
}
/* g>=2 = فاكرها · req = بطاقة راجعة في نفس الجلسة (بعد الغلط) → ترجع بكرة */
function grade(id, g, req) {
  const st = wstate(id);
  const cur = st.box < 0 ? -1 : Math.min(INTERVALS.length - 1, st.box);
  if (g >= 2) {
    if (cur < 0) return srsSet(id, 0, true);
    if (req) return srsSet(id, 0, true);
    return srsSet(id, Math.min(INTERVALS.length - 1, cur + 1), true);
  }
  const nb = cur < 0 ? 0 : cur >= 3 ? 1 : Math.max(0, cur - 1);
  return srsSet(id, nb, false);
}

/* ---------- xp / level ---------- */
const levelOf = (xp) => Math.floor(Math.sqrt(xp / 60)) + 1;
const levelStart = (lv) => (lv - 1) * (lv - 1) * 60;
const levelEnd = (lv) => lv * lv * 60;

function addXp(n) {
  const before = levelOf(S.xp);
  S.xp += n;
  const after = levelOf(S.xp);
  if (after > before) { burst(); sfx('level'); haptic(30); toast('مستوى جديد: ' + after); }
  save();
}
function touchDay() {
  const t = todayKey();
  if (S.lastDay === t) return;
  if (S.lastDay && dayDiff(S.lastDay, t) === 1) S.streak++;
  else if (!S.lastDay) S.streak = 1;
  else if (dayDiff(S.lastDay, t) > 1) S.streak = 1;
  S.lastDay = t;
  S.days[t] = (S.days[t] || 0);
  save();
}
function addStudy(n) {
  touchDay();
  const t = todayKey();
  S.days[t] = (S.days[t] || 0) + n;
  save();
}

/* ---------- fx ---------- */
function toast(msg) {
  const t = el(`<div class="toast">${msg}</div>`);
  document.body.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; }, 1500);
  setTimeout(() => t.remove(), 2000);
}
function burst() {
  for (let i = 0; i < 14; i++) {
    const p = el(`<div style="position:fixed;z-index:40;left:50%;top:42%;width:9px;height:9px;border-radius:3px;
      background:hsl(${Math.random() * 360},85%,60%);pointer-events:none"></div>`);
    document.body.appendChild(p);
    const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 120;
    p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(.2) rotate(${Math.random() * 540}deg)`, opacity: 0 }],
      { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => p.remove();
  }
}
function xpfly(e, n) {
  const p = el(`<div class="xpfly">+${n}</div>`);
  p.style.left = (e.clientX || innerWidth / 2) + 'px';
  p.style.top = (e.clientY || 300) + 'px';
  document.body.appendChild(p);
  setTimeout(() => p.remove(), 950);
}
let ENVOICE = null;
function pickEnVoice() {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices() || [];
  const en = vs.filter((v) => /^en/i.test(v.lang));
  if (!en.length) return null;
  const pref = ['Google US English', 'Samantha', 'Microsoft Aria', 'Microsoft Jenny', 'Alex'];
  for (const p of pref) { const f = en.filter((v) => v.name.indexOf(p) > -1)[0]; if (f) return f; }
  const us = en.filter((v) => /en-US/i.test(v.lang))[0];
  return us || en[0];
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try { speechSynthesis.onvoiceschanged = () => { ENVOICE = pickEnVoice(); }; ENVOICE = pickEnVoice(); } catch (e) {}
}
function speak(text, rate) {
  if (!S.sound || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate || .9;
    if (!ENVOICE) ENVOICE = pickEnVoice();
    if (ENVOICE) u.voice = ENVOICE;
    speechSynthesis.speak(u);
  } catch (e) {}
}
/* يقرا سلسلة جمل واحدة ورا التانية */
function speakSeq(lines, rate, gap) {
  if (!S.sound || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const r = rate || .88;
    lines.forEach((ln, i) => {
      const u = new SpeechSynthesisUtterance(ln);
      u.lang = 'en-US'; u.rate = r;
      if (!ENVOICE) ENVOICE = pickEnVoice();
      if (ENVOICE) u.voice = ENVOICE;
      if (i === 0) speechSynthesis.speak(u);
      else setTimeout(() => { try { speechSynthesis.speak(u); } catch (e) {} }, i * (gap || 2600));
    });
  } catch (e) {}
}
/* ---------- icons ---------- */
const IC = {
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.3V12l3.1 1.9"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.5h10.2A1.8 1.8 0 0 1 18.5 5.3v15.2H6.5z"/><path d="M6.5 3.5A2.5 2.5 0 0 0 4 6v12a2.5 2.5 0 0 0 2.5 2.5"/><path d="M9.8 3.5v6.2l2-1.6 2 1.6V3.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M18.5 7H21M4 17h3.5M13 17h8"/><circle cx="15.2" cy="7" r="2.2"/><circle cx="10.2" cy="17" r="2.2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9.2 7V5.4A1.4 1.4 0 0 1 10.6 4h2.8a1.4 1.4 0 0 1 1.4 1.4V7"/><path d="M6.6 7l.8 12.2A1.9 1.9 0 0 0 9.3 21h5.4a1.9 1.9 0 0 0 1.9-1.8L17.4 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.8 12.6l4.6 4.6L19.4 7"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.2 8.2 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.8V21h14V9.8"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l14 8-14 8z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 3 8l9 5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
};


/* ---------- icon paths (stroke set) ---------- */
const P = {
  gem: '<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18M9 3l3 6 3-6M12 9v12"/>',
  fire: '<path d="M12 3c1.6 3.2 4.2 4.7 4.2 8a4.2 4.2 0 0 1-8.4 0c0-1.3.4-2.1 1-2.9.4 1.3 1.1 1.9 2.1 2.3C10 8.2 11 5.8 12 3z"/><path d="M8.5 15.5A4.5 4.5 0 0 0 12 21a5 5 0 0 0 5-5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  sprout: '<path d="M12 21v-7"/><path d="M12 14c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 14c0-3.4-2.4-5.4-6-5.4 0 3.4 2.4 5.4 6 5.4z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3"/><path d="M12 13v4M9 21h6M10 17h4"/>',
  medal: '<circle cx="12" cy="15" r="5"/><path d="M9 10 7 3h10l-2 7"/><path d="M12 13v4"/>',
  rocket: '<path d="M13 3c3.5 0 6 2.5 6 6 0 4-3.5 7.5-7 9l-3-3c1.5-3.5 5-7 4-12z"/><path d="M9 15l-3 3"/><circle cx="15" cy="8" r="1.4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  star: '<path d="M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z"/>',
  bolt: '<path d="M13 2 4.5 13.5H11l-1 8.5 9-12h-6.5z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8V16a3 3 0 0 0 3 3h1a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8V16a3 3 0 0 1-3 3h-1a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>',
  layers: '<path d="M12 3 3 8l9 5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7"/><path d="M2.5 20h19"/>',
  vol: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
  volOff: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9.5l4 5M20 9.5l-4 5"/>',
  check: '<path d="M4 12.5 9 17.5 20 6.5"/>',
  trash: '<path d="M4 7h16"/><path d="M9.2 7V5.4A1.4 1.4 0 0 1 10.6 4h2.8a1.4 1.4 0 0 1 1.4 1.4V7"/><path d="M6.6 7l.8 12.2A1.9 1.9 0 0 0 9.3 21h5.4a1.9 1.9 0 0 0 1.9-1.8L17.4 7"/>',
  gear: '<path d="M4 7h9M18.5 7H21M4 17h3.5M13 17h8"/><circle cx="15.2" cy="7" r="2.2"/><circle cx="10.2" cy="17" r="2.2"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.3V12l3.1 1.9"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
};
function ico(n, s = 18, extra = '') {
  return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none;vertical-align:-.15em;${extra}">${P[n] || ''}</svg>`;
}

/* ---------- nav ---------- */
const NAV = [['home', 'الرئيسية', IC.home], ['words', 'الكلمات', IC.grid], ['book', 'أخطاء', IC.book], ['skills', 'المهارات', IC.chart]];
let route = { name: 'home' };
function go(name, params = {}) { route = { name, ...params }; render(); }
function renderNav() {
  const n = $('#nav');
  const bc = bookCount();
  const cur = route.name === 'topic' ? 'words' : route.name;
  n.innerHTML = NAV.map(([k, label, ic]) => `<button class="${cur === k ? 'on' : ''}" data-go="${k}">${ic}${k === 'book' && bc ? `<i class="nb">${bc > 99 ? '٩٩+' : fmt(bc)}</i>` : ''}<span>${label}</span></button>`).join('');
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) { if (g.dataset.fresh) clearRun(); go(g.dataset.go); return; }
  let b;
  if ((b = e.target.closest('[data-udrill]'))) { const p = b.dataset.udrill.split(':'); startUnitDrill(p[0], +p[1]); return; }
  if ((b = e.target.closest('[data-unit]'))) { go('unit', { n: +b.dataset.unit }); return; }
  if ((b = e.target.closest('[data-test]'))) { startTest(+b.dataset.test); return; }
  if ((b = e.target.closest('[data-drill]'))) { startDrill(b.dataset.drill); return; }
  if ((b = e.target.closest('[data-skillgo]'))) { go('skill', { k: b.dataset.skillgo }); return; }
  if ((b = e.target.closest('[data-skill]'))) { go('skill', { k: b.dataset.skill }); return; }
  if ((b = e.target.closest('[data-lesson]'))) { go('lesson', { id: b.dataset.lesson }); return; }
  if ((b = e.target.closest('[data-startlesson]'))) { startLesson(b.dataset.startlesson); return; }
  if ((b = e.target.closest('[data-skgo]'))) { go('skilllessons', { k: b.dataset.skgo }); return; }
  if ((b = e.target.closest('[data-sklesson]'))) { const p = b.dataset.sklesson.split(':'); go('skilllesson', { k: p[0], id: p[1] }); return; }
  if ((b = e.target.closest('[data-explain]'))) { const p = b.dataset.explain.split(':'); go('explain', { k: p[0], id: p[1] }); return; }
  if ((b = e.target.closest('[data-testme]'))) { const p = b.dataset.testme.split(':'); startSkillTest(p[0], p[1]); return; }
  if ((b = e.target.closest('[data-lfstart]'))) { const p = b.dataset.lfstart.split(':'); lfStart(p[0], p[1]); return; }
  if ((b = e.target.closest('#resumeBtn'))) { runGo(RUN); return; }
  if ((b = e.target.closest('[data-gstep]'))) {
    const d = b.dataset.gstep;
    if (d === 'next') { GSTEP.i++; }
    else if (d === 'prev') { GSTEP.i = Math.max(0, GSTEP.i - 1); }
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if ((b = e.target.closest('[data-mcheck]'))) {
    const card = b.closest('[data-mcard]');
    if (!card || card.dataset.done) return;
    card.dataset.done = '1';
    const ok = b.dataset.mok === '1';
    let right = '';
    card.querySelectorAll('[data-mcheck]').forEach((x) => {
      x.disabled = true;
      if (x.dataset.mok === '1') { x.classList.add('gok'); right = x.textContent; }
    });
    if (!ok) { b.classList.add('gno', 'gsel'); }
    if (card.dataset.mgate === '1') { const nx = document.getElementById('gNext'); if (nx) { nx.disabled = false; nx.classList.remove('dim'); } }
    const res = card.querySelector('.gres');
    if (res) {
      res.hidden = false;
      const why = card.dataset.mwhy || '';
      res.innerHTML = ok
        ? `<b class="ok">✓ صح.</b> ${why}`
        : `<b class="no">✗ مش دي.</b> الصح: <b class="en" dir="ltr">${right}</b>. ${why}`;
    }
    return;
  }
});

/* ---------- كارت الاستكمال على الرئيسية ---------- */
function runLabel(r) {
  if (!r) return '';
  if (r.kind === 'test') return 'اختبار وحدة ' + fmt(r.u ? r.u.n : 1);
  if (r.kind === 'lesson') { const L = gLesson(r.lesson); return L ? 'اختبار: ' + L.title : 'اختبار قواعد'; }
  if (r.kind === 'drill') { const m = SKMETA[r.sk]; return m ? 'تمرين ' + m.name : 'تمرين مهارة'; }
  if (r.kind === 'review') return r.src === 'new' ? 'كلمات جديدة' : r.src === 'book' ? 'دفتر الأخطاء' : 'مراجعة';
  return 'اختبار';
}
function runGo(r) {
  if (!r) return;
  if (r.kind === 'test') return go('test', { n: r.u ? r.u.n : 1 });
  if (r.kind === 'lesson') return go('lessonrun', { id: r.lesson });
  if (r.kind === 'drill') return go('drill', { k: r.sk });
  return go('home');
}
function runResumeCard() {
  if (!RUN || RUN.done || !RUN.steps || !RUN.steps.length) return '';
  if (RUN.kind === 'daily') return '';
  const at = Math.min(RUN.i + 1, RUN.steps.length);
  return `<button id="resumeBtn" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;padding:14px 16px;border-radius:22px;border:1px solid var(--tint-violet-line);background:var(--tint-violet);color:var(--on-violet);font-family:inherit;cursor:pointer;text-align:right">
    <span class="row" style="gap:10px;align-items:center">
      <span style="display:inline-flex;width:34px;height:34px;border-radius:12px;align-items:center;justify-content:center;background:var(--surface2);border:1px solid var(--tint-violet-line)">${ico('play', 15)}</span>
      <span><b style="font-size:13.5px;display:block">كمّل ${runLabel(RUN)}</b>
      <span style="font-size:11px;font-weight:700;opacity:.85">واقف عند ${fmt(at)} من ${fmt(RUN.steps.length)}</span></span>
    </span>
    <span style="display:inline-flex;opacity:.75">${ico('chev', 16)}</span>
  </button>`;
}

/* ---------- home ---------- */
function nextTarget() {
  const order = ['word', 'grammar', 'listen', 'read', 'write', 'pron', 'speak'];
  for (let i = 0; i < order.length; i++) {
    const k = order[i];
    const list = skillLessonList(k);
    const next = list.filter((l) => !l.done)[0];
    if (next) return { k: k, id: next.id, title: next.title, skill: (SKMETA[k] || {}).name || k };
  }
  const first = skillLessonList('word')[0];
  return first ? { k: 'word', id: first.id, title: first.title, skill: 'المفردات' } : null;
}

function screenHome() {
  const lv = levelOf(S.xp), s0 = levelStart(lv), e0 = levelEnd(lv);
  const pct = Math.max(0, Math.min(100, Math.round(((S.xp - s0) / (e0 - s0)) * 100)));
  const todayN = S.days[todayKey()] || 0;
  const goalPct = clamp(Math.round((todayN / S.goal) * 100), 0, 100);
  const learned = Object.keys(S.words).length;
  const C = 2 * Math.PI * 62;
  const name = (S.name || '');
  const live = RUN && !RUN.done && RUN.steps && RUN.steps.length;
  const tgt = live ? null : nextTarget();
  const unitsDone = passedCount();

  return `<div class="screen">
    <div class="between" style="margin-bottom:14px">
      <div>
        <p class="h1">${name ? 'أهلاً ' + name : 'أهلاً بيك'}</p>
        <p class="sub">${cnt(learned, 'word')} بدأت تحفظها من ${fmt(WORDS.length)}</p>
      </div>
      <div class="row" style="gap:8px;align-items:center">
        <button class="spk" aria-label="الإعدادات" data-go="settings">${ico('gear',18)}</button>
        <div class="chip pill-grad" style="font-size:12.5px">${ico('gem',13)} ${fmt(S.xp)}</div>
      </div>
    </div>

    ${typeof homeTodayCard === 'function' ? homeTodayCard() : ''}
    ${typeof homeReadCard === 'function' ? homeReadCard() : ''}
    ${typeof weekCard === 'function' ? weekCard() : ''}
    ${typeof wpCard === 'function' ? wpCard() : ''}

    <div class="hero">
      <div class="glow"></div>
      <div class="row" style="gap:16px;align-items:center;position:relative">
        <div class="ring" style="width:132px;height:132px">
          <svg width="132" height="132">
            <defs>
              <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="var(--violet)"/><stop offset="1" stop-color="var(--mint)"/>
              </linearGradient>
            </defs>
            <circle cx="66" cy="66" r="56" stroke="var(--track)" stroke-width="10" fill="none"/>
            <circle cx="66" cy="66" r="56" stroke="url(#g1)" stroke-width="10" fill="none" stroke-linecap="round"
              stroke-dasharray="${2 * Math.PI * 56}" stroke-dashoffset="${2 * Math.PI * 56 - (2 * Math.PI * 56 * goalPct) / 100}"
              style="transition:stroke-dashoffset .9s cubic-bezier(.2,.9,.3,1);filter:drop-shadow(0 6px 16px rgba(45,225,168,.45))"/>
          </svg>
          <div class="val"><b>${fmt(todayN)}</b><span>من ${fmt(S.goal)} النهاردة</span></div>
        </div>
        <div style="flex:1;min-width:0">
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <span class="chip" style="background:var(--tint-amber);color:var(--on-amber);border-color:var(--tint-amber-line)">${ico('fire',12)} ${cnt(S.streak, 'day')}</span>
            <span class="chip">مستوى ${fmt(lv)}</span>
          </div>
          <div style="height:8px;border-radius:999px;background:var(--track);overflow:hidden;margin-top:12px">
            <i style="display:block;height:100%;width:${pct}%;border-radius:999px;
              background:linear-gradient(90deg,var(--violet),var(--mint));transition:width .8s;box-shadow:0 0 14px rgba(45,225,168,.6)"></i>
          </div>
          <div class="kbd" style="margin-top:6px">${fmt(pct)}% للمستوى ${fmt(lv + 1)}</div>
        </div>
      </div>
    </div>

    ${typeof homeTalkCard === 'function' ? homeTalkCard() : ''}
    ${typeof homeAskCard === 'function' ? homeAskCard() : ''}

    ${(() => {
      const dq = dueWords().length;
      return `<div class="card" style="padding:16px;margin-top:14px;border-color:var(--tint-violet-line);background:linear-gradient(180deg,var(--tint-violet),transparent)">
        <div class="between"><b style="font-size:13.5px">مراجعة النهاردة</b><span class="kbd">${dq ? cnt(dq, 'word') + ' مستحقة' : 'خلصت ✓'}</span></div>
        ${dq
          ? `<p class="sub" style="margin-top:6px">الكلمات اللي المفروض ترجعها النهاردة، بالترتيب.</p>
             <button class="btn primary full" style="margin-top:11px;padding:17px;font-size:16px" data-go="review" data-fresh="1">${ico('brain', 16)} ابدأ المراجعة · ${cnt(Math.min(dq, 20), 'word')}</button>`
          : `<p class="sub" style="margin-top:6px">مفيش مراجعة النهاردة ✓ — الكلمات الجديدة من صفحة المهارات.</p>`}
      </div>`;
    })()}

    ${live
      ? `<button class="btn ghost full" id="resumeBtn" style="margin-top:12px;padding:17px;font-size:15.5px;display:flex;align-items:center;justify-content:center;gap:9px">
          ${ico('play', 17)} كمّل ${runLabel(RUN)} · ${fmt(Math.min(RUN.i + 1, RUN.steps.length))} من ${fmt(RUN.steps.length)}
        </button>`
      : tgt
        ? `<button class="btn ghost full" style="margin-top:12px;padding:17px;font-size:15.5px" data-sklesson="${tgt.k}:${tgt.id}">
            ${ico('play', 17)} ابدأ بمهارة ${tgt.skill}
          </button>
          <div class="kbd" style="text-align:center;margin-top:8px">الدرس الجاي: ${tgt.title}</div>`
        : `<button class="btn ghost full" data-go="skills" style="margin-top:12px;padding:17px;font-size:15.5px">${ico('chart', 17)} كل المهارات</button>`}

    <div class="card" style="padding:15px;margin-top:14px">
      <div class="between"><b style="font-size:13px">كلمة النهاردة</b><span class="kbd">${dailyWord().ta || ''}</span></div>
      <div class="row" style="justify-content:space-between;margin-top:9px;gap:10px;align-items:center">
        <div style="min-width:0">
          <div class="en" style="font-size:22px;font-weight:800;letter-spacing:-.4px">${dailyWord().en}</div>
          <div style="font-size:13.5px;color:var(--ink2);margin-top:3px;font-weight:700">${dailyWord().ar}</div>
          ${dailyWord().pr ? `<div style="font-size:11.5px;color:var(--muted);margin-top:5px">${dailyWord().pr}</div>` : ''}
        </div>
        <button class="spk" aria-label="اسمع الكلمة" data-say="${dailyWord().en}">${ico('vol',18)}</button>
      </div>
    </div>

    <div class="card" style="padding:14px;margin-top:12px">
      <div class="between"><b style="font-size:13px">المهارات</b><span class="kbd">${fmt(unitsDone)} من ${fmt(UNITS.length)} وحدة خلصت</span></div>
      <div class="hgrid">
        ${Object.keys(SKMETA).map((k) => `<button class="hsk" data-skgo="${k}">
          <span class="hskico">${ico(SKMETA[k].ic, 15)}</span>
          <span class="hsknm">${SKMETA[k].name}</span>
          <span class="hsklv">${fmt(skLvl(k))}</span>
        </button>`).join('')}
      </div>
      <div class="row" style="gap:8px">
        <button class="hlink" data-go="skills">كل المهارات والأقسام ${ico('chev', 14)}</button>
        <button class="hlink" data-go="progress">تقدمي ${ico('chart', 13)}</button>
      </div>
    </div>

    ${(() => {
      if (!passedCount()) return '';
      const nx = storyNext();
      const label = nx ? `الحكاية · الحلقة ${fmt(nx.n)} — ${nx.title}` : 'الحكاية · الحلقات المفتوحة خلصت';
      return `<button class="hbook" style="background:var(--tint-mint);border-color:var(--tint-mint-line);color:var(--on-mint)" data-go="story">
        ${ico('book', 16)} <b>${label}</b>
        <span style="opacity:.7">${ico('chev', 15)}</span>
      </button>`;
    })()}

    ${bookCount() ? `<button class="hbook" data-go="book">
      ${ico('book', 16)} <b>${cnt(bookCount(), 'word')} في دفتر الأخطاء</b>
      <span style="opacity:.7">${ico('chev', 15)}</span>
    </button>` : ''}

    <p class="kbd" style="text-align:center;margin-top:16px">التقدم محفوظ على جهازك فقط · يشتغل أوفلاين<br>النسخة ${fmt(+APP_VER)}</p>
  </div>`;
}

/* ---------- تقدمي (merged into home) ---------- */
function progressCard() {
  const boxes = [0, 0, 0, 0, 0, 0];
  Object.values(S.words).forEach((w) => { boxes[clamp(w.box, 0, 5)]++; });
  const started = Object.keys(S.words).length;
  const mastered = boxes[4] + boxes[5];
  const working = boxes[1] + boxes[2] + boxes[3];
  const fresh = boxes[0];
  const pctOf = (n) => (started ? Math.round((n / started) * 100) : 0);
  const heat = [];
  for (let i = 27; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = d.toISOString().slice(0, 10);
    const n = S.days[k] || 0;
    heat.push(`<i class="${n >= 10 ? 'on' : n > 0 ? 'mid' : ''}" title="${k}"></i>`);
  }
  const earned = BADGES.filter((b) => b.test());
  const chips = earned.length
    ? earned.slice(0, 5).map((b) => `<span class="bchip on" title="${b.desc}">${ico(b.icon, 13)}<b>${b.name}</b></span>`).join('')
      + (earned.length > 5 ? `<span class="bchip">+${fmt(earned.length - 5)}</span>` : '')
    : `<span class="kbd">لسه مفيش إنجازات — خلّص أول جلسة وهيتفتح أول واحد</span>`;
  return `<div class="card" style="padding:16px;margin-top:12px">
    <div class="between"><b style="font-size:13.5px">تقدمي</b><span class="kbd">${fmt(started)} بدأتها · ${fmt(mastered)} متقنة</span></div>

    <div class="between" style="margin-top:14px;font-size:11.5px;font-weight:800;color:var(--ink2)"><span>آخر 28 يوم</span><span>${fmt(S.days[todayKey()] || 0)} كلمة النهاردة</span></div>
    <div class="heat" style="margin-top:8px">${heat.join('')}</div>

    <div class="between" style="margin-top:16px;font-size:11.5px;font-weight:800;color:var(--ink2)"><span>توزيع الحفظ</span><span>${cnt(started, 'word')}</span></div>
    <div class="stack" style="margin-top:8px">
      <i style="width:${pctOf(mastered)}%;background:linear-gradient(90deg,var(--mint),var(--mint2))"></i>
      <i style="width:${pctOf(working)}%;background:var(--sky)"></i>
      <i style="width:${pctOf(fresh)}%;background:var(--track2)"></i>
    </div>
    <div class="row" style="gap:12px;margin-top:9px;flex-wrap:wrap">
      <span class="kbd"><i class="lg" style="background:var(--mint)"></i> متقنة ${fmt(mastered)}</span>
      <span class="kbd"><i class="lg" style="background:var(--sky)"></i> بتراجع ${fmt(working)}</span>
      <span class="kbd"><i class="lg" style="background:var(--track2)"></i> جديدة ${fmt(fresh)}</span>
    </div>

    <div class="between" style="margin-top:16px;font-size:11.5px;font-weight:800;color:var(--ink2)"><span>الإنجازات</span><span>${fmt(earned.length)}/${fmt(BADGES.length)}</span></div>
    <div class="brow">${chips}</div>
  </div>`;
}
function dailyWord() {
  const d = new Date();
  const seed = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
  return WORDS[seed % WORDS.length];
}
function masteredCount() { return Object.values(S.words).filter((w) => w.box >= 4).length; }
/* ---------- session ---------- */
let sess = null;
function startSession(deck) {
  let d = deck;
  if (!d) {
    const due = dueWords();
    const fresh = newWords(Math.max(6, S.goal - due.length));
    d = { mode: 'word', title: '', items: [...due, ...fresh].slice(0, Math.max(10, S.goal)) };
  }
  if (!d.items.length) { toast('مفيش كلمات جديدة، خلصت كل الكلمات'); return; }
  sess = { mode: d.mode, title: d.title || '', q: d.items, i: 0, combo: 0, xp: 0, right: 0, wrong: 0, start: Date.now() };
  go('session');
  setTimeout(() => speak(sess.q[0].say || sess.q[0].en), 320);
}
function screenSession() {
  if (!sess) {
    const due = dueWords().length, fresh = Math.max(0, S.goal - due);
    return `<div class="screen">
      <p class="h1">جلسة جديدة</p>
      <p class="sub">كلمات مستحقة من مراجعتك + كلمات جديدة</p>
      <div class="hero" style="margin-top:16px;padding:22px;text-align:center">
        <div class="glow"></div>
        <div style="position:relative">
          <div style="display:inline-grid;place-items:center;width:64px;height:64px;border-radius:22px;background:var(--tint-mint);border:1px solid var(--tint-mint-line);color:var(--mint)">${ico('target',30)}</div>
          <p style="font-family:Manrope;font-size:40px;font-weight:800;letter-spacing:-1.5px;margin:12px 0 2px">${fmt(Math.max(10, S.goal))}</p>
          <p class="sub" style="margin:0">كلمة في الجلسة دي</p>
        </div>
        <div class="mini" style="margin-top:18px">
          <div class="m"><b>${fmt(due)}</b><span>مستحقة</span></div>
          <div class="m"><b>${fmt(fresh)}</b><span>جديدة</span></div>
          <div class="m"><b>${fmt(S.streak)}</b><span>ستريك</span></div>
        </div>
        <button class="btn primary full" id="startBtn" style="margin-top:18px">يلا نبدأ</button>
      </div>
      <div class="card" style="padding:16px;margin-top:12px">
        <b style="font-size:13px">إزاي الجلسة بتشتغل</b>
        <div class="steps" style="margin-top:10px">
          <div class="step"><i>1</i><span>الكلمة ومعناها ونطقها بيظهروا مع بعض، والنطق بيشتغل لوحده</span></div>
          <div class="step"><i>2</i><span>انت بس تقول: فاكرها ولا مش فاكرها</span></div>
          <div class="step"><i>3</i><span>اللي مش فاكرها بيرجع لك تاني قريب، واللي فاكرها بيبعد</span></div>
        </div>
      </div>
      <div class="card" style="padding:16px;margin-top:12px">
        <div class="between"><b style="font-size:13px">محتاج مراجعة سريعة؟</b></div>
        <div class="row" style="gap:9px;margin-top:11px">
          <button class="btn ghost" data-go="words" style="flex:1;font-size:12.5px">المواضيع</button>
          <button class="btn ghost" data-go="refs" style="flex:1;font-size:12.5px">المراجع</button>
        </div>
      </div>
    </div>`;
  }
  if (sess.i >= sess.q.length) return screenSummary();
  const it = sess.q[sess.i];
  const isWord = sess.mode === 'word' || sess.mode === 'book';
  const st = isWord ? wstate(it.id) : null;
  const label = sess.mode === 'book' ? 'دفتر الأخطاء' : sess.title || (sess.mode === 'word' ? (st.box < 0 ? 'كلمة جديدة' : 'مراجعة · صندوق ' + fmt(st.box + 1)) : 'مراجعة');
  return `<div class="screen" style="min-height:calc(100vh - 170px);display:flex;flex-direction:column">
    <div class="between" style="margin-bottom:10px">
      <span class="chip">${fmt(sess.i + 1)} / ${fmt(sess.q.length)}</span>
      <span class="chip ${sess.mode === 'word' && st.box < 0 ? 'pill-grad' : ''}">${label}</span>
      <span class="chip" style="background:var(--tint-amber);color:var(--on-amber);border-color:var(--tint-amber-line)">${ico('fire',12)} ${fmt(sess.combo)}</span>
    </div>
    <div style="height:6px;border-radius:999px;background:var(--track);overflow:hidden;margin-bottom:14px">
      <i style="display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--violet),var(--mint));width:${(sess.i / sess.q.length) * 100}%;transition:width .4s"></i>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;padding-bottom:4px">
      <div class="wcard" id="card" style="flex:1;display:grid;place-content:center">
        <div class="enw en">${it.en}</div>
        <div class="arw">${it.ar}</div>
        ${it.pr ? `<div class="prw">${it.pr}</div>` : ''}
        ${it.note ? `<div class="hint">${it.note}</div>` : ''}
      </div>
      <div class="grades" style="grid-template-columns:1fr 1fr;margin-top:16px">
        <button class="g0" data-g="0" style="padding:16px;font-size:15px">مش فاكرها</button>
        <button class="g3" data-g="2" style="padding:16px;font-size:15px">فاكرها</button>
      </div>
      <p class="kbd" style="text-align:center;margin-top:10px">باقي ${cnt(sess.q.length - sess.i - 1, 'word')} في الجلسة</p>
    </div>
  </div>`;
}
function screenSummary() {
  const mins = Math.max(1, Math.round((Date.now() - sess.start) / 60000));
  const total = sess.q.length || 1;
  const acc = Math.round((sess.right / total) * 100);
  const C = 2 * Math.PI * 54;
  return `<div class="screen" style="text-align:center">
    <div class="ring" style="margin:14px auto 0;width:150px;height:150px">
      <svg width="150" height="150">
        <defs><linearGradient id="gs" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--violet)"/><stop offset="1" stop-color="var(--mint)"/></linearGradient></defs>
        <circle cx="75" cy="75" r="54" stroke="var(--track)" stroke-width="12" fill="none"/>
        <circle cx="75" cy="75" r="54" stroke="url(#gs)" stroke-width="12" fill="none" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${C - (C * acc) / 100}"
          style="transition:stroke-dashoffset 1s cubic-bezier(.2,.9,.3,1);filter:drop-shadow(0 6px 18px rgba(45,225,168,.5))"/>
      </svg>
      <div class="val"><b>${fmt(acc)}%</b><span>دقة الجلسة</span></div>
    </div>
    <p class="h1" style="margin-top:14px">${acc >= 80 ? 'جلسة نار' : acc >= 50 ? 'شغل حلو' : 'بداية كويسة'}</p>
    <p class="sub">${cnt(sess.q.length, 'word')} في ${fmt(mins)} دقيقة</p>
    <div class="stats" style="margin-top:16px">
      <div class="stat"><b style="color:var(--mint)">${fmt(sess.right)}</b><span>فاكرها</span></div>
      <div class="stat"><b style="color:var(--rose)">${fmt(sess.wrong)}</b><span>مش فاكرها</span></div>
      <div class="stat"><b style="color:var(--violet)">+${fmt(sess.xp)}</b><span>XP</span></div>
      <div class="stat"><b style="color:var(--amber)">${fmt(S.streak)}</b><span>ستريك</span></div>
    </div>
    ${(sess.wrongList || []).length ? `<div class="card" style="margin-top:12px;padding:0;overflow:hidden;text-align:right">
      <div style="padding:12px 14px;font-weight:800;font-size:12.5px;border-bottom:1px solid var(--line)">كلمات تراجعها تاني</div>
      ${sess.wrongList.slice(0, 8).map((w) => `<div class="wrow"><div class="l"><div class="en">${w.en}</div><div class="ar">${w.ar}</div></div></div>`).join('')}
    </div>` : ''}
    <button class="btn primary full" id="againBtn" style="margin-top:16px">جلسة تانية</button>
    <button class="btn ghost full" data-go="words" style="margin-top:9px">المواضيع</button>
  </div>`;
}

/* ---------- words ---------- */
function topics() {
  const m = new Map();
  for (const w of WORDS) {
    if (!m.has(w.t)) m.set(w.t, { t: w.t, ta: w.ta, n: 0, done: 0 });
    const o = m.get(w.t); o.n++; if (S.words[w.id]) o.done++;
  }
  return [...m.values()];
}

function screenWords() {
  return `<div class="screen">
    <p class="h1">الكلمات</p>
    <p class="sub">${cnt(WORDS.length, 'word')} وتعبير في ${fmt(topics().length)} موضوع</p>
    <button class="btn primary full" data-go="quiz" style="margin-top:14px">
      ${ico('brain',17)} اختبار شامل · ${fmt(Math.min(quizPool('__all__').length, QUIZ_ALL_CAP))} سؤال
    </button>
    <button class="lcard" data-deck="irregular" style="margin-top:12px">
      <span class="lico">${ico('bolt', 18)}</span>
      <span class="ltx"><b>مراجعة الأفعال الشاذة</b><i>${fmt(REF.irregular.length)} فعل · الماضي والتصريف التالت</i></span>
      <span class="lend"><span class="lchev">${ico('chev', 15)}</span></span>
    </button>
    <div style="margin-top:14px" class="grid2">
      ${topics().map((o) => {
        const p = Math.round((o.done / o.n) * 100);
        const R = 20, C = 2 * Math.PI * R;
        const col = p === 0 ? 'var(--track2)' : p < 50 ? 'var(--violet)' : p < 100 ? 'var(--sky)' : 'var(--mint)';
        return `<div class="tile" data-topic="${o.t}" style="min-height:0;padding:14px">
          <div class="row" style="gap:10px;align-items:center">
            <div style="position:relative;width:48px;height:48px;flex:0 0 auto">
              <svg width="48" height="48" style="transform:rotate(-90deg)">
                <circle cx="24" cy="24" r="${R}" stroke="var(--track)" stroke-width="4" fill="none"/>
                <circle cx="24" cy="24" r="${R}" stroke="${col}" stroke-width="4" fill="none" stroke-linecap="round"
                  stroke-dasharray="${C}" stroke-dashoffset="${C - (C * p) / 100}"/>
              </svg>
              <span style="position:absolute;inset:0;display:grid;place-items:center;font-family:Manrope;font-size:9.5px;font-weight:800;color:var(--ink2)">${p}%</span>
            </div>
            <div style="min-width:0;flex:1">
              <b style="font-size:12.5px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${o.ta || o.t}</b>
              <div class="kbd en" style="margin-top:3px;color:var(--muted)">${fmt(o.done)}/${fmt(o.n)}</div>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}
function screenTopic(name) {
  const list = WORDS.filter((w) => w.t === name);
  return `<div class="screen">
    <div class="between" style="margin-bottom:12px">
      <div><p class="h1">${list[0]?.ta || name}</p><p class="sub">${cnt(list.length, 'word')}</p></div>
      <button class="btn ghost" data-go="words" style="padding:10px 14px">رجوع</button>
    </div>
    <input class="search" id="q" placeholder="دوّر على كلمة أو معنى…" />
    <div class="card" style="margin-top:12px;overflow:hidden" id="list">
      ${list.map(rowHtml).join('')}
    </div>
  </div>`;
}
function rowHtml(w) {
  const st = S.words[w.id];
  const cls = st ? 'b' + clamp(st.box, 1, 5) : '';
  return `<div class="wrow" data-en="${w.en}" data-ar="${w.ar}">
    <div class="l"><div class="en">${w.en}</div><div class="ar">${w.ar}</div>${w.pr ? `<div class="pr">${w.pr}</div>` : ''}</div>
    <div class="row" style="gap:8px"><span class="dot ${cls}"></span>
      <button class="spk" data-say="${w.en}">${ico('vol',18)}</button></div>
  </div>`;
}
/* ---------- achievements ---------- */
const BADGES = [
  { id: 'first', icon: 'sprout', name: 'أول خطوة', desc: 'أول كلمة تحفظها', test: () => Object.keys(S.words).length >= 1 },
  { id: 'ten', icon: 'fire', name: 'عشرة على عشرة', desc: '١٠ كلمات', test: () => Object.keys(S.words).length >= 10 },
  { id: 'fifty', icon: 'bolt', name: 'خمسين', desc: '٥٠ كلمة', test: () => Object.keys(S.words).length >= 50 },
  { id: 'hundred', icon: 'medal', name: 'المية', desc: '١٠٠ كلمة', test: () => Object.keys(S.words).length >= 100 },
  { id: 'half', icon: 'rocket', name: 'نص الطريق', desc: '٦٠٠ كلمة', test: () => Object.keys(S.words).length >= 600 },
  { id: 'streak3', icon: 'cal', name: '٣ أيام ورا بعض', desc: 'ستريك ٣ أيام', test: () => S.streak >= 3 },
  { id: 'streak7', icon: 'cal', name: 'أسبوع كامل', desc: 'ستريك ٧ أيام', test: () => S.streak >= 7 },
  { id: 'level5', icon: 'star', name: 'مستوى ٥', desc: 'اوصل للمستوى ٥', test: () => levelOf(S.xp) >= 5 },
  { id: 'master20', icon: 'gem', name: 'بيتثبت', desc: '٢٠ كلمة متقنة', test: () => masteredCount() >= 20 },
  { id: 'goal', icon: 'target', name: 'هدف اليوم', desc: 'تخلص هدفك اليومي مرة', test: () => (S.days[todayKey()] || 0) >= S.goal },
];
function badgesHtml() {
  return `<div class="grid2" style="gap:10px">
    ${BADGES.map((b) => {
      const on = b.test();
      return `<div class="tile" style="opacity:${on ? 1 : .55};text-align:center;padding:14px 8px">
        <div style="color:${on ? 'var(--mint)' : 'var(--muted)'}">${ico(b.icon,26)}</div>
        <b style="font-size:12.5px;display:block;margin-top:6px">${b.name}</b>
        <div class="kbd" style="margin-top:2px">${b.desc}</div>
      </div>`;
    }).join('')}
  </div>`;
}

/* ---------- references ---------- */
function screenRefs() {
  return `<div class="screen">
    <p class="h1">مراجع من الكتاب</p>
    <p class="sub">نفس نظام اللعبة: الفعل أو حرف الجر يظهر، وانت تقول فاكر ولا لأ</p>
    <div style="display:grid;gap:12px;margin-top:16px">
      <div class="tile" data-deck="irregular" style="padding:18px">
        <div class="row" style="gap:12px"><div class="ico">${ico('bolt',18)}</div>
          <div style="flex:1"><b style="font-size:15px">الأفعال الشاذة</b>
            <div class="kbd">${fmt(REF.irregular.length)} فعل · الماضي والتصريف التالت</div></div>
          <div style="color:var(--muted)">${ico('chev',18)}</div></div>
      </div>
      <div class="tile" data-deck="preps" style="padding:18px">
        <div class="row" style="gap:12px"><div class="ico">${ico('link',18)}</div>
          <div style="flex:1"><b style="font-size:15px">حروف الجر</b>
            <div class="kbd">${fmt(REF.preps.length)} حرف · مع مثال وترجمته</div></div>
          <div style="color:var(--muted)">${ico('chev',18)}</div></div>
      </div>
    </div>
    <div class="card" style="padding:14px;margin-top:14px">
      <p class="kbd" style="margin:0;line-height:1.9">كل جلسة بتلف على العناصر بالترتيب وتشغّل النطق لوحده. الجلسات دي للتدريب السريع ومش بتتحسب في تقدم الكلمات.</p>
    </div>
  </div>`;
}
/* ---------- topic hub + quiz ---------- */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function topicStats(name) {
  const pool = WORDS.filter((w) => w.t === name);
  const done = pool.filter((w) => S.words[w.id]).length;
  const master = pool.filter((w) => (S.words[w.id] || {}).box >= 4).length;
  return { pool, done, master, pct: pool.length ? Math.round((done / pool.length) * 100) : 0 };
}
function screenTopic(name) {
  const st = topicStats(name);
  const unlocked = st.pct >= 40;
  const best = (S.quizBest || {})[name];
  return `<div class="screen">
    <div class="between" style="margin-bottom:12px">
      <div><p class="h1">${st.pool[0]?.ta || name}</p>
        <p class="sub">${cnt(st.pool.length, 'word')} · ${fmt(st.done)} بدأتها · ${fmt(st.master)} متقنة</p></div>
      <button class="btn ghost" data-go="words" style="width:42px;height:42px;padding:0;border-radius:14px">${ico('chev',18)}</button>
    </div>
    <div class="card" style="padding:16px">
      <div class="row" style="gap:14px">
        <div style="flex:1">
          <b style="font-size:14px">تقدمك في الموضوع</b>
          <div class="kbd" style="margin-top:6px">${fmt(st.done)} من ${cnt(st.pool.length, 'word')} بدأتها</div>
          <div style="height:9px;border-radius:999px;background:var(--track);overflow:hidden;margin-top:10px">
            <i style="display:block;height:100%;width:${st.pct}%;border-radius:999px;background:linear-gradient(90deg,var(--violet),var(--mint))"></i>
          </div>
        </div>
        <div style="font-family:Manrope,sans-serif;font-size:26px;font-weight:800;color:var(--mint)">${fmt(st.pct)}%</div>
      </div>
    </div>
    <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
      <span class="chip">${cnt(st.pool.length, 'word')}</span>
      <span class="chip" style="background:var(--tint-violet);color:var(--on-violet);border-color:var(--tint-violet-line)">${fmt(st.done)} بدأتها</span>
      <span class="chip" style="background:var(--tint-mint);color:var(--on-mint);border-color:var(--tint-mint-line)">${fmt(st.master)} متقنة</span>
    </div>
    <div style="display:grid;gap:12px;margin-top:14px">
      <div class="tile" data-session-topic="${name}" style="padding:18px">
        <div class="row" style="gap:12px"><div class="ico">${ico('target',18)}</div>
          <div style="flex:1"><b style="font-size:15px">جلسة مراجعة</b><div class="kbd">كلمة + معنى + نطق، وانت تقول فاكر ولا لأ</div></div>
          <div style="color:var(--muted)">${ico('chev',18)}</div></div>
      </div>
      <div class="tile" ${unlocked ? `data-quiz="${name}"` : `data-lockquiz="${name}"`} style="padding:18px;${unlocked ? '' : 'opacity:.8'}">
        <div class="row" style="gap:12px"><div class="ico">${ico(unlocked ? 'brain' : 'lock', 18)}</div>
          <div style="flex:1"><b style="font-size:15px">اختبار الموضوع</b>
            <div class="kbd">${unlocked ? (best ? `أحسن نتيجة: ${fmt(best)}% · ${cnt(st.pool.length, 'q')}` : `${cnt(st.pool.length, 'q')} على كل كلمات الموضوع`) : `مقفول لحد ما تبدأ ${fmt(40)}٪ — انت بدأت ${fmt(st.done)} من ${cnt(st.pool.length, 'word')} (${fmt(st.pct)}٪)`}</div>
            ${unlocked ? '' : `<div style="height:6px;border-radius:999px;background:var(--track);overflow:hidden;margin-top:8px"><i style="display:block;height:100%;width:${Math.min(100, st.pct)}%;border-radius:999px;background:linear-gradient(90deg,var(--violet),var(--mint))"></i></div>`}
          </div>
          <div style="color:var(--muted)">${ico(unlocked ? 'chev' : 'lock', 18)}</div></div>
      </div>
    </div>
    <div class="card" style="padding:14px;margin-top:12px">
      <div class="between"><b style="font-size:13px">كلمات الموضوع</b><span class="kbd">${fmt(st.pool.length)}</span></div>
      <div style="display:grid;gap:0;margin-top:8px">
        ${st.pool.slice(0, 6).map((w) => {
          const box = (S.words[w.id] || {}).box;
          const dot = box === undefined ? 'var(--track2)' : box >= 4 ? 'var(--mint)' : box >= 1 ? 'var(--sky)' : 'var(--violet)';
          return `<div class="wrow"><i style="width:8px;height:8px;border-radius:99px;background:${dot};flex:none"></i>
            <div class="l"><div class="en">${w.en}</div><div class="ar">${w.ar}</div></div></div>`;
        }).join('')}
      </div>
      ${st.pool.length > 6 ? `<div class="kbd" style="margin-top:8px;text-align:center">و${cnt(st.pool.length - 6, 'word')} كمان جوه الجلسة</div>` : ''}
      <div class="row" style="gap:12px;margin-top:10px;justify-content:center;flex-wrap:wrap">
        <span class="kbd"><i style="display:inline-block;width:7px;height:7px;border-radius:99px;background:var(--violet)"></i> جديدة</span>
        <span class="kbd"><i style="display:inline-block;width:7px;height:7px;border-radius:99px;background:var(--sky)"></i> بتراجع</span>
        <span class="kbd"><i style="display:inline-block;width:7px;height:7px;border-radius:99px;background:var(--mint)"></i> متقنة</span>
      </div>
    </div>
  </div>`;
}
let quiz = null;
let qTimer = null;
const QUIZ_ALL_CAP = 50;
const ROUND_INFO = { 1: ['سهل', 'كلمة ← معناها'], 2: ['متوسط', 'معنى ← الكلمة'], 3: ['صعب', 'سماع ← معنى'] };

function quizPool(topic) {
  if (topic === '__all__') {
    const started = WORDS.filter((w) => S.words[w.id]);
    return started.length >= 8 ? started : WORDS;
  }
  return WORDS.filter((w) => w.t === topic);
}
function quizDeck(topic) {
  const pool = quizPool(topic);
  if (topic !== '__all__') return pool;
  const book = pool.filter((w) => bookHas(w.id));
  const rest = shuffle(pool.filter((w) => !bookHas(w.id)));
  const keep = book.slice(0, QUIZ_ALL_CAP);
  return shuffle([...keep, ...rest.slice(0, Math.max(0, QUIZ_ALL_CAP - keep.length))]);
}
function pickOthers(w, pool) {
  const same = pool.filter((x) => x.id !== w.id);
  const src = same.length >= 3 ? same : WORDS.filter((x) => x.id !== w.id);
  return shuffle([...src]).slice(0, 3);
}
function startQuiz(topic) {
  const pool = quizPool(topic);
  if (topic !== '__all__' && topicStats(topic).pct < 40) { toast('الاختبار بيتفتح لما تبدأ ٤٠% من كلمات الموضوع'); return; }
  if (pool.length < 4) { toast('محتاج ٤ كلمات على الأقل في الموضوع ده'); return; }
  const deck = quizDeck(topic);
  const n = deck.length, a = Math.ceil(n / 3), b = Math.ceil((2 * n) / 3);
  const build = (list, kind, round) => list.map((w) => ({ w, kind, round, opts: shuffle([w, ...pickOthers(w, pool)]) }));
  const qs = [
    ...build(deck.slice(0, a), 'en2ar', 1),
    ...build(deck.slice(a, b), 'ar2en', 2),
    ...build(deck.slice(b), 'listen', 3),
  ];
  quiz = { topic, qs, i: 0, correct: 0, wrong: [], picked: null, start: Date.now(), end: 0, spokeFor: -1 };
  go('quiz');
}
function quizLabel(topic) { return topic === '__all__' ? 'اختبار شامل' : (WORDS.find((w) => w.t === topic) || {}).ta || topic; }
function fmtTime(secs) { const m = Math.floor(secs / 60), s = secs % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
function quizElapsed() { return Math.max(0, Math.round(((quiz.end || Date.now()) - quiz.start) / 1000)); }
function startQuizTimer() {
  clearInterval(qTimer);
  qTimer = setInterval(() => {
    const e = $('#qtime');
    if (!e || !quiz || quiz.end) { clearInterval(qTimer); return; }
    e.textContent = fmtTime(quizElapsed());
  }, 1000);
}

/* ---------- hub ---------- */
function screenQuizPicker() {
  const allPool = quizPool('__all__');
  const allN = Math.min(allPool.length, QUIZ_ALL_CAP);
  const allBest = (S.quizBest || {}).__all__;
  const bc = bookCount();
  const rows = topics().map((o) => {
    const st = topicStats(o.t);
    const unlocked = st.pct >= 40;
    const best = (S.quizBest || {})[o.t];
    return `<button class="qrow" ${unlocked ? `data-quiz="${o.t}"` : 'disabled'} style="${unlocked ? '' : 'opacity:.5'}">
      <span class="ic" style="color:${unlocked ? 'var(--violet)' : 'var(--muted)'}">${ico(unlocked ? 'brain' : 'lock', 18)}</span>
      <span class="tx"><b>${o.ta || o.t}</b><i>${unlocked ? (best ? 'أحسن نتيجة ' + fmt(best) + '%' : 'جاهز للاختبار') : 'يتفتح عند ' + fmt(40) + '%'}</i></span>
      <span class="kbd" style="font-family:Manrope;font-size:10.5px">${unlocked ? fmt(st.pool.length) : ''}</span>
    </button>`;
  }).join('');
  return `<div class="screen">
    <p class="h1">الاختبار</p>
    <p class="sub">٣ جولات بتصعب واحدة واحدة · ٣ أنواع أسئلة</p>

    <div class="qarena" style="margin-top:14px">
      <div class="glow"></div>
      <div class="between" style="position:relative">
        <div style="text-align:right">
          <div class="kbd" style="font-weight:800">اختبار شامل على اللي ذاكرته</div>
          <div style="font-family:Manrope;font-size:34px;font-weight:800;letter-spacing:-1.2px;margin-top:2px">${fmt(allN)} <span style="font-size:13px;color:var(--violet);font-family:Cairo">سؤال</span></div>
        </div>
        <div class="qbadge">${allBest ? fmt(allBest) + '%' : 'جديد'}</div>
      </div>
      ${bc ? `<div class="qnote" style="margin-top:12px">${ico('book',14)} بيركز على ${cnt(bc, 'word')} من دفتر الأخطاء</div>` : ''}
      <div class="row" style="gap:6px;margin-top:12px;justify-content:center;flex-wrap:wrap">
        ${[1, 2, 3].map((r) => `<span class="rtag">${ROUND_INFO[r][0]}</span>`).join('')}
      </div>
      <button class="btn primary full" data-quiz="__all__" style="margin-top:14px;padding:17px">ابدأ الاختبار الشامل</button>
    </div>

    <p class="h1" style="font-size:15px;margin-top:20px">اختبار موضوع</p>
    <div class="qlist" style="margin-top:10px">${rows}</div>
  </div>`;
}

/* ---------- arena ---------- */
function screenQuiz() {
  if (!quiz) return screenQuizPicker();
  if (quiz.i >= quiz.qs.length) return screenQuizResult();
  const q = quiz.qs[quiz.i];
  const isListen = q.kind === 'listen';
  const info = ROUND_INFO[q.round];
  const hint = isListen ? 'اسمع الكلمة واختار معناها' : q.kind === 'en2ar' ? 'إيه معناها؟' : 'إيه الكلمة الإنجليزية؟';
  const prompt = isListen ? '' : q.kind === 'en2ar' ? q.w.en : q.w.ar;
  return `<div class="screen quiz" style="min-height:calc(100vh - 200px);display:flex;flex-direction:column">
    <div class="qhead">
      <span class="chip" style="background:var(--tint-violet);color:var(--on-violet);border-color:var(--tint-violet-line)">${fmt(quiz.i + 1)} / ${fmt(quiz.qs.length)}</span>
      <span class="rtag on">${info[0]} · ${info[1]}</span>
      <span class="chip qclock">${ico('clock', 13)} <b id="qtime">${fmtTime(quizElapsed())}</b></span>
    </div>
    <div class="qbar"><i style="width:${(quiz.i / quiz.qs.length) * 100}%"></i></div>

    <div style="flex:1;display:grid;place-items:center;margin-top:10px">
    <div class="qarena" style="width:100%;min-height:${isListen ? 200 : 168}px;display:grid;place-content:center">
      <div class="glow"></div>
      <div style="position:relative">
        ${isListen
          ? `<button id="hearBtn" class="qhear">${ico('vol', 38)}</button>
             <div class="kbd" style="margin-top:12px;font-weight:800">اضغط تسمعها تاني</div>`
          : `<div class="${q.kind === 'en2ar' ? 'enw en' : 'arw'}" style="${q.kind === 'en2ar' ? '' : 'font-size:27px'}">${prompt}</div>
             <div class="kbd" style="margin-top:10px;font-weight:800">${hint}</div>`}
      </div>
    </div>
    </div>

    <div class="qopts">
      ${q.opts.map((o, idx) => {
        const txt = q.kind === 'ar2en' ? o.en : o.ar;
        let cls = 'qopt';
        if (quiz.picked !== null) {
          if (o.id === q.w.id) cls += ' good';
          else if (idx === quiz.picked) cls += ' bad';
        }
        const letter = ['A', 'B', 'C', 'D'][idx] || '';
        return `<button class="${cls}" data-opt="${idx}" ${quiz.picked !== null ? 'disabled' : ''}>
          <span class="lt">${letter}</span>
          <span class="tx">${q.kind === 'ar2en' ? `<span class="en">${txt}</span>` : txt}</span>
        </button>`;
      }).join('')}
    </div>

    <p class="kbd" style="text-align:center;margin-top:14px">${quiz.correct ? fmt(quiz.correct) + ' صح' : 'يلا، أول سؤال'} · باقي ${cnt(quiz.qs.length - quiz.i - 1, 'q')}</p>
  </div>`;
}

/* ---------- result ---------- */
function screenQuizResult() {
  const total = quiz.qs.length;
  const pct = Math.round((quiz.correct / total) * 100);
  const best = (S.quizBest || {})[quiz.topic] || 0;
  const secs = Math.max(1, quizElapsed());
  const perQ = Math.round((secs / total) * 10) / 10;
  const C = 2 * Math.PI * 54;
  const rounds = [1, 2, 3].map((r) => {
    const list = quiz.qs.filter((q) => q.round === r);
    const right = list.filter((q) => q.ok).length;
    return { r, n: list.length, right, pct: list.length ? Math.round((right / list.length) * 100) : 0 };
  }).filter((x) => x.n);
  return `<div class="screen quiz" style="text-align:center">
    <div class="ring" style="margin:6px auto 0;width:156px;height:156px">
      <svg width="156" height="156">
        <defs><linearGradient id="gq" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="var(--violet)"/><stop offset="1" stop-color="var(--mint)"/></linearGradient></defs>
        <circle cx="78" cy="78" r="54" stroke="var(--track)" stroke-width="12" fill="none"/>
        <circle cx="78" cy="78" r="54" stroke="url(#gq)" stroke-width="12" fill="none" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${C - (C * pct) / 100}" style="transition:stroke-dashoffset 1s cubic-bezier(.2,.9,.3,1)"/>
      </svg>
      <div class="val"><b>${fmt(pct)}%</b><span>النتيجة</span></div>
    </div>
    <p class="h1" style="margin-top:12px">${pct >= 80 ? 'اختبار نار' : pct >= 50 ? 'كويس، كمّل' : 'محتاج مراجعة'}</p>
    <p class="sub">${fmt(quiz.correct)} صح من ${fmt(total)} · ${quizLabel(quiz.topic)}</p>

    <div class="stats" style="margin-top:14px">
      <div class="stat"><b>${fmtTime(secs)}</b><span>الوقت الكلي</span></div>
      <div class="stat"><b>${perQ.toFixed(1)}ث</b><span>لكل سؤال</span></div>
      <div class="stat"><b style="color:var(--rose)">${fmt(quiz.wrong.length)}</b><span>غلط</span></div>
      <div class="stat"><b style="color:var(--amber)">${fmt(best)}%</b><span>أحسن نتيجة</span></div>
    </div>

    <div class="card" style="margin-top:12px;padding:16px;text-align:right">
      <b style="font-size:13px">الأداء في كل جولة</b>
      ${rounds.map((r) => `<div style="margin-top:11px">
        <div class="between" style="font-size:11.5px;font-weight:800;color:var(--ink2)"><span>${ROUND_INFO[r.r][0]} · ${ROUND_INFO[r.r][1]}</span><span>${fmt(r.right)}/${fmt(r.n)}</span></div>
        <div class="qbar" style="margin-top:6px"><i style="width:${r.pct}%"></i></div></div>`).join('')}
    </div>

    ${quiz.wrong.length ? `<div class="card" style="margin-top:12px;text-align:right;overflow:hidden">
      <div class="between" style="padding:12px 14px;border-bottom:1px solid var(--line)"><b style="font-size:12.5px">كلمات غلطت فيها</b><span class="kbd">اتضافت لدفتر الأخطاء</span></div>
      ${quiz.wrong.map((w) => `<div class="wrow"><div class="l"><div class="en">${w.en}</div><div class="ar">${w.ar}</div></div></div>`).join('')}
    </div>` : `<div class="card" style="margin-top:12px;padding:18px"><b>كل الإجابات صح</b></div>`}

    <button class="btn primary full" id="quizAgain" style="margin-top:16px">اختبار تاني على نفس الموضوع</button>
    ${bookCount() ? `<button class="btn ghost full" data-go="book" style="margin-top:8px">دفتر الأخطاء · ${fmt(bookCount())}</button>` : ''}
    <button class="btn ghost full" data-go="quiz" id="quizBack" style="margin-top:8px">اختبار على موضوع تاني</button>
  </div>`;
}
/* ---------- دفتر الأخطاء ---------- */
function startBookSession() {
  if (!bookWords().length) { toast('دفتر الأخطاء فاضي، تمام كده'); return; }
  clearRun(); go('bookrun');
}

function screenBook() {
  const items = bookWords();
  const n = items.length;
  if (!n) {
    return `<div class="screen">
      <p class="h1">دفتر الأخطاء</p>
      <p class="sub">الكلمات اللي بتنساها بتتسجل هنا لوحدها</p>
      <div class="card" style="margin-top:16px;padding:28px 18px;text-align:center">
        <div style="display:inline-grid;place-items:center;width:68px;height:68px;border-radius:24px;background:var(--tint-mint);border:1px solid var(--tint-mint-line);color:var(--mint)">${ico('check',30)}</div>
        <p style="font-weight:800;margin-top:14px;font-size:15px">الدفتر فاضي</p>
        <p class="sub" style="margin-top:6px;line-height:1.8">كل مرة تقول «مش فاكرها» في الجلسة، أو تغلط في الاختبار، الكلمة تيجي هنا أوتوماتيك.</p>
        <button class="btn ghost full" data-go="words" style="margin-top:16px">روح للكلمات وابدأ</button>
      </div>
    </div>`;
  }
  return `<div class="screen">
    <p class="h1">دفتر الأخطاء</p>
    <p class="sub">${cnt(n, 'word')} محتاجة مراجعة · الكلمة تخرج بعد ${fmt(BOOK_GOAL)} إجابات صح ورا بعض</p>

    <div class="hero" style="margin-top:14px;padding:18px">
      <div class="glow"></div>
      <div class="between" style="position:relative">
        <div>
          <div style="font-size:11px;color:var(--muted);font-weight:800">كلمات في الدفتر</div>
          <div style="font-family:Manrope;font-size:32px;font-weight:800;letter-spacing:-1px;margin-top:2px">${fmt(n)}</div>
        </div>
        <span class="chip" style="background:var(--tint-rose);color:var(--on-rose);border-color:var(--tint-rose-line)">${ico('book',13)} محتاجة مراجعة</span>
      </div>
      <button class="btn primary full" id="bookStart" style="margin-top:14px">جلسة على دفتر الأخطاء · ${cnt(n, 'word')}</button>
    </div>

    <div class="card" style="margin-top:12px;overflow:hidden">
      <div class="between" style="padding:12px 15px;border-bottom:1px solid var(--line)">
        <b style="font-size:12.5px">الكلمات</b><span class="kbd">${fmt(BOOK_GOAL)} صح ورا بعض وتخرج</span>
      </div>
      ${items.map((w) => {
        const e = S.mistakes[w.id] || {};
        const c = Math.min(e.c || 0, BOOK_GOAL);
        return `<div class="wrow" style="flex-direction:column;align-items:stretch;gap:6px"><div class="row" style="justify-content:space-between;gap:10px">
          <div class="l"><div class="en">${w.en}</div><div class="ar">${w.ar}</div>${w.pr ? `<div class="pr">${w.pr}</div>` : ''}</div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="btn ghost" style="padding:7px 10px;font-size:11px" data-bookex="${w.id}">اشرحلي</button>
            <span class="kbd" style="font-family:Manrope;font-size:10.5px">${fmt(c)}/${fmt(BOOK_GOAL)}</span>
            <span class="dots">${[0, 1, 2].map((i) => `<i class="${i < c ? 'on' : ''}"></i>`).join('')}</span>
            <button class="spk" data-book-del="${w.id}" aria-label="شيل من الدفتر">${ico('trash',16)}</button>
          </div>
        </div>
        ${typeof bookExplainHtml === 'function' ? bookExplainHtml(w) : ''}
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

/* ---------- الإعدادات ---------- */
const MODES = [
  ['light', 'فاتح', 'مائل للأزرق'],
  ['white', 'أبيض', 'أبيض نضيف'],
  ['dark', 'غامق', 'لليل'],
];
/* ================= لوحة إضافة فيديو (الإعدادات) ================= */
function vidPanelCard() {
  const list = (S && S.vids) ? S.vids : [];
  const opts = [];
  try {
    skillLessonList('grammar').forEach((l) => opts.push({ v: 'grammar:' + l.id, t: 'قواعد · ' + l.title }));
  } catch (e) {}
  ['read', 'listen', 'speak', 'pron'].forEach((k) => {
    try { skillLessonList(k).forEach((l) => opts.push({ v: k + ':' + l.id, t: (SKMETA[k] ? SKMETA[k].name : k) + ' · ' + l.title })); } catch (e) {}
  });
  const rows = list.map((x, i) => `<div class="between" style="margin-top:8px">
      <span class="kbd" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${bdi((x.title || x.videoId) + ' · ' + x.source)}</span>
      <button class="btn ghost" style="padding:6px 10px" data-vidrm="${i}">شيل</button>
    </div>`).join('');
  return `<div class="card" style="padding:14px;margin-top:12px">
    <b style="font-size:13px">فيديوهات الشرح</b>
    <p class="kbd" style="margin-top:5px;line-height:1.8">ضيف فيديو للدرس: الاسم، المصدر، واللينك. المنصة بتختار المشغّل لوحدها.</p>
    <input id="vidTitle" class="dictin" placeholder="عنوان الفيديو" style="margin-top:8px">
    <select id="vidLesson" class="dictin" style="margin-top:8px">${opts.map((o) => `<option value="${o.v}">${bdi(o.t)}</option>`).join('')}</select>
    <input id="vidUrl" class="dictin en" dir="ltr" placeholder="https://youtu.be/... أو https://...b-cdn.net/<id>/..." style="margin-top:8px">
    <button class="btn primary full" style="margin-top:10px;padding:12px" data-vidadd="1">ضيف الفيديو</button>
    ${rows}
    <p class="kbd" style="margin-top:10px;line-height:1.8">Bunny ${bunnyReady() ? 'متظبط ✓' : 'مش متظبط — محتاج Library ID واسم المضيف، والفيديوهات بتشتغل من يوتيوب لحد ساعتها.'}</p>
  </div>`;
}
function vidAdd() {
  const t = (document.getElementById('vidTitle') || {}).value || '';
  const k = (document.getElementById('vidLesson') || {}).value || '';
  const u = (document.getElementById('vidUrl') || {}).value || '';
  const yt = ytIdFrom(u), bn = bunnyIdFrom(u);
  if (!k) { toast('اختار الدرس الأول'); return; }
  if (!yt && !bn) { toast('اللينك مش يوتيوب ولا Bunny'); return; }
  if (!S.vids) S.vids = [];
  S.vids = S.vids.filter((x) => x.key !== k);
  S.vids.push({ key: k, title: t.trim(), source: yt ? 'youtube' : 'bunny', videoId: yt || bn, url: u.trim() });
  save(); render(); toast('الفيديو اتضاف');
}
function vidRemove(i) {
  if (!S.vids) return;
  S.vids.splice(+i, 1); save(); render();
}

function screenSettings() {
  const cur = S.theme || 'light';
  const curLabel = cur === 'white' ? 'أبيض' : cur === 'dark' ? 'غامق' : 'فاتح';
  return `<div class="screen">
    <p class="h1">الإعدادات</p>
    <p class="sub">شكل التطبيق والصوت وبياناتك</p>

    ${typeof scCoachCard === 'function' ? scCoachCard() : ''}

    <div class="card" style="margin-top:14px;padding:16px">
      <div class="between"><b style="font-size:13.5px">الوضع</b><span class="kbd">${curLabel}</span></div>
      <div class="modes" style="margin-top:12px">
        ${MODES.map(([k, label, desc]) => `<button class="mode ${cur === k ? 'on' : ''}" data-theme-set="${k}">
          <span class="sw ${k}"><i></i><i></i><i></i></span>
          <b>${label}</b><span>${desc}</span>
        </button>`).join('')}
      </div>
    </div>

    <div class="card" style="margin-top:12px;padding:16px">
      <div class="between"><b style="font-size:13.5px">أخلص A1 في</b><span class="kbd">${planStats().finishLabel}</span></div>
      <div class="seg" style="margin-top:10px">
        ${PLAN_DAYS.map((d) => `<button class="${plan().days === d ? 'on' : ''}" data-plan-days="${d}">${d} يوم</button>`).join('')}
      </div>
      <p class="kbd" style="margin-top:10px">بمعدل ${fmt(planStats().perDay)} كلمة في اليوم، تخلص ${planStats().finishLabel}. باقي ${fmt(planStats().unitsLeft)} وحدة و${fmt(planStats().wordsLeft)} كلمة.</p>
    </div>

    <div class="card" style="margin-top:12px;padding:16px">
      <div class="between"><b style="font-size:13.5px">طول الجلسة اليومية</b><span class="kbd">${plan().min === 0 ? 'الكل' : fmt(plan().min) + ' دقيقة'}</span></div>
      <div class="seg" style="margin-top:10px">
        ${SESSION_MIN.map((m) => `<button class="${plan().min === m ? 'on' : ''}" data-session-min="${m}">${m === 0 ? 'الكل' : m + ' د'}</button>`).join('')}
      </div>
      <p class="kbd" style="margin-top:10px">الجلسة هتبقى حوالي ${fmt(sessionCap())} كلمة + ${fmt(skillCap())} سؤال لكل مهارة. المهارات السبعة موجودة في كل الأحوال.</p>
    </div>

    <div class="card" style="margin-top:12px;padding:16px">
      <div class="between"><b style="font-size:13.5px">النطق والأصوات</b>
        <button class="btn ghost" id="soundBtn" style="padding:8px 14px;font-size:12px">${S.sound ? ico('vol', 14) + ' شغال' : ico('volOff', 14) + ' مقفول'}</button></div>
      <div class="between" style="margin-top:18px"><b style="font-size:13.5px">الهدف اليومي</b><span class="chip">${cnt(S.goal, 'word')}</span></div>
      <input type="range" id="goal" min="5" max="60" step="5" value="${S.goal}" style="width:100%;margin-top:14px;accent-color:var(--violet)" />
    </div>

    <button class="card" data-go="book" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:15px;margin-top:12px;font-family:inherit;color:var(--ink);cursor:pointer">
      <span class="row" style="gap:10px;align-items:center"><span style="display:inline-flex;color:var(--rose)">${ico('book',18)}</span>
        <b style="font-size:13.5px">دفتر الأخطاء</b></span>
      <span class="kbd" style="font-size:11.5px">${fmt(bookCount())} كلمة</span>
    </button>

    ${typeof vidPanelCard === 'function' ? vidPanelCard() : ''}
    <div class="card" style="margin-top:12px;padding:16px">
      <b style="font-size:13.5px">بياناتك</b>
      <p class="kbd" style="margin-top:6px;line-height:1.9">كل تقدمك محفوظ على جهازك بس. مفيش حساب ولا سيرفر، ويشتغل أوفلاين. صدّر نسخة تحتفظ بها في أي وقت، أو استوردها على جهاز تاني.</p>
      <button class="btn primary full" style="margin-top:12px;padding:12px" id="expBtn">${ico('check', 15)} صدّر تقدمي في ملف</button>
      <label class="btn ghost full" style="margin-top:8px;padding:12px;display:block;text-align:center;cursor:pointer">استورد ملف تقدم<input id="impFile" type="file" accept="application/json,.json" style="display:none"></label>
      ${IMP ? `<div class="card" style="margin-top:12px;padding:12px;background:var(--surface2)">
        <b style="font-size:12.5px">الملف ده فيه</b>
        <p class="kbd" style="margin-top:6px;line-height:1.9">${bdi(cnt(IMP.sum.words, 'word') + ' · ' + fmt(IMP.sum.xp) + ' نقطة · ' + cnt(IMP.sum.mistakes, 'word') + ' في دفتر الأخطاء · ' + fmt(IMP.sum.days) + ' يوم مسجّل')}${IMP.sum.exportedAt ? `<br>اتصدّر: ${bdi(IMP.sum.exportedAt.slice(0, 10))}` : ''}${IMP.sum.valid ? '' : '<br>⚠ صيغة الملف مش معروفة'}</p>
        <p class="kbd" style="margin-top:6px">تقدمك الحالي: ${bdi(cnt(Object.keys(S.words || {}).length, 'word') + ' · ' + fmt(S.xp || 0) + ' نقطة')}</p>
        <button class="btn primary full" style="margin-top:10px;padding:12px" id="impYes">استبدل بتقدم الملف</button>
        <button class="btn ghost full" style="margin-top:8px;padding:11px" id="impNo">إلغاء</button>
      </div>` : ''}
      <button class="btn ghost full" id="resetBtn" style="margin-top:12px;color:var(--rose)">مسح التقدم والبدء من جديد</button>
    </div>

    <p class="kbd" style="text-align:center;margin-top:14px">كلماتي A1 · ${cnt(WORDS.length, 'word')}<br>النسخة ${fmt(+APP_VER)}</p>
  </div>`;
}
/* ================= نظام الوحدات والجلسة اليومية ================= */
const BYID = {};
WORDS.forEach((w) => { BYID[w.id] = w; });
const UNITS_N = {};
UNITS.forEach((u) => { UNITS_N[u.n] = u; });
const SKILLS = [
  ['word', 'مفردات', 'layers'],
  ['grammar', 'قواعد', 'brain'],
  ['listen', 'استماع', 'vol'],
  ['read', 'قراءة', 'book'],
  ['write', 'كتابة', 'check'],
  ['pron', 'نطق', 'bolt'],
  ['speak', 'تحدث', 'play']
];

function uState(id) { if (!S.units) S.units = {}; if (!S.units[id]) S.units[id] = {}; return S.units[id]; }
function unitPassed(id) { return !!uState(id).passed; }
function unitUnlocked(n) { if (n <= 1) return true; const p = UNITS_N[n - 1]; return p ? unitPassed(p.id) : true; }
function unitWords(u) { return u.words.map((id) => BYID[id]).filter(Boolean); }
function contentOf(u) { return (typeof UCONTENT !== 'undefined' && UCONTENT[u.id]) || null; }
function passedCount() { return UNITS.filter((u) => unitPassed(u.id)).length; }
function nextUnit() { for (const u of UNITS) if (!unitPassed(u.id)) return u; return UNITS[UNITS.length - 1]; }
function unitStudied(u) { const ws = unitWords(u); return ws.filter((w) => S.words[w.id]).length; }
function unitReady(u) { return unitStudied(u) >= Math.ceil(unitWords(u).length * 0.8); }
const PLAN_DAYS = [30, 60, 90, 120];
const SESSION_MIN = [10, 20, 30, 0];
function plan() { if (!S.plan) S.plan = { days: 60, min: 20 }; return S.plan; }
function planStats() {
  const p = plan(), total = WORDS.length, studied = Object.keys(S.words).length;
  const created = new Date((S.created || todayKey()) + 'T00:00:00');
  const elapsed = Math.max(1, Math.round((Date.now() - created.getTime()) / 864e5) + 1);
  const daysLeft = Math.max(1, p.days - elapsed + 1);
  const wordsLeft = Math.max(0, total - studied);
  const perDay = Math.ceil(wordsLeft / daysLeft);
  const expected = Math.min(total, Math.round((total * Math.min(1, elapsed / p.days))));
  const delta = studied - expected;
  const finish = new Date(); finish.setDate(finish.getDate() + daysLeft - 1);
  const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  return { p, total, studied, unitsLeft: UNITS.length - passedCount(), elapsed, daysLeft, wordsLeft, perDay, expected, delta, finishLabel: `${finish.getDate()} ${MONTHS[finish.getMonth()]}` };
}
function sessionCap() { const p = plan(); return p.min === 0 ? 14 : Math.max(4, Math.round(p.min / 2)); }
function skillCap() { const p = plan(); return p.min === 0 ? 5 : p.min <= 10 ? 2 : p.min <= 20 ? 3 : 4; }
function daySeed() { const d = new Date(); return d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate(); }

/* ---------- كارت خطة A1 ---------- */
function unitPathCard() {
  const cur = nextUnit(), done = passedCount();
  const pct = Math.round((done / UNITS.length) * 100);
  return `<div class="card" style="padding:15px;margin-top:12px">
    <div class="between"><b style="font-size:13.5px">خطة A1</b><span class="kbd">${fmt(done)} من ${fmt(UNITS.length)} وحدة</span></div>
    <div class="stack" style="margin-top:10px;height:9px"><i style="width:${pct}%;background:linear-gradient(90deg,var(--violet),var(--mint))"></i></div>
    <button class="urow" data-unit="${cur ? cur.n : UNITS.length}">
      <span class="unum">${cur ? fmt(cur.n) : fmt(UNITS.length)}</span>
      <span class="utx"><b>${cur ? cur.title : 'خلصت كل الوحدات'}</b>
        <i>${cur ? `${fmt(unitStudied(cur))}/${cnt(cur.size, 'word')} اتدربت · ${fmt(unitLessons(cur).length)} درس` : 'مبروك 🎉'}</i>
        ${cur ? `<span class="ubar"><i style="width:${Math.round((unitStudied(cur) / cur.size) * 100)}%"></i></span>` : ''}</span>
      <span class="uside">${ico('chev', 16)}</span>
    </button>
    <button class="btn full" style="margin-top:8px" data-go="map">خريطة الوحدات</button>
  </div>`;
}

/* ---------- خريطة الوحدات ---------- */
function screenMap() {
  const cur = nextUnit();
  return `<div class="screen">
    <div class="between"><button class="backbtn" data-go="home">${ico('chev', 15)} رجوع</button><span class="kbd">${fmt(passedCount())} من ${fmt(UNITS.length)}</span></div>
    <p class="h1" style="margin-top:12px">خريطة الوحدات</p>
    <p class="sub">${fmt(UNITS.length)} وحدة. كل وحدة بتفتح لما تنجح في اللي قبلها بـ٨٠٪.</p>
    <div class="card" style="padding:14px;margin-top:14px">
      <div class="mgrid">${UNITS.map((u) => {
        const ok = unitPassed(u.id), open = unitUnlocked(u.n), isCur = cur && cur.id === u.id && !ok;
        return `<button class="mnode ${ok ? 'done' : ''} ${isCur ? 'cur' : ''} ${open ? '' : 'off'}" ${open ? `data-unit="${u.n}"` : 'disabled'} title="وحدة ${fmt(u.n)} · ${u.title}">${ok ? ico('check', 14) : fmt(u.n)}</button>`;
      }).join('')}</div>
      <div class="legend">
        <span><i class="lg" style="background:var(--mint)"></i> خلصتها</span>
        <span><i class="lg" style="background:var(--violet)"></i> الحالية</span>
        <span><i class="lg" style="background:var(--track2)"></i> مقفولة</span>
      </div>
    </div>
    ${cur ? `<button class="urow" data-unit="${cur.n}" style="margin-top:12px">
      <span class="unum">${fmt(cur.n)}</span>
      <span class="utx"><b>${cur.title}</b><i>${fmt(unitStudied(cur))}/${cnt(cur.size, 'word')} اتدربت</i></span>
      <span class="uside">${ico('chev', 16)}</span></button>` : ''}
  </div>`;
}

/* ---------- دروس الوحدة ---------- */
const LESSON_META = {
  word: ['layers', 'كلمات الوحدة'],
  grammar: ['brain', 'القواعد'],
  listen: ['vol', 'الاستماع'],
  read: ['book', 'القراءة'],
  write: ['check', 'الكتابة'],
  pron: ['bolt', 'النطق'],
  speak: ['play', 'التحدث']
};
function unitLessons(u) {
  const c = contentOf(u), ws = unitWords(u), out = [];
  const mins = (n) => Math.max(2, Math.round(Math.min(n, 8) * 0.7));
  if (ws.length >= 4) out.push({ k: 'word', title: 'كلمات الوحدة', sub: `${cnt(ws.length, 'word')} · ${u.topics.slice(0, 2).join(' · ')}`, n: ws.length });
  if (c && c.grammar && c.grammar.items && c.grammar.items.length)
    out.push({ k: 'grammar', title: 'قواعد · ' + (c.grammar.title || 'الوحدة'), sub: 'شرح + تمارين على القاعدة', n: c.grammar.items.length });
  if (c && c.listen && c.listen.items && c.listen.items.length)
    out.push({ k: 'listen', title: 'استماع', sub: 'تسمع جملة وتختار المعنى', n: c.listen.items.length });
  if (c && c.read && c.read.items && c.read.items.length)
    out.push({ k: 'read', title: 'قراءة · ' + (c.read.title || 'نص قصير'), sub: 'نص قصير وأسئلة فهم', n: c.read.items.length });
  if (c && c.write && c.write.items && c.write.items.length)
    out.push({ k: 'write', title: 'كتابة', sub: 'ترتيب كلمات وإكمال جمل', n: c.write.items.length });
  if (c && c.pron && c.pron.items && c.pron.items.length)
    out.push({ k: 'pron', title: 'نطق', sub: 'تمييز الأصوات المتشابهة', n: c.pron.items.length });
  if (c && c.speak && c.speak.items && c.speak.items.length)
    out.push({ k: 'speak', title: 'تحدث', sub: 'تتكلم وتقارن بجملة نموذجية', n: c.speak.items.length });
  out.forEach((l) => { l.min = mins(l.n); });
  return out;
}
function unitLessonsBlock(u) {
  const list = unitLessons(u);
  if (!list.length) return `<div class="card" style="padding:14px;margin-top:14px"><b style="font-size:13px">دروس الوحدة</b><p class="sub" style="margin-top:6px">دروس الوحدة دي لسه بتتكتب. الكلمات والجلسة اليومية شغالين.</p></div>`;
  return `<div class="lsec">
    <div class="lhead"><b style="font-size:13.5px">دروس الوحدة</b><span class="kbd">${cnt(list.length, 'lesson')}</span></div>
    <div class="lgrid">${list.map((l) => {
      const m = LESSON_META[l.k] || ['bolt', l.k];
      return `<button class="lcard" data-udrill="${l.k}:${u.n}">
        <span class="lico">${ico(m[0], 20)}</span>
        <span class="ltx"><b>${bdi(l.title)}</b><i>${bdi(l.sub)}</i></span>
        <span class="lend"><span class="lmin">${fmt(l.min)} دقايق</span><span class="lchev">${ico('chev', 15)}</span></span>
      </button>`;
    }).join('')}</div>
  </div>`;
}

/* ---------- شاشة الوحدة ---------- */
function screenUnit(n) {
  const u = UNITS_N[n];
  if (!u) return screenHome();
  if (!unitUnlocked(n)) {
    const prev = UNITS_N[n - 1];
    return `<div class="screen">
      <button class="backbtn" data-go="home">${ico('chev', 15)} رجوع</button>
      <div class="card" style="padding:26px;margin-top:16px;text-align:center">
        <div style="display:inline-flex;color:var(--muted)">${ico('lock', 30)}</div>
        <p class="h1" style="margin-top:12px">الوحدة ${fmt(n)} مقفولة</p>
        <p class="sub">تفتح لما تنجح في اختبار الوحدة ${fmt(n - 1)}${prev ? ` · ${prev.title}` : ''}</p>
        <button class="btn primary full" style="margin-top:16px" data-unit="${n - 1}">ارجع للوحدة ${fmt(n - 1)}</button>
      </div>
    </div>`;
  }
  const c = contentOf(u);
  const ws = unitWords(u), st = uState(u.id);
  const studied = unitStudied(u), pct = Math.round((studied / ws.length) * 100);
  const ready = unitReady(u), passed = unitPassed(u.id);
  const best = st.test;
  return `<div class="screen">
    <div class="between"><button class="backbtn" data-go="home">${ico('chev', 15)} رجوع</button><span class="kbd">وحدة ${fmt(n)} من ${fmt(UNITS.length)}</span></div>
    ${(() => { const m = u.title.match(/^(.*?) · جزء ([٠-٩0-9])\/([٠-٩0-9])$/); return `<p class="h1" style="margin-top:12px">${m ? m[1] : u.title}</p>
    ${m ? `<span class="chip" style="margin-top:8px;display:inline-block">جزء ${m[2]} من ${m[3]}</span>` : ''}`; })()}
    <p class="sub">${c && c.mission ? c.mission : `اتقن ${cnt(u.size, 'word')} واستخدمها في جمل`}</p>

    ${unitLessonsBlock(u)}

    <div class="card" style="padding:15px;margin-top:14px">
      <div class="between"><b style="font-size:13px">كلمات الوحدة</b><span class="kbd">${fmt(studied)}/${fmt(ws.length)} اتدربت</span></div>
      <div class="stack" style="margin-top:9px;height:9px"><i style="width:${pct}%;background:linear-gradient(90deg,var(--violet),var(--mint))"></i></div>
      <div class="skills">${SKILLS.map(([k, nm, ic]) => {
        const on = c ? (k === 'word' ? studied > 0 : !!(st[k] || st.sessions)) : k === 'word' && studied > 0;
        return `<span class="sk ${on ? 'on' : ''}">${ico(ic, 13)}${nm}</span>`;
      }).join('')}</div>
      ${c ? '' : '<div class="kbd" style="margin-top:10px">مهارات الوحدة دي لسه بتتضاف.</div>'}
    </div>

    <button class="btn primary full" style="margin-top:12px;padding:17px" data-udrill="word:${n}">${ico('bolt', 17)} ابدأ كلمات الوحدة · ${cnt(ws.length, 'word')}</button>

    <div class="card" style="padding:15px;margin-top:12px">
      <div class="between"><b style="font-size:13px">اختبار الوحدة</b><span class="kbd">${passed ? `أحسن نتيجة ${fmt(best || 0)}٪` : ready ? 'جاهز' : 'محتاج ٨٠٪ من الكلمات'}</span></div>
      <p class="sub" style="margin-top:6px">${passed ? 'الوحدة اللي بعدها مفتوحة. تقدر تعيد الاختبار في أي وقت.' : ready ? '٢٠ سؤال على كلمات وقواعد واستماع وقراءة الوحدة. النجاح ٨٠٪.' : `لازم تتدرب على ${fmt(Math.ceil(ws.length * 0.8))} كلمة من ${fmt(ws.length)} الأول.`}</p>
      <button class="btn full" style="margin-top:10px" data-test="${n}" ${ready ? '' : 'disabled'}>${passed ? 'أعد الاختبار' : 'ابدأ اختبار الوحدة'}</button>
    </div>

    ${passed && UNITS_N[n + 1] ? `<button class="btn full" style="margin-top:10px" data-unit="${n + 1}">الوحدة ${fmt(n + 1)} · ${UNITS_N[n + 1].title}</button>` : ''}
    <p class="kbd" style="text-align:center;margin-top:14px">${u.topics.join(' · ')}</p>
  </div>`;
}

/* ---------- بناء الجلسة اليومية ---------- */
function pickRotate(arr, n, seed) {
  if (!arr || !arr.length) return [];
  const out = [], start = (seed * 7) % arr.length;
  for (let k = 0; k < Math.min(n, arr.length); k++) out.push(arr[(start + k) % arr.length]);
  return out;
}
function varyItem(it) {
  if (!it || !it.opts || it.opts.length < 2) return it;
  const correct = it.opts[it.a];
  const o = shuffleIn(it.opts.slice());
  return { ...it, opts: o, a: o.indexOf(correct) };
}
function buildDaily() {
  const u = nextUnit(), c = contentOf(u), seed = daySeed();
  const cap = sessionCap(), n = skillCap();
  const due = dueWords().slice(0, Math.min(6, cap - 4));
  const fresh = unitWords(u).filter((w) => !S.words[w.id] && !S.seen[w.id]).slice(0, Math.max(4, cap - due.length));
  const words = [...due, ...fresh];
  const wSteps = words.map((w) => ({ kind: 'word', sec: 'word', w }));
  const sSteps = [];
  const steps = [];
  if (c) {
    pickRotate(c.grammar.items, n, seed).forEach((x) => sSteps.push(varyItem({ kind: 'mcq', sec: 'grammar', ...x })));
    pickRotate(c.listen.items, n, seed + 1).forEach((x) => sSteps.push({ kind: 'listen', sec: 'listen', ...x }));
    if (c.read) pickRotate(c.read.items, Math.min(2, n), seed + 2).forEach((x) => sSteps.push({ kind: 'read', sec: 'read', passage: c.read, ...x }));
    pickRotate(c.write.items, Math.min(2, n), seed + 3).forEach((x) => sSteps.push({ ...x, kind: x.kind === 'order' ? 'order' : 'fill', sec: 'write' }));
    pickRotate(c.pron.items, n, seed + 4).forEach((x) => sSteps.push({ kind: 'pron', sec: 'pron', q: 'سمعت أنهي كلمة؟', why: x.tip, ...x }));
    pickRotate(c.speak.items, 1, seed + 5).forEach((x) => sSteps.push({ kind: 'speak', sec: 'speak', ...x }));
  }
  /* توزيع: مجموعة كلمات ← جرعة مهارات ← مجموعة كلمات ← جرعة مهارات */
  const CH = 3;
  const chunks = (arr, k) => {
    const out = [], size = Math.ceil(arr.length / k);
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  };
  const wc = chunks(wSteps, CH), sc = chunks(sSteps, CH);
  for (let i = 0; i < Math.max(wc.length, sc.length); i++) {
    if (wc[i]) steps.push(...wc[i]);
    if (sc[i]) steps.push(...sc[i]);
  }
  return { kind: 'daily', u, c, steps, i: 0, ok: 0, picked: null, built: [], done: false };
}

/* ---------- اختبار الوحدة ---------- */
function shuffleIn(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
function vocabItem(w, pool, dir) {
  const others = pool.filter((x) => x.id !== w.id && x.ar !== w.ar);
  const distract = shuffleIn(others).slice(0, 3);
  if (distract.length < 3) return null;
  const list = shuffleIn([w, ...distract]);
  return {
    kind: 'mcq', sec: 'word', w,
    q: dir === 'en2ar' ? `إيه معنى «${w.en}»؟` : `إيه الكلمة اللي معناها «${w.ar}»؟`,
    opts: list.map((x) => (dir === 'en2ar' ? x.ar : x.en)),
    a: list.findIndex((x) => x.id === w.id)
  };
}
function buildTest(u) {
  const words = unitWords(u), c = contentOf(u), items = [];
  shuffleIn(words).slice(0, 8).forEach((w) => { const it = vocabItem(w, words, 'en2ar'); if (it) items.push(it); });
  shuffleIn(words).slice(0, 4).forEach((w) => { const it = vocabItem(w, words, 'ar2en'); if (it) items.push(it); });
  if (c) {
    if (c.grammar) shuffleIn(c.grammar.items).slice(0, 4).forEach((x) => items.push(varyItem({ ...x, kind: 'mcq', sec: 'grammar' })));
    if (c.listen) shuffleIn(c.listen.items).slice(0, 2).forEach((x) => items.push({ ...x, kind: 'listen', sec: 'listen' }));
    if (c.read) shuffleIn(c.read.items).slice(0, 2).forEach((x) => items.push({ ...x, kind: 'read', sec: 'read', passage: c.read }));
  }
  return { kind: 'test', u, c, steps: shuffleIn(items), i: 0, ok: 0, picked: null, built: [], done: false };
}

function startDaily() { RUN = buildDaily(); go('daily'); }
function startTest(n) { const u = UNITS_N[n]; if (!u) return; RUN = buildTest(u); go('test', { n }); }

/* ---------- شاشة الجلسة ---------- */
let RUN = null;
/* ---------- حفظ الجلسة (استكمال بعد قفل التطبيق) ---------- */
const RUNKEY = 'a1_run_v2';
function runRouteName(r) {
  if (!r) return 'home';
  return r.kind === 'daily' ? 'daily' : r.kind === 'test' ? 'test' : r.kind === 'drill' ? 'drill' : 'lessonrun';
}
function saveRun() {
  try {
    if (!RUN) { localStorage.removeItem(RUNKEY); return; }
    const o = { ...RUN };
    delete o.c;
    o.uN = o.u ? o.u.n : null;
    o.savedDay = todayKey();
    delete o.u;
    localStorage.setItem(RUNKEY, JSON.stringify(o));
  } catch (e) {}
}
function loadRun() {
  try {
    const raw = localStorage.getItem(RUNKEY);
    if (!raw) return null;
    const r = JSON.parse(raw);
    if (!r || !Array.isArray(r.steps) || !r.steps.length) return null;
    if (r.uN) { r.u = UNITS_N[r.uN]; if (!r.u) return null; r.c = contentOf(r.u); }
    if (r.done && r.doneDay !== todayKey()) return null;
    if (r.kind === 'daily') return null;
    return r;
  } catch (e) { return null; }
}
function clearRun() { RUN = null; try { localStorage.removeItem(RUNKEY); } catch (e) {} }

/* ---------- مراجعة النهاردة / كلمات جديدة ---------- */
function buildReview(limit, src) {
  const pool = src === 'new' ? newWords(limit || 5)
    : src === 'book' ? shuffleIn(bookWords()).slice(0, limit || 20)
    : shuffleIn(dueWords()).slice(0, limit || 20);
  if (!pool.length) return null;
  const steps = pool.map((w) => ({ kind: 'word', sec: 'word', w: w, req: false }));
  return { kind: 'review', src: src || 'due', u: nextUnit(), lvl: 1, steps: steps, i: 0, ok: 0, picked: null, built: [], done: false };
}

function secIndex(k) { return SKILLS.findIndex((s) => s[0] === k); }
function runTop() {
  const r = RUN, cur = r.steps[r.i] ? r.steps[r.i].sec : null;
  const skills = SKILLS.filter(([k]) => r.steps.some((s) => s.sec === k));
  return `<div class="between"><button class="spk" data-quit>${ico('x', 17)}</button>
      <span class="kbd">${r.kind === 'test' ? 'اختبار الوحدة' : r.kind === 'lesson' ? (gLesson(r.lesson) ? gLesson(r.lesson).title : 'درس قواعد') : r.kind === 'drill' ? (SKMETA[r.sk] ? SKMETA[r.sk].name : 'تمرين') : r.kind === 'review' ? (r.src === 'new' ? 'كلمات جديدة' : r.src === 'book' ? 'دفتر الأخطاء' : 'مراجعة') : 'تمرين'} · ${fmt(r.i + 1)}/${fmt(r.steps.length)}</span></div>
    <div class="qbar" style="margin-top:10px"><i style="width:${(r.i / r.steps.length) * 100}%"></i></div>
    <div class="secs">${skills.map(([k, nm, ic]) => `<span class="sec ${k === cur ? 'cur' : ''} ${r.steps.slice(0, r.i).some((s) => s.sec === k) ? 'past' : ''}">${ico(ic, 12)}${nm}</span>`).join('')}</div>`;
}
const AUTO_NEXT = { ms: 820 }; // إجابة صح = بيعدّي لوحده بعد المدة دي. إجابة غلط = بيستنى، مفيش تخطي (عشان يقرأ الشرح). لو خليتها 0 بيرجع لزرار «كمّل» بس.
function autoAdvance(ok) {
  if (!ok || !(AUTO_NEXT.ms > 0)) return;
  const r = RUN, at = r.i;
  setTimeout(() => { if (RUN === r && !RUN.done && RUN.i === at) nextStep(); }, AUTO_NEXT.ms);
}
function nextStep() {
  if (!RUN) return;
  RUN.i++; RUN.picked = null; RUN.built = []; RECURL = null; SRES = null;
  if (RUN.i >= RUN.steps.length) finishRun(); else render();
}
function feedbackHtml(it) {
  const r = RUN, ok = r.picked === it.a, right = it.opts ? it.opts[it.a] : it.a;
  const lines = [];
  if (r.typed) lines.push({ text: 'إجابتك: ' + r.typed, kind: 'mine' });
  if (!ok) lines.push({ text: 'الصح: ' + right, kind: 'right' });
  if (it.why) lines.push({ text: it.why, kind: 'rule' });
  return fbPanel({
    tone: ok ? 'ok' : 'warn',
    title: ok ? 'صح ✓' : 'الإجابة دي محتاجة تعديل',
    lines: lines,
    tip: ok ? '' : 'شوف الصح فوق وقارنه بإجابتك، وبعدها كمّل.',
    actions: ok ? [] : [{ label: (r.i + 1 >= r.steps.length ? 'شوف النتيجة' : 'كمّل'), kind: 'continue', next: true }]
  });
}
function wordBody(it) {
  const w = it.w;
  return `<div class="run wordrun">
    <div class="kbd">${w.t}</div>
    <div class="enw" dir="ltr">${w.en}</div>
    <div class="arw">${w.ar}</div>
    ${w.pr ? `<div class="pr">${w.pr}</div>` : ''}
    <button class="spk big" aria-label="اسمع" data-say="${w.en}">${ico('vol', 22)}</button>
    <div class="row" style="gap:8px;margin-top:18px;width:100%">
      <button class="btn full bad2" data-g="0">مش فاكرها</button>
      <button class="btn primary full" data-g="2">فاكرها</button>
    </div>
  </div>`;
}
function mcqBody(it) {
  const r = RUN;
  return `<div class="run">
    <p class="q" dir="auto">${it.q}</p>
    ${it.say ? `<button class="spk big" aria-label="اسمع" data-say="${it.say}">${ico('vol', 22)}</button>` : ''}
    <div class="opts">${it.opts.map((o, i) => {
      const cls = r.picked === null ? '' : i === it.a ? 'ok' : i === r.picked ? 'bad' : '';
      return `<button class="opt ${cls}" data-ans="${i}" dir="auto" ${r.picked !== null ? 'disabled' : ''}>${o}</button>`;
    }).join('')}</div>
    ${r.picked !== null ? feedbackHtml(it) : ''}
  </div>`;
}
function listenBody(it) {
  const r = RUN;
  return `<div class="run">
    <p class="q" style="font-size:13px;color:var(--muted)">اسمع واختار</p>
    <button class="spk big" aria-label="اسمع" data-say="${it.say}">${ico('vol', 22)}</button>
    <p class="q" dir="auto" style="margin-top:12px">${it.q}</p>
    <div class="opts">${it.opts.map((o, i) => {
      const cls = r.picked === null ? '' : i === it.a ? 'ok' : i === r.picked ? 'bad' : '';
      return `<button class="opt ${cls}" data-ans="${i}" dir="auto" ${r.picked !== null ? 'disabled' : ''}>${o}</button>`;
    }).join('')}</div>
    ${r.picked !== null ? feedbackHtml(it) : ''}
  </div>`;
}
function readBody(it) {
  const r = RUN, p = it.passage;
  return `<div class="run">
    <div class="passage">
      <b style="font-size:13.5px;display:block;direction:ltr;text-align:left">${p.title}</b>
      <p class="ptext">${p.text}</p>
      <div class="gloss">${(p.gloss || []).map(([en, ar]) => `<span class="g"><b dir="ltr">${en}</b> ${ar}</span>`).join('')}</div>
    </div>
    <p class="q" dir="auto" style="margin-top:14px">${it.q}</p>
    <div class="opts">${it.opts.map((o, i) => {
      const cls = r.picked === null ? '' : i === it.a ? 'ok' : i === r.picked ? 'bad' : '';
      return `<button class="opt ${cls}" data-ans="${i}" dir="auto" ${r.picked !== null ? 'disabled' : ''}>${o}</button>`;
    }).join('')}</div>
    ${r.picked !== null ? feedbackHtml(it) : ''}
  </div>`;
}
function fillBody(it) {
  const r = RUN;
  return `<div class="run">
    <p class="q">كمّل الجملة</p>
    <p class="sentence">${it.before || ''}<span class="blank">____</span>${it.after || ''}</p>
    ${it.ar ? `<p class="kbd" style="text-align:center">${it.ar}</p>` : ''}
    <div class="opts">${it.opts.map((o, i) => {
      const cls = r.picked === null ? '' : i === it.a ? 'ok' : i === r.picked ? 'bad' : '';
      return `<button class="opt ${cls}" data-ans="${i}" dir="auto" ${r.picked !== null ? 'disabled' : ''}>${o}</button>`;
    }).join('')}</div>
    ${r.picked !== null ? feedbackHtml(it) : ''}
  </div>`;
}
function orderBody(it) {
  const r = RUN, used = r.built.map((b) => b.idx);
  const pool = it.words.map((w, i) => ({ w, i })).filter((x) => !used.includes(x.i));
  return `<div class="run">
    <p class="q">كوّن الجملة</p>
    <p class="arline">${it.ar}</p>
    <div class="orderbar">${r.built.map((b, k) => `<button class="wchip on" dir="ltr" data-unorder="${k}">${it.words[b.idx]}</button>`).join('') || '<span class="ph">دوس على الكلمات بالترتيب</span>'}</div>
    <div class="pool">${pool.map((x) => `<button class="wchip" dir="ltr" data-order="${x.i}">${x.w}</button>`).join('')}</div>
    ${r.picked !== null ? feedbackHtml({ ...it, opts: [it.a], a: 0 }) : `<button class="btn full" style="margin-top:12px" data-check ${r.built.length < it.words.length ? 'disabled' : ''}>تحقق</button>`}
  </div>`;
}
function speakBody(it) {
  const r = RUN;
  return `<div class="run">
    <p class="q" dir="auto">${it.q}</p>
    <div class="model">
      <div class="between"><span class="kbd">نموذج الإجابة</span><button class="spk sm" data-say="${it.model}">${ico('vol', 15)}</button></div>
      <b class="en" dir="ltr" style="font-size:16px;display:block;margin-top:6px">${it.model}</b>
      ${it.ar ? `<div class="kbd" style="margin-top:4px">${it.ar}</div>` : ''}
    </div>
    ${it.tip ? `<p class="tip">${it.tip}</p>` : ''}
    <p class="kbd" style="text-align:center;margin-top:6px">اقرا الجملة بالمايك — بنقارن اللي قلته بالنموذج</p>
    <button class="rec ${SRES && SRES.state === 'listening' ? 'on' : ''}" data-scheck>${SRES && SRES.state === 'listening' ? 'بسمعك… اتكلم' : (r.picked !== null ? 'جرّب تاني' : 'سجّل واختبر نطقك')}</button>
    ${RECURL ? `<audio controls src="${RECURL}" style="width:100%;margin-top:10px"></audio>` : ''}
    ${speakResultHtml(it)}
    <button class="btn full" style="margin-top:10px" data-next>${r.i + 1 >= r.steps.length ? 'شوف النتيجة' : 'كمّل'}</button>
  </div>`;
}
function screenRun() {
  const r = RUN;
  if (!r) return screenHome();
  if (r.done) return runResult();
  const it = r.steps[r.i];
  const stepAnim = r.animI !== r.i;
  r.animI = r.i;
  let body = '';
  if (it.kind === 'word') body = wordBody(it);
  else if (it.kind === 'order') body = orderBody(it);
  else if (it.kind === 'fill') body = fillBody(it);
  else if (it.kind === 'read') body = readBody(it);
  else if (it.kind === 'listen' || it.kind === 'pron') body = listenBody(it);
  else if (it.kind === 'speak') body = speakBody(it);
  else body = mcqBody(it);
  return `<div class="screen${stepAnim ? ' stepin' : ''}">${runTop()}${body}</div>`;
}
function runResult() {
  const r = RUN, total = r.steps.length, pct = total ? Math.round((r.ok / total) * 100) : 0;
  const skills = SKILLS.filter(([k]) => r.steps.some((s) => s.sec === k));
  return `<div class="screen center">
    <div class="body-center">
    <div class="card" style="padding:26px;text-align:center">
      <div class="score ${r.kind === 'test' ? (r.pct >= 80 ? 'ok' : 'bad') : 'ok'}"><b>${fmt(r.kind === 'test' ? r.pct : pct)}٪</b></div>
      <p class="h1" style="margin-top:14px">${r.kind === 'test' ? (r.pct >= 80 ? 'عدّيت الوحدة ✓' : 'محتاج ٨٠٪') : r.kind === 'lesson' ? 'خلصت درس ' + (gLesson(r.lesson) ? gLesson(r.lesson).title : '') : r.kind === 'drill' ? (r.levelResult && r.levelResult.up ? 'طلعت للمستوى ' + fmt(r.levelResult.lv + 1) + ' في ' + SKMETA[r.sk].name : (r.pct >= 70 ? 'جولة ناجحة في ' + SKMETA[r.sk].name : 'محتاج ٧٠٪ في ' + SKMETA[r.sk].name)) : r.kind === 'review' ? (r.src === 'new' ? 'خلصت الكلمات الجديدة' : r.src === 'book' ? 'خلصت تدريب الأخطاء' : 'خلصت مراجعة النهاردة') : 'خلصت التمرين'}</p>
      <p class="sub">${fmt(r.ok)} صح من ${fmt(total)}${r.kind === 'test' && r.pct < 80 ? ' · جرّب تاني من غير عقاب' : ''}</p>
      <div class="skills" style="justify-content:center;margin-top:12px">${skills.map(([k, nm, ic]) => `<span class="sk on">${ico(ic, 13)}${nm}</span>`).join('')}</div>
      ${r.kind === 'drill' || r.kind === 'lesson' || r.kind === 'review' ? '' : `<button class="btn primary full" style="margin-top:16px" data-unit="${r.u.n}">شوف الوحدة</button>`}
      ${r.kind === 'daily' && unitReady(r.u) && !unitPassed(r.u.id) ? `<button class="btn full" style="margin-top:8px" data-test="${r.u.n}">اختبار الوحدة</button>` : ''}
      ${r.kind === 'lesson' ? `<button class="btn full" style="margin-top:8px" data-startlesson="${r.lesson}">تمرين تاني بنفس الدرس</button><button class="btn full" style="margin-top:8px" data-go="grammar">كل الدروس</button>` : r.kind === 'test' ? `<button class="btn full" style="margin-top:8px" data-test="${r.u.n}">أعد الاختبار</button>` : r.kind === 'drill' ? `<button class="btn full" style="margin-top:8px" data-drill="${r.sk}">تمرين تاني</button><button class="btn full" style="margin-top:8px" data-go="skills">كل المهارات</button>` : r.kind === 'review' ? `${dueWords().length ? `<button class="btn primary full" style="margin-top:8px" data-go="review" data-fresh="1">كمّل المراجعة · ${fmt(dueWords().length)} كلمة</button>` : ''}<button class="btn full" style="margin-top:8px" data-go="home">الرئيسية</button>` : `<button class="btn full" style="margin-top:8px" data-go="skills">كل المهارات</button>`}
    </div>
    </div>
  </div>`;
}

/* ---------- تسجيل الصوت ---------- */
let REC = null, CHUNKS = [], RECURL = null;
async function toggleRec() {
  if (REC && REC.state === 'recording') { REC.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    REC = new MediaRecorder(stream); CHUNKS = [];
    REC.ondataavailable = (e) => { if (e.data && e.data.size) CHUNKS.push(e.data); };
    REC.onstop = () => {
      const blob = new Blob(CHUNKS, { type: 'audio/webm' });
      RECURL = URL.createObjectURL(blob);
      stream.getTracks().forEach((t) => t.stop());
      render();
    };
    REC.start(); render();
  } catch (e) { toast('محتاج إذن المايك من المتصفح'); }
}

/* ---------- إنهاء الجلسة ---------- */
function finishRun() {
  const r = RUN, total = r.steps.length;
  const pct = total ? Math.round((r.ok / total) * 100) : 0;
  const st = uState(r.u.id);
  if (r.kind === 'test') {
    st.test = Math.max(st.test || 0, pct);
    if (pct >= 80) st.passed = true;
  } else if (r.kind === 'lesson') {
    const gs = gStat(r.lesson); gs.n += total; gs.ok += r.ok; gs.best = Math.max(gs.best || 0, pct); gs.done = (gs.done || 0) + 1;
  } else if (r.kind === 'drill') {
    r.levelResult = finishLevelDrill(r, pct);
  } else if (r.kind === 'review') {
    st.sessions = (st.sessions || 0) + 1;
    S.reviews = (S.reviews || 0) + 1;
  } else {
    st.sessions = (st.sessions || 0) + 1;
    SKILLS.forEach(([k]) => { if (r.steps.some((s) => s.sec === k)) st[k] = Math.max(st[k] || 0, pct); });
    st.lastDaily = todayKey();
  }

  save();
  r.done = true; r.pct = pct; r.doneDay = todayKey();
  if (pct >= 80) { burst(); sfx('level'); }
  render();
}
/* ================= أقسام المهارات ================= */
const SKMETA = {
  word: { name: 'المفردات', ic: 'layers', what: 'تحفظ الكلمة ومعناها ونطقها، وترجّعها من ذاكرتك بعد فترة.', lv: ['100 كلمة أساسية', '250 كلمة', '500 كلمة', '750 كلمة', '1184 كلمة'] },
  grammar: { name: 'القواعد', ic: 'brain', what: 'تختار الصيغة الصح في جملة كاملة، مش تحفظ قاعدة.', lv: ['الضمائر و to be', 'المضارع البسيط', 'الأسئلة والنفي', 'الماضي والمستقبل', 'حروف الجر والروابط'] },
  listen: { name: 'الاستماع', ic: 'vol', what: 'تسمع كلمة أو جملة وتحدد اللي سمعته.', lv: ['كلمة واحدة', 'جملة قصيرة', 'سؤال وجواب', 'حوار قصير', 'كلام طبيعي بسرعة'] },
  read: { name: 'القراءة', ic: 'book', what: 'تقرأ نص قصير وتجاوب على أسئلة منه.', lv: ['جملة واحدة', '3 جمل', 'فقرة قصيرة', 'إعلان أو إيميل', 'نص كامل'] },
  write: { name: 'الكتابة', ic: 'check', what: 'ترتّب كلمات الجملة وتكمّل الفراغ — من غير كتابة حرة.', lv: ['ترتيب 3 كلمات', 'ترتيب جملة كاملة', 'تكميل فراغ', 'تكوين سؤال', 'كتابة جملة بنفسك'] },
  pron: { name: 'النطق', ic: 'bolt', what: 'تسمع وتفرّق بين الأصوات المتشابهة، وتقارن نطقك.', lv: ['أصوات مختلفة', 'مقاطع', 'كلمات متشابهة', 'نبرة الجملة', 'نطق حر'] },
  speak: { name: 'التحدث', ic: 'play', what: 'تقرا الجملة بالمايك، والمنصة تقارن اللي قلته بالنموذج وتوريك الكلمات اللي جت واللي ناقصة.', lv: ['كلمة', 'جملة قصيرة', 'سؤال وجواب', 'موقف بسيط', 'حوار'] }
};
/* أيقونات ناقصة في خريطة P (كانت بتطلع دايرة فاضية) */
if (typeof P === 'object') {
  P.book = '<path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>';
  P.play = '<path d="M6 4l14 8-14 8z"/>';
}
function skStat(k) { if (!S.sk) S.sk = {}; if (!S.sk[k]) S.sk[k] = { n: 0, ok: 0, best: 0 }; return S.sk[k]; }
function skHit(k, ok) { if (!k || !SKMETA[k]) return; const s = skStat(k); s.n++; if (ok) s.ok++; }
function skLevel(k) { const ok = skStat(k).ok; return ok >= 90 ? 5 : ok >= 50 ? 4 : ok >= 25 ? 3 : ok >= 10 ? 2 : 1; }
function skNeed(k) { const ok = skStat(k).ok, t = [0, 10, 25, 50, 90, 1e9]; const lv = skLevel(k); return { have: ok - t[lv - 1], need: t[lv] - t[lv - 1], left: Math.max(0, t[lv] - ok) }; }
function skAcc(k) { const s = skStat(k); return s.n ? Math.round((s.ok / s.n) * 100) : 0; }

function skillCard(k) {
  const m = SKMETA[k], s = skStat(k), lv = skLevel(k), nd = skNeed(k);
  const pct = Math.max(4, Math.min(100, Math.round((nd.have / nd.need) * 100)));
  const go_attr = k === 'grammar' ? 'data-go="grammar"' : `data-skillgo="${k}"`;
  return `<button class="card" ${go_attr} style="width:100%;display:block;text-align:right;padding:14px;margin-top:10px;font-family:inherit;color:var(--ink);cursor:pointer">
    <div class="between">
      <div class="row" style="gap:9px;align-items:center">
        <span class="spk" style="width:34px;height:34px">${ico(m.ic, 17)}</span>
        <div><b style="font-size:14px">${m.name}</b>
          <div class="kbd" style="margin-top:2px">${s.n ? `${fmt(s.n)} تمرين · دقة ${fmt(skAcc(k))}٪` : 'لسه مااتمرنتش'}</div></div>
      </div>
      <span class="chip" style="font-size:11.5px">${k === 'grammar' ? `${cnt(GRAMMAR_LESSONS.length, 'lesson')}` : `مستوى ${fmt(lv)} من ${fmt(5)}`}</span>
    </div>
    <div class="stack" style="margin-top:10px;height:7px"><i style="width:${pct}%;background:linear-gradient(90deg,var(--violet),var(--mint))"></i></div>
    <div class="between" style="margin-top:8px">
      <span class="kbd">${lv >= 5 ? 'أعلى مستوى' : `فاضل ${fmt(nd.left)} إجابة صح للمستوى ${fmt(lv + 1)}`}</span>
      <span class="lend"><span class="kbd">افتح القسم</span><span class="lchev">${ico('chev', 15)}</span></span>
    </div>
  </button>`;
}
function drillPool(k, onlyUnit) {
  const out = [];
  UNITS.forEach((u) => {
    if (onlyUnit && u.id !== onlyUnit) return;
    const c = contentOf(u); if (!c) return;
    const ws = unitWords(u);
    if (k === 'word') {
      ws.slice(0, 8).forEach((w) => { const it = vocabItem(w, ws, Math.random() < 0.5 ? 'en2ar' : 'ar2en'); if (it) out.push(it); });
    } else if (k === 'grammar' && c.grammar) c.grammar.items.forEach((x) => out.push({ ...x, kind: 'mcq', sec: 'grammar' }));
    else if (k === 'listen' && c.listen) c.listen.items.forEach((x) => out.push({ ...x, kind: 'listen', sec: 'listen' }));
    else if (k === 'read' && c.read) c.read.items.forEach((x) => out.push({ ...x, kind: 'read', sec: 'read', passage: c.read }));
    else if (k === 'write' && c.write) c.write.items.forEach((x) => out.push({ ...x, kind: x.kind === 'order' ? 'order' : 'fill', sec: 'write' }));
    else if (k === 'pron' && c.pron) c.pron.items.forEach((x) => out.push({ kind: 'pron', sec: 'pron', q: 'سمعت أنهي كلمة؟', why: x.tip, ...x }));
    else if (k === 'speak' && c.speak) c.speak.items.forEach((x) => out.push({ kind: 'speak', sec: 'speak', ...x }));
  });
  return out;
}
function buildDrill(k) {
  const pool = shuffleIn(drillPool(k)).slice(0, 8);
  return { kind: 'drill', sk: k, u: nextUnit(), steps: pool, i: 0, ok: 0, picked: null, built: [], done: false };
}
function startDrill(k) { startLevelDrill(k, skLvl(k)); }
/* تمرين على درس واحد جوّا وحدة معيّنة */
function startUnitDrill(k, n) {
  const u = UNITS_N[n]; if (!u) return;
  let pool = drillPool(k, u.id);
  if (pool.length < 3) pool = drillPool(k);
  if (!pool.length) { toast('الدرس ده لسه بيتضاف'); return; }
  const steps = shuffleIn(pool).slice(0, Math.min(8, Math.max(3, pool.length)));
  RUN = { kind: 'drill', sk: k, u, steps, i: 0, ok: 0, picked: null, built: [], done: false };
  go('drill', { k });
}
/* ================= تحقق النطق الحقيقي (Web Speech API) ================= */
const SR = (typeof window !== 'undefined') ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
let SRES = null;
function normTxt(s) { return String(s || '').toLowerCase().replace(/[.,!?;:'"’]/g, '').replace(/\s+/g, ' ').trim(); }
function speakCheck(target) {
  if (!SR) { SRES = { state: 'unsupported' }; render(); return; }
  let rec;
  try { rec = new SR(); } catch (e) { SRES = { state: 'unsupported' }; render(); return; }
  rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = false; rec.maxAlternatives = 1;
  SRES = { state: 'listening' };
  rec.onresult = (e) => {
    const said = (e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript) || '';
    const tw = normTxt(target).split(' ').filter(Boolean);
    const hw = normTxt(said).split(' ').filter(Boolean);
    const diff = tw.map((w) => ({ w, ok: hw.indexOf(w) > -1 }));
    const hit = diff.filter((d) => d.ok).length;
    const score = tw.length ? hit / tw.length : 0;
    SRES = { state: 'done', heard: said, score, diff, ok: score >= 0.7 && tw.length > 0 };
    if (RUN && RUN.steps[RUN.i] && RUN.steps[RUN.i].kind === 'speak') {
      /* مفيش دليل كفاية إن نطقه غلط من نص المتصفح — بنعدّيه بس لو المتصفح فهمه، وغير كده بيسأله هو */
      if (SRES.ok) { RUN.picked = 0; RUN.ok++; skHit('speak', true); addXp(6); sfx('ok'); haptic(10); }
    }
    render();
  };
  rec.onerror = (e) => { SRES = { state: 'error', code: (e && e.error) || 'error' }; render(); };
  rec.onend = () => { if (SRES && SRES.state === 'listening') { SRES = { state: 'error', code: 'no-speech' }; render(); } };
  try { rec.start(); } catch (e) { SRES = { state: 'error', code: 'start' }; }
  render();
}
function speakSelfPass() {
  if (!RUN || !RUN.steps[RUN.i] || RUN.steps[RUN.i].kind !== 'speak') return;
  RUN.picked = 0; RUN.ok++; skHit('speak', true); addXp(4); sfx('ok'); haptic(10); render();
}
function speakResultHtml(it) {
  if (!SRES) return '';
  if (SRES.state === 'listening') return `<div class="fb" style="background:var(--tint-amber);color:var(--on-amber)"><b>بسمعك…</b><span class="fbline">اتكلم بصوت واضح بالإنجليزي</span></div>`;
  if (SRES.state === 'unsupported') return `<div class="fb bad"><b>التحقق من النطق مش متاح على المتصفح ده</b><span class="fbline">مش هحسبها صح ولا غلط. تقدر تسمع النموذج وتكرر بعده، وبعدها دوس «كمّل».</span></div>`;
  if (SRES.state === 'error') {
    const map = { 'no-speech': 'مسمعتش صوت. جرّب تاني واتكلم أوضح.', 'not-allowed': 'المتصفح مش مسموح له بالمايك. لازم توافق على إذن المايك.', 'audio-capture': 'مش لاقي مايك.', 'network': 'التحقق محتاج إنترنت. جرّب تاني.' };
    return `<div class="fb bad"><b>ماحصلش تحقق</b><span class="fbline">${map[SRES.code] || 'حصلت مشكلة في التسجيل. جرّب تاني.'}</span></div>`;
  }
  const hitN = SRES.diff.filter((d) => d.ok).length, totN = SRES.diff.length;
  if (SRES.ok) {
    return `<div class="fb ok">
      <b>المتصفح فهمك ✓</b>
      <span class="fbline">سمع ${fmt(hitN)} من ${cnt(totN, 'word')}. ده مش تحليل صوت — معناه إن كلامك مفهوم للآلة.</span>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">${SRES.diff.map((d) => `<span class="sk ${d.ok ? 'on' : ''}" style="${d.ok ? '' : 'opacity:.6'}" dir="ltr">${d.ok ? '✓' : '✗'} ${d.w}</span>`).join('')}</div>
    </div>`;
  }
  return `<div class="fb" style="background:var(--surface2);color:var(--ink);border:1px solid var(--line)">
      <b>المتصفح سمع حاجة تانية</b>
      <span class="fbline">سمع: «${SRES.heard || '—'}» — فهم ${fmt(hitN)} من ${cnt(totN, 'word')}. ده مش دليل إن نطقك غلط: المتصفح ساعات بيسمع غلط أو بيصحّح لوحده.</span>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">${SRES.diff.map((d) => `<span class="sk ${d.ok ? 'on' : ''}" style="${d.ok ? '' : 'opacity:.6'}" dir="ltr">${d.ok ? '✓' : '✗'} ${d.w}</span>`).join('')}</div>
      <span class="fbline" style="margin-top:8px">اسمع النموذج وكرر. ولو انت قلت الجملة صح، عدّيها انت.</span>
      <button class="btn ghost full" data-speakpass style="margin-top:8px;padding:11px">قلتها صح — عدّيها</button>
    </div>`;
}

/* ================= تمرين المهارات الحقيقي (مستويات متدرجة) ================= */
function skLvl(k) { if (!S.sk) S.sk = {}; if (!S.sk[k]) S.sk[k] = { n: 0, ok: 0, best: 0, lvl: 1 }; const s = S.sk[k]; if (!s.lvl) s.lvl = 1; return s.lvl; }
function skSetLvl(k, v) { const s = skStat(k); s.lvl = Math.max(1, Math.min(5, v)); save(); }
function reachUnits() {
  const nu = nextUnit();
  const maxN = nu ? nu.n : UNITS.length;
  return UNITS.filter((u) => u.n <= maxN || unitStudied(u) > 0);
}
function drillItems(k, lvl) {
  const easy = [], mid = [], hard = [];
  reachUnits().forEach((u, ui) => {
    const c = contentOf(u); if (!c) return;
    const ws = unitWords(u);
    const band = ui < 6 ? easy : ui < 14 ? mid : hard;
    if (k === 'word') {
      ws.slice(0, 6).forEach((w) => { const it = vocabItem(w, ws, Math.random() < 0.5 ? 'en2ar' : 'ar2en'); if (it) band.push(it); });
      return;
    }
    if (k === 'grammar' && c.grammar) c.grammar.items.forEach((x) => band.push(varyItem({ ...x, kind: 'mcq', sec: 'grammar' })));
    if (k === 'listen' && c.listen) c.listen.items.forEach((x) => band.push({ ...x, kind: 'listen', sec: 'listen' }));
    if (k === 'read' && c.read) c.read.items.forEach((x) => band.push({ ...x, kind: 'read', sec: 'read', passage: c.read }));
    if (k === 'write' && c.write) c.write.items.forEach((x) => band.push({ ...x, kind: x.kind === 'order' ? 'order' : 'fill', sec: 'write' }));
    if (k === 'pron' && c.pron) c.pron.items.forEach((x) => band.push({ kind: 'pron', sec: 'pron', q: 'سمعت أنهي كلمة؟', why: x.tip, ...x }));
    if (k === 'speak' && c.speak) c.speak.items.forEach((x) => band.push({ kind: 'speak', sec: 'speak', ...x }));
  });
  const pool = lvl <= 2 ? easy : lvl === 3 ? easy.concat(mid) : lvl === 4 ? mid.concat(hard) : hard.concat(mid);
  return pool.length ? pool : easy.concat(mid, hard);
}
function buildLevelDrill(k, lvl) {
  const pool = shuffleIn(drillItems(k, lvl)).slice(0, 10);
  return { kind: 'drill', sk: k, lvl, u: nextUnit(), steps: pool, i: 0, ok: 0, picked: null, built: [], done: false };
}
function startLevelDrill(k, lvl) {
  const L = lvl || skLvl(k);
  const steps = drillItems(k, L);
  if (!steps.length) { toast('المهارة دي لسه مافيهاش محتوى كفاية'); return; }
  RUN = buildLevelDrill(k, L); go('drill', { k, lvl: L });
}
function finishLevelDrill(r, pct) {
  const lv = r.lvl || skLvl(r.sk), passed = pct >= 70;
  const s = skStat(r.sk);
  s.best = Math.max(s.best || 0, pct);
  s.runs = (s.runs || 0) + 1;
  if (passed && lv === skLvl(r.sk) && lv < 5) { skSetLvl(r.sk, lv + 1); return { passed: true, up: true, lv }; }
  if (passed) { s.cleared = (s.cleared || 0) + 1; }
  return { passed, up: false, lv };
}
/* ================= كورس القواعد الكامل (دروس مش مستويات) ================= */
const pick1 = (a) => a[Math.floor(Math.random() * a.length)];
const MK_FILL = ['is', 'are', 'was', 'were', 'do', 'does', 'did', "don't", "doesn't", "didn't", 'have', 'has', 'had', 'will', 'would', 'been', 'being', 'to', 'ing'];
function mk(q, correct, wrongs, why) {
  /* لازم الاختيارات تكون مختلفة عن بعضها — وإلا بيطلع اختيارين بنفس الكلمة */
  const seen = new Set([String(correct).toLowerCase()]);
  const clean = [];
  (wrongs || []).forEach((w) => {
    const k = String(w).toLowerCase();
    if (!seen.has(k)) { seen.add(k); clean.push(w); }
  });
  for (const f of MK_FILL) {
    if (clean.length >= 3) break;
    const k = f.toLowerCase();
    if (!seen.has(k)) { seen.add(k); clean.push(f); }
  }
  const opts = shuffleIn([correct, ...clean.slice(0, 3)]);
  return { q, opts, a: opts.indexOf(correct), why, kind: 'mcq', sec: 'grammar' };
}
const GV = {
  s3: ['he', 'she', 'it'],
  s: ['I', 'you', 'he', 'she', 'we', 'they'],
  reg: [['work', 'يشتغل'], ['play', 'يلعب'], ['watch', 'يتفرج'], ['study', 'يذاكر'], ['live', 'يسكن'], ['visit', 'يزور'], ['help', 'يساعد'], ['clean', 'ينضف']],
  irr: [['go', 'went', 'gone'], ['eat', 'ate', 'eaten'], ['see', 'saw', 'seen'], ['write', 'wrote', 'written'], ['take', 'took', 'taken'], ['buy', 'bought', 'bought'], ['come', 'came', 'come'], ['make', 'made', 'made']],
  adj: [['big', 'bigger', 'the biggest'], ['easy', 'easier', 'the easiest'], ['good', 'better', 'the best'], ['bad', 'worse', 'the worst'], ['expensive', 'more expensive', 'the most expensive'], ['happy', 'happier', 'the happiest'], ['hot', 'hotter', 'the hottest']]
};
function sForm(v, s) {
  if (!GV.s3.includes(s)) return v;
  if (/(ch|sh|s|x|o)$/.test(v)) return v + 'es';
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + 'ies';
  return v + 's';
}
function ing(v) { return /e$/.test(v) ? v.slice(0, -1) + 'ing' : v + 'ing'; }
/* الماضي المنتظم بالهجاء الصح: study → studied، live → lived، play → played، stop → stopped */
function pastReg(v) {
  const w = String(v).toLowerCase();
  if (/e$/.test(w)) return w + 'd';
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ied';
  if (/^[^aeiou]*[aeiou][bdgklmnprst]$/.test(w)) return w + w.slice(-1) + 'ed';
  return w + 'ed';
}
/* كل فعل شاذ ليه جملته هو — مفيش «something» مكان الفعل */
const IRR_FRAME = {
  go: 'to the market', eat: 'my lunch', see: 'my friend', write: 'a letter',
  take: 'the bus', buy: 'some bread', come: 'home early', make: 'a cake'
};
/* الفعل مع فاعل مفرد غائب: get up → gets up */
function verbFor(verb, s) {
  const parts = String(verb).split(' ');
  parts[0] = sForm(parts[0], s);
  return parts.join(' ');
}
const GRAMMAR_LESSONS = [
  { id: 'present-simple', title: 'المضارع البسيط', tag: 'روتين وحقائق',
    explain: ['بنستخدمه للحاجات اللي بتحصل دايمًا أو الروتين: I work every day.', 'مع he/she/it بنزود s على الفعل: She works.', 'النفي: don\'t / doesn\'t + الفعل الأصلي: He doesn\'t work.', 'السؤال: Do/Does + الفاعل + الفعل: Does she work?'],
    gen() { const s = pick1(GV.s), v = pick1(GV.reg); const c = sForm(v[0], s); return mk(`${s[0].toUpperCase() + s.slice(1)} ___ every day. (${v[1]})`, c, [v[0], ing(v[0])], `مع ${s} الفعل بيبقى ${c}.`); } },
  { id: 'present-continuous', title: 'المضارع المستمر', tag: 'دلوقتي',
    explain: ['للحاجة اللي بتحصل دلوقتي: I am studying now.', 'التكوين: am/is/are + الفعل + ing.', 'مع he/she/it بنستخدم is: He is playing.', 'النفي: I am not working.'],
    gen() { const s = pick1(GV.s), v = pick1(GV.reg); const be = s === 'I' ? 'am' : GV.s3.includes(s) ? 'is' : 'are'; return mk(`${s[0].toUpperCase() + s.slice(1)} ___ ${ing(v[0])} now. (${v[1]})`, be, [sForm(v[0], s), 'be'], `مع ${s} بنستخدم ${be}.`); } },
  { id: 'past-simple', title: 'الماضي البسيط', tag: 'حصل وخلص',
    explain: ['لحاجة حصلت في وقت معروف وانتهت: I visited my uncle yesterday.', 'الأفعال المنتظمة بنزود ed: work → worked.', 'الأفعال الشاذة ليها شكل تاني: go → went.', 'النفي: didn\'t + الفعل الأصلي: I didn\'t go.'],
    gen() { const s = pick1(GV.s); const useIrr = Math.random() < 0.5; if (useIrr) { const v = pick1(GV.irr); const ph = IRR_FRAME[v[0]] || 'yesterday'; return mk(`${s[0].toUpperCase() + s.slice(1)} ___ ${ph} yesterday.`, v[1], [v[0], v[2]], `الماضي من ${v[0]} = ${v[1]}.`); } const v = pick1(GV.reg); return mk(`${s[0].toUpperCase() + s.slice(1)} ___ yesterday. (${v[1]})`, pastReg(v[0]), [v[0], ing(v[0])], `الماضي المنتظم: ${v[0]} → ${pastReg(v[0])}.`); } },
  { id: 'past-continuous', title: 'الماضي المستمر', tag: 'كان بيعمل',
    explain: ['لحاجة كانت بتحصل في وقت معين في الماضي: I was reading at 8.', 'التكوين: was/were + الفعل + ing.', 'مع he/she/it و I بنستخدم was، ومع we/they/you بنستخدم were.', 'بنستخدمه كمان مع when: I was cooking when he called.'],
    gen() { const s = pick1(GV.s), v = pick1(GV.reg); const be = (s === 'I' || GV.s3.includes(s)) ? 'was' : 'were'; return mk(`At 8 o'clock, ${s} ___ ${ing(v[0])}. (${v[1]})`, be, [be === 'was' ? 'were' : 'was', sForm(v[0], s)], `مع ${s} بنستخدم ${be}.`); } },
  { id: 'present-perfect', title: 'المضارع التام', tag: 'حصل وله أثر دلوقتي',
    explain: ['لحاجة حصلت ومش مهم إمتى بالظبط: I have finished my work.', 'التكوين: have/has + التصريف التالت.', 'مع he/she/it بنستخدم has: She has eaten.', 'بنستخدمه مع ever/never/just/already/yet.'],
    gen() { const s = pick1(GV.s), v = pick1(GV.irr); const has = GV.s3.includes(s) ? 'has' : 'have'; return mk(`${s[0].toUpperCase() + s.slice(1)} ___ ${v[2]}. (${v[1]})`, has, ['have', v[1]], `مع ${s} بنستخدم ${has} + التصريف التالت (${v[2]}).`); } },
  { id: 'past-perfect', title: 'الماضي التام', tag: 'حصل قبل حاجة تانية',
    explain: ['لحاجة حصلت قبل حاجة تانية في الماضي: I had eaten before he came.', 'التكوين: had + التصريف التالت.', 'had مش بتتغير مع أي فاعل.', 'بنستخدمه مع before/after/by the time.'],
    gen() { const v = pick1(GV.irr); return mk(`She ___ ${v[2]} before he arrived. (${v[1]})`, 'had', ['has', 'have'], `الحاجة الأقدم بنقولها had + التصريف التالت.`); } },
  { id: 'future-will', title: 'المستقبل بـ will', tag: 'قرار ووعد',
    explain: ['للقرار اللي بيتاخد في اللحظة أو الوعد: I will help you.', 'التكوين: will + الفعل الأصلي (من غير to).', 'النفي: won\'t: He won\'t come.', 'بنستخدمه مع I think / I hope / probably.'],
    gen() { const s = pick1(GV.s), v = pick1(GV.reg); return mk(`${s[0].toUpperCase() + s.slice(1)} ___ ${v[0]} tomorrow. (${v[1]})`, 'will', [sForm(v[0], s), 'to'], `will + الفعل الأصلي.`); } },
  { id: 'future-going-to', title: 'المستقبل بـ going to', tag: 'خطة متفق عليها',
    explain: ['لخطة متفق عليها أو حاجة واضحة من الدليل: I am going to study tonight.', 'التكوين: am/is/are + going to + الفعل.', 'الفرق: will = قرار لحظي، going to = نية أو خطة.', 'النفي: I am not going to travel.'],
    gen() { const s = pick1(GV.s), v = pick1(GV.reg); const be = s === 'I' ? 'am' : GV.s3.includes(s) ? 'is' : 'are'; return mk(`${s[0].toUpperCase() + s.slice(1)} ___ going to ${v[0]} tonight.`, be, [be === 'am' ? 'is' : 'am', 'will'], `مع ${s} بنستخدم ${be} going to.`); } },
  { id: 'comparatives', title: 'المقارنة', tag: 'أكبر من',
    explain: ['للمقارنة بين حاجتين: Ali is taller than Omar.', 'الصفة القصيرة + er + than، والطويلة بنقول more + الصفة.', 'الصفات الشاذة: good → better، bad → worse.', 'بنستخدم than بعد الصفة.'],
    gen() { const a = pick1(GV.adj); return mk(`This bag is ___ than that one. (${a[0]})`, a[1], [a[0], a[2]], `${a[0]} مقارنتها ${a[1]}.`); } },
  { id: 'superlatives', title: 'التفضيل', tag: 'الأكبر فيهم',
    explain: ['للمقارنة بين أكتر من حاجتين: She is the best student.', 'الصفة القصيرة: the + الصفة + est، والطويلة: the most + الصفة.', 'الشاذة: good → the best، bad → the worst.', 'دايمًا بنحط the قبل التفضيل.'],
    gen() { const a = pick1([['big', 'bigger', 'the biggest'], ['good', 'better', 'the best'], ['bad', 'worse', 'the worst'], ['expensive', 'more expensive', 'the most expensive'], ['cheap', 'cheaper', 'the cheapest'], ['small', 'smaller', 'the smallest']]); return mk(`This phone is ___ one in the shop. (${a[0]})`, a[2], [a[1], 'more ' + a[0]], `تفضيل ${a[0]} = ${a[2]}.`); } },
  { id: 'modals', title: 'الأفعال المساعدة', tag: 'can / must / should',
    explain: ['can = يقدر: I can swim.', 'must = لازم: You must wear a seat belt.', 'should = يفضل/نصيحة: You should rest.', 'كلهم بياخدوا الفعل الأصلي من غير to.'],
    gen() { const v = pick1(GV.reg); const m = pick1([['can', 'يقدر'], ['must', 'لازم'], ['should', 'يفضل']]); return mk(`You ___ ${v[0]} every day. (${m[1]})`, m[0], [m[0] + ' to', sForm(v[0], 'he')], `${m[0]} + الفعل الأصلي من غير to.`); } },
  { id: 'conditionals', title: 'الشرط', tag: 'لو … هيحصل',
    explain: ['النوع الأول (حقيقي): If it rains, I will stay home.', 'النوع التاني (غير حقيقي): If I had money, I would buy a car.', 'النوع التالت: If I had studied, I would have passed.', 'لو الشرط في الأول، بنحط فاصلة قبله الجملة التانية.'],
    gen() { const c = Math.random(); if (c < 0.4) return mk('If it ___ tomorrow, we will stay home.', 'rains', ['will rain', 'rained'], 'الشرط الأول: if + مضارع بسيط، والنتيجة will + فعل.'); if (c < 0.75) return mk('If I ___ money, I would buy a car.', 'had', ['have', 'will have'], 'الشرط التاني: if + ماضي بسيط، والنتيجة would + فعل.'); return mk('If she ___ harder, she would have passed.', 'had studied', ['studied', 'studies'], 'الشرط التالت: if + had + التصريف التالت.'); } },
  { id: 'passive', title: 'المبني للمجهول', tag: 'الحاجة اتعملت',
    explain: ['لما الفاعل مش مهم أو مش معروف: The window was broken.', 'التكوين: be (في نفس الزمن) + التصريف التالت.', 'مضارع: English is spoken here.', 'ماضي: The house was built in 1990.'],
    gen() { const c = Math.random(); if (c < 0.5) return mk('English ___ all over the world.', 'is spoken', ['speaks', 'is speaking'], 'مضارع مجهول = is/are + التصريف التالت.'); return mk('The school ___ in 1990.', 'was built', ['built', 'is building'], 'ماضي مجهول = was/were + التصريف التالت.'); } },
  { id: 'reported-speech', title: 'الكلام المنقول', tag: 'هو قال إن',
    explain: ['لما ننقل كلام حد: He said (that) he was tired.', 'بنرجّع الزمن خطوة للورى: am → was، will → would.', 'said بدون مفعول، told + المفعول: He told me he was tired.', 'الضمائر بتتغير: I → he/she.'],
    gen() { return mk('"I am tired," he said. → He said he ___ tired.', 'was', ['is', 'were'], 'في الكلام المنقول الماضي بيرجع: am → was.'); } },
  { id: 'questions', title: 'تكوين السؤال', tag: 'do / does / did',
    explain: ['السؤال في المضارع: Do/Does + الفاعل + الفعل؟', 'في الماضي: Did + الفاعل + الفعل؟', 'بعد did الفعل بيرجع لأصله: Did you go?', 'مع am/is/are بنقدّمهم: Are you ready?'],
    gen() { const c = Math.random(); if (c < 0.5) return mk('___ you like coffee?', 'Do', ['Does', 'Are'], 'مع you بنستخدم Do.'); return mk('___ she live in Cairo?', 'Does', ['Do', 'Is'], 'مع she بنستخدم Does.'); } },
  { id: 'articles', title: 'a / an / the', tag: 'أدوات التعريف',
    explain: ['a قبل الصوت الساكن: a book.', 'an قبل الصوت المتحرك: an apple، an hour (الـ h صامتة).', 'the لما الحاجة معروفة أو وحيدة: the sun.', 'بنستخدم the مع الأماكن المعروفة: the Nile.'],
    gen() { const c = Math.random(); if (c < 0.5) return mk('I need ___ umbrella.', 'an', ['a', 'the'], 'umbrella بتبدأ بحركة → an.'); return mk('She is ___ engineer.', 'an', ['a', 'the'], 'engineer بتبدأ بحركة → an.'); } },
  { id: 'prepositions-time', title: 'حروف الجر للوقت', tag: 'in / on / at',
    explain: ['at + الساعة: at 7 o\'clock.', 'on + اليوم والتاريخ: on Monday.', 'in + الشهر والسنة والفصل: in July.', 'in the morning / on Friday morning / at night.'],
    gen() { const c = Math.random(); if (c < 0.34) return mk('The class starts ___ nine o\'clock.', 'at', ['on', 'in'], 'الساعة بناخدها at.'); if (c < 0.67) return mk('We meet ___ Friday.', 'on', ['in', 'at'], 'الأيام بناخدها on.'); return mk('My birthday is ___ August.', 'in', ['on', 'at'], 'الشهور بناخدها in.'); } },
  { id: 'countable', title: 'المعدود وغير المعدود', tag: 'much / many',
    explain: ['المعدود: how many + جمع: how many books.', 'غير المعدود: how much: how much water.', 'some في المثبت، any في النفي والسؤال.', 'a lot of بتشتغل مع الاتنين.'],
    gen() { const c = Math.random(); if (c < 0.5) return mk('How ___ money do you have?', 'much', ['many', 'long'], 'money غير معدود → how much.'); return mk('How ___ books did you buy?', 'many', ['much', 'long'], 'books معدود → how many.'); } },
  { id: 'frequency', title: 'ظروف التكرار', tag: 'always / usually / never',
    explain: ['always = دايمًا، usually = عادةً، often = كتير، sometimes = ساعات، never = أبدًا.', 'المكان: قبل الفعل العادي: I always get up early.', 'مع الفعل be: بعد be: She is always late.', 'never بتحل محل not.'],
    gen() { const s = pick1(GV.s); const adv = pick1(['always', 'usually', 'often', 'sometimes', 'never']); const vp = verbFor('get up', s) + ' early'; return mk(`${s[0].toUpperCase() + s.slice(1)} ___ ${vp}.`, adv, ['is ' + adv, adv + ' to'], `ظرف التكرار بييجي قبل الفعل، والفعل مع ${s} = ${verbFor('get up', s)}.`); } },
  { id: 'relative', title: 'جمل الوصل', tag: 'who / which / where',
    explain: ['who للناس: the man who lives next door.', 'which للأشياء: the book which I bought.', 'where للأماكن: the house where I was born.', 'ممكن نسيبها أو نحط that.'],
    gen() { const c = Math.random(); if (c < 0.34) return mk('The man ___ lives next door is a doctor.', 'who', ['which', 'where'], 'who للناس.'); if (c < 0.67) return mk('The book ___ I bought is very good.', 'which', ['who', 'where'], 'which للأشياء.'); return mk('This is the house ___ I was born.', 'where', ['who', 'which'], 'where للأماكن.'); } },
  { id: 'adverbs', title: 'الصفة والظرف', tag: 'quick / quickly',
    explain: ['الصفة بتوصف اسم: a quick answer.', 'الظرف بيوصف فعل: He answered quickly.', 'التكوين: صفة + ly: quick → quickly.', 'شواذ: good → well، fast → fast.'],
    gen() { return mk('She speaks English very ___.', 'well', ['good', 'goodly'], 'بنوصف الفعل speak بظرف: well.'); } }
];
function gStat(id) { if (!S.g) S.g = {}; if (!S.g[id]) S.g[id] = { n: 0, ok: 0, best: 0, done: 0 }; return S.g[id]; }
function gLesson(id) { return GRAMMAR_LESSONS.find((l) => l.id === id); }
function buildLessonRun(id, count) {
  const L = gLesson(id); if (!L) return null;
  const steps = [];
  for (let i = 0; i < (count || 8); i++) { const it = L.gen(); it.lesson = id; steps.push(it); }
  return { kind: 'lesson', sk: 'grammar', lesson: id, u: nextUnit(), steps, i: 0, ok: 0, picked: null, built: [], done: false };
}
function startLesson(id) { const r = buildLessonRun(id); if (!r) return; RUN = r; go('lessonrun', { id }); }
function screenGrammar() {
  const done = GRAMMAR_LESSONS.filter((l) => gStat(l.id).done > 0).length;
  const total = GRAMMAR_LESSONS.length;
  return `<div class="screen">
    <div class="between" style="margin-bottom:6px">
      <div><p class="h1">القواعد كاملة</p><p class="sub">${cnt(total, 'lesson')} من الأساسيات لحد الشرط والمبني للمجهول</p></div>
      <button class="spk" data-go="skills">${ico('chev', 18)}</button>
    </div>
    <div class="card" style="padding:14px;margin-top:10px">
      <div class="between"><b style="font-size:13px">تقدمك في الكورس</b><span class="kbd">${fmt(done)} من ${cnt(total, 'lesson')}</span></div>
      <div class="stack" style="margin-top:9px;height:9px"><i style="width:${Math.round((done / total) * 100)}%;background:linear-gradient(90deg,var(--violet),var(--mint))"></i></div>
    </div>
    <button class="lcard" data-deck="preps" style="margin-top:10px">
      <span class="lico">${ico('link', 18)}</span>
      <span class="ltx"><b>مراجعة حروف الجر</b><i>${fmt(REF.preps.length)} حرف · مع مثال وترجمته</i></span>
      <span class="lend"><span class="lchev">${ico('chev', 15)}</span></span>
    </button>
    ${GRAMMAR_LESSONS.map((l, i) => {
      const s = gStat(l.id);
      return `<button class="card" style="padding:13px;margin-top:9px;width:100%;text-align:right" data-lesson="${l.id}">
        <div class="between">
          <div><b style="font-size:14px">${fmt(i + 1)} · ${bdi(l.title)}</b>
            <div class="kbd" style="margin-top:3px">${bdi(l.tag)}${s.n ? ` · ${fmt(s.n)} تمرين · دقة ${fmt(Math.round((s.ok / s.n) * 100))}٪` : ''}</div></div>
          <span class="kbd">${s.done > 0 ? '✓ اتدرس' : 'لسه'}</span>
        </div>
      </button>`;
    }).join('')}
  </div>`;
}

/* سطر شرح = جملة عربي + مثال إنجليزي في سطر منفصل (يمنع تلخبط الاتجاه) */
function explainLine(line) {
  const m = String(line || '').match(/^(.*?)([A-Za-z][A-Za-z0-9''’\- .,!?;:"]*)$/);
  if (!m || !m[2].trim()) return `<p class="gtex" dir="rtl">${line}</p>`;
  const ar = m[1].replace(/[:\s]+$/, '');
  const en = m[2].trim();
  return `<p class="gtex" dir="rtl" style="margin-top:10px">${ar}</p><p class="genx" dir="ltr">${en}</p>`;
}
function screenLesson(id) {
  const L = gLesson(id); if (!L) return screenGrammar();
  const s = gStat(id);
  return `<div class="screen">
    <div class="between" style="margin-bottom:6px">
      <div><p class="h1" style="font-size:21px">${bdi(L.title)}</p><div class="kbd">${bdi(L.tag)}</div></div>
      <button class="spk" data-go="grammar">${ico('chev', 18)}</button>
    </div>
    <div class="card" style="padding:15px;margin-top:12px">
      <b style="font-size:13px">الشرح</b>
      ${L.explain.map((line) => explainLine(bdi(line))).join('')}
    </div>
    <button class="btn primary full" style="margin-top:12px;padding:16px" data-startlesson="${id}">${ico('bolt', 17)} ابدأ التمارين · ${fmt(LESSON_LEN)} أسئلة</button>
    ${s.n ? `<p class="kbd" style="text-align:center;margin-top:8px">تمرنت ${fmt(s.n)} مرة · أحسن نتيجة ${fmt(s.best)}٪</p>` : ''}
    <p class="kbd" style="text-align:center;margin-top:12px">الأسئلة بتتغير كل مرة — نفس الدرس بأسئلة جديدة واختيارات بترتيب مختلف.</p>
  </div>`;
}

/* ================= اختبار سرعة القراءة ================= */
const LESSON_LEN = 8;
const SPEED_TARGET = 100; // كلمة في الدقيقة — معدل مريح لمستوى A1
function speedTexts() {
  const out = [];
  UNITS.forEach((u) => { const c = contentOf(u); if (c && c.read && c.read.text) out.push({ id: u.id, title: c.read.title || u.title, text: c.read.text }); });
  return out;
}
function screenSpeed() {
  const hist = (S.speed || []).slice(-10).reverse();
  const best = (S.speed || []).reduce((a, b) => Math.max(a, b.wpm), 0);
  return `<div class="screen center">
    <div class="between" style="margin-bottom:6px">
      <div><p class="h1">سرعة القراءة</p><p class="sub">اقرا النص بالطريقة العادية، ومتقفش عند كلمة مش فاهمها</p></div>
      <button class="spk" data-go="skills" aria-label="رجوع للمهارات">${ico('chev', 18)}</button>
    </div>
    <div class="body-center">
    <div class="card" style="padding:16px;text-align:center">
      <b style="font-size:15px">${SPEEDT ? 'الوقت شغال…' : 'جاهز؟'}</b>
      <p class="sub" style="margin-top:6px">اضغط «ابدأ» واقرا، ولما تخلص اضغط «خلصت».</p>
      <div class="row" style="gap:8px;margin-top:12px;justify-content:center">
        ${SPEEDT ? `<button class="btn primary" style="padding:14px 34px;min-width:160px" data-speedstop>خلصت ✓</button>` : `<button class="btn primary" style="padding:14px 34px;min-width:160px" data-speedstart>ابدأ</button>`}
      </div>
    </div>
    ${SPEEDT ? `<div class="card" style="padding:16px;margin-top:12px"><p class="ptext" style="line-height:2">${SPEEDT.text}</p></div>` : ''}
    ${best ? `<div class="card" style="padding:14px;margin-top:12px"><div class="between"><b style="font-size:13px">أحسن قياس</b><span class="kbd">${fmt(best)} كلمة/دقيقة</span></div>
      <p class="sub" style="margin-top:6px">المعدل المريح لمستوى A1 حوالي ${fmt(SPEED_TARGET)} كلمة في الدقيقة.</p></div>` : ''}
    ${hist.length ? `<div class="card" style="padding:14px;margin-top:12px"><b style="font-size:13px">قياساتك</b>
      ${hist.map((h) => `<div class="between" style="margin-top:8px"><span class="kbd">${h.date}</span><span style="font-size:12.5px">${fmt(h.wpm)} كلمة/دقيقة · ${cnt(h.words, 'word')} في ${fmt(Math.round(h.secs))} ثانية</span></div>`).join('')}
    </div>` : ''}
    </div>
  </div>`;
}
let SPEEDT = null, SPEEDSTART = 0;
function startSpeed() {
  const list = speedTexts(); if (!list.length) return;
  const t = pick1(list);
  SPEEDT = { ...t, words: (t.text.trim().split(/\s+/).length) };
  SPEEDSTART = Date.now();
  go('speed');
}
function stopSpeed() {
  if (!SPEEDT) return;
  const secs = Math.max(1, (Date.now() - SPEEDSTART) / 1000);
  const wpm = Math.round((SPEEDT.words / secs) * 60);
  if (!S.speed) S.speed = [];
  S.speed.push({ date: new Date().toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit' }), wpm, words: SPEEDT.words, secs, id: SPEEDT.id });
  if (S.speed.length > 60) S.speed = S.speed.slice(-60);
  save();
  const diff = wpm - SPEED_TARGET;
  const msg = diff >= 0 ? `أسرع من المعدل بـ ${cnt(diff, 'word')}` : `أقل من المعدل بـ ${cnt(-diff, 'word')} — عادي، السرعة بتيجي بالتدريب`;
  toast(`${fmt(wpm)} كلمة/دقيقة · ${msg}`);
  SPEEDT = null;
  go('speed');
}
/* ================= تبويب المهارات (جديد) ================= */
/* مهارة ← دروسها ← الدرس (الشرح / اختبرني) */

function skillLessonList(k) {
  if (k === 'grammar') {
    return GRAMMAR_LESSONS.map((l) => {
      const st = gStat(l.id);
      return { id: l.id, title: l.title, tag: l.tag, what: l.tag, sub: 'قاعدة', done: st.done > 0, prog: lfProg('grammar', l.id) };
    });
  }
  const out = [];
  UNITS.forEach((u) => {
    const c = contentOf(u);
    if (!c) return;
    if (k === 'word') {
      const ws = unitWords(u);
      if (ws.length < 4) return;
      out.push({ id: u.n, title: u.title, tag: `${cnt(ws.length, 'word')}`, what: ws.slice(0, 3).map((w) => w.en).join(' · '), sub: `وحدة ${fmt(u.n)}`, done: unitStudied(u) > 0, prog: lfProg('word', u.n) });
      return;
    }
    const sec = c[k];
    if (!sec || !sec.items || !sec.items.length) return;
    const title = sec.title ? `${sec.title} · ${u.title}` : u.title;
    const first = (sec.items || [])[0] || {};
    const what = sec.title || first.say || first.q || first.model || first.words || '';
    out.push({ id: u.n, title, tag: `${fmt(sec.items.length)} تمارين`, what: String(what).slice(0, 46), sub: `وحدة ${fmt(u.n)}`, done: !!uState(u.id)[k], prog: lfProg(k, u.n) });
  });
  return out;
}

function skTile(k, wide) {
  const m = SKMETA[k], lv = skLvl(k), s = skStat(k);
  const n = skillLessonList(k).length;
  const pips = `<span class="skpips">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</span>`;
  const meta = `<i>${cnt(n, 'lesson')}${s.n ? ` · دقة ${fmt(skAcc(k))}٪` : ''}</i>`;
  if (wide) return `<button class="skcard wide" data-skgo="${k}">
    <span class="skico" style="width:46px;height:46px;border-radius:16px">${ico(m.ic, 22)}</span>
    <span class="skwrap"><b>${m.name}</b>${meta}${pips}</span>
    <span class="lchev">${ico('chev', 16)}</span>
  </button>`;
  return `<button class="skcard" data-skgo="${k}">
    <span class="skico">${ico(m.ic, 20)}</span>
    <b>${m.name}</b>
    ${meta}
    ${pips}
  </button>`;
}

function screenSkills() {
  const total = Object.keys(SKMETA).reduce((a, k) => a + skStat(k).n, 0);
  return `<div class="screen">
    <div class="between" style="margin-bottom:4px">
      <div><p class="h1">المهارات</p><p class="sub">سبع مهارات، كل واحدة فيها دروسها</p></div>
      <span class="chip pill-grad" style="font-size:12px">${ico('bolt', 12)} ${fmt(total)} تمرين</span>
    </div>
    <div class="skgrid">${Object.keys(SKMETA).map((k, i) => skTile(k, i === 0)).join('')}</div>
    <button class="card" data-go="progress" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:14px 15px;margin-top:12px;font-family:inherit;color:var(--ink)">
      <span class="wico">${ico('chart', 18)}</span>
      <span style="flex:1"><b style="font-size:14px;display:block">صفحة التقدم</b><span class="kbd" style="font-size:11.5px">مستوى كل مهارة، الدروس اللي خلصتها، دقة تدريبك، وآخر نشاط — من سجلك الحقيقي</span></span>
      ${ico('chev', 14, 'transform:rotate(180deg)')}
    </button>
    <button class="card" data-go="leveltests" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:14px 15px;margin-top:12px;font-family:inherit;color:var(--ink)">
      <span class="wico">${ico('target', 18)}</span>
      <span style="flex:1"><b style="font-size:14px;display:block">امتحان المستوى</b><span class="kbd" style="font-size:11.5px">٢٠ سؤال إنتاج كل ٥ وحدات + الامتحان النهائي — يقولك A1.1 ولا A1.2 ولا A1.3</span></span>
      ${ico('chev', 14, 'transform:rotate(180deg)')}
    </button>
    <div class="card" style="padding:14px;margin-top:14px">
      <b style="font-size:13px">إزاي تشتغل</b>
      <p class="sub" style="margin-top:6px;line-height:1.9">اختار مهارة، بعدين درس. كل درس بيديك اختيارين: «الشرح» تفهم فيه، و«اختبرني» تجرّب نفسك بأسئلة بتتغير كل محاولة.</p>
    </div>
  </div>`;
}

function skillVideoCard(k) {
  const v = videoFor(k, 'video');
  if (!v) return '';
  return `<button class="card" data-go="exp/${k}/video" style="width:100%;display:block;text-align:right;padding:14px;margin-top:10px;font-family:inherit;color:var(--ink);cursor:pointer">
    <div class="row" style="gap:9px;align-items:center">
      <span class="spk" style="width:34px;height:34px">${ico('play', 16)}</span>
      <div style="flex:1;min-width:0">
        <b style="font-size:13.5px">نظرة عامة على المهارة بالفيديو</b>
        <span class="kbd" style="display:block;margin-top:2px">${bdi(v.channel)} · ${vmmss(v.durationSec)}</span>
      </div>
      <span style="opacity:.6">${ico('chev', 15)}</span>
    </div>
  </button>`;
}
function screenSkillLessons(k) {
  const m = SKMETA[k];
  if (!m) return screenSkills();
  const list = skillLessonList(k), lv = skLvl(k), s = skStat(k);
  return `<div class="screen">
    <div class="between" style="margin-bottom:6px">
      <div class="row" style="gap:10px;align-items:center">
        <div><p class="h1" style="font-size:20px">${m.name}</p><div class="kbd">مستوى ${fmt(lv)} من ٥ · ${cnt(list.length, 'lesson')}</div></div>
      </div>
      <button class="spk" aria-label="رجوع" data-go="skills">${ico('chev', 18)}</button>
    </div>
    <p class="sub">${m.what}</p>
    ${typeof skillVideoCard === 'function' ? skillVideoCard(k) : ''}
    ${k === 'read' ? `<button class="btn primary full" style="margin-top:10px" data-go="genstory">${ico('book', 16)} قصة جديدة على مستواك</button><button class="btn full" style="margin-top:8px" data-go="speed">${ico('clock', 16)} اختبار سرعة القراءة</button>` : ''}
    ${k === 'speak' ? `<button class="btn primary full" style="margin-top:10px" data-go="talk">${ico('play', 16)} محادثة حرة A1 مع المدرّب</button>` : ''}
    <div class="lgrid">${list.map((l, i) => {
      const pg = l.prog || 0, done = !!l.done, part = !done && pg > 0;
      const state = done ? 'done' : part ? 'part' : 'new';
      const C = 2 * Math.PI * 15;
      return `<button class="lcard2 ${state}" data-sklesson="${k}:${l.id}">
      <span class="lring">
        <svg width="38" height="38" viewBox="0 0 38 38">
          <circle cx="19" cy="19" r="15" fill="none" stroke="var(--track)" stroke-width="3.5"/>
          <circle cx="19" cy="19" r="15" fill="none" stroke="${done ? '#2DE1A8' : 'url(#lgr' + i + ')'}" stroke-width="3.5" stroke-linecap="round"
            stroke-dasharray="${C}" stroke-dashoffset="${C - (C * (done ? 100 : pg)) / 100}" transform="rotate(-90 19 19)"/>
          <defs><linearGradient id="lgr${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B7CFF"/><stop offset="1" stop-color="#2DE1A8"/></linearGradient></defs>
        </svg>
        <span class="lnum">${done ? ico('check', 15) : part ? fmt(pg) + '٪' : ''}</span>
      </span>
      <span class="lnum2">${fmt(i + 1)}</span>
      <span class="lbody">
        <b class="lt">${bdi(l.title)}</b>
        ${l.what ? `<i class="lw" dir="auto">${bdi(l.what)}</i>` : ''}
        <span class="lmeta"><span class="kbd">${done ? 'خلصته · افتحه للمراجعة' : part ? 'بدأته · كمّله' : (l.sub || '')}</span><span class="lbar"><i style="width:${done ? 100 : pg}%"></i></span></span>
      </span>
      <span class="lchev2">${ico('chev', 15)}</span>
    </button>`;
    }).join('')}</div>
    ${s.n ? `<p class="kbd" style="text-align:center;margin-top:12px">تمرنت ${fmt(s.n)} مرة · دقة ${fmt(skAcc(k))}٪ · أحسن جولة ${fmt(s.best)}٪</p>` : ''}
  </div>`;
}

function lessonInfo(k, id) {
  if (k === 'grammar') {
    const L = gLesson(id);
    if (!L) return null;
    const st = gStat(id);
    return { title: L.title, tag: L.tag, stats: st.n ? `أحسن ${fmt(st.best)}٪` : 'أول مرة', count: 8, kind: 'grammar', ref: L };
  }
  const u = UNITS_N[+id];
  if (!u) return null;
  const c = contentOf(u);
  if (!c) return null;
  if (k === 'word') {
    const ws = unitWords(u);
    return { title: 'كلمات ' + u.title, tag: `${cnt(ws.length, 'word')} · وحدة ${fmt(u.n)}`, stats: `${fmt(unitStudied(u))}/${fmt(ws.length)}`, count: Math.min(8, ws.length), kind: 'word', ref: { u, ws } };
  }
  const sec = c[k];
  if (!sec || !sec.items || !sec.items.length) return null;
  return { title: sec.title ? `${sec.title} · ${u.title}` : u.title, tag: `وحدة ${fmt(u.n)} · ${fmt(sec.items.length)} تمارين`, stats: uState(u.id)[k] ? 'خلصته' : 'لسه', count: Math.min(8, sec.items.length), kind: k, ref: { u, sec, c } };
}

function screenSkillLesson(k, id) {
  const m = SKMETA[k];
  const info = (id === 'video') ? { title: 'شرح ' + (SKMETA[k] ? SKMETA[k].name : '') + ' بالفيديو', tag: 'فيديو قصير يشرح المهارة من الأول' } : lessonInfo(k, id);
  if (!info) return screenSkillLessons(k);
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-skgo="${k}">${ico('chev', 15)} ${m.name}</button>
      <span class="kbd">${info.stats}</span>
    </div>
    <div class="lhero">
      <span class="skico" style="width:46px;height:46px;border-radius:16px">${ico(m.ic, 22)}</span>
      <div class="big" style="margin-top:12px">${bdi(info.title)}</div>
      <div class="kbd" style="margin-top:6px">${bdi(info.tag)}</div>
    </div>
    <div class="lact">
      <button class="abtn primary" data-lfstart="${k}:${id}" style="flex:2">
        <span class="aic">${ico('play', 22)}</span>
        <span>ابدأ الدرس<small>شرح → تدريب → إنتاج</small></span>
      </button>
      <button class="abtn" data-explain="${k}:${id}">
        <span class="aic">${ico('book', 22)}</span>
        <span>الشرح<small>قراءة بس</small></span>
      </button>
    </div>
    <div class="row" style="gap:8px;margin-top:12px">
      <div class="card" style="padding:12px;flex:1;text-align:center"><b style="font-size:15px">${fmt(info.count || 0)}</b><div class="kbd">${k === 'grammar' ? 'سؤال' : 'تمرين'}</div></div>
      <div class="card" style="padding:12px;flex:1;text-align:center"><b style="font-size:15px">${info.stats}</b><div class="kbd">حالتك</div></div>
    </div>
    <div class="card" style="padding:14px;margin-top:12px">
      <b style="font-size:13px">الدرس ده فيه إيه</b>
      <p class="sub" style="margin-top:6px;line-height:1.9">${lessonPreview(k, info)}</p>
    </div>
  </div>`;
}

function lessonPreview(k, info) {
  const n = info.ref && info.ref.sec && info.ref.sec.items ? info.ref.sec.items.length : 0;
  const nPlural = (c) => (c === 1 ? 'جملة واحدة' : c === 2 ? 'جملتين' : `من ${fmt(c)} إلى ${fmt(c)} جمل`.replace(`من ${fmt(c)} إلى ${fmt(c)} `, `${fmt(c)} `));
  if (k === 'grammar') return `قاعدة «${info.ref.title}» — شرح مبسّط بالعربي وأمثلة، وبعدها سؤالين من القاعدة وجملة تكتبها بنفسك.`;
  if (k === 'word') return `${cnt(info.ref.ws.length, 'word')} من الوحدة: المعنى والنطق، وبعدها اختبار عليها.`;
  if (k === 'read') return `نص «${(info.ref.sec.title || 'قصير')}» + كلمات مساعدة، وبعده سؤالين فهم وإجابة قصيرة تكتبها بكلماتك.`;
  if (k === 'listen') return `${nPlural(n)} تسمعها: إملاء (تسمع الجملة وتكتبها)، وأسئلة فهم، ومحادثة قصيرة تسمعها وتجاوب عليها.`;
  if (k === 'write') return `${fmt(n)} تدريبات: ترتيب كلمات وتكميل جملة، وبعدها جملة كاملة تكتبها بنفسك.`;
  if (k === 'pron') return `${fmt(n)} أزواج من الأصوات المتشابهة مع تفسير الفرق، وبعدها تسجيل تقارنه بالنموذج.`;
  if (k === 'speak') { const w = n === 1 ? 'جملة نموذجية واحدة' : n === 2 ? 'جملتين نموذجيتين' : `${fmt(n)} جمل نموذجية`; return `${w} تقولها بنفسك، وبعدها موقف حقيقي تختار فيه ردودك.`; }
  return '';
}

/* ---------- الشرح ---------- */
/* ================= حكم على مستوى الكلمة، مش على الجملة ================= */
/* بيرجّع: ok (الجملة تتحسب صح) · wrong: [{got,want}] · close: غلطة واحدة بس */
function wjNorm(t) {
  return String(t == null ? '' : t).toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[.,!?؟،;:"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function wjTok(t) { const n = wjNorm(t); return n ? n.split(' ') : []; }
/* محاذاة بسيطة (LCS) بين كلماته والكلمات الصح */
function wjAlign(a, b) {
  const n = a.length, m = b.length;
  const dp = [];
  for (let i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = (a[i - 1] === b[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const pairs = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) { pairs.push([i - 1, j - 1, 'same']); i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) { pairs.push([i - 1, -1, 'extra']); i--; }
    else { pairs.push([-1, j - 1, 'missing']); j--; }
  }
  while (i > 0) { pairs.push([i - 1, -1, 'extra']); i--; }
  while (j > 0) { pairs.push([-1, j - 1, 'missing']); j--; }
  return pairs.reverse();
}
function wordJudge(typed, target) {
  const a = wjTok(typed), b = wjTok(target);
  if (!b.length) return { ok: false, wrong: [], close: false, emptyTarget: true };
  if (!a.length) return { ok: false, wrong: [], close: false };
  /* إجابة قصيرة (كلمة أو جملة ناقصة): نحكم على كلماته هو، والباقي من الصح مش غلطة */
  const setB = {};
  b.forEach((w) => { setB[w] = 1; });
  const notIn = a.filter((w) => !setB[w]);
  const matchedN = a.length - notIn.length;
  const levOk = notIn.length === 1 && (typeof lev1 === 'function') && b.some((w) => lev1(notIn[0], w));
  if (a.length <= b.length && notIn.length <= 1 && (matchedN >= 1 || levOk)) {
    const wrong = [];
    if (notIn.length === 1) {
      const bad = notIn[0];
      let want = '';
      for (let i = 0; i < b.length; i++) { if (typeof lev1 === 'function' && lev1(bad, b[i])) { want = b[i]; break; } }
      if (!want) { const at = a.indexOf(bad); if (b[at] && !setB[bad]) want = b[at]; }
      wrong.push({ got: bad, want: want });
    }
    return { ok: true, wrong: wrong, close: wrong.length > 0, same: a.length - notIn.length, total: b.length, subset: true };
  }
  const pairs = wjAlign(a, b);
  const same = pairs.filter((p) => p[2] === 'same');
  const extra = pairs.filter((p) => p[2] === 'extra').map((p) => a[p[0]]);
  const missing = pairs.filter((p) => p[2] === 'missing').map((p) => b[p[1]]);
  /* كلمة واحدة غلط: نعتبرها نفس الموضع ونسمّيها */
  const wrong = [];
  if (extra.length && missing.length) {
    const k = Math.min(extra.length, missing.length);
    for (let i = 0; i < k; i++) wrong.push({ got: extra[i], want: missing[i] });
    for (let i = k; i < extra.length; i++) wrong.push({ got: extra[i], want: '' });
    for (let i = k; i < missing.length; i++) wrong.push({ got: '', want: missing[i] });
  } else {
    extra.forEach((w) => wrong.push({ got: w, want: '' }));
    missing.forEach((w) => wrong.push({ got: '', want: w }));
  }
  const bad = wrong.length;
  const total = Math.max(a.length, b.length);
  /* مسافة حرف واحد بتحوّل «الغلط» لـ«قريبة» بدل ما يبقى غلط كامل */
  const oneLetter = wrong.length === 1 && wrong[0].got && wrong[0].want && (typeof lev1 === 'function') && lev1(wrong[0].got, wrong[0].want);
  const ok = bad === 0 || (bad === 1 && total >= 2) || oneLetter;
  return { ok: ok, wrong: wrong, close: bad > 0 && ok, oneLetter: !!oneLetter, same: same.length, total: total };
}
function wjLine(typed, target) {
  const r = wordJudge(typed, target);
  const w = r.wrong[0];
  let line = '';
  if (r.ok && r.close && w) {
    line = w.got && w.want ? ('انت غلطت في الكلمة دي: «' + w.got + '» — الصح «' + w.want + '»')
         : w.got ? ('في كلمة زيادة: «' + w.got + '»') : ('في كلمة ناقصة: «' + w.want + '»');
  } else if (!r.ok && r.wrong.length) {
    const subs = [], extra = [], missing = [];
    r.wrong.forEach((x) => {
      if (x.got && x.want && typeof lev1 === 'function' && lev1(x.got, x.want)) subs.push('«' + x.got + '» ← «' + x.want + '»');
      else { if (x.got) extra.push('«' + x.got + '»'); if (x.want) missing.push('«' + x.want + '»'); }
    });
    const parts = [];
    if (subs.length) parts.push(subs.slice(0, 3).join(' · '));
    if (extra.length) parts.push('مش من الإجابة: ' + extra.slice(0, 3).join(' · '));
    if (missing.length) parts.push('ناقص: ' + missing.slice(0, 3).join(' · '));
    line = parts.join(' — ');
  }
  return { judge: r, line: line };
}

/* ================= فيديو شرح المهارة ================= */
const VIDEOS = [{"topic":"present_simple","videoId":"rKeQ1wBKGUY","url":"https://www.youtube.com/watch?v=rKeQ1wBKGUY","title":"Present Simple|هتفهم لوحدك |زمن المضارع البسيط في حياتنا اليومية","channel":"Neat Schooling - مينا رشاد","durationSec":651,"lang":"ar-EG (عامية مصرية)","covers":"التكوين (I/you/we/they + verb، he/she/it + s)، النفي بـ don't/doesn't، السؤال بـ do/does، وكلمات دالة زى every day و usually، بأمثلة من الحياة اليومية.","whyBest":"10:51 بس، جوه المدى اللي بيتفرج عليه فعلًا، وبيغطى الموضوع كله مرة واحدة من غير حشو. أشهر بديل (دروس أونلاين) 18 دقيقة، فده أقرب لإنه يخلصه.","alternatives":[{"videoId":"rlbFDiuwlF0","url":"https://www.youtube.com/watch?v=rlbFDiuwlF0","title":"1- شرح زمن المضارع البسيط Present Simple","channel":"دروس أونلاين","durationSec":1092,"why":"الأشهر على يوتيوب (17 مليون مشاهدة) وشرحه مرتب، بس 18 دقيقة — خليه لو حب يتعمق بعد الأول."}]},{"topic":"past_simple","videoId":"5TjpEcrNbCc","url":"https://www.youtube.com/watch?v=5TjpEcrNbCc","title":"2- شرح زمن الماضي البسيط Past Simple Tense","channel":"دروس أونلاين","durationSec":581,"lang":"ar-EG (عامية مصرية)","covers":"التكوين بـ V2، الفرق بين المنتظم والشاذ، النفي والسؤال بـ did، واستخدامه مع تواريخ وأحداث خلصت.","whyBest":"9:41 — أطول شوية من نص المدى المثالي بس أشهر شرح مصري للماضي البسيط (11 مليون مشاهدة) وبيغطيه كامل بالعامية، ومفيش نسخة أقصر بنفس الوضوح.","alternatives":[{"videoId":"irmXvww2vR4","url":"https://www.youtube.com/watch?v=irmXvww2vR4","title":"زمن الماضي البسيط | أبسط شرح ممكن تشوفه في حياتك","channel":"Neat Schooling - مينا رشاد","durationSec":504,"why":"أقصر (8:24) وأحدث، مناسب كمراجعة سريعة بعد الأول."}]},{"topic":"present_continuous","videoId":"ssp4xahm824","url":"https://www.youtube.com/watch?v=ssp4xahm824","title":"المضارع المستمر في اللغة الانجليزية : أفضل شرح على النت","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":443,"lang":"ar-EG (عامية مصرية)","covers":"am/is/are + ing، متى نستخدمه (دلوقتي / خطة قريبة)، الفرق بينه وبين المضارع البسيط، والنفي والسؤال.","whyBest":"7:23 بالظبط جوه المدى، من القناة اللي هو ذكرها بنفسه، وبيركّز على الفرق مع المضارع البسيط وده أهم لبس عند A1.","alternatives":[{"videoId":"ZqQG54yds-Y","url":"https://www.youtube.com/watch?v=ZqQG54yds-Y","title":"4- شرح زمن المضارع المستمر","channel":"دروس أونلاين","durationSec":411,"why":"أقصر دقيقة (6:51) و6.8 مليون مشاهدة، بديل ممتاز لو مش حابب أسلوب إبراهيم عادل."}]},{"topic":"articles","videoId":"26qCP6YLfiA","url":"https://www.youtube.com/watch?v=26qCP6YLfiA","title":"a an the شرح ادوات التعريف في اللغة الانجليزية","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":683,"lang":"ar-EG (عامية مصرية)","covers":"a/an قبل الساكن والمتحرك، the للتعريف، وأمتى منستخدمش أداة خالص، بأمثلة من أفلام.","whyBest":"11:23 وبيغطى a/an/the كلهم مرة واحدة؛ الأشهر في الموضوع (7 مليون مشاهدة) ومن القناة اللي ذكرها. النسخة البديلة 10:40 تقريبًا نفس المستوى فالميزة هنا للشرح بالأفلام.","alternatives":[{"videoId":"8rrbrucTJHA","url":"https://www.youtube.com/watch?v=8rrbrucTJHA","title":"شرح ( a , an , the ) في اللغه الانجليزيه","channel":"دروس أونلاين","durationSec":640,"why":"أقصر بحوالي 40 ثانية و4 مليون مشاهدة، ونفس التغطية تقريبًا."}]},{"topic":"prepositions","videoId":"Q8gMUILX6xk","url":"https://www.youtube.com/watch?v=Q8gMUILX6xk","title":"شرح حروف الجر in - on - at في اللغه الانجليزيه","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":551,"lang":"ar-EG (عامية مصرية)","covers":"in/on/at للمكان والزمان مع بعض، بالقاعدة اللي بتفرق بينهم (المثلث) وأمثلة كتير.","whyBest":"9:11 وبيغطى المكان والزمان في فيديو واحد. فيديوهات تانية بتفصلهم على جزئين (English Start) فده بيوفر عليه فيديو كامل.","alternatives":[{"videoId":"hZqwXkFzEoI","url":"https://www.youtube.com/watch?v=hZqwXkFzEoI","title":"(29) شرح حروف الجر مع الوقت in-on-at","channel":"English Start","durationSec":647,"why":"تفصيل أدق للزمن بس 10:47 لوحده، وفيه فيديو تاني للمكان 9:53 — الاتنين مع بعض أطول من اللازم كبداية."},{"videoId":"A8Xy1QE1noo","url":"https://www.youtube.com/watch?v=A8Xy1QE1noo","title":"(30) شرح حروف الجر مع المكان in-on-at","channel":"English Start","durationSec":593,"why":"الجزء الخاص بالمكان، لو حب يتدرب على المكان لوحده."}]},{"topic":"questions","videoId":"kVO-Ky6ecbU","url":"https://www.youtube.com/watch?v=kVO-Ky6ecbU","title":"تكوين السؤال بأداة استفهام في اللغة الإنجليزية: شرح القواعد من الأفلام","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":713,"lang":"ar-EG (عامية مصرية)","covers":"أدوات الاستفهام (what/where/when/why/who/how) وترتيب السؤال، بأمثلة من أفلام.","whyBest":"11:53 جوه المدى، وبيغطى الأدوات وترتيب السؤال مع بعض. البديل المصري (مراد) 9:33 بس هو حلقة من كورس طويل مش فيديو مستقل.","alternatives":[{"videoId":"816gBTPveDQ","url":"https://www.youtube.com/watch?v=816gBTPveDQ","title":"كورس شامل من الصفر (الأسئلة) المستوى الأول","channel":"تعلم الانجليزية مع مراد","durationSec":573,"why":"أقصر (9:33) وبعامية مصرية، بس جوه سلسلة فمش بيقف لوحده."}]},{"topic":"pronouns","videoId":"2pRs3o-EDZs","url":"https://www.youtube.com/watch?v=2pRs3o-EDZs","title":"الضمائر في اللغة الانجليزية كورس تعلم اللغة الانجليزية من الصفر للمبتدئين","channel":"Taleek","durationSec":483,"lang":"ar (فصحى مبسطة)","covers":"ضمائر الفاعل (I/he/she/it/we/they) وضمائر المفعول، وإزاي الضمير بيحل محل الاسم في الجملة.","whyBest":"8:03 وبيغطى النوعين مع بعض بترتيب منطقي من الصفر؛ أقرب حاجة للمدى. البديل المصري 15:28 أطول بالضعف.","alternatives":[{"videoId":"ZQXvyWyKSe8","url":"https://www.youtube.com/watch?v=ZQXvyWyKSe8","title":"(3) شرح ضمائر الفاعل والمفعول","channel":"English Start","durationSec":928,"why":"أعمق (15:28) وبعامية مصرية، لكن أطول من إنه يبدأ بيه."}]},{"topic":"countable_uncountable","videoId":"nPy8H4ZLmCQ","url":"https://www.youtube.com/watch?v=nPy8H4ZLmCQ","title":"الاسم المعدود وغير المعدود في اللغة الإنجليزية - قواعد اللغة الإنجليزية من الأفلام 8","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":837,"lang":"ar-EG (عامية مصرية)","covers":"الفرق بين الاسم المعدود وغير المعدود، many/much/a few/a little، وإزاي تعرف الاسم من غير قاموس.","whyBest":"13:57 — فوق المدى المثالي بحوالي دقيقتين، بس هو أوضح شرح للموضوع من القناة اللي ذكرها (2.3 مليون مشاهدة) وكل البدائل أطول منه.","note":"13:57 — أطول من 12 دقيقة، فلو المنصة هتعرض مدة، اعرضها له بصراحة.","alternatives":[{"videoId":"McWWXw3tNts","url":"https://www.youtube.com/watch?v=McWWXw3tNts","title":"افضل درس لمعرفة المعدود وغير المعدود a little - a few - how much","channel":"تعلم الانجليزية مع مراد","durationSec":766,"why":"أقصر بدقيقة (12:46) وبعامية مصرية، بس بيركز على الكميات أكتر من فكرة المعدود نفسه."}]},{"topic":"comparatives","videoId":"LGhvfBpRIno","url":"https://www.youtube.com/watch?v=LGhvfBpRIno","title":"Comparative and Superlative - تعلم اللغة الانجليزية - المقارنة والتفضيل","channel":"EGL4Arab","durationSec":374,"lang":"ar (فصحى مبسطة)","covers":"المقارنة بين اتنين (bigger than) والتفضيل (the biggest)، وقواعد إضافة er/est و more/most، والصفات الشاذة.","whyBest":"6:14 — أقصر فيديو جوه المدى وبيغطى المقارنة والتفضيل مع بعض؛ البدائل المصرية المعروفة 16:30 و22:45 و29:24 كلها أطول بكتير.","alternatives":[{"videoId":"2oQg0PKAy2w","url":"https://www.youtube.com/watch?v=2oQg0PKAy2w","title":"صفات المقارنة والتفضيل في اللغة الانجليزية (أبسط شرح)","channel":"(افهم إنجليزي) Mr/Mohammed Adel","durationSec":505,"why":"8:25، بديل قريب لو أسلوب EGL4Arab مش عاجبه."},{"videoId":"Rs-UA2jOry0","url":"https://www.youtube.com/watch?v=Rs-UA2jOry0","title":"صفات المقارنه في اللغه الانجليزيه","channel":"دروس أونلاين","durationSec":990,"why":"الأشهر (3 مليون) بس 16:30 — أطول من إنه يكمله."}]},{"topic":"future_will_going_to","videoId":"PRp7qezu02A","url":"https://www.youtube.com/watch?v=PRp7qezu02A","title":"المستقبل البسيط و الفرق بين will going to","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":618,"lang":"ar-EG (عامية مصرية)","covers":"will للتوقع والقرار اللحظي، going to للخطة والقرار المسبق، والتكوين والنفي والسؤال.","whyBest":"10:18 جوه المدى وبيجاوب على السؤال اللي بيلخبط كل مبتدئ (إمتى will وإمتى going to). البديل المصري 10:56 قريب بس الفيديو ده أوضح في الفرق.","alternatives":[{"videoId":"TDh-m2xLyg8","url":"https://www.youtube.com/watch?v=TDh-m2xLyg8","title":"3- شرح زمن المستقبل البسيط","channel":"دروس أونلاين","durationSec":656,"why":"10:56 و5.2 مليون مشاهدة، بديل قوي جدًا لو مش حابب الأول."}]},{"topic":"reading","videoId":"rkN97LSQBaI","url":"https://www.youtube.com/watch?v=rkN97LSQBaI","title":"تعليم قراءة الكلمات الانجليزية: اعرف الحروف الانجليزية لكن ما اعرف اقرا؟","channel":"تايم لاين","durationSec":346,"lang":"ar (فصحى مبسطة، نبرة خليجية)","covers":"إزاي تحوّل الحروف لأصوات وتقرا كلمة كاملة: أصوات الحروف، الحروف اللي بتتجمع وتطلع صوت واحد (sh/ch/th)، وقراءة كلمات جديدة لوحده.","whyBest":"5:46 وبيحل المشكلة الحقيقية عند A1 بالظبط: عارف الحروف بس مش عارف يقرا كلمة. أقرب وأقصر حاجة لقيتها للمشكلة دي.","note":"مفيش فيديو مصري قصير مخصوص لقراءة نص A1؛ ده أقرب حاجة للمشكلة نفسها. لو حب حاجة مصرية، مراد 28:16 هو البديل الأشمل.","alternatives":[{"videoId":"34QcN87yyoU","url":"https://www.youtube.com/watch?v=34QcN87yyoU","title":"كيف تحسن القراءه في الانجليزي","channel":"Fahad Sal","durationSec":302,"why":"5:03 عن عادات القراءة والفهم (مش فك الحروف)، مناسب كخطوة تانية."},{"videoId":"6qpbmTiDN_g","url":"https://www.youtube.com/watch?v=6qpbmTiDN_g","title":"أتحداك إن لم تتقن القراءة و الكتابة في اللغة الإنجليزية","channel":"تعلم الانجليزية مع مراد","durationSec":1695,"why":"الأشمل (28:16، 3.4 مليون) بس طويل جدًا كبداية — يتحفظ لمرحلة لاحقة."}]},{"topic":"listening","videoId":"FoxJ1JzYnbs","url":"https://www.youtube.com/watch?v=FoxJ1JzYnbs","title":"كورس شامل لتحسين وتقوية مهارة الاستماع في اللغة الانجليزية من الصفر : الحلقة الأولى","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":666,"lang":"ar-EG (عامية مصرية)","covers":"إزاي تدرّب ودنك من الصفر: الاستماع للمقطع أكتر من مرة، الكتابة ورا اللي بتسمعه، وإزاي تعرف الكلمة اللي فاتتك.","whyBest":"11:06 جوه المدى، و9.4 مليون مشاهدة، ومن القناة اللي ذكرها. باقي النتائج كانت تدريبات استماع جاهزة مش شرح إزاي تدرّب.","alternatives":[{"videoId":"Rmj4MyphBqY","url":"https://www.youtube.com/watch?v=Rmj4MyphBqY","title":"كيف تطور الاستماع بسرعة خرافية؟","channel":"Mohamad l English","durationSec":633,"why":"10:33 بيدّي خطة تدريب مختلفة، بديل لو عايز طريقة تانية."}]},{"topic":"speaking","videoId":"0SpKTsZ5S4A","url":"https://www.youtube.com/watch?v=0SpKTsZ5S4A","title":"كيف تكون جمل صحيحة في الانجليزي في 35 دقيقة","channel":"دليلك للانجليزي","durationSec":2095,"lang":"ar-EG (عامية مصرية)","covers":"قاعدة ترتيب الجملة (فاعل + فعل + تكملة) وتدريب عليها، وبعدها جولات تدريب على تكوين جمل صح.","whyBest":"الفيديو 34:55 وده طويل عليه، بس عنده فصول واضحة: القاعدة من 01:27 لـ 12:08 بالظبط = 10:41 جوه المدى. فالجزء اللي يتشغّل جوه المنصة هو 87–728 ثانية.","note":"مفيش فيديو مصري قوي لتكوين الجملة أقصر من 12 دقيقة؛ عشان كده الفيديو الطويل متقطّع بفصل القاعدة 01:27–12:08.","alternatives":[{"videoId":"Oksxaf-72vU","url":"https://www.youtube.com/watch?v=Oksxaf-72vU","title":"(26) اسهل شرح لتكوين الجملة في اللغة الانجليزية","channel":"English Start","durationSec":1081,"why":"18:02 و1.85 مليون مشاهدة، بيشرح نفس المشكلة (عارف كلمات ومش قادر تكون جملة) بس أطول."},{"videoId":"sJL6O5p4ALE","url":"https://www.youtube.com/watch?v=sJL6O5p4ALE","title":"أسهل طريقة لتكوين جمل باللغة الإنجليزية (بدون تعقيد القواعد)","channel":"Miss Salma","durationSec":855,"why":"14:15، أقصر بديل لكن أقل مشاهدة (51 ألف)."}],"segmentStartSec":87,"segmentEndSec":728,"segmentLabel":"شرح القاعدة (01:27–12:08)"},{"topic":"pronunciation","videoId":"QnPo6gTOnpU","url":"https://www.youtube.com/watch?v=QnPo6gTOnpU","title":"نطق P و B و V و F و TH | الفرق بين الأصوات المتشابهة | الحلقة 3","channel":"TalklivoEnglish","durationSec":329,"lang":"ar-EG (عامية مصرية)","covers":"الأصوات اللي بيفضحوا المتكلم العربي: p/b (نَفَس ولا لأ)، v/f (اهتزاز ولا لأ)، وث/ذ (مكان اللسان بين السنان) — بالظبط th و p و v اللي طلبهم.","whyBest":"5:29 وبيغطى التلاتة (th + p + v) في فيديو واحد، وبعامية مصرية، وبأمثلة زي pen/ben و very/ferry. مفيش فيديو تاني لقيت فيه التلاتة مع بعض بالمصري.","note":"الفيديو الأساسي لقناة جديدة (77 مشاهدة وقت الفحص)، فالجودة مش متأكدة من أرقام؛ لو مش عاجبه أسلوبه، البديل الأول (متعة التعليم) مثبت وأشهر.","alternatives":[{"videoId":"lx3AieWfHxI","url":"https://www.youtube.com/watch?v=lx3AieWfHxI","title":"كيفية نطق kh - gh - th | صوتيات الجزء 2","channel":"متعة التعليم","durationSec":816,"why":"13:36 و1.08 مليون مشاهدة، بيغطى th بالتفصيل بالعامية المصرية — أقوى مرجع لو عايز يتعمق في th بس."},{"videoId":"DQozvD3scSs","url":"https://www.youtube.com/watch?v=DQozvD3scSs","title":"الفرق بين b و p النطق الصحيح","channel":"ZAmericanEnglish (إبراهيم عادل)","durationSec":358,"why":"5:58 من القناة اللي ذكرها، بيغطى p/b بس."}]}];

function vTopicFor(k, id) {
  if (id === 'video') {
    if (k === 'read') return 'reading';
    if (k === 'listen') return 'listening';
    if (k === 'speak') return 'speaking';
    if (k === 'pron') return 'pronunciation';
    return null;
  }
  if (k !== 'grammar') return null;
  const MAP = {
    'present-simple': 'present_simple',
    'past-simple': 'past_simple',
    'present-continuous': 'present_continuous',
    'articles': 'articles',
    'prepositions-time': 'prepositions',
    'questions': 'questions',
    'pronouns': 'pronouns',
    'countable': 'countable_uncountable',
    'comparatives': 'comparatives',
    'future-will': 'future_will_going_to',
    'future-going-to': 'future_will_going_to'
  };
  return MAP[String(id || '')] || null;
}
function videoFor(k, id) {
  const t = vTopicFor(k, id);
  if (!t || typeof VIDEOS === 'undefined') return null;
  for (let i = 0; i < VIDEOS.length; i++) if (VIDEOS[i].topic === t) return VIDEOS[i];
  return null;
}
function vmmss(sec) {
  const m = Math.floor((sec || 0) / 60), x = Math.floor((sec || 0) % 60);
  return fmt(m) + ':' + (x < 10 ? '٠' + fmt(x) : fmt(x));
}
/* ================= إعدادات مصدر الفيديو ================= */
/* Bunny Stream: مفيش مفتاح في الواجهة — التشغيل محكوم بالدومين من لوحة Bunny. */
/* عشان تشغّله: املا libraryId و hostname (البول زون) من لوحة Bunny. */
const BUNNY = { libraryId: '', hostname: '' };
function bunnyReady() { return !!(BUNNY.libraryId && BUNNY.hostname); }
function ytIdFrom(url) {
  const u = String(url || '').trim();
  let m = u.match(/(?:youtu\.be\/|v=)([A-Za-z0-9_-]{6,})/);
  if (m) return m[1];
  m = u.match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : '';
}
function bunnyIdFrom(url) {
  const u = String(url || '').trim();
  let m = u.match(/b-cdn\.net\/([A-Za-z0-9-]{8,})\//);
  if (m) return m[1];
  m = u.match(/iframe\.mediadelivery\.net\/embed\/[^/]+\/([A-Za-z0-9-]{8,})/);
  return m ? m[1] : '';
}
/* فيديوهاته هو (تضاف من لوحة التحكم) — بنفس ترتيب الأولوية على الفيديو الافتراضي */
function customVideo(k, id) {
  const list = (S && S.vids) ? S.vids : [];
  const key = k + ':' + id;
  for (let i = 0; i < list.length; i++) if (list[i] && list[i].key === key) return list[i];
  return null;
}
function videoForLesson(k, id) {
  const c = customVideo(k, id);
  if (c) return { source: c.source, videoId: c.videoId, url: c.url, title: c.title || '', channel: 'فيديو المنصة', durationSec: 0 };
  return videoFor(k, id);
}

function videoPlayer(v) {
  if (!v) return '';
  const isBunny = v.source === 'bunny';
  if (isBunny && !bunnyReady()) {
    return `<div class="vfall">فيديو المنصة لسه مش متظبط — محتاج Library ID واسم المضيف من حساب Bunny. لحد ساعتها الفيديوهات بتشتغل من يوتيوب.</div>`;
  }
  if (isBunny) {
    const base = 'https://' + BUNNY.hostname + '/' + v.videoId;
    const app = base + '/play_720p.mp4';
    return `<button class="vwrap vposter" data-vplay="bunny" data-vsrc="${app}" data-vkind="video" aria-label="شغّل الفيديو">
      <img src="${base}/thumbnail.jpg" alt="" loading="lazy">
      <span class="vplay"><i>${ico('play', 24)}</i></span>
    </button>
    <p class="vmeta">${bdi(v.title || '')}</p>
    <a class="btn ghost full" style="margin-top:8px;padding:11px" href="${app}" target="_blank" rel="noopener">افتح الفيديو في تاب جديد</a>`;
  }
  const seg = (v.segmentStartSec != null) ? '&start=' + v.segmentStartSec + (v.segmentEndSec != null ? '&end=' + v.segmentEndSec : '') : '';
  const src = 'https://www.youtube-nocookie.com/embed/' + v.videoId + '?autoplay=1&rel=0&modestbranding=1&playsinline=1' + seg;
  const poster = 'https://i.ytimg.com/vi/' + v.videoId + '/hqdefault.jpg';
  const app = 'https://youtu.be/' + v.videoId + (v.segmentStartSec != null ? ('?t=' + v.segmentStartSec) : '');
  return `<button class="vwrap vposter" data-vplay="yt" data-vsrc="${src}" data-vkind="iframe" aria-label="شغّل الفيديو">
      <img src="${poster}" alt="" loading="lazy">
      <span class="vplay"><i>${ico('play', 24)}</i></span>
    </button>
    <p class="vmeta"><span dir="auto">${v.channel}</span>${v.durationSec ? ' · ' + vmmss(v.durationSec) : ''}${v.segmentStartSec != null ? `<span class="vseg">من ${vmmss(v.segmentStartSec)} لـ ${vmmss(v.segmentEndSec || v.durationSec)}</span>` : ''}</p>
    <a class="btn primary full" style="margin-top:10px;padding:15px" href="${app}" target="_blank" rel="noopener">${ico('play', 16)} شغّل الفيديو في تطبيق يوتيوب</a>
    <p class="kbd" style="margin-top:8px;line-height:1.8">لو الفيديو وقف أو طلب تسجيل دخول، ده من يوتيوب نفسه — الزر اللي فوق بيفتحه في تطبيق يوتيوب على طول.</p>`;
}
function videoPlayInline(btn) {
  if (!btn || btn.dataset.played) return;
  btn.dataset.played = '1';
  const src = btn.getAttribute('data-vsrc') || '';
  const kind = btn.getAttribute('data-vkind') || 'iframe';
  const wrap = document.createElement('div');
  wrap.className = 'vwrap';
  if (kind === 'video') {
    wrap.innerHTML = '<video class="vframe" src="' + src + '" controls playsinline preload="metadata" style="background:#0B0F1A"></video>';
  } else {
    wrap.innerHTML = '<iframe class="vframe" src="' + src + '" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
  }
  btn.parentNode.replaceChild(wrap, btn);
}
function screenSkillExplain(k, id) {
  const m = SKMETA[k];
  const info = (id === 'video') ? { title: 'شرح ' + (m ? m.name : '') + ' بالفيديو', tag: 'فيديو قصير يشرح المهارة من الأول' } : lessonInfo(k, id);
  if (!info) return screenSkillLessons(k);
  const v = videoForLesson(k, id);
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" ${id === 'video' ? `data-go="skill/${k}"` : `data-sklesson="${k}:${id}"`}>${ico('chev', 15)} رجوع</button>
      <span class="kbd">شرح بالفيديو</span>
    </div>
    <p class="h1" style="font-size:20px">${bdi(info.title)}</p>
    <div class="kbd" style="margin-top:4px">${bdi(info.tag)}</div>
    ${v ? videoPlayer(v) : `<div class="vfall">مفيش فيديو شرح للدرس ده — ابدأ التدريب على طول. من ١٤ موضوع عندنا فيديو، وده مش واحد منهم.</div>`}
    <div class="card" style="padding:14px;margin-top:12px">
      <b style="font-size:13px">بعد الفيديو</b>
      <p class="kbd" style="margin-top:5px;line-height:1.8">${bdi(v ? 'شوف الفيديو للآخر، وبعدها ابدأ التدريب على المهارة نفسها — أسئلة الفيديو جاية في التحديث اللي بعده.' : 'ابدأ التدريب على المهارة نفسها.')}</p>
    </div>
    <button class="btn primary full" style="margin-top:14px;padding:17px" ${id === 'video' ? `data-go="skill/${k}"` : `data-testme="${k}:${id}"`}>${ico('bolt', 17)} ابدأ التدريب</button>
  </div>`;
}

function writtenOf(k, info) {
  try {
    if (k === 'grammar' && info.ref && info.ref.explain) return info.ref.explain.join(' ');
    if (k === 'word' && info.ref && info.ref.ws) return info.ref.ws.slice(0, 4).map((w) => w.en + ' = ' + w.ar).join(' · ');
    const sec = info.ref && info.ref.sec;
    if (sec && sec.text) return String(sec.text).slice(0, 300);
    if (sec && sec.title) return sec.title;
  } catch (e) {}
  return '';
}
function explainBody(k, info) {
  if (k === 'grammar') {
    const L = info.ref;
    return `<div class="card" style="padding:16px;margin-top:12px">
      ${L.explain.map((line) => `<p class="sub" style="margin-top:${line === L.explain[0] ? '0' : '10px'};line-height:1.95" dir="auto">${bdi(line)}</p>`).join('')}
      ${L.table ? `<div style="margin-top:12px">${L.table}</div>` : ''}
    </div>`;
  }
  if (k === 'word') {
    const ws = info.ref.ws;
    return `<div class="card" style="padding:8px;margin-top:12px">
      ${ws.map((w) => `<div class="wline">
        <div style="min-width:0">
          <div class="en" style="font-size:16px;font-weight:800">${w.en}</div>
          <div style="font-size:12.5px;font-weight:700;color:var(--ink2);margin-top:2px">${w.ar}</div>
          ${w.pr ? `<div style="font-size:11px;color:var(--muted);margin-top:3px">${w.pr}</div>` : ''}
        </div>
        <button class="spk" data-say="${w.en}" style="width:34px;height:34px">${ico('vol', 16)}</button>
      </div>`).join('')}
    </div>`;
  }
  const sec = info.ref.sec;
  if (k === 'read') {
    return `<div class="card" style="padding:16px;margin-top:12px">
      <b style="font-size:13px">${sec.title || 'النص'}</b>
      <p class="ptext" style="margin-top:10px;line-height:2.1">${sec.text}</p>
      ${sec.gloss && sec.gloss.length ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:12px">${sec.gloss.map(([en, ar]) => `<span class="chip" style="font-size:11.5px"><b class="en">${en}</b> · ${ar}</span>`).join('')}</div>` : ''}
    </div>`;
  }
  if (k === 'listen') {
    return `<div class="card" style="padding:16px;margin-top:12px">
      <b style="font-size:13px">الجمل اللي هتسمعها</b>
      ${sec.items.map((it) => `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line2)">
        <div class="row" style="gap:9px;align-items:center;justify-content:space-between">
          <span class="en" style="font-size:14.5px;font-weight:800">${it.say}</span>
          <button class="spk" data-say="${it.say}" style="width:32px;height:32px">${ico('vol', 15)}</button>
        </div>
        <div class="kbd" style="margin-top:6px">${bdi(it.why || '')}</div>
      </div>`).join('')}
    </div>`;
  }
  if (k === 'write') {
    return `<div class="card" style="padding:16px;margin-top:12px">
      <b style="font-size:13px">نماذج الجمل</b>
      ${sec.items.map((it) => `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line2)">
        <div style="font-size:12.5px;font-weight:700;color:var(--ink2)">${it.ar}</div>
        <div class="en" style="font-size:14.5px;font-weight:800;margin-top:5px">${it.a}</div>
      </div>`).join('')}
    </div>`;
  }
  if (k === 'pron') {
    return `<div class="card" style="padding:16px;margin-top:12px">
      <b style="font-size:13px">الفرق في النطق</b>
      ${sec.items.map((it) => `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line2)">
        <div class="row" style="gap:7px;flex-wrap:wrap">${it.opts.map((o) => `<button class="chip en" data-say="${o}" style="font-size:12px">${o} ${ico('vol', 12)}</button>`).join('')}</div>
        <div class="kbd" style="margin-top:7px;line-height:1.85">${it.tip}</div>
      </div>`).join('')}
    </div>`;
  }
  if (k === 'speak') {
    return `<div class="card" style="padding:16px;margin-top:12px">
      <b style="font-size:13px">المواقف والجمل النموذجية</b>
      ${sec.items.map((it) => `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line2)">
        <div style="font-size:12.5px;font-weight:700;color:var(--ink2)">${it.q}</div>
        <div class="row" style="gap:9px;align-items:center;justify-content:space-between;margin-top:6px">
          <span class="en" style="font-size:14.5px;font-weight:800">${it.model}</span>
          <button class="spk" data-say="${it.model}" style="width:32px;height:32px">${ico('vol', 15)}</button>
        </div>
        <div class="kbd" style="margin-top:6px">${it.ar || ''}${it.tip ? ' · ' + it.tip : ''}</div>
      </div>`).join('')}
    </div>`;
  }
  return '';
}

/* ---------- اختبرني ---------- */
function startSkillTest(k, id) {
  if (k === 'grammar') return startLesson(id);
  startUnitDrill(k, +id);
}
/* ================= شرح الدروس (دليل الدرس) =================
   مبني على نمط المنصات العالمية:
   هدف الدرس ← سؤال تشخيصي ← أجزاء صغيرة كل واحد بفكرة وأمثلة بسبب الاستخدام
   ← جدول تصريف/إملاء ← micro-check بعد كل جزء ← الأخطاء الشائعة ← المقارنة
   ← ملاحظة نطق/كتابة ← اختبرني
*/

const GUIDE = {
  'present-simple': {
    goal: 'في آخر الدرس ده هتقدر تحكي عن يومك وروتينك وحقائق ثابتة بجمل صح، وتسأل حد عن روتينه، وتنفي الجملة صح.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.', qen: 'She ___ in a bank.',
      opts: ['work', 'works'],
      a: 1,
      why: 'مع she الفعل بياخد s، فالصح works. لو اخترت غلط مش مشكلة، ده اللي الدرس ده هيثبته.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: [
          'لما الكلام عن حاجة بتتكرر: عادة، روتين، حاجة بتحصل كل يوم أو كل أسبوع.',
          'وكمان للحقائق الثابتة اللي مش بتتغير، زي حقائق علمية أو معلومات دائمة عن حد.',
        ],
        ex: [
          { en: 'I drink coffee every morning.', ar: 'أنا بشرب قهوة كل صباح.', why: 'عادة متكررة' },
          { en: 'My father works in a hospital.', ar: 'أبويا بيشتغل في مستشفى.', why: 'معلومة دائمة عن شخص' },
          { en: 'Water boils at 100 degrees.', ar: 'الماء بيغلي عند ١٠٠ درجة.', why: 'حقيقة علمية' },
        ],
        check: {
          q: 'جملة عن عادة بتحصل كل يوم. تختار إيه؟', qen: 'She ___ to school by bus.',
          opts: ['goes', 'is going'],
          a: 0,
          why: 'العادة المتكررة بنقولها بالمضارع البسيط، مش المستمر.',
        },
      },
      {
        h: 'الشكل: الفعل بياخد s مع he / she / it',
        body: [
          'كل الفاعلين بياخدوا الفعل زي ما هو، ما عدا he و she و it، دول بس اللي بيزودوا s.',
          'يعني الـ s مش بتتزود مع I ولا you ولا we ولا they.',
        ],
        table: {
          head: ['الفاعل', 'الفعل', 'مثال'],
          rows: [
            ['I / you / we / they', 'زي ما هو', 'They play football.'],
            ['he / she / it', '+ s', 'She plays football.'],
          ],
        },
        ex: [
          { en: 'I work in Cairo.', ar: 'أنا بشتغل في القاهرة.' },
          { en: 'He works in Cairo.', ar: 'هو بيشتغل في القاهرة.', why: 'he خدت s' },
        ],
        check: {
          q: 'اختار شكل الفعل الصح.', qen: 'My sister ___ English very well.',
          opts: ['speak', 'speaks'],
          a: 1,
          why: 'my sister = she، فلازم s.',
        },
      },
      {
        h: 'الإملاء: إزاي نزود الـ s صح',
        body: [
          'القاعدة دي بتوقع الناس في الكتابة أكتر من الكلام، فخد بالك منها مرة واحدة وخلاص.',
        ],
        table: {
          head: ['نهاية الفعل', 'إيه بيحصل', 'أمثلة'],
          rows: [
            ['أغلب الأفعال', '+ s', 'work → works · play → plays'],
            ['s / sh / ch / x / o', '+ es', 'miss → misses · watch → watches · go → goes'],
            ['حرف ساكن + y', 'الـ y تتحول i + es', 'study → studies · carry → carries'],
            ['حرف متحرك + y', '+ s بس', 'play → plays · buy → buys'],
          ],
        },
        ex: [
          { en: 'She studies at night.', ar: 'هي بتدرس بالليل.', why: 'study نهايتها ساكن + y' },
          { en: 'He goes to the gym.', ar: 'هو بيروح الجيم.', why: 'go نهايتها o، فبنزود es' },
        ],
        check: {
          q: 'الفعل هو finish. اختار الشكل الصح.', qen: 'He ___ his homework after dinner.',
          opts: ['finishs', 'finishes'],
          a: 1,
          why: 'finish نهايتها sh، فبنزود es.',
        },
      },
      {
        h: 'النفي: don\'t و doesn\'t',
        body: [
          'مع I و you و we و they بنقول don\'t + الفعل الأصلي.',
          'مع he و she و it بنقول doesn\'t + الفعل الأصلي، والـ s بتتشال من الفعل لأنها اتحركت جوّه doesn\'t.',
        ],
        ex: [
          { en: "I don't eat meat.", ar: 'أنا مش باكل لحمة.' },
          { en: "She doesn't eat meat.", ar: 'هي مش بتاكل لحمة.', why: 'الـ s دخلت في doesn\'t، فالفعل رجع أصلي' },
        ],
        check: {
          q: 'اختار النفي الصح.', qen: 'He ___ like fish.',
          opts: ["don't", "doesn't"],
          a: 1,
          why: 'مع he بنستخدم doesn\'t.',
        },
      },
      {
        h: 'السؤال: Do و Does',
        body: [
          'السؤال بيبدأ بـ Do أو Does، وبعده الفاعل، وبعده الفعل الأصلي.',
          'بعد does الفعل بيرجع لأصله، مش بياخد s.',
        ],
        ex: [
          { en: 'Do you work here?', ar: 'أنت بتشتغل هنا؟' },
          { en: 'Does she work here?', ar: 'هي بتشتغل هنا؟', why: 'does بدأت السؤال، فالفعل رجع work' },
        ],
        check: {
          q: 'اختار بداية السؤال الصح.', qen: '___ your brother play football?',
          opts: ['Do', 'Does'],
          a: 1,
          why: 'your brother = he، فبنبدأ بـ Does.',
        },
      },
    ],
    errors: [
      { bad: 'She work in a bank.', good: 'She works in a bank.', why: 'he / she / it لازم ياخدوا s.' },
      { bad: "He doesn't works.", good: "He doesn't work.", why: 'الـ s بتدخل في doesn\'t، والفعل بيرجع أصلي.' },
      { bad: 'Does she works here?', good: 'Does she work here?', why: 'بعد does الفعل أصلي دايمًا.' },
      { bad: 'I am work every day.', good: 'I work every day.', why: 'الفعل العادي مش بياخد am / is / are.' },
    ],
    contrast: {
      title: 'المضارع البسيط ولا المستمر؟',
      text: 'البسيط للعادة والحقيقة الثابتة، والمستمر للحاجة اللي بتحصل دلوقتي أو حاجة مؤقتة.',
      ex: [
        { en: 'I work in a bank.', ar: 'بشتغل في بنك، دي شغلتي بشكل ثابت.' },
        { en: "I'm working from home this week.", ar: 'بشتغل من البيت الأسبوع ده بس، مؤقت.' },
      ],
    },
    note: 'في النطق، الـ s الأخيرة بتتنطق /s/ زي works، أو /z/ زي plays، أو /ɪz/ زي watches. مش محتاج تحفظها دلوقتي، بس اسمع الأمثلة كتير وهتلاحظها لوحدك.',
  },

  'present-continuous': {
    goal: 'في آخر الدرس ده هتقدر توصف اللي بيحصل دلوقتي، وتفرّق بينه وبين روتينك اليومي.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.', qen: 'Look! The baby ___.',
      opts: ['sleeps', 'is sleeping'],
      a: 1,
      why: 'كلمة Look معناها دلوقتي، فالمستمر هو الصح.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: [
          'لحاجة بتحصل في اللحظة اللي بتتكلم فيها.',
          'وكمان لحاجة مؤقتة بتحصل الفترة دي مش بشكل دائم.',
        ],
        ex: [
          { en: 'I am studying now.', ar: 'أنا بدرس دلوقتي.', why: 'دلوقتي' },
          { en: 'She is living in Cairo this year.', ar: 'هي عايشة في القاهرة السنة دي.', why: 'مؤقت' },
        ],
        check: {
          q: 'جملة عن حاجة بتحصل في اللحظة دي.', qen: 'Listen! Someone ___ at the door.',
          opts: ['knocks', 'is knocking'],
          a: 1,
          why: 'Listen معناها دلوقتي، فبنستخدم المستمر.',
        },
      },
      {
        h: 'الشكل: am / is / are + الفعل + ing',
        body: ['اختار be الصح حسب الفاعل، وبعدها الفعل + ing.'],
        table: {
          head: ['الفاعل', 'be', 'مثال'],
          rows: [
            ['I', 'am', 'I am working.'],
            ['he / she / it', 'is', 'She is working.'],
            ['you / we / they', 'are', 'They are working.'],
          ],
        },
        ex: [
          { en: 'He is playing now.', ar: 'هو بيلعب دلوقتي.' },
          { en: 'We are watching a film.', ar: 'إحنا بنتفرج على فيلم.' },
        ],
        check: {
          q: 'اختار be الصح.', qen: 'They ___ waiting outside.',
          opts: ['is', 'are'],
          a: 1,
          why: 'they بياخدوا are.',
        },
      },
      {
        h: 'إملاء الـ ing',
        body: ['قواعد بسيطة بتفرق في الكتابة.'],
        table: {
          head: ['نهاية الفعل', 'إيه بيحصل', 'أمثلة'],
          rows: [
            ['أغلب الأفعال', '+ ing', 'work → working · play → playing'],
            ['فعل ينتهي بـ e', 'بنشيل الـ e', 'write → writing · make → making'],
            ['ساكن + متحرك + ساكن', 'بنضاعف الحرف الأخير', 'run → running · sit → sitting'],
          ],
        },
        ex: [
          { en: 'She is writing an email.', ar: 'هي بتكتب إيميل.', why: 'write شيلنا الـ e' },
          { en: 'He is running fast.', ar: 'هو بيجري بسرعة.', why: 'run ضاعفنا الـ n' },
        ],
        check: {
          q: 'الفعل هو take. اختار الشكل الصح.', qen: 'He is ___ a shower.',
          opts: ['takeing', 'taking'],
          a: 1,
          why: 'take نهايتها e، فبنشيلها ونزود ing.',
        },
      },
      {
        h: 'النفي والسؤال',
        body: [
          'النفي: بنحط not بعد be. I am not working.',
          'السؤال: بنقدّم be قبل الفاعل. Are you working?',
        ],
        ex: [
          { en: "She isn't working today.", ar: 'هي مش بتشتغل النهاردة.' },
          { en: 'Are they coming?', ar: 'هما جايين؟' },
        ],
        check: {
          q: 'اختار بداية السؤال الصح.', qen: '___ you listening to me?',
          opts: ['Do', 'Are'],
          a: 1,
          why: 'المستمر بيسأل بـ be، فبنقول Are you listening.',
        },
      },
    ],
    errors: [
      { bad: 'She is work now.', good: 'She is working now.', why: 'بعد be لازم الفعل + ing.' },
      { bad: 'I working now.', good: 'I am working now.', why: 'نسيت be، والفعل لوحده مش كفاية.' },
      { bad: 'He is knowing the answer.', good: 'He knows the answer.', why: 'أفعال زي know و like و want مش بتستخدم مع المستمر.' },
      { bad: 'They is playing.', good: 'They are playing.', why: 'they بياخدوا are.' },
    ],
    contrast: {
      title: 'البسيط ولا المستمر؟',
      text: 'البسيط للعادة، والمستمر للحظة أو للفترة المؤقتة.',
      ex: [
        { en: 'I usually walk to work.', ar: 'عادة، بمشي للشغل.' },
        { en: "I'm walking to work today.", ar: 'النهاردة بس، مؤقت.' },
      ],
    },
    note: 'في الكلام السريع، am / is / are بيتقروا مختصرين: I\'m working، she\'s working، they\'re working. اسمعهم كتير وهتستخدمهم طبيعي.',
  },
};


let GSTEP = null;

/* ---------- رسومات توضيحية (SVG داخلي، بدون ملفات خارجية) ---------- */
function svgTime(mode) {
  const W = 320, H = 86, y = 44, x0 = 18, x1 = W - 18;
  const at = (p) => x0 + (x1 - x0) * p;
  const dot = (p, c, r) => `<circle cx="${at(p)}" cy="${y}" r="${r || 6}" fill="${c}"/>`;
  const star = (p) => `<circle cx="${at(p)}" cy="${y}" r="10" fill="none" stroke="var(--violet)" stroke-width="2.5"/>${dot(p, 'var(--violet)', 5)}`;
  let art = '';
  if (mode === 'habit') {
    art = [0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92].map((p) => dot(p, 'var(--mint)', 4.5)).join('');
  } else if (mode === 'now') {
    art = star(0.5) + dot(0.2, 'var(--track2)', 4) + dot(0.8, 'var(--track2)', 4);
  } else if (mode === 'past') {
    art = star(0.22) + dot(0.5, 'var(--track2)', 4) + dot(0.8, 'var(--track2)', 4);
  } else if (mode === 'pastbar') {
    art = `<rect x="${at(0.1)}" y="${y - 4}" width="${at(0.4) - at(0.1)}" height="8" rx="4" fill="var(--tint-violet)"/>` + star(0.32) + dot(0.62, 'var(--track2)', 4);
  } else if (mode === 'result') {
    art = star(0.16) + `<path d="M${at(0.2)} ${y} L${at(0.46)} ${y}" stroke="var(--mint)" stroke-width="2" stroke-dasharray="4 4"/><path d="M${at(0.44)} ${y - 5} l7 5 -7 5z" fill="var(--mint)"/>` + dot(0.5, 'var(--mint)', 5.5) + dot(0.82, 'var(--track2)', 4);
  } else if (mode === 'future') {
    art = star(0.82) + dot(0.2, 'var(--track2)', 4) + dot(0.5, 'var(--track2)', 4);
  } else if (mode === 'plan') {
    art = `<path d="M${at(0.5)} ${y - 12} L${at(0.84)} ${y - 12}" stroke="var(--amber)" stroke-width="2" stroke-dasharray="4 4"/>` + star(0.84) + dot(0.5, 'var(--amber)', 5.5);
  }
  const lbl = (p, t) => `<text x="${at(p)}" y="${H - 8}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--muted)" font-family="Tajawal,system-ui,sans-serif">${t}</text>`;
  return `<div class="gviz" dir="ltr"><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img">
    <line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="var(--track2)" stroke-width="2" stroke-linecap="round"/>
    ${art}
    ${lbl(0.08, 'الماضي')}${lbl(0.5, 'دلوقتي')}${lbl(0.92, 'المستقبل')}
  </svg></div>`;
}

function gGuide(id) { return GUIDE[id] || null; }

function gGuideTable(t) {
  if (!t) return '';
  return `<table class="gtab"><thead><tr>${t.head.map((h, i) => `<th class="${i === 0 ? '' : 'ltr'}">${h}</th>`).join('')}</tr></thead><tbody>
    ${t.rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i === 0 ? '' : 'ltr'}">${c}</td>`).join('')}</tr>`).join('')}
  </tbody></table>`;
}

function gGuideCheck(c, i, gate) {
  if (!c) return '';
  return `<div class="gchk" data-mcard="${i}" data-mgate="${gate ? 1 : 0}" data-mwhy="${c.why.replace(/"/g, '&quot;')}">
    <div class="gq">${c.q}</div>
    ${c.qen ? `<div class="gqen">${c.qen}</div>` : ''}
    <div class="gopts">${c.opts.map((o, j) => `<button class="gopt ltr" data-mcheck="${i}:${j}" data-mok="${j === c.a ? 1 : 0}">${o}</button>`).join('')}</div>
    <div class="gres" hidden></div>
  </div>`;
}

function gGuidePart(p, i) {
  return `<div class="gcard gpart">
    <div class="gph"><span class="gnum">${fmt(i + 1)}</span><b>${p.h}</b></div>
    ${p.visual || ''}
    ${(p.body || []).map((l) => `<p class="gp">${l}</p>`).join('')}
    ${gGuideTable(p.table)}
    ${(p.ex || []).map((x) => `<div class="gex">
      <div class="e"><span>${x.en}</span><button class="spk" aria-label="اسمع المثال" data-say="${x.en.replace(/"/g, '&quot;')}" style="width:30px;height:30px">${ico('vol', 14)}</button></div>
      <div class="a">${x.ar}</div>
      ${x.why ? `<span class="w">${bdi(x.why)}</span>` : ''}
    </div>`).join('')}
    ${gGuideCheck(p.check, i, 1)}
  </div>`;
}


/* يقسم السطر لأجزاء عربي/إنجليزي ويلف الإنجليزي في span LTR عشان الترتيب مايتلخبطش */
function mixDir(t) {
  const parts = String(t == null ? '' : t).split(/([A-Za-z][A-Za-z0-9''’\-\s.,!?;:"()/]*)/g);
  return parts.map((x) => (/[A-Za-z]/.test(x) ? `<span dir="ltr" style="unicode-bidi:isolate">${x}</span>` : x)).join('');
}
function gGuidePages(G) {
  const pages = [{ t: 'goal' }, { t: 'diag' }];
  G.parts.forEach((p) => pages.push({ t: 'part', p: p }));
  pages.push({ t: 'end' });
  return pages;
}

function gGuideStepHead(k, id, i, total) {
  return `<div class="gstepbar">
    <button class="backbtn" aria-label="الخطوة السابقة" data-gstep="prev" ${i === 0 ? 'disabled' : ''}>${ico('chev', 15)}</button>
    <div class="gsteps"><i style="width:${Math.round(((i + 1) / total) * 100)}%"></i></div>
    <span class="kbd" style="min-width:56px;text-align:left">${fmt(i + 1)} من ${fmt(total)}</span>
  </div>`;
}

function screenGuideLesson(k, id, info) {
  const G = gGuideFor(k, id);
  if (!GSTEP || GSTEP.k !== k || GSTEP.id !== id) GSTEP = { k: k, id: id, i: 0 };
  const pages = gGuidePages(G);
  const i = Math.max(0, Math.min(GSTEP.i, pages.length - 1));
  const pg = pages[i];
  const last = i === pages.length - 1;
  let body = '';

  if (pg.t === 'goal') {
    body = `<div class="gopen">
        <div class="gopenico">${ico(SKMETA[k] ? SKMETA[k].ic : 'target', 30)}</div>
        <div class="gopenlab">هدف الدرس</div>
        <div class="gopentxt">${mixDir(G.goal)}</div>
        <div class="gopenmeta">${ico('target', 12)} ${mixDir(info.tag || '')}</div>
      </div>`;
  } else if (pg.t === 'diag') {
    body = G.diag ? `<div class="gcard" style="padding:14px">
        <div class="gt" style="color:var(--on-amber)">${ico('bolt', 13)} جرّب الأول</div>
        ${gGuideCheck(G.diag, -1, 0)}
        <p class="kbd" style="margin-top:9px">مش مهم تجاوب صح هنا، ده بس عشان تعرف إنت واقف فين.</p>
      </div>` : '';
  } else if (pg.t === 'part') {
    body = gGuidePart(pg.p, G.parts.indexOf(pg.p));
  } else {
    body = `
      ${G.errors ? `<div class="gcard">
        <div class="gph"><span class="gnum" style="background:var(--tint-rose);color:var(--on-rose)">!</span><b>أخطاء شائعة</b></div>
        <p class="gp">دي الأخطاء اللي المصريين بيعملوها فعلًا في النقطة دي.</p>
        ${G.errors.map((e) => `<div class="gerrow">
          <div class="ebad"><span>✗</span><s class="en">${e.bad}</s></div>
          <div class="egood"><span>✓</span><b class="en">${e.good}</b></div>
          <div class="kbd" style="margin-top:5px">${e.why}</div>
        </div>`).join('')}
      </div>` : ''}
      ${G.contrast ? `<div class="gcard">
        <div class="gph"><span class="gnum" style="background:var(--tint-amber);color:var(--on-amber)">↔</span><b>${G.contrast.title}</b></div>
        <p class="gp">${mixDir(G.contrast.text)}</p>
        ${G.contrast.ex.map((x) => `<div class="gex">
          <div class="e"><span>${x.en}</span><button class="spk" aria-label="اسمع المثال" data-say="${x.en.replace(/"/g, '&quot;')}" style="width:30px;height:30px">${ico('vol', 14)}</button></div>
          <div class="a">${x.ar}</div>
        </div>`).join('')}
      </div>` : ''}
      ${G.note ? `<div class="gcard gnote">
        <div class="gt">${ico('vol', 13)} ملاحظة نطق</div>
        <div class="gp" style="margin-top:6px">${mixDir(G.note)}</div>
      </div>` : ''}
      <div class="gcard" style="text-align:center">
        <b style="font-size:14px">خلصت شرح الدرس</b>
        <p class="gp" style="margin-top:6px">دلوقتي جرّب نفسك. الأسئلة بتتغير كل محاولة.</p>
        <button class="btn primary full" style="margin-top:12px;padding:16px" data-testme="${k}:${id}">${ico('bolt', 17)} اختبرني على الدرس ده</button>
      </div>`;
  }

  return `<div class="screen">
    ${gGuideStepHead(k, id, i, pages.length)}
    <div class="between" style="margin-bottom:6px">
      <button class="backbtn" data-sklesson="${k}:${id}">${ico('chev', 15)} الدرس</button>
      <span class="kbd">${pg.t === 'goal' ? '' : pg.t === 'diag' ? 'جرّب الأول' : pg.t === 'end' ? 'الخلاصة' : 'شرح'}</span>
    </div>
    <p class="h1" style="font-size:21px">${bdi(info.title)}</p>
    <div class="kbd" style="margin-top:4px">${bdi(info.tag)}</div>
    <div class="gpage">
      ${body}
    </div>
    ${typeof aiExplainBox === 'function' ? aiExplainBox(k + ':' + id, String(info.title || '') + ' — ' + String(info.tag || ''), typeof writtenOf === 'function' ? writtenOf(k, info) : '') : ''}
    <div class="gnav">
      ${last ? '' : `<button class="btn primary full${pg.t === 'part' && pg.p.check ? ' dim' : ''}" id="gNext" style="padding:16px" data-gstep="next" ${pg.t === 'part' && pg.p.check ? 'disabled' : ''}>${pg.t === 'goal' ? 'يلا نبدأ' : 'كمّل'}</button>`}
      ${last ? '' : `<p class="kbd" style="text-align:center;margin-top:8px">الخطوة ${fmt(i + 1)} من ${fmt(pages.length)}</p>`}
    </div>
  </div>`;
}
/* ================= شرح الدروس: دفعة 2 (الماضي والمستقبل والمقارنة) ================= */
Object.assign(GUIDE, {
  'past-simple': {
    goal: 'في آخر الدرس ده هتقدر تحكي حاجة حصلت وخلصت في وقت معروف في الماضي، وتنفيها وتسأل عنها.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'I ___ my uncle yesterday.',
      opts: ['visit', 'visited'],
      a: 1,
      why: 'كلمة yesterday معناها إن الحاجة خلصت، فبنستخدم الماضي.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: ['لحاجة حصلت في وقت معروف وانتهت، زي yesterday أو last week أو in 2019.'],
        ex: [
          { en: 'I visited my uncle yesterday.', ar: 'زرت عمي أمس.', why: 'وقت معروف وانتهى' },
          { en: 'She worked in a bank for two years.', ar: 'اشتغلت في بنك سنتين.', why: 'فترة خلصت' },
        ],
        check: {
          q: 'أنهي جملة عن حاجة حصلت وخلصت؟',
          qen: 'Last year I ___ to Alexandria.',
          opts: ['go', 'went'],
          a: 1,
          why: 'last year ماضي، فالفعل لازم ماضي: went.',
        },
      },
      {
        h: 'الشكل: الأفعال المنتظمة بنزود ed',
        body: ['الفعل المنتظم بياخد ed في آخر، وده بيغطي أغلب الأفعال.'],
        table: {
          head: ['الفعل', 'الماضي', 'ملاحظة'],
          rows: [
            ['work', 'worked', 'بنزود ed'],
            ['live', 'lived', 'بنشيل الـ e الأول'],
            ['study', 'studied', 'y تتحول i'],
            ['stop', 'stopped', 'بنضاعف الحرف الأخير'],
          ],
        },
        ex: [
          { en: 'He worked late last night.', ar: 'اشتغل متأخر أمس بالليل.' },
          { en: 'They studied for the exam.', ar: 'درسوا للامتحان.', why: 'study → studied' },
        ],
        check: {
          q: 'الفعل هو play. الماضي بيبقى إيه؟',
          qen: 'We ___ football yesterday.',
          opts: ['played', 'plaied'],
          a: 0,
          why: 'play نهايتها حرف متحرك + y، فبنزود ed بس.',
        },
      },
      {
        h: 'الأفعال الشاذة ليها شكل تاني',
        body: ['مفيش قاعدة ثابتة، بتتحفظ بالسمع والاستخدام.'],
        ex: [
          { en: 'I went to the market.', ar: 'رحت السوق.', why: 'go → went' },
          { en: 'She ate breakfast early.', ar: 'فطرت بدري.', why: 'eat → ate' },
          { en: 'We saw a good film.', ar: 'شفنا فيلم حلو.', why: 'see → saw' },
        ],
        check: {
          q: 'إيه ماضي الفعل take؟',
          qen: 'He ___ the bus this morning.',
          opts: ['taked', 'took'],
          a: 1,
          why: 'take فعل شاذ، ماضيه took.',
        },
      },
      {
        h: 'النفي والسؤال: did',
        body: [
          'النفي: didn\'t + الفعل الأصلي، والفعل مبياخدش ماضي تاني.',
          'السؤال: Did + الفاعل + الفعل الأصلي.',
        ],
        ex: [
          { en: "I didn't go to work.", ar: 'مرحتش الشغل.', why: 'didn\'t واخدة الماضي، فالفعل رجع أصلي' },
          { en: 'Did you see him?', ar: 'شوفته؟' },
        ],
        check: {
          q: 'اختار النفي الصح.',
          qen: 'She ___ the film.',
          opts: ["didn't watch", "didn't watched"],
          a: 0,
          why: 'بعد didn\'t الفعل أصلي دايمًا.',
        },
      },
    ],
    errors: [
      { bad: 'I didn\'t went.', good: "I didn't go.", why: 'didn\'t بتحمل الماضي، والفعل يرجع أصلي.' },
      { bad: 'Did you saw him?', good: 'Did you see him?', why: 'بعد did الفعل أصلي.' },
      { bad: 'She studyed hard.', good: 'She studied hard.', why: 'study نهايتها ساكن + y، فبنحولها studied.' },
    ],
    contrast: {
      title: 'الماضي البسيط ولا المضارع التام؟',
      text: 'الماضي البسيط لوقت معروف وانتهى. المضارع التام لحاجة حصلت والوقت مش مهم أو لسه لها أثر.',
      ex: [
        { en: 'I saw him yesterday.', ar: 'شوفته أمس، الوقت معروف.' },
        { en: 'I have seen him before.', ar: 'شوفته قبل كده، مش مهم إمتى.' },
      ],
    },
    note: 'نطق ed بيفرق: بعد الأصوات القوية بتتنطق /t/ زي worked، وبعد الأصوات الرخيمة /d/ زي played، وبعد t أو d بتبقى /ɪd/ زي wanted.',
  },

  'past-continuous': {
    goal: 'في آخر الدرس ده هتقدر توصف حاجة كانت بتحصل في وقت معين في الماضي، وتقول حاجة حصلت وهي بتحصل.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'At 8 last night, I ___ TV.',
      opts: ['watched', 'was watching'],
      a: 1,
      why: 'At 8 last night لحظة معينة، وده شغل الماضي المستمر.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: ['لحاجة كانت شغالة في وقت معين في الماضي، زي الساعة ٨ أمس أو لما حد اتصل بيك.'],
        ex: [
          { en: 'I was reading at 9 pm.', ar: 'كنت بقرا الساعة ٩ بالليل.', why: 'لحظة محددة في الماضي' },
          { en: 'They were playing when it rained.', ar: 'كانوا بيلعبوا لما اشتغلت المطرة.', why: 'حاجة كانت شغالة وحاجة قطعتها' },
        ],
        check: {
          q: 'أنهي شكل صح؟',
          qen: 'She ___ dinner when I arrived.',
          opts: ['cooked', 'was cooking'],
          a: 1,
          why: 'الأكل كان شغال لما وصلت، فالمستمر.',
        },
      },
      {
        h: 'الشكل: was / were + الفعل + ing',
        table: {
          head: ['الفاعل', 'be', 'مثال'],
          rows: [
            ['I / he / she / it', 'was', 'I was working.'],
            ['you / we / they', 'were', 'They were working.'],
          ],
        },
        ex: [
          { en: 'He was sleeping at 11.', ar: 'كان نايم الساعة ١١.' },
          { en: 'We were waiting outside.', ar: 'كنا مستنيين برة.' },
        ],
        check: {
          q: 'اختار be الصح.',
          qen: 'They ___ studying all evening.',
          opts: ['was', 'were'],
          a: 1,
          why: 'they بياخدوا were.',
        },
      },
      {
        h: 'النفي والسؤال',
        body: ['النفي: was / were + not. السؤال: was / were قبل الفاعل.'],
        ex: [
          { en: "I wasn't listening.", ar: 'مكنتش بسمع.' },
          { en: 'Were you sleeping?', ar: 'كنت نايم؟' },
        ],
        check: {
          q: 'اختار السؤال الصح.',
          qen: '___ she working yesterday?',
          opts: ['Was', 'Did'],
          a: 0,
          why: 'المستمر بيسأل بـ was / were.',
        },
      },
    ],
    errors: [
      { bad: 'I was work at 8.', good: 'I was working at 8.', why: 'بعد was لازم الفعل + ing.' },
      { bad: 'They was playing.', good: 'They were playing.', why: 'they بياخدوا were.' },
      { bad: 'I was knowing him.', good: 'I knew him.', why: 'أفعال زي know مش بتستخدم مع المستمر.' },
    ],
    contrast: {
      title: 'الماضي البسيط ولا الماضي المستمر؟',
      text: 'المستمر للحاجة اللي كانت شغالة، والبسيط للحاجة اللي قطعتها أو حصلت في وسطها.',
      ex: [
        { en: 'I was cooking when he called.', ar: 'كنت بطخي لما اتصل، الطبخ كان شغال والاتصال قطعه.' },
        { en: 'I cooked, then he called.', ar: 'طبخت وبعدها اتصل.' },
      ],
    },
  },

  'present-perfect': {
    goal: 'في آخر الدرس ده هتقدر تحكي عن خبرة في حياتك أو حاجة حصلت ولسه لها أثر، من غير ما تحدد الوقت.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'I ___ finished my work.',
      opts: ['have', 'has'],
      a: 0,
      why: 'مع I بنستخدم have.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: [
          'لحاجة حصلت ومش مهم إمتى بالظبط، المهم نتيجتها دلوقتي.',
          'وللخبرة في الحياة: حاجة عملتها قبل كده ولا لأ.',
        ],
        ex: [
          { en: 'I have finished my work.', ar: 'خلصت شغلي.', why: 'النتيجة واضحة دلوقتي' },
          { en: 'She has visited Paris twice.', ar: 'زارت باريس مرتين.', why: 'خبرة في الحياة' },
        ],
        check: {
          q: 'أنهي جملة عن خبرة في الحياة؟',
          qen: 'I ___ never eaten sushi.',
          opts: ['have', 'did'],
          a: 0,
          why: 'never مع المضارع التام: have never eaten.',
        },
      },
      {
        h: 'الشكل: have / has + التصريف التالت',
        table: {
          head: ['الفاعل', 'have / has', 'مثال'],
          rows: [
            ['I / you / we / they', 'have', 'I have eaten.'],
            ['he / she / it', 'has', 'She has eaten.'],
          ],
        },
        ex: [
          { en: 'They have arrived.', ar: 'وصلوا.' },
          { en: 'He has gone home.', ar: 'راح البيت.', why: 'he خدت has' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'She ___ finished the report.',
          opts: ['have', 'has'],
          a: 1,
          why: 'she بتاخد has.',
        },
      },
      {
        h: 'الكلمات اللي بتيجي معاه',
        body: ['just = لسه، already = خلاص، yet = لسه في النفي والسؤال، ever / never = في حياتك.'],
        ex: [
          { en: 'I have just arrived.', ar: 'لسه واصل.' },
          { en: "She hasn't called yet.", ar: 'لسه ما اتصلتش.' },
        ],
        check: {
          q: 'اختار الكلمة الصح.',
          qen: 'Have you ___ been to London?',
          opts: ['ever', 'yet'],
          a: 0,
          why: 'السؤال عن خبرة في الحياة بنستخدم ever.',
        },
      },
    ],
    errors: [
      { bad: 'I have saw it.', good: 'I have seen it.', why: 'بعد have بنستخدم التصريف التالت seen.' },
      { bad: 'She have finished.', good: 'She has finished.', why: 'she بتاخد has.' },
      { bad: 'I have finished yesterday.', good: 'I finished yesterday.', why: 'لو ذكرت وقت معروف، استخدم الماضي البسيط.' },
    ],
    contrast: {
      title: 'التام ولا الماضي البسيط؟',
      text: 'لو قلت الوقت (yesterday, last week, in 2020) يبقى ماضي بسيط. لو الوقت مش مهم أو لسه مستمر، يبقى تام.',
      ex: [
        { en: 'I have lived here for five years.', ar: 'عايش هنا من خمس سنين، ولسه.' },
        { en: 'I lived there in 2019.', ar: 'عشت هناك سنة ٢٠١٩، وخلص.' },
      ],
    },
  },

  'past-perfect': {
    goal: 'في آخر الدرس ده هتقدر تحكي عن حاجتين في الماضي وتوضح أنهي واحدة حصلت الأول.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'When I arrived, the film ___.',
      opts: ['started', 'had started'],
      a: 1,
      why: 'الفيلم بدأ قبل ما توصل، فالحاجة الأقدم بنقولها had + التصريف التالت.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: ['لما فيه حاجتين في الماضي، واللي حصلت الأول بنقولها بالماضي التام.'],
        ex: [
          { en: 'I had eaten before he came.', ar: 'كنت أكلت قبل ما يجي.', why: 'الأكل حصل الأول' },
          { en: 'She had left when I called.', ar: 'كانت مشيت لما اتصلت.', why: 'المشي حصل الأول' },
        ],
        check: {
          q: 'أنهي حاجة حصلت الأول؟',
          qen: 'The train had left when we reached the station.',
          opts: ['القطار مشي', 'إحنا وصلنا'],
          a: 0,
          why: 'had left معناها إن المشي حصل قبل الوصول.',
        },
      },
      {
        h: 'الشكل: had + التصريف التالت',
        body: ['had مش بتتغير مع أي فاعل، I had، she had، they had، كلهم زي بعض.'],
        ex: [
          { en: 'They had finished before 6.', ar: 'كانوا خلصوا قبل ٦.' },
          { en: 'He had never seen the sea.', ar: 'مكانش شاف البحر قبل كده.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'She ___ the letter before I asked.',
          opts: ['had written', 'has written'],
          a: 0,
          why: 'الحاجة الأقدم في الماضي بنقولها had + التصريف التالت.',
        },
      },
      {
        h: 'الكلمات اللي بتوضح الترتيب',
        body: ['before = قبل، after = بعد، by the time = لما جاء الوقت، already = خلاص.'],
        ex: [
          { en: 'After he had eaten, he went out.', ar: 'بعد ما أكل، خرج.' },
          { en: 'By the time we arrived, they had left.', ar: 'لما وصلنا كانوا مشيوا.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'By the time she called, I ___.',
          opts: ['had gone out', 'go out'],
          a: 0,
          why: 'By the time + ماضي، الحدث الأقدم had + التصريف التالت.',
        },
      },
    ],
    errors: [
      { bad: 'I had ate before he came.', good: 'I had eaten before he came.', why: 'بعد had التصريف التالت.' },
      { bad: 'She had went home.', good: 'She had gone home.', why: 'go → went → gone، ومع had بنستخدم gone.' },
      { bad: 'When I arrived, he already left.', good: 'When I arrived, he had already left.', why: 'الحاجة الأقدم لازم had.' },
    ],
    note: 'مش لازم تستخدمه لو الترتيب واضح من before و after، بس استخدامه بيخلي الكلام أدق.',
  },

  'future-will': {
    goal: 'في آخر الدرس ده هتقدر تقرر حاجة في اللحظة، وتوعد بوعد، وتتوقع حاجة في المستقبل.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'The phone is ringing. I ___ answer it.',
      opts: ['am answering', 'will answer'],
      a: 1,
      why: 'قرار في اللحظة، فبنستخدم will.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: ['لقرار بتاخده في اللحظة، أو وعد، أو توقع مبني على رأيك.'],
        ex: [
          { en: 'I will help you.', ar: 'هساعدك.', why: 'وعد' },
          { en: 'I think it will rain.', ar: 'أعتقد هتمطر.', why: 'توقع' },
        ],
        check: {
          q: 'أنهي جملة وعد؟',
          qen: 'Don\'t worry, I ___ call you tonight.',
          opts: ['will', 'am'],
          a: 0,
          why: 'الوعد بـ will.',
        },
      },
      {
        h: 'الشكل: will + الفعل الأصلي',
        body: ['will مش بتتغير مع أي فاعل، والفعل بعدها بيفضل أصلي من غير to ومن غير s.'],
        ex: [
          { en: 'She will come tomorrow.', ar: 'هتيجي بكرة.' },
          { en: 'They will finish soon.', ar: 'هيخلصوا قريب.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'He will ___ us later.',
          opts: ['calls', 'call'],
          a: 1,
          why: 'بعد will الفعل أصلي.',
        },
      },
      {
        h: 'النفي: won\'t',
        body: ['will not = won\'t، وبتستخدم في النفي والرفض.'],
        ex: [
          { en: "He won't come.", ar: 'هو مش جاي.' },
          { en: "I won't forget.", ar: 'مش هنسى.' },
        ],
        check: {
          q: 'اختار النفي الصح.',
          qen: 'She ___ be late.',
          opts: ["won't", "don't"],
          a: 0,
          why: 'نفي المستقبل بـ won\'t.',
        },
      },
    ],
    errors: [
      { bad: 'I will to go.', good: 'I will go.', why: 'بعد will مفيش to.' },
      { bad: 'She will comes.', good: 'She will come.', why: 'بعد will الفعل أصلي، مفيش s.' },
      { bad: 'I will call you when I will arrive.', good: 'I will call you when I arrive.', why: 'بعد when بنستخدم المضارع مش will.' },
    ],
    contrast: {
      title: 'will ولا going to؟',
      text: 'will لقرار لحظي أو وعد أو توقع. going to لخطة اتفقت عليها قبل الكلام، أو حاجة واضحة من الدليل.',
      ex: [
        { en: "I'll get the phone.", ar: 'قرار في اللحظة.' },
        { en: "I'm going to study tonight.", ar: 'خطة قررتها قبل كده.' },
      ],
    },
  },

  'future-going-to': {
    goal: 'في آخر الدرس ده هتقدر تحكي عن خطة عملتها قبل الكلام، أو حاجة واضحة إنها هتحصل.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'Look at those clouds! It ___ rain.',
      opts: ['will', 'is going to'],
      a: 1,
      why: 'الدليل واضح قدامنا، فبنستخدم going to.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: ['لخطة أو نية قررتها قبل ما تتكلم، أو لحاجة الدليل بيقول إنها هتحصل.'],
        ex: [
          { en: 'I am going to study tonight.', ar: 'هدرس النهاردة بالليل.', why: 'خطة متفق عليها' },
          { en: "She's going to have a baby.", ar: 'هي هتخلف.', why: 'واضح من الوضع' },
        ],
        check: {
          q: 'أنهي جملة خطة؟',
          qen: 'We ___ travel next week. We booked the tickets.',
          opts: ['are going to', 'will'],
          a: 0,
          why: 'حجز التذاكر معناه خطة موجودة، فـ going to.',
        },
      },
      {
        h: 'الشكل: am / is / are + going to + الفعل',
        table: {
          head: ['الفاعل', 'be', 'مثال'],
          rows: [
            ['I', 'am', "I'm going to start."],
            ['he / she / it', 'is', "She's going to start."],
            ['you / we / they', 'are', "They're going to start."],
          ],
        },
        ex: [
          { en: "I'm going to buy a new phone.", ar: 'هشتري تليفون جديد.' },
          { en: 'They are going to move.', ar: 'هينقلوا.' },
        ],
        check: {
          q: 'اختار be الصح.',
          qen: 'He ___ going to visit us.',
          opts: ['is', 'are'],
          a: 0,
          why: 'he بياخد is.',
        },
      },
      {
        h: 'النفي والسؤال',
        body: ['النفي: be + not + going to. السؤال: be قبل الفاعل.'],
        ex: [
          { en: "I'm not going to buy it.", ar: 'مش هشتريه.' },
          { en: 'Are you going to come?', ar: 'هتيجي؟' },
        ],
        check: {
          q: 'اختار السؤال الصح.',
          qen: '___ she going to travel?',
          opts: ['Is', 'Does'],
          a: 0,
          why: 'going to بيسأل بـ be.',
        },
      },
    ],
    errors: [
      { bad: 'I going to study.', good: "I'm going to study.", why: 'لازم be قبل going to.' },
      { bad: 'She is going to studies.', good: 'She is going to study.', why: 'بعد going to الفعل أصلي.' },
      { bad: 'I am going to home.', good: "I'm going home.", why: 'home مش بتاخد to.' },
    ],
  },

  'comparatives': {
    goal: 'في آخر الدرس ده هتقدر تقارن بين حاجتين أو شخصين وتقول مين أكبر أو أحسن.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'My car is ___ than yours.',
      opts: ['fast', 'faster'],
      a: 1,
      why: 'المقارنة بين حاجتين: صفة + er + than.',
    },
    parts: [
      {
        h: 'الصفة القصيرة: + er + than',
        body: ['الصفة اللي من مقطع واحد بتاخد er وبعدها than.'],
        ex: [
          { en: 'Ali is taller than Omar.', ar: 'علي أطول من عمر.' },
          { en: 'This bag is cheaper.', ar: 'الشنطة دي أرخص.', why: 'cheap → cheaper' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'My phone is ___ than yours.',
          opts: ['newer', 'more new'],
          a: 0,
          why: 'new صفة قصيرة، فبتاخد er.',
        },
      },
      {
        h: 'الصفة الطويلة: more + الصفة',
        body: ['الصفة اللي من مقطعين أو أكتر بتاخد more قبلها، ومبتاخدش er.'],
        ex: [
          { en: 'This book is more interesting.', ar: 'الكتاب ده أكتر تشويقًا.' },
          { en: 'She is more careful than him.', ar: 'هي أكتر حرصًا منه.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'English is ___ than maths for me.',
          opts: ['easier', 'more easy'],
          a: 0,
          why: 'easy صفة قصيرة، بنحول y لـ i ونزود er.',
        },
      },
      {
        h: 'شواذ ومضاعفة',
        body: ['good → better، bad → worse، far → farther. والصفة اللي نهايتها ساكن + متحرك + ساكن بنضاعف الحرف.'],
        table: {
          head: ['الصفة', 'المقارنة'],
          rows: [
            ['good', 'better'],
            ['bad', 'worse'],
            ['big', 'bigger'],
            ['hot', 'hotter'],
          ],
        },
        check: {
          q: 'اختار الصح.',
          qen: 'This restaurant is ___ than the other one.',
          opts: ['better', 'gooder'],
          a: 0,
          why: 'good شاذة، مقارنتها better.',
        },
      },
    ],
    errors: [
      { bad: 'She is more taller.', good: 'She is taller.', why: 'مينفعش er و more مع بعض.' },
      { bad: 'He is taller that me.', good: 'He is taller than me.', why: 'المقارنة بـ than مش that.' },
      { bad: 'This is gooder.', good: 'This is better.', why: 'good شاذة.' },
    ],
  },

  'superlatives': {
    goal: 'في آخر الدرس ده هتقدر تقول إن حاجة هي الأكبر أو الأحسن بين مجموعة.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'She is ___ student in the class.',
      opts: ['the best', 'better'],
      a: 0,
      why: 'التفضيل بين مجموعة بنستخدم the + أفضل شكل.',
    },
    parts: [
      {
        h: 'الصفة القصيرة: the + est',
        body: ['للمقارنة بين أكتر من حاجتين، بنحط the قبل الصفة ونزود est.'],
        ex: [
          { en: 'He is the tallest in the team.', ar: 'هو أطول واحد في الفريق.' },
          { en: 'This is the cheapest shop.', ar: 'ده أرخص محل.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'It is ___ day of the year.',
          opts: ['the hottest', 'hotter'],
          a: 0,
          why: 'التفضيل: the + hottest.',
        },
      },
      {
        h: 'الصفة الطويلة: the most',
        body: ['الصفة الطويلة بتاخد the most قبلها.'],
        ex: [
          { en: 'This is the most interesting book.', ar: 'ده أكتر كتاب مشوّق.' },
          { en: 'She is the most careful driver.', ar: 'هي أكتر سواقة حريصة.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'It is ___ film I have seen.',
          opts: ['the most beautiful', 'the beautifulest'],
          a: 0,
          why: 'beautiful صفة طويلة، فبتاخد the most.',
        },
      },
      {
        h: 'الشواذ',
        body: ['good → the best، bad → the worst، far → the farthest.'],
        ex: [
          { en: 'This is the best day.', ar: 'ده أحسن يوم.' },
          { en: 'That was the worst film.', ar: 'ده كان أسوأ فيلم.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'He is ___ player in the team.',
          opts: ['the best', 'the goodest'],
          a: 0,
          why: 'good شاذة، تفضيلها the best.',
        },
      },
    ],
    errors: [
      { bad: 'She is tallest.', good: 'She is the tallest.', why: 'التفضيل لازم the قبله.' },
      { bad: 'This is the most easiest.', good: 'This is the easiest.', why: 'مينفعش est و most مع بعض.' },
      { bad: 'He is the better in class.', good: 'He is the best in class.', why: 'بين مجموعة بنستخدم best مش better.' },
    ],
    contrast: {
      title: 'المقارنة ولا التفضيل؟',
      text: 'المقارنة بين اتنين: er / more + than. التفضيل بين مجموعة: the + est / the most.',
      ex: [
        { en: 'Ali is taller than Omar.', ar: 'بين اتنين.' },
        { en: 'Ali is the tallest in class.', ar: 'بين الفصل كله.' },
      ],
    },
  },

  'modals': {
    goal: 'في آخر الدرس ده هتقدر تقول إنك تقدر تعمل حاجة، أو إنها لازم، أو تنصح حد.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'You ___ wear a seat belt. It is the law.',
      opts: ['must', 'can'],
      a: 0,
      why: 'لازم قانونًا = must.',
    },
    parts: [
      {
        h: 'can: تقدر',
        body: ['للقدرة أو الطلب المؤدب. النفي can\'t = مش قادر.'],
        ex: [
          { en: 'I can swim.', ar: 'أعرف أعوم.' },
          { en: 'Can you help me?', ar: 'تقدر تساعدني؟' },
        ],
        check: {
          q: 'أنهي جملة قدرة؟',
          qen: 'She ___ speak three languages.',
          opts: ['can', 'must'],
          a: 0,
          why: 'القدرة بـ can.',
        },
      },
      {
        h: 'must: لازم',
        body: ['للقاعدة أو الحاجة الضرورية. النفي mustn\'t = ممنوع، مش لازم.'],
        ex: [
          { en: 'You must wear a seat belt.', ar: 'لازم تلبس حزام الأمان.' },
          { en: "You mustn't smoke here.", ar: 'ممنوع تدخن هنا.' },
        ],
        check: {
          q: 'أنهي واحدة ممنوع؟',
          qen: 'You ___ park here.',
          opts: ["mustn't", "don't have to"],
          a: 0,
          why: 'mustn\'t = ممنوع. don\'t have to = مش لازم، وده مختلف.',
        },
      },
      {
        h: 'should: نصيحة',
        body: ['لما تنصح حد بحاجة الأحسن يعملها.'],
        ex: [
          { en: 'You should rest.', ar: 'الأحسن ترتاح.' },
          { en: 'You shouldn\'t eat late.', ar: 'الأحسن ماتكلش متأخر.' },
        ],
        check: {
          q: 'اختار النصيحة.',
          qen: 'You look tired. You ___ sleep early.',
          opts: ['should', 'can'],
          a: 0,
          why: 'النصيحة بـ should.',
        },
      },
    ],
    errors: [
      { bad: 'I can to swim.', good: 'I can swim.', why: 'بعد الأفعال المساعدة مفيش to.' },
      { bad: 'She musts go.', good: 'She must go.', why: 'must مش بتاخد s.' },
      { bad: 'You should to rest.', good: 'You should rest.', why: 'بعد should الفعل أصلي.' },
    ],
  },

  'conditionals': {
    goal: 'في آخر الدرس ده هتقدر تقول «لو حصل كذا، هيحصل كذا» في الحاضر والماضي.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'If it rains, I ___ at home.',
      opts: ['will stay', 'stayed'],
      a: 0,
      why: 'الشرط الأول: if + مضارع، والنتيجة will + فعل.',
    },
    parts: [
      {
        h: 'النوع الأول: حقيقي وممكن',
        body: ['لو الشرط ممكن يحصل، بنقول if + مضارع بسيط، والنتيجة will + فعل.'],
        ex: [
          { en: 'If it rains, I will stay home.', ar: 'لو مطرت، هقعد في البيت.' },
          { en: 'If you study, you will pass.', ar: 'لو درست، هتنجح.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'If you are late, we ___ without you.',
          opts: ['will start', 'started'],
          a: 0,
          why: 'النتيجة في النوع الأول will + فعل.',
        },
      },
      {
        h: 'النوع التاني: غير حقيقي في الحاضر',
        body: ['لو بتتخيل حاجة مش واقعية دلوقتي، بنقول if + ماضي بسيط، والنتيجة would + فعل.'],
        ex: [
          { en: 'If I had money, I would buy a car.', ar: 'لو معايا فلوس، كنت اشتريت عربية.' },
          { en: 'If I were you, I would apologise.', ar: 'لو مكانك، كنت اعتذرت.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'If I ___ rich, I would travel.',
          opts: ['were', 'am'],
          a: 0,
          why: 'النوع التاني بياخد ماضي بعد if.',
        },
      },
      {
        h: 'النوع التالت: غير حقيقي في الماضي',
        body: ['لو بتتكلم عن حاجة فاتت ومحصلتش، بنقول if + had + التصريف التالت، والنتيجة would have + التصريف التالت.'],
        ex: [
          { en: 'If I had studied, I would have passed.', ar: 'لو كنت درست، كنت نجحت.' },
          { en: 'If she had known, she would have come.', ar: 'لو كانت عرفت، كانت جت.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'If they ___ earlier, they would have caught the train.',
          opts: ['had left', 'left'],
          a: 0,
          why: 'النوع التالت: if + had + التصريف التالت.',
        },
      },
    ],
    errors: [
      { bad: 'If it will rain, I will stay.', good: 'If it rains, I will stay.', why: 'بعد if مفيش will.' },
      { bad: 'If I would have money, I would buy it.', good: 'If I had money, I would buy it.', why: 'بعد if بنستخدم الماضي البسيط.' },
      { bad: 'If I had studied, I would passed.', good: 'If I had studied, I would have passed.', why: 'النتيجة في النوع التالت would have + التصريف التالت.' },
    ],
    note: 'لو الشرط جه في الأول، بنحط فاصلة بينه وبين النتيجة. لو النتيجة هي الأول، مفيش فاصلة.',
  },
});
/* ================= شرح الدروس: دفعة 3 ================= */
Object.assign(GUIDE, {
  'passive': {
    goal: 'في آخر الدرس ده هتقدر تتكلم عن حاجة اتعملت من غير ما تقول مين عملها.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'The window ___ yesterday.',
      opts: ['broke', 'was broken'],
      a: 1,
      why: 'الشباك مش اللي كسر، هو اللي اتكسر، فالمبني للمجهول.',
    },
    parts: [
      {
        h: 'إمتى بنستخدمه؟',
        body: ['لما الفاعل مش مهم أو مش معروف، أو لما تكون الحاجة نفسها أهم.'],
        ex: [
          { en: 'English is spoken here.', ar: 'الإنجليزي بيتكلم هنا.', why: 'مش مهم مين بيتكلم' },
          { en: 'The house was built in 1990.', ar: 'البيت اتبنى سنة ١٩٩٠.' },
        ],
        check: {
          q: 'أنهي جملة مجهول؟',
          qen: 'My phone ___ last week.',
          opts: ['stole', 'was stolen'],
          a: 1,
          why: 'التليفون هو اللي اتسرق، فالمجهول.',
        },
      },
      {
        h: 'الشكل: be + التصريف التالت',
        body: ['بنختار be حسب الزمن، وبعدها التصريف التالت للفعل.'],
        table: {
          head: ['الزمن', 'الشكل', 'مثال'],
          rows: [
            ['مضارع', 'is / are + p.p', 'Rice is grown here.'],
            ['ماضي', 'was / were + p.p', 'The car was repaired.'],
            ['مستقبل', 'will be + p.p', 'It will be done.'],
          ],
        },
        check: {
          q: 'اختار الصح.',
          qen: 'These cars ___ in Japan.',
          opts: ['are made', 'make'],
          a: 0,
          why: 'جمع + مضارع مجهول = are + التصريف التالت.',
        },
      },
      {
        h: 'لو عايز تقول مين عملها: by',
        body: ['بتضيف by + الفاعل في آخر الجملة لو محتاج توضح.'],
        ex: [
          { en: 'The book was written by Naguib Mahfouz.', ar: 'الكتاب اتكتب بواسطة نجيب محفوظ.' },
          { en: 'The cake was made by my mother.', ar: 'الكيكة عملتها أمي.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'The song ___ by a famous singer.',
          opts: ['was sung', 'sang'],
          a: 0,
          why: 'الأغنية اتغنت، فالمجهول was sung.',
        },
      },
    ],
    errors: [
      { bad: 'The window was broke.', good: 'The window was broken.', why: 'بعد be التصريف التالت.' },
      { bad: 'English is speak here.', good: 'English is spoken here.', why: 'لازم التصريف التالت spoken.' },
      { bad: 'It was happened yesterday.', good: 'It happened yesterday.', why: 'happen مش بيتحول لمجهول.' },
    ],
  },

  'reported-speech': {
    goal: 'في آخر الدرس ده هتقدر تنقل كلام حد تاني من غير ما تستخدم علامات التنصيص.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'He said he ___ tired.',
      opts: ['is', 'was'],
      a: 1,
      why: 'لما said في الماضي، الزمن بيرجع خطوة للورى.',
    },
    parts: [
      {
        h: 'الزمن بيرجع خطوة',
        body: ['لو فعل النقل في الماضي (said / told)، الزمن الداخلي بيرجع.'],
        table: {
          head: ['الكلام الأصلي', 'في النقل'],
          rows: [
            ['am / is', 'was'],
            ['will', 'would'],
            ['can', 'could'],
            ['past simple', 'past perfect'],
          ],
        },
        ex: [
          { en: '"I am tired." → He said he was tired.', ar: 'قال إنه كان تعبان.' },
          { en: '"I will come." → She said she would come.', ar: 'قالت إنها هتيجي.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: '"I can swim." → He said he ___ swim.',
          opts: ['can', 'could'],
          a: 1,
          why: 'can بترجع could في النقل.',
        },
      },
      {
        h: 'said ولا told؟',
        body: ['said من غير مفعول، told لازم بعدها الشخص.'],
        ex: [
          { en: 'He said he was busy.', ar: 'قال إنه مشغول.' },
          { en: 'He told me he was busy.', ar: 'قاللي إنه مشغول.', why: 'told + الشخص' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'She ___ me she was late.',
          opts: ['said', 'told'],
          a: 1,
          why: 'في مفعول (me)، فبنستخدم told.',
        },
      },
      {
        h: 'الضمائر والأماكن بتتغير',
        body: ['I بتتحول he / she، و my بتتحول his / her، و here بتتحول there، و today بتتحول that day.'],
        ex: [
          { en: '"I lost my keys." → He said he had lost his keys.', ar: 'قال إنه ضيّع مفاتيحه.' },
          { en: '"I am here." → She said she was there.', ar: 'قالت إنها كانت هناك.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: '"I like your car." → He said he liked ___ car.',
          opts: ['my', 'his'],
          a: 0,
          why: 'your بيتحول حسب اللي بيتكلم، وهنا هو بيقول للشخص إنه عاجبه عربيته.',
        },
      },
    ],
    errors: [
      { bad: 'He said me he was tired.', good: 'He told me he was tired.', why: 'said مش بتاخد مفعول.' },
      { bad: 'She said she is tired.', good: 'She said she was tired.', why: 'الزمن بيرجع خطوة.' },
      { bad: 'He told that he was late.', good: 'He told me that he was late.', why: 'told لازم بعدها مفعول.' },
    ],
  },

  'questions': {
    goal: 'في آخر الدرس ده هتقدر تسأل سؤال صح في المضارع والماضي، وتفرّق بين سؤال yes/no وسؤال wh-.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: '___ you like coffee?',
      opts: ['Do', 'Are'],
      a: 0,
      why: 'like فعل عادي، فالسؤال بـ Do.',
    },
    parts: [
      {
        h: 'أسئلة yes / no',
        body: ['Do / Does في المضارع، و Did في الماضي، وبعدها الفاعل ثم الفعل الأصلي.'],
        ex: [
          { en: 'Do you work here?', ar: 'بتشتغل هنا؟' },
          { en: 'Did she call you?', ar: 'اتصلت بيك؟', why: 'بعد did الفعل أصلي' },
        ],
        check: {
          q: 'اختار بداية السؤال الصح.',
          qen: '___ he live in Cairo?',
          opts: ['Do', 'Does'],
          a: 1,
          why: 'he بياخد Does.',
        },
      },
      {
        h: 'أسئلة wh-',
        body: ['كلمة السؤال الأول، وبعدها نفس ترتيب السؤال: what / where / when / why / who / how.'],
        ex: [
          { en: 'Where do you live?', ar: 'ساكن فين؟' },
          { en: 'What did you eat?', ar: 'أكلت إيه؟' },
        ],
        check: {
          q: 'اختار السؤال الصح.',
          qen: '___ does she work?',
          opts: ['Where', 'What'],
          a: 0,
          why: 'السؤال عن المكان، فبنستخدم Where.',
        },
      },
      {
        h: 'مع be والمساعدين بنقدّمهم',
        body: ['لو الجملة فيها am / is / are أو can، بنقدّمهم قبل الفاعل من غير do.'],
        ex: [
          { en: 'Are you ready?', ar: 'جاهز؟' },
          { en: 'Can she swim?', ar: 'تعرف تعوم؟' },
        ],
        check: {
          q: 'اختار السؤال الصح.',
          qen: '___ you tired?',
          opts: ['Are', 'Do'],
          a: 0,
          why: 'tired صفة، فبنستخدم be.',
        },
      },
    ],
    errors: [
      { bad: 'Does she works here?', good: 'Does she work here?', why: 'بعد does الفعل أصلي.' },
      { bad: 'Where you live?', good: 'Where do you live?', why: 'السؤال محتاج do.' },
      { bad: 'Are you have a car?', good: 'Do you have a car?', why: 'have فعل عادي، فالسؤال بـ do.' },
    ],
  },

  'articles': {
    goal: 'في آخر الدرس ده هتقدر تختار بين a و an و the صح، وتعرف إمتى تسيب المكان فاضي.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'I need ___ umbrella.',
      opts: ['a', 'an'],
      a: 1,
      why: 'umbrella بتبدأ بصوت متحرك، فبنستخدم an.',
    },
    parts: [
      {
        h: 'a ولا an؟',
        body: ['a قبل صوت ساكن، و an قبل صوت متحرك (a, e, i, o, u). المهم الصوت مش الحرف.'],
        ex: [
          { en: 'a book / a car', ar: 'كتاب / عربية' },
          { en: 'an apple / an hour', ar: 'تفاحة / ساعة', why: 'hour الـ h صامتة، فالصوت متحرك' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'She is ___ engineer.',
          opts: ['a', 'an'],
          a: 1,
          why: 'engineer بتبدأ بصوت متحرك.',
        },
      },
      {
        h: 'the: الحاجة المعروفة',
        body: ['بنستخدم the لما الحاجة معروفة للسامع، أو وحيدة، أو ذكرناها قبل كده.'],
        ex: [
          { en: 'The sun is hot.', ar: 'الشمس حامية.', why: 'وحيدة' },
          { en: 'I bought a book. The book is good.', ar: 'اشتريت كتاب. الكتاب حلو.', why: 'ذكرناه قبل كده' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'Please close ___ door.',
          opts: ['a', 'the'],
          a: 1,
          why: 'الباب معروف بينا، فبنستخدم the.',
        },
      },
      {
        h: 'إمتى منستخدمش أداة؟',
        body: ['مع الجمع العام، وغير المعدود العام، والأسماء اللي زي home و work.'],
        ex: [
          { en: 'I like books.', ar: 'بحب الكتب.', why: 'جمع عام' },
          { en: 'I go home at 5.', ar: 'بروح البيت الساعة ٥.', why: 'home من غير أداة' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'I drink ___ water every day.',
          opts: ['the', '(بدون أداة)'],
          a: 1,
          why: 'water غير معدود وعام، فمن غير أداة.',
        },
      },
    ],
    errors: [
      { bad: 'I need a umbrella.', good: 'I need an umbrella.', why: 'الصوت متحرك، فـ an.' },
      { bad: 'She is engineer.', good: 'She is an engineer.', why: 'المهن المفردة بتاخد a / an.' },
      { bad: 'I go to the home.', good: 'I go home.', why: 'home مش بتاخد the ولا to.' },
    ],
  },

  'prepositions-time': {
    goal: 'في آخر الدرس ده هتقدر تختار in / on / at صح مع الوقت والتواريخ.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'The class starts ___ 9 o\'clock.',
      opts: ['at', 'in'],
      a: 0,
      why: 'الساعة بناخدها at.',
    },
    parts: [
      {
        h: 'at: الساعة واللحظة',
        body: ['at + الساعة، و at night، و at the weekend (بريطاني).'],
        ex: [
          { en: 'at 7 o\'clock', ar: 'الساعة ٧' },
          { en: 'at night', ar: 'بالليل' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'I wake up ___ 6 am.',
          opts: ['at', 'on'],
          a: 0,
          why: 'الساعة بناخدها at.',
        },
      },
      {
        h: 'on: اليوم والتاريخ',
        body: ['on + اليوم، والتاريخ، والمناسبة.'],
        ex: [
          { en: 'on Monday', ar: 'يوم الاتنين' },
          { en: 'on 5 May', ar: 'في ٥ مايو' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'We meet ___ Friday.',
          opts: ['on', 'in'],
          a: 0,
          why: 'الأيام بناخدها on.',
        },
      },
      {
        h: 'in: الشهر والسنة والفترة',
        body: ['in + الشهر، السنة، الفصل، وفترات اليوم زي in the morning.'],
        ex: [
          { en: 'in July', ar: 'في يوليو' },
          { en: 'in the morning', ar: 'في الصبح' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'My birthday is ___ August.',
          opts: ['in', 'on'],
          a: 0,
          why: 'الشهور بناخدها in.',
        },
      },
    ],
    errors: [
      { bad: 'in Monday', good: 'on Monday', why: 'الأيام on.' },
      { bad: 'at July', good: 'in July', why: 'الشهور in.' },
      { bad: 'on 7 o\'clock', good: 'at 7 o\'clock', why: 'الساعة at.' },
    ],
    note: 'القاعدة باختصار: at للساعة، on لليوم، in للشهر والسنة. و in the morning بس on Friday morning.',
  },

  'countable': {
    goal: 'في آخر الدرس ده هتقدر تسأل «كام» صح، وتستخدم some و any و much و many صح.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'How ___ money do you have?',
      opts: ['much', 'many'],
      a: 0,
      why: 'money غير معدود، فبنستخدم much.',
    },
    parts: [
      {
        h: 'معدود وغير معدود',
        body: ['المعدود بنعدّه: book / books. غير المعدود مش بنعدّه: water, money, information.'],
        ex: [
          { en: 'three books', ar: 'تلات كتب', why: 'معدود' },
          { en: 'some water', ar: 'شوية مياه', why: 'غير معدود' },
        ],
        check: {
          q: 'أنهي كلمة غير معدودة؟',
          qen: 'I need some ___.',
          opts: ['information', 'books'],
          a: 0,
          why: 'information مش بتتجمع ومش بتتعد.',
        },
      },
      {
        h: 'much ولا many؟',
        body: ['many مع المعدود، و much مع غير المعدود، والاتنين أكتر في النفي والسؤال.'],
        ex: [
          { en: 'How many books?', ar: 'كام كتاب؟' },
          { en: 'How much water?', ar: 'قد إيه مياه؟' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'How ___ students are there?',
          opts: ['many', 'much'],
          a: 0,
          why: 'students معدود، فـ many.',
        },
      },
      {
        h: 'some و any و a lot of',
        body: ['some في المثبت، any في النفي والسؤال، a lot of مع الاتنين.'],
        ex: [
          { en: 'I have some friends.', ar: 'عندي شوية أصحاب.' },
          { en: "I don't have any money.", ar: 'معنديش فلوس.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'Do you have ___ questions?',
          opts: ['any', 'some'],
          a: 0,
          why: 'في السؤال بنستخدم any.',
        },
      },
    ],
    errors: [
      { bad: 'How many money?', good: 'How much money?', why: 'money غير معدود.' },
      { bad: 'I have much friends.', good: 'I have many friends.', why: 'friends معدود.' },
      { bad: 'I don\'t have some time.', good: "I don't have any time.", why: 'في النفي any.' },
    ],
  },

  'frequency': {
    goal: 'في آخر الدرس ده هتقدر تقول بتعمل حاجة قد إيه، وتحط ظرف التكرار في مكانه الصح.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'She ___ late for work.',
      opts: ['is always', 'always is'],
      a: 0,
      why: 'مع الفعل be، ظرف التكرار بييجي بعده.',
    },
    parts: [
      {
        h: 'الظروف ومعناها',
        table: {
          head: ['الظرف', 'المعنى'],
          rows: [
            ['always', 'دايمًا'],
            ['usually', 'عادةً'],
            ['often', 'كتير'],
            ['sometimes', 'ساعات'],
            ['never', 'أبدًا'],
          ],
        },
        body: ['الترتيب من الأكتر للأقل: always ثم usually ثم often ثم sometimes ثم never.'],
        check: {
          q: 'أنهي ظرف معناه «ساعات»؟',
          qen: 'I ___ go to the gym.',
          opts: ['sometimes', 'never'],
          a: 0,
          why: 'sometimes = ساعات.',
        },
      },
      {
        h: 'مكانه: قبل الفعل العادي',
        body: ['مع الفعل العادي، الظرف بييجي قبل الفعل.'],
        ex: [
          { en: 'I always get up early.', ar: 'بصحى بدري دايمًا.' },
          { en: 'She never eats meat.', ar: 'هي مابتكلش لحمة أبدًا.', why: 'never بتحل محل not' },
        ],
        check: {
          q: 'اختار الترتيب الصح.',
          qen: 'He ___ coffee in the morning.',
          opts: ['usually drinks', 'drinks usually'],
          a: 0,
          why: 'الظرف قبل الفعل العادي.',
        },
      },
      {
        h: 'مع be: بعده',
        body: ['لو الجملة فيها am / is / are، الظرف بييجي بعدهم.'],
        ex: [
          { en: 'She is always late.', ar: 'هي دايمًا متأخرة.' },
          { en: 'They are often busy.', ar: 'هما كتير مشغولين.' },
        ],
        check: {
          q: 'اختار الترتيب الصح.',
          qen: 'I ___ tired in the evening.',
          opts: ['am usually', 'usually am'],
          a: 0,
          why: 'مع be الظرف بعده.',
        },
      },
    ],
    errors: [
      { bad: 'I get up always early.', good: 'I always get up early.', why: 'الظرف قبل الفعل العادي.' },
      { bad: 'She always is late.', good: 'She is always late.', why: 'مع be الظرف بعده.' },
      { bad: 'I don\'t never eat meat.', good: 'I never eat meat.', why: 'never بتحل محل not، مينفعش الاتنين.' },
    ],
  },

  'relative': {
    goal: 'في آخر الدرس ده هتقدر توصف شخص أو حاجة أو مكان بجملة وصلة.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'The man ___ lives next door is a doctor.',
      opts: ['who', 'which'],
      a: 0,
      why: 'الوصف لشخص، فبنستخدم who.',
    },
    parts: [
      {
        h: 'who للناس',
        body: ['who بتربط وصف الشخص بالشخص نفسه.'],
        ex: [
          { en: 'The man who lives next door is a doctor.', ar: 'الراجل اللي ساكن جنبي دكتور.' },
          { en: 'The woman who called you is my sister.', ar: 'الست اللي اتصلت بيك أختي.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'The teacher ___ teaches us is very kind.',
          opts: ['who', 'which'],
          a: 0,
          why: 'teacher شخص، فـ who.',
        },
      },
      {
        h: 'which للأشياء',
        body: ['which بتربط وصف الحاجة بالحاجة.'],
        ex: [
          { en: 'The book which I bought is good.', ar: 'الكتاب اللي اشتريته حلو.' },
          { en: 'The phone which broke was new.', ar: 'التليفون اللي باظ كان جديد.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'This is the car ___ I want.',
          opts: ['which', 'who'],
          a: 0,
          why: 'car حاجة، فـ which.',
        },
      },
      {
        h: 'where للأماكن',
        body: ['where بتربط الوصف بالمكان.'],
        ex: [
          { en: 'This is the house where I was born.', ar: 'ده البيت اللي اتولدت فيه.' },
          { en: 'The shop where I work is small.', ar: 'المحل اللي بشتغل فيه صغير.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'That is the school ___ my father studied.',
          opts: ['where', 'which'],
          a: 0,
          why: 'school مكان، فـ where.',
        },
      },
    ],
    errors: [
      { bad: 'The man which lives here.', good: 'The man who lives here.', why: 'الناس who.' },
      { bad: 'The book who I read.', good: 'The book which I read.', why: 'الأشياء which.' },
      { bad: 'The house which I was born.', good: 'The house where I was born.', why: 'الأماكن where.' },
    ],
  },

  'adverbs': {
    goal: 'في آخر الدرس ده هتقدر تفرّق بين الصفة والظرف وتستخدم كل واحد في مكانه.',
    diag: {
      q: 'جرّب دي قبل ما تقرا.',
      qen: 'She speaks English very ___.',
      opts: ['good', 'well'],
      a: 1,
      why: 'بنوصف الفعل speak، فبنستخدم ظرف: well.',
    },
    parts: [
      {
        h: 'الصفة توصف اسم',
        body: ['الصفة بتيجي قبل الاسم أو بعد be، وبتوصف الشخص أو الحاجة.'],
        ex: [
          { en: 'a quick answer', ar: 'إجابة سريعة' },
          { en: 'She is careful.', ar: 'هي حريصة.' },
        ],
        check: {
          q: 'أنهي جملة فيها صفة؟',
          qen: 'He is a ___ driver.',
          opts: ['careful', 'carefully'],
          a: 0,
          why: 'بنوصف driver (اسم)، فصفة.',
        },
      },
      {
        h: 'الظرف يوصف فعل',
        body: ['الظرف بيتكون غالبًا بزيادة ly، وبيوصف طريقة عمل الحاجة.'],
        ex: [
          { en: 'He drives carefully.', ar: 'بيسوق بحرص.' },
          { en: 'She answered quickly.', ar: 'جاوبت بسرعة.' },
        ],
        check: {
          q: 'اختار الصح.',
          qen: 'Please speak ___.',
          opts: ['slow', 'slowly'],
          a: 1,
          why: 'بنوصف الفعل speak، فظرف slowly.',
        },
      },
      {
        h: 'شواذ مهمة',
        table: {
          head: ['الصفة', 'الظرف'],
          rows: [
            ['good', 'well'],
            ['fast', 'fast'],
            ['hard', 'hard'],
            ['late', 'late'],
          ],
        },
        body: ['good ظرفها well، ومش goodly. و fast و hard مش بيتغيروا.'],
        check: {
          q: 'اختار الصح.',
          qen: 'He works ___.',
          opts: ['hard', 'hardly'],
          a: 0,
          why: 'hard ظرف بمعنى بجد. hardly معناها تقريبًا مش، وده مختلف.',
        },
      },
    ],
    errors: [
      { bad: 'She sings good.', good: 'She sings well.', why: 'بنوصف الفعل بظرف: well.' },
      { bad: 'He is a carefully driver.', good: 'He is a careful driver.', why: 'قبل الاسم صفة.' },
      { bad: 'I work hardly.', good: 'I work hard.', why: 'hardly معناها تقريبًا مش، مش بجد.' },
    ],
  },
});

/* ---------- رسومات الزمن (SVG) ---------- */
(function () {
  const V = {
    'present-simple': 'habit',
    'present-continuous': 'now',
    'past-simple': 'past',
    'past-continuous': 'pastbar',
    'present-perfect': 'result',
    'past-perfect': 'pastbar',
    'future-will': 'future',
    'future-going-to': 'plan',
  };
  Object.keys(V).forEach((id) => { const g = GUIDE[id]; if (g && g.parts && g.parts[0]) g.parts[0].visual = svgTime(V[id]); });
})();
/* ================= مولّد أسئلة القواعد (نسخة 2) =================
   كل سؤال مربوط بقاعدة الدرس اللي هو جواه، والاختيارات كلها من نفس النقطة.
   مفيش حشو عشوائي زي is / are في درس المقارنة.
*/
function Q(q, correct, wrongs, why) {
  const seen = new Set([String(correct).toLowerCase()]);
  const w = [];
  (wrongs || []).forEach((x) => { const k = String(x).toLowerCase(); if (!seen.has(k)) { seen.add(k); w.push(x); } });
  const opts = shuffleIn([correct, ...w.slice(0, 3)]);
  return { q: q, opts: opts, a: opts.indexOf(correct), why: why, kind: 'mcq', sec: 'grammar' };
}
const GS = ['I', 'you', 'he', 'she', 'we', 'they'];
const GREG = ['work', 'play', 'watch', 'study', 'live', 'visit', 'help', 'clean'];
const GIRR = [['go', 'went', 'gone'], ['eat', 'ate', 'eaten'], ['see', 'saw', 'seen'], ['write', 'wrote', 'written'], ['take', 'took', 'taken'], ['buy', 'bought', 'bought'], ['come', 'came', 'come'], ['make', 'made', 'made']];
const GADJ = [['big', 'bigger', 'the biggest'], ['easy', 'easier', 'the easiest'], ['good', 'better', 'the best'], ['bad', 'worse', 'the worst'], ['happy', 'happier', 'the happiest'], ['hot', 'hotter', 'the hottest'], ['fast', 'faster', 'the fastest']];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const is3 = (s) => s === 'he' || s === 'she' || s === 'it';
function ing2(v) { return /e$/.test(v) ? v.slice(0, -1) + 'ing' : v + 'ing'; }
const IRRP = { go: 'went', eat: 'ate', see: 'saw', write: 'wrote', take: 'took', buy: 'bought', come: 'came', make: 'made' };
function past(v) {
  if (IRRP[v]) return IRRP[v];
  if (/e$/.test(v)) return v + 'd';
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + 'ied';
  if (/^[^aeiou]*[aeiou][bdgklmnprst]$/.test(v)) return v + v.slice(-1) + 'ed';
  return v + 'ed';
}
const VPH = {
  work: 'in an office', play: 'football', watch: 'a film', study: 'for the exam',
  live: 'in Cairo', visit: 'my uncle', help: 'my mother', clean: 'the room',
  go: 'to the market', eat: 'lunch at two', see: 'a good film', write: 'an email',
  take: 'the bus', buy: 'a new phone', come: 'late', make: 'a cake',
};
const SUBJ3 = ['he', 'she', 'it'];
/* فعل + معموله، عشان الجملة تبقى كاملة المعنى */
const CONTV = [['work', 'in an office'], ['play', 'football'], ['watch', 'a film'], ['study', 'for the exam'], ['live', 'in Cairo'], ['write', 'an email'], ['make', 'a cake'], ['clean', 'the room']];
const IRROBJ = { go: 'to the market', eat: 'lunch', see: 'the film', write: 'the email', take: 'the bus', buy: 'a new phone', come: 'home', make: 'a cake' };
const CMPADJ = [['big', 'bigger', 'the biggest'], ['small', 'smaller', 'the smallest'], ['cheap', 'cheaper', 'the cheapest'], ['heavy', 'heavier', 'the heaviest'], ['fast', 'faster', 'the fastest'], ['good', 'better', 'the best'], ['bad', 'worse', 'the worst']];
const SUPADJ = [['hot', 'hotter', 'the hottest'], ['cold', 'colder', 'the coldest'], ['busy', 'busier', 'the busiest'], ['good', 'better', 'the best'], ['bad', 'worse', 'the worst']];


const GENGEN = {
  'present-simple': () => pick([
    () => { const s = pick(GS), v = pick(GREG), ok = sForm(v, s);
      return Q(`${cap(s)} ___ ${v === 'watch' ? 'TV' : 'every day'}. (${v})`, ok,
        is3(s) ? [v, 'is ' + v, 'is ' + ing2(v)] : [sForm(v, 'he'), 'is ' + ing2(v), 'did ' + v],
        is3(s) ? `مع ${s} الفعل بياخد s: ${ok}.` : `مع ${s} الفعل بيبقى زي ما هو: ${ok}.`); },
    () => { const s = pick(['he', 'she', 'it']), v = pick(['finish', 'watch', 'go', 'study']);
      const ok = sForm(v, s);
      return Q(`${cap(s)} ___ ${s === 'it' ? 'the work' : 'his work'} every morning. (${v})`, ok, [v, v + 's', ing2(v)],
        `${v} نهايتها حرف بياخد es، فمع ${s} بتبقى ${ok}.`); },
    () => { const s = pick(GS);
      const ok = is3(s) ? "doesn't like" : "don't like";
      return Q(`${cap(s)} ___ fish.`, ok, [is3(s) ? "don't like" : "doesn't like", is3(s) ? "doesn't likes" : "don't likes", 'not like'],
        `النفي: ${is3(s) ? "doesn't" : "don't"} + الفعل الأصلي like.`); },
    () => { const s = pick(GS), v = pick(GREG);
      const ok = is3(s) ? 'Does' : 'Do';
      return Q(`___ ${s} ${v} every day?`, ok, [is3(s) ? 'Do' : 'Does', 'Is', 'Are'],
        `السؤال في المضارع البسيط بـ ${ok} + الفاعل + الفعل الأصلي.`); },
    () => Q('أنهي جملة صح عن روتين؟', 'She works in a bank.', ['She work in a bank.', 'She is work in a bank.', 'She working in a bank.'],
      'he / she / it بياخدوا s، والفعل العادي مش بياخد is.'),
  ]),

  'present-continuous': () => pick([
    () => { const s = pick(GS), v = pick(CONTV); const be = s === 'I' ? 'am' : is3(s) ? 'is' : 'are';
      return Q(`${cap(s)} ___ ${ing2(v[0])} ${v[1]} now. (${v[0]})`, be, ['be', s === 'I' ? 'is' : 'am', 'are'],
        `مع ${s} بنستخدم ${be} + الفعل + ing.`); },
    () => { const v = pick(['write', 'take', 'play', 'study']);
      const ok = ing2(v);
      return Q(`He is ___ right now. (${v})`, ok, [v, v + 'eing', v + 'ing'],
        `إملاء الـ ing: ${v} → ${ok}.`); },
    () => { const s = pick(GS), v = pick(GREG); const be = s === 'I' ? 'am' : is3(s) ? 'is' : 'are';
      const beCap = cap(be);
      return Q(`___ ${s} ${ing2(v)} now?`, beCap, [beCap === 'Am' ? 'Is' : 'Am', 'Do', 'Does'],
        `السؤال في المستمر بتبدأ بـ ${be} (في أول الجملة بنكتبها ${beCap}).`); },
    () => Q('أنهي جملة عن حاجة بتحصل دلوقتي؟', "She's studying now.", ['She studies now.', 'She study now.', 'She is study now.'],
      'دلوقتي = am / is / are + الفعل + ing.'),
    () => { const s = pick(GS), v = pick(CONTV); const be = s === 'I' ? 'am' : is3(s) ? 'is' : 'are';
      return Q(`${cap(s)} ___ ${ing2(v[0])} ${v[1]} this week. (${v[0]})`, be, ['does', 'do', 'be'],
        `الفعل + ing لازم قبله ${be}.`); },
  ]),

  'past-simple': () => pick([
    () => { const s = pick(GS), v = pick(GREG); const ok = past(v);
      return Q(`${cap(s)} ___ ${VPH[v]} yesterday. (${v})`, ok,
        [v, v + 'ed', 'did ' + v],
        `ماضي ${v} = ${ok}${v === 'study' ? ' (الـ y بتتحول i)' : v === 'live' ? ' (بنشيل الـ e وبنزود d)' : ''}.`); },
    () => { const s = pick(GS), v = pick(Object.keys(IRRP)); const ok = IRRP[v];
      return Q(`${cap(s)} ___ ${VPH[v]} last week. (${v})`, ok, [v, v + 'ed', 'did ' + v],
        `${v} فعل شاذ، ماضيه ${ok}.`); },
    () => { const s = pick(GS), v = pick(GREG);
      return Q(`${cap(s)} ___ ${v} yesterday. (نفي)`, "didn't", ['don\'t', "doesn't", 'not'],
        'نفي الماضي: didn\'t + الفعل الأصلي.'); },
    () => { const v = pick(GREG);
      return Q(`___ you ${v} ${VPH[v]} yesterday?`, 'Did', ['Do', 'Does', 'Was'],
        'السؤال في الماضي: Did + الفاعل + الفعل الأصلي.'); },
    () => Q('أنهي جملة صح في الماضي؟', 'I studied for two hours.', ['I studyed for two hours.', 'I did studied for two hours.', 'I was study for two hours.'],
      'study → studied، وبعد did الفعل بيرجع أصلي.'),
    () => Q('أنهي جملة إملاءها صح؟', 'She lived in Cairo last year.', ['She liveed in Cairo last year.', 'She livd in Cairo last year.', 'She living in Cairo last year.'],
      'live نهايتها e، فبنزود d بس: lived.'),
  ]),

  'past-continuous': () => pick([
    () => { const s = pick(GS), v = pick(CONTV); const be = (s === 'I' || is3(s)) ? 'was' : 'were';
      return Q(`At 8 o'clock, ${s} ___ ${ing2(v[0])} ${v[1]}. (${v[0]})`, be, [be === 'was' ? 'were' : 'was', 'did', 'is'],
        `مع ${s} بنستخدم ${be} + الفعل + ing.`); },
    () => Q('أنهي جملة معناها إن الحاجة كانت شغالة وحد قطعها؟', 'I was cooking when he called.', ['I cooked when he called.', 'I am cooking when he called.', 'I was cook when he called.'],
      'المستمر للحاجة اللي كانت شغالة، والبسيط للحاجة اللي قطعتها.'),
    () => { const s = pick(GS), v = pick(CONTV); const be = (s === 'I' || is3(s)) ? 'was' : 'were';
      return Q(`${cap(s)} ___ ${ing2(v[0])} ${v[1]} at 9 pm. (${v[0]})`, be, ['did', 'is', 'were'],
        `ماضي مستمر = ${be} + الفعل + ing.`); },
    () => Q('اختار النفي الصح.', "She wasn't working yesterday.", ['She didn\'t working yesterday.', 'She not was working yesterday.', 'She wasn\'t work yesterday.'],
      'النفي في المستمر: was / were + not + الفعل + ing.'),
  ]),

  'present-perfect': () => pick([
    () => { const s = pick(GS), p = pick(GIRR); const aux = is3(s) ? 'has' : 'have';
      return Q(`${cap(s)} ___ ${p[2]} ${IRROBJ[p[0]] || 'that'} already. (${p[1]})`, aux, [is3(s) ? 'have' : 'has', p[1], 'is'],
        `المضارع التام = ${aux} + التصريف التالت (${p[2]}).`); },
    () => { const s = pick(GS), p = pick(GIRR); const aux = is3(s) ? 'has' : 'have';
      return Q(`${cap(s)} ___ never eaten sushi.`, aux, [p[1], 'did', is3(s) ? 'have' : 'has'],
        `مع never بنستخدم ${aux} + التصريف التالت.`); },
    () => Q('أنهي جملة خبرة في الحياة؟', 'I have visited Paris twice.', ['I visited Paris twice last year.', 'I visit Paris twice.', 'I am visiting Paris twice.'],
      'الخبرة من غير وقت محدد = مضارع تام.'),
    () => Q('اختار الصح.', "She hasn't called yet.", ['She didn\'t called yet.', 'She hasn\'t call yet.', 'She hasn\'t calling yet.'],
      'بعد hasn\'t بنستخدم التصريف التالت called.'),
    () => { const p = pick(GIRR);
      return Q(`They have just ___ ${IRROBJ[p[0]] || 'that'}.`, p[2], [p[1], p[0], p[0] + 'ing'],
        `بعد have بنستخدم التصريف التالت: ${p[0]} → ${p[2]}.`); },
  ]),

  'past-perfect': () => pick([
    () => { const p = pick(GIRR);
      return Q(`She ___ ${p[2]} ${IRROBJ[p[0]] || 'that'} before he arrived. (${p[1]})`, 'had', ['has', 'have', 'was'],
        'الحاجة الأقدم في الماضي = had + التصريف التالت.'); },
    () => Q('أنهي حاجة حصلت الأول؟', 'The train had left when we arrived.', ['The train left when we arrived.', 'The train was leaving when we arrived.', 'The train leaves when we arrived.'],
      'had left معناها إن القطر مشي قبل ما نوصل.'),
    () => Q('اختار الصح.', 'By the time we arrived, they had finished.', ['By the time we arrived, they have finished.', 'By the time we arrived, they finished already.', 'By the time we arrived, they had finish.'],
      'By the time + ماضي، والحدث الأقدم had + التصريف التالت.'),
    () => { const p = pick(GIRR);
      return Q(`I had ___ before he came. (${p[1]})`, p[2], [p[1], p[0], p[0] + 'ed'],
        `بعد had التصريف التالت: ${p[2]}.`); },
  ]),

  'future-will': () => pick([
    () => { const pr = pick([['help', 'you'], ['call', 'you'], ['come', 'with you'], ['wait', 'for you']]);
      return Q(`Don't worry, I ___ ${pr[0]} ${pr[1]}.`, 'will', ['am', 'did', 'was'],
        'الوعد والقرار اللحظي بـ will + الفعل الأصلي.'); },
    () => { const s = pick(GS), v = pick(['work', 'play', 'watch', 'study', 'visit', 'help', 'clean', 'make']);
      return Q(`${cap(s)} will ___ ${VPH[v]} tomorrow. (${v})`, v, [sForm(v, 'he'), 'to ' + v, ing2(v)],
        'بعد will الفعل أصلي، من غير to ومن غير s.'); },
    () => Q('اختار النفي الصح.', "He won't come tonight.", ['He doesn\'t will come tonight.', 'He won\'t comes tonight.', 'He not will come tonight.'],
      'نفي المستقبل = won\'t + الفعل الأصلي.'),
    () => Q('أنهي جملة توقع؟', 'I think it will rain.', ['I think it rains tomorrow.', 'I think it is rain.', 'I think it will rains.'],
      'التوقع بـ will + الفعل الأصلي.'),
  ]),

  'future-going-to': () => pick([
    () => { const s = pick(GS); const be = s === 'I' ? 'am' : is3(s) ? 'is' : 'are';
      return Q(`${cap(s)} ___ going to travel next week. (خطة)`, be, [be === 'am' ? 'is' : 'am', 'will', 'are'],
        `going to لازم قبلها ${be} مع ${s}.`); },
    () => { const v = pick(['work', 'play', 'watch', 'study', 'visit', 'clean', 'make']);
      return Q(`We are going to ___ ${VPH[v]} tonight. (${v})`, v, [ing2(v), 'to ' + v, sForm(v, 'he')],
        'بعد going to الفعل أصلي.'); },
    () => Q('أنهي جملة خطة متفق عليها؟', "I'm going to start a course next month.", ["I'll start a course next month.", "I start a course next month.", "I'm start a course next month."],
      'الخطة اللي قررتها قبل الكلام بـ going to.'),
    () => Q('اختار السؤال الصح.', 'Are you going to come?', ['Do you going to come?', 'Will you going to come?', 'Are you go to come?'],
      'السؤال بـ be + الفاعل + going to + الفعل.'),
  ]),

  'comparatives': () => pick([
    () => { const a = pick(CMPADJ);
      return Q(`This bag is ___ than that one. (${a[0]})`, a[1], [a[2], 'more ' + a[0], a[0]],
        `مقارنة ${a[0]} = ${a[1]}.`); },
    () => Q('اختار الصح.', 'She is taller than me.', ['She is more taller than me.', 'She is tallest than me.', 'She is taller that me.'],
      'المقارنة: صفة + er + than، ومفيش more مع er.'),
    () => Q('أنهي جملة مقارنة بين اتنين؟', 'This book is more interesting than that one.', ['This book is the most interesting.', 'This book is interestinger than that one.', 'This book is more interesting that one.'],
      'الصفة الطويلة بتاخد more + than.'),
    () => { const a = pick(CMPADJ);
      return Q(`My phone is ___ than yours. (${a[0]})`, a[1], [a[0], a[2], 'most ' + a[0]],
        `${a[0]} مقارنتها ${a[1]}.`); },
  ]),

  'superlatives': () => pick([
    () => { const a = pick(SUPADJ);
      return Q(`It is ___ day of the year. (${a[0]})`, a[2], [a[1], 'more ' + a[0], a[0]],
        `تفضيل ${a[0]} بين مجموعة = ${a[2]}.`); },
    () => Q('اختار الصح.', 'He is the best player in the team.', ['He is the better player in the team.', 'He is best player in the team.', 'He is the goodest player in the team.'],
      'التفضيل لازم the، و good شاذة → the best.'),
    () => Q('أنهي جملة تفضيل؟', 'It is the hottest day of the year.', ['It is hotter day of the year.', 'It is the most hot day of the year.', 'It is hot day of the year.'],
      'التفضيل: the + الصفة + est، ومفيش most مع est.'),
    () => Q('اختار الصح.', 'This is the most beautiful place here.', ['This is the beautifulest place here.', 'This is the more beautiful place here.', 'This is most beautiful place here.'],
      'الصفة الطويلة في التفضيل: the most + الصفة.'),
  ]),

  'modals': () => pick([
    () => Q('أنهي جملة قدرة؟', 'She can speak three languages.', ['She cans speak three languages.', 'She can to speak three languages.', 'She can speaks three languages.'],
      'can + الفعل الأصلي، من غير to ومن غير s.'),
    () => Q('اختار الصح للقانون.', 'You must wear a seat belt.', ['You must to wear a seat belt.', 'You musts wear a seat belt.', 'You must wearing a seat belt.'],
      'must + الفعل الأصلي.'),
    () => Q('أنهي جملة نصيحة؟', 'You should rest.', ['You should to rest.', 'You should rests.', 'You should resting.'],
      'should + الفعل الأصلي للنصيحة.'),
    () => Q('ممنوع تدخن هنا. اختار الجملة الصح.', "You mustn't smoke here.", ["You don't have to smoke here.", "You shouldn't to smoke here.", "You mustn't to smoke here."],
      "mustn't = ممنوع. don't have to = مش لازم، وده معنى مختلف."),
  ]),

  'conditionals': () => pick([
    () => Q('النوع الأول: اختار الصح.', 'If it rains tomorrow, we will stay home.', ['If it will rain tomorrow, we will stay home.', 'If it rained tomorrow, we will stay home.', 'If it rains tomorrow, we stay home.'],
      'الشرط الأول: if + مضارع بسيط، والنتيجة will + فعل.'),
    () => Q('النوع التاني: اختار الصح.', 'If I had money, I would buy a car.', ['If I have money, I would buy a car.', 'If I would have money, I would buy a car.', 'If I had money, I will buy a car.'],
      'الشرط التاني: if + ماضي بسيط، والنتيجة would + فعل.'),
    () => Q('النوع التالت: اختار الصح.', 'If I had studied, I would have passed.', ['If I studied, I would have passed.', 'If I had studied, I would passed.', 'If I have studied, I would have passed.'],
      'الشرط التالت: if + had + التصريف التالت، والنتيجة would have + التصريف التالت.'),
    () => Q('اختار الصح.', 'If you are late, we will start without you.', ['If you will be late, we will start without you.', 'If you are late, we start without you.', 'If you were late, we will start without you.'],
      'بعد if مفيش will.'),
  ]),

  'passive': () => pick([
    () => Q('مضارع مجهول: اختار الصح.', 'English is spoken all over the world.', ['English speaks all over the world.', 'English is speaking all over the world.', 'English spoken all over the world.'],
      'مضارع مجهول = is / are + التصريف التالت.'),
    () => Q('ماضي مجهول: اختار الصح.', 'The school was built in 1990.', ['The school built in 1990.', 'The school was build in 1990.', 'The school is built in 1990.'],
      'ماضي مجهول = was / were + التصريف التالت.'),
    () => { const p = pick(GIRR);
      return Q(`The cake was ___ by my mother. (${p[0]})`, p[2], [p[1], p[0], p[0] + 'ed'],
        `بعد was بنستخدم التصريف التالت: ${p[2]}.`); },
    () => Q('أنهي جملة مش ينفع تتحول لمجهول؟', 'It happened yesterday.', ['The window was broken.', 'English is spoken here.', 'The house was built in 1990.'],
      'happen فعل مش متعدي، فمفيش مفعول يتحول لفاعل.'),
  ]),

  'reported-speech': () => pick([
    () => Q('"I am tired," he said. → He said he ___ tired.', 'was', ['is', 'were', 'be'],
      'في الكلام المنقول الماضي بيرجع: am → was.'),
    () => Q('"I will come," she said. → She said she ___ come.', 'would', ['will', 'can', 'did'],
      'will → would في الكلام المنقول.'),
    () => Q('"I can swim," he said. → He said he ___ swim.', 'could', ['can', 'will', 'would'],
      'can → could.'),
    () => Q('اختار الصح.', 'He told me he was busy.', ['He said me he was busy.', 'He told that he was busy.', 'He told to me he was busy.'],
      'told لازم بعدها المفعول، و said من غير مفعول.'),
    () => Q('"I lost my keys," he said. → He said he ___ his keys.', 'had lost', ['lost', 'has lost', 'loses'],
      'الماضي البسيط بيرجع ماضي تام في النقل.'),
  ]),

  'questions': () => pick([
    () => Q('___ she live in Cairo?', 'Does', ['Do', 'Is', 'Are'],
      'مع she في المضارع البسيط بنبدأ بـ Does + الفعل الأصلي.'),
    () => Q('___ you like coffee?', 'Do', ['Does', 'Are', 'Is'],
      'مع you بنبدأ بـ Do.'),
    () => Q('___ they go to school yesterday?', 'Did', ['Do', 'Does', 'Were'],
      'السؤال عن الماضي بـ Did + الفعل الأصلي.'),
    () => Q('___ you tired?', 'Are', ['Do', 'Does', 'Is'],
      'tired صفة، فالسؤال بـ be: Are you tired?'),
    () => Q('اختار السؤال الصح.', 'Where do you live?', ['Where you live?', 'Where does you live?', 'Where are you live?'],
      'سؤال wh- محتاج do مع الفعل العادي.'),
  ]),

  'articles': () => pick([
    () => Q('I need ___ umbrella.', 'an', ['a', 'the', '(بدون أداة)'],
      'umbrella بتبدأ بصوت متحرك → an.'),
    () => Q('She is ___ engineer.', 'an', ['a', 'the', '(بدون أداة)'],
      'المهن المفردة بتاخد a / an، و engineer بتبدأ بحركة → an.'),
    () => Q('Please close ___ door.', 'the', ['a', 'an', '(بدون أداة)'],
      'الباب معروف بينا → the.'),
    () => Q('I drink ___ water every day.', 'some', ['a', 'an', 'many'],
      'water غير معدود، فبنستخدم some في المثبت.'),
    () => Q('He waited for ___ hour.', 'an', ['a', 'the', '(بدون أداة)'],
      'hour الـ h صامتة، فالصوت متحرك → an.'),
  ]),

  'prepositions-time': () => pick([
    () => Q('The class starts ___ nine o\'clock.', 'at', ['on', 'in', 'by'],
      'الساعة بناخدها at.'),
    () => Q('We meet ___ Friday.', 'on', ['in', 'at', 'by'],
      'الأيام بناخدها on.'),
    () => Q('My birthday is ___ August.', 'in', ['on', 'at', 'by'],
      'الشهور بناخدها in.'),
    () => Q('I get up early ___ the morning.', 'in', ['on', 'at', 'by'],
      'فترات اليوم: in the morning.'),
    () => Q('We arrived ___ 2019.', 'in', ['on', 'at', 'by'],
      'السنين بناخدها in.'),
  ]),

  'countable': () => pick([
    () => Q('How ___ money do you have?', 'much', ['many', 'long', 'old'],
      'money غير معدود → how much.'),
    () => Q('How ___ books did you buy?', 'many', ['much', 'long', 'old'],
      'books معدود → how many.'),
    () => Q('Do you have ___ questions?', 'any', ['some', 'much', 'a'],
      'في السؤال بنستخدم any.'),
    () => Q('I have ___ friends in Cairo.', 'some', ['any', 'much', 'a lot'],
      'في المثبت بنستخدم some مع المعدود.'),
    () => Q('أنهي كلمة غير معدودة؟', 'information', ['books', 'chairs', 'cars'],
      'information مش بتتجمع ومش بتتعد.'),
  ]),

  'frequency': () => pick([
    () => { const s = pick(GS), adv = pick(['always', 'usually', 'often', 'sometimes', 'never']);
      const ok = `${adv} ${sForm('get', s)} up early`;
      return Q(`${cap(s)} ___.`, ok,
        [`${adv} get up early`, `${adv} gets up early`, `${adv} to get up early`],
        `ظرف التكرار قبل الفعل، والفعل بياخد s مع he / she / it: ${sForm('get', s)}.`); },
    () => { const s = pick(GS), adv = pick(['always', 'usually', 'often', 'sometimes', 'never']);
      const be = s === 'I' ? 'am' : is3(s) ? 'is' : 'are';
      const okBe = `${be} ${adv}`;
      return Q(`${cap(s)} ___ late for work. (be)`, okBe,
        [`${adv} ${be}`, `${adv} be`, `${be === 'is' ? 'are' : 'is'} ${adv}`],
        `مع ${s} بنستخدم ${be}، وظرف التكرار بييجي بعده: ${okBe}.`); },
    () => Q('اختار الصح.', 'He never eats meat.', ['He doesn\'t never eat meat.', 'He never eat meat.', 'He never eats not meat.'],
      'never بتحل محل not، والفعل بياخد s مع he.'),
    () => Q('أنهي ظرف معناه «ساعات»؟', 'sometimes', ['always', 'never', 'usually'],
      'sometimes = ساعات، وهي أقل من often.'),
    () => { const s = pick(['they', 'we', 'you']);
      return Q(`${cap(s)} ___ busy on Mondays. (be)`, 'are usually', ['usually are', 'is usually', 'usually'],
        `مع ${s} بنستخدم are، والظرف بعده.`); },
  ]),

  'relative': () => pick([
    () => Q('The man ___ lives next door is a doctor.', 'who', ['which', 'where', 'what'],
      'who للناس.'),
    () => Q('The book ___ I bought is very good.', 'which', ['who', 'where', 'what'],
      'which للأشياء.'),
    () => Q('This is the house ___ I was born.', 'where', ['who', 'which', 'what'],
      'where للأماكن.'),
    () => Q('اختار الصح.', 'The woman who called you is my sister.', ['The woman which called you is my sister.', 'The woman where called you is my sister.', 'The woman what called you is my sister.'],
      'الوصف لشخص → who.'),
  ]),

  'adverbs': () => pick([
    () => Q('She speaks English very ___.', 'well', ['good', 'goodly', 'better'],
      'بنوصف الفعل speak، فبنستخدم ظرف: well.'),
    () => Q('He is a ___ driver.', 'careful', ['carefully', 'care', 'carefuly'],
      'قبل الاسم بنستخدم صفة.'),
    () => Q('Please speak ___.', 'slowly', ['slow', 'slowness', 'slower'],
      'بنوصف الفعل speak بظرف: slowly.'),
    () => Q('He works ___ every day.', 'hard', ['hardly', 'hardly ever', 'harder'],
      'hard ظرف بمعنى بجد، و hardly معناها تقريبًا مش.'),
    () => Q('The train arrived ___.', 'late', ['lately', 'later', 'latest'],
      'late = متأخر. lately = مؤخرًا، وده معنى مختلف.'),
  ]),
};

/* استبدال المولّد القديم */
GRAMMAR_LESSONS.forEach((L) => { if (GENGEN[L.id]) L.gen = () => GENGEN[L.id]()(); });
/* ================= شرح المهارات الستة (الوحدة ١) =================
   كل مهارة ليها شكلها: كارت كلمة للمفردات، نص واستراتيجية للقراءة،
   جمل وتدريب أذن للاستماع، نموذج وتشريح للكتابة، صوت وبوق للفظ، وموقف وجمل للتحدث.
*/
Object.assign(GUIDE, {
  'word:1': {
    goal: 'في آخر الدرس ده هتعرف تستخدم ٦ كلمات تحيات وتعريف بالنفس في كلام حقيقي، مش تحفظها وخلاص.',
    diag: {
      q: 'جرّب الأول: إيه الفرق بين hello و hi؟',
      opts: ['hi أخف وأكتر بين الأصحاب', 'hello للأصحاب بس', 'مفيش فرق خالص'],
      a: 0,
      why: 'hi ودّية وأخف، hello تنفع في أي موقف رسمي أو عادي.',
    },
    parts: [
      {
        h: 'إزاي تتعلم كلمة صح (قبل الكلمات نفسها)',
        body: [
          'الكلمة بتتحفظ بأربع حاجات مع بعض: شكلها، معناها، نطقها، وجملة واحدة إنت اللي بتقولها.',
          'لو حفظت الكلمة لوحدها هتنساها. لو حفظتها جوه جملة عن حياتك، هتفضل معاك.',
        ],
        ex: [
          { en: 'hello', ar: 'أهلاً / مرحبا', why: 'تنفع في أي وقت ومع أي حد' },
          { en: 'Hi, I am Omar.', ar: 'هاي، أنا عمر.', why: 'جملة تعريف كاملة' },
        ],
        check: {
          q: 'إيه أحسن طريقة تحفظ بيها كلمة جديدة؟',
          opts: ['كلمة ومعناها بس', 'كلمة ومعناها ونطقها وجملة من حياتك', 'ترجمتها بالعربي بس'],
          a: 1,
          why: 'الربط بجملة من حياتك هو اللي بيثبت الكلمة.',
        },
      },
      {
        h: 'كلمات التحية',
        body: ['hello تنفع في أي وقت. hi بين الأصحاب. good morning للصبح، good evening بعد الضهر.'],
        table: {
          head: ['الكلمة', 'المعنى', 'إمتى'],
          rows: [
            ['hello', 'أهلاً', 'أي وقت'],
            ['hi', 'هاي', 'مع الأصحاب'],
            ['good morning', 'صباح الخير', 'قبل الظهر'],
            ['good evening', 'مساء الخير', 'بعد الظهر'],
            ['good night', 'تصبح على خير', 'قبل النوم أو الوداع بالليل'],
          ],
        },
        ex: [
          { en: 'Good morning, Sara.', ar: 'صباح الخير يا سارة.', why: 'الصبح' },
          { en: 'Good night, see you tomorrow.', ar: 'تصبح على خير، أشوفك بكرة.', why: 'قبل النوم' },
        ],
        check: {
          q: 'الساعة ٩ بالليل وقبل ما تنام، تقول إيه؟',
          opts: ['good morning', 'good night'],
          a: 1,
          why: 'good night للوداع قبل النوم.',
        },
      },
      {
        h: 'كلمات التعريف بالنفس',
        body: ['my name is = اسمي. I am from = أنا من. nice to meet you = تشرفت بمعرفتك.'],
        ex: [
          { en: 'My name is Omar.', ar: 'اسمي عمر.', why: 'تعريف بالاسم' },
          { en: 'I am from Egypt.', ar: 'أنا من مصر.', why: 'تعريف بالبلد' },
          { en: 'Nice to meet you.', ar: 'تشرفت بمعرفتك.', why: 'أول مرة تتقابلوا' },
        ],
        check: {
          q: 'تقابل حد أول مرة، تقول إيه؟',
          opts: ['nice to meet you', 'good night'],
          a: 0,
          why: 'nice to meet you أول لقاء.',
        },
      },
      {
        h: 'السؤال عن الحال والرد',
        body: ['how are you? = إزيك. الرد: I am fine, thank you. وترجع تسأل: and you?'],
        ex: [
          { en: 'How are you?', ar: 'إزيك؟', why: 'سؤال عن الحال' },
          { en: "I'm fine, thank you. And you?", ar: 'أنا كويس، شكرًا. وأنت؟', why: 'رد كامل ويرجع السؤال' },
        ],
        check: {
          q: 'حد قالك How are you? ترد إيه؟',
          opts: ['My name is Ali.', "I'm fine, thank you.", 'Good night.'],
          a: 1,
          why: 'الرد على السؤال عن الحال.',
        },
      },
    ],
    errors: [
      { bad: 'I fine.', good: "I'm fine.", why: 'لازم فعل be: I am fine.' },
      { bad: 'My name Omar.', good: 'My name is Omar.', why: 'ناقص is.' },
      { bad: 'Good night, Sara. (الصبح)', good: 'Good morning, Sara.', why: 'good night للوداع بالليل، مش للصباح.' },
    ],
    note: 'نطق hello: /həˈloʊ/، التركيز على المقطع التاني. hi قصيرة /haɪ/.',
  },

  'read:1': {
    goal: 'في آخر الدرس ده هتقرا نص قصير وتعرف تجيب منه اسم ومكان ومعلومة، من غير ما تترجم كل كلمة.',
    diag: {
      q: 'جرّب الأول: أول حاجة بتعملها لما تقرا نص إنجليزي قصير؟',
      opts: ['تترجم كل كلمة', 'تدور على الأسماء والأماكن', 'تقرا بصوت عالي'],
      a: 1,
      why: 'القراءة السريعة على المعلومات (اسم، مكان، رقم) أسرع من الترجمة كلمة بكلمة.',
    },
    parts: [
      {
        h: 'استراتيجية: اقرا وأنت بتدور على حاجة',
        body: [
          'قبل ما تقرا، حدد إنت بتدور على إيه: اسم؟ مكان؟ وظيفة؟',
          'بعد كده اقرا مرة سريعة وأنت عينك على النوع ده بس. ده اسمه skimming.',
        ],
        ex: [
          { en: 'My name is Omar. I am from Egypt.', ar: 'اسمي عمر. أنا من مصر.', why: 'الاسم في أول جملة، والبلد بعد from' },
        ],
        check: {
          q: 'لو بتدور على البلد في نص، تدور على إيه؟',
          opts: ['الكلمة اللي بعد from', 'أول كلمة في النص', 'آخر كلمة'],
          a: 0,
          why: 'from + البلد.',
        },
      },
      {
        h: 'النص: First day',
        body: [
          'Hello! My name is Omar. I am from Egypt.',
          'This is my friend Sara. She is from Cairo.',
          'We are students. Nice to meet you!',
        ],
        ex: [
          { en: 'This is my friend Sara.', ar: 'دي صاحبتي سارة.', why: 'This is للتعريف بشخص قريب' },
          { en: 'We are students.', ar: 'إحنا طلبة.', why: 'we are للجمع' },
        ],
        check: {
          q: 'مين صاحب النص؟',
          opts: ['Omar', 'Sara', 'Ali'],
          a: 0,
          why: 'أول جملة: My name is Omar.',
        },
      },
      {
        h: 'كلمات مساعدة',
        table: {
          head: ['الكلمة', 'المعنى', 'ملاحظة'],
          rows: [
            ['friend', 'صاحب', 'friend = صاحب واحد، friends = أصحاب'],
            ['from', 'من', 'بتيجي قبل البلد'],
            ['student', 'طالب', 'الجمع students'],
            ['This is', 'ده / دي', 'للتعريف بشخص أو حاجة قريبة'],
          ],
        },
        body: ['مش محتاج تعرف كل كلمة. كلمة واحدة مش مفهومة مش هتوقف النص.'],
        check: {
          q: 'كلمة friend معناها إيه؟',
          opts: ['صاحب', 'مدرّس', 'طالب'],
          a: 0,
          why: 'friend = صاحب.',
        },
      },
      {
        h: 'الأسئلة على النص',
        body: ['السؤال في القراءة بيتحل بالرجوع لجملة واحدة بعينها، مش بالحفظ.'],
        ex: [
          { en: 'She is from Cairo.', ar: 'هي من القاهرة.', why: 'سؤال «سارة منين؟» إجابته هنا' },
        ],
        check: {
          q: 'سارة منين؟',
          opts: ['القاهرة', 'أسوان', 'اسكندرية'],
          a: 0,
          why: 'She is from Cairo.',
        },
      },
    ],
    errors: [
      { bad: 'She from Cairo.', good: 'She is from Cairo.', why: 'لازم is.' },
      { bad: 'We is students.', good: 'We are students.', why: 'we بتاخد are.' },
    ],
    note: 'اقرا النص مرة كاملة الأول من غير توقف، بعدها ارجع للأسئلة. التوقف عند كل كلمة بيقتل الفهم.',
  },

  'listen:1': {
    goal: 'في آخر الدرس ده هتسمع ٥ جمل قصيرة وتعرف تجيب منها المعلومة المطلوبة من أول أو تاني مرة سماع.',
    diag: {
      q: 'جرّب الأول: أول مرة تسمع جملة إنجليزي، إيه اللي تركز عليه؟',
      opts: ['كل كلمة بنفس الدرجة', 'الكلمات المهمة (اسم، وقت، مكان)', 'النطق بالتفصيل'],
      a: 1,
      why: 'الاستماع الفعّال بيدور على الكلمات المفتاحية، مش كل كلمة.',
    },
    parts: [
      {
        h: 'استراتيجية: اسمع مرتين',
        body: [
          'المرة الأولى: اسمع وأنت بتدور على الفكرة العامة بس.',
          'المرة التانية: اسمع وأنت بتدور على التفصيلة اللي السؤال عنها.',
        ],
        ex: [
          { en: 'Hello, my name is Sara.', ar: 'أهلاً، اسمي سارة.', why: 'الاسم بعد my name is' },
        ],
        check: {
          q: 'لو السؤال عن الاسم، بتسمع الكلمة اللي بعد إيه؟',
          opts: ['my name is', 'hello', 'thank you'],
          a: 0,
          why: 'الاسم بييجي بعد my name is.',
        },
      },
      {
        h: 'الجمل الأساسية ومعناها',
        table: {
          head: ['الجملة', 'المعنى', 'إمتى'],
          rows: [
            ['Hello, my name is Sara.', 'أهلاً، اسمي سارة', 'تعريف بالنفس'],
            ['Good morning, Mr Ali.', 'صباح الخير يا أستاذ علي', 'الصبح'],
            ['Nice to meet you.', 'تشرفت بمعرفتك', 'أول لقاء'],
            ['How are you?', 'إزيك؟', 'سؤال عن الحال'],
            ["I'm fine, thank you.", 'أنا كويس، شكرًا', 'الرد'],
            ['See you tomorrow.', 'أشوفك بكرة', 'وداع'],
          ],
        },
        ex: [
          { en: 'See you tomorrow.', ar: 'أشوفك بكرة.', why: 'وداع مع تحديد الوقت' },
        ],
        check: {
          q: 'سمعت «Good morning» — ده إمتى؟',
          opts: ['الصبح', 'بالليل', 'بعد الضهر'],
          a: 0,
          why: 'good morning للصباح.',
        },
      },
      {
        h: 'تدريب الأذن: الأصوات اللي بتتشابه',
        body: [
          'في الكلام السريع، الـ are بتنطق خفيفة جدًا: How are you بتسمعها /haʊ ə juː/.',
          'الـ I\'m بتنطق /aɪm/ كلمة واحدة، مش I am.',
        ],
        ex: [
          { en: "I'm fine.", ar: 'أنا كويس.', why: 'تنطق كلمة واحدة: /aɪm faɪn/' },
        ],
        check: {
          q: '«How are you?» بتتنطق إزاي في الكلام السريع؟',
          opts: ['how are you (كل كلمة واضحة)', 'haʊ ə juː (are خفيفة)'],
          a: 1,
          why: 'الكلام الطبيعي بيخفف are.',
        },
      },
    ],
    errors: [
      { bad: 'الاستماع للكلمة اللي متعرفشها ووقف السمع', good: 'كمّل وارجع لها في المرة التانية', why: 'الوقوف عند كلمة بيضيع الجملة كلها.' },
    ],
    note: 'لو سمعت جملة بسرعة، اسمعها تاني بسرعة أبطأ شوية من الزرار. مش عيب تسمع ٣ مرات.',
  },

  'write:1': {
    goal: 'في آخر الدرس ده هتكتب ٣ جمل صح عن نفسك: اسمك، بلدك، وإنك تشرفت بالمعرفة.',
    diag: {
      q: 'جرّب الأول: ترتيب الجملة الإنجليزية إيه؟',
      opts: ['فعل + فاعل + باقي', 'فاعل + فعل + باقي', 'أي ترتيب'],
      a: 1,
      why: 'الإنجليزي ترتيبه ثابت: فاعل + فعل + باقي الجملة.',
    },
    parts: [
      {
        h: 'تشريح الجملة: My name is Omar',
        body: ['كل جملة إنجليزية بتبدأ بالفاعل، بعده الفعل، بعده الباقي.'],
        table: {
          head: ['الفاعل', 'الفعل', 'الباقي'],
          rows: [
            ['My name', 'is', 'Omar'],
            ['I', 'am', 'from Egypt'],
            ['She', 'is', 'my friend'],
          ],
        },
        ex: [
          { en: 'My name is Omar.', ar: 'اسمي عمر.', why: 'فاعل + is + الاسم' },
        ],
        check: {
          q: 'أنهي ترتيب صح؟',
          opts: ['Omar is my name', 'My name is Omar'],
          a: 1,
          why: 'الفاعل الأول، وبعده الفعل.',
        },
      },
      {
        h: 'الحرف الكبير والنقطة',
        body: ['أول حرف في الجملة كبير دايمًا، وفي آخر الجملة نقطة. الاسم الأول للشخص كبير كمان.'],
        ex: [
          { en: 'I am from Egypt.', ar: 'أنا من مصر.', why: 'I كبيرة، Egypt كبيرة، نقطة في الآخر' },
        ],
        check: {
          q: 'أنهي جملة مكتوبة صح؟',
          opts: ['i am from egypt', 'I am from Egypt.'],
          a: 1,
          why: 'I دايمًا كبيرة، وأسماء البلدان كبيرة، ونقطة في الآخر.',
        },
      },
      {
        h: 'التدريب: رتّب الجملة',
        body: ['رتّب الكلمات: My / name / is / Omar.'],
        ex: [
          { en: 'My name is Omar.', ar: 'اسمي عمر.', why: 'الترتيب الصح' },
        ],
        check: {
          q: 'رتّب: name / My / Omar / is',
          opts: ['My name is Omar.', 'My is name Omar.', 'Name my Omar is.'],
          a: 0,
          why: 'فاعل + فعل + باقي.',
        },
      },
    ],
    errors: [
      { bad: 'my name is omar.', good: 'My name is Omar.', why: 'حرف كبير في الأول، والاسم كبير.' },
      { bad: 'I from Egypt.', good: 'I am from Egypt.', why: 'ناقص am.' },
      { bad: 'My name Omar.', good: 'My name is Omar.', why: 'ناقص is.' },
    ],
    note: 'في الكتابة، سيب مسافة بعد النقطة قبل الجملة اللي بعدها.',
  },

  'pron:1': {
    goal: 'في آخر الدرس ده هتفرّق بين صوتين إنجليزيين بيغلط فيهم المصريين، وتنطقهم صح في كلمات شائعة.',
    diag: {
      q: 'جرّب الأول: thank و tank — إيه الفرق؟',
      opts: ['مفيش فرق', 'thank فيها صوت ث مش موجود في العربي', 'tank أطول'],
      a: 1,
      why: 'thank فيها /θ/، وطرف اللسان بين السنان.',
    },
    parts: [
      {
        h: 'صوت /θ/ زي thank',
        body: [
          'حط طرف لسانك بين سنانك العلوية والتحتية، وطلع هوا من غير صوت.',
          'ده مش «ث» العربي بالظبط، لكن قريب منه. لو حطيت لسانك على سنانك هتطلعه صح.',
        ],
        ex: [
          { en: 'thank', ar: 'أشكر', why: '/θ/ — لسانك بين سنانك' },
          { en: 'three', ar: 'تلاتة', why: '/θ/ في الأول' },
        ],
        check: {
          q: 'أنهي كلمة فيها /θ/؟',
          opts: ['tank', 'thank'],
          a: 1,
          why: 'thank فيها /θ/، tank فيها /t/ عادي.',
        },
      },
      {
        h: 'صوت /v/ زي very',
        body: [
          'الشفة التحتية بتلمس السنان العلوية، والصوت بيتهزّ. لو ملمستهمش هتطلع /f/ أو /b/.',
        ],
        ex: [
          { en: 'very', ar: 'جدًا', why: '/v/ — شفة على سنان وصوت' },
          { en: 'five', ar: 'خمسة', why: '/v/ في النص' },
        ],
        check: {
          q: 'أنهي كلمة فيها /v/؟',
          opts: ['fine', 'vine'],
          a: 1,
          why: 'vine فيها /v/، fine فيها /f/.',
        },
      },
      {
        h: 'تدريب الأذن',
        body: ['اسمع الكلمتين ورا بعض وحدد الفرق. لو مش سامع الفرق، متقدرش تنطقه.'],
        ex: [
          { en: 'see / she', ar: 'يشوف / هي', why: '/s/ مقابل /ʃ/' },
          { en: 'night / light', ar: 'ليل / نور', why: '/n/ مقابل /l/' },
        ],
        check: {
          q: 'في «she» الصوت إيه؟',
          opts: ['/s/ زي س', '/ʃ/ زي ش'],
          a: 1,
          why: 'she فيها /ʃ/ زي ش.',
        },
      },
    ],
    errors: [
      { bad: 'نطق thank بـ /t/', good: 'thank بـ /θ/', why: 'لسانك لازم يبان بين سنانك.' },
      { bad: 'نطق very بـ /f/', good: 'very بـ /v/ مع اهتزاز', why: 'الصوت لازم يتهزّ.' },
    ],
    note: 'النطق بيتحسن بالتكرار المسموع، مش بالشرح. اسمع الكلمة ٣ مرات وكررها بصوت عالي.',
  },

  'speak:1': {
    goal: 'في آخر الدرس ده هتقدر تعرّف بنفسك وتسأل حد اسمه وترد على السؤال عن حالك، في ٣ جمل.',
    diag: {
      q: 'جرّب الأول: عايز تعرّف بنفسك، تبدأ بإيه؟',
      opts: ['My name is …', 'I am fine', 'Good night'],
      a: 0,
      why: 'التعريف بالنفس بيبدأ بالاسم.',
    },
    parts: [
      {
        h: 'الموقف: أول مرة تقابل حد',
        body: [
          'الموقف بيتكون من ٣ خطوات: تحية، تعريف بالاسم، جملة ودّية.',
          'مش محتاج جمل طويلة. جملة قصيرة صح أحسن من جملة طويلة غلط.',
        ],
        ex: [
          { en: "Hi, I'm Omar.", ar: 'هاي، أنا عمر.', why: 'تحية + اسم' },
          { en: 'Nice to meet you.', ar: 'تشرفت بمعرفتك.', why: 'جملة ودّية بعد التعريف' },
        ],
        check: {
          q: 'إيه الترتيب الطبيعي؟',
          opts: ['تحية → اسم → nice to meet you', 'nice to meet you → تحية → اسم'],
          a: 0,
          why: 'التحية الأول، وبعدها التعريف، وبعدها الجملة الودّية.',
        },
      },
      {
        h: 'جمل نموذجية',
        table: {
          head: ['الموقف', 'تقول إيه'],
          rows: [
            ['تعريف بنفسك', "Hi, I'm Omar."],
            ['تسأل عن الاسم', "What's your name?"],
            ['تسأل عن الحال', 'How are you?'],
            ['ترد', "I'm fine, thank you. And you?"],
            ['مش فاهم', 'Sorry, can you repeat that?'],
          ],
        },
        ex: [
          { en: 'Sorry, can you repeat that?', ar: 'آسف، تقدر تعيد؟', why: 'أهم جملة لما متسمعش' },
        ],
        check: {
          q: 'مفهمتش اللي حد قاله، تقول إيه؟',
          opts: ['Sorry, can you repeat that?', 'Good night.'],
          a: 0,
          why: 'طلب الإعادة مؤدب ومفيد أكتر من السكوت.',
        },
      },
      {
        h: 'إزاي تتكلم من غير توتر',
        body: [
          'ابدأ بجملة واحدة بس، وبعدها زوّد. الكلام بيتبني بالاستخدام.',
          'سجّل نفسك واسمع. هتلاحظ لو النطق محتاج تعديل أسرع من أي شرح.',
        ],
        ex: [
          { en: "Hi, I'm Omar. I'm from Egypt.", ar: 'هاي، أنا عمر. أنا من مصر.', why: 'جملتين كفاية للبداية' },
        ],
        check: {
          q: 'أحسن بداية للكلام؟',
          opts: ['جملة قصيرة صح', 'جملة طويلة وفيها كلمات مش متأكد منها'],
          a: 0,
          why: 'القصير الصح بيبني الثقة.',
        },
      },
    ],
    errors: [
      { bad: 'I Omar.', good: "I'm Omar.", why: 'لازم am.' },
      { bad: 'What your name?', good: "What's your name?", why: 'ناقص is.' },
    ],
    note: 'الـ I\'m بتنطق كلمة واحدة /aɪm/. لو قلت I am ببطء في الكلام العادي هتبان غريبة.',
  },
});
/* ================= مولّد شرح المهارات لكل الوحدات =================
   بيبني خطوات الشرح من محتوى الوحدة نفسه (نص القراءة، جمل الاستماع،
   نماذج الكتابة، أزواج النطق، مواقف التحدث، كلمات الوحدة).
   اليدوي (GUIDE) بياخد الأولوية لو موجود.
*/
const SKG_CACHE = {};

function skGuideKey(k, id) { return k + ':' + id; }

function autoSkillGuide(k, id) {
  const key = skGuideKey(k, id);
  if (SKG_CACHE[key]) return SKG_CACHE[key];
  const u = UNITS_N[+id];
  if (!u) return null;
  const c = contentOf(u);
  let G = null;

  if (k === 'word') {
    const ws = unitWords(u);
    if (ws.length < 4) return null;
    const cards = ws.slice(0, 12);
    const parts = [];
    for (let i = 0; i < cards.length; i += 4) {
      const grp = cards.slice(i, i + 4);
      parts.push({
        h: i === 0 ? 'كروت الكلمات' : 'كلمات كمان',
        body: ['كل كارت فيه الكلمة ومعناها ونطقها، ودوس على أيقونة الصوت تسمعها.'],
        ex: grp.map((w) => ({ en: w.en, ar: w.ar + (w.pr ? ' · ' + w.pr : ''), why: 'من كلمات الوحدة' })),
        check: i === 0 ? {
          q: `إيه معنى «${grp[0].en}»؟`,
          opts: [grp[0].ar, ...ws.filter((x) => x.en !== grp[0].en).slice(0, 2).map((x) => x.ar)],
          a: 0,
          why: `${grp[0].en} = ${grp[0].ar}.`,
        } : null,
      });
    }
    G = {
      goal: `في آخر الدرس ده هتعرف تستخدم ${cnt(ws.length, 'word')} من «${u.title}» في جمل، مش تحفظها لوحدها.`,
      diag: {
        q: 'إزاي تثبت الكلمة في دماغك؟',
        opts: ['كلمة ومعناها بس', 'كلمة ومعناها وجملة من حياتك'],
        a: 1,
        why: 'الربط بجملة هو اللي بيثبت الكلمة.',
      },
      parts,
      errors: [{ bad: 'حفظ الكلمة لوحدها', good: 'حفظها جوه جملة', why: 'الكلمة في سياق بتفضل أطول.' }],
      note: 'دوس على أيقونة الصوت وكرر وراها بصوت عالي. النطق جزء من الكلمة.',
    };
  } else if (k === 'read' && c && c.read) {
    const r = c.read;
    G = {
      goal: `في آخر الدرس ده هتقرا نص «${r.title || u.title}» وتجيب منه المعلومات المطلوبة من غير ترجمة كلمة بكلمة.`,
      diag: {
        q: 'قبل ما تقرا، بتعمل إيه؟',
        opts: ['تترجم كل كلمة', 'تحدد بتدور على إيه'],
        a: 1,
        why: 'تحديد الهدف بيخلي القراءة أسرع وأدق.',
      },
      parts: [
        {
          h: 'استراتيجية القراءة',
          body: [
            'اقرا النص مرة كاملة من غير توقف، وبعدها ارجع للأسئلة.',
            'لو كلمة مش مفهومة، كمّل. المعنى بيبان من الجملة اللي حواليها.',
          ],
          ex: (function () {
            const sents = (r.text || '').split(/(?<=[.!?])\s+/).filter(Boolean);
            const gl = (r.gloss || []).map((g) => String(g[0]).toLowerCase());
            const withGloss = sents.filter((x) => gl.some((w) => x.toLowerCase().indexOf(w) >= 0));
            const pickS = withGloss[0] || sents[1] || sents[0] || '';
            return pickS ? [{ en: pickS.trim(), ar: 'جملة من نص الدرس', why: 'من نص الوحدة نفسها' }] : [];
          })(),
          check: { q: 'أول حاجة تعملها؟', opts: ['تقرا النص كامل', 'تترجم كل كلمة'], a: 0, why: 'القراءة الكاملة الأول بتديك الصورة.' },
        },
        {
          h: 'النص',
          body: (r.text || '').split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 6),
          ex: [],
          check: null,
        },
        {
          h: 'كلمات مساعدة',
          table: { head: ['الكلمة', 'المعنى'], rows: (r.gloss || []).slice(0, 8) },
          body: ['دي الكلمات اللي ممكن توقفك في النص.'],
          check: (r.gloss && r.gloss[0]) ? {
            q: `إيه معنى «${r.gloss[0][0]}»؟`,
            opts: [r.gloss[0][1], ...(r.gloss.slice(1, 3).map((g) => g[1]))],
            a: 0,
            why: `${r.gloss[0][0]} = ${r.gloss[0][1]}.`,
          } : null,
        },
      ],
      note: 'القراءة السريعة مهارة بتتحسن بالوقت. ابدأ بالنص مرة واحدة بس في اليوم.',
    };
  } else if (k === 'listen' && c && c.listen) {
    const items = (c.listen.items || []).slice(0, 6);
    G = {
      goal: 'في آخر الدرس ده هتسمع جمل قصيرة وتجيب منها المعلومة من أول أو تاني مرة سماع.',
      diag: { q: 'أول مرة تسمع، بتركز على إيه؟', opts: ['كل كلمة', 'الكلمات المهمة'], a: 1, why: 'الكلمات المفتاحية هي اللي بتوصل المعنى.' },
      parts: [
        {
          h: 'استراتيجية: اسمع مرتين',
          body: ['المرة الأولى للفكرة العامة، والتانية للتفصيلة اللي السؤال عنها.'],
          ex: items[0] ? [{ en: items[0].say, ar: items[0].why || '', why: 'جملة من الدرس' }] : [],
          check: { q: 'لو مش فاهم كلمة، تعمل إيه؟', opts: ['توقف', 'تكمّل وترجع لها في المرة التانية'], a: 1, why: 'الوقوف بيضيع الجملة.' },
        },
        {
          h: 'الجمل اللي هتسمعها',
          table: { head: ['الجملة', 'ملاحظة'], rows: items.map((it) => [it.say, it.why || '']) },
          body: ['اسمع كل جملة وكررها قبل ما تحل.'],
          check: null,
        },
      ],
      note: 'لو محتاج تسمع ٣ مرات، عادي. الاستماع بيتحسن بالتكرار مش بالسرعة.',
    };
  } else if (k === 'write' && c && c.write) {
    const items = (c.write.items || []).slice(0, 5);
    const orders = items.filter((x) => x.kind === 'order').slice(0, 3);
    const fills = items.filter((x) => x.kind === 'fill').slice(0, 3);
    G = {
      goal: 'في آخر الدرس ده هتكتب جمل صح بترتيب إنجليزي سليم، من غير كتابة حرة.',
      diag: { q: 'ترتيب الجملة الإنجليزية؟', opts: ['فاعل + فعل + باقي', 'فعل + فاعل + باقي'], a: 0, why: 'الفاعل الأول دايمًا.' },
      parts: [
        {
          h: 'ترتيب الجملة',
          body: ['فاعل، بعده فعل، بعده باقي الجملة. وأول حرف كبير وآخر الجملة نقطة.'],
          ex: orders.map((o) => ({ en: o.a, ar: o.ar, why: 'الترتيب الصح' })),
          check: orders[0] ? {
            q: 'أنهي ترتيب صح؟',
            opts: [orders[0].a, orders[0].words.slice().reverse().join(' ')],
            a: 0,
            why: 'فاعل + فعل + باقي.',
          } : null,
        },
        {
          h: 'كلمات بتكمّل الجملة',
          body: ['في الفراغات، اختار الكلمة اللي تخلي الجملة معنى كامل.'],
          ex: fills.map((f) => ({ en: (f.before || '') + (f.opts[f.a] || '') + (f.after || ''), ar: f.ar || '', why: f.why || '' })),
          check: fills[0] ? {
            q: 'اختار الكلمة الصح.',
            opts: [fills[0].opts[fills[0].a], ...fills[0].opts.filter((o, i) => i !== fills[0].a).slice(0, 2)],
            a: 0,
            why: fills[0].why || '',
          } : null,
        },
      ],
      note: 'اكتب الجملة بإيدك مرة واحدة على الأقل. الكتابة بتثبت أكتر من القراءة.',
    };
  } else if (k === 'pron' && c && c.pron) {
    const items = (c.pron.items || []).slice(0, 4);
    G = {
      goal: 'في آخر الدرس ده هتفرّق بين صوتين متشابهين وتنطقهم صح في كلمات شائعة.',
      diag: { q: 'إزاي تحسّن نطقك؟', opts: ['تسمع وتكرر بصوت عالي', 'تقرا الشرح بس'], a: 0, why: 'النطق مهارة عضلية، بتتحسن بالتكرار.' },
      parts: items.map((it) => ({
        h: 'فرق الصوت: ' + it.opts.join(' / '),
        body: [it.tip || ''],
        ex: it.opts.map((o) => ({ en: o, ar: '', why: 'اسمع الفرق' })),
        check: {
          q: 'أنهي كلمة سمعتها في الدرس؟',
          opts: it.opts,
          a: 0,
          why: it.tip || '',
        },
      })),
      note: 'دوس على الكلمة وكررها ٣ مرات بصوت عالي. لو مش سامع الفرق، متقدرش تنطقه.',
    };
  } else if (k === 'speak' && c && c.speak) {
    const items = (c.speak.items || []).slice(0, 4);
    G = {
      goal: 'في آخر الدرس ده هتقدر ترد في موقف حقيقي بجملة كاملة صح.',
      diag: { q: 'أحسن بداية للكلام؟', opts: ['جملة قصيرة صح', 'جملة طويلة ومش متأكد منها'], a: 0, why: 'القصير الصح بيبني الثقة.' },
      parts: [
        {
          h: 'الموقف',
          body: [items[0] ? items[0].q : 'موقف من مواقف الوحدة.'],
          ex: items.slice(0, 2).map((it) => ({ en: it.model, ar: it.ar || '', why: it.tip || 'نموذج الإجابة' })),
          check: items[0] ? {
            q: 'إيه الجملة المناسبة؟',
            opts: [items[0].model, items[1] ? items[1].model : 'Good night.'],
            a: 0,
            why: items[0].tip || '',
          } : null,
        },
        {
          h: 'جمل نموذجية',
          table: { head: ['الموقف', 'تقول إيه'], rows: items.map((it) => [it.q, it.model]) },
          body: ['اسمع النموذج، بعدها قول نسختك.'],
          check: null,
        },
      ],
      note: 'سجّل نفسك واسمع. هتلاقي الفرق أسرع من أي شرح.',
    };
  }

  if (!G && c) {
    G = {
      goal: 'الشرح الكامل للدرس ده قيد الإنشاء.',
      diag: null,
      parts: [{
        h: 'قيد الإنشاء',
        body: ['محتوى الشرح للدرس ده لسه بيتكتب. تقدر تتمرن على الدرس من زرار «اختبرني» دلوقتي.'],
        ex: [],
        check: null,
      }],
      note: '',
    };
  }
  if (G) SKG_CACHE[key] = G;
  return G;
}

function gGuideFor(k, id) {
  const key = k === 'grammar' ? id : k + ':' + id;
  return GUIDE[key] || (k === 'grammar' ? null : autoSkillGuide(k, id));
}
/* ================= اختبار القواعد بأنواع مختلفة =================
   مش اختيار من متعدد بس: تكميل، ترتيب كلمات، سماع وتحديد، ترجمة، و«أنهي جملة صح».
   كل الأنواع بتتولد من نفس مولّد الدرس، فمفيش سؤال من برّه الدرس.
*/
function gAllEx(id) {
  const G = GUIDE[id];
  const out = [];
  if (G && G.parts) G.parts.forEach((p) => (p.ex || []).forEach((x) => { if (x.en && x.ar) out.push(x); }));
  if (G && G.errors) G.errors.forEach((e) => { if (e.good) out.push({ en: e.good, ar: e.why || '' }); });
  return out;
}
function gShuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = b[i]; b[i] = b[j]; b[j] = t; } return b; }
function gClean(s) { return String(s).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim(); }

function gMakeFill(base) {
  const q = gClean(base.q);
  const k = q.indexOf('___');
  if (k < 0) return null;
  const before = q.slice(0, k).trim() + ' ';
  let after = ' ' + q.slice(k + 3).trim();
  /* لو الفراغ في آخر الجملة، مفيش مسافة قبل علامة الترقيم */
  if (/^[.!?]/.test(after.trim())) after = after.trim();
  return {
    kind: 'fill', sec: 'grammar',
    before: before,
    after: after,
    opts: base.opts.slice(), a: base.a,
    why: base.why,
  };
}
function gMakeOrder(base) {
  const q = gClean(base.q);
  if (q.indexOf('___') >= 0) return null;
  const sentence = base.opts[base.a];
  if (!/^[A-Za-z]/.test(sentence)) return null;
  const words = sentence.replace(/[.!?]$/, '').split(/\s+/).filter(Boolean);
  if (words.length < 3 || words.length > 8) return null;
  return {
    kind: 'order', sec: 'grammar',
    ar: 'رتّب الجملة',
    words: gShuffle(words),
    a: words.join(' '),
    why: base.why,
  };
}
function gMakeListen(base) {
  const sentence = base.opts[base.a];
  if (!/^[A-Za-z]/.test(sentence) || sentence.length > 60) return null;
  return {
    kind: 'listen', sec: 'grammar',
    say: sentence,
    q: 'اسمع واختار الجملة اللي سمعتها',
    opts: base.opts.slice(), a: base.a,
    why: base.why,
  };
}
function gMakeTranslate(id, base) {
  const ex = gAllEx(id).filter((x) => x.ar && x.ar.length > 1);
  if (ex.length < 4) return null;
  const pickEx = ex[Math.floor(Math.random() * ex.length)];
  const others = gShuffle(ex.filter((x) => x.ar !== pickEx.ar)).slice(0, 3).map((x) => x.ar);
  if (others.length < 3) return null;
  const opts = gShuffle([pickEx.ar, ...others]);
  return {
    kind: 'mcq', sec: 'grammar',
    q: `«${pickEx.en}» معناها إيه؟`,
    opts: opts, a: opts.indexOf(pickEx.ar),
    why: 'من أمثلة الدرس نفسه.',
  };
}

function buildLessonRun(id, count) {
  const L = gLesson(id);
  if (!L) return null;
  const n = count || 8;
  const buckets = { mcq: [], fill: [], order: [], listen: [], tr: [] };
  const seen = {};
  const add = (b, s) => {
    if (!s) return;
    const k = String(s.q || '') + '|' + String(s.opts ? s.opts[s.a] : s.a);
    if (seen[k]) return;
    seen[k] = 1; buckets[b].push(s);
  };
  let tries = 0;
  while ((buckets.mcq.length < 3 || buckets.fill.length < 2 || buckets.order.length < 2 || buckets.listen.length < 1 || buckets.tr.length < 1) && tries < 120) {
    tries++;
    const base = L.gen();
    add('mcq', base);
    add('fill', gMakeFill(base));
    add('order', gMakeOrder(base));
    add('listen', gMakeListen(base));
    add('tr', gMakeTranslate(id, base));
  }
  const take = (b, k) => buckets[b].slice(0, k);
  let steps = [].concat(take('mcq', 2), take('fill', 2), take('order', 2), take('listen', 1), take('tr', 1));
  let t2 = 0;
  while (steps.length < n && t2 < 80) { t2++; const b = L.gen(); const k = String(b.q); if (seen[k]) continue; seen[k] = 1; steps.push(b); }
  return { kind: 'lesson', sk: 'grammar', lesson: id, u: nextUnit(), steps: gShuffle(steps).slice(0, n), i: 0, ok: 0, picked: null, built: [], done: false };
}
/* ================= الحكاية — رواية متسلسلة ================= */
/* ١٥ حلقة: الحلقة ١ تفتح بعد الوحدة ١، وبعدها حلقة كل ٣ وحدات */
const STORY = [
  {
    n: 1, title: 'أول يوم في القاهرة', unlock: 1,
    text: "My name is Youssef. I am nineteen years old and I live in Cairo with my family. Today is my first day at a new school. I get up at six o'clock. I eat bread and cheese, and I drink tea. My mother says, \"Good luck!\" I walk to the bus stop. The bus is full, so I stand near the door. A man asks me, \"Are you a student?\" I say, \"Yes, I am.\" He smiles and says, \"Me too. My name is Karim.\" We talk about our school and our teachers. Karim is friendly and funny. When we arrive, we are not late.",
    gloss: [['name', 'اسم'], ['nineteen', 'تسعتاشر'], ['live', 'يعيش / يسكن'], ['with', 'مع / ب'], ['family', 'العيلة'], ['today', 'النهاردة']],
    q: [
      { t: 'main', q: 'الحلقة كلها بتتكلم عن إيه؟', opts: ['أول يوم ليوسف في مدرسة جديدة', 'رحلة يوسف للساحل', 'امتحان صعب'], a: 0 },
      { t: 'detail', q: 'بيوسف بيروح المدرسة إزاي؟', opts: ['بالأتوبيس', 'مشي', 'بالعربية'], a: 0 },
      { t: 'word', q: 'كلمة «full» في الحلقة معناها إيه؟', opts: ['مليان', 'فاضي', 'سريع'], a: 0 },
      { t: 'infer', q: 'من كلام كريم نقدر نقول إنه…', opts: ['ودود وبيحب يتكلم', 'غاضب وهادي', 'خايف من المدرسة'], a: 0 }
    ]
  },
  {
    n: 2, title: 'صاحب جديد', unlock: 4,
    text: "Karim and I sit together in the classroom. Our teacher is Mrs Mona. She teaches English. She writes her name on the board and asks, \"Who wants to read?\" Nobody answers. Then Karim raises his hand and reads a short story. His English is good. After the lesson, we eat our sandwiches in the garden. Karim tells me about his family. He has two brothers and one sister. His father works in a bank and his mother is a doctor. \"Do you like football?\" he asks. \"Yes, but I am not a good player,\" I say. He laughs. \"That is not a problem. We can practise together.\"",
    gloss: [['together', 'مع بعض'], ['classroom', 'فصل (الأوضة)'], ['teacher', 'مدرس'], ['english', 'إنجليزي'], ['name', 'اسم'], ['read', 'يقرأ']],
    q: [
      { t: 'detail', q: 'المدرّسة بتدرّس إيه؟', opts: ['إنجليزي', 'رياضيات', 'تاريخ'], a: 0 },
      { t: 'main', q: 'الحلقة عن إيه؟', opts: ['صداقة يوسف وكريم في المدرسة', 'امتحان اللغة', 'سفر كريم'], a: 0 },
      { t: 'infer', q: 'كريم لما ضحك، ده معناه إنه…', opts: ['متفهم ومش بيتريق', 'زعلان', 'مش مهتم'], a: 0 },
      { t: 'word', q: '«raises his hand» معناها…', opts: ['يرفع إيده', 'ينزل إيده', 'يغسل إيده'], a: 0 }
    ]
  },
  {
    n: 3, title: 'الكورة بعد المدرسة', unlock: 7,
    text: "On Thursday we do not have lessons in the afternoon. Karim takes his ball and we go to a small park near the school. Some boys play there every day. We join them. I am slow, and the other team scores two goals. I feel sad. Karim comes to me and says, \"Look at the goal, not at your feet.\" I try again. This time I run fast and I kick the ball. It goes in! Everyone shouts. After the game we sit under a tree and drink water. \"You see?\" says Karim. \"You only need practice.\" I go home tired but very happy.",
    gloss: [['thursday', 'الخميس'], ['have', 'عنده / يملك'], ['afternoon', 'بعد الضهر'], ['ball', 'كورة'], ['small', 'صغير'], ['park', 'جنينة عامة']],
    q: [
      { t: 'main', q: 'إيه اللي اتغير في الحلقة؟', opts: ['يوسف سجل هدف بعد ما كان بطيء', 'يوسف ساب المدرسة', 'كريم ساب الفريق'], a: 0 },
      { t: 'detail', q: 'كريم قال ليوسف يبص على إيه؟', opts: ['على المرمى', 'على قدمه', 'على الكورة بس'], a: 0 },
      { t: 'word', q: '«tired» معناها…', opts: ['تعبان', 'مبسوط', 'جوعان'], a: 0 },
      { t: 'infer', q: 'يوسف رجع البيت مبسوط ليه؟', opts: ['لأنه جرب تاني ونجح', 'لأنه كسب فلوس', 'لأنه مبارة اتلغت'], a: 0 }
    ]
  },
  {
    n: 4, title: 'المكتبة والكتاب', unlock: 10,
    text: "Our teacher gives us homework: read a short book and write about it. I go to the school library. There are many books, but I do not know which one to choose. A girl is standing near the shelf. Her name is Salma. \"Try this one,\" she says. \"It is about a boy who travels to another country.\" The book is small, only sixty pages. I read ten pages at home. Some words are new for me, so I write them in my notebook. In the morning I tell Salma, \"I like the story.\" She smiles. \"When you finish it, we can talk about the end.\"",
    gloss: [['teacher', 'مدرس'], ['homework', 'واجب'], ['read', 'يقرأ'], ['short', 'قصير'], ['book', 'كتاب'], ['write', 'يكتب']],
    q: [
      { t: 'detail', q: 'الوظيفة كانت إيه؟', opts: ['يقرا كتاب ويكتب عنه', 'يكتب قصة من دماغه', 'يحفظ عشر كلمات'], a: 0 },
      { t: 'word', q: '«shelf» معناها…', opts: ['رف', 'شباك', 'باب'], a: 0 },
      { t: 'main', q: 'الحلقة بتحكي عن إيه؟', opts: ['يوسف بيلاقي كتاب بمساعدة سلمى', 'يوسف بيسافر', 'سلمى بتغيّر المدرسة'], a: 0 },
      { t: 'infer', q: 'يوسف بيكتب الكلمات الجديدة ليه؟', opts: ['عشان يتعلمها ويفتكرها', 'عشان يعرضها على المدرّسة بس', 'عشان يديها لسلمى'], a: 0 }
    ]
  },
  {
    n: 5, title: 'يوم صعب', unlock: 13,
    text: "On Sunday I wake up late. My alarm clock does not work, so I run to the bus stop without breakfast. The bus is late too. When I arrive at school, the door of the classroom is closed. I wait outside. Mrs Mona opens the door and says, \"Youssef, the test starts in five minutes.\" My face goes red. I did not study for the test. I open my notebook and read quickly. The test is difficult, but I remember many words from my notebook. After the test, Karim says, \"How was it?\" \"Not perfect,\" I say, \"but not terrible.\" He smiles. \"Next time, put two alarms.\"",
    gloss: [['sunday', 'الحد'], ['wake', 'يصحى / يصحي'], ['late', 'متأخر'], ['clock', 'ساعة (حيطة)'], ['work', 'شغل / يشتغل'], ['stop', 'يقف / يوقف']],
    q: [
      { t: 'main', q: 'المشكلة الأساسية في الحلقة إيه؟', opts: ['يوسف صحي متأخر وكان عنده اختبار', 'يوسف نسي كتابه', 'المدرّسة مرضت'], a: 0 },
      { t: 'detail', q: 'الاختبار كان بعد كام دقيقة من فتح الباب؟', opts: ['خمسة', 'عشرة', 'نص ساعة'], a: 0 },
      { t: 'word', q: '«difficult» عكسها…', opts: ['easy', 'long', 'full'], a: 0 },
      { t: 'infer', q: 'كريم قال «حطّ منبهين» يعني…', opts: ['بينصحه بطريقة ودودة', 'بيتريق عليه', 'بيطلب منه حاجة'], a: 0 }
    ]
  },

  {
    n: 6, title: 'عزومة عند كريم', unlock: 16,
    text: "Karim says, \"Come to my house after school. My mother is making lunch.\" I am a little shy, but I say yes. His house is near the school. His mother opens the door and smiles. \"Welcome, Youssef.\" The flat is small and warm. We sit on the floor and eat rice, chicken and salad. His little sister brings tea. Karim shows me his room. There is a football, two books and a photo of his father. We talk about school and football. At five o'clock I say, \"Thank you for the food. I have to go home.\" His mother says, \"Come again soon.\"",
    gloss: [['house', 'بيت'], ['shy', 'خجول'], ['welcome', 'أهلاً بك'], ['flat', 'شقة'], ['bring', 'يجيب / يحضر'], ['again', 'تاني / مرة أخرى']],
    q: [
      { t: 'main', q: 'الحلقة بتتكلم عن إيه؟', opts: ['يوسف بيتغدى عند كريم ويتعرف على بيته', 'يوسف راح المدرسة متأخر', 'يوسف اشترى كورة'], a: 0 },
      { t: 'detail', q: 'كريم وراه يوسف في أوضته إيه؟', opts: ['كورة وكتابين وصورة', 'لاب توب وتليفون', 'كتاب واحد بس'], a: 0 },
      { t: 'short', q: 'إيه الأكل اللي أكلوه؟ (اكتب كلمة أو كلمتين)', hint: 'اكتب بالإنجليزي — كلمة واحدة تكفي', keys: ['rice', 'chicken', 'salad'], model: 'Rice, chicken and salad.' },
      { t: 'prod', q: 'اكتب جملة عن نفسك: إيه الأكل اللي بتحبه في البيت؟ استخدم like.', hint: 'اكتب جملة كاملة بالإنجليزي فيها like', keys: ['like'], model: 'I like rice and chicken at home.' }
    ]
  },
  {
    n: 7, title: 'يوم في السوق', unlock: 19,
    text: "On Friday my mother says, \"We need fruit and bread.\" We walk to the market. The market is very busy. A man sells oranges, bananas and apples. My mother asks, \"How much are the bananas?\" He says, \"Ten pounds a kilo.\" She buys two kilos. Then she buys bread and some eggs. I carry the bag. It is heavy. Near the door a boy sells cold water. I am hot and thirsty, so I buy one bottle for two pounds. My mother says, \"Next time bring your own water.\" We walk home slowly.",
    gloss: [['market', 'سوق'], ['busy', 'مزدحم'], ['kilo', 'كيلو'], ['heavy', 'تقيل'], ['thirsty', 'عطشان'], ['bottle', 'إزازة']],
    q: [
      { t: 'main', q: 'راحوا السوق ليه؟', opts: ['عشان يشتروا فاكهة وعيش', 'عشان يشتروا هدوم', 'عشان يزوروا حد'], a: 0 },
      { t: 'detail', q: 'المية بكام؟', opts: ['اتنين جنيه', 'عشرة جنيه', 'خمسة جنيه'], a: 0 },
      { t: 'short', q: 'اشتروا كام كيلو موز؟ (اكتب رقم أو كلمة)', hint: 'اكتب بالإنجليزي', keys: ['two', '2', 'اتنين'], model: 'Two kilos.' },
      { t: 'prod', q: 'اكتب جملة: بتشتري إيه من السوق عادة؟ استخدم buy.', hint: 'اكتب جملة كاملة فيها buy', keys: ['buy'], model: 'I buy bread and fruit from the market.' }
    ]
  },
  {
    n: 8, title: 'القطر للساحل', unlock: 22,
    text: "Karim's father has a friend in Alexandria. He gives us two tickets for the train. On Saturday we go to the station early. The train is long and blue. We find our seats near the window. A man comes and asks, \"Is this seat free?\" \"Yes, please sit down,\" Karim says. The train starts. I look out of the window. I see green fields, small houses and a river. After two hours the train stops. We are in Alexandria. The air is different here. It smells of the sea. Karim smiles and says, \"Welcome to the sea, Youssef.\"",
    gloss: [['ticket', 'تذكرة'], ['station', 'محطة'], ['seat', 'مقعد'], ['field', 'حقل'], ['air', 'هوا'], ['sea', 'بحر']],
    q: [
      { t: 'main', q: 'راحوا إسكندرية إزاي؟', opts: ['بالقطر', 'بالأتوبيس', 'بالعربية'], a: 0 },
      { t: 'detail', q: 'قعدوا فين في القطر؟', opts: ['جنب الشباك', 'جنب الباب', 'في الآخر'], a: 0 },
      { t: 'short', q: 'الرحلة خدت قد إيه؟', hint: 'اكتب المدة بالإنجليزي', keys: ['two hours', '2 hours', 'ساعتين'], model: 'Two hours.' },
      { t: 'prod', q: 'اكتب جملة عن سفر بتحبه أو نفسك تعمله. استخدم want أو like.', hint: 'جملة كاملة بالإنجليزي', keys: ['want', 'like'], model: 'I want to travel to Alexandria by train.' }
    ]
  },
  {
    n: 9, title: 'في البحر', unlock: 25,
    text: "In the morning we walk to the beach. The sand is warm and the water is blue. Many children are swimming and laughing. I cannot swim well, so I stay near the beach. Karim says, \"Do not be afraid. The water is not deep here.\" I go in slowly. The water is cold at first, then nice. We play with a ball in the water. After an hour we are hungry. We buy fish, bread and lemon. We eat under an umbrella. The sun is strong. Karim sleeps for ten minutes. I look at the sea and think, \"This is a good day.\"",
    gloss: [['beach', 'شاطئ'], ['sand', 'رمل'], ['deep', 'عميق'], ['afraid', 'خايف'], ['umbrella', 'شمسية'], ['strong', 'قوي']],
    q: [
      { t: 'main', q: 'يوسف عمل إيه في البحر؟', opts: ['دخل المية بالراحة واتعلم وهو خايف شوية', 'كان بيعوم بسرعة من الأول', 'قعد على الرمل بس'], a: 0 },
      { t: 'detail', q: 'أكلوا إيه؟', opts: ['سمك وعيش وليمون', 'فراخ ورز', 'فاكهة بس'], a: 0 },
      { t: 'short', q: 'كريم نام قد إيه؟', hint: 'اكتب المدة', keys: ['ten minutes', '10 minutes', 'عشر دقايق'], model: 'Ten minutes.' },
      { t: 'prod', q: 'اكتب جملة عن حاجة بتخاف منها أو مش بتعرف تعملها. استخدم can not أو afraid.', hint: 'جملة كاملة بالإنجليزي', keys: ['can', 'afraid'], model: 'I can not swim well, but I am not afraid of water.' }
    ]
  },
  {
    n: 10, title: 'رجعنا القاهرة', unlock: 28,
    text: "We come back to Cairo in the evening. My legs are tired and my bag is full of sand. My mother opens the door. \"You are late!\" she says, but she is smiling. I tell her about the sea, the fish and the train. She listens and makes tea. \"Next time I will come with you,\" she says. My father asks, \"Did you spend a lot of money?\" \"No, Baba. Only the food.\" He laughs. I go to my room. My bed feels very soft. Before I sleep, I write three new words in my notebook: beach, deep and umbrella.",
    gloss: [['evening', 'مسا'], ['tired', 'تعبان'], ['full', 'مليان'], ['tell', 'يحكي'], ['spend', 'يصرف'], ['soft', 'طري / ناعم']],
    q: [
      { t: 'main', q: 'الحلقة بتتكلم عن إيه؟', opts: ['رجوع يوسف البيت وحكايته لأمه', 'مشكلة في القطر', 'يوم دراسة صعب'], a: 0 },
      { t: 'detail', q: 'كتب في النوتة كام كلمة جديدة؟', opts: ['تلاتة', 'اتنين', 'خمسة'], a: 0 },
      { t: 'short', q: 'كتب إيه في النوتة؟ (اكتب كلمة واحدة على الأقل)', hint: 'اكتب كلمة من الكلمات اللي كتبها', keys: ['beach', 'deep', 'umbrella'], model: 'Beach, deep and umbrella.' },
      { t: 'prod', q: 'اكتب جملتين: حاجة عملتها النهاردة وحاجة هتعملها بكرة.', hint: 'استخدم I did / I will — جملتين قصيرتين', keys: ['i'], model: 'Today I studied English. Tomorrow I will play football with Karim.' }
    ]
  },
];

const STORY_STEP = 3;   // حلقة كل ٣ وحدات بعد الأولى
function storyNeed(n) { return n === 1 ? 1 : STORY_STEP * (n - 1) + 1; }
function storyIsOpen(n) { return passedCount() >= storyNeed(n); }
function storyDone(n) { return !!(S.story && S.story.done && S.story.done[n]); }
function storyScore(n) { return S.story && S.story.scores ? (S.story.scores[n] || 0) : 0; }
function storyNext() { for (let i = 0; i < STORY.length; i++) { const e = STORY[i]; if (storyIsOpen(e.n) && !storyDone(e.n)) return e; } return null; }

let SEP = null; // حالة الحلقة المفتوحة

function screenStory() {
  const next = storyNext();
  return `<div class="screen">
    <div class="between" style="margin-bottom:6px">
      <div><p class="h1">الحكاية</p><p class="sub">رواية قصيرة عن يوسف في القاهرة — حلقة كل ٣ وحدات</p></div>
      <button class="spk" data-go="home" aria-label="رجوع">${ico('chev', 18)}</button>
    </div>
    ${next ? `<button class="btn primary full" style="margin-top:10px;padding:16px" data-story="${next.n}">${ico('book', 16)} اقرا الحلقة ${fmt(next.n)} — ${next.title}</button>` : ''}
    <div class="card" style="padding:8px;margin-top:12px">
      ${STORY.map((e) => {
        const open = storyIsOpen(e.n), done = storyDone(e.n), sc = storyScore(e.n);
        return `<button class="wrow ${done ? 'is-done' : ''}" data-story="${open ? e.n : ''}" ${open ? '' : 'disabled'} style="width:100%;text-align:right;opacity:${open ? 1 : .55}">
          <div class="l" style="min-width:0">
            <div class="en" style="font-size:14px">الحلقة ${fmt(e.n)} · ${e.title}</div>
            <div class="ar">${open ? (done ? `خلصتها · ${fmt(sc)}٪` : 'مفتوحة') : `تفتح بعد الوحدة ${fmt(storyNeed(e.n))}`}</div>
          </div>
          <span class="lico" style="width:34px;height:34px;${done ? 'background:rgba(45,225,168,.22);color:#0d7a58' : ''}">${done ? ico('check', 16) : open ? ico('chev', 14) : ico('lock', 14)}</span>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function screenStoryEp(n) {
  const e = STORY.filter((x) => x.n === n)[0];
  if (!e) return screenStory();
  if (!SEP || SEP.n !== n) SEP = { n: n, phase: 'read', qi: 0, picked: null, ok: 0, gloss: null, typed: '' };
  if (SEP.phase === 'read') {
    return `<div class="screen">
      <div class="between" style="margin-bottom:8px">
        <button class="backbtn" data-go="story">${ico('chev', 15)} الحكاية</button>
        <span class="kbd">حلقة ${fmt(n)} من ${fmt(STORY.length)}</span>
      </div>
      <p class="h1" style="font-size:20px">${e.title}</p>
      <div class="card" style="padding:16px;margin-top:10px">
        <p class="storytx" dir="ltr">${storyTextHtml(e)}</p>
      </div>
      ${SEP.gloss ? `<div class="card" style="padding:12px;margin-top:10px"><b style="font-size:13px">${SEP.gloss.w}</b><div class="kbd" style="margin-top:4px">${SEP.gloss.ar}</div></div>` : ''}
      <div class="row" style="gap:8px;margin-top:12px">
        <button class="btn ghost full" data-storysay="${n}">${ico('vol', 16)} اسمع الحلقة</button>
        <button class="btn primary full" data-storyq="1">${ico('bolt', 16)} خلصت القراءة</button>
      </div>
      <p class="kbd" style="text-align:center;margin-top:10px">دوس على أي كلمة مشروحة (بخط تحت) تشوف معناها.</p>
    </div>`;
  }
  const q = e.q[SEP.qi];
  const last = SEP.qi + 1 >= e.q.length;
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-storyback="1">${ico('chev', 15)} الحلقة</button>
      <span class="kbd">سؤال ${fmt(SEP.qi + 1)} من ${fmt(e.q.length)}</span>
    </div>
    <div class="qbar"><i style="width:${Math.round((SEP.qi / e.q.length) * 100)}%"></i></div>
    <div class="run" style="margin-top:14px">
      <p class="q" dir="rtl">${q.q}</p>
      ${q.opts ? `<div class="opts">${q.opts.map((o, i) => {
        const cls = SEP.picked === null ? '' : i === q.a ? 'ok' : i === SEP.picked ? 'bad' : '';
        return `<button class="opt ${cls}" data-storyans="${i}" dir="auto" ${SEP.picked !== null ? 'disabled' : ''}>${o}</button>`;
      }).join('')}</div>` : `<p class="kbd" style="margin-top:2px">${q.hint || 'اكتب إجابتك بالإنجليزي بكلماتك'}</p>
        <input id="storyIn" class="dictin en" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your answer…" value="${(SEP.typed || '').replace(/"/g, '&quot;')}" ${SEP.picked !== null ? 'disabled' : ''}>
        ${SEP.picked === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-storysend>${ico('check', 16)} تحقق</button>` : ''}`}
      ${SEP.picked !== null ? `<div class="fb ${SEP.picked === q.a ? 'ok' : 'bad'}"><b>${SEP.picked === q.a ? 'صح ✓' : (q.opts ? 'غلط' : 'شوف الصح')}</b>${SEP.picked === q.a ? '' : `<span class="fbline">${q.opts ? 'الصح: ' + q.opts[q.a] : 'إجابة نموذجية:'}</span>${!q.opts && q.model ? `<span class="en" dir="ltr" style="display:block;text-align:left;font-size:13px;font-weight:800;margin-top:4px">${q.model}</span>` : ''}`}</div>` : ''}
      ${SEP.picked !== null ? `<button class="btn primary full" style="margin-top:12px" data-storynext="1">${last ? 'شوف النتيجة' : 'كمّل'}</button>` : ''}
    </div>
  </div>`;
}

function storyTextHtml(e) { return tapText(e.text, e.gloss || []); }

function storyStart(n) { SEP = { n: n, phase: 'read', qi: 0, picked: null, ok: 0, gloss: null, typed: '' }; go('storyep', { n: n }); }
function storySend() {
  const e = STORY.filter((x) => x.n === SEP.n)[0];
  const q = e.q[SEP.qi];
  const el = document.getElementById('storyIn');
  const txt = ((el && el.value) || SEP.typed || '').trim();
  if (!txt) { toast('اكتب إجابتك الأول'); return; }
  SEP.typed = txt;
  let ok = false;
  if (q.t === 'prod') {
    const n = ansNorm(txt);
    const toks = n.split(' ').filter(Boolean);
    const need = (q.keys || []).every((k) => n.indexOf(ansNorm(k)) > -1);
    ok = need && toks.length >= 4;
  } else {
    ok = ansOk(txt, q);
  }
  SEP.picked = ok ? (q.opts ? q.a : 0) : -1;
  if (ok) { SEP.ok++; skHit('read', true); addXp(5); sfx('ok'); } else skHit('read', false);
  render();
}
function storyAnswer(i) {
  const e = STORY.filter((x) => x.n === SEP.n)[0];
  const q = e.q[SEP.qi];
  SEP.picked = i;
  if (i === q.a) { SEP.ok++; skHit('read', true); addXp(4); }
  else skHit('read', false);
  render();
}
function storyNextQ() {
  const e = STORY.filter((x) => x.n === SEP.n)[0];
  SEP.qi++; SEP.picked = null;
  if (SEP.qi >= e.q.length) {
    const pct = Math.round((SEP.ok / e.q.length) * 100);
    if (!S.story) S.story = { done: {}, scores: {}, read: [] };
    S.story.done[e.n] = true;
    S.story.scores[e.n] = Math.max(S.story.scores[e.n] || 0, pct);
    if (!S.story.read) S.story.read = [];
    if (S.story.read.indexOf(e.n) < 0) S.story.read.push(e.n);
    save();
    toast(`خلصت الحلقة ${e.n} · ${pct}٪`);
    go('story');
    return;
  }
  render();
}
function storyGlossTap(i) {
  const e = STORY.filter((x) => x.n === SEP.n)[0];
  const pair = e.gloss[i];
  SEP.gloss = { w: pair[0], ar: pair[1] };
  // الكلمة الجديدة تدخل المراجعة بكرة (لأنه قابلها فعلًا)
  const w = WORDS.filter((x) => x.en.toLowerCase() === String(pair[0]).toLowerCase())[0];
  if (w && !S.words[w.id]) { S.words[w.id] = { box: 0, due: (function () { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })(), reps: 1, ok: 0, bad: 0, last: todayKey() }; save(); }
  render();
}
/* ================= معمل الاستماع: إملاء + محادثات ================= */

/* محادثات A1 قصيرة (٤–٦ سطور) — كل واحدة مرتبطة بوحدة تفتح لما يوصلها */
const DIALOGS = [
  { n: 1, unlock: 1, place: 'في المقهى', lines: [["Waiter", "Good morning! What would you like?"], ["Youssef", "Good morning. A cup of tea, please."], ["Waiter", "Sugar?"], ["Youssef", "No, thank you. How much is it?"], ["Waiter", "Ten pounds, please."]],
    q: [{ q: 'يوسف طلب إيه؟', keys: ['tea', 'شاي'], model: 'He ordered a cup of tea.' }, { q: 'حط سكر؟', keys: ['no', 'لأ', 'لا'], bad: ['yes', 'أيوه', 'ايوه'], model: 'No, he did not. He said "No, thank you."' }, { q: 'الفاتورة كام؟', keys: ['ten', '10', '١٠', 'عشرة'], model: 'Ten pounds.' }] },
  { n: 2, unlock: 4, place: 'في المحل', lines: [["Seller", "Hello. Can I help you?"], ["Salma", "Yes, please. I want a blue shirt."], ["Seller", "What size?"], ["Salma", "Medium, please."], ["Seller", "Here you are. It is two hundred pounds."], ["Salma", "OK, I will take it."]],
    q: [{ q: 'سلمى عايزة إيه؟', keys: ['blue shirt', 'shirt', 'قميص'], model: 'She wants a blue shirt.' }, { q: 'المقاس إيه؟', keys: ['medium', 'ميديم'], model: 'Medium.' }, { q: 'السعر كام؟', keys: ['two hundred', '200', '٢٠٠', 'ميتين'], model: 'Two hundred pounds.' }] },
  { n: 3, unlock: 7, place: 'في التليفون', lines: [["Karim", "Hello? Is that Youssef?"], ["Youssef", "Yes, it is me."], ["Karim", "Are you free tomorrow evening?"], ["Youssef", "Yes, why?"], ["Karim", "We are playing football at six. Come with us."], ["Youssef", "Great! See you at the park."]],
    q: [{ q: 'كريم بيسأل عن إيه؟', keys: ['free', 'فاضي', 'فاضى'], model: 'He asks if Youssef is free tomorrow evening.' }, { q: 'هيلعبوا كورة الساعة كام؟', keys: ['six', '6', '٦', 'ستة'], model: 'At six.' }, { q: 'هيتقابلوا فين؟', keys: ['park', 'جنينة', 'حديقة'], model: 'At the park.' }] },
  { n: 4, unlock: 10, place: 'في المطعم', lines: [["Waiter", "Are you ready to order?"], ["Youssef", "Yes. I would like chicken and rice."], ["Waiter", "And to drink?"], ["Youssef", "Orange juice, please."], ["Waiter", "Anything else?"], ["Youssef", "No, that is all. Thank you."]],
    q: [{ q: 'يوسف طلب أكل إيه؟', keys: ['chicken', 'فراخ', 'rice', 'رز'], model: 'Chicken and rice.' }, { q: 'بيشرب إيه؟', keys: ['orange juice', 'juice', 'عصير'], model: 'Orange juice.' }, { q: 'طلب حاجة تانية؟', keys: ['no', 'nothing', 'لأ', 'لا'], bad: ['yes', 'أيوه', 'ايوه'], model: 'No, that is all.' }] },
  { n: 5, unlock: 13, place: 'عند الدكتور', lines: [["Doctor", "Good morning. What is the problem?"], ["Youssef", "I have a headache and a sore throat."], ["Doctor", "When did it start?"], ["Youssef", "Two days ago."], ["Doctor", "Take this medicine and drink water. Come back on Sunday."]],
    q: [{ q: 'يوسف بيشتكي من إيه؟', keys: ['headache', 'صداع', 'throat', 'زور'], model: 'A headache and a sore throat.' }, { q: 'المشكلة بدأت إمتى؟', keys: ['two days', 'يومين'], model: 'Two days ago.' }, { q: 'الدكتور قاله يرجع إمتى؟', keys: ['sunday', 'الحد', 'الأحد'], model: 'On Sunday.' }] },
  { n: 6, unlock: 16, place: 'في الشغل', lines: [["Manager", "Good morning, Youssef. Can you start at nine tomorrow?"], ["Youssef", "Yes, of course."], ["Manager", "Please finish the report today."], ["Youssef", "No problem. I will send it before six."], ["Manager", "Thank you. Have a good day."]],
    q: [{ q: 'المدير طلب منه يبدأ الساعة كام؟', keys: ['nine', '9', '٩', 'تسعة'], model: 'At nine.' }, { q: 'لازم يخلص إيه النهاردة؟', keys: ['report', 'تقرير'], model: 'The report.' }, { q: 'هيبعته إمتى؟', keys: ['before six', 'six', '6', '٦', 'قبل ٦', 'قبل 6'], bad: ['after', 'بعد'], model: 'Before six.' }] },
  { n: 7, unlock: 19, place: 'في البنك', lines: [["Clerk", "Good afternoon. How can I help you?"], ["Youssef", "I want to open a bank account."], ["Clerk", "Do you have your ID card?"], ["Youssef", "Yes, here it is."], ["Clerk", "Please write your address here."]],
    q: [{ q: 'يوسف عايز يعمل إيه؟', keys: ['account', 'حساب'], model: 'He wants to open a bank account.' }, { q: 'الموظف طلب منه إيه؟', keys: ['id card', 'id', 'بطاقة', 'بطاقه'], model: 'His ID card.' }, { q: 'يكتب إيه؟', keys: ['address', 'عنوان'], model: 'His address.' }] },
  { n: 8, unlock: 22, place: 'في القطر', lines: [["Youssef", "Excuse me, is this seat free?"], ["Man", "Yes, please sit down."], ["Youssef", "Thank you. What time do we arrive in Alexandria?"], ["Man", "At ten o'clock."], ["Youssef", "Great, two more hours."]],
    q: [{ q: 'يوسف بيسأل عن إيه؟', keys: ['seat', 'كرسي', 'كرسى'], model: 'He asks if the seat is free.' }, { q: 'هيوصلوا إسكندرية الساعة كام؟', keys: ['ten', '10', '١٠', 'عشرة'], model: 'At ten.' }, { q: 'فاضل كام ساعة؟', keys: ['two', 'ساعتين', 'اتنين'], model: 'Two more hours.' }] },
  { n: 9, unlock: 25, place: 'في الفندق', lines: [["Receptionist", "Good evening. Do you have a reservation?"], ["Youssef", "Yes. My name is Youssef Ali."], ["Receptionist", "A single room for two nights?"], ["Youssef", "Yes, that is right. Is breakfast included?"], ["Receptionist", "Yes, from seven to ten."]],
    q: [{ q: 'يوسف حجز إيه؟', keys: ['single', 'فردية', 'فرديه'], model: 'A single room for two nights.' }, { q: 'الفطار شامل؟', keys: ['yes', 'included', 'أيوه', 'ايوه'], bad: ['no', 'لأ', 'لا'], model: 'Yes, breakfast is included.' }, { q: 'الفطار من كام لكام؟', keys: ['seven', '7', '٧', 'سبعة', 'ten', '10', '١٠', 'عشرة'], model: 'From seven to ten.' }] },
  { n: 10, unlock: 28, place: 'في المدرسة', lines: [["Teacher", "Youssef, why were you late today?"], ["Youssef", "I am sorry. The bus was late."], ["Teacher", "Please come early tomorrow. We have a test."], ["Youssef", "I know. I will be here at eight."], ["Teacher", "Good. Sit down, please."]],
    q: [{ q: 'يوسف اتأخر ليه؟', keys: ['bus', 'أتوبيس', 'اتوبيس'], model: 'The bus was late.' }, { q: 'بكرة فيه إيه؟', keys: ['test', 'اختبار', 'امتحان'], model: 'A test.' }, { q: 'هيجي الساعة كام؟', keys: ['eight', '8', '٨', 'تمانية'], model: 'At eight.' }] }
];

function dictPool() {
  const out = [];
  reachUnits().forEach((u) => {
    const c = contentOf(u);
    if (c && c.listen) c.listen.items.forEach((x) => { if (x.say && x.say.split(' ').length >= 3) out.push({ say: x.say, u: u.n }); });
  });
  return out;
}
function dictItems(n) {
  const pool = dictPool();
  return shuffleIn(pool).slice(0, n || 6);
}
function dialogsOpen() { return DIALOGS.filter((d) => passedCount() >= d.unlock); }

let DICT = null, DIAL = null;

function screenListenLab() {
  const dOpen = dialogsOpen().length;
  const done = (S.listen && S.listen.dict) || 0;
  return `<div class="screen">
    <div class="between" style="margin-bottom:6px">
      <div><p class="h1">الاستماع</p><p class="sub">كلام إنجليزي طبيعي — من غير ما تشوف النص</p></div>
      <button class="spk" data-go="skills" aria-label="رجوع">${ico('chev', 18)}</button>
    </div>
    <button class="card" data-lstart="dict" style="width:100%;text-align:right;padding:16px;margin-top:12px;font-family:inherit;color:var(--ink)">
      <div class="between"><b style="font-size:14px">إملاء</b><span class="kbd">${fmt(done)} جملة</span></div>
      <p class="sub" style="margin-top:6px">تسمع جملة وتكتبها زي ما سمعتها، وبعدها نشوف الفرق كلمة بكلمة.</p>
    </button>
    <button class="card" data-lstart="dial" style="width:100%;text-align:right;padding:16px;margin-top:10px;font-family:inherit;color:var(--ink)">
      <div class="between"><b style="font-size:14px">محادثة قصيرة</b><span class="kbd">${fmt(dOpen)} من ${fmt(DIALOGS.length)} مفتوحة</span></div>
      <p class="sub" style="margin-top:6px">حوار ٤–٦ سطور تسمعه، وتجاوب ٣ أسئلة، والنص يظهر بعد ما تجاوب.</p>
    </button>
  </div>`;
}

function screenDict() {
  if (!DICT) DICT = { items: dictItems(6), i: 0, typed: '', checked: false, ok: 0, diff: null };
  const it = DICT.items[DICT.i];
  if (!it) return screenListenLab();
  const words = it.say.replace(/[.,!?]/g, '').split(/\s+/);
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="listenlab">${ico('chev', 15)} الاستماع</button>
      <span class="kbd">${fmt(DICT.i + 1)} من ${fmt(DICT.items.length)}</span>
    </div>
    <div class="card" style="padding:16px;margin-top:6px;text-align:center">
      <button class="spk big" data-dictplay aria-label="اسمع الجملة" style="margin:0 auto;width:76px;height:76px">${ico('vol', 30)}</button>
      <p class="kbd" style="margin-top:10px">اسمع الجملة واكتبها — تقدر تسمعها كذا مرة</p>
      <div class="row" style="gap:8px;justify-content:center;margin-top:10px">
        <button class="btn ghost" style="padding:10px 16px" data-dictplay="slow">${ico('vol', 13)} أبطأ</button>
        <button class="btn ghost" style="padding:10px 16px" data-dictplay="normal">${ico('vol', 13)} عادي</button>
      </div>
    </div>
    <input id="dictInput" class="dictin" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type what you hear…" value="${DICT.typed.replace(/"/g, '&quot;')}" ${DICT.checked ? 'disabled' : ''}>
    ${!DICT.checked ? `<button class="btn primary full" style="margin-top:10px;padding:15px" data-dictcheck>تحقق</button>` : `
      <div class="card" style="padding:14px;margin-top:10px">
        <div class="between"><b style="font-size:13px">الصح</b><span class="kbd">${DICT.diff && DICT.diff.ok ? 'صح ✓' : 'فيه فروق'}</span></div>
        <p class="en" dir="ltr" style="margin-top:8px;font-size:15px;font-weight:800">${it.say}</p>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px">${words.map((w, k) => {
          const got = DICT.diff && DICT.diff.got[k];
          return `<span class="sk ${got === w.toLowerCase() ? 'on' : ''}" style="${got === w.toLowerCase() ? '' : 'opacity:.6'}" dir="ltr">${got === w.toLowerCase() ? '✓' : '✗'} ${w}</span>`;
        }).join('')}</div>
      </div>
      <button class="btn primary full" style="margin-top:10px;padding:15px" data-dictnext>${DICT.i + 1 >= DICT.items.length ? 'شوف النتيجة' : 'الجملة اللي بعدها'}</button>`}
  </div>`;
}

function dictCheck() {
  const it = DICT.items[DICT.i];
  const norm = (t) => String(t || '').toLowerCase().replace(/[.,!?;:'"’]/g, '').replace(/\s+/g, ' ').trim();
  const target = norm(it.say).split(' ');
  const got = norm(DICT.typed).split(' ');
  const okAll = target.join(' ') === got.join(' ');
  DICT.diff = { ok: okAll, got: got };
  DICT.checked = true;
  if (!S.listen) S.listen = { dict: 0, dial: {} };
  if (okAll) { DICT.ok++; S.listen.dict = (S.listen.dict || 0) + 1; addXp(5); sfx('ok'); } else sfx('no');
  save();
  render();
}
function dictNext() {
  DICT.i++; DICT.typed = ''; DICT.checked = false; DICT.diff = null;
  if (DICT.i >= DICT.items.length) { const pct = Math.round((DICT.ok / DICT.items.length) * 100); toast(`خلصت الإملاء · ${pct}٪`); DICT = null; go('listenlab'); return; }
  render();
}

function screenDialList() {
  const open = dialogsOpen();
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="listenlab">${ico('chev', 15)} الاستماع</button>
      <span class="kbd">${fmt(open.length)} من ${fmt(DIALOGS.length)}</span>
    </div>
    <p class="h1" style="font-size:20px">محادثات</p>
    <div class="card" style="padding:8px;margin-top:10px">
      ${DIALOGS.map((d) => {
        const isOpen = passedCount() >= d.unlock;
        const best = S.listen && S.listen.dial ? (S.listen.dial[d.n] || 0) : 0;
        return `<button class="wrow" data-dial="${isOpen ? d.n : ''}" ${isOpen ? '' : 'disabled'} style="width:100%;text-align:right;opacity:${isOpen ? 1 : .55}">
          <div class="l"><div class="en" style="font-size:13.5px">${d.place}</div><div class="ar">${isOpen ? (best ? `أحسن ${fmt(best)}٪` : 'مفتوحة') : `تفتح بعد الوحدة ${fmt(d.unlock)}`}</div></div>
          <span style="font-size:12px;color:${best ? 'var(--mint)' : 'var(--muted)'}">${best ? '✓' : isOpen ? ico('chev', 14) : ico('lock', 14)}</span>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function screenDial(n) {
  const d = DIALOGS.filter((x) => x.n === n)[0];
  if (!d) return screenDialList();
  if (!DIAL || DIAL.n !== n) DIAL = { n: n, phase: 'listen', qi: 0, res: null, typed: '', ok: 0, showText: false };
  if (DIAL.phase === 'listen') {
    return `<div class="screen">
      <div class="between" style="margin-bottom:8px">
        <button class="backbtn" data-go="diallist">${ico('chev', 15)} المحادثات</button>
        <span class="kbd">${d.place}</span>
      </div>
      <div class="card" style="padding:22px 16px;text-align:center;margin-top:8px">
        <button class="spk big" data-dialplay aria-label="اسمع المحادثة" style="margin:0 auto;width:84px;height:84px">${ico('vol', 32)}</button>
        <p class="h1" style="font-size:16px;margin-top:14px">اسمع المحادثة</p>
        <p class="kbd" style="margin-top:8px">${fmt(d.lines.length)} سطور · ${d.place} — النص هيظهر بعد الأسئلة</p>
        <button class="btn ghost" style="margin-top:14px;padding:11px 20px" data-dialplay="slow">أبطأ</button>
      </div>
      <button class="btn primary full" style="margin-top:14px;padding:15px" data-dialq="1">${ico('bolt', 16)} الأسئلة</button>
    </div>`;
  }
  const q = d.q[DIAL.qi];
  const last = DIAL.qi + 1 >= d.q.length;
  const typed = (DIAL.typed || '').replace(/"/g, '&quot;');
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-diallisten="1">${ico('chev', 15)} اسمع تاني</button>
      <span class="kbd">سؤال ${fmt(DIAL.qi + 1)} من ${fmt(d.q.length)}</span>
    </div>
    <div class="run" style="margin-top:8px">
      <p class="q" dir="rtl">${q.q}</p>
      <p class="kbd" style="margin-top:2px">اكتب إجابتك بنفسك — بالإنجليزي، أو بالعربي لو أسهل</p>
      <input id="dialInput" class="dictin" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your answer…" value="${typed}" ${DIAL.res !== null ? 'disabled' : ''}>
      ${DIAL.res === null ? `<button class="btn primary full" style="margin-top:10px;padding:15px" data-dialcheck>${ico('check', 16)} تحقق</button>` : `
        <div class="fb ${DIAL.res ? 'ok' : 'bad'} pop"><b>${DIAL.res ? 'صح ✓' : 'مش دقيق'}</b><span class="fbline">${DIAL.res ? 'الإجابة الصح:' : 'الإجابة الصح:'}</span><span class="en" dir="ltr" style="display:block;text-align:left;font-size:13.5px;font-weight:800;margin-top:4px">${q.model}</span></div>
        ${DIAL.res ? '' : `<button class="btn primary full" style="margin-top:12px" data-dialnext="1">${last ? 'شوف النص والنتيجة' : 'كمّله'}</button>`}`}
      ${DIAL.phase === 'done' ? `<div class="card" style="padding:14px;margin-top:12px">
        <b style="font-size:13px">نص المحادثة</b>
        ${d.lines.map((l) => `<div class="between" style="margin-top:8px"><span class="kbd">${l[0]}</span><span class="en" dir="ltr" style="font-size:13px;text-align:right;flex:1;margin-right:8px">${tapText(l[1])}</span></div>`).join('')}
      </div>` : ''}
    </div>
  </div>`;
}

function ansNorm(t) {
  return String(t || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[ىی]/g, 'ي').replace(/[ةۀ]/g, 'ه').replace(/[أإآٱ]/g, 'ا').replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي')
    .replace(/[.,!?;:'"’؟،]/g, ' ').replace(/\s+/g, ' ').trim();
}
function ansStem(w) { return String(w || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '').replace(/(ing|ed|es|s)$/, ''); }
function lev1(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    if (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true;
    return false;
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
function ansNear(txt, q) {
  const toks = ansNorm(txt).split(' ').filter(Boolean);
  const keys = ((q && q.keys) || []).map(ansNorm).filter(Boolean);
  if (!toks.length || !keys.length) return false;
  return keys.some((k) => {
    const kw = k.split(' ').filter(Boolean);
    if (kw.length === 1) return toks.some((t) => t.length > 2 && k.length > 2 && lev1(t, k));
    return kw.some((w) => w.length > 2 && toks.some((t) => lev1(t, w)));
  });
}
function ansOk(txt, q) {
  const n = ansNorm(txt);
  if (!n) return false;
  const toks = n.split(' ').map(ansStem).filter(Boolean);
  const keys = (q && q.keys) || [], bad = (q && q.bad) || [];
  const hit = (k) => {
    const kk = ansNorm(k); if (!kk) return false;
    const kw = kk.split(' ').map(ansStem).filter(Boolean);
    if (!kw.length) return false;
    if (kw.length === 1) return toks.indexOf(kw[0]) >= 0 || n.indexOf(kk) >= 0;
    return kw.every((w) => toks.indexOf(w) >= 0) || n.indexOf(kk) >= 0;
  };
  if (bad.some(hit)) return false;
  return keys.some(hit);
}
function dialCheck() {
  const d = DIALOGS.filter((x) => x.n === DIAL.n)[0];
  const q = d.q[DIAL.qi];
  const el = document.querySelector('#dialInput');
  DIAL.typed = el ? el.value : '';
  if (!ansNorm(DIAL.typed)) { toast('اكتب إجابتك الأول'); return; }
  DIAL.res = ansOk(DIAL.typed, q);
  if (DIAL.res) { DIAL.ok++; skHit('listen', true); addXp(4); sfx('ok'); } else { skHit('listen', false); sfx('no'); }
  render();
  if (DIAL.res) setTimeout(() => { if (DIAL && DIAL.res === true) dialNext(); }, 1200);
}
function dialNext() {
  const d = DIALOGS.filter((x) => x.n === DIAL.n)[0];
  DIAL.qi++; DIAL.res = null; DIAL.typed = '';
  if (DIAL.qi >= d.q.length) {
    const pct = Math.round((DIAL.ok / d.q.length) * 100);
    if (!S.listen) S.listen = { dict: 0, dial: {} };
    if (!S.listen.dial) S.listen.dial = {};
    S.listen.dial[d.n] = Math.max(S.listen.dial[d.n] || 0, pct);
    save();
    DIAL.phase = 'done';
    toast(`خلصت المحادثة · ${pct}٪`);
    render();
    return;
  }
  render();
}
/* ================= معمل الكتابة: مصحح قواعد + مهام إنتاج ================= */

/* مهام الكتابة — كل مهمة ٣ جمل، مرتبطة بوحدة يفتح لما يوصلها */
const WTASKS = [
  { n: 1, unlock: 1, title: 'عرّفني بنفسك', rule: 'السن بنقوله بفعل الكينونة مش بفعل الملكية.', forms: ['I am twenty years old.'], anchors: ['name', 'from', 'years', 'old', 'study', 'student', 'school', 'work', 'live'],
    items: [{ hint: 'اسمك ومنين', model: 'My name is Youssef. I am from Cairo.' }, { hint: 'عندك كام سنة', model: 'I am twenty years old.' }, { hint: 'بتدرس إيه', model: 'I study English at school.' }] },
  { n: 2, unlock: 2, title: 'يومك', rule: 'الحاجة اللي بتحصل كل يوم بتتكتب في المضارع البسيط، والفاعل قبل الفعل.', forms: ['I wake up at seven.', 'I go to school by bus.'], anchors: ['wake', 'up', 'eat', 'breakfast', 'go', 'school', 'bus', 'morning', 'work'],
    items: [{ hint: 'بتصحى الساعة كام', model: 'I wake up at seven o clock.' }, { hint: 'بتفطر إيه', model: 'I eat bread and cheese for breakfast.' }, { hint: 'بتروح المدرسة إزاي', model: 'I go to school by bus.' }] },
  { n: 3, unlock: 4, title: 'عندك إيه', rule: 'ضمير الغائب المفرد (هو وهي) بياخد صيغة مختلفة عن باقي الضمائر.', forms: ['My brother has a new phone.', 'I have a car.'], anchors: ['have', 'has', 'room', 'desk', 'phone', 'car', 'brother', 'sister', 'house'],
    items: [{ hint: 'عندك إيه في أوضتك', model: 'I have a small desk in my room.' }, { hint: 'أخوك عنده إيه', model: 'My brother has a new phone.' }, { hint: 'إيه اللي مش عندك', model: 'I do not have a car.' }] },
  { n: 4, unlock: 6, title: 'بتحب إيه', rule: 'بعد أفعال الحب والتفضيل الفعل التاني بياخد ing، وبعد أفعال الرغبة بنحط to.', forms: ['I like playing football.', 'I want to go.'], anchors: ['like', 'love', 'eat', 'fish', 'playing', 'play', 'coffee', 'football', 'want'],
    items: [{ hint: 'بتحب تاكل إيه', model: 'I like eating fish.' }, { hint: 'بتحب تعمل إيه في الويك إند', model: 'I like playing football with my friends.' }, { hint: 'مش بتحب إيه', model: 'I do not like coffee.' }] },
  { n: 5, unlock: 9, title: 'إمبارح', rule: 'الكلام عن حاجة خلصت إمبارح بيبقى فعلها في الماضي.', forms: ['go → went', 'eat → ate'], anchors: ['went', 'go', 'ate', 'eat', 'saw', 'see', 'yesterday', 'market', 'friend'],
    items: [{ hint: 'عملت إيه إمبارح', model: 'Yesterday I went to the market.' }, { hint: 'أكلت إيه', model: 'I ate rice and chicken.' }, { hint: 'شفت مين', model: 'I saw my friend Ali.' }] },
  { n: 6, unlock: 12, title: 'بكرة', rule: 'الكلام عن بكرة بيبقى بفعل مساعد للمستقبل، والفعل بعده زي ما هو.', forms: ['Tomorrow I will study English.'], anchors: ['will', 'going', 'tomorrow', 'study', 'visit', 'meet', 'grandmother', 'friend'],
    items: [{ hint: 'هتعمل إيه بكرة', model: 'Tomorrow I will study English.' }, { hint: 'هتروح فين', model: 'I am going to visit my grandmother.' }, { hint: 'هتقابل مين', model: 'I will meet my friend at six.' }] },
  { n: 7, unlock: 15, title: 'في المطعم', rule: 'لو بتطلب بأدب في مطعم، استخدم صيغة الطلب المهذبة.', forms: ['I would like chicken, please.', 'Can I have the bill, please?'], anchors: ['would', 'like', 'can', 'have', 'chicken', 'rice', 'water', 'bill', 'please', 'order'],
    items: [{ hint: 'عايز تاكل إيه', model: 'I would like chicken and rice, please.' }, { hint: 'عايز تشرب إيه', model: 'Can I have a glass of water, please?' }, { hint: 'اطلب الفاتورة', model: 'Can I have the bill, please?' }] },
  { n: 8, unlock: 18, title: 'اسأل سؤال', rule: 'السؤال يبدأ بأداة السؤال، وبعدها الفعل المساعد، وبعدها الفاعل.', forms: ['Where is the bank?', 'What time does the train leave?'], anchors: ['how', 'much', 'where', 'what', 'time', 'does', 'is', 'bank', 'shirt', 'train'],
    items: [{ hint: 'اسأل عن السعر', model: 'How much is this shirt?' }, { hint: 'اسأل عن المكان', model: 'Where is the bank?' }, { hint: 'اسأل عن ميعاد القطر', model: 'What time does the train leave?' }] },
  { n: 9, unlock: 21, title: 'وصف حد', rule: 'الوصف بياخد فعل الكينونة، واللي عنده حاجة بياخد فعل الملكية.', forms: ['He is tall. He has black hair.'], anchors: ['friend', 'is', 'tall', 'has', 'hair', 'works', 'bank', 'wears', 'shirt'],
    items: [{ hint: 'صاحبك شكله إيه', model: 'My friend is tall and he has black hair.' }, { hint: 'هو بيشتغل إيه', model: 'He works in a bank.' }, { hint: 'بيلبس إيه', model: 'He wears a white shirt every day.' }] },
  { n: 10, unlock: 24, title: 'حكاية قصيرة', rule: 'احكي اللي حصل في الماضي: فعل الكينونة في الماضي، والأفعال في الماضي.', forms: ['Last week I was in Alexandria.'], anchors: ['was', 'were', 'week', 'alexandria', 'family', 'walked', 'ate', 'day', 'went'],
    items: [{ hint: 'كنت فين', model: 'Last week I was in Alexandria with my family.' }, { hint: 'عملتوا إيه', model: 'We walked near the sea and we ate fish.' }, { hint: 'الرحلة كانت عاملة إزاي', model: 'It was a very good day.' }] }
];

const W_PRON = ['i', 'he', 'she', 'it', 'we', 'they', 'you'];
const W_BE = { i: 'am', he: 'is', she: 'is', it: 'is', we: 'are', they: 'are', you: 'are' };
const W_MODAL = ['can', 'will', 'would', 'must', 'should', 'may', 'could', 'do', 'does', 'did', 'dont', 'doesnt', 'didnt', 'not'];
const W_ADJ = ['happy', 'sad', 'tired', 'hungry', 'thirsty', 'angry', 'busy', 'sick', 'ready', 'late', 'early', 'cold', 'hot', 'afraid', 'fine', 'ok', 'okay', 'from', 'old', 'young', 'tall', 'short', 'big', 'small', 'nice', 'beautiful', 'new', 'free', 'here', 'there', 'twenty', 'thirty', 'eighteen', 'nineteen', 'sixteen', 'fifteen', 'fourteen', 'thirteen', 'eleven', 'twelve', 'ten', 'nine', 'eight', 'seven', 'six', 'five', 'four', 'three', 'two', 'one', 'student', 'teacher', 'engineer', 'doctor', 'nurse', 'driver', 'farmer', 'police'];
const W_VERBS = ['go', 'eat', 'play', 'like', 'love', 'have', 'want', 'need', 'study', 'live', 'work', 'read', 'write', 'watch', 'make', 'take', 'buy', 'drink', 'come', 'see', 'speak', 'help', 'wake', 'sleep', 'walk', 'run', 'sit', 'meet', 'visit', 'open', 'close', 'cook', 'wash', 'clean', 'start', 'finish', 'send', 'call', 'ask', 'answer', 'learn', 'teach', 'travel', 'carry', 'know', 'think', 'say', 'tell', 'give', 'get', 'find', 'leave', 'wear', 'eat', 'go'];
const W_PAST = { go: 'went', eat: 'ate', see: 'saw', have: 'had', do: 'did', buy: 'bought', come: 'came', take: 'took', make: 'made', get: 'got', drink: 'drank', run: 'ran', say: 'said', give: 'gave', meet: 'met', write: 'wrote', sleep: 'slept', wake: 'woke', sit: 'sat', speak: 'spoke', find: 'found', leave: 'left', tell: 'told', think: 'thought', wear: 'wore', know: 'knew' };
const W_COUNT = ['book', 'friend', 'day', 'hour', 'minute', 'year', 'car', 'room', 'house', 'word', 'sentence', 'pen', 'table', 'chair', 'cup', 'glass', 'apple', 'egg', 'shirt', 'shoe', 'bag', 'phone', 'ticket', 'bottle', 'photo', 'box', 'class', 'city', 'country', 'story', 'family', 'brother', 'sister', 'son', 'daughter', 'child', 'man', 'woman', 'person', 'student', 'teacher'];
const W_IRREG_PL = { child: 'children', man: 'men', woman: 'women', person: 'people' };
const W_TYPO = {
  recieve: 'receive', freind: 'friend', freinds: 'friends', beacuse: 'because', becuase: 'because', becaus: 'because',
  tommorow: 'tomorrow', tomorow: 'tomorrow', yestarday: 'yesterday', yesterdayy: 'yesterday', gooing: 'going',
  studing: 'studying', studdy: 'study', writting: 'writing', wating: 'waiting', waching: 'watching',
  lisen: 'listen', lission: 'listen', diferent: 'different', diffrent: 'different', hapy: 'happy',
  hongry: 'hungry', beutiful: 'beautiful', beatiful: 'beautiful', famly: 'family', famliy: 'family',
  broher: 'brother', sistr: 'sister', teacer: 'teacher', teachr: 'teacher', scool: 'school', schol: 'school',
  wrok: 'work', lern: 'learn', laern: 'learn', remeber: 'remember', rember: 'remember', anser: 'answer',
  anwser: 'answer', quetion: 'question', questin: 'question', alot: 'a lot', thier: 'their', wich: 'which',
  evry: 'every', allways: 'always', somtimes: 'sometimes', usally: 'usually', waht: 'what', plese: 'please',
  plz: 'please', thanx: 'thanks', thx: 'thanks', befor: 'before', aftr: 'after', frist: 'first', secend: 'second',
  monthe: 'month', weke: 'week', minets: 'minutes', owr: 'hour', ours: 'hours', mone: 'money', mony: 'money'
};

const W_FUNC = ['the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'is', 'am', 'are', 'was', 'were', 'be', 'not', 'do', 'does', 'did', 'dont', 'doesnt', 'didnt', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'very', 'much', 'many', 'some', 'any', 'there', 'here', 'what', 'where', 'when', 'who', 'why', 'how', 'please', 'thanks', 'thank', 'you', 'i', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'us', 'them', 'yes', 'no', 'ok', 'okay'];
const W_PROPER = ['youssef', 'ali', 'salma', 'karim', 'ahmed', 'mohamed', 'mona', 'sara', 'omar', 'hassan', 'nile', 'cairo', 'alexandria', 'egypt', 'english', 'arabic', 'giza', 'friday', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'ramadan', 'eid'];
const W_NUMW = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'many', 'several'];
const W_FREQ = ['always', 'usually', 'often', 'sometimes', 'never'];
function wKey(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function wSplit(t) { return String(t || '').replace(/[’]/g, "'").replace(/[.,!?;:]+/g, ' ').trim().split(/\s+/).filter(Boolean); }
function wBidi(t) { return String(t || '').replace(/[A-Za-z][A-Za-z'’\/-]*(?: [A-Za-z][A-Za-z'’\/-]*)*/g, (m) => '<bdi>' + m + '</bdi>'); }
function wVowel(w) { return /^[aeiou]/i.test(w); }
function wPlural(w) {
  const k = wKey(w);
  if (W_IRREG_PL[k]) return W_IRREG_PL[k];
  if (/(s|sh|ch|x)$/.test(k)) return w + 'es';
  if (/[^aeiou]y$/.test(k)) return w.slice(0, -1) + 'ies';
  return w + 's';
}
function wThird(w) {
  const k = wKey(w);
  if (/(s|sh|ch|x|o)$/.test(k)) return w + 'es';
  if (/[^aeiou]y$/.test(k)) return w.slice(0, -1) + 'ies';
  return w + 's';
}
function wPastOf(w) {
  const k = wKey(w);
  if (W_PAST[k]) return W_PAST[k];
  if (/e$/.test(k)) return w + 'd';
  if (/[^aeiou]y$/.test(k)) return w.slice(0, -1) + 'ied';
  return w + 'ed';
}
function wNear(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return true;
}
function wKnownSet() {
  const set = {};
  W_FUNC.forEach((w) => { set[w] = 1; });
  W_PROPER.forEach((w) => { set[w] = 1; });
  W_VERBS.forEach((w) => { set[w] = 1; });
  W_ADJ.forEach((w) => { set[w] = 1; });
  W_COUNT.forEach((w) => { set[w] = 1; });
  Object.keys(W_PAST).forEach((w) => { set[w] = 1; set[W_PAST[w]] = 1; });
  try {
    reachUnits().forEach((u) => unitWords(u).forEach((w) => { String(w.en || '').toLowerCase().split(/[\s/]/).forEach((x) => { const k = wKey(x); if (k) set[k] = 1; }); }));
  } catch (e) {}
  return set;
}

/* المحقق: بيرجع أخطاء مفهومة + الجملة المصححة — ومش بيعلّم صح على غلط */
function checkSentence(raw) {
  const flags = [], notes = [];
  let toks = wSplit(raw);
  if (!toks.length) return { flags: [{ kind: 'empty', ar: 'اكتب الجملة الأول.' }], corrected: '', notes: [], ok: false };
  const low = () => toks.map((t) => wKey(t));
  const push = (kind, ar, ex, extra) => { flags.push(Object.assign({ kind: kind, ar: ar, ex: typeof ex === 'string' ? ex : '' }, extra || {})); };
  let guard = 0;

  /* ١) العمر: I have 20 years → I am 20 years old */
  guard = 0;
  while (guard++ < 2) {
    const L = low(), yi = L.indexOf('years');
    const hi = L.findIndex((x) => x === 'have' || x === 'has');
    if (yi > 0 && hi >= 0 && hi < yi && !L.includes('old')) {
      const subj = W_PRON.includes(L[0]) ? L[0] : 'i';
      toks[hi] = W_BE[subj] || 'am';
      toks.splice(yi + 1, 0, 'old');
      push('age', 'السن بنقوله بفعل الكينونة مش بفعل الملكية.', 'I am twenty years old.');
      continue;
    }
    break;
  }

  /* ٢) ناقص فعل الكينونة: He happy / I student / I from Cairo */
  guard = 0;
  while (guard++ < 3) {
    const L = low();
    if (L.length >= 2 && W_PRON.includes(L[0])) {
      const second = L[1];
      const isBe = ['am', 'is', 'are', 'was', 'were'].includes(second);
      const pred = W_ADJ.includes(second) || W_COUNT.includes(second) || second === 'a' || second === 'an' || /^\d+$/.test(second);
      const notVerb = !W_VERBS.includes(second) && !W_MODAL.includes(second);
      if (!isBe && pred && notVerb) {
        toks.splice(1, 0, W_BE[L[0]] || 'is');
        push('be', 'ناقص فعل الكينونة بعد الفاعل.', 'He is happy. / I am a student.');
        continue;
      }
    }
    break;
  }

  /* ٢ب) ناقص a/an بعد فعل الكينونة: I am student → I am a student */
  {
    const L = low();
    for (let i = 1; i < L.length - 1; i++) {
      if (['am', 'is', 'are'].includes(L[i]) && W_COUNT.includes(L[i + 1]) && L[i - 1] !== 'a' && L[i - 1] !== 'an') {
        toks.splice(i + 1, 0, wVowel(L[i + 1]) ? 'an' : 'a');
        push('article', 'الاسم المفرد بعد فعل الكينونة بياخد أداة نكرة.', 'I am a student.');
        break;
      }
    }
  }

  /* ٣) am/is/are + فعل مجرد: I am go → I go */
  {
    const L = low();
    if (L.length >= 3 && W_PRON.includes(L[0]) && ['am', 'is', 'are'].includes(L[1]) && W_VERBS.includes(L[2])) {
      toks.splice(1, 1);
      push('beverb', 'مش بنحط فعل الكينونة قبل الفعل مباشرة. لو عادة قول الفعل لوحده، ولو دلوقتي ضيف ing.', 'I go to school. / I am going now.');
    }
  }

  /* ٤) he/she/it + don't / doesn't + s */
  {
    const L = low();
    const third = ['he', 'she', 'it'].includes(L[0]) || (L[0] && !W_PRON.includes(L[0]) && !L[0].endsWith('s'));
    const di = L.findIndex((x) => x === 'dont');
    if (di > 0 && third) { toks[di] = "doesn't"; push('does', 'مع ضمير المفرد الغائب بنستخدم صيغة النفي الخاصة بيه.', "He doesn't like coffee."); }
  }
  {
    const L = low();
    const ni = L.findIndex((x) => x === 'doesnt' || x === 'didnt');
    if (ni >= 0 && ni + 1 < L.length) {
      const v = L[ni + 1];
      if (W_VERBS.includes(v) && (toks[ni + 1].endsWith('s') || toks[ni + 1].endsWith('es'))) {
        toks[ni + 1] = toks[ni + 1].replace(/(es|s)$/, '');
        push('does2', 'بعد النفي الفعل بيرجع لصورته الأصلية من غير إضافة.', "He doesn't go.");
      }
    }
  }

  /* ٥) الفعل مع he/she/it بياخد s */
  {
    const L = low();
    const vi = L.findIndex((x, i) => i > 0 && W_VERBS.includes(x));
    if (vi > 0) {
      const subj = L.slice(0, vi);
      const pluralSubj = subj.some((x) => ['i', 'we', 'they', 'you'].includes(x)) || subj.some((x) => x.endsWith('s') && x.length > 3);
      const prev = L[vi - 1];
      const blocked = W_MODAL.includes(prev) || ['to'].includes(prev);
      const pastCtx = L.some((x) => x === 'yesterday' || x === 'ago' || x === 'last' || x === 'was' || x === 'were');
      if (!pluralSubj && !blocked && !pastCtx) {
        const w = toks[vi];
        toks[vi] = wThird(w);
        push('third', 'ضمير المفرد الغائب بياخد حرف إضافي في آخر الفعل.', 'He goes. / She likes tea.', { word: wKey(w) });
      }
    }
  }

  /* ٦) like + فعل / want + فعل */
  {
    const L = low();
    for (let i = 0; i < L.length - 1; i++) {
      if ((L[i] === 'like' || L[i] === 'likes' || L[i] === 'love' || L[i] === 'loves') && W_VERBS.includes(L[i + 1])) {
        const w = toks[i + 1];
        toks[i + 1] = /e$/.test(wKey(w)) ? w.slice(0, -1) + 'ing' : w + 'ing';
        push('likeing', 'بعد أفعال الحب الفعل التاني بياخد ing.', 'I like playing football.');
        break;
      }
      if ((L[i] === 'want' || L[i] === 'wants' || L[i] === 'need' || L[i] === 'needs') && W_VERBS.includes(L[i + 1])) {
        toks.splice(i + 1, 0, 'to');
        push('wantto', 'بعد أفعال الرغبة بنحط to قبل الفعل.', 'I want to go.');
        break;
      }
    }
  }

  /* ٧) إمبارح/ago = ماضي */
  {
    const L = low();
    const pastCtx = L.some((x) => x === 'yesterday' || x === 'ago') || (L.includes('last') && L.some((x) => ['week', 'night', 'year', 'month', 'friday', 'saturday', 'sunday'].includes(x)));
    if (pastCtx) {
      for (let i = 1; i < L.length; i++) {
        const k = L[i];
        if (W_VERBS.includes(k) && !W_MODAL.includes(L[i - 1]) && L[i - 1] !== 'to' && !toks[i].endsWith('s')) {
          const w = toks[i];
          toks[i] = wPastOf(w);
          push('tense', 'الكلام عن إمبارح فعلُه في الماضي.', 'go → went', { word: k });
          break;
        }
      }
    }
  }

  /* ٨) a / an */
  {
    const L = low();
    for (let i = 0; i < L.length - 1; i++) {
      const nxt = L[i + 1];
      const exc = ['university', 'uniform', 'user', 'one', 'hour', 'honest', 'european'];
      if (L[i] === 'a' && wVowel(nxt) && !exc.includes(nxt)) { toks[i] = 'an'; push('aan', 'قبل الصوت المتحرك أداة النكرة بتتكتب بشكل مختلف.', 'an apple'); }
      else if (L[i] === 'an' && !wVowel(nxt) && !['hour', 'honest'].includes(nxt)) { toks[i] = 'a'; push('aan', 'قبل الصوت الساكن أداة النكرة بتتكتب بشكل مختلف.', 'a book'); }
    }
  }

  /* ٩) الجمع بعد الأرقام و many */
  {
    const L = low();
    for (let i = 0; i < L.length - 1; i++) {
      const k = L[i];
      const isNum = W_NUMW.includes(k) || (/^\d+$/.test(k) && +k > 1);
      if (isNum && W_COUNT.includes(L[i + 1])) {
        toks[i + 1] = wPlural(toks[i + 1]);
        push('plural', 'بعد الرقم أو كلمة «كثير» الاسم بيبقى جمع.', 'two books / many friends', { word: L[i + 1] });
      }
    }
  }

  /* ١٠) ترتيب: I very like → I like … very much / always I go → I always go */
  {
    const L = low();
    if (L[1] === 'very' && W_VERBS.includes(L[2])) {
      toks.splice(1, 1);
      toks.push('very', 'much');
      push('order', 'ظرف الدرجة بييجي في آخر الجملة، مش قبل الفعل.', 'I like it very much.');
    }
  }
  {
    const L = low();
    if (W_FREQ.includes(L[0]) && W_PRON.includes(L[1])) {
      const adv = toks.shift();
      toks.splice(1, 0, adv);
      push('order2', 'ظرف التكرار بييجي بعد الفاعل.', 'I always go.');
    }
  }

  /* ١١) تعبيرات ثابتة */
  {
    const L = low();
    const hi = L.indexOf('home');
    if (hi > 0 && L[hi - 1] === 'to') { toks.splice(hi - 1, 1); push('home', 'مع كلمة «البيت» مش بنستخدم حرف الجر.', 'I go home.'); }
    const ai = L.indexOf('agree');
    if (ai > 0 && ['am', 'is', 'are'].includes(L[ai - 1])) { toks.splice(ai - 1, 1); push('agree', 'فعل الموافقة بيتكتب لوحده من غير فعل كينونة.', 'I agree.'); }
  }

  /* ١٢) إملاء — قايمة أخطاء معروفة بس، مفيش تخمين */
  {
    const L = low();
    for (let i = 0; i < L.length; i++) {
      const k = L[i];
      if (!W_TYPO[k]) continue;
      const fix = W_TYPO[k];
      if (fix.indexOf(' ') >= 0) { toks.splice(i, 1, fix.split(' ')[0], fix.split(' ')[1]); }
      else toks[i] = fix;
      push('spell', 'إملاء: الكلمة اتكتبت غلط، والكلمة الصح دخلت المراجعة.', { word: fix, spell: true, ex: fix });
    }
  }

  /* شكل الجملة (ملاحظة مش غلطة) */
  const isQ = /\?\s*$/.test(String(raw));
  let out = toks.join(' ');
  if (out && /^[a-z]/.test(out)) { out = out.charAt(0).toUpperCase() + out.slice(1); notes.push('خلي أول حرف كابيتال.'); }
  const hadDot = /[.!?]\s*$/.test(String(raw));
  if (out) out = out + (isQ ? '?' : '.');
  if (out && !hadDot) notes.push('حط نقطة في آخر الجملة.');
  return { flags: flags, corrected: out, notes: notes, ok: flags.length === 0 };
}

/* ================= واجهة معمل الكتابة ================= */
let WRITE = null;
function wOpen() { return WTASKS.filter((t) => passedCount() >= t.unlock); }
function wBest(n) { return (S.write && S.write[n] && S.write[n].best) || 0; }

function wFeedReview(flags) {
  flags.forEach((f) => {
    if (!f.word) return;
    const w = WORDS.filter((x) => String(x.en || '').toLowerCase().trim() === f.word)[0];
    if (w) bookAdd(w.id);
  });
}

function screenWriteLab() {
  const open = wOpen().length;
  return `<div class="screen">
    <div class="between" style="margin-bottom:10px">
      <button class="backbtn" data-go="home">${ico('chev', 15)} الرئيسية</button>
      <span class="kbd">${fmt(open)} من ${fmt(WTASKS.length)} مفتوحة</span>
    </div>
    <h1 class="h1" style="font-size:22px">الكتابة</h1>
    <p class="kbd" style="margin-top:4px">تكتب بنفسك، والمنصة تصحح وتقولك الغلطة فين وليه — مفيش اختيارات.</p>
    <div style="margin-top:14px">
      ${WTASKS.map((t) => {
        const isOpen = passedCount() >= t.unlock;
        const best = wBest(t.n);
        return `<button class="card" data-wtask="${isOpen ? t.n : ''}" ${isOpen ? '' : 'disabled'} style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:13px 15px;margin-bottom:8px;font-family:inherit;color:var(--ink);opacity:${isOpen ? 1 : .55}">
          <span class="wico">${ico('brain', 18)}</span>
          <span style="flex:1">
            <b style="font-size:14px;display:block">${t.title}</b>
            <span class="kbd" style="font-size:11.5px">${isOpen ? (best ? 'أحسن نتيجة ' + fmt(best) + '٪' : 'لسه ما كتبتهاش') : 'تفتح بعد الوحدة ' + fmt(t.unlock)}</span>
          </span>
          ${isOpen ? ico('chev', 14, 'transform:rotate(180deg)') : ''}
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function screenWrite(n) {
  const t = WTASKS.filter((x) => x.n === n)[0];
  if (!t) return screenWriteLab();
  if (!WRITE || WRITE.n !== n) WRITE = { n: n, texts: ['', '', ''], res: null, score: 0 };
  const done = !!WRITE.res;
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="writelab">${ico('chev', 15)} الكتابة</button>
      <span class="kbd">${t.title}</span>
    </div>
    <div class="card" style="padding:14px;margin-top:4px;background:var(--surface2)">
      <b style="font-size:12.5px;color:var(--muted)">القاعدة</b>
      <p dir="rtl" style="font-size:14px;line-height:1.9;margin-top:6px">${t.rule}</p>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">${(t.forms || []).map((f) => `<span class="en" dir="ltr" style="font-size:12.5px;font-weight:800;background:var(--surface);border:1px solid var(--line);border-radius:9px;padding:5px 9px">${f}</span>`).join('')}</div>
    </div>
    ${t.items.map((it, i) => {
      const r = done ? WRITE.res[i] : null;
      return `<div class="card" style="padding:14px;margin-top:10px">
        <div class="between"><b style="font-size:13px">جملة ${fmt(i + 1)}</b><span class="kbd">${it.hint}</span></div>
        <input id="wIn${i}" class="dictin" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Write your sentence in English…" value="${(WRITE.texts[i] || '').replace(/"/g, '&quot;')}" ${done ? 'disabled' : ''}>
        ${r ? `<div style="margin-top:10px">
          ${r.ok ? `<div class="fb ok pop"><b>سليمة ✓</b></div>` : `
            <div class="fb bad pop"><b>فيه ${fmt(r.flags.length)} غلطة</b></div>
            ${r.flags.map((f) => `<div class="wfix"><span class="kbd" style="font-size:11.5px">${f.kind === 'spell' ? 'إملاء' : 'قاعدة'}</span><p dir="rtl" style="font-size:13.5px;line-height:1.85;margin-top:3px">${f.ar}</p>${f.ex ? `<div class="en" dir="ltr" style="text-align:left;font-size:13px;font-weight:800;margin-top:5px;color:var(--ink2)">${f.ex}</div>` : ''}</div>`).join('')}
            <div style="margin-top:8px"><span class="kbd" style="font-size:11.5px">الجملة الصح</span>
              <div class="en" dir="ltr" style="text-align:left;font-size:14px;font-weight:800;margin-top:3px">${r.corrected}</div></div>`}
          ${r.offTopic ? `<p style="margin-top:8px;font-size:12.5px;line-height:1.8;color:var(--ink2);background:var(--surface2);border:1px dashed var(--line);border-radius:10px;padding:9px 11px">الجملة سليمة بس مش بترد على السؤال — السؤال كان عن: ${it.hint}.</p>` : ''}
          ${r.notes.length ? `<p class="kbd" style="margin-top:8px;font-size:11.5px">${r.notes.join(' · ')}</p>` : ''}
        </div>` : ''}
      </div>`;
    }).join('')}
    ${!done ? `<button class="btn primary full" style="margin-top:12px;padding:15px" data-wcheck>${ico('check', 16)} صحح كتابتي</button>`
      : `<div class="card" style="padding:16px;margin-top:12px;text-align:center">
          <b style="font-size:24px">${fmt(WRITE.score)}٪</b>
          <p class="kbd" style="margin-top:4px">${WRITE.score === 100 ? 'كل الجمل سليمة — تمام' : 'الجمل السليمة: ' + fmt(WRITE.res.filter((x) => x.ok).length) + ' من ٣'}</p>
          <div class="row" style="gap:8px;margin-top:12px">
            <button class="btn ghost" style="flex:1;padding:12px" data-wagain>اكتب تاني</button>
            <button class="btn primary" style="flex:1;padding:12px" data-go="writelab">مهمة تانية</button>
          </div>
        </div>`}
  </div>`;
}

function wCollect() {
  for (let i = 0; i < 3; i++) {
    const el = document.querySelector('#wIn' + i);
    if (el) WRITE.texts[i] = el.value;
  }
}
function wCheck() {
  wCollect();
  const t = WTASKS.filter((x) => x.n === WRITE.n)[0];
  let okCount = 0;
  const res = [];
  t.items.forEach((it, i) => {
    const r = checkSentence(WRITE.texts[i] || '');
    if (!r.flags.length && String(WRITE.texts[i] || '').trim()) {
      const lowTxt = String(WRITE.texts[i]).toLowerCase();
      const hitAnchor = (t.anchors || []).some((a) => new RegExp('(^|[^a-z])' + a + '([^a-z]|$)').test(lowTxt));
      if (!hitAnchor) r.offTopic = true;
    }
    if (!r.flags.length && String(WRITE.texts[i] || '').trim()) okCount++;
    wFeedReview(r.flags);
    res.push(r);
  });
  WRITE.res = res;
  WRITE.score = Math.round((okCount / t.items.length) * 100);
  if (!S.write) S.write = {};
  const cur = S.write[t.n] || { best: 0, tries: 0 };
  S.write[t.n] = { best: Math.max(cur.best || 0, WRITE.score), tries: (cur.tries || 0) + 1 };
  skHit('write', okCount === t.items.length);
  if (okCount === t.items.length) addXp(12); else addXp(okCount * 3);
  sfx(okCount === t.items.length ? 'ok' : 'no');
  save();
  render();
}
function wAgain() { WRITE = { n: WRITE.n, texts: ['', '', ''], res: null, score: 0 }; render(); }
/* ================= تقنيات المهارة: دروس تركات + تدريب مخصوص لكل تركة ================= */

const TECH = {
  listen: [
    { id: 'idea', t: 'متترجمش كلمة بكلمة', ar: 'ركّز على الفكرة العامة. لو مسكت كلمة واحدة مش مهمة، سيبها وكمّل. اللي بيفهم المقصود بيسجّل، واللي بيترجم كل كلمة بيتوه.',
      ex: 'A: What would you like?  B: A cup of tea, please.', say: 'I would like a cup of tea, please.',
      q: 'طلب إيه؟', keys: ['tea', 'شاي'], model: 'He ordered tea.' },
    { id: 'twice', t: 'مرة للفكرة ومرة للتفاصيل', ar: 'أول سماع: إيه الموضوع؟ تاني سماع: الأسماء والأرقام. متحاولش تمسك كل حاجة من أول مرة.',
      ex: 'The train leaves at nine tomorrow morning.', say: 'The train leaves at nine tomorrow morning.',
      q: 'القطر بيمشي الساعة كام؟', keys: ['nine', '9', '٩', 'تسعة'], model: 'At nine.' },
    { id: 'keys', t: 'امسك الكلمات المفتاحية', ar: 'في كل جملة اسم ورقم وفعل. لو مسكت التلاتة دول، غالبًا فهمت الجملة من غير ما تعرف باقي الكلمات.',
      ex: 'My sister is twenty years old and she works in a bank.', say: 'My sister is twenty years old and she works in a bank.',
      q: 'عندها كام سنة؟', keys: ['twenty', '20', '٢٠', 'عشرين'], model: 'Twenty.' },
    { id: 'predict', t: 'توقّع اللي جاي', ar: 'قبل ما تسمع، فكّر: لو ده موقف مطعم، الإجابة غالبًا أكل أو شرب. التوقع بيخلي ودنك تدور على كلمة معروفة بدل ما تتوه.',
      ex: 'Waiter: Good morning! What would you like?', say: '',
      q: 'الزبون هيرد بإيه؟ اكتب أي حاجة معقولة يطلبها.', keys: ['tea', 'coffee', 'water', 'juice', 'شاي', 'قهوة', 'مياه', 'عصير'], model: 'A cup of tea, please.' },
    { id: 'sounds', t: 'أصوات بتلخبطنا', ar: 'الأصوات بتيجي أزواج: واحد خفيف من غير اهتزاز في الحبال الصوتية، والتاني مجهور باهتزاز. خفيف الزوج الأول مجهوره صوت الباء، وخفيف الزوج التاني مجهوره صوت الڤ. وفيه كمان الثاء اللي ليها نطقين مختلفين، وآخر الفعل الماضي اللي ليه تلات نطقات. ركّز فيهم لوحدهم.', chips: ['p / b', 'f / v', 'th: this / think', '-ed: /t/ · /d/ · /ɪd/'],
      ex: 'I have a very big bag.', say: 'I have a very big bag.',
      q: 'اكتب الجملة اللي سمعتها.', keys: [], model: 'I have a very big bag.', dict: true },
    { id: 'connected', t: 'الكلام المتصل', ar: 'الإنجليزي بيتكلم متوصل، فكلمتين بيبقوا كلمة واحدة في النطق. اسمع الجملة كوحدة مش كلمات.', chips: ['did you → didja', 'going to → gonna', 'want to → wanna'],
      ex: 'Did you eat breakfast? / I am going to study.', say: 'Did you eat breakfast this morning?',
      q: 'اكتب الجملة اللي سمعتها.', keys: [], model: 'Did you eat breakfast this morning?', dict: true }
  ],
  read: [
    { id: 'skim', t: 'اقرا العنوان وأول جملة', ar: 'العنوان وأول جملة في كل فقرة بيقولوا الموضوع. اقراهم الأول في ٥ ثواني، وبعدين اقرا الباقي وأنت عارف رايح فين.',
      ex: 'My Day\nI wake up at seven every morning. I eat bread and cheese, then I go to school by bus.',
      q: 'النص بيتكلم عن إيه؟', keys: ['day', 'morning', 'يوم', 'الصبح'], model: 'About his day.' },
    { id: 'guess', t: 'متقفش عند كل كلمة', ar: 'لو كلمة غريبة، كمّل الجملة وخمّن معناها من اللي حواليها. مش محتاج تفهم كل كلمة عشان تفهم الجملة.',
      ex: 'I was very thirsty, so I drank a lot of water.', q: 'إيه الكلمة اللي معناها «عطشان»؟ اكتبها بالإنجليزي.',
      keys: ['thirsty', 'عطشان', 'عطش'], model: 'Thirsty means you need water.' },
    { id: 'scan', t: 'امسح بعينك بدل ما تقرا', ar: 'لو بتدور على رقم أو اسم، متقراش الجملة. عينك تمسح السطور لحد ما تلاقي الشكل المطلوب (رقم، حرف كابيتال).',
      ex: 'The blue shirt is 120 pounds. The black bag is 200 pounds.', q: 'الشنتة بكام؟',
      keys: ['200', '٢٠٠', 'ميتين'], model: '200 pounds.' },
    { id: 'linkers', t: 'أدوات الربط بتقول لك فين المعنى', ar: 'تلات كلمات صغيرة بتقول لك المعنى رايح فين: واحدة معناها «بس»، وواحدة «عشان»، وواحدة «فـ». لما تشوفهم، اعرف إن أهم معلومة جاية بعدهم.', chips: ['but · because · so'],
      ex: 'I wanted to go to the park, but it was raining, so I stayed at home.', q: 'فضل في البيت ليه؟',
      keys: ['rain', 'raining', 'مطر', 'مطرة'], model: 'Because it was raining.' },
    { id: 'chunk3', t: 'اقرا ٣ كلمات مع بعض', ar: 'قراية كلمة كلمة بتقتل الفهم. اقرا في مجموعات من تلات كلمات، العين بتمشي أسرع والفهم بيبقى أحسن.', chips: ['I wake up / at seven / every morning.'],
      ex: 'I go to school by bus every morning.', q: 'بيروح المدرسة إزاي؟',
      keys: ['bus', 'أتوبيس', 'اتوبيس'], model: 'By bus.' }
  ],
  write: [
    { id: 'short', t: 'جملة قصيرة صح أحسن من طويلة غلط', ar: 'لو مش متأكد من تركيب طويل، اكتب جملة قصيرة سليمة. غلطة واحدة في جملة طويلة بتضيّع المعنى كله.',
      ex: 'I like tea.', hint: 'اكتب جملة قصيرة واحدة عن حاجة بتحبها.', keys: ['like', 'love'], model: 'I like tea.' },
    { id: 'svo', t: 'فاعل + فعل + مفعول', ar: 'الجملة العادية بتبدأ بالفاعل (مين)، وبعده الفعل (بيعمل إيه)، وبعده المفعول (على إيه). الترتيب ده ثابت في الجملة العادية.',
      ex: 'I drink tea.', hint: 'اكتب جملة فيها: أنا + فعل + حاجة.', keys: [], model: 'I drink tea.' },
    { id: 'link', t: 'اربط الجملتين بأداة ربط', ar: 'جملتين قصيرين بيبقوا فكرة واحدة لما تربطهم: «و» للزيادة، «بس» للتغيير، «عشان» للسبب، «فـ» للنتيجة.', chips: ['and · but · because · so'],
      ex: 'I like tea, but I do not like coffee.', hint: 'اكتب جملة فيها ربط بسبب، أو ربط بتغيير.', keys: ['because', 'but'], model: 'I am tired because I work a lot.' },
    { id: 'twopass', t: 'اكتب الأول وبعدين صحح', ar: 'متوقفش كل شوية تصحح. اكتب الجملة كاملة، وبعدها اقراها وانت بتدور على: فاعل؟ فعل؟ حرف جر؟',
      ex: 'I go to school by bus.', hint: 'اكتب جملة عن رواحك المدرسة أو الشغل.', keys: [], model: 'I go to school by bus.' }
  ],
  speak: [
    { id: 'chunks', t: 'جمل جاهزة بدل ما تركّب كلمة كلمة', ar: 'احفظ جمل كاملة تستخدمها زي ما هي بدل ما تركّب كلمة كلمة. كده دماغك تبقى فاضية للرد مش للتركيب.', chips: ['Can I have … please?', 'I would like …', 'Where is …?'],
      ex: 'Can I have a glass of water, please?', hint: 'اكتب جملة طلب مهذبة بالأسلوب الجاهز.', keys: ['can', 'have'], model: 'Can I have a glass of water, please?' },
    { id: 'nopanic', t: 'متسكتش — استخدم كلمة تمهيدية', ar: 'السكوت بيوقف المحادثة. لو محتاج وقت، ابدأ بكلمة تمهيدية صغيرة وكمّل. ده طبيعي في الإنجليزي.', chips: ['Well…', 'Let me think…'],
      ex: 'Well, let me think. I go to school at eight.', hint: 'اكتب رد بيبدأ بكلمة التمهيد وبعده جملة كاملة.', keys: ['well'], model: 'Well, I go to school at eight.' },
    { id: 'record', t: 'سجل نفسك واسمعه', ar: 'سجّل صوتك وانت بتقرا جملة، وبعدين اسمعها. هتلاقي نفسك بتبطأ في حتة وبتحشر في حتة. ده أسرع طريق للنطق الواضح.',
      ex: 'I would like a cup of coffee, please.', hint: 'اقرا الجملة بصوت عالي ٣ مرات، وبعدين اكتبها من دماغك.', keys: [], model: 'I would like a cup of coffee, please.', dict: true }
  ],
  word: [
    { id: 'insentence', t: 'اتعلم الكلمة جوّه جملة', ar: 'الكلمة لوحدها بتتنسي. اتعلمها جوّه جملة، كده عرفت المعنى والشكل والاستخدام مرة واحدة.', chips: ['hungry → I am hungry.'],
      ex: 'I am hungry. Let us eat.', hint: 'اكتب جملة فيها كلمة «جوعان».', keys: ['hungry'], model: 'I am hungry.' },
    { id: 'situation', t: 'اربط الكلمة بصورة أو موقف', ar: 'المخ بيفتكر الموقف أسرع من الكلمة. لو ربطت الكلمة بمشهد حد عطشان أو حد جعان، مش هتنساها.',
      ex: 'After football, I was very thirsty.', hint: 'إيه الكلمة اللي توصف حد محتاج ماية؟ اكتبها بالإنجليزي.', keys: ['thirsty'], model: 'Thirsty.' },
    { id: 'use', t: 'استخدمها عشان تثبت', ar: 'الكلمة اللي استخدمتها في كتابة أو كلام بتثبت. الكلمة اللي شوفتها بس بتضيع.',
      ex: 'I bought a new phone yesterday.', hint: 'اكتب جملة فيها كلمة «اشتريت».', keys: ['bought'], model: 'I bought a new phone yesterday.' }
  ],
  grammar: [
    { id: 'fromex', t: 'اتعلم القاعدة من الأمثلة', ar: 'شوف تلات أمثلة الأول، وبعدين لاحظ الفرق في آخر الفعل. القاعدة اللي بتستنتجها بنفسك بتفضل.', chips: ['I work. You work. He works.'],
      ex: 'I work. You work. He works.', hint: 'كمّل الجملة: هي بتشتغل في بنك. اكتبها كاملة.', keys: ['works'], model: 'She works in a bank.' },
    { id: 'unit', t: 'اتعلم الجملة كوحدة', ar: 'بدل ما تفكك الجملة كلمة كلمة، احفظها كوحدة كاملة. كده بتطلع سليمة من غير تفكير.', chips: ['Where are you from?'],
      ex: 'Where are you from?', hint: 'اكتب السؤال كامل: تسأل حد منين.', keys: ['where', 'from'], model: 'Where are you from?' }
  ]
};
function techDone(k, id) { return !!(S.tech && S.tech[k] && S.tech[k][id]); }
function techCount(k) { return (TECH[k] || []).filter((t) => techDone(k, t.id)).length; }

let TECHST = null;
function techScreen(k, id) {
  const list = TECH[k] || [];
  const t = list.filter((x) => x.id === id)[0];
  if (!t) return screenSkillLessons(k);
  const m = SKMETA[k];
  if (!TECHST || TECHST.k !== k || TECHST.id !== id) TECHST = { k: k, id: id, typed: '', res: null };
  const done = techDone(k, id);
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-skgo="${k}">${ico('chev', 15)} ${m ? m.name : 'المهارة'}</button>
      <span class="kbd">${done ? 'خلصتها ✓' : 'تقنية'}</span>
    </div>
    <div class="card" style="padding:16px;margin-top:4px">
      <b style="font-size:12.5px;color:var(--muted)">التقنية</b>
      <p class="h1" style="font-size:18px;margin-top:6px">${t.t}</p>
      <p dir="rtl" style="font-size:14.5px;line-height:1.95;margin-top:8px">${t.ar}</p>
      ${t.chips ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:9px">${t.chips.map((c) => `<span class="en" dir="ltr" style="font-size:12.5px;font-weight:800;background:var(--surface2);border:1px solid var(--line);border-radius:9px;padding:5px 9px">${c}</span>`).join('')}</div>` : ''}
      <div class="en" dir="ltr" style="margin-top:10px;text-align:left;font-size:13.5px;font-weight:800;background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:10px 12px;white-space:pre-wrap">${t.ex}</div>
    </div>
    <div class="card" style="padding:16px;margin-top:10px">
      <b style="font-size:13px">جرّبها دلوقتي</b>
      ${t.say ? `<div style="text-align:center;margin-top:10px"><button class="spk big" data-techplay aria-label="اسمع" style="margin:0 auto;width:70px;height:70px">${ico('vol', 26)}</button>
        <div class="row" style="gap:8px;justify-content:center;margin-top:10px"><button class="btn ghost" style="padding:9px 14px" data-techplay="slow">${ico('vol', 12)} أبطأ</button></div></div>` : ''}
      <p dir="rtl" style="font-size:14px;line-height:1.85;margin-top:10px">${t.q || t.hint}</p>
      <input id="techIn" class="dictin" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="اكتب هنا…" value="${(TECHST.typed || '').replace(/"/g, '&quot;')}" ${TECHST.res !== null ? 'disabled' : ''}>
      ${TECHST.res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-techcheck>${ico('check', 16)} تحقق</button>` : `
        <div class="fb ${TECHST.res ? 'ok' : 'bad'} pop"><b>${TECHST.res ? 'صح ✓' : 'لسه'}</b><span class="fbline">الإجابة الصح:</span>
          <span class="en" dir="ltr" style="display:block;text-align:left;font-size:13.5px;font-weight:800;margin-top:4px">${t.model}</span></div>
        ${TECHST.res ? `<p class="kbd" style="margin-top:10px;text-align:center">اتقنت التقنية — اتحفظت ✓</p>` : `<button class="btn primary full" style="margin-top:12px" data-technext>${ico('chev', 15)} خلصت التقنية</button>`}`}
    </div>
  </div>`;
}
function techCheck() {
  const list = TECH[TECHST.k] || [];
  const t = list.filter((x) => x.id === TECHST.id)[0];
  const el = document.querySelector('#techIn');
  TECHST.typed = el ? el.value : '';
  const txt = String(TECHST.typed || '').trim();
  if (!txt) { toast('اكتب إجابتك الأول'); return; }
  let ok = false;
  if (t.dict) {
    const norm = (x) => String(x || '').toLowerCase().replace(/[.,!?;:'"’]/g, '').replace(/\s+/g, ' ').trim();
    ok = norm(txt) === norm(t.model);
  } else if (t.keys && t.keys.length) {
    ok = ansOk(txt, { keys: t.keys });
  } else {
    ok = checkSentence(txt).flags.length === 0;
  }
  TECHST.res = ok;
  if (ok) {
    if (!S.tech) S.tech = {};
    if (!S.tech[TECHST.k]) S.tech[TECHST.k] = {};
    S.tech[TECHST.k][TECHST.id] = { done: 1, t: Date.now() };
    skHit(TECHST.k, true); addXp(8); sfx('ok');
  } else skHit(TECHST.k, false);
  save();
  render();
  if (ok) setTimeout(() => { if (TECHST && TECHST.res === true) { const kk = TECHST.k; TECHST = null; go('skill', { k: kk }); } }, 1300);
}
/* ================= امتحان المستوى: ٢٠ سؤال إنتاج كل ٥ وحدات + امتحان نهائي ================= */

const LTEST_STEP = 5;
function ltestList() {
  const out = [];
  for (let n = LTEST_STEP; n <= UNITS.length; n += LTEST_STEP) out.push({ n: n, units: n, title: 'امتحان بعد ' + fmt(n) + ' وحدة' });
  out.push({ n: 0, units: UNITS.length, title: 'الامتحان النهائي A1', final: true });
  return out;
}
function ltestSaved(n) { return (S.tests && S.tests[n]) || null; }
function ltestOpen(t) { return passedCount() >= t.units - (t.final ? 1 : 0) || (t.final && passedCount() >= UNITS.length - 1); }

function ltestUnits(limit) { return UNITS.filter((u) => u.n <= limit); }
function ltestPool(limit) {
  const pool = { word: [], grammar: [], listen: [], read: [], write: [], speak: [] };
  ltestUnits(limit).forEach((u) => {
    const c = contentOf(u);
    if (!c) return;
    unitWords(u).forEach((w) => pool.word.push({ k: 'word', prompt: 'اكتب الكلمة بالإنجليزي: ' + (w.ar || ''), keys: [w.en], model: w.en }));
    ['grammar', 'listen', 'read', 'write', 'speak'].forEach((sec) => {
      const s = c[sec];
      if (!s || !s.items) return;
      s.items.forEach((it) => {
        if (sec === 'grammar' && it.q && it.opts) pool.grammar.push({ k: 'grammar', prompt: 'كمّل الجملة: ' + it.q, en: it.q, keys: [it.opts[it.a]], model: it.opts[it.a] });
        else if (sec === 'listen' && it.say && it.opts) pool.listen.push({ k: 'listen', say: it.say, prompt: it.q, keys: [it.opts[it.a]], model: it.opts[it.a] });
        else if (sec === 'read' && it.q && it.opts) pool.read.push({ k: 'read', prompt: it.q, keys: [it.opts[it.a]], model: it.opts[it.a] });
        else if (sec === 'write' && it.a) pool.write.push({ k: 'write', prompt: 'اكتب بالإنجليزي: ' + (it.ar || ''), model: it.a, keys: [] });
        else if (sec === 'speak' && it.model) pool.speak.push({ k: 'speak', prompt: (it.q || '') + ' — ' + (it.ar || ''), model: it.model, keys: [] });
      });
    });
  });
  return pool;
}
function ltestBuild(limit) {
  const pool = ltestPool(limit);
  const pick = (arr, n) => shuffleIn(arr).slice(0, n);
  const qs = [].concat(
    pick(pool.word, 5),
    pick(pool.grammar, 5),
    pick(pool.listen, 3),
    pick(pool.read, 3),
    pick(pool.write, 2),
    pick(pool.speak, 2)
  );
  return qs;
}
function ltestLevel(pct, final) {
  if (final) return pct >= 70 ? 'خلصت A1 — جاهز لـ A2' : pct >= 50 ? 'لسه محتاج مراجعة قبل A2' : 'راجع الأساسيات تاني';
  if (pct >= 75) return 'A1.3';
  if (pct >= 50) return 'A1.2';
  return 'A1.1';
}
const LTEST_KNAME = { word: 'مفردات', grammar: 'قواعد', listen: 'استماع', read: 'قراءة', write: 'كتابة', speak: 'تعبير' };

let LT = null;
function ltestStart(t) {
  const qs = ltestBuild(t.units);
  LT = { n: t.n, final: !!t.final, units: t.units, qs: qs, i: 0, typed: '', res: null, per: {}, done: false };
  qs.forEach((q) => { LT.per[q.k] = LT.per[q.k] || { n: 0, ok: 0 }; LT.per[q.k].n++; });
  go('leveltest', { n: t.n });
}
function screenLevelTests() {
  const list = ltestList();
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="skills">${ico('chev', 15)} المهارات</button>
      <span class="kbd">${fmt(passedCount())} وحدة خلصتها</span>
    </div>
    <p class="h1" style="font-size:20px">امتحان المستوى</p>
    <p class="sub" style="margin-top:4px">٢٠ سؤال كل مرة، وكلهم إنتاج: بتكتب الجواب بنفسك. النتيجة بتقولك انت فين بالظبط، ودرجة كل مهارة لوحدها.</p>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">${['A1.1', 'A1.2', 'A1.3'].map((x) => `<span class="en" dir="ltr" style="font-size:12.5px;font-weight:800;background:var(--surface2);border:1px solid var(--line);border-radius:9px;padding:5px 9px">${x}</span>`).join('')}</div>
    <div style="margin-top:12px">
      ${list.map((t) => {
        const open = ltestOpen(t);
        const sv = ltestSaved(t.n);
        return `<button class="card" data-ltest="${open ? t.n : ''}" ${open ? '' : 'disabled'} style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:13px 15px;margin-bottom:8px;font-family:inherit;color:var(--ink);opacity:${open ? 1 : .55}">
          <span class="wico">${sv ? ico('trophy', 16) : ico('target', 16)}</span>
          <span style="flex:1"><b style="font-size:13.5px;display:block">${t.title}</b>
            <span class="kbd" style="font-size:11.5px">${open ? (sv ? 'أحسن نتيجة ' + fmt(sv.best) + '٪ · ' + sv.level : 'جاهز — ٢٠ سؤال') : 'يفتح لما تخلص ' + fmt(t.units) + ' وحدة'}</span></span>
          ${open ? ico('chev', 14, 'transform:rotate(180deg)') : ''}
        </button>`;
      }).join('')}
    </div>
  </div>`;
}
function screenLevelTest(n) {
  const t = ltestList().filter((x) => x.n === n)[0];
  if (!t) return screenLevelTests();
  if (!LT || LT.n !== n) { LT = null; return screenLevelTests(); }
  if (LT.done) {
    const total = LT.qs.length, ok = Object.keys(LT.per).reduce((a, k) => a + LT.per[k].ok, 0);
    const pct = Math.round((ok / total) * 100);
    const lvl = ltestLevel(pct, LT.final);
    return `<div class="screen">
      <div class="between" style="margin-bottom:8px">
        <button class="backbtn" data-go="leveltests">${ico('chev', 15)} الامتحانات</button>
        <span class="kbd">${t.title}</span>
      </div>
      <div class="card" style="padding:20px;text-align:center;margin-top:6px">
        <b style="font-size:34px">${fmt(pct)}٪</b>
        <p class="kbd" style="margin-top:4px">${fmt(ok)} من ${fmt(total)} صح</p>
        <div class="chip pill-grad" style="margin-top:12px;font-size:14px;padding:8px 16px">${lvl}</div>
      </div>
      <div class="card" style="padding:14px;margin-top:10px">
        <b style="font-size:13px">درجتك في كل مهارة</b>
        ${Object.keys(LTEST_KNAME).map((k) => {
          const p = LT.per[k]; if (!p) return '';
          const pc = Math.round((p.ok / p.n) * 100);
          return `<div style="margin-top:10px">
            <div class="between"><span style="font-size:13px">${LTEST_KNAME[k]}</span><span class="kbd" style="font-size:11.5px">${fmt(pc)}٪ · ${fmt(p.ok)}/${fmt(p.n)}</span></div>
            <div style="height:7px;border-radius:99px;background:var(--surface2);margin-top:5px;overflow:hidden"><div style="height:100%;width:${pc}%;background:linear-gradient(90deg,#8B7CFF,#4B3AE0)"></div></div>
          </div>`;
        }).join('')}
      </div>
      <div class="card" style="padding:14px;margin-top:10px">
        <b style="font-size:13px">إيه اللي تحسّنه بكرة</b>
        <p style="font-size:13.5px;line-height:1.9;margin-top:6px">${(() => {
          const weak = Object.keys(LT.per).filter((k) => LT.per[k].n && (LT.per[k].ok / LT.per[k].n) < 0.7).map((k) => LTEST_KNAME[k]);
          return weak.length ? 'أضعف حاجة عندك: ' + weak.join(' و') + '. ابدأ بتمرين المهارة دي، وبعدها عيد الامتحان.' : 'مفيش مهارة ضعيفة في الامتحان ده — كمّل للوحدة اللي بعدها.';
        })()}</p>
      </div>
      <div class="row" style="gap:8px;margin-top:12px">
        <button class="btn ghost" style="flex:1;padding:13px" data-ltagain="${n}">عيده</button>
        <button class="btn primary" style="flex:1;padding:13px" data-go="leveltests">الامتحانات</button>
      </div>
    </div>`;
  }
  const q = LT.qs[LT.i];
  if (!q) { LT.done = true; return screenLevelTest(n); }
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <span class="kbd">${LTEST_KNAME[q.k]} · سؤال ${fmt(LT.i + 1)} من ${fmt(LT.qs.length)}</span>
      <button class="backbtn" data-go="leveltests">خروج</button>
    </div>
    <div style="height:6px;border-radius:99px;background:var(--surface2);overflow:hidden;margin-bottom:12px"><div style="height:100%;width:${Math.round((LT.i / LT.qs.length) * 100)}%;background:linear-gradient(90deg,#8B7CFF,#4B3AE0)"></div></div>
    <div class="card" style="padding:16px">
      ${q.k === 'listen' ? `<div style="text-align:center"><button class="spk big" data-ltplay aria-label="اسمع" style="margin:0 auto;width:72px;height:72px">${ico('vol', 28)}</button>
        <div class="row" style="gap:8px;justify-content:center;margin-top:10px"><button class="btn ghost" style="padding:9px 14px" data-ltplay="slow">${ico('vol', 12)} أبطأ</button></div></div>` : ''}
      <p dir="rtl" style="font-size:16px;font-weight:800;line-height:1.9;margin-top:${q.k === 'listen' ? '12px' : '0'}">${q.prompt}</p>
      ${q.en ? `<div class="en" dir="ltr" style="text-align:left;font-size:15px;font-weight:800;margin-top:8px;background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:10px 12px">${q.en}</div>` : ''}
      <input id="ltIn" class="dictin" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="اكتب جوابك…" value="${(LT.typed || '').replace(/"/g, '&quot;')}" ${LT.res !== null ? 'disabled' : ''}>
      ${LT.res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-ltcheck>${ico('check', 16)} تحقق</button>` : `
        <div class="fb ${LT.res ? 'ok' : 'bad'} pop"><b>${LT.res ? 'صح ✓' : 'مش دقيق'}</b><span class="fbline">الإجابة الصح:</span>
          <span class="en" dir="ltr" style="display:block;text-align:left;font-size:13.5px;font-weight:800;margin-top:4px">${q.model}</span></div>
        ${LT.res ? '' : `<button class="btn primary full" style="margin-top:12px" data-ltnext>كمّله</button>`}`}
    </div>
  </div>`;
}
function ltestCheck() {
  const q = LT.qs[LT.i];
  const el = document.querySelector('#ltIn');
  LT.typed = el ? el.value : '';
  const txt = String(LT.typed || '').trim();
  if (!txt) { toast('اكتب جوابك الأول'); return; }
  let ok = false;
  if (q.keys && q.keys.length) ok = ansOk(txt, { keys: q.keys });
  else {
    const r = checkSentence(txt);
    const norm = (x) => String(x || '').toLowerCase().replace(/[.,!?;:'"’]/g, '').replace(/\s+/g, ' ').trim();
    const words = norm(q.model).split(' ').filter((w) => w.length > 2);
    const got = norm(txt).split(' ');
    const hit = words.filter((w) => got.indexOf(w) >= 0).length;
    ok = norm(txt) === norm(q.model) || (r.flags.length === 0 && (words.length === 0 || hit / words.length >= 0.7));
  }
  LT.res = ok;
  if (ok) { LT.per[q.k].ok++; skHit(q.k, true); } else skHit(q.k, false);
  render();
  if (ok) setTimeout(() => { if (LT && LT.res === true) ltestNext(); }, 1000);
}
function ltestNext() {
  LT.i++; LT.typed = ''; LT.res = null;
  if (LT.i >= LT.qs.length) {
    LT.done = true;
    const total = LT.qs.length, ok = Object.keys(LT.per).reduce((a, k) => a + LT.per[k].ok, 0);
    const pct = Math.round((ok / total) * 100);
    if (!S.tests) S.tests = {};
    const cur = S.tests[LT.n] || { best: 0 };
    const per = {};
    Object.keys(LT.per).forEach((k) => { per[k] = Math.round((LT.per[k].ok / LT.per[k].n) * 100); });
    S.tests[LT.n] = { best: Math.max(cur.best || 0, pct), last: pct, per: per, level: ltestLevel(pct, LT.final), t: Date.now() };
    save();
    toast('خلصت الامتحان · ' + pct + '٪');
  }
  render();
}
/* ================= أصوات مصرية: فحص نطق صادق من اللي المتصفح سمعه ================= */
const SND_GROUPS = [
  { k: 'th', name: 'th / ث — think', sub: 'بتطلع T أو S أو F', tip: 'الـ th: طرف لسانك يخرج شوية بين سنانك، وتهرب هوا من غير صوت من الزور. مش t (اللسان بيخبط في سقف الحلق) ومش s (اللسان جوّه).',
    pairs: [
      { a: 'think', b: 'sink', ar: 'يفكر', br: 'حوض / يغرق' },
      { a: 'three', b: 'tree', ar: 'تلاتة', br: 'شجرة' },
      { a: 'thin', b: 'tin', ar: 'رقيق', br: 'صفيح' },
      { a: 'thank', b: 'tank', ar: 'يشكر', br: 'تَنك' },
      { a: 'thick', b: 'tick', ar: 'تخين', br: 'علامة صح' },
      { a: 'math', b: 'mass', ar: 'رياضة / حساب', br: 'كتلة' },
      { a: 'mouth', b: 'mouse', ar: 'بق / فم', br: 'فأر' },
      { a: 'path', b: 'pass', ar: 'مسار / طريق', br: 'يمرر / يعدّي' },
      { a: 'thought', b: 'taught', ar: 'فكرة', br: 'درّس' }
    ] },
  { k: 'dh', name: 'th المجهورة / ذ — this', sub: 'بتطلع Z أو D', tip: 'دي نفس الـ th بس بصوت من الزور: طرف اللسان بين سنانك وتهزّ. لو طلعت z يبقى اللسان جوّه، ولو d يبقى بيخبط.',
    pairs: [
      { a: 'they', b: 'day', ar: 'هم', br: 'يوم' },
      { a: 'then', b: 'den', ar: 'بعد كده', br: 'وكر' },
      { a: 'there', b: 'dare', ar: 'هناك', br: 'يتجرأ' },
      { a: 'breathe', b: 'breeze', ar: 'يتنفس', br: 'نسيم' },
      { a: 'though', b: 'dough', ar: 'رغم إن', br: 'عجين' }
    ] },
  { k: 'p', name: 'p — pen', sub: 'بتطلع B', tip: 'الـ p: اقفل شفتيك وافتحهم بنفخة هوا من غير صوت من الزور. الـ b نفس الحركة بس بصوت. حط إيدك على بقك: p مفيش زغزغة، b فيه.',
    pairs: [
      { a: 'pin', b: 'bin', ar: 'دبوس', br: 'سلة زبالة' },
      { a: 'pat', b: 'bat', ar: 'يربت', br: 'خفاش' },
      { a: 'pack', b: 'back', ar: 'يحزم', br: 'ضهر' },
      { a: 'pig', b: 'big', ar: 'خنزير', br: 'كبير' },
      { a: 'cap', b: 'cab', ar: 'طاقية', br: 'تاكسي' },
      { a: 'pull', b: 'bull', ar: 'يشد', br: 'تور' }
    ] },
  { k: 'v', name: 'v — very', sub: 'بتطلع F أو W أو B', tip: 'الـ v: سنانك العلوية تلمس شفتك التحتية وتهزّ فيهم بصوت. الـ f نفس اللمسة من غير صوت. الـ w الشفتين بس من غير سنان.',
    pairs: [
      { a: 'very', b: 'ferry', ar: 'جدًا', br: 'معدية' },
      { a: 'van', b: 'fan', ar: 'عربية نقل', br: 'مروحة' },
      { a: 'vest', b: 'west', ar: 'سترة', br: 'غرب' },
      { a: 'vine', b: 'wine', ar: 'نبتة عنب', br: 'نبيت' },
      { a: 'save', b: 'safe', ar: 'يوفّر', br: 'أمان' }
    ] },
  { k: 'ii', name: 'i الطويلة — sheep', sub: 'ship / sheep', tip: 'الفرق مش في الحرف، في الطول: ship قصيرة وسريعة، sheep طويلة وبتشد الحرف.',
    pairs: [
      { a: 'sheep', b: 'ship', ar: 'خروف', br: 'مركب' },
      { a: 'seat', b: 'sit', ar: 'مقعد', br: 'يقعد' },
      { a: 'heat', b: 'hit', ar: 'حرارة', br: 'يضرب' },
      { a: 'leave', b: 'live', ar: 'يسيب', br: 'يعيش' },
      { a: 'feel', b: 'fill', ar: 'يحس', br: 'يملا' },
      { a: 'eat', b: 'it', ar: 'ياكل', br: 'هو / هي (للحاجة)' }
    ] },
  { k: 'ng', name: 'ng — sing', sub: 'بتطلع N', tip: 'الـ ng صوت من غير g: آخر اللسان يرجع لفوق ورا، والهوا يخرج من المناخير. لو طلعت n يبقى اللسان قدام.',
    pairs: [
      { a: 'sing', b: 'sin', ar: 'يغني', br: 'ذنب' },
      { a: 'thing', b: 'thin', ar: 'حاجة', br: 'رقيق' },
      { a: 'wing', b: 'win', ar: 'جناح', br: 'يفوز' },
      { a: 'rang', b: 'ran', ar: 'رنّ', br: 'جرى' }
    ] },
  { k: 'ch', name: 'ch — chair', sub: 'بتطلع SH', tip: 'الـ ch تبدأ بـ t وبعدها sh: اللسان يلمس سقف الحلق الأول قبل ما يسيبه. الـ sh من غير اللمسة دي.',
    pairs: [
      { a: 'chair', b: 'share', ar: 'كرسي', br: 'يشارك' },
      { a: 'cheap', b: 'sheep', ar: 'رخيص', br: 'خروف' },
      { a: 'watch', b: 'wash', ar: 'ساعة / يتفرج', br: 'يغسل' },
      { a: 'chip', b: 'ship', ar: 'شيبسي / شريحة', br: 'مركب' }
    ] },
  { k: 'cluster', name: 'حرفين ورا بعض — stay', sub: 'بتنزّل حرف من الأول', tip: 'حرفين ساكنين ورا بعض من غير فاصل ومفيش vowel قبلهم: s-t-ay. الـ s بتطلع هوا من غير صوت، وبعدها الـ t على طول. لو نطقت «إستاي» المتصفح ساعات هيفهمها stay برضو، لكن لو نزّلت الـ s هيسمع say — وده اللي بنقيسه.',
    pairs: [
      { a: 'stay', b: 'say', ar: 'يفضل / يقعد', br: 'يقول' },
      { a: 'stop', b: 'top', ar: 'يقف', br: 'فوق / قمة' },
      { a: 'spoon', b: 'soon', ar: 'معلقة', br: 'قريب' },
      { a: 'sky', b: 'sigh', ar: 'سما', br: 'يتنهّد' },
      { a: 'sleep', b: 'leap', ar: 'ينام', br: 'ينط / يقفز' },
      { a: 'plate', b: 'late', ar: 'طبق', br: 'متأخر' },
      { a: 'cloud', b: 'loud', ar: 'سحابة', br: 'عالي' },
      { a: 'bread', b: 'red', ar: 'عيش / خبز', br: 'أحمر' }
    ] }
];
const SND_TIP = {};
SND_GROUPS.forEach((g) => g.pairs.forEach((p) => { SND_TIP[p.a] = { g: g.k, name: g.name, tip: g.tip, partner: p.b, br: p.br }; }));

/*SND-CORE-START*/
function sndNorm(s) { return String(s || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function sndWords(s) { return sndNorm(s).split(' ').filter(Boolean); }
function sndVerdict(target, partner, alts) {
  const T = sndNorm(target), Pt = sndNorm(partner);
  const heard = (alts || []).map((a) => String(a || '')).filter(Boolean);
  const nw = heard.map(sndWords);
  for (let i = 0; i < nw.length; i++) if (nw[i].indexOf(T) > -1) return { v: 'ok', heard: heard[i] };
  for (let i = 0; i < nw.length; i++) if (nw[i].indexOf(Pt) > -1) return { v: 'swap', heard: heard[i] };
  if (!heard.length) return { v: 'none' };
  return { v: 'other', heard: heard[0] };
}
/*SND-CORE-END*/

let SND = null, SNDREC = null, SNDTIMER = null;
function sndState() { if (!S.snd) S.snd = {}; return S.snd; }
function sndKey(g, i) { return g + ':' + i; }
function sndRec(g, i) { return sndState()[sndKey(g, i)] || null; }
function sndGroupScore(g) {
  const grp = SND_GROUPS.filter((x) => x.k === g)[0];
  if (!grp) return [0, 0];
  let ok = 0;
  grp.pairs.forEach((p, i) => { const r = sndRec(g, i); if (r && r.ok) ok++; });
  return [ok, grp.pairs.length];
}
function sndTotalScore() {
  let ok = 0, all = 0;
  SND_GROUPS.forEach((g) => { const s = sndGroupScore(g.k); ok += s[0]; all += s[1]; });
  return [ok, all];
}
function sndAbort() { try { if (SNDREC) SNDREC.abort(); } catch (e) {} SNDREC = null; clearTimeout(SNDTIMER); }
function sndCur() { return SND && SND.list ? SND.list[SND.at] : null; }

function screenSounds() {
  const [doneAll, total] = sndTotalScore();
  if (!SND || SND.mode !== 'run') {
    return `<div class="screen">
      <div class="between" style="margin-bottom:8px">
        <button class="backbtn" data-go="pronlab">${ico('chev', 15)} معمل النطق</button>
        <span class="kbd">${fmt(doneAll)} من ${fmt(total)}</span>
      </div>
      <p class="h1" style="font-size:20px">أصوات بتغلط فيها</p>
      <p class="sub" style="margin-top:4px">كل مجموعة كلمات شبه بعضها في حرف واحد. انت بتقول الكلمة اللي فوق، والمتصفح بيقول سمع إيه. لو سمع الكلمة التانية، يبقى الحرف الغلط ده هو اللي طلع فعلًا.</p>
      <div class="fb" style="margin-top:12px;background:var(--surface2);color:var(--ink);border:1px solid var(--line)">
        <b>إزاي بنحكم؟</b>
        <span class="fbline">مش بنحلّل موجات الصوت ولا بندّي درجة لكل حرف. المتصفح بيحوّل كلامك لنص، وإحنا بنقارن النص بالكلمة المطلوبة. لو النص طلع الكلمة الشريكة (sink بدل think) يبقى ده دليل إن الصوت الغلط بان. لو طلع الكلمة الصح يبقى كلامك مفهوم للآلة — وده مش معناه إن كل حرف مظبوط، لأن المتصفح ساعات بيصحّح لوحده.</span>
      </div>
      <button class="btn primary full" data-sndmix style="margin-top:12px;padding:13px">${ico('bolt', 16)} خلط كل الأصوات (${cnt(total, 'word')})</button>
      <div style="margin-top:12px">
        ${SND_GROUPS.map((g) => {
          const s = sndGroupScore(g.k);
          const full = s[0] === s[1];
          return `<button class="card" data-sndgroup="${g.k}" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:12px 14px;margin-bottom:8px;font-family:inherit;color:var(--ink)">
            <span class="wico">${ico(full ? 'check' : 'vol', 16)}</span>
            <span style="flex:1"><b class="en" dir="ltr" style="font-size:13.5px;display:block;text-align:left">${g.name}</b>
              <span class="kbd" style="font-size:11.5px;display:block">${g.sub}</span>
              <span class="kbd" style="font-size:11px;display:block;margin-top:3px">خلصت ${fmt(s[0])} من ${fmt(s[1])}</span></span>
            ${full ? `<span class="sk on" style="font-size:11px">خلصت</span>` : ico('chev', 14, 'transform:rotate(180deg)')}
          </button>`;
        }).join('')}
      </div>
      <p class="kbd" style="margin-top:10px;text-align:center">الميكروفون والفحص محتاجين إنترنت. لو المتصفح مش بيدعم التعرف على الكلام، هقولك على طول.</p>
    </div>`;
  }
  if (SND.mode === 'done') {
    const okN = SND.list.filter((x) => { const r = sndRec(x.g, x.i); return r && r.ok; }).length;
    return `<div class="screen">
      <p class="h1" style="font-size:20px;margin-top:6px">خلصت الجولة</p>
      <p class="sub" style="margin-top:4px">المتصفح فهم ${cnt(okN, 'word')} صح من ${fmt(SND.list.length)}.</p>
      <div style="margin-top:14px">
        ${SND.list.map((x) => {
          const r = sndRec(x.g, x.i);
          const tag = r && r.ok ? 'فهمها ✓' : r && r.swaps ? 'سمع ' + (r.heard || '?') : 'متجرّبتش';
          return `<div class="card" style="display:flex;align-items:center;gap:10px;padding:10px 14px;margin-bottom:8px">
            <b class="en" dir="ltr" style="flex:1;font-size:13px;text-align:left">${x.p.a}</b>
            <span class="kbd" style="font-size:11px">${tag}</span></div>`;
        }).join('')}
      </div>
      <button class="btn primary full" data-sndback style="margin-top:8px;padding:13px">رجوع للأصوات</button>
    </div>`;
  }
  const cur = sndCur();
  if (!cur) { SND = null; return screenSounds(); }
  const g = SND_GROUPS.filter((x) => x.k === cur.g)[0];
  const res = SND.res || null;
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-sndback>${ico('chev', 15)} الأصوات</button>
      <span class="kbd">${fmt(SND.at + 1)} من ${fmt(SND.list.length)}</span>
    </div>
    <div class="card" style="padding:16px;text-align:center">
      <b style="font-size:12.5px;color:var(--muted)">قول الكلمة دي</b>
      <p class="en" dir="ltr" style="font-size:28px;font-weight:800;margin-top:8px;letter-spacing:.5px;text-align:center">${cur.p.a}</p>
      <p class="kbd" style="margin-top:6px">${cur.p.ar}</p>
      <div class="row" style="gap:8px;justify-content:center;margin-top:14px">
        <button class="btn primary" style="padding:12px 18px" data-sndplay>${ico('vol', 16)} الأصلي</button>
        <button class="btn ghost" style="padding:12px 18px" data-sndplay="slow">${ico('vol', 14)} أبطأ</button>
      </div>
    </div>
    <div class="card" style="padding:16px;margin-top:10px;text-align:center">
      <b style="font-size:13px">دوس واتكلم</b>
      <p class="kbd" style="margin-top:4px">دوس المايك، قول الكلمة لوحدها مرة واحدة، واستنى النتيجة</p>
      <button class="spk big" data-sndmic aria-label="اتكلم" style="margin:12px auto 0;width:80px;height:80px;${res && res.state === 'listening' ? 'background:linear-gradient(135deg,#FF7A7A,#D33A3A)' : ''}">${res && res.state === 'listening' ? ico('x', 30) : ico('mic', 28)}</button>
      ${res ? sndResHtml(res, cur, g) : ''}
    </div>
    ${res && res.state === 'done' ? `<button class="btn ghost full" data-sndnext style="margin-top:10px;padding:13px">اللي بعده ${ico('chev', 14)}</button>` : ''}
  </div>`;
}

function sndResHtml(res, cur, g) {
  if (res.state === 'listening') return `<div class="fb" style="background:var(--tint-amber);color:var(--on-amber);margin-top:12px"><b>بسمعك…</b><span class="fbline">قول الكلمة مرة واحدة وبصوت واضح</span></div>`;
  if (res.state === 'unsupported') return `<div class="fb" style="margin-top:12px"><b>المتصفح ده مش بيدعم التعرف على الكلام</b><span class="fbline">جرّب من سفاري على الآيفون أو كروم على أندرويد. على الكمبيوتر: كروم شغال، فايرفوكس لأ.</span></div>`;
  if (res.state === 'error') return `<div class="fb bad" style="margin-top:12px"><b>ماحصلش فحص</b><span class="fbline">${res.msg || 'جرّب تاني.'}</span></div>`;
  if (res.v === 'ok') {
    return `<div class="fb ok" style="margin-top:12px">
      <b>المتصفح سمع «${res.heard}» ✓</b>
      <span class="fbline">كلامك مفهوم للآلة. ده مش تحليل صوت — معناه إن المتصفح فهم الكلمة الصح، ومش معناه إن كل حرف مظبوط.</span>
    </div>`;
  }
  if (res.v === 'swap') {
    return `<div class="fb bad" style="margin-top:12px">
      <b>المتصفح سمع «${res.heard}» مش «${cur.p.a}»</b>
      <span class="fbline">«${cur.p.b}» = ${cur.p.br}. يعني الحرف اللي بيفرق بينهم بان غلط عندك — دي أقوى حاجة الفحص ده بيعرف يقولها بصدق.</span>
      <span class="fbline" style="margin-top:6px"><b>الطريقة:</b> ${g ? g.tip : ''}</span>
    </div>`;
  }
  return `<div class="fb" style="margin-top:12px;background:var(--surface2);color:var(--ink);border:1px solid var(--line)">
    <b>المتصفح سمع «${res.heard || '…'}»</b>
    <span class="fbline">مش من الكلمتين، فمش قادر أحدد الحرف الغلط. اسمع «الأصلي» تاني، وقولها ورا بعض بالتبادل.</span>
  </div>`;
}

function sndStart(g) {
  sndAbort();
  const grp = g === 'mix' ? null : SND_GROUPS.filter((x) => x.k === g)[0];
  const all = [];
  SND_GROUPS.forEach((x) => x.pairs.forEach((p, i) => all.push({ g: x.k, i: i, p: p })));
  const list = grp ? all.filter((x) => x.g === grp.k) : shuffleIn(all);
  SND = { mode: 'run', g: g, list: list, at: 0, res: null };
  render();
}
function sndNext() {
  if (!SND || SND.mode !== 'run') return;
  sndAbort();
  SND.at++;
  SND.res = null;
  if (SND.at >= SND.list.length) SND.mode = 'done';
  render();
}
function sndListen() {
  const cur = sndCur();
  if (!cur) return;
  if (SND.res && SND.res.state === 'listening') { sndAbort(); SND.res = null; render(); return; }
  sndAbort();
  if (!SR) { SND.res = { state: 'unsupported' }; render(); return; }
  try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) {}
  let rec;
  try { rec = new SR(); } catch (e) { SND.res = { state: 'unsupported' }; render(); return; }
  SNDREC = rec;
  try { rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = false; rec.maxAlternatives = 5; } catch (e) {}
  SND.res = { state: 'listening' };
  SNDTIMER = setTimeout(() => {
    if (SND && SND.res && SND.res.state === 'listening') {
      try { rec.abort(); } catch (e) {}
      SND.res = { state: 'error', msg: 'مسمعتش حاجة. قرّب المايك من بقك، واتكلم على طول، وجرّب تاني.' };
      render();
    }
  }, 14000);
  rec.onresult = (e) => {
    clearTimeout(SNDTIMER);
    const r0 = e && e.results && e.results[0];
    const alts = [];
    if (r0) for (let i = 0; i < r0.length; i++) { const a = r0[i]; if (a && a.transcript) alts.push(a.transcript); }
    const j = sndVerdict(cur.p.a, cur.p.b, alts);
    const key = sndKey(cur.g, cur.i);
    const st = sndState();
    if (j.v === 'ok') {
      const first = !(st[key] && st[key].ok);
      st[key] = { ok: 1, heard: j.heard, swaps: (st[key] && st[key].swaps) || 0, t: Date.now() };
      SND.res = { state: 'done', v: 'ok', heard: j.heard };
      if (first) { addXp(8); }
      skHit('pron', true); sfx('ok'); haptic(10);
    } else if (j.v === 'swap') {
      const prev = st[key] || {};
      st[key] = { ok: 0, heard: j.heard, swaps: (prev.swaps || 0) + 1, t: Date.now() };
      SND.res = { state: 'done', v: 'swap', heard: j.heard };
      skHit('pron', false); sfx('no'); haptic([18, 40, 18]);
    } else if (j.v === 'none') {
      SND.res = { state: 'error', msg: 'مسمعتش كلام واضح — جرّب تاني.' };
    } else {
      SND.res = { state: 'done', v: 'other', heard: j.heard };
      skHit('pron', false);
    }
    save(); render();
  };
  rec.onerror = (e) => {
    clearTimeout(SNDTIMER);
    if (!SND || !SND.res || SND.res.state !== 'listening') return;
    const c = (e && e.error) || '';
    const msg = c === 'not-allowed' || c === 'service-not-allowed'
      ? 'المتصفح مش مسموح له بالمايك. من إعدادات الموقع اسمح بالميكروفون وجرّب تاني.'
      : c === 'no-speech' ? 'مسمعتش صوت — جرّب تاني واتكلم أوضح.'
      : c === 'network' ? 'الفحص محتاج إنترنت (المتصفح بيبعت الصوت لخدمة التعرف).'
      : c === 'audio-capture' ? 'مش لاقي ميكروفون شغال.'
      : 'حصلت مشكلة في التسجيل — جرّب تاني.';
    SND.res = { state: 'error', msg: msg };
    render();
  };
  rec.onend = () => {
    if (SND && SND.res && SND.res.state === 'listening') {
      SND.res = { state: 'error', msg: 'مسمعتش حاجة — جرّب تاني.' };
      render();
    }
  };
  try { rec.start(); } catch (e) { SND.res = { state: 'error', msg: 'مش قادر أبدأ التسجيل — جرّب تاني.' }; }
  render();
}

/* ================= معمل النطق: سجّل صوتك واسمعه جنب الأصلي ================= */
if (typeof P === 'object' && !P.mic) {
  P.mic = '<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>';
}
function pronPool() {
  const out = [];
  reachUnits().forEach((u) => {
    const c = contentOf(u); if (!c) return;
    if (c.speak && c.speak.items) c.speak.items.forEach((it) => { if (it.model && it.model.split(' ').length >= 3) out.push({ say: it.model, ar: it.ar || '', u: u.n }); });
    if (c.listen && c.listen.items) c.listen.items.forEach((it) => { if (it.say && it.say.split(' ').length >= 4) out.push({ say: it.say, ar: '', u: u.n }); });
  });
  const seen = {};
  return out.filter((x) => { const k = x.say.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; });
}
function pronKey(s) { return 'p' + s.replace(/[^a-z0-9]/gi, '').slice(0, 24).toLowerCase(); }
function pronBest(s) { return (S.pron && S.pron[pronKey(s)] && S.pron[pronKey(s)].best) || 0; }

let PRON = null;
function screenPronLab() {
  const pool = pronPool().slice(0, 30);
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="skill" data-skg="pron">${ico('chev', 15)} النطق</button>
      <span class="kbd">${fmt(pool.length)} جملة</span>
    </div>
    <p class="h1" style="font-size:20px">سجّل صوتك واسمعه</p>
    <p class="sub" style="margin-top:4px">اسمع الجملة الأصلية، سجّل نفسك، وبعدها اسمع الاتنين ورا بعض وقارن. لو المتصفح بيدعم التعرف على الكلام، هيقولك الكلمات اللي فهمها.</p>
    <button class="card" data-go="sounds" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:13px 14px;margin-top:12px;font-family:inherit;color:var(--ink)">
      <span class="wico">${ico('bolt', 16)}</span>
      <span style="flex:1"><b style="font-size:13.5px;display:block">أصوات بتغلط فيها — th / p / v</b>
        <span class="kbd" style="font-size:11.5px">قول كلمة، والمتصفح يقولك سمع إيه، وإحنا نقولك الحرف اللي بان غلط</span></span>
      ${ico('chev', 14, 'transform:rotate(180deg)')}
    </button>
    <div style="margin-top:12px">
      ${pool.map((p, i) => `<button class="card" data-pron="${i}" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:12px 14px;margin-bottom:8px;font-family:inherit;color:var(--ink)">
        <span class="wico">${ico('vol', 16)}</span>
        <span style="flex:1"><b class="en" dir="ltr" style="font-size:13.5px;display:block;text-align:left">${p.say}</b>
          <span class="kbd" style="font-size:11.5px">${pronBest(p.say) ? 'أحسن نطق ' + fmt(pronBest(p.say)) + '٪' : 'وحدة ' + fmt(p.u)}</span></span>
        ${ico('chev', 14, 'transform:rotate(180deg)')}
      </button>`).join('')}
    </div>
  </div>`;
}

let PREC = null, PCHUNKS = [], PURL = null, PSR = null;
const PRES = {}, PURS = {};
function pronSetRes(r, idx) { PSR = r; if (PRON && (idx === undefined || PRON.i === idx)) { PRON.res = r; PRES[PRON.i] = r; } }
function pronSetUrl(u) { PURL = u; if (PRON) { PRON.url = u; PURS[PRON.i] = u; } }
function pronLeave() { if (PREC && PREC.state === 'recording') { try { PREC.stop(); } catch (e) {} } }
function screenPron(i) {
  const pool = pronPool().slice(0, 30);
  const p = pool[i];
  if (!p) return screenPronLab();
  if (!PRON || PRON.i !== i) {
    pronLeave();
    PRON = { i: i, url: PURS[i] || null, res: PRES[i] || null, rec: false };
    PURL = PRON.url; PSR = PRON.res;
  }
  const url = PRON.url;
  const res = PRON.res;
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="pronlab">${ico('chev', 15)} معمل النطق</button>
      <span class="kbd">${fmt(i + 1)} من ${fmt(pool.length)}</span>
    </div>
    <div class="card" style="padding:16px;margin-top:4px;text-align:center">
      <b style="font-size:12.5px;color:var(--muted)">الجملة</b>
      <p class="en" dir="ltr" style="font-size:17px;font-weight:800;margin-top:8px;line-height:1.6">${p.say}</p>
      ${p.ar ? `<p class="kbd" style="margin-top:6px">${p.ar}</p>` : ''}
      <div class="row" style="gap:8px;justify-content:center;margin-top:14px">
        <button class="btn primary" style="padding:12px 18px" data-pronplay>${ico('vol', 16)} الأصلي</button>
        <button class="btn ghost" style="padding:12px 18px" data-pronplay="slow">${ico('vol', 14)} أبطأ</button>
      </div>
    </div>
    <div class="card" style="padding:16px;margin-top:10px;text-align:center">
      <b style="font-size:13px">سجّل صوتك</b>
      <p class="kbd" style="margin-top:4px">دوس سجّل، اقرا الجملة، وبعدها دوس وقّف</p>
      <button class="spk big" data-pronrec aria-label="سجّل" style="margin:12px auto 0;width:80px;height:80px;${PRON.rec ? 'background:linear-gradient(135deg,#FF7A7A,#D33A3A)' : ''}">${PRON.rec ? ico('x', 30) : ico('mic', 28)}</button>
      ${url ? `<div style="margin-top:14px">
        <button class="btn ghost" style="padding:12px 18px" data-pronmine>${ico('play', 14)} اسمع تسجيلي</button>
        <button class="btn ghost" style="padding:12px 18px;margin-right:6px" data-proncheck>${ico('check', 14)} اختبر نطقي</button>
      </div>` : ''}
      ${res ? pronResHtml(res) : ''}
    </div>
    ${url ? `<p class="kbd" style="text-align:center;margin-top:10px">اسمع الأصلي وتسميعك ورا بعض، ولو فيه فرق في كلمة راجعها.</p>` : ''}
  </div>`;
}
function pronResHtml(res) {
  if (res.state === 'listening') return `<div class="fb" style="background:var(--tint-amber);color:var(--on-amber);margin-top:12px"><b>بسمعك…</b><span class="fbline">اتكلم بصوت واضح</span></div>`;
  if (res.state === 'unsupported') return `<div class="fb" style="margin-top:12px"><b>التعرف على الكلام مش مدعوم في المتصفح ده</b><span class="fbline">مش هحسبها صح ولا غلط — اسمع الأصلي وتسميعك وقارن بأذنك.</span></div>`;
  if (res.state === 'error') return `<div class="fb bad" style="margin-top:12px"><b>ماحصلش تحقق</b><span class="fbline">${res.msg || 'جرّب تاني واتكلم أوضح.'}</span></div>`;
  const hitN = (res.diff || []).filter((d) => d.ok).length;
  const totN = (res.diff || []).length;
  const tips = res.tips || [];
  return `<div class="fb ${res.ok ? 'ok' : 'bad'}" style="margin-top:12px">
    <b>${res.ok ? 'المتصفح فهمك ✓' : 'المتصفح سمع كلام تاني'}</b>
    <span class="fbline">سمع ${fmt(hitN)} من ${cnt(totN, 'word')} صح. ده اللي التعرف على الكلام فهمه — مش تحليل صوت، ومش معناه إن كل حرف مظبوط.</span>
    ${tips.length ? `<span class="fbline" style="margin-top:8px"><b>راجع الأصوات دي:</b> ${tips.map((t) => '«' + t.w + '» زي «' + t.partner + '»').join(' · ')}</span><span class="fbline">${tips[0].tip}</span>` : ''}
    <div class="row" dir="ltr" style="gap:6px;flex-wrap:wrap;margin-top:8px;justify-content:flex-start">${(res.diff || []).map((d) => `<span class="sk ${d.ok ? 'on' : ''}" style="${d.ok ? '' : 'opacity:.6'}" dir="ltr">${d.ok ? '✓' : '✗'} ${d.w}</span>`).join('')}</div>
  </div>`;
}
function pronToggleRec() {
  if (PREC && PREC.state === 'recording') { PREC.stop(); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast('المتصفح ده مش بيسجل صوت'); return; }
  navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    PREC = new MediaRecorder(stream); PCHUNKS = [];
    PREC.ondataavailable = (e) => { if (e.data && e.data.size) PCHUNKS.push(e.data); };
    PREC.onstop = () => {
      const blob = new Blob(PCHUNKS, { type: 'audio/webm' });
      PURL = URL.createObjectURL(blob);
      stream.getTracks().forEach((t) => t.stop());
      pronSetUrl(PURL);
      if (PRON) PRON.rec = false;
      pronSetRes(null);
      render();
    };
    PREC.start(); PRON.rec = true; render();
  }).catch(() => toast('محتاج إذن المايك من المتصفح'));
}
function pronPlayMine() { if (PURL) { const a = new Audio(PURL); a.play(); } }
function pronCheck() {
  const pool = pronPool().slice(0, 30);
  const p = pool[PRON.i]; if (!p) return;
  const myI = PRON.i, mySay = p.say;
  const live = () => PRON && PRON.i === myI;
  if (!SR) { pronSetRes({ state: 'unsupported' }, myI); render(); return; }
  let rec;
  try { rec = new SR(); } catch (e) { pronSetRes({ state: 'unsupported' }, myI); render(); return; }
  try { rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = false; rec.maxAlternatives = 5; } catch (e) {}
  pronSetRes({ state: 'listening' }, myI); render();
  rec.onresult = (e) => {
    const r0 = e.results && e.results[0];
    const alts = [];
    if (r0) for (let i = 0; i < r0.length; i++) { const a = r0[i]; if (a && a.transcript) alts.push(a.transcript); }
    const said = alts[0] || '';
    if (!live()) return;
    const tw = normTxt(mySay).split(' ').filter(Boolean);
    const hw = [];
    alts.forEach((t) => normTxt(t).split(' ').forEach((w) => { if (w && hw.indexOf(w) < 0) hw.push(w); }));
    const diff = tw.map((w) => ({ w: w, ok: hw.indexOf(w) > -1 }));
    const hit = diff.filter((d) => d.ok).length;
    const score = tw.length ? hit / tw.length : 0;
    const ok = score >= 0.7 && tw.length > 0;
    const tips = diff.filter((d) => !d.ok && SND_TIP[d.w]).map((d) => ({ w: d.w, partner: SND_TIP[d.w].partner, tip: SND_TIP[d.w].tip })).slice(0, 2);
    pronSetRes({ state: 'done', heard: said, score: score, diff: diff, ok: ok, say: mySay, tips: tips }, myI);
    if (ok) {
      if (!S.pron) S.pron = {};
      const key = pronKey(mySay);
      const cur = S.pron[key] || { best: 0 };
      S.pron[key] = { best: Math.max(cur.best || 0, Math.round(score * 100)), t: Date.now() };
      skHit('pron', true); addXp(6); sfx('ok');
    } else skHit('pron', false);
    save(); render();
  };
  rec.onerror = (e) => { if (!live()) return; const code = (e && e.error) || 'error'; const msg = code === 'not-allowed' ? 'المتصفح مش مسموح له بالمايك.' : code === 'no-speech' ? 'مسمعتش صوت — جرّب تاني.' : 'حصلت مشكلة في التسجيل.'; pronSetRes({ state: 'error', msg: msg }, myI); render(); };
  rec.onend = () => { if (!live()) return; if (PSR && PSR.state === 'listening') { pronSetRes({ state: 'error', msg: 'مسمعتش صوت — جرّب تاني.' }, myI); render(); } };
  try { rec.start(); } catch (e) { pronSetRes({ state: 'error', msg: 'مش قادر أبدأ التسجيل.' }, myI); render(); }
}
/* ================= مواقف حقيقية: التطبيق بيمثل دور وانت بترد ================= */
const SCENES = [
  { n: 1, unlock: 0, place: 'في المقهى', role: 'النادل', goal: 'اطلب مشروب وادفع', turns: [
    { them: 'Good morning! What would you like?', you: 'اطلب شاي', opts: ['A cup of tea, please.', 'A cup of coffee, please.', 'Just water, please.'], keys: ['tea', 'coffee', 'water', 'شاي', 'قهوة'] },
    { them: 'Sugar?', you: 'قول لأ بأدب', opts: ['No, thank you.', 'Yes, please.', 'Two sugars, please.'], keys: ['no', 'yes', 'لأ', 'أيوه'] },
    { them: 'Here you are. That is ten pounds.', you: 'اشكره وادفع', opts: ['Thank you. Here you are.', 'I do not have money.', 'Can I pay later?'], keys: ['thank', 'here', 'شكرا', 'شكرًا'] },
    { them: 'Thank you. Have a nice day!', you: 'رد عليه', opts: ['You too. Goodbye!', 'No.', 'I am fine.'], keys: ['you too', 'goodbye', 'bye', 'مع السلامة'] }
  ] },
  { n: 2, unlock: 2, place: 'في المحل', role: 'البائع', goal: 'تشتري حاجة وتسأل عن السعر', turns: [
    { them: 'Hello. Can I help you?', you: 'قول عايز تشتري إيه', opts: ['Yes, I want a blue shirt.', 'No, thank you.', 'I am just looking.'], keys: ['want', 'shirt', 'عايز', 'قميص'] },
    { them: 'What size?', you: 'قول المقاس', opts: ['Medium, please.', 'Large, please.', 'Small, please.'], keys: ['medium', 'large', 'small', 'ميديم'] },
    { them: 'Here you are. It is two hundred pounds.', you: 'اسأل لو فيه حاجة أرخص', opts: ['Do you have something cheaper?', 'I will take it.', 'That is too much.'], keys: ['cheaper', 'take', 'أرخص'] },
    { them: 'Yes, this one is one hundred pounds.', you: 'وافق واشكره', opts: ['OK, I will take it. Thank you.', 'No, goodbye.', 'I am sorry.'], keys: ['take', 'thank', 'ok'] }
  ] },
  { n: 3, unlock: 3, place: 'في التليفون', role: 'صاحبك كريم', goal: 'تتفقوا على ميعاد', turns: [
    { them: 'Hello? Is that Youssef?', you: 'أكد إنك هو', opts: ['Yes, it is me.', 'No, wrong number.', 'Who are you?'], keys: ['yes', 'me', 'أيوه'] },
    { them: 'Are you free tomorrow evening?', you: 'قول أيوه واسأل ليه', opts: ['Yes, why?', 'No, I am busy.', 'Maybe.'], keys: ['yes', 'why', 'أيوه'] },
    { them: 'We are playing football at six. Come with us.', you: 'وافق', opts: ['Great! See you at the park.', 'I do not like football.', 'I am tired.'], keys: ['great', 'see you', 'ok', 'تمام'] },
    { them: 'See you tomorrow!', you: 'سلّم عليه', opts: ['See you! Bye.', 'No.', 'Thank you.'], keys: ['see you', 'bye', 'مع السلامة'] }
  ] },
  { n: 4, unlock: 5, place: 'في المطعم', role: 'النادل', goal: 'تطلب أكل وشرب', turns: [
    { them: 'Are you ready to order?', you: 'اطلب أكل', opts: ['Yes. I would like chicken and rice.', 'No, I am not ready.', 'Just water.'], keys: ['chicken', 'rice', 'would like', 'فراخ'] },
    { them: 'And to drink?', you: 'اطلب مشروب', opts: ['Orange juice, please.', 'Tea, please.', 'Nothing, thank you.'], keys: ['juice', 'tea', 'nothing', 'عصير'] },
    { them: 'Anything else?', you: 'قول خلاص كده', opts: ['No, that is all. Thank you.', 'Yes, a salad please.', 'The bill, please.'], keys: ['no', 'all', 'yes', 'لأ'] },
    { them: 'Here is your food. Enjoy!', you: 'اشكره', opts: ['Thank you very much.', 'I did not order this.', 'Where is the bill?'], keys: ['thank', 'شكرا'] }
  ] },
  { n: 5, unlock: 6, place: 'عند الدكتور', role: 'الدكتور', goal: 'تشرح اللي عندك', turns: [
    { them: 'Good morning. What is the problem?', you: 'قول عندك إيه', opts: ['I have a headache.', 'I have a stomach ache.', 'I am fine.'], keys: ['headache', 'stomach', 'صداع'] },
    { them: 'When did it start?', you: 'قول إمتى بدأ', opts: ['Two days ago.', 'Yesterday.', 'Last week.'], keys: ['two days', 'yesterday', 'last week', 'يومين'] },
    { them: 'Take this medicine and drink water. Come back on Sunday.', you: 'اسأل عن الدوا إزاي', opts: ['How many times a day?', 'OK, thank you.', 'I do not want medicine.'], keys: ['how many', 'thank', 'ok'] },
    { them: 'Three times a day after food.', you: 'اشكره وامشي', opts: ['Thank you, doctor. Goodbye.', 'No, thank you.', 'I am busy.'], keys: ['thank', 'goodbye', 'bye'] }
  ] },
  { n: 6, unlock: 7, place: 'في الشغل', role: 'المدير', goal: 'تتفق على شغل النهاردة', turns: [
    { them: 'Good morning, Youssef. Can you start at nine tomorrow?', you: 'وافق', opts: ['Yes, of course.', 'No, I cannot.', 'Maybe later.'], keys: ['yes', 'of course', 'أيوه'] },
    { them: 'Please finish the report today.', you: 'قول هتبعته إمتى', opts: ['No problem. I will send it before six.', 'I need more time.', 'What report?'], keys: ['send', 'before', 'no problem'] },
    { them: 'Thank you. Have a good day.', you: 'رد بالمثل', opts: ['You too. Thank you.', 'Goodbye forever.', 'I am leaving.'], keys: ['you too', 'thank', 'goodbye'] }
  ] },
  { n: 7, unlock: 8, place: 'في البنك', role: 'الموظف', goal: 'تفتح حساب', turns: [
    { them: 'Good afternoon. How can I help you?', you: 'قول عايز تعمل إيه', opts: ['I want to open a bank account.', 'I want to change money.', 'I am just looking.'], keys: ['open', 'account', 'حساب'] },
    { them: 'Do you have your ID card?', you: 'قول أيوه واديهاله', opts: ['Yes, here it is.', 'No, I do not.', 'I forgot it.'], keys: ['yes', 'here', 'no', 'أيوه'] },
    { them: 'Please write your address here.', you: 'قول تمام', opts: ['OK. Thank you.', 'I cannot write.', 'Where is the pen?'], keys: ['ok', 'thank', 'تمام'] }
  ] },
  { n: 8, unlock: 9, place: 'في الفندق', role: 'موظف الاستقبال', goal: 'تعمل حجز ليلة', turns: [
    { them: 'Good evening. Do you have a reservation?', you: 'قول عايز أوضة', opts: ['No. I would like a room, please.', 'Yes, my name is Youssef.', 'I am leaving.'], keys: ['room', 'would like', 'no', 'أوضة'] },
    { them: 'A single room for two nights?', you: 'أكد', opts: ['Yes, that is right.', 'No, one night.', 'Two rooms, please.'], keys: ['yes', 'one night', 'no', 'أيوه'] },
    { them: 'Is breakfast included?', you: 'اسأل عن الفطار', opts: ['Is breakfast included?', 'I do not eat breakfast.', 'Where is the lift?'], keys: ['breakfast', 'included', 'فطار'] },
    { them: 'Yes, from seven to ten. Here is your key.', you: 'اشكره', opts: ['Thank you very much.', 'I do not want it.', 'Goodbye.'], keys: ['thank', 'شكرا'] }
  ] },
  { n: 9, unlock: 10, place: 'في التاكسي', role: 'السواق', goal: 'تقوله تروح فين', turns: [
    { them: 'Where do you want to go?', you: 'قول رايح فين', opts: ['To the station, please.', 'To the airport, please.', 'To the hotel, please.'], keys: ['station', 'airport', 'hotel', 'محطة'] },
    { them: 'OK. It is about twenty minutes.', you: 'اسأل عن السعر', opts: ['How much is it?', 'That is too long.', 'OK, thank you.'], keys: ['how much', 'بكام'] },
    { them: 'Fifty pounds.', you: 'وافق', opts: ['OK. Here you are.', 'That is too much.', 'I will walk.'], keys: ['ok', 'here', 'تمام'] }
  ] },
  { n: 10, unlock: 11, place: 'في المدرسة', role: 'المدرس', goal: 'تعتذر وتشرح', turns: [
    { them: 'Youssef, why were you late today?', you: 'اعتذر واشرح', opts: ['I am sorry. The bus was late.', 'I do not know.', 'I was at home.'], keys: ['sorry', 'bus', 'late', 'أسف'] },
    { them: 'Please come early tomorrow. We have a test.', you: 'قول إنك فاهم', opts: ['I know. I will be here at eight.', 'I do not want a test.', 'What test?'], keys: ['know', 'will be', 'eight', 'فاهم'] },
    { them: 'Good. Sit down, please.', you: 'اشكره', opts: ['Thank you, sir.', 'No.', 'I am leaving.'], keys: ['thank', 'شكرا'] }
  ] }
];
function scenesOpen() { return SCENES.filter((s) => passedCount() >= s.unlock); }
function rpSaved(n) { return (S.rp && S.rp[n]) || null; }

let RP = null;
function rpStart(n) { RP = { n: n, i: 0, log: [], typed: '', fb: null, tries: 0, ok1: 0, done: false }; }
function rpScene(n) { return SCENES.filter((s) => s.n === n)[0]; }
function rpMatch(txt, turn) {
  const t = normTxt(txt);
  if (!t) return false;
  const o = (turn.opts || []).map(normTxt);
  if (o.indexOf(t) > -1) return true;
  const keys = turn.keys || [];
  return keys.some((k) => t.indexOf(normTxt(k)) > -1);
}
function rpLine(who, txt) {
  if (who === 'them') return `<div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:8px">
      <span class="wico" style="flex:none">${ico('vol', 14)}</span>
      <div class="en" dir="ltr" style="background:var(--tint-mint);color:var(--on-mint);padding:9px 12px;border-radius:12px;font-size:14px;text-align:left;max-width:82%">${txt}</div></div>`;
  return `<div style="display:flex;justify-content:flex-end;margin-bottom:8px">
      <div class="en" dir="ltr" style="background:var(--tint-blue);color:var(--on-blue);padding:9px 12px;border-radius:12px;font-size:14px;text-align:left;max-width:82%">${txt}</div></div>`;
}
function screenRpList() {
  const open = scenesOpen();
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="skilllessons" data-k="speak">${ico('chev', 15)} الكلام</button>
      <span class="kbd">${fmt(open.length)} من ${fmt(SCENES.length)}</span>
    </div>
    <p class="h1" style="font-size:20px">مواقف حقيقية</p>
    <p class="sub" style="margin-top:4px">التطبيق بيمثل دور، وانت بترد. تقدر تختار رد من المقترحين، أو تكتب ردك بكلماتك.</p>
    <div style="margin-top:12px">
      ${SCENES.map((s) => {
        const on = passedCount() >= s.unlock;
        const sv = rpSaved(s.n);
        return on ? `<button class="card" data-rp="${s.n}" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:12px 14px;margin-bottom:8px;font-family:inherit;color:var(--ink)">
          <span class="wico" style="flex:none">${sv ? ico('check', 15) : ico('play', 14)}</span>
          <span style="flex:1"><b style="font-size:14px;display:block">${s.place}</b>
            <span class="kbd" style="font-size:11.5px">${s.goal} · ${fmt(s.turns.length)} رد</span></span>
          ${ico('chev', 14, 'transform:rotate(180deg)')}</button>`
        : `<div class="card" style="width:100%;display:flex;align-items:center;gap:10px;padding:12px 14px;margin-bottom:8px;opacity:.55">
          <span class="wico" style="flex:none">${ico('lock', 14)}</span>
          <span style="flex:1"><b style="font-size:14px;display:block">${s.place}</b>
            <span class="kbd" style="font-size:11.5px">يفتح بعد ${fmt(s.unlock)} وحدة</span></span></div>`;
      }).join('')}
    </div>
  </div>`;
}
function screenRp(n) {
  const s = rpScene(n);
  if (!s) return screenRpList();
  if (!RP || RP.n !== n) rpStart(n);
  const t = s.turns[RP.i];
  if (RP.done || !t) {
    const total = s.turns.length;
    const acc = RP.log.length;
    return `<div class="screen">
      <div class="between" style="margin-bottom:8px">
        <button class="backbtn" data-go="rplist">${ico('chev', 15)} المواقف</button>
        <span class="kbd">${s.place}</span>
      </div>
      <div class="card" style="padding:18px;margin-top:6px;text-align:center">
        <span class="wico" style="width:52px;height:52px;margin:0 auto">${ico('check', 26)}</span>
        <p class="h1" style="font-size:19px;margin-top:10px">خلصت المشهد</p>
        <p class="kbd" style="margin-top:6px">${s.place} — ${fmt(acc)} رد من ${fmt(total)}</p>
        ${RP.ok1 === total ? `<p class="sub" style="margin-top:8px">كل الردود من أول مرة. جرّب مشهد تاني.</p>` : `<p class="sub" style="margin-top:8px">الردود اللي محتاجة تدريب اتسجلت، تقدر تعيد المشهد.</p>`}
      </div>
      <div class="card" style="padding:14px;margin-top:10px">
        <b style="font-size:12.5px;color:var(--muted)">المحادثة كاملة</b>
        <div style="margin-top:10px">${RP.log.map((l) => rpLine(l[0], l[1])).join('')}</div>
      </div>
      <div class="row" style="gap:8px;margin-top:12px">
        <button class="btn primary" style="flex:1;padding:14px" data-rprestart="${n}">أعد المشهد</button>
        <button class="btn ghost" style="flex:1;padding:14px" data-go="rplist">مشهد تاني</button>
      </div>
    </div>`;
  }
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="rplist">${ico('chev', 15)} المواقف</button>
      <span class="kbd">${fmt(RP.i + 1)} من ${fmt(s.turns.length)}</span>
    </div>
    <div class="card" style="padding:13px 14px;margin-top:4px;display:flex;align-items:center;gap:8px">
      <span class="wico" style="flex:none">${ico('brain', 15)}</span>
      <span style="flex:1"><b style="font-size:13px">${s.place}</b><span class="kbd" style="display:block;font-size:11.5px">${s.role} بيتكلم معاك · ${s.goal}</span></span>
    </div>
    <div style="margin-top:12px">
      ${RP.log.map((l) => rpLine(l[0], l[1])).join('')}
      <div style="display:flex;gap:8px;align-items:flex-start">
        <button class="spk" data-rpsay style="width:34px;height:34px;flex:none" aria-label="اسمع">${ico('vol', 15)}</button>
        <div class="en" dir="ltr" style="background:var(--tint-mint);color:var(--on-mint);padding:10px 13px;border-radius:12px;font-size:14.5px;text-align:left;max-width:84%">${t.them}</div>
      </div>
    </div>
    <div class="card" style="padding:14px;margin-top:12px">
      <b style="font-size:12.5px;color:var(--muted)">ردك — ${t.you}</b>
      <div style="margin-top:9px">
        ${t.opts.map((o) => `<button class="btn ghost full" style="margin-bottom:7px;padding:12px;font-family:inherit" data-rpopt="${o.replace(/"/g, '&quot;')}"><span class="en" dir="ltr" style="font-size:13.5px">${o}</span></button>`).join('')}
      </div>
      <div style="margin-top:10px;display:flex;gap:7px">
        <input class="en" id="rpIn" dir="ltr" placeholder="أو اكتب ردك بالإنجليزي" value="${(RP.typed || '').replace(/"/g, '&quot;')}" style="flex:1;padding:12px;border-radius:11px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font-size:13.5px;text-align:left">
        <button class="btn primary" style="padding:12px 15px" data-rpsend>${ico('check', 16)}</button>
      </div>
      ${RP.fb ? `<div class="fb bad" style="margin-top:10px"><b>الرد ده مش واضح في الموقف</b><span class="fbline">ممكن تقول: <span class="en" dir="ltr">${RP.fb}</span></span>
        <button class="btn ghost full" style="margin-top:8px;padding:11px" data-rpuse="${RP.fb.replace(/"/g, '&quot;')}">استخدم الرد ده وكمّل</button></div>` : ''}
    </div>
  </div>`;
}
function rpAccept(txt) {
  const s = rpScene(RP.n); const t = s.turns[RP.i];
  RP.log.push(['them', t.them]);
  RP.log.push(['me', txt]);
  if (!RP.fb) RP.ok1++;
  RP.i++; RP.typed = ''; RP.fb = null;
  if (RP.i >= s.turns.length) {
    RP.done = true;
    if (!S.rp) S.rp = {};
    const cur = S.rp[RP.n] || { best: 0 };
    S.rp[RP.n] = { done: 1, best: Math.max(cur.best || 0, RP.ok1), t: Date.now() };
    skHit('speak', true); addXp(10); sfx('ok'); save();
  }
  render();
}
function rpSend() {
  if (!RP) return;
  const s = rpScene(RP.n); const t = s.turns[RP.i];
  const el = document.getElementById('rpIn');
  const txt = ((el && el.value) || RP.typed || '').trim();
  if (!txt) { toast('اكتب ردك الأول'); return; }
  if (rpMatch(txt, t)) { rpAccept(txt); return; }
  RP.fb = t.opts[0]; render();
}
/* ================= دوس على أي كلمة في أي نص إنجليزي ================= */
let TAPIDX = null;
function tapIndex() {
  if (TAPIDX) return TAPIDX;
  TAPIDX = {};
  (typeof WORDS !== 'undefined' ? WORDS : []).forEach((w) => {
    const k = String(w.en || '').toLowerCase().trim();
    if (k && !TAPIDX[k]) TAPIDX[k] = w;
  });
  if (typeof STORY !== 'undefined') STORY.forEach((e) => (e.gloss || []).forEach((g) => {
    const k = String(g[0] || '').toLowerCase().trim();
    if (k && !TAPIDX[k]) TAPIDX[k] = { en: g[0], ar: g[1], pr: '' };
  }));
  return TAPIDX;
}
function tapForms(w) {
  const s = String(w || '').toLowerCase().replace(/[^a-z']/g, '');
  const out = [s];
  if (s.length > 3) {
    if (/ies$/.test(s)) out.push(s.slice(0, -3) + 'y');
    if (/es$/.test(s)) out.push(s.slice(0, -2));
    if (/s$/.test(s) && !/ss$/.test(s)) out.push(s.slice(0, -1));
    if (/ied$/.test(s)) out.push(s.slice(0, -3) + 'y');
    if (/ed$/.test(s)) { out.push(s.slice(0, -2)); out.push(s.slice(0, -1)); }
    if (/ing$/.test(s)) { out.push(s.slice(0, -3)); out.push(s.slice(0, -3) + 'e'); }
  }
  return out;
}
function tapLook(w) {
  const idx = tapIndex();
  const forms = tapForms(w);
  for (let i = 0; i < forms.length; i++) if (idx[forms[i]]) return idx[forms[i]];
  return null;
}
function tapWordHtml(word, glossMap) {
  if (!/[A-Za-z]/.test(word)) return word;
  const key = word.toLowerCase().replace(/[^a-z']/g, '');
  if (glossMap && glossMap[key] !== undefined) return `<u data-gloss="${glossMap[key]}" style="cursor:pointer;text-decoration-style:dotted">${word}</u>`;
  return `<span class="tapw" data-tapw="${word.replace(/"/g, '')}">${word}</span>`;
}
function tapText(text, glossPairs) {
  const gm = {};
  (glossPairs || []).forEach((p, i) => { gm[String(p[0]).toLowerCase()] = i; });
  return String(text).split(/(\s+)/).map((chunk) => {
    if (!chunk.trim()) return chunk;
    const m = chunk.match(/^([^A-Za-z]*)([A-Za-z'’-]+)([^A-Za-z]*)$/);
    if (!m) return chunk;
    return m[1] + tapWordHtml(m[2], gm) + m[3];
  }).join('');
}
function tapCss() {
  if (document.getElementById('tapcss')) return;
  const st = document.createElement('style');
  st.id = 'tapcss';
  st.textContent = '.tapw{cursor:pointer;border-bottom:1px dotted rgba(90,110,170,.35)}.tapw:active{background:var(--tint-blue,rgba(90,120,220,.15))}'
    + '#tapsheet{position:fixed;left:0;right:0;bottom:0;z-index:9999;background:var(--card,#fff);border-radius:20px 20px 0 0;box-shadow:0 -10px 40px rgba(20,30,60,.22);padding:16px 18px calc(18px + env(safe-area-inset-bottom));transform:translateY(105%);transition:transform .22s ease;max-height:60vh}'
    + '#tapsheet.on{transform:translateY(0)}#tapbg{position:fixed;inset:0;background:rgba(10,15,35,.32);z-index:9998;opacity:0;pointer-events:none;transition:opacity .2s}#tapbg.on{opacity:1;pointer-events:auto}'
    + '#tapsheet .tw{font-size:19px;font-weight:800}#tapsheet .ta{font-size:15px;margin-top:6px;color:var(--ink)}#tapsheet .tp{font-size:12.5px;color:var(--muted);margin-top:4px}';
  document.head.appendChild(st);
}
function tapShow(word) {
  tapCss();
  const w = String(word || '').trim();
  if (!w) return;
  const hit = tapLook(w);
  let bg = document.getElementById('tapbg');
  let sh = document.getElementById('tapsheet');
  if (!bg) { bg = document.createElement('div'); bg.id = 'tapbg'; bg.addEventListener('click', tapHide); document.body.appendChild(bg); }
  if (!sh) { sh = document.createElement('div'); sh.id = 'tapsheet'; document.body.appendChild(sh); }
  const ar = hit && hit.ar ? hit.ar : '';
  const pr = hit && hit.pr ? hit.pr : '';
  sh.innerHTML = `<div class="between"><span class="kbd">${hit ? 'كلمة من قائمتك' : 'مش في قائمة كلماتك'}</span><button class="btn ghost" style="padding:8px 12px" data-tapclose>${ico('x', 15)}</button></div>
    <div class="tw en" dir="ltr" style="text-align:left;margin-top:6px">${w}</div>
    ${ar ? `<div class="ta">${ar}</div>` : `<div class="ta" style="color:var(--muted);font-size:13px">مش لاقيها في الكلمات اللي درستها — تقدر تسمعها وتكمّل.</div>`}
    ${pr ? `<div class="tp en" dir="ltr" style="text-align:left">${pr}</div>` : ''}
    <div class="row" style="gap:8px;margin-top:12px">
      <button class="btn primary" style="flex:1;padding:13px" data-tapplay>${ico('vol', 15)} اسمع</button>
      ${hit ? `<button class="btn ghost" style="flex:1;padding:13px" data-tapadd>${ico('star', 15)} حطها في المراجعة</button>` : ''}
    </div>`;
  bg.classList.add('on'); sh.classList.add('on');
  const pb = sh.querySelector('[data-tapplay]'); if (pb) pb.addEventListener('click', () => speak(w, .85));
  const cb = sh.querySelector('[data-tapclose]'); if (cb) cb.addEventListener('click', tapHide);
  const ab = sh.querySelector('[data-tapadd]');
  if (ab) ab.addEventListener('click', () => {
    if (!S.words) S.words = {};
    const id = hit.id || (hit.t + '|' + hit.en);
    if (!S.words[id]) { S.words[id] = { box: 0, due: Date.now(), seen: 0, ok: 0 }; addXp(1); save(); toast('اتحفظت في المراجعة'); }
    else toast('هي في المراجعة أصلاً');
    tapHide();
  });
}
function tapHide() {
  const bg = document.getElementById('tapbg'), sh = document.getElementById('tapsheet');
  if (bg) bg.classList.remove('on');
  if (sh) sh.classList.remove('on');
}
document.addEventListener('click', (e) => {
  const t = e.target.closest ? e.target.closest('[data-tapw]') : null;
  if (!t) return;
  e.preventDefault(); e.stopPropagation();
  tapShow(t.getAttribute('data-tapw'));
}, true);
/* ================= صفحة التقدم الشاملة: 7 مهارات من سجل الاستخدام الفعلي ================= */
function prWordStats() {
  const ws = Object.values(S.words || {});
  const started = ws.length;
  const mastered = ws.filter((w) => (w.box || 0) >= 4).length;
  const total = (typeof WORDS !== 'undefined' && WORDS.length) ? WORDS.length : 1184;
  return { started: started, mastered: mastered, total: total };
}
function prSkillLevel(k) {
  if (k !== 'word') return skLvl(k);
  const m = prWordStats().mastered;
  const lv = SKMETA.word.lv || [];
  let out = 1;
  for (let i = 0; i < lv.length; i++) {
    const need = [100, 250, 500, 750, 1184][i] || 0;
    if (m >= need) out = i + 2;
  }
  return Math.min(5, out);
}
function prSkillRow(k) {
  const meta = SKMETA[k];
  let lessonsDone = 0, lessonsTotal = 0;
  try {
    const list = skillLessonList(k) || [];
    lessonsTotal = list.length;
    lessonsDone = list.filter((l) => l.done).length;
  } catch (e) {}
  const s = (S.sk && S.sk[k]) || { n: 0, ok: 0, best: 0 };
  const drills = s.n || 0;
  const acc = drills ? Math.round(((s.ok || 0) / drills) * 100) : 0;
  let pct = 0, extra = '';
  if (k === 'word') {
    const w = prWordStats();
    pct = Math.round((w.mastered / w.total) * 100);
    extra = `${cnt(w.mastered, 'word')} متقنة من ${fmt(w.total)}`;
  } else {
    pct = Math.round((Math.min(lessonsDone, lessonsTotal) / (lessonsTotal || 1)) * 100);
    extra = lessonsTotal ? `${fmt(lessonsDone)} من ${cnt(lessonsTotal, 'lesson')}` : 'مفيش دروس لسه';
  }
  const rawLvl = prSkillLevel(k);
  const cappedLvl = (k === 'word') ? rawLvl : Math.max(1, Math.min(rawLvl, 1 + Math.floor(pct / 20)));
  return { k: k, meta: meta, lvl: cappedLvl, lessonsDone: lessonsDone, lessonsTotal: lessonsTotal, drills: drills, acc: acc, pct: pct, extra: extra, best: s.best || 0 };
}
function prLastActivity() {
  const days = Object.keys(S.days || {}).sort();
  if (!days.length) return 'لسه مافيش نشاط';
  const last = days[days.length - 1];
  const today = todayKey();
  const d = dayDiff(last, today);
  if (d <= 0) return 'النهاردة';
  if (d === 1) return 'امبارح';
  return `قبل ${cnt(d, 'day')} (${last})`;
}
function screenProgress() {
  const rows = Object.keys(SKMETA).map(prSkillRow);
  const active = rows.filter((r) => r.drills > 0 || r.lessonsDone > 0);
  const withAcc = active.filter((r) => r.drills >= 5).sort((a, b) => b.acc - a.acc);
  const strong = withAcc[0];
  const weak = withAcc.length > 1 ? withAcc[withAcc.length - 1] : null;
  const w = prWordStats();
  const totalDrills = rows.reduce((n, r) => n + r.drills, 0);
  return `<div class="screen">
    <div class="between" style="margin-bottom:8px">
      <button class="backbtn" data-go="skills">${ico('chev', 15)} المهارات</button>
      <span class="kbd">${prLastActivity()}</span>
    </div>
    <p class="h1" style="font-size:21px">تقدمي</p>
    <p class="sub" style="margin-top:4px">كل رقم هنا من سجلك الحقيقي على الجهاز ده — مش تقديرات.</p>

    <div class="card" style="padding:15px;margin-top:12px">
      <div class="row" style="gap:10px;text-align:center">
        <div style="flex:1"><b style="font-size:19px">${fmt(S.xp || 0)}</b><span class="kbd" style="display:block;font-size:11.5px">نقطة خبرة</span></div>
        <div style="flex:1;border-right:1px solid var(--line);border-left:1px solid var(--line)"><b style="font-size:19px">${fmt(w.mastered)}</b><span class="kbd" style="display:block;font-size:11.5px">كلمة متقنة</span></div>
        <div style="flex:1"><b style="font-size:19px">${fmt(totalDrills)}</b><span class="kbd" style="display:block;font-size:11.5px">تدريب محلول</span></div>
      </div>
    </div>

    <div style="margin-top:14px">
      ${rows.map((r) => `<div class="card" style="padding:13px 14px;margin-bottom:9px">
        <div class="between">
          <span style="display:flex;align-items:center;gap:8px"><span class="wico">${ico(r.meta.ic, 15)}</span><b style="font-size:14px">${r.meta.name}</b></span>
          <span class="kbd">مستوى ${fmt(r.lvl)} من ${fmt(5)}</span>
        </div>
        <div style="height:7px;border-radius:99px;background:var(--line);margin-top:9px;overflow:hidden">
          <div style="height:100%;width:${r.pct}%;background:linear-gradient(90deg,#5B7BFF,#8A6BFF);border-radius:99px"></div>
        </div>
        <div class="between" style="margin-top:7px">
          <span class="kbd" style="font-size:11.5px">${r.extra}</span>
          <span class="kbd" style="font-size:11.5px">التقدم <span dir="ltr" style="display:inline-block">${fmt(r.pct)}%</span>${r.drills ? ' · الدقة <span dir="ltr" style="display:inline-block">' + fmt(r.acc) + '%</span>' : ''}</span>
        </div>
        <button class="btn ghost full" style="margin-top:9px;padding:10px;font-size:12.5px" data-skgo="${r.k}">${r.drills || r.lessonsDone ? 'أكمل تدريب' : 'ابدأ من هنا'}</button>
      </div>`).join('')}
    </div>

    <div class="card" style="padding:15px;margin-top:4px">
      <b style="font-size:13.5px">قراءة سريعة</b>
      ${strong ? `<p class="sub" style="margin-top:7px;font-size:12.5px">أقوى مهارة عندك دلوقتي: <b>${strong.meta.name}</b> بدقة <span dir="ltr" style="display:inline-block">${fmt(strong.acc)}%</span> في ${fmt(strong.drills)} تدريب.</p>` : `<p class="sub" style="margin-top:7px;font-size:12.5px">لسه مافيش بيانات كفاية لتحديد أقوى مهارة — اتمرن شوية في أي مهارة وهتظهر هنا.</p>`}
      ${weak ? `<p class="sub" style="margin-top:6px;font-size:12.5px">المهارة اللي محتاجة تدريب زيادة: <b>${weak.meta.name}</b> بدقة <span dir="ltr" style="display:inline-block">${fmt(weak.acc)}%</span>.</p>` : ''}
      ${!active.length ? `<p class="sub" style="margin-top:6px;font-size:12.5px">أول ما تبدأ أي تمرين، الصفحة دي هتمتلي بأرقامك.</p>` : ''}
    </div>
  </div>`;
}
/* ================= الدرس بمسار واحد: شرح → تدريب بنفس المهارة → إنتاج → نتيجة ================= */
/* الحالة */
let LF = null;
function lfNorm(s) { return String(s || '').toLowerCase().replace(/[.,!?;:'"’]/g, ' ').replace(/\s+/g, ' ').trim(); }
function lfWords(s) { return lfNorm(s).split(' ').filter(Boolean); }
function lfDictOk(txt, say) {
  const a = lfWords(say), b = lfWords(txt);
  if (!b.length) return false;
  const hit = a.filter((w) => b.indexOf(w) > -1).length;
  return a.length > 0 && hit / a.length >= 0.8;
}
function lfDialogueFor(n) {
  if (typeof DIALOGS === 'undefined') return null;
  const open = DIALOGS.filter((d) => d.unlock <= n);
  return open.length ? open[open.length - 1] : null;
}
/* بناء مسار الدرس حسب المهارة */
function lfBuild(k, id) {
  const info = lessonInfo(k, id);
  if (!info) return null;
  const steps = [];
  const u = info.ref && info.ref.u, sec = info.ref && info.ref.sec, c = info.ref && info.ref.c;
  if (k === 'listen') {
    const items = (sec.items || []).slice(0, 6);
    steps.push({ t: 'teach', title: 'هتسمع الأول', ar: 'اقرا السطرين دول، بعدها اسمع ٣ جمل من الدرس. مش مطلوب تفهم كل كلمة — ركّز على مين بيتكلم وعن إيه.', plays: items.slice(0, 3).map((x) => x.say) });
    items.slice(0, 2).forEach((x) => steps.push({ t: 'dict', say: x.say, ar: 'اسمع الجملة واكتبها زي ما سمعتها' }));
    items.slice(2, 4).forEach((x) => steps.push({ t: 'mcq', item: x, say: x.say }));
    const d = lfDialogueFor(u.n);
    if (d && d.lines) steps.push({ t: 'dial', d: d, ar: 'اسمع المحادثة، وبعدين جاوب' });
  } else if (k === 'read') {
    steps.push({ t: 'teach', title: 'اقرا الأول', ar: (sec.title ? sec.title + ' — ' : '') + 'اقرا النص مرة بسرعة، ومرة تانية وانت بتدور على الأسماء والأرقام.' });
    steps.push({ t: 'passage', text: sec.text, gloss: sec.gloss || [] });
    (sec.items || []).slice(0, 2).forEach((x) => steps.push({ t: 'mcq', item: x }));
    steps.push({ t: 'write', ar: 'اكتب جملة واحدة بكلماتك عن النص: مين فيه، وبيعمل إيه؟', keys: (sec.gloss || []).slice(0, 2).map((g) => g[0]), model: 'Omar is a student. He is from Egypt.' });
  } else if (k === 'write') {
    steps.push({ t: 'teach', title: 'قبل ما تكتب', ar: 'الكتابة في المستوى ده: ترتيب كلمات، تكميل فراغ، وبعدها جملة من عندك. خد بالك من ترتيب الجملة الإنجليزية: فاعل + فعل + باقي الجملة.' });
    (sec.items || []).filter((x) => x.kind === 'order').slice(0, 1).forEach((x) => steps.push({ t: 'order', item: x }));
    (sec.items || []).filter((x) => x.kind === 'fill').slice(0, 1).forEach((x) => steps.push({ t: 'mcq', item: Object.assign({}, x, { q: x.q || (((x.before || '') + ' ___ ' + (x.after || '')).trim()) }) }));
    steps.push({ t: 'write', ar: 'اكتب جملة كاملة بالإنجليزي عن نفسك (٤ كلمات على الأقل)', keys: ['i'], model: 'I am a student.' });
  } else if (k === 'grammar') {
    const L = info.ref;
    steps.push({ t: 'teach', title: L.title, ar: (L.explain || []).join(' ') });
    for (let i = 0; i < 2; i++) { const it = L.gen(); steps.push({ t: 'mcq', item: it }); }
    steps.push({ t: 'write', ar: 'اكتب جملة كاملة تستخدم فيها القاعدة', keys: ['i'], model: 'I am happy.' });
  } else if (k === 'pron') {
    steps.push({ t: 'teach', title: 'قبل ما تنطق', ar: 'هتسمع كلمة وتختار اللي سمعته. الفرق بين الأصوات المتقاربة هو اللي بيفرق في المعنى.' });
    (sec.items || []).slice(0, 3).forEach((x) => steps.push({ t: 'mcq', item: { q: 'سمعت أنهي كلمة؟', opts: x.opts, a: x.a, why: x.tip }, say: x.say }));
    steps.push({ t: 'rec', ar: 'سجّل الجملة دي وقارنها بالأصل', say: (sec.items && sec.items[0] && sec.items[0].say) || 'thank you' });
  } else if (k === 'speak') {
    steps.push({ t: 'teach', title: 'قبل ما تتكلم', ar: 'كل موقف له جمل جاهزة. اسمع النموذج، وبعدها قوله بنفسك — مش لازم تكون مثالي.' });
    (sec.items || []).slice(0, 2).forEach((x) => steps.push({ t: 'say', item: x }));
    steps.push({ t: 'rp', n: (lfSceneFor(u.n) || {}).n || 1 });
  } else if (k === 'word') {
    const ws = (info.ref.ws || []).slice(0, 8);
    steps.push({ t: 'teach', title: 'الكلمات', ar: 'اسمع كل كلمة، واربطها بمعناها. بعد كده هتختبر نفسك فيها، وفي الآخر هتكتب كلمة من ذاكرتك.', words: ws.slice(0, 4).map((w) => ({ en: w.en, ar: w.ar })) });
    for (let i = 0; i < 3; i++) { const it = vocabItem(ws[i % ws.length], ws, i % 2 ? 'ar2en' : 'en2ar'); if (it) steps.push({ t: 'mcq', item: it, say: i % 2 ? null : ws[i % ws.length].en }); }
    const target = ws[3] || ws[0];
    if (target) steps.push({ t: 'write', ar: `اكتب الكلمة الإنجليزية اللي معناها «${target.ar}»`, keys: [target.en.split(' ')[0]], model: target.en });
  } else {
    steps.push({ t: 'teach', title: 'الدرس', ar: 'اتعلم الأول وبعدها اختبر نفسك.' });
  }
  steps.push({ t: 'done' });
  return { k: k, id: id, u: u, steps: steps, i: 0, ok: 0, wrong: 0, picked: null, typed: '', res: null };
}
function lfSceneFor(n) {
  if (typeof SCENES === 'undefined') return null;
  const open = SCENES.filter((s) => s.unlock <= n);
  return open.length ? open[open.length - 1] : SCENES[0];
}
/* تقدّم الدرس: بنحفظ آخر خطوة وصلها، عشان الكارت يبان نصه مكتمل */
function lfKey(k, id) { return String(k) + ':' + String(id); }
function lfProgSave() {
  if (!LF) return;
  try {
    if (!S.lp) S.lp = {};
    const total = Math.max(1, LF.steps.length - 1);
    const cur = Math.min(LF.i, total);
    const prev = S.lp[lfKey(LF.k, LF.id)] || { best: 0 };
    S.lp[lfKey(LF.k, LF.id)] = { best: Math.max(prev.best || 0, cur), total: total, at: Date.now() };
    save();
  } catch (e) {}
}
function lfProg(k, id) {
  try {
    const p = (S.lp || {})[lfKey(k, id)];
    if (!p || !p.total) return 0;
    return Math.max(0, Math.min(100, Math.round((p.best / p.total) * 100)));
  } catch (e) { return 0; }
}
function lfStart(k, id) {
  const r = lfBuild(k, id);
  if (!r) { toast('الدرس ده مش جاهز لسه'); return; }
  LF = r; go('lflow', { k: k, id: id });
}
function lfSaveDone() {
  const u = LF.u;
  if (u) { const st = uState(u.id); st[LF.k] = true; }
  if (LF.k === 'grammar' && typeof gStat === 'function') { const g = gStat(LF.id); if (!g.done) g.done = 1; }
  const total = LF.steps.filter((s) => ['dict', 'mcq', 'write', 'gen', 'rec', 'say', 'order', 'dial'].indexOf(s.t) > -1).length;
  const pct = total ? Math.round((LF.ok / total) * 100) : 0;
  if (!S.sk) S.sk = {};
  const s = skStat(LF.k); s.n += 0; s.best = Math.max(s.best || 0, pct); s.done = (s.done || 0) + 1;
  save();
  return { total: total, pct: pct };
}
function lfHead(LF) {
  const m = SKMETA[LF.k];
  const total = LF.steps.length - 1;
  return `<div class="between" style="margin-bottom:8px">
    <button class="backbtn" data-skgo="${LF.k}">${ico('chev', 15)} ${m.name}</button>
    <span class="kbd">${fmt(Math.min(LF.i + 1, total))} من ${fmt(total)}</span>
  </div>
  <div class="qbar"><i style="width:${Math.round((LF.i / Math.max(1, total)) * 100)}%"></i></div>`;
}
function screenLFlow(k, id) {
  if (!LF || LF.k !== k || String(LF.id) !== String(id)) LF = lfBuild(k, id);
  if (!LF) return screenSkillLessons(k);
  const st = LF.steps[LF.i];
  const head = lfHead(LF);
  if (!st) return screenSkillLessons(k);
  if (st.t === 'teach') {
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px">
        <b style="font-size:15px">${bdi(st.title || 'الشرح')}</b>
        <p class="sub" style="margin-top:8px;line-height:1.9">${bdi(st.ar)}</p>
      </div>
      ${(st.words || []).map((w) => `<button class="card" style="width:100%;display:flex;align-items:center;gap:10px;padding:12px 14px;margin-top:8px;font-family:inherit;color:var(--ink);text-align:right" data-lfplay="${String(w.en).replace(/"/g, '&quot;')}">
        <span class="wico">${ico('vol', 15)}</span>
        <span style="flex:1"><b class="en" dir="ltr" style="font-size:14px;display:block;text-align:left">${w.en}</b><span class="kbd" style="font-size:12px">${w.ar}</span></span></button>`).join('')}
      ${(st.plays || []).map((p, i) => `<button class="card" style="width:100%;display:flex;align-items:center;gap:10px;padding:13px 14px;margin-top:9px;font-family:inherit;color:var(--ink);text-align:left" data-lfplay="${String(p).replace(/"/g, '&quot;')}">
        <span class="wico">${ico('vol', 15)}</span><span class="en" dir="ltr" style="font-size:13.5px">${p}</span></button>`).join('')}
      <button class="btn primary full" style="margin-top:14px;padding:15px" data-lfnext="1">${ico('chev', 16)} يلا نبدأ</button>
    </div>`;
  }
  if (st.t === 'passage') {
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px"><p class="storytx" dir="ltr">${tapText(st.text, st.gloss || [])}</p></div>
      <button class="btn ghost full" style="margin-top:10px" data-lfplay="${String(st.text).slice(0, 120).replace(/"/g, '&quot;')}">${ico('vol', 15)} اسمع النص</button>
      <button class="btn primary full" style="margin-top:10px;padding:15px" data-lfnext="1">خلاص قرأت</button>
    </div>`;
  }
  if (st.t === 'dict') {
    const res = LF.res;
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px">
        <b style="font-size:14px">${st.ar}</b>
        <button class="spk big" data-lfplay="${String(st.say).replace(/"/g, '&quot;')}" style="margin:12px auto 0;width:74px;height:74px" aria-label="اسمع">${ico('vol', 26)}</button>
        <button class="btn ghost full" style="margin-top:10px" data-lfplay="${String(st.say).replace(/"/g, '&quot;')}">${ico('vol', 14)} اسمع تاني</button>
        <input id="lfIn" class="dictin en" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Write what you hear…" value="${(LF.typed || '').replace(/"/g, '&quot;')}" ${res !== null ? 'disabled' : ''} style="margin-top:12px">
        ${res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfcheck="1">${ico('check', 15)} تحقق</button>`
          : `<div class="fb ${res ? 'ok' : 'bad'}" style="margin-top:10px"><b>${res ? 'صح ✓' : 'قريب'}</b><span class="fbline">${res ? '' : 'الجملة الصح:'}</span><span class="en" dir="ltr" style="display:block;text-align:left;font-size:13px;font-weight:800;margin-top:4px">${st.say}</span></div>
             <button class="btn primary full" style="margin-top:10px;padding:14px" data-lfnext="1">${ico('chev', 15)} كمّل</button>`}
      </div>
    </div>`;
  }
  if (st.t === 'mcq') {
    const it = st.item, res = LF.picked;
    return `<div class="screen">${head}
      ${st.say ? `<button class="btn ghost full" style="margin-top:6px" data-lfplay="${String(st.say).replace(/"/g, '&quot;')}">${ico('vol', 15)} اسمع</button>` : ''}
      <div class="run" style="margin-top:10px">
        <p class="q" dir="auto">${it.q || (((it.before || '') + ' ___ ' + (it.after || '')).trim())}</p>
        <div class="opts">${it.opts.map((o, i) => {
          const cls = res === null ? '' : i === it.a ? 'ok' : i === res ? 'bad' : '';
          return `<button class="opt ${cls}" data-lfmcq="${i}" dir="auto" ${res !== null ? 'disabled' : ''}>${o}</button>`;
        }).join('')}</div>
        ${res !== null ? `<div class="fb ${res === it.a ? 'ok' : 'bad'}"><b>${res === it.a ? 'صح ✓' : 'غلط'}</b>${res === it.a ? '' : `<span class="fbline">${bdi('الصح: ' + it.opts[it.a], true)}</span>`}</div>
          ${it.why ? `<p class="kbd" style="margin-top:8px">${bdi(it.why)}</p>` : ''}
          <button class="btn primary full" style="margin-top:10px;padding:14px" data-lfnext="1">${ico('chev', 15)} كمّل</button>` : ''}
      </div>
    </div>`;
  }
  if (st.t === 'order') {
    const it = st.item, res = LF.res;
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px">
        <b style="font-size:14px">رتّب الكلمات: ${it.ar || ''}</b>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px">${it.words.map((w, i) => `<button class="btn ghost" style="padding:9px 12px" data-lforder="${i}">${w}</button>`).join('')}</div>
        <input id="lfIn" class="dictin en" dir="ltr" placeholder="Write the sentence…" value="${(LF.typed || '').replace(/"/g, '&quot;')}" ${res !== null ? 'disabled' : ''} style="margin-top:12px">
        ${res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfcheck="1">${ico('check', 15)} تحقق</button>`
          : `<div class="fb ${res ? 'ok' : 'bad'}" style="margin-top:10px"><b>${res ? 'صح ✓' : 'مش مظبوط'}</b><span class="fbline">الصح:</span><span class="en" dir="ltr" style="display:block;text-align:left;font-size:13px;font-weight:800;margin-top:4px">${it.a}</span></div>
             <button class="btn primary full" style="margin-top:10px;padding:14px" data-lfnext="1">كمّل</button>`}
      </div>
    </div>`;
  }
  if (st.t === 'write' || st.t === 'gen') {
    const res = LF.res;
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px">
        <b style="font-size:14px">${st.ar || 'اكتب إجابتك'}</b>
        ${st.t === 'gen' ? `<p class="kbd" style="margin-top:6px">سؤال من الدرس</p>` : ''}
        <input id="lfIn" class="dictin en" dir="ltr" placeholder="Write in English…" value="${(LF.typed || '').replace(/"/g, '&quot;')}" ${res !== null ? 'disabled' : ''} style="margin-top:10px">
        ${(res === null && typeof aiSR === 'function' && aiSR()) ? `<button class="btn ghost full" style="margin-top:8px;padding:11px" data-lfmic="1">${ico('vol', 15)} اتكلم بدل ما تكتب</button>` : ''}
        ${res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfcheck="1">${ico('check', 15)} تحقق</button>`
          : `${fbPanel({ tone: res ? 'ok' : 'warn', title: res ? (LF.near ? 'الجملة صح — غلطة في كلمة واحدة' : 'صح ✓') : 'الإجابة دي محتاجة تعديل',
                lines: [{ text: 'إجابتك: ' + (LF.typed || '—'), kind: 'mine' }]
                  .concat(LF.wjline ? [{ text: LF.wjline, kind: 'rule' }] : [])
                  .concat(res ? [] : [{ text: 'الصح: ' + (st.model || st.say || ''), kind: 'right' }])
                  .concat(st.model ? [{ text: st.model, kind: 'model' }] : []),
                tip: res ? '' : 'قارن إجابتك بالصح، وبعدها كمّل.',
                actions: [{ label: 'كمّل', kind: 'continue' }] })}
             ${typeof aiCoachHTML === 'function' ? aiCoachHTML() : ''}`}
      </div>
    </div>`;
  }
  if (st.t === 'say') {
    const it = st.item, res = LF.res;
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px">
        <b style="font-size:14px">${it.q}</b>
        <p class="kbd" style="margin-top:6px">${it.tip || ''}</p>
        <div class="en" dir="ltr" style="font-size:15px;font-weight:800;margin-top:10px;text-align:left">${it.model}</div>
        <p class="kbd" style="margin-top:4px">${it.ar || ''}</p>
        <button class="btn ghost full" style="margin-top:10px" data-lfplay="${String(it.model).replace(/"/g, '&quot;')}">${ico('vol', 15)} اسمع النموذج</button>
        ${res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfsaydone="1">${ico('check', 15)} قلتُها — كمّل</button>` : `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfnext="1">كمّل</button>`}
      </div>
    </div>`;
  }
  if (st.t === 'rec') {
    const res = LF.res;
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px;text-align:center">
        <b style="font-size:14px">${st.ar}</b>
        <div class="en" dir="ltr" style="font-size:16px;font-weight:800;margin-top:10px">${st.say}</div>
        <button class="btn ghost full" style="margin-top:10px" data-lfplay="${String(st.say).replace(/"/g, '&quot;')}">${ico('vol', 15)} اسمع الأصل</button>
        ${res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfrec="1">${ico('bolt', 15)} سجّل وقارن</button>` : `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfnext="1">كمّل</button>`}
      </div>
    </div>`;
  }
  if (st.t === 'dial') {
    const d = st.d, res = (LF.res !== null && LF.res !== undefined) ? LF.res : LF.picked;
    const q = (d.q || [])[0];
    return `<div class="screen">${head}
      <div class="card" style="padding:14px;margin-top:8px">
        <b style="font-size:13.5px">${st.ar} · ${d.place}</b>
        <button class="btn ghost full" style="margin-top:9px" data-lfseq="1">${ico('vol', 15)} اسمع المحادثة</button>
      </div>
      ${q ? `<div class="run" style="margin-top:10px"><p class="q" dir="auto">${q.q}</p>
        ${q.opts ? `<div class="opts">${q.opts.map((o, i) => {
          const cls = res === null ? '' : i === q.a ? 'ok' : i === res ? 'bad' : '';
          return `<button class="opt ${cls}" data-lfmcq="${i}" dir="auto" ${res !== null ? 'disabled' : ''}>${o}</button>`;
        }).join('')}</div>` : `<input id="lfIn" class="dictin en" dir="ltr" placeholder="اكتب إجابتك…" value="${(LF.typed || '').replace(/"/g, '&quot;')}" ${res !== null ? 'disabled' : ''} style="margin-top:8px">
          ${res === null ? `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfcheck="2">${ico('check', 15)} تحقق</button>` : ''}`}
        ${res !== null ? fbPanel({ tone: (res === true || res === q.a) ? 'ok' : 'warn',
          title: (res === true || res === q.a) ? (LF.near ? 'الجملة صح — غلطة في كلمة واحدة' : 'صح ✓') : 'الإجابة دي مش اللي في المحادثة',
          lines: [{ text: 'إجابتك: ' + (LF.typed || '—'), kind: 'mine' }]
            .concat(LF.wjline ? [{ text: LF.wjline, kind: 'rule' }] : [])
            .concat(q.model ? [{ text: 'الصح: ' + q.model, kind: 'right' }, { text: q.model, kind: 'model' }] : []),
          tip: (res === true || res === q.a) ? '' : 'اسمع المحادثة مرة كمان وركّز على السطر اللي فيه الإجابة.',
          actions: [{ label: 'كمّل', kind: 'continue' }] }) : ''}</div>` : `<button class="btn primary full" style="margin-top:10px;padding:14px" data-lfnext="1">كمّل</button>`}
    </div>`;
  }
  if (st.t === 'rp') {
    return `<div class="screen">${head}
      <div class="card" style="padding:16px;margin-top:8px;text-align:center">
        <b style="font-size:14px">دور دلوقتي: موقف حقيقي</b>
        <p class="sub" style="margin-top:8px">هتتكلم مع التطبيق وتختار ردك أو تكتبه. ده الجزء اللي بيحوّل الدرس لكلام حقيقي.</p>
        <button class="btn primary full" style="margin-top:12px;padding:15px" data-lfrp="${st.n}">${ico('brain', 16)} ابدأ الموقف</button>
        <button class="btn ghost full" style="margin-top:8px;padding:12px" data-lfnext="1">عدّيه دلوقتي</button>
      </div>
    </div>`;
  }
  const r = lfSaveDone();
  return `<div class="screen">${head}
    <div class="card" style="padding:20px;margin-top:10px;text-align:center">
      <span class="wico" style="width:56px;height:56px;margin:0 auto">${ico('check', 28)}</span>
      <p class="h1" style="font-size:19px;margin-top:10px">خلصت الدرس</p>
      <p class="kbd" style="margin-top:6px">${fmt(r.pct)}٪ صح · ${fmt(r.total)} خطوة</p>
      <p class="sub" style="margin-top:8px">الدرس ده اتسجل في ${SKMETA[LF.k].name}. اللي غلطت فيه هتلاقيه في دفتر الأخطاء لو كان كلمة.</p>
    </div>
    <div class="row" style="gap:8px;margin-top:12px">
      <button class="btn primary" style="flex:1;padding:14px" data-skgo="${LF.k}">درس تاني</button>
      <button class="btn ghost" style="flex:1;padding:14px" data-go="progress">تقدمي</button>
    </div>
    ${({ listen: ['listenlab', 'تدريب استماع زيادة'], write: ['writelab', 'تدريب كتابة زيادة'], pron: ['pronlab', 'معمل النطق — سجّل وقارن'], speak: ['rplist', 'مواقف زيادة'], read: ['speed', 'اختبار سرعة القراءة'] }[LF.k] || null) ? `<button class="btn ghost full" style="margin-top:8px;padding:12px" data-go="${({ listen: 'listenlab', write: 'writelab', pron: 'pronlab', speak: 'rplist', read: 'speed' })[LF.k]}">تدريب زيادة على المهارة دي</button>` : ''}
  </div>`;
}
function lfNext() { if (!LF) return; LF.i++; lfProgSave(); LF.picked = null; LF.res = null; LF.typed = ''; LF.ai = null; LF.near = false; render(); }
function lfCheck() {
  const t0 = (typeof aiNow === 'function') ? aiNow() : Date.now();
  const st = LF.steps[LF.i];
  const el = document.getElementById('lfIn');
  const txt = ((el && el.value) || LF.typed || '').trim();
  if (!txt) { toast('اكتب إجابتك الأول'); return; }
  LF.typed = txt;
  let ok = false;
  if (st.t === 'dict') ok = lfDictOk(txt, st.say);
  else if (st.t === 'dial') {
    const q = (st.d.q || [])[0] || {};
    const target = q.model || (q.keys || []).join(' ');
    const wj = wjLine(txt, target);
    ok = wj.judge.ok || ansOk(txt, q);
    LF.near = !!wj.judge.close;
    LF.wjline = (ok && wj.line) ? wj.line : (!ok ? wj.line : '');
  }
  else if (st.t === 'order') ok = lfNorm(txt) === lfNorm(st.item.a);
  else if (st.t === 'write') {
    const n = lfNorm(txt), toks = n.split(' ').filter(Boolean);
    const target = st.model || st.say || '';
    const wj = target ? wjLine(txt, target) : null;
    ok = wj ? wj.judge.ok : (toks.length >= 3 && (st.keys || []).every((k) => n.indexOf(lfNorm(k)) > -1));
    LF.near = !!(wj && wj.judge.close);
    LF.wjline = (wj && wj.line) ? wj.line : '';
  }
  LF.res = ok; if (ok) { LF.ok++; sfx('ok'); haptic(12); } else { sfx('no'); haptic([18, 40, 18]); }
  lfProgSave();
  if ((st.t === 'write' || st.t === 'gen') && typeof aiCoachRun === 'function') aiCoachRun(txt, st.model || st.ar || '', t0);
  render(); if (typeof lfScrollNext === 'function') lfScrollNext();
}
/* ================= المدرّب الذكي: تصحيح بالقواعد (أوفلاين) + موديل مجاني + محادثة A1 ================= */
/* كل حاجة هنا اختيارية: لو الشبكة أو الموديل وقع، المنصة تفضل شغالة بالتصحيح بالقواعد. */

const AI_EP = [
  { u: 'https://api.apiaifree.com/v1/chat/completions', m: 'free-ai' },
  { u: 'https://api.apisfreellm.com/v1/chat/completions', m: 'free-ai' },
  { u: 'https://api.free.ai/v1/chat/completions', m: 'auto' }
];
const AI_SYS = 'You are an English tutor for an Egyptian A1 beginner. Explanations ONLY in short Egyptian colloquial Arabic (عامية مصرية). English only for the corrected sentence. Max 60 words.';
const AI_TALK_SYS = 'You are a friendly English partner for an Egyptian A1 beginner. Reply in very simple A1 English only: one or two short sentences, then one easy question. Never correct him now. Max 25 words.';

const AI_V3 = 'watch|play|study|like|live|work|want|need|eat|drink|read|write|speak|come|make|take|get|know|think|see|look|help|open|close|start|finish|love|hate|walk|run|swim|sleep|wear|buy|say|tell|give|use|try|carry|wash|fix|miss|pass|teach|cook|clean|drive|ride|sit|stand|feel|call|ask|answer|listen|travel|visit|learn|remember|forget|understand|change|choose|pay|send|bring|sing|dance|draw|paint|count|smile|fly|meet|leave|arrive|stop|turn|show|push|pull';
const AI_RE3 = new RegExp('\\b(he|she|it)\\s+(not\\s+)?(' + AI_V3 + ')\\b', 'gi');
const AI_GRAMMAR_TAGS = ['be', 'dont', 'has', '3s', 'q', 'an', 'apos', 'I'];
const AI_IRR3 = { go: 'goes', do: 'does', have: 'has', be: 'is' };
const AI_APOS = { dont: "don't", doesnt: "doesn't", didnt: "didn't", cant: "can't", wont: "won't", isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't", havent: "haven't", hasnt: "hasn't", im: "I'm", ive: "I've", youre: "you're", theyre: "they're", hes: "he's", shes: "she's" };
const AI_WHY = {
  be: 'الفعل «be» بيتغير مع الفاعل: «I am» · «he/she/it is» · «you/we/they are».',
  dont: 'مع «he/she/it» بنقول «doesn\'t» مش «don\'t».',
  has: 'مع «he/she/it» بنقول «has» مش «have».',
  '3s': 'مع «he/she/it» الفعل بياخد «s» في المضارع البسيط.',
  q: 'في السؤال بنقدّم الفعل المساعد على الفاعل.',
  an: 'قبل الصوت المتحرك بنقول «an» مش «a».',
  I: 'الضمير «I» بيتكتب بحرف كبير دايمًا، حتى في وسط الجملة.',
  apos: 'الكلمة محتاجة شرطة عليا: «don\'t» · «I\'m» · «can\'t».',
  cap: 'الجملة بتبدأ بحرف كبير.',
  punct: 'ناقص علامة في آخر الجملة.'
};

function ai3rd(v) {
  const s = String(v || '');
  if (/(s|x|z|ch|sh|o)$/i.test(s)) return s + 'es';
  if (/[^aeiou]y$/i.test(s)) return s.slice(0, -1) + 'ies';
  return s + 's';
}
/* الطبقة الأساسية: تصحيح بالقواعد، شغال أوفلاين وبيدي حكم دايمًا */
function aiRulesFix(text) {
  let s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  if (!s) return { ok: false, fixed: '', why: 'اكتب جملة الأول.', items: [], src: 'rules', empty: true };
  const items = [];
  const push = (t) => { if (items.indexOf(t) < 0) items.push(t); };
  s = s.replace(/\s+([.,!?;:])/g, '$1');
  s = s.replace(/\b(i)\s+(is|are)\b/gi, (m, a) => { push('be'); return a + ' am'; });
  s = s.replace(/\b(he|she|it)\s+(are|am)\b/gi, (m, a) => { push('be'); return a + ' is'; });
  s = s.replace(/\b(you|we|they)\s+(is|am)\b/gi, (m, a) => { push('be'); return a + ' are'; });
  s = s.replace(/\b(he|she|it)\s+(don't|do not)\b/gi, (m, a, b) => { push('dont'); return a + (/not/i.test(b) ? ' does not' : " doesn't"); });
  s = s.replace(/\b(i|you|we|they)\s+(doesn't|does not)\b/gi, (m, a, b) => { push('dont'); return a + (/not/i.test(b) ? ' do not' : " don't"); });
  s = s.replace(/\b(he|she|it)\s+have\b/gi, (m, a) => { push('has'); return a + ' has'; });
  s = s.replace(/\b(i|you|we|they)\s+has\b/gi, (m, a) => { push('has'); return a + ' have'; });
  s = s.replace(AI_RE3, (m, a, neg, v) => { push('3s'); return a + ' ' + (neg || '') + ai3rd(v); });
  s = s.replace(/\b(he|she|it)\s+(not\s+)?(go|do|have|be)\b/gi, (m, a, neg, v) => { push('3s'); return a + ' ' + (neg || '') + (AI_IRR3[String(v).toLowerCase()] || v); });
  s = s.replace(/\b(dont|doesnt|didnt|cant|wont|isnt|arent|wasnt|werent|havent|hasnt|im|ive|youre|theyre|hes|shes)\b/gi, (m, w) => {
    const k = String(w).toLowerCase();
    push('apos');
    const rep = AI_APOS[k];
    return w[0] === w[0].toUpperCase() ? rep.charAt(0).toUpperCase() + rep.slice(1) : rep;
  });
  if (/\?\s*$/.test(s)) {
    const q = s.match(/^(you|he|she|it|we|they)\s+(are|is|am|was|were|can|could|do|does|did|will|would|have|has|should|must)\b([^?]*)\?\s*$/i);
    if (q) {
      const rest = (q[3] || '').replace(/^\s+/, '');
      const aux = q[2];
      let out = aux.charAt(0).toUpperCase() + aux.slice(1) + ' ' + q[1].toLowerCase() + (rest ? ' ' + rest : '');
      s = out + '?';
      push('q');
    }
  }
  s = s.replace(/\b(a)\s+([aeiou]\w*)/gi, (m, a, w) => {
    if (/^(one|once|uni|use|user|usu|eu|ewe)/i.test(w)) return m;
    push('an'); return a + 'n ' + w;
  });
  s = s.replace(/\b(an)\s+([bcdfgjklmnpqrstvwxyz]\w*)/gi, (m, a, w) => {
    if (/^(hour|honest|honor|honour)/i.test(w)) return m;
    push('an'); return a.replace(/an/i, (x) => (x[0] === 'A' ? 'A' : 'a')) + ' ' + w;
  });
  s = s.replace(/\bi\b/g, () => { push('I'); return 'I'; });
  if (/^[a-z]/.test(s)) { s = s[0].toUpperCase() + s.slice(1); push('cap'); }
  if (!/[.!?]$/.test(s)) { s += '.'; push('punct'); }
  const gram = items.filter((t) => AI_GRAMMAR_TAGS.indexOf(t) > -1);
  const first = gram[0] || items[0];
  return { ok: gram.length === 0, fixed: s, why: gram.length ? (AI_WHY[first] || 'الجملة تمام.') : 'جملتك سليمة — كمّل كده.', items: items, src: 'rules' };
}

/* حماية عربي: لو الموديل خرج عن العامية المصرية أو دخل حاجة غريبة، نرجع للقواعد */
function aiNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim(); }
function aiArOk(t, maxLatin) {
  const s = String(t || '').trim();
  if (s.length < 6 || s.length > 320) return false;
  if (!/[\u0600-\u06FF]/.test(s)) return false;
  if (/[<>\\{}]/.test(s)) return false;
  const msa = ['يجب أن', 'يمكنك أن', 'قم بـ', 'عليك أن', 'من أجل أن', 'الخاص بك', 'نحن ن', 'إنك', 'لكي'];
  if (msa.some((b) => s.indexOf(b) > -1)) return false;
  const latin = (s.match(/[A-Za-z]+/g) || []).length;
  if (latin > (maxLatin || 4)) return false;
  return true;
}
/* الموديل مش بيحكم ولا بيضيف قاعدة: بس يعيد صياغة القاعدة اللي المحرك طلعها */
function aiRephraseOk(t, rule) {
  if (!aiArOk(t, 4)) return false;
  const low = String(t).toLowerCase();
  if (rule !== '3s' && /(نضيف|بنضيف|نحط|بنحط|بياخد|بتاخد|تضيف|زود|زيادة)\s*[«"]?\s*s\b/.test(t)) return false;
  if (rule !== 'dont' && /doesn'?t/.test(low)) return false;
  if (rule !== 'has' && rule !== '3s' && /\bhas\b/.test(low)) return false;
  if (rule !== 'be' && /\b(am|is|are)\b/.test(low) && rule !== 'q') return false;
  return true;
}
function aiParseJson(raw) {
  const t = String(raw || '').replace(/```[a-z]*/gi, '').trim();
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(t.slice(i, j + 1)); } catch (e) { return null; }
}

/* طبقة الشبكة: ١٥ ثانية، محاولة صامتة واحدة، بعدها endpoint تاني، وبعدها القواعد */
let AI_CTL = null;
function aiPost(ep, msgs, ms) {
  return new Promise((res, rej) => {
    let done = false;
    const ctl = new AbortController();
    AI_CTL = ctl;
    const t = setTimeout(() => { try { ctl.abort(); } catch (e) {} if (!done) { done = true; const e = new Error('timeout'); e.timeout = true; rej(e); } }, ms || 15000);
    fetch(ep.u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: ep.m, messages: msgs, temperature: 0.3, max_tokens: 260 }),
      signal: ctl.signal
    }).then((r) => {
      if (!r.ok) { const e = new Error('http' + r.status); e.status = r.status; throw e; }
      return r.json();
    }).then((j) => {
      if (done) return;
      done = true; clearTimeout(t);
      const c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (!c) { rej(new Error('empty')); return; }
      res(String(c));
    }).catch((e) => {
      if (done) return;
      done = true; clearTimeout(t);
      rej(e);
    });
  });
}
/* طابور: طلب واحد كل ١.١ ثانية، والطلب اللي على الشاشة الحالية بياخد الأولوية */
const AI_Q = { items: [], running: false, lastAt: 0 };
function aiQueue(fn, prio) {
  return new Promise((resolve, reject) => {
    AI_Q.items.push({ fn: fn, prio: prio ? 1 : 0, resolve: resolve, reject: reject });
    aiQRun();
  });
}
function aiQRun() {
  if (AI_Q.running || !AI_Q.items.length) return;
  let idx = 0;
  for (let i = 1; i < AI_Q.items.length; i++) if (AI_Q.items[i].prio > AI_Q.items[idx].prio) idx = i;
  const job = AI_Q.items.splice(idx, 1)[0];
  AI_Q.running = true;
  const wait = Math.max(0, 1100 - (Date.now() - AI_Q.lastAt));
  setTimeout(() => {
    AI_Q.lastAt = Date.now();
    Promise.resolve().then(job.fn).then(job.resolve, job.reject).then(() => { AI_Q.running = false; aiQRun(); });
  }, wait);
}

async function aiCall(msgs, opt) {
  const eps = (opt && opt.eps) || AI_EP;
  let last = null;
  for (let i = 0; i < eps.length; i++) {
    for (let a = 0; a < 2; a++) {
      try { return await aiPost(eps[i], msgs, (opt && opt.timeout) || 15000); }
      catch (e) {
        last = e;
        if (e && (e.status === 402 || e.status === 429 || e.status === 400 || e.status === 401)) break;
      }
    }
  }
  throw last || new Error('ai-down');
}
function aiOnline() { try { return navigator.onLine !== false; } catch (e) { return true; } }

async function aiCorrect(text, ctx) {
  const rules = aiRulesFix(text);
  if (rules.empty) return rules;
  const gram = (rules.items || []).filter((t) => AI_GRAMMAR_TAGS.indexOf(t) > -1);
  if (!gram.length) return rules;
  if (!aiOnline()) return Object.assign({}, rules, { note: 'offline' });
  const rule = gram[0];
  const msg = 'Rule (fixed, do not change it): ' + rules.why +
    '\nCorrected sentence: ' + rules.fixed +
    '\nWrite ONE short Egyptian Arabic line that rephrases exactly this rule for a beginner. Do not add any other rule, do not mention any letter or verb form that is not in the rule.';
  try {
    const raw = await aiQueue(() => aiCall([{ role: 'system', content: AI_SYS + ' You only rephrase the rule you are given. Never add another rule.' }, { role: 'user', content: msg }], { timeout: 12000 }), (ctx && ctx.prio) || 1);
    const clean = String(raw || '').replace(/```/g, '').trim().replace(/\s+/g, ' ').slice(0, 220);
    if (aiRephraseOk(clean, rule)) return { ok: rules.ok, fixed: rules.fixed, why: clean, items: rules.items, src: 'ai', rule: rule };
  } catch (e) {}
  return Object.assign({}, rules, { note: 'fail' });
}

/* ---- كلام: بس لو المتصفح بيدعم التعرف على الكلام ---- */
function aiSR() { try { return window.SpeechRecognition || window.webkitSpeechRecognition || null; } catch (e) { return null; } }
let AI_REC = null;
function aiSpeakInto(inputId) {
  const SR = aiSR();
  if (!SR) { toast('المتصفح ده مش بيدعم الكلام — اكتب عادي'); return; }
  try {
    if (AI_REC) { try { AI_REC.stop(); } catch (e) {} AI_REC = null; return; }
    const r = new SR();
    r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
    AI_REC = r;
    r.onresult = (ev) => {
      const txt = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '';
      const el = document.getElementById(inputId);
      if (el && txt) { el.value = txt; if (TALK) TALK.typed = txt; if (typeof LF !== 'undefined' && LF) LF.typed = txt; }
      AI_REC = null;
    };
    r.onerror = () => { AI_REC = null; toast('مش سمعت — جرّب تاني'); };
    r.onend = () => { AI_REC = null; };
    r.start();
  } catch (e) { AI_REC = null; toast('المتصفح رفض المايك'); }
}

/* ---- محادثة A1 ---- */
let TALK = null;
function talkTopics() {
  const done = UNITS.filter((u) => { const st = uState(u.id); return st && (st.done || st.passed); });
  const pool = done.length ? done : UNITS;
  const seen = {}, out = [];
  pool.forEach((u) => {
    const name = String(u.title || '').split('·')[0].trim();
    if (seen[name]) return;
    seen[name] = 1;
    out.push({ id: u.id, n: u.n, ar: name, words: unitWords(u).slice(0, 4).map((w) => w.en).join(' · ') });
  });
  return out.slice(0, 8);
}
function talkStart(t) {
  TALK = { t: t, msgs: [], busy: false, end: null, typed: '', err: null, voice: false, from: 'skill' };
  go('talk');
}
function talkSend() {
  if (!TALK || TALK.busy) return;
  const el = document.getElementById('talkIn');
  const txt = ((el && el.value) || TALK.typed || '').trim();
  if (!txt) { toast('اكتب سطر الأول'); return; }
  if (txt.length > 300) { toast('خلّيها قصيرة — ٣٠٠ حرف'); return; }
  TALK.typed = ''; TALK.err = null;
  TALK.msgs.push({ role: 'user', content: txt });
  TALK.busy = true;
  render();
  const hist = TALK.msgs.slice(-8);
  const msgs = [{ role: 'system', content: AI_TALK_SYS + ' Topic: ' + TALK.t.ar + ' (' + TALK.t.words + ').' }].concat(hist);
  aiCall(msgs, { timeout: 15000 }).then((raw) => {
    const clean = String(raw || '').replace(/```/g, '').trim().slice(0, 300);
    TALK.msgs.push({ role: 'assistant', content: clean || 'Nice! Tell me more.' });
    TALK.busy = false; render();
    const mineN = TALK.msgs.filter((m) => m.role === 'user').length;
    if (mineN >= 3 && !TALK.end) setTimeout(() => { if (TALK && !TALK.busy && !TALK.end) talkReview(); }, 500);
  }).catch(() => {
    TALK.busy = false;
    TALK.err = 'المحادثة الذكية مش متاحة دلوقتي. تقدر تكتب براحتك وتصحح بالقواعد تحت.';
    render();
  });
}
function talkRulesLines(mine) {
  const out = [];
  (mine || []).forEach((m) => {
    const r = aiRulesFix(m);
    if (!r.ok && r.fixed && r.fixed.trim() !== String(m).trim()) out.push('• ' + m.trim() + ' → ' + r.fixed + '\n   ' + r.why);
  });
  return out;
}
function talkReview() {
  if (!TALK || TALK.busy) return;
  const mine = TALK.msgs.filter((m) => m.role === 'user').map((m) => m.content);
  if (!mine.length) { toast('اتكلم الأول شوية'); return; }
  const ruleLines = talkRulesLines(mine);
  TALK.busy = true; TALK.end = null; render();
  const msg = 'Transcript of an Egyptian A1 beginner:\n' + mine.map((m) => '- ' + m).join('\n') +
    '\nGive at most 3 short lines in Egyptian colloquial Arabic: each line = the mistake in his sentence, then the correct English. No intro, no English explanation.';
  aiCall([{ role: 'system', content: AI_SYS }, { role: 'user', content: msg }], { timeout: 15000 }).then((raw) => {
    const clean = String(raw || '').replace(/```/g, '').trim().slice(0, 600);
    TALK.busy = false;
    /* من كلام الموديل بناخد الجمل الإنجليزية اللي تعدي محرّك القواعد بس — مش أي ادّعاء عربي */
    let modelPart = '';
    if (aiArOk(clean, 40)) {
      const eng = (clean.match(/[A-Z][A-Za-z ,.'?!\-]{6,}/g) || []).map((x) => x.trim()).filter((x) => {
        const r = aiRulesFix(x);
        return r.ok && r.fixed && r.fixed.trim() === x.replace(/\s+/g, ' ').trim();
      });
      modelPart = eng.length ? eng.map((x) => '✓ ' + x).join('\n') : '';
    }
    TALK.end = [ruleLines.length ? ruleLines.join('\n') : '', modelPart].filter(Boolean).join('\n\n') || ('القواعد: ' + aiRulesFix(mine[mine.length - 1]).fixed);
    render();
  }).catch(() => {
    TALK.busy = false;
    const last = aiRulesFix(mine[mine.length - 1]);
    TALK.end = (ruleLines.length ? ruleLines.join('\n') + '\n\n' : '') + last.why + '\n' + last.fixed;
    render();
  });
}
function screenTalk() {
  if (!TALK) {
    const ts = talkTopics();
    return `<div class="screen">
      <div class="between" style="margin-bottom:6px"><button class="backbtn" data-go="skills">${ico('chev', 15)} المهارات</button><span class="kbd">تحدث</span></div>
      <p class="h1" style="font-size:20px">محادثة A1</p>
      <p class="sub" style="margin-top:6px">اختار موضوع من اللي خلصته، وهتكلم إنجليزي بسيط. التصحيح في الآخر، مش في نص الكلام.</p>
      <div style="margin-top:12px">${ts.map((t) => `<button class="card" style="width:100%;display:flex;align-items:center;gap:10px;text-align:right;padding:13px 14px;margin-bottom:8px;font-family:inherit;color:var(--ink)" data-talkstart="${t.id}">
        <span class="wico">${ico('play', 15)}</span>
        <span style="flex:1"><b style="font-size:13.5px;display:block">${bdi(t.ar)}</b><span class="kbd" style="font-size:11.5px" dir="ltr">${t.words}</span></span>
        ${ico('chev', 14, 'transform:rotate(180deg)')}
      </button>`).join('')}</div>
      ${aiOnline() ? '' : `<p class="kbd" style="margin-top:10px">مفيش نت دلوقتي: المحادثة الذكية محتاجة نت، والتصحيح بالقواعد شغال عادي.</p>`}
    </div>`;
  }
  const t = TALK.t;
  return `<div class="screen">
    <div class="between" style="margin-bottom:6px">${TALK.from === 'home' ? `<button class="backbtn" data-go="home">${ico('chev', 15)} الرئيسية</button>` : `<button class="backbtn" data-go="talk">${ico('chev', 15)} مواضيع</button>`}<span class="kbd">${bdi(t.ar)}</span></div>
    <div class="talkwrap">
      <div class="talkbub them"><span class="kbd" style="font-size:10.5px">المدرّب</span><p class="en" dir="ltr">Hi! Today we practise: ${t.words}. Tell me one thing about you — write or speak.</p></div>
      ${TALK.msgs.map((m) => `<div class="talkbub ${m.role === 'user' ? 'me' : 'them'}"><p class="en" dir="ltr">${String(m.content).replace(/[<>&]/g, '')}</p></div>`).join('')}
      ${TALK.busy ? `<div class="talkbub them"><p class="kbd">…بيكتب</p></div>` : ''}
    </div>
    ${TALK.err ? `<div class="fb bad" style="margin-top:10px"><b>مش متاح</b><span class="fbline">${bdi(TALK.err)}</span></div>` : ''}
    ${TALK.end ? `<div class="card" style="padding:14px;margin-top:10px"><b style="font-size:13px">تصحيح المحادثة</b><p class="sub" style="margin-top:6px;line-height:1.9;white-space:pre-line">${bdi(TALK.end)}</p></div>` : ''}
    <div class="talkbar">
      ${aiSR() ? `<button class="btn ghost" style="padding:14px 16px" data-talkmic="1" aria-label="اتكلم">${ico('vol', 16)}</button>` : ''}
      <input id="talkIn" class="dictin en" dir="ltr" placeholder="Write in English…" value="${(TALK.typed || '').replace(/"/g, '&quot;')}" ${TALK.busy ? 'disabled' : ''}>
      <button class="btn primary" data-talksend="1" ${TALK.busy ? 'disabled' : ''}>${ico('chev', 16)}</button>
    </div>
    <div class="row" style="gap:8px;margin-top:10px">
      <button class="btn ghost" style="flex:1;padding:12px" data-talkend="1">خلصت الكلام</button>
    </div>
  </div>`;
}

/* ---- المدرّب جوه نفس الكارت: حكم فوري بالقواعد، وبعده حكم الموديل في نفس المكان ---- */
function aiEsc(t) { return String(t == null ? '' : t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function aiCoachHTML() {
  const a = (typeof LF !== 'undefined' && LF && LF.ai) ? LF.ai : null;
  if (!a || !a.res) return '';
  const r = a.res;
  return `<div class="card aicard" style="padding:14px;margin-top:10px">
    <b style="font-size:13px">${r.ok ? 'اللي عملته صح' : 'التصحيح'}</b>
    <div class="en" dir="ltr" style="font-size:14px;font-weight:800;margin-top:6px;text-align:left">${aiEsc(r.fixed)}</div>
    <p class="sub" style="margin-top:6px;line-height:1.85">${bdi(r.why)}</p>
  </div>`;
}
function aiNow() { try { return performance.now(); } catch (e) { return Date.now(); } }
function aiCoachRun(txt, target, t0) {
  if (typeof LF === 'undefined' || !LF) return;
  const start = t0 || aiNow();
  const step = LF.steps[LF.i];
  const tok = (LF.aiTok || 0) + 1;
  LF.aiTok = tok;
  const rules = aiRulesFix(txt);
  LF.ai = { res: rules, ms: { rules: Math.round((aiNow() - start) * 10) / 10 } };
  render();
  aiCorrect(txt, { target: target, prio: 1 }).then((r) => {
    if (typeof LF === 'undefined' || !LF || LF.aiTok !== tok || LF.steps[LF.i] !== step) return;
    if (r && r.src === 'ai') {
      LF.ai = { res: r, ms: { rules: LF.ai.ms.rules, ai: Math.round((aiNow() - start) * 10) / 10 } };
      render();
    }
  }).catch(() => {});
}

/* ---- حركة مربوطة بالفعل: رد فعل فوري + الخطوة الجاية تحت الإيد ---- */
function lfPulse(el) { if (!el) return; try { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } catch (e) {} }
function lfScrollNext() {
  setTimeout(() => {
    const b = document.querySelector('[data-lfnext]');
    if (!b) return;
    try { b.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    lfPulse(b);
  }, 60);
}
/* ================= الرئيسية الذكية: النهاردة + قراءة آخر جلسة + اسأل أي حاجة ================= */
/* كله محسوب من بياناته هو (أوفلاين)، والموديل بيزوّد بس شرح لما يكون متاح. */

/* تجميع الجمل بعلامات ترقيم مضمونة وقت التجميع، مش تعديل بعدين */
function homeJoin(list) {
  const parts = (list || []).map((x) => String(x == null ? '' : x).trim()).filter(Boolean).map((x) => (/[.!?؟]$/.test(x) ? x : x + '.'));
  return parts.join(' ');
}
function homeSkillLast(k) {
  const st = (S.sk && S.sk[k]) || null;
  return st && st.last ? st.last : 0;
}
function homeDueN() { try { return dueWords().length; } catch (e) { return 0; } }
function homeMistakeN() { try { return bookCount(); } catch (e) { return 0; } }

/* اختيار خطوة واحدة للنهاردة، مع سبب بالعربي */
function homeNext() {
  const due = homeDueN();
  const mis = homeMistakeN();
  const todayN = S.days[todayKey()] || 0;
  if (due >= 5) return { go: 'review', fresh: 1, ic: 'brain', t: 'راجع ' + cnt(Math.min(due, 20), 'word'), why: 'عندك ' + cnt(due, 'word') + ' مستحقة النهاردة. المراجعة هي اللي بتثبّت اللي اتعلمته، ولو سيبتها بترجع تنسى.' };
  if (mis >= 3) return { go: 'bookrun', ic: 'check', t: 'نضّف دفتر الأخطاء', why: homeJoin(['فيه ' + cnt(mis, 'word') + ' بتغلط فيها', 'كل كلمة تطلع منها بعد ٣ إجابات صح بتتشال من الدفتر']) };
  /* أضعف مهارة بنسبة صح حقيقية تيجي قبل أي حاجة تانية */
  let wk = null;
  try {
    Object.keys(SKMETA).forEach((k) => {
      const st = (S.sk && S.sk[k]) || {};
      if (!st.n || st.n < 5) return;
      const acc = Math.round(((st.ok || 0) / st.n) * 100);
      if (acc < 65 && (!wk || acc < wk.acc)) wk = { k: k, acc: acc };
    });
  } catch (e) {}
  if (wk) return { sk: wk.k, ic: 'bolt', t: 'اشتغل على ' + SKMETA[wk.k].name, why: homeJoin(['دقتك في ' + SKMETA[wk.k].name + ' ' + fmt(wk.acc) + '٪ — أقل مهارة عندك', 'درس واحد النهاردة بيرفعها']) };
  const order = ['grammar', 'listen', 'speak', 'read', 'write', 'pron', 'word'];
  let best = null;
  order.forEach((k) => {
    const st = (S.sk && S.sk[k]) || {};
    const n = st.done || 0;
    const last = homeSkillLast(k);
    const score = (n * 1000) + (last || 0);
    if (!best || score < best.score) best = { k: k, score: score, n: n };
  });
  if (best && best.n < 3) {
    const nm = (typeof SKMETA !== 'undefined' && SKMETA[best.k]) ? SKMETA[best.k].name : 'المهارات';
    return { sk: best.k, ic: 'play', t: 'ابدأ درس ' + nm, why: homeJoin(['دي أقل مهارة اتشغلت عليها (' + cnt(best.n, 'lesson') + ')', 'عشر دقايق فيها هتوازن مستواك']) };
  }
  if (todayN < S.goal) return { go: 'words', ic: 'layers', t: 'اتعلم كلمات جديدة', why: homeJoin(['لسه ' + cnt(Math.max(0, S.goal - todayN), 'word') + ' على هدف النهاردة']) };
  return { go: 'talk', ic: 'play', t: 'اتكلم ٣ دقايق', why: homeJoin(['هدف النهاردة خلص', 'أحسن حاجة بعد كده إنك تستخدم اللي اتعلمته في كلام حقيقي']) };
}

/* قراءة قصيرة لآخر جلسة من أرقامه الحقيقية */
function homeRead() {
  const todayN = S.days[todayKey()] || 0;
  const learned = Object.keys(S.words).length;
  const due = homeDueN();
  const mis = homeMistakeN();
  let weak = null, strong = null;
  if (typeof SKMETA !== 'undefined') {
    Object.keys(SKMETA).forEach((k) => {
      const st = (S.sk && S.sk[k]) || {};
      if (!st.n) return;
      const acc = Math.round(((st.ok || 0) / st.n) * 100);
      if (!weak || acc < weak.acc) weak = { k: k, acc: acc };
      if (!strong || acc > strong.acc) strong = { k: k, acc: acc };
    });
  }
  const bits = [];
  if (todayN > 0) bits.push('النهاردة اشتغلت على ' + cnt(todayN, 'word') + (S.streak > 1 ? ' والستريك بقى ' + cnt(S.streak, 'day') : '') + '.');
  else bits.push('لسه مبدأتش النهاردة — أول خطوة صغيرة تكفي.');
  if (strong && strong.acc >= 70) bits.push('أقوى حاجة عندك ' + SKMETA[strong.k].name + ' (' + fmt(strong.acc) + '٪ صح).');
  if (weak && weak.acc < 70) bits.push('اللي محتاج شغل: ' + SKMETA[weak.k].name + ' (' + fmt(weak.acc) + '٪).');
  if (mis) bits.push('فيه ' + cnt(mis, 'word') + ' في دفتر الأخطاء.');
  if (due) bits.push(cnt(due, 'word') + ' مستحقة مراجعة.');
  if (learned) bits.push('المحصلة: ' + cnt(learned, 'word') + ' بدأت تحفظها.');
  return homeJoin(bits);
}

/* اسأل أي حاجة من الرئيسية */
let HA = null;
function homeAsk(q) {
  const t = String(q || '').trim().slice(0, 200);
  if (!t) return;
  HA = { q: t, a: null, busy: true };
  render();
  let cached = null;
  try { cached = localStorage.getItem('a1ask:' + t.toLowerCase()); } catch (e) {}
  if (cached) { HA = { q: t, a: cached, busy: false, cached: true }; render(); return; }
  if (!aiOnline()) { HA = { q: t, a: 'محتاج نت عشان أجاوب على الأسئلة. التصحيح في الدروس شغال أوفلاين عادي.', busy: false, off: true }; render(); return; }
  const msg = 'Student question (Egyptian A1 beginner): ' + t + '\nAnswer in short Egyptian colloquial Arabic, max 40 words. English only for example words, inside quotes.';
  aiQueue(() => aiCall([{ role: 'system', content: AI_SYS }, { role: 'user', content: msg }], { timeout: 15000 }), 1)
    .then((raw) => {
      const clean = String(raw || '').replace(/```/g, '').trim().slice(0, 400);
      const ok = aiArOk(clean, 20);
      const ans = ok ? clean : aiRulesFix(t).why;
      try { if (ok) localStorage.setItem('a1ask:' + t.toLowerCase(), ans); } catch (e) {}
      HA = { q: t, a: ans, busy: false };
      render();
    })
    .catch(() => {
      HA = { q: t, a: 'مش قادر أجاوب دلوقتي. جرّب تاني بعد شوية — الدروس شغالة عادي.', busy: false };
      render();
    });
}

function homeTodayCard() {
  const n = homeNext();
  const act = n.sk ? `data-sklesson="${n.sk}:${n.skFirst || ''}" data-skstart="${n.sk}"` : `data-go="${n.go}"${n.fresh ? ' data-fresh="1"' : ''}`;
  const btn = n.sk
    ? `<button class="btn primary full" style="margin-top:11px;padding:16px;font-size:15.5px" data-skgo="${n.sk}">${ico(n.ic, 16)} ${bdi(n.t)}</button>`
    : `<button class="btn primary full" style="margin-top:11px;padding:16px;font-size:15.5px" ${act}>${ico(n.ic, 16)} ${bdi(n.t)}</button>`;
  return `<div class="card todaycard" style="padding:16px;margin-bottom:14px;border-color:rgba(139,124,255,.35);background:linear-gradient(160deg,rgba(139,124,255,.12),rgba(45,225,168,.06))">
    <div class="between"><b style="font-size:13.5px">النهاردة</b><span class="kbd">خطوة واحدة</span></div>
    <p class="sub" style="margin-top:7px;line-height:1.85">${bdi(n.why)}</p>
    ${btn}
  </div>`;
}

function homeReadCard() {
  return `<div class="card" style="padding:14px;margin-top:12px">
    <div class="between"><b style="font-size:13px">آخر جلسة</b><span class="kbd">من أرقامك</span></div>
    <p class="sub" style="margin-top:6px;line-height:1.85">${bdi(homeRead())}</p>
  </div>`;
}

/* محادثة حرّة من الرئيسية بضغطة واحدة */
function homeTalkStart(text) {
  TALK = { t: { ar: 'محادثة حرة', words: 'everyday English' }, msgs: [], busy: false, end: null, typed: '', err: null, from: 'home' };
  go('talk');
  const t = String(text || '').trim();
  if (t) {
    setTimeout(() => {
      const el = document.getElementById('talkIn');
      if (el) { el.value = t; el.dispatchEvent(new Event('input')); }
      talkSend();
    }, 80);
  }
}
function homeTalkCard() {
  const sr = (typeof aiSR === 'function') ? aiSR() : null;
  return `<div class="card" style="padding:14px;margin-top:12px;border-color:rgba(45,225,168,.35);background:linear-gradient(160deg,rgba(45,225,168,.10),rgba(139,124,255,.05))">
    <div class="between"><b style="font-size:13px">اتكلم مع المدرّب</b><span class="kbd">محادثة حرّة</span></div>
    <p class="sub" style="margin-top:5px">اكتب أو اتكلم إنجليزي بسيط، والمدرّب يرد عليك. التصحيح في الآخر.</p>
    <div class="talkbar" style="margin-top:9px">
      ${sr ? `<button class="btn ghost" style="padding:14px 16px" data-hometalkmic="1" aria-label="اتكلم">${ico('vol', 16)}</button>` : ''}
      <input id="homeTalkIn" class="dictin en" dir="ltr" placeholder="Say something in English…">
      <button class="btn primary" data-hometalk="1" style="padding:14px 18px">${ico('chev', 16)}</button>
    </div>
  </div>`;
}
function homeAskCard() {
  const a = HA;
  return `<div class="card" style="padding:14px;margin-top:12px">
    <div class="between"><b style="font-size:13px">اسأل أي حاجة</b><span class="kbd">كلمة أو قاعدة</span></div>
    <div class="talkbar" style="margin-top:9px">
      <input id="homeAskIn" class="dictin" dir="auto" placeholder="مثال: إمتى أستخدم «the»؟" value="${a ? String(a.q).replace(/"/g, '&quot;') : ''}">
      <button class="btn primary" data-homeask="1" style="padding:14px 18px">${ico('chev', 16)}</button>
    </div>
    ${a && a.busy ? `<p class="kbd" style="margin-top:8px">بفكر…</p>` : ''}
    ${a && a.a ? `<div class="fb" style="margin-top:9px;background:var(--surface2);border:1px solid var(--line);color:var(--ink)"><b style="font-size:12px">الجواب</b><span class="fbline" style="line-height:1.9">${bdi(a.a)}</span></div>` : ''}
  </div>`;
}

/* حركة مربوطة باللي عمله: الرقم بيعدّ لفوق والستريك بينبض لما يفتح الرئيسية */
function homeAnimate() {
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = document.querySelector('.ring .val b');
    const target = +(S.days[todayKey()] || 0);
    if (el && target > 0) {
      const t0 = performance.now(), dur = 620;
      const step = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 2))));
        if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(target);
      };
      requestAnimationFrame(step);
    }
    document.querySelectorAll('.chip').forEach((c) => { if (c.textContent.indexOf('يوم') > -1) c.classList.add('pop'); });
    const tc = document.querySelector('.todaycard'); if (tc) tc.classList.add('pop');
  } catch (e) {}
}
/* ================= قصص القراءة المولّدة خلف بوابة تحقق ================= */
/* كل قصة بتتولد من كلمات وتراكيب اتعلمها، وكل جملة بتعدي على بوابة: إنجليزي سليم + مفردات مسموحة.
   لو فشلت مرتين، بنرجع لقصة مكتوبة جاهزة. وكل قصة بتتكاش على الجهاز فبتفضل شغالة أوفلاين. */

const GS_ALLOW = ('together class lesson book bag pen pen food friend friends family mother father brother sister home house school work city street car bus tree cat dog sun water tea milk bread egg rice happy sad big small fast slow new old young easy hard nice good bad many some all day days week year today tomorrow yesterday morning evening night time name names student teacher man woman boy girl thing things place people word words english story read reads reading write writes wrote give gives gave take takes took put puts see sees saw look looks go goes come comes talk talks told say says said play plays like likes want wants need needs help helps live lives work works study studies learn learns sit sits stand stands open opens close closes start starts finish finishes clean cleans cook cooks walk walks run runs swim swims ali sara omar mona tom anna nour ahmed sam john maria youssef in on at to of for with from by about after before under over into out up down near hey hi hello goodbye bye thanks thank sorry ok okay oh wow sure maybe please excuse welcome back a an the is are am was were be been being he she it they we you i me him her them us my your his its their our this that these those and but or so because if when while then than also too very not no yes do does did done have has had can could will would should may might must there here what who where why how which one two three four five six seven eight nine ten first next last all some any many much more most other another each every both few little big small good bad new old nice happy sad hot cold long short high low young easy hard right wrong same different only just still even well again now today tomorrow yesterday morning afternoon evening night day days week month year time times hour minute thing things people person man woman boy girl friend friends family mother father brother sister son daughter school class teacher student work home house room city country car bus train food water tea coffee bread milk apple egg rice book books word words name names english arabic language story question answer help please thanks thank hello hi bye good morning night money shop market street road door window table chair phone computer music game games sport sports football play plays playing go goes going went come comes came get gets got make makes made take takes took give gives gave see sees saw look looks looked want wants wanted need needs needed like likes liked love loves loved eat eats ate drink drinks drank read reads sleep sleeps slept walk walks walked run runs ran sit sits sat stand stands stood open opens opened close closes closed start starts started finish finishes finished work works worked live lives lived study studies studied learn learns learned know knows knew think thinks thought say says said tell tells told speak speaks spoke listen listens listened watch watches watched wash washes washed buy buys bought sell sells sold pay pays paid find finds found use uses used try tries tried ask asks asked answer answers answered help helps helped call calls called show shows showed turn turns turned put puts put keep keeps kept leave leaves left meet meets met travel travels travelled visit visits visited want wants wanted clean cleans cleaned cook cooks cooked drive drives drove ride rides rode fly flies flew swim swims swam sing sings sang dance dances danced draw draws drew write writes wrote').split(/\s+/);

function gsVocab() {
  const set = {};
  GS_ALLOW.forEach((w) => { set[w] = 1; });
  try {
    Object.keys(S.words || {}).forEach((id) => { const w = BYID[id]; if (w && w.en) String(w.en).toLowerCase().split(/[^a-z']+/).forEach((t) => { if (t) set[t] = 1; }); });
    UNITS.slice(0, 3).forEach((u) => { unitWords(u).forEach((w) => { if (w && w.en) String(w.en).toLowerCase().split(/[^a-z']+/).forEach((t) => { if (t) set[t] = 1; }); }); });
    UNITS.forEach((u) => {
      const st = uState(u.id);
      if (!(st && (st.done || st.passed))) return;
      unitWords(u).forEach((w) => { if (w && w.en) String(w.en).toLowerCase().split(/[^a-z']+/).forEach((t) => { if (t) set[t] = 1; }); });
    });
  } catch (e) {}
  return set;
}
function gsVocabList(max) {
  const set = gsVocab();
  const out = [];
  Object.keys(set).forEach((w) => { if (GS_ALLOW.indexOf(w) < 0 && out.length < (max || 40)) out.push(w); });
  return out;
}
function gsTokOk(t, set) {
  const w = String(t || '').toLowerCase().replace(/[^a-z']/g, '');
  if (!w) return true;
  if (set[w]) return true;
  if (w.length > 3 && /s$/.test(w) && set[w.slice(0, -1)]) return true;
  if (w.length > 4 && /es$/.test(w) && set[w.slice(0, -2)]) return true;
  if (w.length > 4 && /ed$/.test(w) && (set[w.slice(0, -2)] || set[w.slice(0, -1)])) return true;
  if (w.length > 5 && /ing$/.test(w) && (set[w.slice(0, -3)] || set[w.slice(0, -3) + 'e'])) return true;
  if (w.length > 4 && /ies$/.test(w) && set[w.slice(0, -3) + 'y']) return true;
  if (/^[0-9]+$/.test(w)) return true;
  return false;
}
const GS_PEOPLE = ('student teacher friend man woman boy girl mother father brother sister son daughter family people person ali sara omar mona tom anna nour ahmed sam john maria youssef').split(/\s+/);
const GS_ACTION = ('reads read gives gave goes went talks talked plays played eats ate drinks drank walks walked runs ran opens opened closes closed starts started finishes finished helps helped buys bought writes wrote sees saw takes took puts comes came sits sat stands stood cleans cleaned cooks cooked swims swam sings sang dances danced draws drew learns learned studies studied meets met visits visited washes washed carries carried travels travelled watches watched makes made gets got finds found sends sent brings brought tells told says said speaks spoke listens listened turns turned shows showed').split(/\s+/);
const GS_ADVANCED = ('understand understands understood meaning realize realized actually however therefore although moreover furthermore nevertheless consequently thus hence whereas regarding concerning various numerous significant essential crucial vital utilize utilized facilitate demonstrate approximately additionally specifically particularly especially basically generally typically usually frequently occasionally rarely hardly scarcely').split(/\s+/);
const GS_STOP = ('a an the is are am was were be been and but or so in on at to of for with from by my your his her its their our this that these those i you he she it we they very not can do does did there here what who where when why how which').split(/\s+/);
function gsContentSet(line) {
  const out = {};
  String(line).toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).forEach((w) => { if (w && GS_STOP.indexOf(w) < 0) out[w] = 1; });
  return out;
}
/* تماسك: كل جملة لازم تشترك في كلمة مع اللي قبلها */
function gsCohesion(lines) {
  if (lines.length < 2) return 0;
  const PRON = /^(he|she|it|they|this|that|these|those|his|her|their|its)\b/i;
  let links = 0;
  for (let i = 1; i < lines.length; i++) {
    const cur = gsContentSet(lines[i]);
    let shared = false;
    for (let j = 0; j < i; j++) {
      const prev = gsContentSet(lines[j]);
      Object.keys(cur).forEach((w) => { if (prev[w]) shared = true; });
    }
    if (shared || PRON.test(String(lines[i]).trim())) links++;
  }
  return links / (lines.length - 1);
}
/* فحص الاستبدال: حط الإجابة الصح في أول السؤال واقرا الجملة */
function gsSubCheck(q) {
  const qt = String(q.q || '').trim();
  const ans = String(q.opts[q.a] || '').trim();
  if (!/^(who|what|where|when|why|how|which|is|are|am|can|will)\b/i.test(qt)) return { ok: false, why: 'q-form' };
  /* أسئلة do/does/did: الاستبدال بيتبني بترتيب الجملة الصح (فاعل + فعل + الإجابة) */
  const dm = qt.match(/^(what|who|where|when|which)\s+(does|do|did)\s+([A-Za-z]+)\s+([A-Za-z]+)\s*\??$/i);
  if (dm) {
    const subj = dm[3], verb = dm[4].toLowerCase();
    const v2 = dm[2].toLowerCase() === 'does' ? ai3rd(verb) : (/did/i.test(dm[2]) ? (/e$/.test(verb) ? verb + 'd' : verb + 'ed') : verb);
    const sent = subj.charAt(0).toUpperCase() + subj.slice(1) + ' ' + v2 + ' ' + ans.replace(/^\.+/, '') + '.';
    const rr = aiRulesFix(sent);
    if (!rr.ok) return { ok: false, why: 'sub-do:' + sent };
    return { ok: true, sub: sent };
  }
  if (/\b(do|does|did)\b/i.test(qt)) return { ok: false, why: 'do-support-shape' };
  if (/^(he|she|it|they|we|i|you|him|her|them)$/i.test(ans)) return { ok: false, why: 'pronoun-answer' };
  if (!ans || ans.length > 24) return { ok: false, why: 'answer-len' };
  let rest = qt.replace(/\?+$/, '').replace(/^(who|what|where|when|why|how|which)\s+/i, '');
  const sub = (ans + ' ' + rest).replace(/\s+/g, ' ').trim();
  const sent = sub.charAt(0).toUpperCase() + sub.slice(1) + '.';
  const r = aiRulesFix(sent);
  if (!r.ok) return { ok: false, why: 'sub-grammar:' + (r.items || []).join(',') + ':' + sent };
  if (!/[A-Za-z]{3,}/.test(rest)) return { ok: false, why: 'q-empty' };
  return { ok: true, sub: sent };
}

/* بوابة التحقق: بترجع {ok, why} */
function gsCheck(story) {
  if (!story || typeof story !== 'object') return { ok: false, why: 'no-json' };
  const lines = Array.isArray(story.lines) ? story.lines.filter((l) => String(l || '').trim()) : [];
  if (lines.length < 4 || lines.length > 8) return { ok: false, why: 'lines-count' };
  const set = gsVocab();
  for (let i = 0; i < lines.length; i++) {
    const s = String(lines[i]).trim();
    if (!/^[A-Za-z0-9 ,.!?'"\-]+$/.test(s)) return { ok: false, why: 'chars:' + i };
    const words = s.split(/\s+/).filter(Boolean);
    if (words.length < 3 || words.length > 12) return { ok: false, why: 'len:' + i };
    const bad = words.filter((w) => !gsTokOk(w, set));
    if (bad.length) return { ok: false, why: 'vocab:' + bad.slice(0, 3).join('/') };
    const r = aiRulesFix(s);
    if (!r.ok) return { ok: false, why: 'grammar:' + (r.items || []).join(',') + ':' + i };
  }
  if (lines.some((l) => /^(hello|hi|hey|goodbye|bye|thank you|thanks|happy birthday)\b/i.test(String(l).trim()))) return { ok: false, why: 'greeting-line' };
  const coh = gsCohesion(lines);
  if (coh < 0.5) return { ok: false, why: 'cohesion:' + Math.round(coh * 100) + '%' };
  /* لازم حاجة تحصل: جملة فيها فعل حدث مش مجرد وصف */
  const hasEvent = lines.some((l) => String(l).toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).some((w) => GS_ACTION.indexOf(w) > -1));
  if (!hasEvent) return { ok: false, why: 'no-event' };
  /* سقف A1: كلمات متقدمة مرفوضة */
  for (let i = 0; i < lines.length; i++) {
    const adv = String(lines[i]).toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter((w) => GS_ADVANCED.indexOf(w) > -1);
    if (adv.length) return { ok: false, why: 'above-level:' + adv[0] };
  }
  const qs = Array.isArray(story.questions) ? story.questions : [];
  for (const q of qs) {
    if (!q || !q.q || !Array.isArray(q.opts) || q.opts.length < 3) return { ok: false, why: 'q-shape' };
    if (typeof q.a !== 'number' || q.a < 0 || q.a >= q.opts.length) return { ok: false, why: 'q-answer' };
    if (!/^[A-Za-z0-9 ,.!?'"\-]+$/.test(String(q.q))) return { ok: false, why: 'q-chars' };
    const sub = gsSubCheck(q);
    if (!sub.ok) return { ok: false, why: 'sub:' + sub.why };
    /* who/what لازم يطابقوا نوع الإجابة */
    const ansW = String(q.opts[q.a] || '').toLowerCase().replace(/[^a-z ]/g, '').trim();
    const isPerson = GS_PEOPLE.indexOf(ansW) > -1 || GS_PEOPLE.some((p) => ansW.split(' ').indexOf(p) > -1);
    const qw = (String(q.q).match(/^(who|what)\b/i) || [''])[0].toLowerCase();
    if (qw === 'what' && isPerson) return { ok: false, why: 'what-for-person' };
    if (qw === 'who' && !isPerson) return { ok: false, why: 'who-for-thing' };
  }
  return { ok: true, why: 'ok' };
}
function gsKey() {
  let n = 0;
  try { n = passedCount(); } catch (e) {}
  return 'a1story:v1:' + String(n) + ':' + String(gsVocabList(40).length);
}
function gsCached() {
  try { const raw = localStorage.getItem(gsKey()); if (!raw) return null; const o = JSON.parse(raw); return o && o.lines ? o : null; } catch (e) { return null; }
}
function gsSave(story) {
  try { localStorage.setItem(gsKey(), JSON.stringify({ title: story.title || '', lines: story.lines, questions: story.questions || [], at: Date.now() })); } catch (e) {}
}
function gsFallback() {
  return { title: 'My day', lines: ['My name is Ali.', 'I am a student.', 'I go to school every day.', 'I like English.', 'My friend is happy.'], questions: [{ q: 'Who is a student?', opts: ['Ali', 'Sara', 'Omar'], a: 0 }], fixed: true };
}
function gsFallbackOld() {
  try {
    if (typeof STORY !== 'undefined' && STORY && STORY.length) {
      const ep = STORY[Math.min(STORY.length - 1, 0)];
      const txt = (ep.lines || ep.text || ep.body || '').toString();
      const arr = Array.isArray(ep.lines) ? ep.lines : String(txt).split(/(?<=[.!?])\s+/).filter(Boolean);
      if (arr.length >= 3) return { title: ep.title || 'قصة', lines: arr.slice(0, 6), questions: ep.qs || ep.questions || [], fixed: true };
    }
  } catch (e) {}
  return { title: 'My day', lines: ['I am a student.', 'I go to school every day.', 'I like English.', 'My friend is happy.', 'We play football.'], questions: [], fixed: true };
}
let GST = null;
function gsPlan() {
  const plans = [
    { t: 'a student at school', w: ['student', 'school', 'friend', 'happy', 'book'] },
    { t: 'a girl and her family at home', w: ['family', 'mother', 'house', 'happy', 'tea'] },
    { t: 'a man going to work', w: ['work', 'morning', 'bus', 'home', 'tired'] }
  ];
  let i = 0;
  try { i = Math.floor(Date.now() / 864e5) % plans.length; } catch (e) {}
  return plans[i];
}
function gsPrompt(bad) {
  const words = gsVocabList(40).join(', ');
  const plan = gsPlan();
  return 'Write ONE very short A1 English story about ' + plan.t + '. Use at least four of these words: ' + plan.w.join(', ') + '.\nUse ONLY these words (plus: a, an, the, is, are, am, and, in, on, at, to, my, he, she, it, they, we, you, I, very, not, can): ' + words +
    (bad && bad.length ? '\nDo NOT use these words at all: ' + bad.join(', ') + '.' : '') +
    '\nIt must be ONE small story about ONE person: who he is, where he is, what happens, and what changes at the end. The sentences must connect to each other (same person, same place, time order).' +
    '\nIf you need a person, use only one of these names: Ali, Sara, Omar, Mona, Tom, Anna.' +
    '\nEvery question asks about ONE subject taken word-for-word from the story: if that subject is a person the question must start with "Who", and if it is a thing it must start with "What". Never "What" for a person, never "Who" for a thing, and the correct answer must be that exact word. Use very simple A1 words only: no words like understand, meaning, however, actually.' +
    '\nAt least one sentence must be something happening (someone reads, goes, gives, plays...), not only descriptions.' +
    '\nRules: 5 sentences, each 4 to 8 words, present simple only, capital letter and full stop in every sentence. No greetings, no "thank you", no "happy birthday", no "goodbye".' +
    '\nThen 2 questions about the story, using is/are or who/what + is only (never do/does/did). Each question must read as a real question and its correct answer must make a full correct sentence when you put it at the start of the question. Never use he/she/it/they/we/I as an answer.' +
    '\nReply ONLY with JSON: {"title":"3 words","lines":["sentence","sentence","sentence","sentence","sentence"],"questions":[{"q":"...","opts":["a","b","c"],"a":0}]}';
}
function gsStart(force) {
  const cached = force ? null : gsCached();
  if (cached) { GST = { story: cached, state: 'ok', cached: true }; if (!route || route.name !== 'genstory') go('genstory'); return; }
  GST = { story: null, state: 'busy', tries: 0 };
  if (!route || route.name !== 'genstory') go('genstory');
  gsTry(0);
}
function gsTry(n, bad) {
  const prompt = gsPrompt(bad);
  aiQueue(() => aiCall([{ role: 'system', content: 'You write extremely simple A1 English for beginners. Reply with JSON only.' }, { role: 'user', content: prompt }], { timeout: 15000 }), 1)
    .then((raw) => {
      const j = aiParseJson(raw);
      const chk = gsCheck(j);
      if (chk.ok) {
        const st = { title: String(j.title || '').slice(0, 60), lines: j.lines.map((l) => String(l).trim()), questions: (j.questions || []).slice(0, 2) };
        gsSave(st);
        GST = { story: st, state: 'ok', thin: gsVocabList(40).length < 20 };
        render();
        return;
      }
      const m = /^vocab:(.+)$/.exec(String(chk.why || ''));
      const bad2 = m ? m[1].split('/').filter(Boolean) : (bad || []);
      if (n < 2) { gsTry(n + 1, bad2); return; }
      GST = { story: gsFallback(), state: 'ok', fallback: true };
      render();
    })
    .catch(() => {
      if (n < 2) { gsTry(n + 1, bad); return; }
      GS = { story: gsFallback(), state: 'ok', fallback: true };
      render();
    });
}
function screenGenStory() {
  const head = `<div class="between" style="margin-bottom:6px"><button class="backbtn" data-skgo="read">${ico('chev', 15)} القراءة</button><span class="kbd">قصة على مستواك</span></div>`;
  if (!GST || GST.state === 'busy') {
    return `<div class="screen">${head}
      <div class="card" style="padding:20px;margin-top:8px;text-align:center">
        <span class="wico" style="width:52px;height:52px;margin:0 auto">${ico('book', 24)}</span>
        <p class="h1" style="font-size:18px;margin-top:10px">بكتبلك قصة جديدة</p>
        <p class="sub" style="margin-top:6px">من الكلمات اللي اتعلمتها انت. ثانية واحدة…</p>
      </div></div>`;
  }
  const st = GST.story;
  return `<div class="screen">${head}
    <div class="card" style="padding:16px;margin-top:8px">
      <b style="font-size:15px">${bdi(st.title || 'قصة')}</b>
      <p class="storytx" dir="ltr" style="margin-top:10px">${st.lines.map((l) => tapText(l, [])).join(' ')}</p>
      ${GST.fallback ? `<p class="kbd" style="margin-top:8px">قصة من المكتبة (النسخة المولّدة مش متاحة دلوقتي).</p>` : ''}
      ${GST.thin ? `<p class="kbd" style="margin-top:8px">القصة دي مبنية على كلمات أول ٣ وحدات — كل ما تخلص وحدات أكتر، القصص تبقى أغنى.</p>` : ''}
      ${GST.cached ? `<p class="kbd" style="margin-top:8px">محفوظة على جهازك — بتفتح أوفلاين.</p>` : ''}
    </div>
    ${(st.questions || []).map((q, qi) => {
      const ansMap = GST.ans || {};
      const pick = (ansMap[qi] === undefined || ansMap[qi] === null) ? null : +ansMap[qi];
      const answered = pick !== null;
      const right = answered && pick === q.a;
      return `<div class="card" style="padding:14px;margin-top:10px">
      <b style="font-size:13.5px" dir="ltr">${String(q.q || '').replace(/[<>&]/g, '')}</b>
      <div class="opts" style="margin-top:8px">${(q.opts || []).map((o, oi) => {
        const cls = answered ? (oi === q.a ? 'ok' : oi === pick ? 'bad' : '') : '';
        return `<button class="opt ${cls}" data-gsopt="${qi}:${oi}" dir="auto" ${answered ? 'disabled' : ''}>${String(o).replace(/[<>&]/g, '')}</button>`;
      }).join('')}</div>
      ${answered ? `<div class="fb ${right ? 'ok' : 'bad'}"><b>${right ? 'صح ✓' : 'غلط'}</b>${right ? '' : `<span class="fbline">${bdi('الصح: ' + String((q.opts || [])[q.a] || ''), true)}</span>`}</div>` : ''}
    </div>`;
    }).join('')}
    ${(st.questions || []).length && (st.questions || []).every((q, qi) => GST.ans && GST.ans[qi] !== undefined) ? `<div class="fb ok" style="margin-top:10px"><b>خلصت أسئلة القصة ✓</b></div>` : ''}
    <button class="btn ghost full" style="margin-top:10px;padding:12px" data-gsnew="1">قصة تانية</button>
  </div>`;
}
/* ================= مدرّب الإعدادات: بيحوّل كلامه لتغييرات حقيقية ================= */
/* ٣ مستويات، والشاشة بتقول دايماً هو في أنهي واحد:
   ١) إعدادات بتتطبق فورًا وبتتحفظ (شغالة أوفلاين بمُحلّل قواعد).
   ٢) حاجات بيعملها المدرّب في اللحظة (قصة جديدة / موضوع محادثة / شرح قاعدة).
   ٣) حاجات محتاجة المنصة نفسها تتغير — بتتسجل في «مطلوبات» ومش بنقول «تم». */

const SC_SECTIONS = { story: 'القصص', dict: 'الإملاء', talk: 'المحادثة', ask: 'اسأل أي حاجة' };
const SC_SKILLS = { word: 'المفردات', grammar: 'القواعد', listen: 'الاستماع', read: 'القراءة', write: 'الكتابة', pron: 'النطق', speak: 'التحدث' };
const SC_CAPS = {
  has: ['دروس في ٧ مهارات (٢٧٠ درس)', 'تصحيح إنتاجك بالقواعد + شرح من المدرّب', 'محادثة حرّة مع المدرّب', 'قصص قراءة مولّدة على مستواك', 'مراجعة متباعدة مرتبة بأخطائك', 'دفتر أخطاء', 'تقدم ومستويات', 'شغل أوفلاين كامل'],
  missing: ['مزامنة بين الأجهزة (مرفوض من صاحب المنصة)', 'حساب مستخدم', 'امتحانات شهادة معتمدة', 'صور داخل الدروس']
};
function scState() { if (!S.sc) S.sc = { wants: [] }; if (!S.sc.wants) S.sc.wants = []; return S.sc; }
function scSettings() {
  return {
    goal: S.goal, review: (S.revN || 20), session: plan().min, focus: S.focus || null, topic: S.talkTopic || null,
    off: Object.keys(S.off || {}).filter((k) => S.off[k])
  };
}
function scLine(t) { return { t: String(t || ''), at: Date.now() }; }
let SC = { msgs: [], busy: false };

/* ---- المستوى الأول: مُحلّل قواعد أوفلاين ---- */
function scNorm(t) { return String(t || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/\s+/g, ' ').trim(); }
function scParse(text) {
  const t = scNorm(text);
  if (!t) return null;
  const has = (re) => re.test(t);
  const num = (t.match(/[0-9٠-٩]+/) || [''])[0];
  const toN = (x) => x ? Number(String(x).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) : null;
  if (has(/انت شغال|بتعمل ايه|بتعمل إيه|المنصة دي فيها ايه|المنصة فيها ايه|امكانيات|إمكانيات/)) return { action: 'capability' };
  if (has(/قصة/) && has(/جديد|جديدة|تانية|اعمل|اعملي|ولد/)) return { action: 'story_new' };
  if (has(/موضوع/) && has(/غير|بدل|جديد/)) {
    let m = t.replace(/^.*?موضوع\s*/, '').replace(/^(المحادثة|محادثة|يكون|عن|الي|إلى)\s*/g, '').trim();
    return { action: 'talk_topic', value: (m || 'موضوع جديد').slice(0, 40) };
  }
  if (has(/ركز|اهتم|أركز|خصص/) ) {
    for (const k in SC_SKILLS) if (t.indexOf(SC_SKILLS[k]) > -1) return { action: 'focus_skill', value: k };
    if (has(/بلاش تركيز|شيل التركيز|الكل/)) return { action: 'focus_skill', value: null };
  }
  for (const k in SC_SECTIONS) {
    if (t.indexOf(SC_SECTIONS[k]) > -1 || (k === 'talk' && has(/محادث/)) || (k === 'story' && has(/قصص|قصة/)) || (k === 'dict' && has(/املاء|إملاء/))) {
      if (has(/قفل|اقفل|أقفل|شيل|اخفي|أخفي|بلاش/)) return { action: 'section_off', value: k };
      if (has(/شغل|شغّل|فتح|أفتح|ظهر|أظهر/)) return { action: 'section_on', value: k };
    }
  }
  if (has(/مراجع/)) {
    const n = toN(num);
    if (n) return { action: 'review_set', value: n };
    if (has(/قلل|أقل|خفف/)) return { action: 'review_set', value: Math.max(5, (S.revN || 20) - 5) };
    if (has(/زود|أكتر|اكتر|ارفع/)) return { action: 'review_set', value: Math.min(30, (S.revN || 20) + 5) };
  }
  if (has(/دقيق|وقت|جلسة/)) {
    const n = toN(num);
    if (n !== null && [0, 10, 20, 30].indexOf(n) > -1) return { action: 'session_min', value: n };
    if (has(/قلل|أقل|خفف/)) return { action: 'session_min', value: Math.max(0, plan().min === 30 ? 20 : plan().min === 20 ? 10 : 0) };
    if (has(/زود|أكتر|اكتر|ارفع/)) return { action: 'session_min', value: Math.min(30, plan().min === 0 ? 10 : plan().min + 10) };
  }
  if (has(/كلم|كلمات|مفردات|هدف/)) {
    const n = toN(num);
    if (n) return { action: 'goal_set', value: Math.max(5, Math.min(60, n)) };
    if (has(/قلل|أقل|خفف/)) return { action: 'goal_set', value: Math.max(5, S.goal - 5) };
    if (has(/زود|أكتر|اكتر|ارفع/)) return { action: 'goal_set', value: Math.min(60, S.goal + 5) };
  }
  return null;
}

/* ---- تنفيذ: بيرجع نص تأكيد فيه الأرقام الحقيقية ---- */
function scApply(it) {
  const before = scSettings();
  if (!it || !it.action) return null;
  switch (it.action) {
    case 'goal_set': {
      const v = Math.max(5, Math.min(60, +it.value || S.goal));
      S.goal = v; save();
      return { tier: 1, say: 'تمام — الهدف اليومي بقى ' + cnt(v, 'word') + ' جديدة (كان ' + fmt(before.goal) + '). هتلاقيه في الإعدادات والرئيسية.' };
    }
    case 'review_set': {
      const v = Math.max(5, Math.min(30, +it.value || 20));
      S.revN = v; save();
      return { tier: 1, say: 'تمام — المراجعة اليومية بقت ' + cnt(v, 'word') + ' (كانت ' + fmt(before.review) + ').' };
    }
    case 'session_min': {
      const v = [0, 10, 20, 30].indexOf(+it.value) > -1 ? +it.value : plan().min;
      plan().min = v; save();
      return { tier: 1, say: 'تمام — طول الجلسة بقى ' + (v === 0 ? 'الجلسة كاملة' : fmt(v) + ' دقيقة') + ' (كان ' + (before.session === 0 ? 'كاملة' : fmt(before.session) + ' دقيقة') + ').' };
    }
    case 'focus_skill': {
      S.focus = it.value || null; save();
      return { tier: 1, say: it.value ? ('تمام — ركّزت على ' + SC_SKILLS[it.value] + '. الرئيسية هتقترح منه الأول.') : 'تمام — شلت التركيز، الرئيسية هتختار لوحدها تاني.' };
    }
    case 'talk_topic': {
      S.talkTopic = String(it.value || '').slice(0, 40); save();
      return { tier: 1, say: 'تمام — موضوع المحادثة بقى «' + S.talkTopic + '». هتلاقيه أول موضوع في المحادثة.' };
    }
    case 'section_off':
    case 'section_on': {
      if (!S.off) S.off = {};
      S.off[it.value] = it.action === 'section_off';
      save();
      return { tier: 1, say: 'تمام — ' + SC_SECTIONS[it.value] + (it.action === 'section_off' ? ' اتقفلت.' : ' اتفتحت.') };
    }
    case 'story_new': {
      gsStart(true);
      return { tier: 2, say: 'بكتبلك قصة جديدة على مستواك دلوقتي — هتلاقيها في صفحة القراءة.' };
    }
    case 'capability': {
      return { tier: 2, say: 'شغال على المنصة دي: ' + SC_CAPS.has.join(' · ') + '. ولسه ناقص: ' + SC_CAPS.missing.join(' · ') + '.' };
    }
    case 'unsupported': {
      const w = scState();
      const txt = String(it.value || '').slice(0, 120);
      if (txt && w.wants.indexOf(txt) < 0) w.wants.push(txt);
      save();
      return { tier: 3, say: 'ده محتاج تغيير في المنصة نفسها، وأنا مش بقدر أعدّل كود التطبيق من جوه. سجلته في «مطلوبات» جوه الإعدادات، ومش هقولك تم وأنا معمولتهاش.' };
    }
    default: return null;
  }
}

/* ---- المستوى الثاني: الموديل بيحوّل جملته لإعداد من قائمة مسموحة ---- */
function scActionsDoc() {
  return 'goal_set (5..60 step 5) | review_set (5..30) | session_min (0,10,20,30) | focus_skill (word,grammar,listen,read,write,pron,speak,null) | talk_topic (short text) | section_off/section_on (story,dict,talk,ask) | story_new | capability | unsupported';
}
function scSend(text) {
  const t = String(text || '').trim();
  if (!t) return;
  SC.msgs.push({ who: 'me', t: t });
  const local = scParse(t);
  if (local) {
    const r = scApply(local);
    if (r) { SC.msgs.push({ who: 'coach', t: r.say, tier: r.tier }); render(); return; }
  }
  if (!aiOnline()) {
    const w = scState(); w.wants.push(t.slice(0, 120)); save();
    SC.msgs.push({ who: 'coach', t: 'مفيش نت دلوقتي، فمش هخمن. سجلت طلبك في «مطلوبات» وهتلاقيه في الإعدادات.', tier: 3 });
    render(); return;
  }
  SC.busy = true; render();
  const msg = 'User request in Egyptian Arabic about his study app: "' + t.slice(0, 200) + '"\nPick ONE action from this list: ' + scActionsDoc() +
    '\nIf it is not in the list, use unsupported with value = the request text.\nReply ONLY JSON: {"action":"...","value":...,"say":"سطر قصير بالعامية يقول عملت ايه بالأرقام"}';
  aiQueue(() => aiCall([{ role: 'system', content: AI_SYS + ' You map a request to one action from a fixed list. Never invent actions.' }, { role: 'user', content: msg }], { timeout: 12000 }), 1)
    .then((raw) => {
      const j = aiParseJson(raw) || {};
      const allowed = ['goal_set', 'review_set', 'session_min', 'focus_skill', 'talk_topic', 'section_off', 'section_on', 'story_new', 'capability', 'unsupported'];
      const act = allowed.indexOf(String(j.action)) > -1 ? String(j.action) : 'unsupported';
      const r = scApply({ action: act, value: j.value });
      SC.busy = false;
      if (r) SC.msgs.push({ who: 'coach', t: r.say, tier: r.tier });
      else SC.msgs.push({ who: 'coach', t: 'مش فاهم الطلب ده كإعداد. اكتبه بشكل تاني أو قوله لصاحب المنصة.', tier: 3 });
      render();
    })
    .catch(() => {
      SC.busy = false;
      SC.msgs.push({ who: 'coach', t: 'المدرّب مش متاح دلوقتي. الإعدادات اليدوية تحت شغالة عادي.', tier: 1 });
      render();
    });
}

function scCoachCard() {
  const st = scSettings();
  const w = scState();
  const tierName = { 1: 'إعداد اتطبق', 2: 'عملته دلوقتي', 3: 'محتاج تعديل في المنصة' };
  return `<div class="card" style="padding:16px;margin-top:14px;border-color:rgba(139,124,255,.35);background:linear-gradient(160deg,rgba(139,124,255,.10),rgba(45,225,168,.05))">
    <div class="between"><b style="font-size:13.5px">كلّم المدرّب</b><span class="kbd">بيغيّر الإعدادات فعليًا</span></div>
    <p class="sub" style="margin-top:6px">قول زي ما تحب: «قلّل الكلمات اليومية» · «خلّي المراجعة ١٠» · «ركّز على القواعد» · «غيّر موضوع المحادثة للمدرسة» · «إنت شغال على إيه في المنصة دي؟»</p>
    <div style="margin-top:10px">
      ${SC.msgs.slice(-6).map((m) => `<div class="talkbub ${m.who === 'me' ? 'me' : 'them'}" style="max-width:100%;margin-bottom:6px">
        ${m.tier ? `<span class="kbd" style="font-size:10.5px">${tierName[m.tier]}</span>` : ''}
        <p style="margin:0;font-size:13px;line-height:1.7">${bdi(m.t)}</p></div>`).join('')}
      ${SC.busy ? `<p class="kbd">بفكر…</p>` : ''}
    </div>
    <div class="talkbar" style="margin-top:10px">
      <input id="scIn" class="dictin" dir="auto" placeholder="اكتب طلبك…">
      <button class="btn primary" data-scsend="1" style="padding:14px 18px">${ico('chev', 16)}</button>
    </div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
      <button class="btn ghost" style="padding:9px 12px;font-size:12px" data-scquick="قلّل الكلمات اليومية">قلّل الكلمات</button>
      <button class="btn ghost" style="padding:9px 12px;font-size:12px" data-scquick="زود الكلمات اليومية">زود الكلمات</button>
      <button class="btn ghost" style="padding:9px 12px;font-size:12px" data-scquick="إنت شغال على إيه في المنصة دي؟">إنت شغال على إيه؟</button>
    </div>
    <div class="kbd" style="margin-top:12px;line-height:1.9">القيم الحالية: هدف ${cnt(st.goal, 'word')} · مراجعة ${fmt(st.review)} · جلسة ${st.session === 0 ? 'كاملة' : fmt(st.session) + ' د'} · تركيز ${st.focus ? SC_SKILLS[st.focus] : 'تلقائي'} · موضوع ${st.topic ? '«' + st.topic + '»' : 'تلقائي'}${st.off.length ? ' · مقفول: ' + st.off.map((k) => SC_SECTIONS[k]).join('، ') : ''}</div>
    ${w.wants.length ? `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line)"><b style="font-size:12.5px">مطلوبات (محتاجة تعديل في المنصة)</b>
      <ul style="margin:6px 0 0;padding-inline-start:18px">${w.wants.map((x) => `<li class="kbd" style="font-size:11.5px;line-height:1.8">${String(x).replace(/[<>&]/g, '')}</li>`).join('')}</ul></div>` : ''}
  </div>`;
}
/* ================= شرح المدرّب جوه صفحات المهارات ================= */
/* بيجاوب على سؤاله عن الدرس اللي هو فيه، مربوط بنص الدرس. الكاش على الجهاز، والشرح المكتوب بديل. */
let AEX = {};
function aexKey(k) { return 'aex:' + k; }
function aexCtxKey(key, q) { return 'a1ex:' + key + ':' + String(q).toLowerCase().slice(0, 60); }
function aiExplainBox(key, lessonLine, written) {
  const st = AEX[key] || null;
  return `<div class="card" style="padding:14px;margin-top:12px;border-color:rgba(139,124,255,.35);background:linear-gradient(160deg,rgba(139,124,255,.08),rgba(45,225,168,.04))">
    <div class="between"><b style="font-size:13px">اسأل المدرّب عن الدرس ده</b><span class="kbd">شرح على مقاسك</span></div>
    <p class="sub" style="margin-top:5px">مثال: «ليه بنزود s هنا؟» · «إيه الفرق بين ده واللي فات؟»</p>
    <div class="talkbar" style="margin-top:9px">
      <input id="aexIn" class="dictin" dir="auto" placeholder="اكتب سؤالك…">
      <button class="btn primary" data-aexsend="1" style="padding:14px 18px">${ico('chev', 16)}</button>
    </div>
    ${st && st.busy ? `<p class="kbd" style="margin-top:8px">بفكر…</p>` : ''}
    ${st && st.a ? `<div class="fb" style="margin-top:9px;background:var(--surface2);border:1px solid var(--line);color:var(--ink)"><b style="font-size:12px">${st.cached ? 'من الكاش' : 'الجواب'}</b><span class="fbline" style="line-height:1.9">${bdi(st.a)}</span></div>` : ''}
    ${st && st.fallback && written ? `<p class="kbd" style="margin-top:8px;line-height:1.85">${bdi(written)}</p>` : ''}
  </div>`;
}
function aiExplainAsk(key, lessonLine, written, q) {
  const t = String(q || '').trim().slice(0, 200);
  if (!t) return;
  AEX[key] = { busy: true, a: null, q: t };
  render();
  let cached = null;
  try { cached = localStorage.getItem(aexCtxKey(key, t)); } catch (e) {}
  if (cached) { AEX[key] = { a: cached, busy: false, cached: true, q: t }; render(); return; }
  if (!aiOnline()) { AEX[key] = { a: written || 'الشرح المكتوب فوق هو المرجع.', busy: false, fallback: true, q: t }; render(); return; }
  const msg = 'Lesson: ' + lessonLine + '\nWritten explanation: ' + String(written || '').slice(0, 500) +
    '\nStudent question: ' + t + '\nAnswer in short Egyptian colloquial Arabic, max 45 words. English only for example words, inside quotes. Do not add a rule that is not in this lesson.';
  aiQueue(() => aiCall([{ role: 'system', content: AI_SYS }, { role: 'user', content: msg }], { timeout: 14000 }), 1)
    .then((raw) => {
      const clean = String(raw || '').replace(/```/g, '').trim().replace(/\s+/g, ' ').slice(0, 320);
      if (aiArOk(clean, 12)) {
        try { localStorage.setItem(aexCtxKey(key, t), clean); } catch (e) {}
        AEX[key] = { a: clean, busy: false, q: t };
      } else {
        AEX[key] = { a: written || 'مش قادر أشرحها بشكل موثوق دلوقتي — الشرح المكتوب فوق.', busy: false, fallback: true, q: t };
      }
      render();
    })
    .catch(() => { AEX[key] = { a: written || 'المدرّب مش متاح دلوقتي — الشرح المكتوب فوق.', busy: false, fallback: true, q: t }; render(); });
}
/* ================= شرح خطأ من دفتر الأخطاء + ملخص الأسبوع ================= */
/* القاعدة من محرّك القواعد، الصياغة من الموديل، والشرح المكتوب بديل دايمًا. */
let BEX = {};
function bookSentence(id) {
  const e = (S.mistakes && S.mistakes[id]) || {};
  return e.s || '';
}
function bookWritten(w) {
  const parts = [];
  parts.push('«' + w.en + '» معناها «' + w.ar + '»');
  if (w.pr) parts.push('النطق: ' + w.pr);
  const sent = bookSentence(w.id);
  if (sent) parts.push('اللي جابه هنا: ' + sent);
  return parts.join(' · ');
}
function bookExplain(id) {
  const w = BYID[id];
  if (!w) return;
  const sent = bookSentence(id);
  BEX[id] = { busy: true, a: null };
  render();
  let cached = null;
  try { cached = localStorage.getItem('a1bx:' + id); } catch (e) {}
  if (cached) { BEX[id] = { a: cached, busy: false }; render(); return; }
  const written = bookWritten(w);
  if (!aiOnline()) { BEX[id] = { a: written, busy: false, fallback: true }; render(); return; }
  /* القاعدة من المحرك: لو فيه جملة اتغلط فيها، نشوف القاعدة اللي اشتغلت عليها */
  const rule = sent ? aiRulesFix(sent) : null;
  const ruleLine = rule && rule.items && rule.items.length ? rule.why : '';
  const msg = 'Word: ' + w.en + ' (' + w.ar + ')' + (w.pr ? ' pronunciation ' + w.pr : '') +
    (sent ? '\nHe got this wrong: ' + sent : '') + (ruleLine ? '\nRule (fixed): ' + ruleLine : '') +
    '\nWrite ONE short Egyptian Arabic line helping him remember this word' + (ruleLine ? ', keeping that rule as given' : '') + '. Max 30 words.';
  aiQueue(() => aiCall([{ role: 'system', content: AI_SYS + ' You only explain one word; never add a grammar rule that was not given.' }, { role: 'user', content: msg }], { timeout: 12000 }), 1)
    .then((raw) => {
      const clean = String(raw || '').replace(/```/g, '').trim().replace(/\s+/g, ' ').slice(0, 260);
      if (aiArOk(clean, 6) && (!ruleLine || aiRephraseOk(clean, (rule.items || [])[0] || 'x'))) {
        try { localStorage.setItem('a1bx:' + id, clean); } catch (e) {}
        BEX[id] = { a: clean, busy: false };
      } else { BEX[id] = { a: written, busy: false, fallback: true }; }
      render();
    })
    .catch(() => { BEX[id] = { a: written, busy: false, fallback: true }; render(); });
}
function bookExplainHtml(w) {
  const st = BEX[w.id];
  if (!st) return '';
  if (st.busy) return `<div class="kbd" style="margin-top:6px">بفكر…</div>`;
  return `<div class="fb" style="margin-top:6px;background:var(--surface2);border:1px solid var(--line);color:var(--ink)"><span class="fbline" style="line-height:1.85">${bdi(st.a)}</span></div>`;
}

/* ---- ملخص الأسبوع: من أرقامه هو، من غير أي مدح مش مدعوم ---- */
const qWord = (n) => (n >= 3 && n <= 10) ? 'أسئلة' : 'سؤال';
function weekStats() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = d.toISOString().slice(0, 10);
    days.push({ k: k, n: (S.days && S.days[k]) || 0 });
  }
  const total = days.reduce((a, b) => a + b.n, 0);
  const active = days.filter((d) => d.n > 0).length;
  const best = days.slice().sort((a, b) => b.n - a.n)[0];
  let weak = null, strong = null;
  try {
    Object.keys(SKMETA).forEach((k) => {
      const st = (S.sk && S.sk[k]) || {};
      if (!st.n || st.n < 3) return;
      const acc = Math.round(((st.ok || 0) / st.n) * 100);
      if (!weak || acc < weak.acc) weak = { k: k, acc: acc, n: st.n };
      if (!strong || acc > strong.acc) strong = { k: k, acc: acc, n: st.n };
    });
  } catch (e) {}
  return { days: days, total: total, active: active, best: best, weak: weak, strong: strong, mis: bookCount(), due: (typeof homeDueN === 'function' ? homeDueN() : 0) };
}
function weekSummary() {
  const s = weekStats();
  const lines = [];
  if (!s.total && !Object.keys(S.words || {}).length) return { empty: true, lines: ['لسه مفيش أرقام الأسبوع ده. أول جلسة صغيرة وهتبدأ أرقامك تظهر هنا.'] };
  const dayWord = cnt(s.active, 'day');
  lines.push('الأسبوع ده: ' + cnt(s.total, 'word') + ' في ' + dayWord + ' من ٧' + (s.best && s.best.n ? ' · أكتر يوم ' + fmt(s.best.n) : '') + '.');
  if (s.strong && s.strong.acc >= 60) lines.push('أحسن حاجة عندك ' + SKMETA[s.strong.k].name + ' (' + fmt(s.strong.acc) + '٪ صح في ' + cnt(s.strong.n, 'q') + ').');
  if (s.weak && s.weak.acc < 70) lines.push('اللي محتاج شغل: ' + SKMETA[s.weak.k].name + ' (' + fmt(s.weak.acc) + '٪ في ' + cnt(s.weak.n, 'q') + ').');
  else if (!s.weak) lines.push('لسه مفيش مهارة اتمرنت عليها ٣ مرات على الأقل، فمش هحكم على حاجة.');
  if (s.mis) lines.push('في دفتر الأخطاء ' + cnt(s.mis, 'word') + '.');
  /* خطوة واحدة للأسبوع الجاي، من الأرقام */
  let action;
  if (s.weak && s.weak.acc < 70) action = 'الأسبوع الجاي: درس ' + SKMETA[s.weak.k].name + ' كل يوم لمدة ٣ أيام.';
  else if (s.mis >= 3) action = 'الأسبوع الجاي: نضّف دفتر الأخطاء — ' + cnt(s.mis, 'word') + ' محتاجة مراجعة.';
  else if (s.active < 3) action = 'الأسبوع الجاي: ٣ أيام بس، أي حاجة — الاستمرار أهم من الكمية.';
  else action = 'الأسبوع الجاي: زوّد كلمة واحدة على هدفك اليومي (' + fmt(S.goal) + ' ← ' + fmt(Math.min(60, S.goal + 5)) + ').';
  return { empty: false, lines: lines, action: action };
}
function weekCard() {
  const w = weekSummary();
  return `<div class="card" style="padding:14px;margin-top:12px">
    <div class="between"><b style="font-size:13px">ملخص الأسبوع</b><span class="kbd">من أرقامك</span></div>
    <p class="sub" style="margin-top:6px;line-height:1.9">${w.lines.map((l) => bdi(l)).join('<br>')}</p>
    ${w.action ? `<p class="kbd" style="margin-top:8px;line-height:1.8">${bdi(w.action)}</p>` : ''}
  </div>`;
}
/* ================= خطة الأسبوع اللي بتعيد كتابة نفسها من أرقامه ================= */
/* نفس أرقام ملخص الأسبوع بالحرف (weekStats) — الخطة والملخص ما يختلفوش أبدًا. */

const WP_DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

function wpDate(i) { const d = new Date(); d.setDate(d.getDate() + i); return d; }
function wpKey(i) { return wpDate(i).toISOString().slice(0, 10); }
function wpName(i) { return WP_DAYS[wpDate(i).getDay()]; }
/* سلّم مش درجات: تغيّر صغير في الرقم ما يعيدش كتابة الخطة كل شوية */
function wpBucket(n) { n = n || 0; return n >= 20 ? 20 : n >= 10 ? 10 : n >= 5 ? 5 : n > 0 ? 1 : 0; }

function wpSkillsDone() {
  const o = {};
  try { Object.keys(SKMETA).forEach((k) => { const st = (S.sk && S.sk[k]) || {}; o[k] = st.done || 0; }); } catch (e) {}
  return o;
}
function wpSig(s) {
  return [wpBucket(s.due), wpBucket(s.mis), s.weak ? s.weak.k + ':' + wpBucket(s.weak.acc) : 'x', wpBucket(s.active), wpBucket(s.total)].join('|');
}

/* الاحتياجات مرتّبة بالأهمية: دفتر الأخطاء ← أضعف مهارة ← المستحق النهاردة ← أقل مهارة اتشغلت عليها */
function wpNeeds(s, skDone) {
  const need = [];
  if (s.mis > 0) need.push({ t: 'نضّف دفتر الأخطاء (' + cnt(s.mis, 'word') + ')', go: 'bookrun', why: 'كل كلمة تطلع بعد ٣ إجابات صح' });
  if (s.weak && s.weak.acc < 70) need.push({ sk: s.weak.k, t: 'درس ' + SKMETA[s.weak.k].name, why: 'دقتك فيها ' + fmt(s.weak.acc) + '٪' });
  if (s.due > 0) need.push({ t: 'راجع ' + cnt(Math.min(s.due, 20), 'word'), go: 'review', why: 'مستحقة النهاردة' });
  const order = ['listen', 'read', 'write', 'speak', 'grammar', 'pron', 'word'];
  order.slice().sort((a, b) => (skDone[a] || 0) - (skDone[b] || 0)).slice(0, 3).forEach((k) => {
    if (need.some((x) => x.sk === k)) return;
    need.push({ sk: k, t: 'درس ' + SKMETA[k].name, why: 'أقل مهارة اتشغلت عليها (' + cnt(skDone[k] || 0, 'lesson') + ')' });
  });
  return need;
}

function wpBuild() {
  const s = weekStats();
  const skDone = wpSkillsDone();
  const need = wpNeeds(s, skDone);
  const fallback = { go: 'words', t: 'اتعلم ' + cnt(Math.min(S.goal, 10), 'word') + ' جديدة', why: 'مفيش حاجة متأخرة' };
  const items = [Object.assign({}, need[0] || fallback, { d: 'النهاردة' })];
  for (let i = 1; i <= 6; i++) {
    let it;
    if (i === 4) it = { go: 'genstory', t: 'قصة قصيرة وأسئلتها', why: 'قراءة في سياق حقيقي' };
    else if (i === 6) it = { go: 'review', t: 'مراجعة الأسبوع + الملخص', why: 'نقفل الأسبوع على أرقام' };
    else it = need.length ? need[i % need.length] : fallback;
    items.push(Object.assign({}, it, { d: wpName(i), k: wpKey(i) }));
  }
  return {
    v: 2, sig: wpSig(s), made: todayKey(), items: items,
    base: { day: S.days[todayKey()] || 0, mis: bookCount(), sk: skDone, talk: ((S.sk && S.sk.speak) || {}).n || 0 }
  };
}

/* الخطة بتتكتب من جديد لما: يبقى يوم جديد، أو الأرقام تتغير بجد، أو مفيش خطة */
function wpPlan() {
  const s = weekStats();
  const sig = wpSig(s);
  let p = S.wkplan;
  const newDay = !p || p.v !== 2 || !p.items || p.items.length !== 7 || p.made !== todayKey() || !p.items[0] || p.items[0].d !== 'النهاردة';
  /* لو خلّص مهمة النهاردة، مهمة النهاردة تفضل معروضة بعلامة «خلصت» لحد بكرة — حتى لو الأرقام اتغيرت بسبب إنجازه */
  if (!newDay && !p.ok && p.sig !== sig && wpDoneToday(p)) {
    p.ok = 1; p.sig = sig; S.wkplan = p; save(); return p;
  }
  if (newDay || (!p.ok && p.sig !== sig)) { p = wpBuild(); S.wkplan = p; save(); }
  return p;
}

/* «خلصت» بيتقاس من حالته الحقيقية دلوقتي، مش من علامة محفوظة */
function wpDoneToday(p) {
  const it = (p.items || [])[0], b = p.base || {};
  if (!it) return false;
  if (p.ok) return true;
  const dayN = S.days[todayKey()] || 0;
  if (it.go === 'bookrun') return bookCount() < (b.mis || 0);
  if (it.sk) return ((((S.sk && S.sk[it.sk]) || {}).done) || 0) > (((b.sk && b.sk[it.sk]) || 0));
  if (it.go === 'talk') return ((((S.sk && S.sk.speak) || {}).n) || 0) > (b.talk || 0);
  return dayN > (b.day || 0);
}

function wpWhyLine(s) {
  const bits = [];
  if (s.mis) bits.push(cnt(s.mis, 'word') + ' في دفتر الأخطاء');
  if (s.due) bits.push(cnt(s.due, 'word') + ' مستحقة');
  if (s.weak && s.weak.acc < 70) bits.push('أضعف مهارة ' + SKMETA[s.weak.k].name + ' (' + fmt(s.weak.acc) + '٪)');
  if (!bits.length) bits.push('مفيش حاجة متأخرة — خطة خفيفة على هدفك ' + cnt(S.goal, 'word') + ' في اليوم');
  return 'مبنية على: ' + bits.join(' · ');
}

function wpCard() {
  const p = wpPlan();
  const s = weekStats();
  const done = wpDoneToday(p);
  const rows = p.items.map((it, i) => {
    const attr = it.sk ? `data-skillgo="${it.sk}"` : (it.go ? `data-go="${it.go}"` : '');
    const isToday = i === 0;
    const chip = isToday ? (done ? 'خلصت' : 'النهاردة') : it.d;
    const chipStyle = isToday
      ? `background:${done ? 'var(--mint)' : 'var(--violet)'};color:#fff`
      : 'background:var(--surface2);color:var(--muted)';
    const tick = isToday && done ? `<span class="spk" style="width:22px;height:22px;background:var(--mint);color:#08251C">${ico('check', 13)}</span>` : '';
    return `<button ${attr} style="width:100%;display:flex;align-items:center;gap:9px;padding:9px 0;background:none;border:0;border-top:1px solid var(--line);font-family:inherit;color:var(--ink);text-align:right;cursor:pointer">
      <span style="flex:0 0 auto;font-size:10.5px;font-weight:700;padding:4px 8px;border-radius:999px;${chipStyle}">${chip}</span>
      <span style="flex:1;min-width:0">
        <b style="display:block;font-size:13px;line-height:1.6">${bdi(it.t)}</b>
        ${it.why ? `<span class="kbd" style="display:block;margin-top:1px">${bdi(it.why)}</span>` : ''}
      </span>
      ${tick}
    </button>`;
  }).join('');
  return `<div class="card" style="padding:14px;margin-top:12px">
    <div class="between"><b style="font-size:13px">خطة الأسبوع</b><span class="kbd">من نفس أرقام الملخص</span></div>
    <p class="kbd" style="margin-top:5px;line-height:1.8">${bdi(wpWhyLine(s))}</p>
    <div style="margin-top:6px">${rows}</div>
    <p class="kbd" style="margin-top:8px;line-height:1.7">الخطة بتتغيّر لوحدها لما أرقامك تتغيّر — مش محتاج تظبط حاجة.</p>
  </div>`;
}
/* النسخة لازم تتعرّف قبل أول render (كانت بعد الـ render فبتضرب TDZ) */
const APP_VER = '5.106';
/* ---------- render ---------- */
function hashOf(r) {
  if (r.name === 'home') return '#/';
  if (r.name === 'topic') return '#/topic/' + encodeURIComponent(r.topic);
  if (r.name === 'unit') return '#/u/' + r.n;
  if (r.name === 'test') return '#/test/' + r.n;
  if (r.name === 'skills') return '#/skills';
  if (r.name === 'skill' || r.name === 'skilllessons') return '#/skill/' + r.k;
  if (r.name === 'skilllesson') return '#/sk/' + r.k + '/' + r.id;
  if (r.name === 'explain') return '#/exp/' + r.k + '/' + r.id;
  if (r.name === 'drill') return '#/drill/' + r.k;
  if (r.name === 'grammar') return '#/grammar';
  if (r.name === 'lesson') return '#/lesson/' + r.id;
  if (r.name === 'lessonrun') return '#/lessonrun/' + r.id;
  if (r.name === 'speed') return '#/speed';
  return '#/' + r.name;
}
function parseHash() {
  const h = decodeURIComponent((location.hash || '').replace(/^#\/?/, ''));
  if (!h) return { name: 'home' };
  if (h === 'progress') return { name: 'progress' };
  if (h.startsWith('topic/')) return { name: 'topic', topic: h.slice(6) };
  if (h.startsWith('u/')) return { name: 'unit', n: +h.slice(2) || 1 };
  if (h.startsWith('test/')) return { name: 'test', n: +h.slice(5) || 1 };
  if (h.startsWith('skill/')) return { name: 'skilllessons', k: h.slice(6) };
  if (h.startsWith('sk/')) { const p = h.slice(3).split('/'); return p[1] ? { name: 'skilllesson', k: p[0], id: p[1] } : { name: 'skilllessons', k: p[0] }; }
  if (h.startsWith('exp/')) { const p = h.slice(4).split('/'); return { name: 'explain', k: p[0], id: p[1] }; }
  if (h.startsWith('drill/')) return { name: 'drill', k: h.slice(6) };
  if (h === 'review') return { name: 'review' };
  if (h === 'newwords') return { name: 'newwords' };
  if (h === 'bookrun') return { name: 'bookrun' };
  if (h === 'story') return { name: 'story' };
  if (h === 'listenlab') return { name: 'listenlab' };
  if (h === 'dict') return { name: 'dict' };
  if (h === 'diallist') return { name: 'diallist' };
  if (h === 'writelab') return { name: 'writelab' };
  if (h === 'pronlab') return { name: 'pronlab' };
  if (h === 'sounds') return { name: 'sounds' };
  if (h === 'rplist') return { name: 'rplist' };
  if (h.startsWith('lflow/')) { const p = h.slice(6).split('/'); return { name: 'lflow', k: p[0], id: p[1] }; }
  if (h.startsWith('rp/')) return { name: 'rp', n: +h.slice(3) || 1 };
  if (h.startsWith('pron/')) return { name: 'pron', i: +h.slice(5) || 0 };
  if (h === 'talk') return { name: 'talk' };
  if (h === 'genstory') return { name: 'genstory' };
  if (h === 'leveltests') return { name: 'leveltests' };
  if (h.startsWith('leveltest/')) return { name: 'leveltest', n: +h.slice(10) || 0 };
  if (h.startsWith('technique/')) { const p = h.slice(10).split('/'); return { name: 'technique', k: p[0], id: p[1] }; }
  if (h.startsWith('write/')) return { name: 'write', n: +h.slice(6) || 1 };
  if (h.startsWith('dial/')) return { name: 'dial', n: +h.slice(5) || 1 };
  if (h.startsWith('story/')) return { name: 'storyep', n: +h.slice(6) || 1 };
  if (h.startsWith('lessonrun/')) return { name: 'lessonrun', id: h.slice(10) };
  if (h.startsWith('lesson/')) return { name: 'lesson', id: h.slice(7) };
  const known = ['home', 'session', 'words', 'book', 'refs', 'quiz', 'settings', 'map', 'skills', 'grammar', 'speed', 'review', 'newwords', 'bookrun', 'story', 'listenlab', 'dict', 'diallist', 'writelab'];
  return known.includes(h) ? { name: h } : { name: 'home' };
}
let lastRouteKey = null;
try { document.addEventListener('visibilitychange', () => { if (document.hidden && typeof AI_CTL !== 'undefined' && AI_CTL) { try { AI_CTL.abort(); } catch (e) {} } }); } catch (e) {}

function render() {
  renderNav();
  const want = hashOf(route);
  if (location.hash !== want) { try { history.replaceState(null, '', want); } catch (e) {} }
  const sameRoute = want === lastRouteKey;
  lastRouteKey = want;
  const app = $('#app');
  let html = '';
  if (route.name === 'home') html = screenHome();
  else if (route.name === 'test') { if (!RUN || RUN.kind !== 'test' || RUN.u.n !== route.n) RUN = buildTest(UNITS_N[route.n]); html = screenRun(); }
  else if (route.name === 'unit') html = screenUnit(route.n);
  else if (route.name === 'map') html = screenMap();
  else if (route.name === 'skills') html = screenSkills();
  else if (route.name === 'progress') html = screenProgress();
  else if (route.name === 'skill') html = screenSkillLessons(route.k);
  else if (route.name === 'skilllessons') html = screenSkillLessons(route.k);
  else if (route.name === 'skilllesson') html = screenSkillLesson(route.k, route.id);
  else if (route.name === 'explain') html = screenSkillExplain(route.k, route.id);
  else if (route.name === 'grammar') html = screenGrammar();
  else if (route.name === 'lesson') html = screenLesson(route.id);
  else if (route.name === 'lessonrun') { if (!RUN || RUN.kind !== 'lesson' || RUN.lesson !== route.id) RUN = buildLessonRun(route.id); html = RUN ? screenRun() : screenLesson(route.id); }
  else if (route.name === 'speed') html = screenSpeed();
  else if (route.name === 'drill') { if (!RUN || RUN.kind !== 'drill' || RUN.sk !== route.k) RUN = startLevelDrill(route.k, route.lvl); html = RUN ? screenRun() : screenSkillLessons(route.k); }
  else if (route.name === 'review' || route.name === 'newwords' || route.name === 'bookrun') {
    const src = route.name === 'newwords' ? 'new' : route.name === 'bookrun' ? 'book' : 'due';
    if (!RUN || RUN.kind !== 'review' || RUN.src !== src) RUN = buildReview(src === 'new' ? 5 : 20, src);
    html = RUN ? screenRun() : screenHome();
  }
  else if (route.name === 'listenlab') html = screenListenLab();
  else if (route.name === 'dict') html = screenDict();
  else if (route.name === 'diallist') html = screenDialList();
  else if (route.name === 'dial') html = screenDial(route.n);
  else if (route.name === 'writelab') html = screenWriteLab();
  else if (route.name === 'write') html = screenWrite(route.n);
  else if (route.name === 'technique') html = techScreen(route.k, route.id);
  else if (route.name === 'pronlab') html = screenPronLab();
  else if (route.name === 'sounds') html = screenSounds();
  else if (route.name === 'lflow') html = screenLFlow(route.k, route.id);
  else if (route.name === 'rplist') html = screenRpList();
  else if (route.name === 'rp') html = screenRp(route.n);
  else if (route.name === 'pron') html = screenPron(route.i);
  else if (route.name === 'talk') html = screenTalk();
  else if (route.name === 'genstory') { if (!GST) gsStart(false); html = screenGenStory(); }
  else if (route.name === 'leveltests') html = screenLevelTests();
  else if (route.name === 'leveltest') html = screenLevelTest(route.n);
  else if (route.name === 'story') html = screenStory();
  else if (route.name === 'storyep') html = screenStoryEp(route.n);
  else if (route.name === 'session') html = screenSession();
  else if (route.name === 'words') html = route.topic ? screenTopic(route.topic) : screenWords();
  else if (route.name === 'topic') html = screenTopic(route.topic);
  else if (route.name === 'quiz') html = screenQuiz();
  else if (route.name === 'refs') html = screenRefs();
  else if (route.name === 'book') html = screenBook();
  else if (route.name === 'settings') html = screenSettings();
  app.innerHTML = html;
  app.classList.toggle('still', sameRoute);
  bind();
  if (route.name === 'quiz' && quiz && quiz.i < quiz.qs.length && !quiz.end) startQuizTimer();
  if (route.name === 'session' && sess && sess.i >= sess.q.length && !sess.celebrated) { sess.celebrated = true; burst(); sfx('level'); }
  if (route.name === 'home') { try { homeAnimate(); } catch (e) {} }
  if (!sameRoute) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bind() {
  const app = $('#app');
  const lfIn = app.querySelector('#lfIn');
  if (lfIn) {
    lfIn.addEventListener('input', () => { if (LF) LF.typed = lfIn.value; });
    lfIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lfCheck(); } });
  }
  app.querySelectorAll('[data-lfplay]').forEach((b) => b.addEventListener('click', () => speak(b.getAttribute('data-lfplay'), .85)));
  app.querySelectorAll('[data-lfnext]').forEach((b) => b.addEventListener('click', () => lfNext()));
  app.querySelectorAll('[data-lfmic]').forEach((b) => b.addEventListener('click', () => aiSpeakInto('lfIn')));
  app.querySelectorAll('[data-gsnew]').forEach((x) => x.addEventListener('click', () => gsStart(true)));
  app.querySelectorAll('[data-gsopt]').forEach((x) => x.addEventListener('click', () => {
    if (!GST || !GST.story) return;
    const p = x.dataset.gsopt.split(':'), q = (GST.story.questions || [])[+p[0]];
    if (!q) return;
    if (!GST.ans) GST.ans = {};
    const qIdx = +p[0];
    GST.ans[qIdx] = +p[1];
    const ok = +p[1] === q.a;
    if (ok) { sfx('ok'); haptic(12); } else { sfx('no'); haptic([18, 40, 18]); }
    render();
  }));
  app.querySelectorAll('[data-talkstart]').forEach((b) => b.addEventListener('click', () => { const t = talkTopics().filter((x) => x.id === b.dataset.talkstart)[0]; if (t) talkStart(t); }));
  app.querySelectorAll('[data-bookex]').forEach((x) => x.addEventListener('click', () => bookExplain(x.dataset.bookex)));
  const axBtn = app.querySelector('[data-aexsend]');
  if (axBtn) axBtn.addEventListener('click', () => {
    const el = document.getElementById('aexIn');
    if (!el) return;
    const k = route.k, id = route.id, info = lessonInfo(k, id);
    aiExplainAsk(k + ':' + id, String(info && info.title || '') + ' — ' + String(info && info.tag || ''), writtenOf(k, info), el.value);
  });
  const axIn = app.querySelector('#aexIn');
  if (axIn) axIn.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const k = route.k, id = route.id, info = lessonInfo(k, id);
    aiExplainAsk(k + ':' + id, String(info && info.title || '') + ' — ' + String(info && info.tag || ''), writtenOf(k, info), axIn.value);
  });
  const scBtn = app.querySelector('[data-scsend]');
  if (scBtn) scBtn.addEventListener('click', () => { const el = document.getElementById('scIn'); if (el) { const v = el.value; el.value = ''; scSend(v); } });
  const scIn = app.querySelector('#scIn');
  if (scIn) scIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = scIn.value; scIn.value = ''; scSend(v); } });
  app.querySelectorAll('[data-scquick]').forEach((x) => x.addEventListener('click', () => scSend(x.getAttribute('data-scquick'))));
  const hT = app.querySelector('[data-hometalk]');
  if (hT) hT.addEventListener('click', () => { const el = document.getElementById('homeTalkIn'); homeTalkStart(el ? el.value : ''); });
  const hTIn = app.querySelector('#homeTalkIn');
  if (hTIn) hTIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); homeTalkStart(hTIn.value); } });
  const hTMic = app.querySelector('[data-hometalkmic]');
  if (hTMic) hTMic.addEventListener('click', () => aiSpeakInto('homeTalkIn'));
  const hAsk = app.querySelector('[data-homeask]');
  if (hAsk) hAsk.addEventListener('click', () => { const el = document.getElementById('homeAskIn'); if (el) homeAsk(el.value); });
  const hIn = app.querySelector('#homeAskIn');
  if (hIn) hIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); homeAsk(hIn.value); } });
  const tMic = app.querySelector('[data-talkmic]'); if (tMic) tMic.addEventListener('click', () => aiSpeakInto('talkIn'));
  const tSend = app.querySelector('[data-talksend]'); if (tSend) tSend.addEventListener('click', () => talkSend());
  const tEnd = app.querySelector('[data-talkend]'); if (tEnd) tEnd.addEventListener('click', () => { TALK = null; go('skills'); });
  const tIn = app.querySelector('#talkIn');
  if (tIn) {
    tIn.addEventListener('input', () => { if (TALK) TALK.typed = tIn.value; });
    tIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); talkSend(); } });
  }
  app.querySelectorAll('[data-lfcheck]').forEach((b) => b.addEventListener('click', () => lfCheck()));
  app.querySelectorAll('[data-vplay]').forEach((b) => b.addEventListener('click', () => videoPlayInline(b)));
  const vadd = app.querySelector('[data-vidadd]'); if (vadd) vadd.addEventListener('click', vidAdd);
  app.querySelectorAll('[data-vidrm]').forEach((b) => b.addEventListener('click', () => vidRemove(b.dataset.vidrm)));
  const expB = app.querySelector('#expBtn'); if (expB) expB.addEventListener('click', exportProgress);
  const impF = app.querySelector('#impFile'); if (impF) impF.addEventListener('change', () => { if (impF.files && impF.files[0]) importPick(impF.files[0]); });
  const impY = app.querySelector('#impYes'); if (impY) impY.addEventListener('click', importApply);
  const impN = app.querySelector('#impNo'); if (impN) impN.addEventListener('click', importCancel);
  app.querySelectorAll('[data-fbact]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.fbact; if (k === 'continue' && typeof lfNext === 'function') lfNext(); }));
  app.querySelectorAll('[data-lfmcq]').forEach((b) => b.addEventListener('click', () => {
    if (!LF || LF.picked !== null) return;
    const st = LF.steps[LF.i];
    const q = st.t === 'dial' ? (st.d.q || [])[0] : st.item;
    const i = +b.dataset.lfmcq;
    LF.picked = i;
    if (i === q.a) { LF.ok++; sfx('ok'); haptic(12); } else { sfx('no'); haptic([18, 40, 18]); }
    render(); if (LF && LF.picked !== null) lfScrollNext();
  }));
  app.querySelectorAll('[data-lfsaydone]').forEach((b) => b.addEventListener('click', () => { if (LF) { LF.res = true; LF.ok++; render(); } }));
  app.querySelectorAll('[data-lfrec]').forEach((b) => b.addEventListener('click', () => { if (LF) { LF.res = true; LF.ok++; toast('التسجيل شغال من صفحة النطق'); render(); } }));
  app.querySelectorAll('[data-lfseq]').forEach((b) => b.addEventListener('click', () => {
    const st = LF && LF.steps[LF.i];
    if (st && st.d && st.d.lines) speakSeq(st.d.lines.map((l) => l[1]), .9);
  }));
  app.querySelectorAll('[data-lfrp]').forEach((b) => b.addEventListener('click', () => { rpStart(+b.dataset.lfrp); go('rp', { n: +b.dataset.lfrp }); }));
  app.querySelectorAll('[data-lforder]').forEach((b) => b.addEventListener('click', () => {
    const el = document.getElementById('lfIn'); if (!el || !LF) return;
    LF.typed = (LF.typed ? LF.typed + ' ' : '') + b.textContent;
    el.value = LF.typed;
  }));
  const sIn = app.querySelector('#storyIn');
  if (sIn) {
    sIn.addEventListener('input', () => { if (SEP) SEP.typed = sIn.value; });
    sIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); storySend(); } });
  }
  const sSend = app.querySelector('[data-storysend]'); if (sSend) sSend.addEventListener('click', () => storySend());
  app.querySelectorAll('[data-rp]').forEach((b) => b.addEventListener('click', () => { rpStart(+b.dataset.rp); go('rp', { n: +b.dataset.rp }); }));
  app.querySelectorAll('[data-rprestart]').forEach((b) => b.addEventListener('click', () => { rpStart(+b.dataset.rprestart); render(); }));
  const rps = app.querySelector('[data-rpsay]');
  if (rps && RP) { const s0 = rpScene(RP.n); if (s0 && s0.turns[RP.i]) rps.addEventListener('click', () => speak(s0.turns[RP.i].them, .9)); }
  app.querySelectorAll('[data-rpopt]').forEach((b) => b.addEventListener('click', () => { if (RP) rpAccept(b.dataset.rpopt); }));
  app.querySelectorAll('[data-rpuse]').forEach((b) => b.addEventListener('click', () => { if (RP) rpAccept(b.dataset.rpuse); }));
  const rpIn = app.querySelector('#rpIn');
  if (rpIn) {
    rpIn.addEventListener('input', () => { if (RP) RP.typed = rpIn.value; });
    rpIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); rpSend(); } });
  }
  const rpSendBtn = app.querySelector('[data-rpsend]'); if (rpSendBtn) rpSendBtn.addEventListener('click', () => rpSend());
  app.querySelectorAll('[data-topic]').forEach((t) => t.addEventListener('click', () => go('topic', { topic: t.dataset.topic })));
  app.querySelectorAll('[data-session-topic]').forEach((t) => t.addEventListener('click', () => {
    const name = t.dataset.sessionTopic;
    const items = WORDS.filter((w) => w.t === name).map((w) => ({ ...w, say: w.en }));
    startSession({ mode: 'word', title: name, items });
  }));
  app.querySelectorAll('[data-lockquiz]').forEach((t) => t.addEventListener('click', () => {
    const st = topicStats(t.dataset.lockquiz);
    toast('محتاج تبدأ ' + fmt(40) + '٪ من الكلمات الأول — عندك ' + fmt(st.pct) + '٪ (' + fmt(st.done) + ' من ' + fmt(st.pool.length) + '). جرّب جلسة المراجعة فوق.');
  }));
  app.querySelectorAll('[data-quiz]').forEach((t) => t.addEventListener('click', () => startQuiz(t.dataset.quiz)));
  app.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
    if (!quiz || quiz.picked !== null) return;
    const idx = +b.dataset.opt, q = quiz.qs[quiz.i];
    const ok = q.opts[idx].id === q.w.id;
    quiz.picked = idx;
    q.ok = ok;
    if (ok) {
      quiz.correct++; addXp(6); sfx('ok'); haptic(10);
      if (bookHas(q.w.id) && bookRight(q.w.id)) toast('خرجت من دفتر الأخطاء: ' + q.w.en);
    } else { quiz.wrong.push(q.w); bookAdd(q.w.id, q.kind === 'ar2en' ? ('اكتب بالإنجليزي: ' + q.w.ar) : ('إيه معنى: ' + q.w.en)); sfx('no'); haptic([18, 40, 18]); }
    render();
    setTimeout(() => {
      quiz.i++; quiz.picked = null;
      if (quiz.i >= quiz.qs.length) {
        quiz.end = Date.now();
        const pct = Math.round((quiz.correct / quiz.qs.length) * 100);
        S.quizBest = S.quizBest || {};
        if (pct > (S.quizBest[quiz.topic] || 0)) S.quizBest[quiz.topic] = pct;
        save();
        if (pct >= 80) burst();
      }
      render();
    }, ok ? 750 : 1500);
  }));
  const qa = $('#quizAgain'); if (qa) qa.addEventListener('click', () => startQuiz(quiz.topic));
  if (quiz && quiz.qs[quiz.i] && quiz.qs[quiz.i].kind === 'listen' && quiz.spokeFor !== quiz.i) {
    quiz.spokeFor = quiz.i;
    const say = quiz.qs[quiz.i].w.en;
    setTimeout(() => speak(say), 260);
  }
  const hb = $('#hearBtn'); if (hb) hb.addEventListener('click', () => speak(quiz.qs[quiz.i].w.en));
  app.querySelectorAll('[data-deck]').forEach((b) => b.addEventListener('click', () => {
    const kind = b.dataset.deck;
    const items = kind === 'irregular'
      ? REF.irregular.map((r) => ({ en: r.b, ar: r.ar, pr: r.p + ' · ' + r.pp, say: r.b }))
      : REF.preps.map((r) => ({ en: r.prep, ar: r.ar, pr: r.ex, note: r.exAr, say: r.prep }));
    startSession({ mode: 'ref', title: kind === 'irregular' ? 'الأفعال الشاذة' : 'حروف الجر', items });
  }));
  app.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); speak(b.dataset.say); }));

  const start = $('#startBtn'); if (start) start.addEventListener('click', () => { startSession(); });
  const again = $('#againBtn'); if (again) again.addEventListener('click', () => {
    const wasBook = sess && sess.mode === 'book';
    sess = null;
    if (wasBook && bookCount()) startBookSession(); else startSession();
  });
  app.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', (e) => {
    if (!sess) return;
    const g = +b.dataset.g;
    const w = sess.q[sess.i];
    const isWord = sess.mode === 'word' || sess.mode === 'book';
    if (isWord) grade(w.id, g);
    const gain = [2, 5, 8, 12][g];
    if (g >= 2) {
      sess.combo++; sess.right++;
      if (isWord && bookHas(w.id) && bookRight(w.id)) { sess.graduated = (sess.graduated || 0) + 1; toast('خرجت من دفتر الأخطاء: ' + w.en); }
    } else {
      sess.combo = 0; sess.wrong++; sess.wrongList = sess.wrongList || [];
      if (isWord) { sess.wrongList.push(w); bookAdd(w.id); }
    }
    const bonus = Math.min(sess.combo, 5);
    sess.xp += gain + bonus;
    addXp(gain + bonus);
    if (g >= 2) { sfx('ok'); haptic(10); } else { sfx('no'); haptic([18, 40, 18]); }
    if (isWord) addStudy(1);
    xpfly(e, gain + bonus);
    sess.i++;
    render();
    if (sess.i < sess.q.length) setTimeout(() => speak(sess.q[sess.i].en), 260);
  }));

  const q = $('#q');
  if (q) q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase();
    const list = WORDS.filter((w) => w.t === route.topic && (!v || w.en.toLowerCase().includes(v) || w.ar.includes(v)));
    $('#list').innerHTML = list.length ? list.map(rowHtml).join('') : '<div class="empty">مفيش نتائج للبحث ده</div>';
    $('#list').querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); speak(b.dataset.say); }));
  });

  app.querySelectorAll('[data-reftab]').forEach((b) => b.addEventListener('click', () => { refTab = b.dataset.reftab; render(); }));
  app.querySelectorAll('[data-plan-days]').forEach((b) => b.addEventListener('click', () => {
    plan().days = +b.dataset.planDays; save(); render(); toast('الخطة: ' + plan().days + ' يوم');
  }));
  app.querySelectorAll('[data-session-min]').forEach((b) => b.addEventListener('click', () => {
    plan().min = +b.dataset.sessionMin; save(); render(); toast('طول الجلسة اتغيّر');
  }));
  const goal = $('#goal');
  if (goal) goal.addEventListener('change', () => { S.goal = +goal.value; save(); toast('الهدف اليومي: ' + S.goal); });
  const sb = $('#soundBtn');
  if (sb) sb.addEventListener('click', () => { S.sound = !S.sound; save(); render(); });
  app.querySelectorAll('[data-theme-set]').forEach((b) => b.addEventListener('click', () => {
    S.theme = b.dataset.themeSet; save(); applyTheme(); render();
    toast('الوضع: ' + ({ light: 'فاتح', white: 'أبيض', dark: 'غامق' }[S.theme]));
  }));
  app.querySelectorAll('[data-book-del]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); bookDrop(b.dataset.bookDel); toast('اتشالت من الدفتر'); render();
  }));
  const bs = $('#bookStart'); if (bs) bs.addEventListener('click', () => startBookSession());
  /* معمل الاستماع */
  app.querySelectorAll('[data-lstart]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.lstart;
    if (k === 'dict') { DICT = null; go('dict'); } else go('diallist');
  }));
  const dck = app.querySelector('[data-dictcheck]'); if (dck) dck.addEventListener('click', () => { const el = document.querySelector('#dictInput'); if (el) DICT.typed = el.value; dictCheck(); });
  const dnx = app.querySelector('[data-dictnext]'); if (dnx) dnx.addEventListener('click', dictNext);
  app.querySelectorAll('[data-dictplay]').forEach((b) => b.addEventListener('click', () => { const it = DICT && DICT.items[DICT.i]; if (it) speak(it.say, b.dataset.dictplay === 'slow' ? .62 : .85); }));
  const din = app.querySelector('#dictInput'); if (din) din.addEventListener('input', () => { DICT.typed = din.value; });
  app.querySelectorAll('[data-dial]').forEach((b) => b.addEventListener('click', () => { const n = +b.dataset.dial; if (n) { DIAL = null; go('dial', { n: n }); } }));
  app.querySelectorAll('[data-dialplay]').forEach((b) => b.addEventListener('click', () => { const d = DIALOGS.filter((x) => x.n === DIAL.n)[0]; if (d) speakSeq(d.lines.map((l) => l[1]), b.dataset.dialplay === 'slow' ? .68 : .88); }));
  const dq = app.querySelector('[data-dialq]'); if (dq) dq.addEventListener('click', () => { DIAL.phase = 'q'; DIAL.qi = 0; DIAL.res = null; DIAL.typed = ''; render(); });
  const dl = app.querySelector('[data-diallisten]'); if (dl) dl.addEventListener('click', () => { DIAL.phase = 'listen'; render(); });
  const dnx2 = app.querySelector('[data-dialnext]'); if (dnx2) dnx2.addEventListener('click', dialNext);
  const dch = app.querySelector('[data-dialcheck]'); if (dch) dch.addEventListener('click', dialCheck);
  app.querySelectorAll('[data-tech]').forEach((b) => b.addEventListener('click', () => { const p = b.dataset.tech.split(':'); go('technique', { k: p[0], id: p[1] }); }));
  const tck = app.querySelector('[data-techcheck]'); if (tck) tck.addEventListener('click', techCheck);
  const tin = app.querySelector('#techIn'); if (tin) tin.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); techCheck(); } });
  const tnx = app.querySelector('[data-technext]'); if (tnx) tnx.addEventListener('click', () => { const kk = TECHST.k; TECHST = null; go('skill', { k: kk }); });
  app.querySelectorAll('[data-techplay]').forEach((b) => b.addEventListener('click', () => { const p = TECHST ? (TECH[TECHST.k] || []).filter((x) => x.id === TECHST.id)[0] : null; if (p && p.say) speak(p.say, b.dataset.techplay === 'slow' ? .62 : .8); }));
  app.querySelectorAll('[data-pron]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.pron; PRON = null; PURL = null; PSR = null; go('pron', { i: i }); }));
  const pp = app.querySelector('[data-pronplay]'); if (pp) pp.addEventListener('click', () => { sndAbort(); const pool = pronPool().slice(0, 30); const p = pool[PRON.i]; if (p) speak(p.say, pp.dataset.pronplay === 'slow' ? .62 : .85); });
  const prec = app.querySelector('[data-pronrec]'); if (prec) prec.addEventListener('click', pronToggleRec);
  const pmine = app.querySelector('[data-pronmine]'); if (pmine) pmine.addEventListener('click', pronPlayMine);
  const pchk = app.querySelector('[data-proncheck]'); if (pchk) pchk.addEventListener('click', pronCheck);
  /* معمل الأصوات */
  app.querySelectorAll('[data-sndgroup]').forEach((b) => b.addEventListener('click', () => sndStart(b.dataset.sndgroup)));
  const sndMixEl = app.querySelector('[data-sndmix]'); if (sndMixEl) sndMixEl.addEventListener('click', () => sndStart('mix'));
  const sndPlayEl = app.querySelector('[data-sndplay]'); if (sndPlayEl) sndPlayEl.addEventListener('click', () => { sndAbort(); const c = sndCur(); if (c) speak(c.p.a, sndPlayEl.dataset.sndplay === 'slow' ? .6 : .85); });
  const sndMicEl = app.querySelector('[data-sndmic]'); if (sndMicEl) sndMicEl.addEventListener('click', sndListen);
  const sndNextEl = app.querySelector('[data-sndnext]'); if (sndNextEl) sndNextEl.addEventListener('click', sndNext);
  const sndBackEl = app.querySelector('[data-sndback]'); if (sndBackEl) sndBackEl.addEventListener('click', () => { sndAbort(); SND = null; render(); });
  app.querySelectorAll('[data-ltest]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.ltest === '') return; const n = +b.dataset.ltest; const t = ltestList().filter((x) => x.n === n)[0]; if (t) ltestStart(t); }));
  const lck = app.querySelector('[data-ltcheck]'); if (lck) lck.addEventListener('click', ltestCheck);
  const lnx = app.querySelector('[data-ltnext]'); if (lnx) lnx.addEventListener('click', ltestNext);
  const lag = app.querySelector('[data-ltagain]'); if (lag) lag.addEventListener('click', () => { const n = +lag.dataset.ltagain; const t = ltestList().filter((x) => x.n === n)[0]; if (t) ltestStart(t); });
  const lin = app.querySelector('#ltIn'); if (lin) lin.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ltestCheck(); } });
  app.querySelectorAll('[data-ltplay]').forEach((b) => b.addEventListener('click', () => { if (LT && LT.qs[LT.i] && LT.qs[LT.i].say) speak(LT.qs[LT.i].say, b.dataset.ltplay === 'slow' ? .62 : .8); }));
  const wck = app.querySelector('[data-wcheck]'); if (wck) wck.addEventListener('click', wCheck);
  const wag = app.querySelector('[data-wagain]'); if (wag) wag.addEventListener('click', wAgain);
  app.querySelectorAll('[data-wtask]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.wtask) go('write', { n: +b.dataset.wtask }); }));
  for (let wi = 0; wi < 3; wi++) { const el = app.querySelector('#wIn' + wi); if (el) el.addEventListener('input', () => { WRITE.texts[wi] = el.value; }); }
  const dinp = app.querySelector('#dialInput'); if (dinp) dinp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dialCheck(); } });
  /* الحكاية */
  app.querySelectorAll('[data-story]').forEach((b) => b.addEventListener('click', () => { const n = +b.dataset.story; if (n) storyStart(n); }));
  const sqq = app.querySelector('[data-storyq]'); if (sqq) sqq.addEventListener('click', () => { SEP.phase = 'q'; SEP.qi = 0; SEP.picked = null; render(); });
  const sback = app.querySelector('[data-storyback]'); if (sback) sback.addEventListener('click', () => { SEP.phase = 'read'; render(); });
  const ssay = app.querySelector('[data-storysay]'); if (ssay) ssay.addEventListener('click', () => { const e = STORY.filter((x) => x.n === SEP.n)[0]; speak(e.text); });
  const snx = app.querySelector('[data-storynext]'); if (snx) snx.addEventListener('click', storyNextQ);
  app.querySelectorAll('[data-storyans]').forEach((b) => b.addEventListener('click', () => { if (SEP.picked === null) storyAnswer(+b.dataset.storyans); }));
  app.querySelectorAll('[data-gloss]').forEach((u) => u.addEventListener('click', () => storyGlossTap(+u.dataset.gloss)));
  /* سرعة القراءة — الربط لازم يكون بره بلوك التمارين */
  const spst = app.querySelector('[data-speedstart]'); if (spst) spst.addEventListener('click', startSpeed);
  const spsp = app.querySelector('[data-speedstop]'); if (spsp) spsp.addEventListener('click', stopSpeed);

  /* ---------- الوحدات والجلسة اليومية ---------- */
  if (route.name === 'test' || route.name === 'drill' || route.name === 'lessonrun' || route.name === 'review' || route.name === 'newwords' || route.name === 'bookrun') {
    const ss = app.querySelector('[data-speedstart]'); if (ss) ss.addEventListener('click', startSpeed);
    const sp = app.querySelector('[data-speedstop]'); if (sp) sp.addEventListener('click', stopSpeed);
    const quit = app.querySelector('[data-quit]');
    if (quit) quit.addEventListener('click', () => { RUN = null; go('home'); });
    app.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
      if (!RUN || !RUN.steps[RUN.i]) return;
      const it = RUN.steps[RUN.i], g = +b.dataset.g, w = it.w;
      grade(w.id, g, !!it.req); addStudy(1);
      if (g >= 2) { RUN.ok++; skHit('word', true); addXp(6); sfx('ok'); haptic(10); if (bookHas(w.id) && bookRight(w.id)) toast('خرجت من دفتر الأخطاء: ' + w.en); }
      else {
        skHit('word', false); bookAdd(w.id); sfx('no'); haptic([18, 40, 18]);
        if (RUN.kind === 'review' && !it.req) { const copy = { ...it, req: true }; RUN.steps.splice(Math.min(RUN.i + 5, RUN.steps.length), 0, copy); }
      }
      RUN.i++; RUN.picked = null; RUN.built = []; RECURL = null;
      if (RUN.i >= RUN.steps.length) finishRun(); else render();
    }));
    app.querySelectorAll('[data-ans]').forEach((b) => b.addEventListener('click', () => {
      if (!RUN || RUN.picked !== null) return;
      const i = +b.dataset.ans, it = RUN.steps[RUN.i];
      const ok = i === it.a;
      RUN.picked = i;
      skHit(it.sec, ok);
      if (it.w) grade(it.w.id, ok ? 2 : 0);
      if (ok) { RUN.ok++; sfx('ok'); haptic(10); } else { sfx('no'); haptic([18, 40, 18]); if (it.w) bookAdd(it.w.id, it.q || it.before ? ((it.before || '') + ' ___ ' + (it.after || '')).trim() || it.q : (it.q || '')); }
      const run = b.closest('.run');
      run.querySelectorAll('[data-ans]').forEach((o, k) => { o.disabled = true; if (k === it.a) o.classList.add('ok'); else if (k === i) o.classList.add('bad'); });
      run.insertAdjacentHTML('beforeend', feedbackHtml(it));
      const nb = run.querySelector('[data-next]');
      if (nb) nb.addEventListener('click', nextStep);
      autoAdvance(ok);
    }));
    app.querySelectorAll('[data-order]').forEach((b) => b.addEventListener('click', () => {
      if (!RUN) return;
      RUN.built.push({ idx: +b.dataset.order }); RUN.picked = null; render();
    }));
    app.querySelectorAll('[data-unorder]').forEach((b) => b.addEventListener('click', () => {
      if (!RUN) return;
      RUN.built.splice(+b.dataset.unorder, 1); render();
    }));
    const chk = app.querySelector('[data-check]');
    if (chk) chk.addEventListener('click', () => {
      const it = RUN.steps[RUN.i];
      const built = RUN.built.map((x) => it.words[x.idx]).join(' ').toLowerCase().replace(/[.,!?]/g, '');
      const ok = built === it.a.toLowerCase().replace(/[.,!?]/g, '');
      RUN.picked = ok ? 0 : 1;
      skHit(it.sec, ok);
      if (ok) { RUN.ok++; addXp(6); sfx('ok'); haptic(10); } else { sfx('no'); haptic([18, 40, 18]); }
      render();
      autoAdvance(ok);
    });
    const nx = app.querySelector('[data-next]');
    if (nx) nx.addEventListener('click', nextStep);
    const rc = app.querySelector('[data-rec]');
    if (rc) rc.addEventListener('click', toggleRec);
    const sc = app.querySelector('[data-scheck]');
    if (sc) sc.addEventListener('click', () => { const it = RUN && RUN.steps[RUN.i]; if (it) { toggleRec(); speakCheck(it.model); } });
    const spkPass = app.querySelector('[data-speakpass]');
    if (spkPass) spkPass.addEventListener('click', speakSelfPass);
    if (RUN && !RUN.done && RUN.steps[RUN.i] && RUN.spokeFor !== RUN.i) {
      RUN.spokeFor = RUN.i;
      const it = RUN.steps[RUN.i];
      const say = it.kind === 'word' ? it.w.en : it.say;
      if (say) setTimeout(() => speak(say), 300);
    }
  }
  const rb = $('#resetBtn');
  if (rb) rb.addEventListener('click', () => {
    if (confirm('متأكد؟ هيمسح كل تقدمك.')) { S = DEFAULT(); save(); sess = null; toast('اتمسح، نبدأ من جديد'); go('home'); }
  });
}

/* ---------- boot ---------- */
applyTheme();
const _render = render;
render = function () { _render.apply(this, arguments); try { saveRun(); } catch (e) {} };
RUN = loadRun();
route = parseHash();
window.addEventListener('hashchange', () => { route = parseHash(); render(); });
render();
/* ---------- PWA: تحديث آمن — إشعار، مفيش إعادة تحميل صامتة ---------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const notify = () => { try { showUpdateBar(APP_VER); } catch (e) {} };
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) notify();
      });
    });
    /* لما المستخدم يدوس «تحديث»: نطلب من الـ SW الجديد ياخد المكان، وبعدها نعيد التحميل */
    const bar = () => {
      const b = document.getElementById('updgo');
      if (!b || b.dataset.wired) return;
      b.dataset.wired = '1';
      b.addEventListener('click', () => {
        const w = reg.waiting || reg.active;
        if (w) { try { w.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {} }
        setTimeout(() => { location.replace(location.pathname + '?v=' + Date.now() + (location.hash || '#/home')); }, 120);
      }, true);
    };
    setInterval(bar, 1200);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
  });
}
/* لو localStorage فاضي وIDB فيه نسخة، نرجّعها قبل أول رسم */
try { Store.hydrate().then((back) => { if (back) { S = load(); render(); toast('رجّعت تقدمك من النسخة المحلية'); } }); } catch (e) {}

/* ---------- كشف النسخة الجديدة ---------- */
function verNum(v) { return String(v || '').split('.').map(Number); }
function verNewer(a, b) { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; }
function showUpdateBar(v) {
  if (document.getElementById('updbar')) return;
  const d = document.createElement('div');
  d.id = 'updbar';
  d.innerHTML = `<span>فيه نسخة أحدث (${v})</span><button id="updgo">تحديث</button>`;
  document.body.appendChild(d);
  document.getElementById('updgo').addEventListener('click', () => {
    location.replace(location.pathname + '?v=' + Date.now() + (location.hash || '#/home'));
  });
}
let verChecked = 0;
function checkVersion() {
  if (Date.now() - verChecked < 60000) return;
  verChecked = Date.now();
  fetch('./?v=' + Date.now(), { cache: 'no-store' })
    .then((r) => r.text())
    .then((t) => { const m = t.match(/APP_VER = '([0-9.]+)'/); if (m && verNewer(m[1], APP_VER)) showUpdateBar(m[1]); })
    .catch(() => {});
}
setTimeout(checkVersion, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
