/* ================= طبقة السحابة — هيكل بس، مقفول افتراضيًا ================= */
/* مفيش أي مفتاح هنا. القيم بتتحدد وقت الإعداد (CLOUD.url / CLOUD.anonKey) وبس،
   والمفتاح المسموح في الواجهة هو anon/publishable بس — أي مفتاح إداري سري ممنوع تمامًا. */

const CLOUD = {
  enabled: false,       // مقفول لحد ما المصادقة والجداول تخلص (المرحلة الرابعة)
  url: 'https://lwidkpzfyncmhvwizr.supabase.co',
  anonKey: 'sb_publishable_PKT0lj_seHaDgGBKO_r_Og_zoHsYx6W', // publishable — مسموح في الواجهة
  project: 'lwidkpzfyncmhvwizr',
  region: 'eu-west-2'
};

function cloudReady() {
  return !!(CLOUD.enabled && CLOUD.url && CLOUD.anonKey);
}

/* ---------- عميل رفيع: REST مباشر بدون أي SDK خارجي ---------- */
function cloudHeaders() {
  return {
    'apikey': CLOUD.anonKey,
    'Authorization': 'Bearer ' + CLOUD.anonKey,
    'Content-Type': 'application/json'
  };
}
async function cloudRest(path, opts) {
  if (!cloudReady()) return { ok: false, reason: 'cloud_off' };
  try {
    const r = await fetch(CLOUD.url + '/rest/v1/' + path, Object.assign({ headers: cloudHeaders() }, opts || {}));
    const text = await r.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
    return { ok: r.ok, status: r.status, body: body };
  } catch (e) {
    return { ok: false, reason: 'network', error: String(e && e.message || e) };
  }
}

/* ---------- المصادقة ---------- */
const CloudAuth = {
  async signUp(email, password) {
    if (!cloudReady()) return { ok: false, reason: 'cloud_off' };
    return cloudRest('auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: email, password: password }) });
  },
  async signIn(email, password) {
    if (!cloudReady()) return { ok: false, reason: 'cloud_off' };
    return cloudRest('auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email, password: password }) });
  },
  async signOut() {
    if (!cloudReady()) return { ok: false, reason: 'cloud_off' };
    try { localStorage.removeItem('a1_session'); } catch (e) {}
    return { ok: true };
  },
  session() {
    try { return JSON.parse(localStorage.getItem('a1_session') || 'null'); } catch (e) { return null; }
  },
  saveSession(s) {
    try { s ? localStorage.setItem('a1_session', JSON.stringify(s)) : localStorage.removeItem('a1_session'); } catch (e) {}
  }
};

/* ---------- طابور المزامنة: عمليات فريدة، بدون تكرار ---------- */
const SyncQueue = {
  key: 'a1_sync_queue',
  maxTries: 6,
  read() {
    try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; }
  },
  write(list) {
    try { localStorage.setItem(this.key, JSON.stringify(list)); return true; } catch (e) { return false; }
  },
  uid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'op-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  },
  /* كل عملية: معرّف فريد + وقت + محاولات + rev للمقارنة عند التعارض */
  enqueue(kind, payload, rev) {
    const list = this.read();
    const op = {
      id: this.uid(), kind: kind, payload: payload || null,
      at: new Date().toISOString(), tries: 0, nextAt: 0, rev: Number(rev || 0), state: 'pending'
    };
    list.push(op);
    this.write(list);
    try { Store.idbPut('queue', op); } catch (e) {}
    return op;
  },
  size() { return this.read().length; },
  pending() { return this.read().filter((o) => o.state !== 'done'); },
  /* تراجع أُسّي: ٢، ٤، ٨… دقيقة، بحد أقصى ٦ محاولات */
  backoff(tries) { return Math.min(60 * 60 * 1000, Math.pow(2, tries) * 120000); },
  markFailed(id) {
    const list = this.read();
    list.forEach((o) => {
      if (o.id !== id) return;
      o.tries = (o.tries || 0) + 1;
      o.nextAt = Date.now() + this.backoff(o.tries);
      if (o.tries >= this.maxTries) o.state = 'dead';
    });
    this.write(list);
  },
  markDone(id) {
    const list = this.read().filter((o) => o.id !== id);
    this.write(list);
  },
  due(now) {
    const t = now || Date.now();
    return this.read().filter((o) => o.state === 'pending' && (o.nextAt || 0) <= t);
  },
  /* التعارض: لو نسخة السيرفر أحدث من نسخة العملية، العملية بتتحوّل لـ conflict ومش بتتكتب */
  resolve(localOp, serverRev) {
    if (Number(serverRev || 0) > Number(localOp.rev || 0)) return 'conflict';
    return 'apply';
  },
  /* الإرسال الحقيقي بيتفتح في المرحلة الرابعة مع الجداول. هنا بنجهّز الدورة بس. */
  async flush() {
    if (!cloudReady()) return { ok: false, reason: 'cloud_off', pending: this.size() };
    const due = this.due();
    if (!due.length) return { ok: true, sent: 0, pending: this.size() };
    return { ok: false, reason: 'not_implemented', due: due.length, pending: this.size() };
  }
};

/* ---------- حالة السحابة على الشاشة (مخفية وهي مقفولة) ---------- */
function cloudStatusLine() {
  if (!cloudReady()) return '';
  const q = SyncQueue.size();
  return q ? 'فيه ' + q + ' عملية مستنية المزامنة' : 'كل حاجة متزامنة';
}
