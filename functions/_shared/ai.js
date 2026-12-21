// طبقة الذكاء الاصطناعي المشتركة: Gemini عبر Nox (نفس طريقة موقع فهّم) ثم بدائل احتياطية.
// المفتاح يُقرأ من Secret باسم NOX_API_KEY، وإلا يُستخدم الثابت التالي (نفس مفتاح فهّم).
const NOX_BASE = 'https://nox.bmg-inc.web.id';
const NOX_API_KEY_FALLBACK = "nox_OWTBt9ub5lsL7tvw3uozRQiDaxrIUSwDPb-KIQio9DfkX8z8Gs7F";
const FALLBACK_ENDPOINTS = [
  'https://www.monte-dev.online/api/ai/gemini-chat',
  'https://api.nezuko-wa.web.id/api/ai/gemini-chat',
];

const err = (status, message) => ({ status, message });

async function viaNox(key, prompt, system, timeout) {
  let r;
  try {
    r = await fetch(`${NOX_BASE}/api/v1/ai/gemini`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, instruction: system || 'أجب بالعربية بوضوح.' }),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (e) {
    throw err(e?.name === 'TimeoutError' ? 504 : 502, 'تعذر الوصول إلى خدمة Gemini (Nox).');
  }
  const d = await r.json().catch(() => null);
  if (r.status === 401 || r.status === 403) throw err(502, 'مفتاح Nox مرفوض. حدّث NOX_API_KEY في إعدادات Cloudflare.');
  if (r.status === 402) throw err(502, 'رصيد حساب Nox انتهى.');
  if (r.status === 429) throw err(429, 'خدمة الذكاء الاصطناعي مزدحمة؛ انتظر قليلًا ثم أعد المحاولة.');
  const text = typeof d?.response === 'string' ? d.response.trim() : '';
  if (!r.ok || d?.success === false || !text) throw err(502, 'لم تُرجع خدمة Gemini إجابة قابلة للاستخدام.');
  return text;
}

async function viaForm(endpoint, prompt, timeout) {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('lang', 'ar');
  let r;
  try { r = await fetch(endpoint, { method: 'POST', body: form, signal: AbortSignal.timeout(timeout) }); }
  catch { throw err(502, 'تعذر الوصول إلى خدمة الذكاء الاصطناعي.'); }
  const d = await r.json().catch(() => null);
  const text = d?.reply ?? d?.data?.reply ?? d?.choices?.[0]?.message?.content;
  if (!r.ok || d?.success === false || typeof text !== 'string' || !text.trim()) throw err(r.status === 429 ? 429 : 502, 'لم تُكمل خدمة الذكاء الاصطناعي الطلب.');
  return text.trim();
}

export async function askAI(env, { system = '', prompt }) {
  const key = env?.NOX_API_KEY || NOX_API_KEY_FALLBACK;
  let first = null;
  if (key) {
    try { return await viaNox(key, prompt, system, 50_000); }
    catch (e) { first = e; }
  }
  const merged = system ? `${system}\n\n${prompt}` : prompt;
  for (const endpoint of FALLBACK_ENDPOINTS) {
    try { return await viaForm(endpoint, merged, 25_000); } catch { /* التالي */ }
  }
  throw first || err(502, 'تعذر الوصول إلى خدمة الذكاء الاصطناعي. حاول بعد قليل.');
}

// استخراج أول/آخر كائن JSON متوازن من نص النموذج
export function extractJson(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '').trim();
  const cands = [];
  const fence = /```(?:json)?\s*([\s\S]*?)```/gi; let m;
  while ((m = fence.exec(clean))) cands.push(m[1].trim());
  cands.push(clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim());
  for (const c of cands) {
    try { const v = JSON.parse(c); if (v && typeof v === 'object') return v; } catch { /* جرّب */ }
    let start = -1, depth = 0, q = false, esc = false; const found = [];
    for (let i = 0; i < c.length; i += 1) {
      const ch = c[i];
      if (q) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') q = false; continue; }
      if (ch === '"') { q = true; continue; }
      if (ch === '{') { if (depth === 0) start = i; depth += 1; }
      else if (ch === '}' && depth > 0) { depth -= 1; if (depth === 0 && start >= 0) found.push(c.slice(start, i + 1)); }
    }
    for (const f of found.sort((a, b) => b.length - a.length)) { try { return JSON.parse(f); } catch { /* التالي */ } }
  }
  return null;
}

// نتيجة تحليل الدرس: JSON صالح مضمون + أسئلة سليمة (الإجابة موجودة ضمن الخيارات)
export function sanitizePack(p) {
  if (!p || typeof p !== 'object' || typeof p.title !== 'string' || !Array.isArray(p.quiz)) return null;
  const quiz = p.quiz.filter((q) => q && typeof q.question === 'string' && q.question.trim() && q.answer != null && String(q.answer).trim()).map((q, i) => {
    const options = Array.isArray(q.options) ? q.options.map(String).filter(Boolean).slice(0, 6) : [];
    const answer = String(q.answer).trim();
    const type = q.type === 'choice' && options.length < 2 ? 'short' : (q.type || (options.length ? 'choice' : 'short'));
    if (type === 'choice' && !options.some((o) => o.trim() === answer)) options[options.length - 1 > 2 ? 3 : options.length - 1] = answer;
    return { ...q, id: q.id || `q${i + 1}`, type, options: type === 'choice' || type === 'truefalse' ? options : [], answer };
  });
  return quiz.length ? { ...p, quiz } : null;
}

export async function askLessonPack(env, req) {
  let prompt = req.prompt;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const text = await askAI(env, { system: req.system, prompt });
    const pack = sanitizePack(extractJson(text));
    if (pack) return JSON.stringify(pack);
    prompt = `${req.prompt}\n\nمهم: أعد كائن JSON صالحًا فقط يبدأ بـ { وينتهي بـ } وبه المفاتيح المطلوبة كلها ومصفوفة quiz لا تقل عن 8 أسئلة، بدون أي نص قبله أو بعده.`;
  }
  throw err(502, 'لم يُنتج النموذج درسًا مكتملًا هذه المرة. أعد المحاولة.');
}
