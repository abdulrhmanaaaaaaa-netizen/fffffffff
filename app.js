(() => {
  'use strict';

  const SUPABASE_URL = 'https://macyepaqjhswsmzjidid.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_M_HCLPJ-PNhgkY2x0akj2g_azfsz4L4';
  const SESSION_KEY = 'mism3:session';
  const DRAFT_KEY = 'mism3:draft';
  const RETURN_KEY = 'mism3:return-after-auth';
  const WORKSPACE_PREFIX = 'mism3:workspace:';
  const STT_ENDPOINT = 'https://2b.exrproto.com/api/stt/public';
  const STT_API_KEY = 'free_bot_2026';
  const IMAGE_PATH = 'assets/images/nubra.webp';
  const FIELDS = 'id,user_id,title,subject,transcript,study_pack,created_at';
  const root = document.getElementById('app');
  const bars = [18, 31, 22, 45, 28, 57, 34, 68, 38, 51, 26, 74, 44, 60, 31, 49, 25, 66, 37, 54, 30, 70, 42, 24, 58, 35, 64, 28, 47, 20, 56, 33];

  const state = {
    session: null, user: null, displayName: 'الطالب', authReady: false,
    page: 'home', authMode: 'login', authError: '', authNotice: '',
    authBusy: false, showPassword: false, transcript: '',
    homeError: '', homeNotice: '', analyzing: false, recentLessons: [], recentBusy: false,
    libraryLessons: [], libraryBusy: false, libraryError: '', libraryQuery: '',
    lesson: null, lessonBusy: false, lessonError: '', lessonMessages: [],
    chatBusy: false, chatError: '', chatNotice: '', widgetOpen: false, widgetError: '', widgetMessages: [],
    quizAnswers: {}, quizStep: 0, quizFeedback: '', quizBusy: false, quizDraft: '', quizRequestToken: 0,
    speechActive: false, speechQueue: [], speechNotice: '',
    scheduleItems: [], tasks: [], progress: { completed: 0, minutes: 0 },
    profileError: '', profileNotice: '', profileBusy: false,
    recording: false, processingAudio: false, elapsed: 0, recorder: null,
    stream: null, audioChunks: [], recordTimer: null, recordError: '',
  };

  function relativePath(path) {
    const depth = location.pathname.split('/').filter(Boolean).length;
    const prefix = depth ? '../'.repeat(depth) : './';
    return prefix + String(path).replace(/^\/+/, '');
  }

  function navigate(path, replace = false) {
    const target = relativePath(path === '/' ? '' : path);
    history[replace ? 'replaceState' : 'pushState']({}, '', target || './');
    state.page = routeFromLocation();
    state.lesson = null;
    state.lessonMessages = [];
    state.widgetMessages = [];
    state.widgetError = '';
    state.lessonError = '';
    state.quizAnswers = {};
    state.quizStep = 0;
    state.quizFeedback = '';
    state.quizBusy = false;
    state.quizDraft = '';
    state.quizRequestToken += 1;
    if (state.speechActive && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    state.speechActive = false;
    state.speechQueue = [];
    state.speechNotice = '';
    state.chatError = '';
    render();
    loadRouteData();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function routeFromLocation() {
    const pathname = decodeURI(location.pathname).replace(/\/+$/, '') || '/';
    if (pathname === '/auth/callback') return 'callback';
    if (pathname === '/login' || pathname === '/signup') {
      state.authMode = pathname === '/signup' ? 'signup' : 'login';
      return 'login';
    }
    if (!state.user) {
      try { sessionStorage.setItem(RETURN_KEY, pathname); } catch (_error) { /* ignore */ }
      return 'login';
    }
    if (pathname === '/library') return 'library';
    if (pathname === '/progress') return 'progress';
    if (pathname === '/schedule') return 'schedule';
    if (pathname === '/tasks') return 'tasks';
    if (pathname === '/profile') return 'profile';
    const lessonMatch = pathname.match(/^\/lesson\/([^/]+)$/);
    if (lessonMatch) {
      state.currentLessonId = lessonMatch[1];
      return 'lesson';
    }
    return 'home';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function brandMark() {
    return '<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
  }

  function imageUrl() {
    return relativePath(IMAGE_PATH);
  }

  function formatDate(value) {
    try {
      return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' }).format(new Date(value));
    } catch (_error) {
      return 'اليوم';
    }
  }

  function firstName() {
    return String(state.displayName || '').trim().split(/\s+/)[0] || 'الطالب';
  }

  function workspaceKey(kind) {
    return `${WORKSPACE_PREFIX}${state.user ? state.user.id : 'guest'}:${kind}`;
  }

  function readWorkspace(kind, fallback = []) {
    try {
      const value = JSON.parse(localStorage.getItem(workspaceKey(kind)) || 'null');
      return Array.isArray(value) ? value : fallback;
    } catch (_error) { return fallback; }
  }

  function writeWorkspace(kind, value) {
    try { localStorage.setItem(workspaceKey(kind), JSON.stringify(value)); } catch (_error) { /* optional local cache */ }
  }

  function loadWorkspace() {
    state.scheduleItems = readWorkspace('schedule');
    state.tasks = readWorkspace('tasks');
  }

  function normalizeAnswer(value) {
    return String(value == null ? '' : value).trim().replace(/\s+/g, ' ').toLocaleLowerCase('ar');
  }

  function answerIsCorrect(question, answer) {
    const accepted = [question.answer].concat(question.acceptedAnswers || []).filter(Boolean);
    return accepted.some((candidate) => normalizeAnswer(candidate) === normalizeAnswer(answer));
  }

  function lessonNarrationText(lesson) {
    const pack = lesson && lesson.study_pack || {};
    const sections = Array.isArray(pack.sections) ? pack.sections.map((section) => `${section.title}. ${section.explanation}. المصطلحات الأساسية: ${(section.keyTerms || []).join('، ')}.`) : [];
    const corrections = Array.isArray(pack.corrections) ? pack.corrections.map((row) => `ما ورد في الشرح: ${row.claim}. الصياغة الأدق: ${row.correction}. ${row.explanation || ''}`) : [];
    return [
      `عنوان الدرس: ${lesson && lesson.title || ''}`,
      `ملخص الدرس: ${pack.summary || ''}`,
      `نظرة عامة: ${pack.lessonOverview || ''}`,
      `الشرح المتعمق: ${pack.deepExplanation || ''}`,
      ...sections,
      `المفاهيم الأساسية: ${(pack.keyPoints || []).join('، ')}`,
      `النقاط الصحيحة في شرح الطالب: ${(pack.accurateNotes || []).join('، ')}`,
      `تصحيح المفاهيم: ${corrections.join(' ')}. ${(pack.misconceptions || []).join('، ')}`,
    ].filter((item) => item.replace(/[^\p{L}\p{N}]/gu, '').length > 0).join('\n');
  }

  function speakText(text) {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      state.speechNotice = 'القراءة الصوتية غير مدعومة في هذا المتصفح.';
      render();
      return;
    }
    const content = String(text || '').trim();
    if (!content) return;
    window.speechSynthesis.cancel();
    state.speechNotice = '';
    state.speechQueue = [];
    let remaining = content;
    while (remaining.length > 1200) {
      let splitAt = remaining.lastIndexOf(' ', 1200);
      if (splitAt < 600) splitAt = 1200;
      state.speechQueue.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }
    if (remaining) state.speechQueue.push(remaining);
    state.speechActive = true;
    const speakNext = () => {
      if (!state.speechActive) return;
      const chunk = state.speechQueue.shift();
      if (!chunk) { state.speechActive = false; render(); return; }
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = 'ar-SA';
      utterance.rate = .92;
      utterance.pitch = 1;
      utterance.onend = speakNext;
      utterance.onerror = () => { state.speechActive = false; state.speechQueue = []; render(); };
      window.speechSynthesis.speak(utterance);
    };
    speakNext();
  }

  function authToken() {
    return state.session && state.session.access_token ? state.session.access_token : '';
  }

  function saveSession(session) {
    if (!session || !session.access_token) {
      state.session = null;
      state.user = null;
      try { localStorage.removeItem(SESSION_KEY); } catch (_error) { /* local storage may be disabled */ }
      return;
    }
    const next = {
      access_token: session.access_token,
      refresh_token: session.refresh_token || state.session?.refresh_token || '',
      token_type: session.token_type || 'bearer',
      expires_at: Number(session.expires_at) || Math.floor(Date.now() / 1000) + (Number(session.expires_in) || 3600),
      user: session.user || state.user || null,
    };
    state.session = next;
    state.user = next.user;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(next)); } catch (_error) { /* session still works in memory */ }
  }

  function readSession() {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return saved && saved.access_token ? saved : null;
    } catch (_error) {
      return null;
    }
  }

  function contentTypeHeaders(extra = {}) {
    return Object.assign({ apikey: SUPABASE_KEY }, extra);
  }

  async function responsePayload(response) {
    const text = await response.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch (_error) { return { message: text }; }
  }

  function authErrorText(payload, fallback) {
    const raw = typeof payload === 'string' ? payload : payload && (payload.msg || payload.message || payload.error_description || payload.error);
    const text = String(raw || '').toLowerCase();
    if (text.includes('invalid login') || text.includes('invalid_credentials') || text.includes('invalid email or password')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحين.';
    if (text.includes('already registered') || text.includes('user already') || text.includes('already been registered')) return 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول.';
    if (text.includes('password') && (text.includes('weak') || text.includes('short') || text.includes('least'))) return 'كلمة المرور قصيرة؛ استخدم ستة أحرف على الأقل.';
    if (text.includes('email') && (text.includes('invalid') || text.includes('valid'))) return 'تحقق من صيغة البريد الإلكتروني.';
    if (text.includes('email not confirmed') || text.includes('not confirmed')) return 'أكد بريدك من الرسالة التي وصلتك ثم سجّل الدخول.';
    if (text.includes('network') || text.includes('fetch')) return 'تعذر الاتصال بالخدمة. تحقق من الإنترنت ثم حاول مجددًا.';
    return raw && /[\u0600-\u06ff]/.test(String(raw)) ? String(raw) : fallback;
  }

  async function authRequest(path, options = {}) {
    const headers = contentTypeHeaders(Object.assign({ 'Content-Type': 'application/json' }, options.headers || {}));
    if (options.withToken && authToken()) headers.Authorization = `Bearer ${authToken()}`;
    let response;
    try {
      response = await fetch(`${SUPABASE_URL}${path}`, Object.assign({}, options, { headers }));
    } catch (_error) {
      throw new Error('تعذر الاتصال بخدمة الحسابات. تحقق من الإنترنت وحاول مرة أخرى.');
    }
    const payload = await responsePayload(response);
    if (!response.ok) throw new Error(authErrorText(payload, 'تعذر إكمال طلب الحساب. حاول مرة أخرى.'));
    return payload;
  }

  async function refreshSession() {
    if (!state.session || !state.session.refresh_token) return false;
    try {
      const payload = await authRequest('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', body: JSON.stringify({ refresh_token: state.session.refresh_token }),
      });
      if (!payload || !payload.access_token) return false;
      saveSession(payload);
      return true;
    } catch (_error) {
      return false;
    }
  }

  async function getValidToken() {
    if (!state.session) return '';
    const expiry = Number(state.session.expires_at) || 0;
    if (expiry && expiry * 1000 < Date.now() + 45_000) {
      const refreshed = await refreshSession();
      if (!refreshed) {
        saveSession(null);
        return '';
      }
    }
    return authToken();
  }

  async function authenticatedFetch(url, options = {}, retry = true) {
    const token = await getValidToken();
    if (!token) throw new Error('انتهت جلسة الدخول. سجّل الدخول مجددًا للمتابعة.');
    const headers = contentTypeHeaders(Object.assign({}, options.headers || {}, { Authorization: `Bearer ${token}` }));
    let response;
    try { response = await fetch(url, Object.assign({}, options, { headers })); }
    catch (_error) { throw new Error('تعذر الاتصال بالخدمة. تحقق من الإنترنت ثم حاول مجددًا.'); }
    if (response.status === 401 && retry && await refreshSession()) return authenticatedFetch(url, options, false);
    return response;
  }

  async function requireOk(response, fallback) {
    const payload = await responsePayload(response);
    if (!response.ok) {
      const detail = payload && (payload.message || payload.msg || payload.error_description || payload.error);
      const message = detail && /[\u0600-\u06ff]/.test(String(detail)) ? String(detail) : fallback;
      throw new Error(message);
    }
    return payload;
  }

  async function restRequest(table, query, options = {}) {
    const url = `${SUPABASE_URL}/rest/v1/${table}${query || ''}`;
    const response = await authenticatedFetch(url, {
      method: options.method || 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, options.headers || {}),
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    return requireOk(response, options.fallback || 'تعذر الوصول إلى البيانات. تحقق من إعدادات Supabase وصلاحيات الحساب.');
  }

  async function getProfile() {
    if (!state.user) return;
    const rows = await restRequest('profiles', `?select=id,display_name&id=eq.${encodeURIComponent(state.user.id)}&limit=1`, { fallback: 'تعذر قراءة بيانات الحساب.' });
    const metadata = state.user.user_metadata || {};
    state.displayName = rows && rows[0] && rows[0].display_name || metadata.display_name || metadata.full_name || metadata.name || state.user.email || 'طالب';
  }

  async function restoreAuth() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const fragmentToken = hash.get('access_token');
    if (fragmentToken) {
      const expiresIn = Number(hash.get('expires_in')) || 3600;
      saveSession({
        access_token: fragmentToken,
        refresh_token: hash.get('refresh_token') || '',
        token_type: hash.get('token_type') || 'bearer',
        expires_in: expiresIn,
        expires_at: Number(hash.get('expires_at')) || Math.floor(Date.now() / 1000) + expiresIn,
      });
      history.replaceState({}, document.title, `${location.pathname}${location.search}`);
    } else if (hash.get('error') || hash.get('error_description')) {
      state.authError = authErrorText(hash.get('error_description') || hash.get('error'), 'لم يكتمل تسجيل الدخول عبر Google. حاول مرة أخرى.');
      history.replaceState({}, document.title, `${location.pathname}${location.search}`);
    }

    if (!state.session) state.session = readSession();
    if (state.session) {
      if (Number(state.session.expires_at || 0) * 1000 < Date.now() + 45_000) await refreshSession();
      if (state.session && authToken()) {
        try {
          const user = await authRequest('/auth/v1/user', { method: 'GET', withToken: true });
          if (user && user.id) {
            state.user = user;
            state.session.user = user;
            saveSession(state.session);
            try { await getProfile(); } catch (_error) {
              const metadata = user.user_metadata || {};
              state.displayName = metadata.display_name || metadata.full_name || metadata.name || user.email || 'طالب';
            }
          } else saveSession(null);
        } catch (_error) {
          saveSession(null);
        }
      }
    }
    loadWorkspace();
    state.authReady = true;
    state.page = routeFromLocation();

    if (state.page === 'callback') {
      if (state.user) {
        const destination = safeReturnPath();
        navigate(destination, true);
      } else if (!state.authError) {
        state.authError = 'لم نتمكن من تأكيد جلسة Google. حاول تسجيل الدخول مرة أخرى.';
        render();
      }
      return;
    }
    render();
    loadRouteData();
  }

  function safeReturnPath() {
    let value = '/';
    try { value = sessionStorage.getItem(RETURN_KEY) || '/'; sessionStorage.removeItem(RETURN_KEY); } catch (_error) { /* ignore */ }
    return /^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(value) ? value : '/';
  }

  function googleSignIn() {
    try { sessionStorage.setItem(RETURN_KEY, location.pathname === '/login' ? '/' : location.pathname); } catch (_error) { /* ignore */ }
    const redirectTo = new URL(relativePath('/auth/callback'), location.href).toString();
    const authorize = new URL(`${SUPABASE_URL}/auth/v1/authorize`);
    authorize.searchParams.set('provider', 'google');
    authorize.searchParams.set('redirect_to', redirectTo);
    authorize.searchParams.set('flow_type', 'implicit');
    authorize.searchParams.set('response_type', 'token');
    location.assign(authorize.toString());
  }

  function doLogout() {
    const token = authToken();
    if (token) {
      fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: contentTypeHeaders({ Authorization: `Bearer ${token}` }) }).catch(() => undefined);
    }
    saveSession(null);
    try { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem(RETURN_KEY); } catch (_error) { /* ignore */ }
    state.displayName = 'الطالب';
    state.recentLessons = [];
    state.libraryLessons = [];
    navigate('/', true);
  }

  function sidebar(active) {
    const links = [
      ['home', '/', '⌂', 'لوحة الدراسة'],
      ['library', '/library', '▤', 'مكتبة الدروس'],
      ['progress', '/progress', '◒', 'التقدم الدراسي'],
      ['schedule', '/schedule', '◷', 'جدول المذاكرة'],
      ['tasks', '/tasks', '✓', 'المهام'],
      ['profile', '/profile', '○', 'الحساب الشخصي'],
    ];
    return `<aside class="sidebar"><a class="brand-lockup" data-route="/" href="${relativePath('')}">${brandMark()}<span class="brand-word"><strong>مِسمع</strong><small>منصة الفهم والمراجعة</small></span></a><p class="sidebar-label">مساحتك الدراسية</p><nav class="side-navigation" aria-label="التنقل الرئيسي">${links.map(([key, route, icon, title]) => `<a class="side-link${active === key ? ' active' : ''}" data-route="${route}" href="${relativePath(route)}"${active === key ? ' aria-current="page"' : ''}><span class="nav-symbol" aria-hidden="true">${icon}</span><span class="nav-label">${title}</span></a>`).join('')}</nav><section class="sidebar-note"><span class="sidebar-note-icon">ن</span><div><b>نُبرة معك</b><p>مراجعة دقيقة، بلغة واضحة، وفي الوقت المناسب.</p></div></section><div class="sidebar-bottom"><i class="online-dot"></i><span>مساحتك محفوظة وآمنة</span></div></aside>`;
  }

  function mascotWidget() {
    const messages = state.widgetMessages.length ? state.widgetMessages : [{ role: 'assistant', content: state.lesson ? `أنا نُبرة. يمكنني شرح «${state.lesson.title}»، أو اختبار فهمك، أو توضيح نقطة صعبة.` : 'أنا نُبرة، رفيقتك للمراجعة. افتح درسًا كي أجيب عن أسئلتك بدقة.' }];
    const rows = messages.slice(-5).map((message) => `<div class="mascot-message ${message.role === 'user' ? 'user' : 'assistant'}"><span>${escapeHtml(message.content)}</span>${message.role === 'assistant' ? `<button type="button" class="speech-mini" data-action="speak-text" data-speech="${escapeHtml(message.content)}" aria-label="تشغيل الرد صوتيًا">◖</button>` : ''}</div>`).join('');
    return `<div class="mascot-widget${state.widgetOpen ? ' open' : ''}"><button class="mascot-launcher" type="button" data-action="toggle-mascot" aria-expanded="${state.widgetOpen ? 'true' : 'false'}" aria-label="فتح محادثة نُبرة"><img src="${imageUrl()}" alt="نُبرة"><span class="mascot-pulse"></span></button>${state.widgetOpen ? `<section class="mascot-panel" aria-label="محادثة نُبرة"><header><div class="mascot-panel-avatar"><img src="${imageUrl()}" alt=""></div><div><b>نُبرة</b><small>رفيقة المراجعة الذكية</small></div><button type="button" class="widget-close" data-action="toggle-mascot" aria-label="إغلاق المحادثة">×</button></header><div class="mascot-messages" role="log" aria-live="polite">${rows}</div>${state.widgetError ? `<p class="widget-error">${escapeHtml(state.widgetError)}</p>` : ''}<form class="mascot-form" id="mascot-chat-form"><input name="message" maxlength="2000" placeholder="اكتب سؤالك عن الدرس…" required ${!state.lesson || state.chatBusy ? 'disabled' : ''}><button type="submit" aria-label="إرسال السؤال" ${!state.lesson || state.chatBusy ? 'disabled' : ''}>${state.chatBusy ? '…' : '←'}</button></form></section>` : ''}</div>`;
  }

  function shell(active, title, content) {
    const userTools = state.user
      ? `<a class="user-chip" data-route="/profile" href="${relativePath('/profile')}" aria-label="فتح الحساب"><span class="user-avatar">${escapeHtml(firstName().slice(0, 1))}</span><span class="user-name">${escapeHtml(firstName())}</span></a><button class="signout-button" type="button" data-action="logout" aria-label="تسجيل الخروج" title="تسجيل الخروج">↗</button>`
      : `<a class="solid-link" data-route="/login" href="${relativePath('/login')}">تسجيل الدخول</a>`;
    return `<div class="app-shell">${sidebar(active)}<div class="main-area"><header class="topbar"><div class="topbar-context">${brandMark()}<i>·</i><b>${escapeHtml(title)}</b></div><div class="topbar-actions">${userTools}</div></header><main class="route-content">${content}</main></div>${state.user ? mascotWidget() : ''}</div>`;
  }

  function loginPage() {
    const signup = state.authMode === 'signup';
    return `<main class="auth-page"><section class="auth-showcase"><a class="auth-brand" data-route="/" href="${relativePath('')}">${brandMark()}<span class="brand-word"><strong>مِسمع</strong><small>تعلّم يبدأ بصوتك</small></span></a><div class="auth-story"><span class="auth-eyebrow">✦ مساحة لصوتك وأفكارك</span><h1>كلما شرحت<br><em>ازداد فهمك.</em></h1><p>اشرح ما تتذكره بصوتك، ثم راجعه في درس منظم يساعدك على التعلّم بفاعلية.</p><div class="auth-mascot-scene"><span class="mascot-orbit orbit-one"></span><span class="mascot-orbit orbit-two"></span><span class="mascot-halo"></span><img class="auth-mascot mascot-photo" src="${imageUrl()}" alt="نُبرة، رفيقة المراجعة"><div class="mascot-caption"><b>نُبرة</b><span>معك خطوةً بخطوة</span></div><div class="mascot-thought">هل نراجع الفكرة معًا؟</div></div><div class="auth-proof"><i></i> مساحة مذاكرة شخصية، على إيقاعك</div></div></section><section class="auth-form-side"><div class="auth-form-wrap"><div class="auth-mobile-brand">${brandMark()}<strong>مِسمع</strong></div><span class="eyebrow auth-form-eyebrow">مساحتك الدراسية</span><h2>${signup ? 'ابدأ حسابك الجديد' : 'مرحبًا بعودتك'}</h2><p class="auth-intro">${signup ? 'أنشئ حسابك وابدأ تنظيم تعلّمك.' : 'سجّل الدخول لاستكمال مراجعتك.'}</p><form class="auth-form" id="auth-form" novalidate>${signup ? `<label class="auth-field"><span>اسم العرض</span><div><span aria-hidden="true">◉</span><input name="name" autocomplete="name" maxlength="80" required minlength="2" placeholder="اسمك"></div></label>` : ''}<label class="auth-field"><span>البريد الإلكتروني</span><div><span aria-hidden="true">✉</span><input name="email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com" dir="ltr"></div></label><label class="auth-field"><span>كلمة المرور</span><div><span aria-hidden="true">⌑</span><input name="password" type="${state.showPassword ? 'text' : 'password'}" autocomplete="${signup ? 'new-password' : 'current-password'}" required minlength="6" maxlength="72" placeholder="٦ أحرف على الأقل" dir="ltr"><button class="password-toggle" type="button" data-action="toggle-password" aria-label="${state.showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}">${state.showPassword ? '◉' : '◎'}</button></div></label><div class="auth-feedback">${state.authError ? `<p class="alert-box error" role="alert">${escapeHtml(state.authError)}</p>` : ''}${state.authNotice ? `<p class="auth-notice" role="status">${escapeHtml(state.authNotice)}</p>` : ''}</div><button class="auth-submit" type="submit" ${state.authBusy ? 'disabled' : ''}>${state.authBusy ? '<span class="spinner-dot"></span> جارٍ المتابعة…' : `${signup ? 'إنشاء الحساب' : 'تسجيل الدخول'} <span aria-hidden="true">←</span>`}</button></form><div class="auth-divider"><span>أو</span></div><button class="google-button" type="button" data-action="google"><span class="google-mark">G</span> المتابعة باستخدام Google</button><div class="auth-switch"><span>${signup ? 'لديك حساب بالفعل؟' : 'ليس لديك حساب؟'}</span><button type="button" data-action="switch-auth">${signup ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}</button></div><p class="auth-footnote">باستمرارك، تستخدم مِسمع لمراجعة الدروس وتنظيم تعلّمك.</p></div></section></main>`;
  }

  function callbackPage() {
    return `<main class="callback-screen"><div class="callback-card"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><h1>${state.authError ? 'تعذّر تسجيل الدخول' : 'جارٍ إكمال تسجيل الدخول…'}</h1><p>${escapeHtml(state.authError || 'جارٍ التحقق من جلسة حسابك بأمان.')}</p>${state.authError ? `<a class="solid-link" data-route="/login" href="${relativePath('/login')}">العودة لتسجيل الدخول</a>` : '<span class="spinner-dot"></span>'}</div></main>`;
  }

  function waveform() {
    return bars.map((height, index) => `<i style="height:${height}%;animation-delay:${(index % 8) * -0.13}s"></i>`).join('');
  }

  function homePage() {
    const recent = state.recentLessons.slice(0, 3);
    const taskCount = state.tasks.filter((task) => !task.done).length;
    const scheduleCount = state.scheduleItems.length;
    const recentContent = !state.user
      ? '<p class="muted-copy">سجّل الدخول لحفظ دروسك وإدارة خطتك الدراسية.</p>'
      : state.recentBusy
        ? '<p class="muted-copy">جارٍ تحميل آخر الدروس…</p>'
        : recent.length
          ? `<div class="recent-list">${recent.map((lesson) => `<a class="recent-item" data-route="/lesson/${encodeURIComponent(lesson.id)}" href="${relativePath(`/lesson/${encodeURIComponent(lesson.id)}`)}"><span class="recent-icon">▤</span><span><b>${escapeHtml(lesson.title)}</b><small>${escapeHtml(lesson.subject)}</small></span><span aria-hidden="true">←</span></a>`).join('')}</div>`
          : '<p class="muted-copy">لم تُحفظ دروس بعد. ابدأ بإنشاء أول درس.</p>';
    const recorderPanel = `<section class="recorder-panel${state.recording ? ' is-recording' : ''}" aria-label="تسجيل شرح الدرس"><div class="recorder-topline"><span class="recorder-kicker"><b>≈</b> التسجيل الصوتي</span><span class="recording-state${state.recording ? ' live' : ''}" id="record-state"><i></i>${state.processingAudio ? 'جارٍ تحويل التسجيل' : state.recording ? `جارٍ التسجيل · ${formatElapsed(state.elapsed)}` : 'جاهز للتسجيل'}</span></div><div class="waveform${state.recording ? ' moving' : ''}" role="img" aria-label="موجة صوتية">${waveform()}</div><div class="recording-center"><button class="record-button${state.recording ? ' stop' : ''}" type="button" data-action="record" aria-label="${state.recording ? 'إيقاف التسجيل' : 'بدء التسجيل'}" ${state.processingAudio ? 'disabled' : ''}>${state.processingAudio ? '<span class="spinner-dot"></span>' : state.recording ? '■' : '●'}</button><div class="recording-caption"><strong>${state.processingAudio ? 'جارٍ تحويل صوتك إلى نص…' : state.recording ? 'تحدّث بحرية' : 'اضغط لبدء التسجيل'}</strong><span>${state.processingAudio ? 'سيظهر النص هنا للمراجعة' : state.recording ? 'اضغط مرة أخرى عند الانتهاء' : 'يمكنك شرح ما تتذكره دون إعداد مسبق'}</span></div></div><p class="recorder-footnote">يُرفع التسجيل مؤقتًا للتحويل إلى نص، ثم نحاول حذفه تلقائيًا.</p></section>`;
    const transcriptEditor = state.transcript
      ? `<section class="transcript-editor" aria-labelledby="transcript-title"><div class="transcript-title-row"><div><span class="eyebrow">التفريغ الصوتي</span><h3 id="transcript-title">النص المستخرج من تسجيلك</h3></div><button type="button" class="text-button" data-action="clear-transcript">إعادة التسجيل</button></div><p class="transcript-preview" aria-live="polite">${escapeHtml(state.transcript)}</p><div class="transcript-actions"><span>${state.transcript.length} حرف</span><button type="button" class="primary-button" data-action="analyze" ${state.analyzing || state.recording || state.processingAudio ? 'disabled' : ''}>${state.analyzing ? '<span class="spinner-dot"></span> جارٍ إعداد الشرح…' : 'حلّل الشرح وأنشئ الدرس <span aria-hidden="true">←</span>'}</button></div><p class="muted-copy">يُنشأ الدرس من تسجيلك الصوتي؛ لا حاجة إلى كتابة الشرح.</p></section>`
      : '';

    const loginCallout = !state.user ? `<div class="login-callout"><div><b>سجّل الدخول لحفظ دروسك</b><p>المكتبة والخطة الدراسية مرتبطتان بحسابك الشخصي.</p></div><a class="solid-link" data-route="/login" href="${relativePath('/login')}">تسجيل الدخول</a></div>` : '';
    return `<div class="page home-page"><header class="welcome-row"><div><span class="eyebrow">لوحة الدراسة</span><h1>مرحبًا ${escapeHtml(firstName())}،<br><span>لنحوّل الفكرة إلى فهم متين.</span></h1><p class="welcome-copy">سجّل شرحك بصوتك، ثم راجع درسًا متكاملًا واختبر فهمك.</p></div><div class="dashboard-orbit"><span class="orbit-number">${state.recentLessons.length || 0}</span><small>دروس محفوظة</small></div></header><div class="home-layout"><section class="studio-column"><div class="section-heading"><div><span class="eyebrow">إنشاء درس جديد</span><h2>ابدأ من شرحك</h2></div><span class="private-mark"><i></i> بياناتك خاصة</span></div>${recorderPanel}${transcriptEditor}${loginCallout}<div class="home-feedback">${state.homeNotice ? `<p class="status-note" role="status">${escapeHtml(state.homeNotice)}</p>` : ''}${state.homeError ? `<p class="error-note" role="alert">${escapeHtml(state.homeError)}</p>` : ''}${state.recordError ? `<p class="error-note" role="alert">${escapeHtml(state.recordError)}</p>` : ''}</div></section><aside class="support-column"><section class="overview-card"><div class="overview-card-head"><div><span class="eyebrow">ملخص المساحة</span><h2>خطة واضحة، تقدّم قابل للقياس.</h2></div><span class="overview-mark">◒</span></div><div class="overview-metrics"><a data-route="/progress" href="${relativePath('/progress')}"><b>${state.recentLessons.length}</b><small>دروس مكتملة</small></a><a data-route="/tasks" href="${relativePath('/tasks')}"><b>${taskCount}</b><small>مهام مفتوحة</small></a><a data-route="/schedule" href="${relativePath('/schedule')}"><b>${scheduleCount}</b><small>جلسات مجدولة</small></a></div><div class="quick-links"><a data-route="/library" href="${relativePath('/library')}">فتح مكتبة الدروس <span>←</span></a><a data-route="/progress" href="${relativePath('/progress')}">عرض التقدم الدراسي <span>←</span></a></div></section><section class="recent-card"><div class="recent-heading"><div><span class="eyebrow">آخر نشاط</span><h3>دروسك الأخيرة</h3></div><a data-route="/library" href="${relativePath('/library')}" aria-label="عرض المكتبة">↖</a></div>${recentContent}</section><p class="ai-disclaimer">المراجعة الذكية أداة مساعدة للتعلّم، ويُستحسن مراجعة مصادر المادة الأساسية.</p></aside></div></div>`;
  }

  function libraryPage() {
    const visible = state.libraryLessons.filter((lesson) => !state.libraryQuery || `${lesson.title} ${lesson.subject} ${lesson.transcript}`.toLocaleLowerCase('ar').includes(state.libraryQuery.toLocaleLowerCase('ar')));
    let contents = '';
    if (!state.user) contents = `<section class="empty-state"><span class="empty-state-mark">▤</span><h2>مكتبتك محفوظة لحسابك</h2><p>سجّل الدخول لفتح دروسك المحفوظة ومتابعة مراجعتك.</p><a class="solid-link" data-route="/login" href="${relativePath('/login')}">تسجيل الدخول</a></section>`;
    else if (state.libraryBusy) contents = '<div class="loading-block">جارٍ فتح مكتبتك…</div>';
    else if (state.libraryError) contents = `<section class="empty-state"><h2>تعذّر فتح المكتبة</h2><p>${escapeHtml(state.libraryError)}</p><button class="primary-button" data-action="reload-library">حاول مرة أخرى</button></section>`;
    else if (!visible.length) contents = `<section class="empty-state"><span class="empty-state-mark">▤</span><h2>${state.libraryLessons.length ? 'لا توجد دروس مطابقة' : 'لم تحفظ دروس'}</h2><p>${state.libraryLessons.length ? 'استخدم كلمات بحث أخرى.' : 'ابدأ بشرح أول درس، وسيظهر هنا بعد التحليل.'}</p>${state.libraryLessons.length ? '' : `<a class="solid-link" data-route="/" href="${relativePath('')}">ابدأ تسجيل درس</a>`}</section>`;
    else contents = `<div class="lesson-grid">${visible.map((lesson, index) => `<a class="lesson-tile" data-route="/lesson/${encodeURIComponent(lesson.id)}" href="${relativePath(`/lesson/${encodeURIComponent(lesson.id)}`)}"><span class="tile-index">${String(index + 1).padStart(2, '0')}</span><span class="tile-subject">${escapeHtml(lesson.subject || 'أخرى')}</span><h2>${escapeHtml(lesson.title || 'درس جديد')}</h2><p>${escapeHtml(lesson.study_pack && lesson.study_pack.summary || lesson.transcript.slice(0, 110))}</p><span class="tile-open">افتح الدرس <span aria-hidden="true">←</span></span></a>`).join('')}</div>`;
    return `<div class="page library-page"><header class="h1-row"><div><span class="eyebrow">دفتر دروسك الصوتي</span><h1>مكتبتك</h1><p>تجد شروحك في دروس منظّمة وجاهزة للمراجعة.</p></div><a class="solid-link" data-route="/" href="${relativePath('')}">+ سجّل درسًا جديدًا</a></header><div class="library-toolbar"><div class="library-count"><span aria-hidden="true">▤</span><span>${state.user ? `${state.libraryLessons.length} درس محفوظ` : 'مكتبتك الخاصة'}</span></div>${state.user ? `<label class="search-field"><span aria-hidden="true">⌕</span><span class="sr-only">ابحث في دروسك</span><input id="library-search" type="search" value="${escapeHtml(state.libraryQuery)}" placeholder="ابحث عن درس أو مادة…"></label>` : ''}</div>${contents}</div>`;
  }

  function parseStudyPack(input) {
    let value = input;
    if (typeof value === 'string') {
      const clean = value.replace(/^\uFEFF/, '').trim();
      const candidates = [];
      const fenced = /```(?:json)?\s*([\s\S]*?)```/gi;
      let fencedMatch;
      while ((fencedMatch = fenced.exec(clean))) candidates.push(fencedMatch[1].trim());
      candidates.push(clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim());

      const balancedObjects = (text) => {
        const objects = [];
        let start = -1; let depth = 0; let quoted = false; let escaped = false;
        for (let index = 0; index < text.length; index += 1) {
          const character = text[index];
          if (quoted) {
            if (escaped) escaped = false;
            else if (character === '\\') escaped = true;
            else if (character === '"') quoted = false;
            continue;
          }
          if (character === '"') { quoted = true; continue; }
          if (character === '{') { if (depth === 0) start = index; depth += 1; }
          else if (character === '}' && depth > 0) {
            depth -= 1;
            if (depth === 0 && start >= 0) objects.push(text.slice(start, index + 1));
          }
        }
        return objects.reverse();
      };

      for (const candidate of candidates) {
        try { value = JSON.parse(candidate); break; } catch (_error) { /* جرّب كائنًا مستخرجًا */ }
        for (const objectText of balancedObjects(candidate)) {
          try { value = JSON.parse(objectText); break; } catch (_error) { /* جرّب المرشح التالي */ }
        }
        if (value && typeof value === 'object') break;
      }
      if (typeof value === 'string') throw new Error('تنسيق نتيجة التحليل غير واضح. أعد المحاولة بعد مراجعة النص.');
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('تنسيق نتيجة التحليل غير واضح. أعد المحاولة.');
    if (!value.title && typeof value.data === 'string') return parseStudyPack(value.data);
    if (!value.title && typeof value.reply === 'string') return parseStudyPack(value.reply);
    const text = (item, fallback = '') => typeof item === 'string' && item.trim() ? item.trim() : fallback;
    const list = (items) => Array.isArray(items) ? items.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim()).slice(0, 20) : [];
    const quizItems = Array.isArray(value.quiz) ? value.quiz : Array.isArray(value.questions) ? value.questions : [];
    return {
      title: text(value.title, 'درس جديد'), subject: text(value.subject, 'أخرى'),
      summary: text(value.summary, 'لم يُنشأ ملخص لهذا الدرس بعد.'),
      lessonOverview: text(value.lessonOverview || value.overview, ''), deepExplanation: text(value.deepExplanation || value.lessonExplanation || value.explanation, ''),
      keyPoints: list(value.keyPoints), accurateNotes: list(value.accurateNotes),
      sections: Array.isArray(value.sections) ? value.sections.slice(0, 12).map((section) => ({ title: text(section && section.title), explanation: text(section && section.explanation), keyTerms: list(section && section.keyTerms) })).filter((section) => section.title || section.explanation) : [],
      misconceptions: list(value.misconceptions),
      corrections: Array.isArray(value.corrections) ? value.corrections.slice(0, 16).map((row) => ({ claim: text(row && row.claim), correction: text(row && row.correction), explanation: text(row && row.explanation) })).filter((row) => row.claim || row.correction) : [],
      quiz: quizItems.slice(0, 16).map((row, index) => ({ id: text(row && row.id, `q${index + 1}`), type: text(row && row.type, 'choice'), question: text(row && row.question), options: list(row && row.options).slice(0, 6), answer: text(row && row.answer), acceptedAnswers: list(row && row.acceptedAnswers).slice(0, 8), explanation: text(row && row.explanation) })).filter((row) => row.question && row.answer),
    };
  }

  function studyList(items, className = '') {
    if (!items || !items.length) return '<p class="muted-copy">لا توجد عناصر إضافية في هذا القسم.</p>';
    return `<ul class="study-list ${className}">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
  }

  function buildQuizMarkup(pack) {
    const answeredCount = pack.quiz.filter((question) => state.quizAnswers[question.id]).length;
    const correctCount = pack.quiz.filter((question) => state.quizAnswers[question.id]?.correct).length;
    const complete = pack.quiz.length > 0 && answeredCount === pack.quiz.length;
    const question = pack.quiz[state.quizStep];
    if (!question) {
      if (!pack.quiz.length) return '<p class="muted-copy">لا توجد أسئلة جاهزة لهذا الدرس.</p>';
      if (!complete) return '<p class="muted-copy">أكمل الإجابة عن الأسئلة لعرض النتيجة.</p>';
      return `<div class="quiz-result final" role="status"><b>نتيجتك: ${correctCount} من ${pack.quiz.length}</b><span>${correctCount === pack.quiz.length ? 'أداء ممتاز. حافظ على هذا المستوى.' : 'راجع التفسيرات ثم أعد الاختبار لترسيخ الفهم.'}</span><button type="button" class="text-button" data-action="retry-quiz">إعادة الاختبار</button></div>`;
    }

    const answer = state.quizAnswers[question.id];
    const questionTypeLabel = ({ choice: 'اختيار من متعدد', fill: 'إكمال', short: 'إجابة قصيرة', truefalse: 'صح أم خطأ' })[question.type] || 'سؤال تفاعلي';
    const options = question.options.length
      ? `<div class="quiz-options">${question.options.map((option) => {
        const selected = answer ? answer.value === option : state.quizDraft === option;
        return `<label class="quiz-option${answer && selected ? (answer.correct ? ' correct' : ' wrong') : ''}"><input type="radio" name="quiz-answer" value="${escapeHtml(option)}" ${selected ? 'checked' : ''} ${answer || state.quizBusy ? 'disabled' : ''}><span>${escapeHtml(option)}</span></label>`;
      }).join('')}</div>`
      : `<textarea class="quiz-text-answer" name="quiz-answer" rows="3" placeholder="اكتب إجابتك هنا…" ${answer || state.quizBusy ? 'disabled' : ''}>${escapeHtml(answer ? answer.value : state.quizDraft)}</textarea>`;
    const progress = Math.round(((state.quizStep + (answer ? 1 : 0)) / pack.quiz.length) * 100);
    const resultDetails = answer
      ? `<p class="quiz-explanation ${answer.correct ? 'good' : 'bad'}" role="status"><b>${answer.correct ? 'إجابة صحيحة.' : 'إجابة غير صحيحة.'}</b> ${answer.aiFeedback ? `${escapeHtml(answer.aiFeedback)} ` : ''}${!answer.correct ? `الإجابة النموذجية: ${escapeHtml(question.answer)}. ` : ''}${escapeHtml(question.explanation)}</p><button type="button" class="primary-button quiz-next" data-action="${state.quizStep + 1 < pack.quiz.length ? 'next-quiz' : 'show-quiz-result'}">${state.quizStep + 1 < pack.quiz.length ? 'السؤال التالي ←' : 'عرض النتيجة'}</button>`
      : `<button type="submit" class="primary-button" ${state.quizBusy ? 'disabled' : ''}>${state.quizBusy ? '<span class="spinner-dot"></span> جارٍ تصحيح الإجابة…' : 'تأكيد الإجابة'}</button>`;
    return `<div class="quiz-progress"><span>السؤال ${state.quizStep + 1} من ${pack.quiz.length}</span><i><b style="width:${progress}%"></b></i></div><form class="quiz-question" id="quiz-answer-form"><h3>${escapeHtml(question.question)}</h3><p class="question-type">${questionTypeLabel}${question.options.length ? '' : ' · تقييم ذكي'}</p>${options}${state.quizFeedback ? `<p class="quiz-feedback" role="alert">${escapeHtml(state.quizFeedback)}</p>` : ''}${state.quizBusy ? '<p class="quiz-evaluation-note" role="status">جارٍ تقييم إجابتك من حيث المعنى، وليس تطابق الكلمات فقط.</p>' : ''}${resultDetails}</form>`;
  }

  function lessonPage() {
    if (state.lessonBusy) return shell('library', 'مراجعة الدرس', '<div class="page loading-block">جارٍ فتح الدرس…</div>');
    if (state.lessonError || !state.lesson) return shell('library', 'مراجعة الدرس', `<div class="page"><section class="empty-state"><h2>تعذّر فتح الدرس</h2><p>${escapeHtml(state.lessonError || 'الدرس غير موجود أو غير متاح لهذا الحساب.')}</p>${!state.user ? `<a class="solid-link" data-route="/login" href="${relativePath('/login')}">تسجيل الدخول</a>` : ''}<a class="text-button" data-route="/library" href="${relativePath('/library')}">العودة إلى المكتبة</a></section></div>`);
    const lesson = state.lesson; const pack = lesson.study_pack; const isDraft = lesson.id === 'draft';
    const corrections = pack.corrections.length ? pack.corrections.map((row) => `<div class="correction-item"><b>مراجعة المفهوم</b><p><strong>ما ورد في الشرح:</strong> ${escapeHtml(row.claim)}</p><p><strong>الصياغة الأدق:</strong> ${escapeHtml(row.correction)}</p>${row.explanation ? `<p>${escapeHtml(row.explanation)}</p>` : ''}</div>`).join('') : '<p class="muted-copy">لم يظهر في الشرح خطأ واضح يحتاج إلى تصحيح.</p>';
    const quizMarkup = buildQuizMarkup(pack);
    const sectionCards = pack.sections.length ? pack.sections.map((section) => `<article class="deep-section"><h3>${escapeHtml(section.title)}</h3><p>${escapeHtml(section.explanation)}</p>${section.keyTerms.length ? `<div class="term-list">${section.keyTerms.map((term) => `<span>${escapeHtml(term)}</span>`).join('')}</div>` : ''}</article>`).join('') : '';
    const draftAlert = isDraft ? `<p class="draft-notice" role="alert">${escapeHtml(lesson.saveError || 'التحليل جاهز، لكن الدرس غير محفوظ في المكتبة بعد.')}</p>` : '';
    const speechNotice = state.speechNotice ? `<p class="status-note speech-notice" role="status">${escapeHtml(state.speechNotice)}</p>` : '';
    return shell('library', 'مراجعة الدرس', `<div class="page lesson-page"><a class="back-link" data-route="${isDraft ? '/' : '/library'}" href="${relativePath(isDraft ? '/' : '/library')}"><span aria-hidden="true">→</span> ${isDraft ? 'مساحة التسجيل' : 'مكتبة الدروس'}</a><header class="lesson-hero"><div class="lesson-hero-top"><span class="eyebrow">${escapeHtml(lesson.subject)} <i></i> درس شامل</span><button type="button" class="outline-button speak-lesson" data-action="speak-lesson">${state.speechActive ? 'إيقاف القراءة' : 'استمع إلى الشرح ◖'}</button></div><h1>${escapeHtml(lesson.title)}</h1><p>${escapeHtml(pack.summary)}</p><span class="lesson-date">${formatDate(lesson.created_at)}${isDraft ? '<em>غير محفوظ</em>' : ''}</span></header>${draftAlert}${speechNotice}<div class="lesson-layout"><div class="lesson-main-column"><section class="study-section highlight-section"><h2><span>✦</span> نظرة عامة على الدرس</h2><p class="summary-copy">${escapeHtml(pack.lessonOverview || pack.summary)}</p>${pack.deepExplanation ? `<div class="deep-explanation"><b>الشرح المتعمق</b><p>${escapeHtml(pack.deepExplanation)}</p></div>` : ''}</section>${sectionCards}<section class="study-section"><h2><span>◈</span> المفاهيم الأساسية</h2>${studyList(pack.keyPoints)}</section><section class="study-section"><h2><span>✓</span> ما أتقنته في شرحك</h2>${studyList(pack.accurateNotes, 'accurate')}</section><section class="study-section"><h2><span>↻</span> تصحيح المفاهيم</h2>${corrections}</section>${pack.misconceptions.length ? `<section class="study-section"><h2><span>!</span> تنبيهات شائعة</h2>${studyList(pack.misconceptions, 'misconceptions')}</section>` : ''}<section class="study-section transcript-section"><details><summary>عرض الشرح الأصلي</summary><p>${escapeHtml(lesson.transcript)}</p></details></section></div><aside class="lesson-side-column"><section class="quiz-card"><header><span class="eyebrow">اختبار الدرس كاملًا</span><h2>اختبر فهمك</h2><p>يظهر سؤال واحد في كل مرة مع تفسير فوري للإجابة.</p></header><div class="quiz-content">${quizMarkup}</div></section></aside></div></div>`);
  }

  function progressPage() {
    const total = state.libraryLessons.length || state.recentLessons.length;
    const studied = Math.min(total * 18, 100);
    const completedTasks = state.tasks.filter((task) => task.done).length;
    return shell('progress', 'التقدم الدراسي', `<div class="page progress-page"><header class="h1-row"><div><span class="eyebrow">لوحة القياس</span><h1>التقدم الدراسي</h1><p>رؤية هادئة لما أنجزته وما يستحق تركيزك التالي.</p></div><a class="solid-link" data-route="/" href="${relativePath('/')}">إنشاء درس جديد</a></header><div class="progress-grid"><section class="progress-hero-card"><div><span class="eyebrow">مؤشر الاستمرارية</span><h2>${studied}%</h2><p>تقدّم مبدئي مبني على الدروس المحفوظة والمهام المنجزة.</p></div><div class="progress-ring" style="--progress:${studied}%"><span>${total}<small>درسًا</small></span></div></section><section class="progress-stat-card"><span>الدروس المحفوظة</span><b>${total}</b><small>مراجعة مكتملة في مكتبتك</small></section><section class="progress-stat-card"><span>المهام المنجزة</span><b>${completedTasks}</b><small>من إجمالي ${state.tasks.length} مهمة</small></section></div><section class="study-section progress-guidance"><h2><span>◒</span> الخطوة المقترحة</h2><p>${total ? 'اختر درسًا من المكتبة وأعد الاختبار مرة أخرى لترسيخ المفاهيم.' : 'أنشئ أول درس ليظهر سجل تقدمك هنا.'}</p><a class="text-button" data-route="${total ? '/library' : '/'}" href="${relativePath(total ? '/library' : '/')}">${total ? 'الانتقال إلى المكتبة ←' : 'إنشاء أول درس ←'}</a></section></div>`);
  }

  function schedulePage() {
    const sorted = [...state.scheduleItems].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    return shell('schedule', 'جدول المذاكرة', `<div class="page schedule-page"><header class="h1-row"><div><span class="eyebrow">تنظيم الوقت</span><h1>جدول المذاكرة</h1><p>حدّد جلساتك القادمة، واترك لنُبرة مهمة تذكيرك بالتركيز.</p></div></header><div class="planner-layout"><section class="planner-form-card"><h2>إضافة جلسة</h2><form id="schedule-form" class="planner-form"><label><span>عنوان الجلسة</span><input name="title" maxlength="100" required placeholder="مراجعة درس العلوم"></label><div class="planner-row"><label><span>التاريخ</span><input name="date" type="date" required></label><label><span>الوقت</span><input name="time" type="time" required></label></div><label><span>المدة بالدقائق</span><input name="duration" type="number" min="10" max="360" value="45" required></label><button class="primary-button" type="submit">إضافة إلى الجدول <span>←</span></button></form></section><section class="planner-list-card"><div class="planner-list-head"><div><span class="eyebrow">الجلسات القادمة</span><h2>${sorted.length} جلسة</h2></div></div>${sorted.length ? `<div class="schedule-list">${sorted.map((item, index) => `<article class="schedule-item"><span class="schedule-date">${escapeHtml(item.date)}<b>${escapeHtml(item.time)}</b></span><div><b>${escapeHtml(item.title)}</b><small>${item.duration} دقيقة</small></div><button type="button" class="icon-button" data-action="delete-schedule" data-index="${state.scheduleItems.indexOf(item)}" aria-label="حذف الجلسة">×</button></article>`).join('')}</div>` : '<div class="empty-inline"><b>لا توجد جلسات مجدولة.</b><span>أضف أول جلسة لتكوين إيقاع ثابت للمذاكرة.</span></div>'}</section></div></div>`);
  }

  function tasksPage() {
    return shell('tasks', 'المهام', `<div class="page tasks-page"><header class="h1-row"><div><span class="eyebrow">قائمة التنفيذ</span><h1>المهام الدراسية</h1><p>قسّم أهدافك إلى خطوات صغيرة يمكن إنجازها بوضوح.</p></div></header><section class="task-create-card"><form id="task-form" class="task-form"><input name="title" maxlength="120" required placeholder="أضف مهمة جديدة…"><input name="subject" maxlength="60" placeholder="المادة أو الدرس"><input name="due" type="date" aria-label="تاريخ الاستحقاق"><button class="primary-button" type="submit">إضافة المهمة</button></form></section><section class="task-list-card"><div class="task-list-head"><div><span class="eyebrow">قائمة اليوم</span><h2>${state.tasks.filter((task) => !task.done).length} مهام مفتوحة</h2></div><span class="task-total">${state.tasks.length} إجمالي</span></div>${state.tasks.length ? `<div class="task-list">${state.tasks.map((task, index) => `<article class="task-item${task.done ? ' done' : ''}"><button class="task-check" type="button" data-action="toggle-task" data-index="${index}" aria-label="${task.done ? 'إعادة فتح المهمة' : 'إنهاء المهمة'}">${task.done ? '✓' : ''}</button><div><b>${escapeHtml(task.title)}</b><small>${escapeHtml(task.subject || 'مهمة عامة')}${task.due ? ` · الاستحقاق ${escapeHtml(task.due)}` : ''}</small></div><button type="button" class="icon-button" data-action="delete-task" data-index="${index}" aria-label="حذف المهمة">×</button></article>`).join('')}</div>` : '<div class="empty-inline"><b>قائمة المهام فارغة.</b><span>أضف مهمة واحدة واضحة لتبدأ.</span></div>'}</section></div>`);
  }

  function profilePage() {
    if (!state.user) return shell('profile', 'حسابك', `<div class="page"><section class="empty-state"><h2>سجّل الدخول لإدارة حسابك</h2><p>يمكنك تحديث اسم العرض أو تسجيل الخروج من حسابك.</p><a class="solid-link" data-route="/login" href="${relativePath('/login')}">تسجيل الدخول</a></section></div>`);
    return shell('profile', 'حسابك', `<div class="page profile-page"><header class="h1-row"><div><span class="eyebrow">مساحتك الشخصية</span><h1>حسابك</h1><p>إدارة بيانات حسابك ومكتبتك الخاصة.</p></div></header><section class="profile-card"><div class="profile-heading"><span class="profile-avatar">${escapeHtml(firstName().slice(0, 1))}</span><div><h2>${escapeHtml(state.displayName || 'طالب')}</h2><p>حساب مِسمع الدراسي</p></div></div><form class="profile-form" id="profile-form"><label class="profile-field"><span>اسم العرض</span><input name="displayName" value="${escapeHtml(state.displayName)}" maxlength="80" minlength="2" required></label><label class="profile-field"><span>البريد الإلكتروني</span><span class="profile-email">${escapeHtml(state.user.email || '')}</span></label><div class="home-feedback">${state.profileError ? `<p class="error-note" role="alert">${escapeHtml(state.profileError)}</p>` : ''}${state.profileNotice ? `<p class="status-note" role="status">${escapeHtml(state.profileNotice)}</p>` : ''}</div><div class="profile-actions"><button class="outline-button" type="button" data-action="logout">تسجيل الخروج</button><button class="primary-button" type="submit" ${state.profileBusy ? 'disabled' : ''}>${state.profileBusy ? '<span class="spinner-dot"></span> جارٍ الحفظ…' : 'حفظ التغييرات'}</button></div></form></section></div>`);
  }

  function render() {
    if (!root) return;
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    root.setAttribute('aria-busy', state.authReady ? 'false' : 'true');
    if (!state.authReady) {
      root.innerHTML = '<div class="boot-message">مِسمع يجهّز مساحتك…</div>';
      return;
    }
    if (state.page === 'login') root.innerHTML = loginPage();
    else if (state.page === 'callback') root.innerHTML = callbackPage();
    else if (state.page === 'home') root.innerHTML = shell('home', 'مساحة التسجيل', homePage());
    else if (state.page === 'library') root.innerHTML = shell('library', 'مكتبة الدروس', libraryPage());
    else if (state.page === 'lesson') root.innerHTML = lessonPage();
    else if (state.page === 'progress') root.innerHTML = progressPage();
    else if (state.page === 'schedule') root.innerHTML = schedulePage();
    else if (state.page === 'tasks') root.innerHTML = tasksPage();
    else if (state.page === 'profile') root.innerHTML = profilePage();
    else root.innerHTML = shell('home', 'مساحة التسجيل', homePage());
    bindRenderedElements();
    document.querySelectorAll('.mascot-photo').forEach((image) => image.addEventListener('error', () => {
      const frame = image.closest('.mascot-frame');
      if (frame) frame.classList.add('is-missing');
      if (image.classList.contains('auth-mascot')) image.hidden = true;
    }, { once: true }));
    const messages = document.getElementById('chat-messages');
    if (messages) messages.scrollTop = messages.scrollHeight;
  }

  function bindRenderedElements() {
    root.querySelectorAll('[data-route]').forEach((link) => link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(link.getAttribute('data-route'));
    }));
    root.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', async (event) => {
      const action = button.getAttribute('data-action');
      if (action === 'logout') doLogout();
      else if (action === 'google') googleSignIn();
      else if (action === 'switch-auth') {
        state.authMode = state.authMode === 'login' ? 'signup' : 'login';
        state.authError = ''; state.authNotice = ''; render();
      } else if (action === 'toggle-password') { state.showPassword = !state.showPassword; render(); }
      else if (action === 'record') {
        if (state.recording) stopRecording();
        else await startRecording();
      } else if (action === 'clear-transcript') {
        state.transcript = ''; state.homeError = ''; state.homeNotice = ''; render();
      } else if (action === 'analyze') analyzeAndSave();
      else if (action === 'reload-library') loadLibrary(true);
      else if (action === 'toggle-mascot') { state.widgetOpen = !state.widgetOpen; render(); }
      else if (action === 'speak-text') speakText(button.getAttribute('data-speech') || '');
      else if (action === 'speak-lesson') { if (state.speechActive && 'speechSynthesis' in window) { window.speechSynthesis.cancel(); state.speechActive = false; state.speechQueue = []; } else speakText(lessonNarrationText(state.lesson)); render(); }
      else if (action === 'submit-quiz-answer') submitQuizAnswer();
      else if (action === 'next-quiz') { state.quizStep += 1; state.quizDraft = ''; state.quizFeedback = ''; render(); }
      else if (action === 'show-quiz-result') { state.quizStep = state.lesson ? state.lesson.study_pack.quiz.length : state.quizStep; render(); }
      else if (action === 'retry-quiz') { state.quizRequestToken += 1; state.quizBusy = false; state.quizAnswers = {}; state.quizStep = 0; state.quizDraft = ''; state.quizFeedback = ''; render(); }
      else if (action === 'delete-schedule') { state.scheduleItems.splice(Number(button.dataset.index), 1); writeWorkspace('schedule', state.scheduleItems); render(); }
      else if (action === 'toggle-task') { const task = state.tasks[Number(button.dataset.index)]; if (task) task.done = !task.done; writeWorkspace('tasks', state.tasks); render(); }
      else if (action === 'delete-task') { state.tasks.splice(Number(button.dataset.index), 1); writeWorkspace('tasks', state.tasks); render(); }
    }));
    const authForm = document.getElementById('auth-form');
    if (authForm) authForm.addEventListener('submit', submitAuth);
    const search = document.getElementById('library-search');
    if (search) search.addEventListener('input', () => {
      state.libraryQuery = search.value;
      const current = search.selectionStart;
      render();
      const updated = document.getElementById('library-search');
      if (updated) { updated.focus(); updated.setSelectionRange(current, current); }
    });
    root.querySelectorAll('[data-quiz-id]').forEach((option) => option.addEventListener('change', () => {
      state.quizAnswers[option.getAttribute('data-quiz-id')] = Number(option.value);
      render();
    }));
    const quizRetry = document.getElementById('quiz-retry');
    if (quizRetry) quizRetry.addEventListener('click', () => { state.quizAnswers = {}; render(); });
    const chatForm = document.getElementById('chat-form');
    if (chatForm) chatForm.addEventListener('submit', submitChat);
    const mascotForm = document.getElementById('mascot-chat-form');
    if (mascotForm) mascotForm.addEventListener('submit', submitMascotChat);
    const quizForm = document.getElementById('quiz-answer-form');
    if (quizForm) quizForm.addEventListener('submit', (event) => { event.preventDefault(); submitQuizAnswer(event.currentTarget); });
    const scheduleForm = document.getElementById('schedule-form');
    if (scheduleForm) scheduleForm.addEventListener('submit', submitSchedule);
    const taskForm = document.getElementById('task-form');
    if (taskForm) taskForm.addEventListener('submit', submitTask);
    const profileForm = document.getElementById('profile-form');
    if (profileForm) profileForm.addEventListener('submit', submitProfile);
  }

  function loadRouteData() {
    if (!state.authReady) return;
    if (state.page === 'home' && state.user) loadRecent();
    if ((state.page === 'library' || state.page === 'progress') && state.user) loadLibrary();
    if (state.page === 'lesson') loadLesson(state.currentLessonId);
    if (state.page === 'profile' && state.user && !state.displayName) getProfile().then(render).catch(() => undefined);
  }

  async function submitAuth(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim();
    const password = String(form.get('password') || '');
    const name = String(form.get('name') || '').trim();
    state.authError = ''; state.authNotice = '';
    if (state.authMode === 'signup' && name.length < 2) { state.authError = 'اكتب اسمًا من حرفين على الأقل.'; render(); return; }
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) { state.authError = 'اكتب بريدًا إلكترونيًا صحيحًا.'; render(); return; }
    if (password.length < 6) { state.authError = 'يجب أن تتكون كلمة المرور من ستة أحرف على الأقل.'; render(); return; }
    state.authBusy = true; render();
    try {
      if (state.authMode === 'signup') {
        const callback = new URL(relativePath('/auth/callback'), location.href).toString();
        const payload = await authRequest(`/auth/v1/signup?redirect_to=${encodeURIComponent(callback)}`, {
          method: 'POST', body: JSON.stringify({ email, password, data: { full_name: name, display_name: name } }),
        });
        if (payload && payload.access_token) {
          saveSession(payload); state.user = payload.user || null;
          if (state.user) { try { await getProfile(); } catch (_error) { state.displayName = name; } }
          navigate(safeReturnPath(), true); return;
        }
        state.authNotice = 'تم إنشاء الحساب. افتح رسالة التأكيد التي وصلت إلى بريدك الإلكتروني لاستكمال الدخول.';
      } else {
        const payload = await authRequest('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) });
        if (!payload || !payload.access_token) throw new Error('لم تصل جلسة دخول صالحة من خدمة الحسابات.');
        saveSession(payload); state.user = payload.user || null;
        if (state.user) { try { await getProfile(); } catch (_error) { state.displayName = state.user.email || 'طالب'; } }
        navigate(safeReturnPath(), true); return;
      }
    } catch (error) {
      state.authError = authErrorText(error && error.message, error && error.message || 'تعذر تسجيل الدخول. حاول مرة أخرى.');
    } finally {
      state.authBusy = false;
      render();
    }
  }

  async function loadRecent() {
    if (!state.user || state.recentBusy) return;
    state.recentBusy = true;
    try {
      const rows = await restRequest('voice_lessons', `?select=${encodeURIComponent(FIELDS)}&order=created_at.desc&limit=3`);
      state.recentLessons = Array.isArray(rows) ? rows : [];
    } catch (_error) {
      state.recentLessons = [];
    } finally {
      state.recentBusy = false;
      if (state.page === 'home') render();
    }
  }

  async function loadLibrary(force = false) {
    if (!state.user || (state.libraryBusy && !force)) return;
    state.libraryBusy = true; state.libraryError = '';
    if (state.page === 'library') render();
    try {
      const rows = await restRequest('voice_lessons', `?select=${encodeURIComponent(FIELDS)}&order=created_at.desc&limit=40`);
      state.libraryLessons = Array.isArray(rows) ? rows : [];
    } catch (error) {
      state.libraryError = error && error.message || 'تعذر قراءة المكتبة.';
    } finally {
      state.libraryBusy = false;
      if (state.page === 'library') render();
    }
  }

  async function loadLesson(id) {
    if (!id) return;
    state.lesson = null; state.lessonError = '';
    if (id === 'draft') {
      try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (!raw) throw new Error('المسودة غير موجودة في هذه الجلسة. ارجع لمساحة التسجيل وأنشئ التحليل من جديد.');
        const draft = JSON.parse(raw);
        const pack = parseStudyPack(draft.study_pack);
        state.lesson = { id: 'draft', user_id: state.user && state.user.id || '', title: draft.title || pack.title, subject: draft.subject || pack.subject, transcript: draft.transcript || '', study_pack: pack, created_at: draft.created_at || new Date().toISOString(), saveError: draft.saveError || '' };
      } catch (error) { state.lessonError = error.message || 'تعذر فتح المسودة.'; }
      state.lessonBusy = false;
      if (state.page === 'lesson') render();
      return;
    }
    if (!state.user) {
      state.lessonBusy = false;
      state.lessonError = 'سجّل الدخول بالحساب الذي حفظ هذا الدرس.';
      render();
      return;
    }
    state.lessonBusy = true; render();
    try {
      const rows = await restRequest('voice_lessons', `?select=${encodeURIComponent(FIELDS)}&id=eq.${encodeURIComponent(id)}&limit=1`);
      if (!rows || !rows[0]) throw new Error('الدرس غير موجود أو غير متاح لهذا الحساب.');
      const row = rows[0];
      row.study_pack = parseStudyPack(row.study_pack);
      state.lesson = row;
      const messages = await restRequest('voice_lesson_messages', `?select=id,user_id,lesson_id,role,content,created_at&lesson_id=eq.${encodeURIComponent(id)}&order=created_at.asc&limit=60`).catch(() => []);
      state.lessonMessages = Array.isArray(messages) ? messages : [];
    } catch (error) {
      state.lessonError = error && error.message || 'تعذر قراءة الدرس.';
    } finally {
      state.lessonBusy = false;
      if (state.page === 'lesson') render();
    }
  }

  function formatElapsed(seconds) {
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function preferredMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    return ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type)) || '';
  }

  function extensionFor(mime) {
    if (mime.includes('ogg')) return 'ogg';
    if (mime.includes('mp4')) return 'm4a';
    return 'webm';
  }

  async function startRecording() {
    state.recordError = ''; state.homeError = ''; state.homeNotice = ''; state.transcript = '';
    if (!state.user) { navigate('/login'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      state.recordError = 'المتصفح لا يدعم تسجيل الصوت. جرّب متصفحًا حديثًا مثل كروم أو فايرفوكس.'; render(); return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      state.stream = stream;
      state.audioChunks = [];
      const mimeType = preferredMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      state.recorder = recorder;
      recorder.ondataavailable = (event) => { if (event.data && event.data.size) state.audioChunks.push(event.data); };
      recorder.onerror = () => { state.recordError = 'حدثت مشكلة أثناء التسجيل. يُرجى المحاولة مجددًا.'; state.recording = false; stopTracks(); render(); };
      recorder.onstop = () => processRecording(recorder);
      recorder.start(500);
      state.elapsed = 0;
      state.recording = true;
      state.recordTimer = window.setInterval(() => {
        state.elapsed += 1;
        const label = document.getElementById('record-state');
        if (label && state.recording) label.innerHTML = `<i></i>جارٍ التسجيل · ${formatElapsed(state.elapsed)}`;
      }, 1000);
      render();
    } catch (error) {
      const denied = error && (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError');
      state.recordError = denied
        ? 'لم يحصل مِسمع على إذن استخدام الميكروفون. فعّل الإذن من إعدادات المتصفح ثم أعد المحاولة.'
        : 'تعذر تشغيل الميكروفون. تأكد من توصيله وأن الصفحة مفتوحة عبر اتصال آمن.';
      state.recording = false;
      stopTracks(); render();
    }
  }

  function stopTracks() {
    if (state.recordTimer) window.clearInterval(state.recordTimer);
    state.recordTimer = null;
    if (state.stream) state.stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
  }

  function stopRecording() {
    if (state.recorder && state.recorder.state === 'recording') state.recorder.stop();
  }

  async function storageRequest(path, method, body, blob) {
    const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${await getValidToken()}` };
    if (blob) {
      headers['Content-Type'] = blob.type || 'audio/webm';
      headers['Cache-Control'] = 'max-age=60';
      headers['x-upsert'] = 'false';
    } else {
      headers['Content-Type'] = 'application/json';
    }
    let response;
    try { response = await fetch(`${SUPABASE_URL}/storage/v1${path}`, { method, headers, body: blob || (body === undefined ? undefined : JSON.stringify(body)) }); }
    catch (_error) { throw new Error('تعذر الاتصال بتخزين Supabase. تحقق من الإنترنت ثم حاول مجددًا.'); }
    const payload = await responsePayload(response);
    if (!response.ok) {
      const errorText = payload && (payload.message || payload.error || payload.msg);
      throw new Error(errorText && /[\u0600-\u06ff]/.test(String(errorText)) ? String(errorText) : 'تعذر رفع التسجيل أو إنشاء رابطه المؤقت. تأكد من تفعيل إعدادات التخزين وسياسات الوصول في Supabase.');
    }
    return payload;
  }

  function findTranscript(value, depth = 0) {
    if (depth > 4 || value == null) return '';
    if (typeof value === 'string') return value.trim();
    if (Array.isArray(value)) {
      for (const item of value) { const result = findTranscript(item, depth + 1); if (result) return result; }
      return '';
    }
    if (typeof value !== 'object') return '';
    for (const key of ['transcript', 'text', 'transcription', 'recognized_text', 'result', 'data', 'output', 'content']) {
      if (key in value) { const result = findTranscript(value[key], depth + 1); if (result) return result; }
    }
    return '';
  }

  async function transcribeUrl(audioUrl) {
    let audio;
    try { audio = new URL(audioUrl); } catch (_error) { throw new Error('رابط التسجيل المؤقت غير صالح.'); }
    if (audio.protocol !== 'https:') throw new Error('يجب أن يكون رابط التسجيل المؤقت آمنًا عبر HTTPS.');
    const endpoint = new URL(STT_ENDPOINT);
    endpoint.searchParams.set('url', audio.toString());
    endpoint.searchParams.set('lang', 'ar');
    endpoint.searchParams.set('api_key', STT_API_KEY);
    let response;
    try {
      const options = { method: 'GET' };
      if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) options.signal = AbortSignal.timeout(60_000);
      response = await fetch(endpoint.toString(), options);
    } catch (_error) {
      throw new Error('تعذر الاتصال بخدمة التفريغ الصوتي من المتصفح. تحقق من الإنترنت وإعدادات السماح بطلبات المتصفح لدى مزود الخدمة.');
    }
    const text = await response.text();
    let payload;
    try { payload = JSON.parse(text); } catch (_error) { payload = text; }
    if (!response.ok) {
      const detail = payload && typeof payload === 'object' && payload.error;
      throw new Error(typeof detail === 'string' && /[\u0600-\u06ff]/.test(detail) ? detail : `تعذر التفريغ الصوتي (${response.status}).`);
    }
    if (payload && typeof payload === 'object' && (payload.success === false || payload.error)) {
      const detail = typeof payload.error === 'string' ? payload.error : payload.error && payload.error.message;
      throw new Error(detail && /[\u0600-\u06ff]/.test(String(detail)) ? detail : 'تعذر تفريغ التسجيل إلى نص واضح.');
    }
    const transcript = findTranscript(payload).replace(/\s+/g, ' ').trim();
    if (!transcript) throw new Error('لم يصل نص واضح من خدمة التفريغ الصوتي. يُرجى تسجيل الشرح بوضوح أكبر.');
    return transcript;
  }

  async function processRecording(recorder) {
    const stream = state.stream;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    state.stream = null;
    if (state.recordTimer) window.clearInterval(state.recordTimer);
    state.recordTimer = null;
    state.recording = false;
    const blob = new Blob(state.audioChunks, { type: recorder.mimeType || 'audio/webm' });
    state.audioChunks = [];
    if (blob.size < 900) {
      state.recordError = 'التسجيل قصير جدًا. سجّل شرحًا أطول ثم حاول مجددًا.';
      render(); return;
    }
    if (!state.user) { state.recordError = 'انتهت جلسة الدخول قبل رفع التسجيل. سجّل الدخول ثم حاول مجددًا.'; render(); return; }
    const extension = extensionFor(blob.type);
    const fileId = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const path = `${state.user.id}/${fileId}.${extension}`;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    let uploaded = false;
    state.processingAudio = true; state.recordError = ''; render();
    try {
      await storageRequest(`/object/voice-recordings/${encodedPath}`, 'POST', undefined, blob);
      uploaded = true;
      const signed = await storageRequest(`/object/sign/voice-recordings/${encodedPath}`, 'POST', { expiresIn: 600 });
      const signedValue = signed && (signed.signedURL || signed.signedUrl);
      if (!signedValue) throw new Error('تعذر إنشاء رابط آمن مؤقت للتسجيل.');
      const signedPath = /^https?:\/\//i.test(String(signedValue))
        ? String(signedValue)
        : `/storage/v1/${String(signedValue).replace(/^\/?(?:storage\/v1\/)?/, '')}`;
      const signedUrl = new URL(signedPath, SUPABASE_URL).toString();
      state.transcript = await transcribeUrl(signedUrl);
      state.homeNotice = 'تم تحويل تسجيلك إلى نص، وأصبح جاهزًا للتحليل.';
      state.homeError = '';
    } catch (error) {
      state.recordError = error && error.message || 'تعذر تفريغ التسجيل إلى نص.';
    } finally {
      if (uploaded) {
        try { await storageRequest('/object/voice-recordings', 'DELETE', { prefixes: [path] }); }
        catch (_error) { state.recordError = state.recordError ? `${state.recordError} ولم نتمكن من حذف النسخة الصوتية المؤقتة.` : 'وصل النص، لكن تعذّر حذف النسخة الصوتية المؤقتة من التخزين.'; }
      }
      state.processingAudio = false;
      render();
    }
  }

  async function requestAi(path, body) {
    const response = await authenticatedFetch(relativePath(path), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const payload = await responsePayload(response);
    if (!response.ok) {
      const error = payload && (payload.error || payload.message);
      throw new Error(error && /[\u0600-\u06ff]/.test(String(error)) ? String(error) : 'تعذر تنفيذ الطلب الآن. تحقق من جلستك وحاول مرة أخرى.');
    }
    if (!payload || typeof payload.data !== 'string') throw new Error('وصلتنا نتيجة غير واضحة من الخدمة. أعد المحاولة.');
    return payload.data;
  }

  async function analyzeAndSave() {
    if (!state.user) { navigate('/login'); return; }
    const transcript = state.transcript.trim();
    if (transcript.length < 12) { state.homeError = 'لم يصل تفريغ صوتي كافٍ للتحليل. سجّل شرحًا أطول ثم حاول مجددًا.'; state.homeNotice = ''; render(); return; }
    state.analyzing = true; state.homeError = ''; state.homeNotice = 'جارٍ إعداد الشرح الكامل، ثم الأسئلة التفاعلية…'; render();
    try {
      const raw = await requestAi('/api/lesson/analyze', { transcript });
      const pack = parseStudyPack(raw);
      const draft = { title: pack.title, subject: pack.subject, transcript, study_pack: pack, created_at: new Date().toISOString() };
      try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (_error) { /* still try to persist */ }
      try {
        const rows = await restRequest('voice_lessons', '?select=id,user_id,title,subject,transcript,study_pack,created_at', {
          method: 'POST', headers: { Prefer: 'return=representation' },
          body: { user_id: state.user.id, title: pack.title, subject: pack.subject, transcript, study_pack: pack },
          fallback: 'تعذر حفظ الدرس. تحقق من تشغيل جدول voice_lessons وسياسة الوصول للحساب في Supabase.',
        });
        if (!Array.isArray(rows) || !rows[0] || !rows[0].id) throw new Error('لم يرجع التخزين معرّف الدرس بعد الحفظ.');
        try { sessionStorage.removeItem(DRAFT_KEY); } catch (_error) { /* ignore */ }
        state.recentLessons.unshift(rows[0]);
        state.libraryLessons.unshift(rows[0]);
        navigate(`/lesson/${encodeURIComponent(rows[0].id)}`);
      } catch (error) {
        const reason = error && error.message || 'تعذر الاتصال بقاعدة البيانات.';
        draft.saveError = `تحليلك جاهز، لكن تعذّر حفظ الدرس في مكتبتك. السبب: ${reason} يمكنك مراجعة النتيجة الآن، لكنها مسودة مؤقتة ستختفي عند إغلاق الجلسة.`;
        try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (_error) { /* explanation remains visible on home */ }
        state.homeError = draft.saveError;
        state.homeNotice = '';
        state.analyzing = false;
        render();
        navigate('/lesson/draft');
      }
    } catch (error) {
      state.homeError = error && error.message || 'تعذر تحليل الدرس الآن.';
      state.homeNotice = '';
    } finally {
      state.analyzing = false;
      if (state.page === 'home') render();
    }
  }

  async function submitQuizAnswer(form) {
    if (!state.lesson || state.quizBusy) return;
    const question = state.lesson.study_pack.quiz[state.quizStep];
    if (!question || state.quizAnswers[question.id]) return;
    const data = new FormData(form || document.getElementById('quiz-answer-form'));
    const value = String(data.get('quiz-answer') || '').trim();
    if (!value) { state.quizFeedback = 'اكتب إجابة أو اختر أحد الخيارات أولًا.'; render(); return; }
    state.quizDraft = value;
    state.quizFeedback = '';
    if (question.options.length) {
      state.quizAnswers[question.id] = { value, correct: answerIsCorrect(question, value) };
      state.quizDraft = '';
      render();
      return;
    }

    const lesson = state.lesson;
    const lessonId = lesson.id;
    const requestToken = ++state.quizRequestToken;
    state.quizBusy = true;
    render();
    try {
      const raw = await requestAi('/api/lesson/grade', {
        title: lesson.title, subject: lesson.subject, question: question.question,
        expectedAnswer: question.answer, acceptedAnswers: question.acceptedAnswers,
        explanation: question.explanation, studentAnswer: value,
      });
      let evaluation;
      try { evaluation = JSON.parse(raw); } catch (_error) { throw new Error('تعذر قراءة تقييم الإجابة بوضوح. أعد المحاولة.'); }
      if (!evaluation || typeof evaluation.correct !== 'boolean' || typeof evaluation.feedback !== 'string') {
        throw new Error('وصل تقييم غير مكتمل. أعد إرسال الإجابة.');
      }
      if (requestToken !== state.quizRequestToken || state.page !== 'lesson' || !state.lesson || state.lesson.id !== lessonId) return;
      state.quizAnswers[question.id] = { value, correct: evaluation.correct, aiFeedback: evaluation.feedback, source: 'ai' };
      state.quizDraft = '';
    } catch (error) {
      if (requestToken === state.quizRequestToken) {
        state.quizDraft = value;
        state.quizFeedback = error && error.message || 'تعذر تصحيح الإجابة. حاول مجددًا.';
      }
    } finally {
      if (requestToken === state.quizRequestToken) {
        state.quizBusy = false;
        render();
      }
    }
  }

  async function submitMascotChat(event) {
    event.preventDefault();
    if (!state.lesson || state.chatBusy) return;
    const form = new FormData(event.currentTarget);
    const message = String(form.get('message') || '').trim();
    if (!message) return;
    state.widgetMessages.push({ role: 'user', content: message });
    state.chatBusy = true; state.widgetError = ''; state.widgetOpen = true; render();
    try {
      const answer = await requestAi('/api/lesson/chat', {
        message, transcript: state.lesson.transcript, summary: state.lesson.study_pack.summary,
        title: state.lesson.title, lessonOverview: state.lesson.study_pack.lessonOverview,
        deepExplanation: state.lesson.study_pack.deepExplanation,
        sections: state.lesson.study_pack.sections, history: state.widgetMessages.slice(-8),
      });
      state.widgetMessages.push({ role: 'assistant', content: answer });
    } catch (error) { state.widgetError = error && error.message || 'تعذّر الحصول على رد نُبرة.'; }
    finally { state.chatBusy = false; render(); }
  }

  function submitSchedule(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    state.scheduleItems.push({ id: Date.now(), title: String(form.get('title') || '').trim(), date: String(form.get('date') || ''), time: String(form.get('time') || ''), duration: Number(form.get('duration')) || 45 });
    writeWorkspace('schedule', state.scheduleItems); render();
  }

  function submitTask(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') || '').trim();
    if (!title) return;
    state.tasks.unshift({ id: Date.now(), title, subject: String(form.get('subject') || '').trim(), due: String(form.get('due') || ''), done: false });
    writeWorkspace('tasks', state.tasks); render();
  }

  async function submitChat(event) {
    event.preventDefault();
    if (!state.lesson || state.chatBusy) return;
    if (!state.user) { state.chatError = 'سجّل الدخول قبل استخدام المحادثة.'; render(); return; }
    const form = new FormData(event.currentTarget);
    const message = String(form.get('message') || '').trim();
    if (!message) return;
    const userMessage = { user_id: state.user.id, lesson_id: state.lesson.id, role: 'user', content: message, created_at: new Date().toISOString() };
    state.lessonMessages.push(userMessage);
    state.chatBusy = true; state.chatError = ''; state.chatNotice = ''; render();
    const history = state.lessonMessages.slice(-8).map((item) => ({ role: item.role, content: item.content }));
    try {
      if (state.lesson.id !== 'draft') {
        await restRequest('voice_lesson_messages', '', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: userMessage, fallback: 'تعذر حفظ سؤالك في سجل المحادثة.' });
      }
      const answer = await requestAi('/api/lesson/chat', {
        message, transcript: state.lesson.transcript, summary: state.lesson.study_pack.summary,
        title: state.lesson.title, history,
      });
      const assistantMessage = { user_id: state.user.id, lesson_id: state.lesson.id, role: 'assistant', content: answer, created_at: new Date().toISOString() };
      state.lessonMessages.push(assistantMessage);
      if (state.lesson.id !== 'draft') {
        try { await restRequest('voice_lesson_messages', '', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: assistantMessage, fallback: 'تعذر حفظ رد نُبرة في سجل المحادثة.' }); }
        catch (_error) { state.chatNotice = 'وصل رد نُبرة، لكن تعذر حفظه في سجل المحادثة.'; }
      }
    } catch (error) {
      state.chatError = error && error.message || 'تعذر الحصول على رد من نُبرة. حاول مرة أخرى.';
    } finally {
      state.chatBusy = false;
      render();
    }
  }

  async function submitProfile(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('displayName') || '').trim();
    state.profileError = ''; state.profileNotice = '';
    if (name.length < 2 || name.length > 80) { state.profileError = 'الاسم لازم يكون بين حرفين و٨٠ حرفًا.'; render(); return; }
    state.profileBusy = true; render();
    try {
      const response = await authenticatedFetch(`${SUPABASE_URL}/rest/v1/profiles?on_conflict=id`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ id: state.user.id, display_name: name }),
      });
      await requireOk(response, 'تعذر حفظ الاسم. تأكد من تشغيل جدول profiles وسياسة الحساب في Supabase.');
      state.displayName = name;
      if (state.session && state.session.user) {
        state.session.user.user_metadata = Object.assign({}, state.session.user.user_metadata || {}, { display_name: name });
        saveSession(state.session);
      }
      state.profileNotice = 'تم حفظ اسم العرض بنجاح.';
    } catch (error) {
      state.profileError = error && error.message || 'تعذر حفظ بيانات الحساب.';
    } finally {
      state.profileBusy = false; render();
    }
  }

  window.addEventListener('popstate', () => {
    state.page = routeFromLocation();
    state.lesson = null;
    state.lessonMessages = [];
    state.widgetMessages = [];
    state.widgetError = '';
    state.lessonError = '';
    state.quizAnswers = {};
    state.quizStep = 0;
    state.quizFeedback = '';
    state.quizBusy = false;
    state.quizDraft = '';
    state.quizRequestToken += 1;
    render(); loadRouteData();
  });

  restoreAuth().catch((error) => {
    state.authReady = true;
    state.page = routeFromLocation();
    state.authError = error && error.message || 'تعذر بدء التطبيق. أعد تحميل الصفحة.';
    render();
  });
})();
