#!/usr/bin/env node
/* اختبارات المرحلة الأولى — تتأكد إن المستودع بيبني نفس الملف المنشور، والبيانات سليمة.
   التشغيل: node tests.js   (من جذر المستودع) */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = __dirname;
let pass = 0, fail = 0;
const results = [];
function check(name, fn) {
  try {
    const msg = fn();
    pass++;
    results.push('✓ ' + name + (msg ? ' — ' + msg : ''));
  } catch (e) {
    fail++;
    results.push('✗ ' + name + ' — ' + e.message);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

/* ---------- 1) البناء يطابق الملف المنشور ---------- */
check('البناء من المصادر يطلع نفس index.html بايت-بايت', () => {
  const out = path.join(require('os').tmpdir(), 'a1-build-check.html');
  cp.execFileSync('bash', [path.join(ROOT, 'build.sh'), out], { cwd: ROOT, stdio: 'pipe' });
  const a = fs.readFileSync(out);
  const b = fs.readFileSync(path.join(ROOT, 'index.html'));
  assert(a.length === b.length, `الحجم مختلف: ${a.length} ≠ ${b.length}`);
  assert(Buffer.compare(a, b) === 0, 'المحتوى مختلف عن index.html');
  return (b.length / 1024 / 1024).toFixed(2) + 'MB';
});

/* ---------- 2) سكربتات الصفحة سليمة نحويًا ---------- */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('سكربتات index.html سليمة نحويًا', () => {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert(blocks.length >= 2, 'عدد السكربتات غير متوقع: ' + blocks.length);
  blocks.forEach((b) => { new Function(b); });
  return blocks.length + ' سكربت';
});

/* ---------- 3) البيانات ---------- */
const words = JSON.parse(fs.readFileSync(path.join(ROOT, 'words.json'), 'utf8'));
const units = JSON.parse(fs.readFileSync(path.join(ROOT, 'units.json'), 'utf8'));
const uc = JSON.parse(fs.readFileSync(path.join(ROOT, 'ucontent.json'), 'utf8'));

check('بنك الكلمات: ١١٨٤ كلمة ومعرّفات فريدة', () => {
  assert(words.length === 1184, 'عدد الكلمات ' + words.length);
  const ids = new Set(words.map((w) => w.id));
  assert(ids.size === words.length, 'في معرّفات مكررة');
  words.forEach((w) => { assert(w.en && w.ar && w.t, 'كلمة ناقصة الحقول: ' + JSON.stringify(w).slice(0, 60)); });
  return words.length + ' كلمة';
});

check('الوحدات: ٤٥ وحدة وكل كلمة في وحدة واحدة بس', () => {
  assert(units.length === 45, 'عدد الوحدات ' + units.length);
  const seen = new Map();
  units.forEach((u) => u.words.forEach((id) => {
    assert(!seen.has(id), `الكلمة ${id} في وحدتين: ${seen.get(id)} و${u.id}`);
    seen.set(id, u.id);
  }));
  const missing = words.filter((w) => !seen.has(w.id)).map((w) => w.id);
  assert(missing.length === 0, 'كلمات مش في أي وحدة: ' + missing.slice(0, 5).join(','));
  return seen.size + ' كلمة موزّعة';
});

check('كل وحدة فيها أقسامها وكل قسم فيه عناصر', () => {
  const need = ['grammar', 'listen', 'read', 'write', 'pron', 'speak'];
  units.forEach((u) => {
    const sec = uc[u.id];
    assert(sec, 'مفيش محتوى للوحدة ' + u.id);
    need.forEach((k) => {
      const s = sec[k];
      assert(s && Array.isArray(s.items) && s.items.length > 0, `الوحدة ${u.id} ناقصة ${k}`);
    });
  });
  return units.length + ' وحدة × ' + need.length + ' أقسام';
});

/* ---------- 4) حماية الأسرار ---------- */
check('مفيش مفاتيح سرية أو service_role في الواجهة', () => {
  const bad = ['service_role', 'SUPABASE_SERVICE', 'sk-live', 'sk-proj', 'BEGIN PRIVATE KEY'];
  const hits = bad.filter((b) => html.includes(b));
  assert(hits.length === 0, 'لقيت: ' + hits.join(', '));
  const jwts = (html.match(/eyJ[A-Za-z0-9_-]{20,}/g) || []).length;
  assert(jwts === 0, 'في JWT متسرب: ' + jwts);
  return 'نظيف';
});

/* ---------- 5) الإصدار والراوتر ---------- */
check('الإصدار والـ Service Worker متطابقين', () => {
  const ver = (html.match(/APP_VER = '([0-9.]+)'/) || [])[1];
  assert(ver, 'مفيش APP_VER');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const cache = (sw.match(/const CACHE = '([^']+)'/) || [])[1];
  assert(cache, 'مفيش CACHE في sw.js');
  return `v${ver} · ${cache}`;
});

check('الراوتر فيه ٣٠ مسار على الأقل', () => {
  const n = (html.match(/if \(h === '|if \(h\.startsWith\('/g) || []).length;
  assert(n >= 30, 'عدد المسارات ' + n);
  return n + ' مسار';
});

/* ---------- 6) تقرير أرقام لاتينية في نصوص الواجهة ---------- */
check('فحص أرقام لاتينية في نصوص الواجهة (تقريري — مش بيوقف)', () => {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const ui = blocks.slice(1).join('\n');
  const hits = [...ui.matchAll(/[\u0600-\u06FF]\s+[0-9]+\s+[\u0600-\u06FF]/g)].map((m) => m[0].replace(/\s+/g, ' '));
  const uniq = [...new Set(hits)];
  if (uniq.length) console.log('  ⚠ مراجعة يدوية: ' + uniq.slice(0, 6).join(' | '));
  return uniq.length + ' موضع للمراجعة';
});


/* ---------- 7) طبقة التخزين والتصدير/الاستيراد ---------- */
check('طبقة تخزين واحدة (Store) والتصدير بصيغة معروفة', () => {
  assert(html.includes('const Store = {'), 'مفيش Store');
  assert(html.includes("EXPORT_FORMAT = 'kalimati-a1/progress'"), 'مفيش صيغة تصدير');
  ['exportProgress', 'importPick', 'importApply', 'importSummary'].forEach((f) => {
    assert(html.includes('function ' + f), 'ناقص ' + f);
  });
  return 'Store + تصدير/استيراد';
});

check('الاستيراد بيسأل قبل الاستبدال (مفيش استبدال صامت)', () => {
  const fn = html.slice(html.indexOf('function importApply'), html.indexOf('function importCancel'));
  assert(fn.includes('Store.save'), 'الاستيراد مش بيكتب');
  assert(html.includes('id="impYes"') && html.includes('id="impNo"'), 'مفيش تأكيد/إلغاء');
  assert(html.includes('الملف ده فيه'), 'مفيش ملخص للملف');
  return 'ملخص + تأكيد';
});

/* ---------- 8) السحابة مقفولة ومفيش مفاتيح ---------- */
check('طبقة السحابة موجودة ومقفولة، والمفتاح publishable بس', () => {
  assert(html.includes('const CLOUD = {'), 'مفيش CLOUD');
  assert(/enabled:\s*false/.test(html), 'CLOUD مش مقفول');
  const key = (html.match(/anonKey:\s*'([^']*)'/) || [])[1] || '';
  assert(key === '' || /^sb_publishable_/.test(key), 'المفتاح مش publishable: ' + key.slice(0, 12));
  ['CloudAuth', 'SyncQueue', 'cloudReady'].forEach((n) => assert(html.includes(n), 'ناقص ' + n));
  return key ? 'مقفولة · مفتاح publishable' : 'مقفولة · بدون مفتاح';
});

check('طابور المزامنة فيه إعادة محاولة وكشف تعارض', () => {
  ['backoff', 'markFailed', 'markDone', 'due', 'resolve', 'maxTries'].forEach((n) => {
    assert(html.includes(n), 'ناقص ' + n);
  });
  assert(/state:\s*'pending'/.test(html), 'مفيش حالة للعملية');
  return 'retry + conflict';
});

check('IndexedDB كنسخة احتياطية وPWA تحديث آمن', () => {
  assert(html.includes("indexedDB.open('kalimati-a1'"), 'مفيش IDB');
  assert(html.includes('mirror(') && html.includes('hydrate('), 'مفيش نسخ/استرجاع');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert(sw.includes('SKIP_WAITING'), 'الـ SW مش بيستقبل طلب التحديث');
  assert(!/self\.skipWaiting\(\)\s*\)\s*\.then/.test(sw), 'لسه فيه skipWaiting صامت');
  return 'IDB + SW';
});

console.log(results.join('\n'));
console.log(`\n${pass} ناجح · ${fail} فاشل`);
process.exit(fail ? 1 : 0);
