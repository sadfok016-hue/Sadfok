/*!
 * SadFoK v56 — طبقة التصميم السينمائي (Design Layer)
 * ---------------------------------------------------------
 * هذه الطبقة عرض فقط: تقرأ حالة المحرك عبر window.SadFoKEngine (الجسر المضاف في index.html)
 * وتضيف مشاهد وبطاقات ومؤثرات وأصواتاً فوق الواجهات الحالية.
 * لا تعدّل قواعد اللعب ولا الرسائل الشبكية ولا مفاتيح التخزين الحالية.
 * كل النصوص والأسماء والنتائج عناصر HTML مرتبطة بالبيانات الحقيقية.
 */
(function () {
  'use strict';
  if (window.__sadfokUI) return;
  window.__sadfokUI = true;
  const E = window.SadFoKEngine;
  if (!E || typeof E !== 'object') { console.warn('[SadFoK UI] engine bridge missing — design layer disabled'); return; }

  const $ = (id) => document.getElementById(id);
  const S = () => E.state;
  const body = document.body;
  const reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addListener() {}, addEventListener() {} };
  const reduced = () => reduceMQ.matches;

  /* ============================================================
     0) الإعدادات (مفتاح جديد خاص بالواجهة فقط) + طاقة الجهاز
     ============================================================ */
  const SETTINGS_KEY = 'sadfok_ui_settings_v1';
  const settings = (() => {
    const base = { sfx: true, vol: 0.7, fx: 'auto' };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { return base; }
  })();
  const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {} };
  function liteMode() {
    if (settings.fx === 'lite') return true;
    if (settings.fx === 'full') return false;
    const nav = navigator;
    const lowMem = nav.deviceMemory && nav.deviceMemory <= 4;
    const lowCpu = nav.hardwareConcurrency && nav.hardwareConcurrency <= 4;
    const saveData = nav.connection && nav.connection.saveData;
    return !!(lowMem || saveData || (lowCpu && window.innerWidth < 900));
  }
  function applyPowerClass() { body.classList.toggle('ui-lite', liteMode()); }
  applyPowerClass();

  /* ============================================================
     1) المؤثرات الصوتية (WebAudio إجرائي — بدون ملفات، بدون تشغيل تلقائي)
     ============================================================ */
  const Sfx = (() => {
    let ac = null, master = null, noiseBuf = null;
    const last = {};
    let ambNodes = null;
    function ensure() {
      if (!settings.sfx) return null;
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ac = new AC(); } catch (e) { return null; }
        master = ac.createGain(); master.gain.value = settings.vol; master.connect(ac.destination);
        const len = Math.floor(ac.sampleRate * 1.5), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
        let br = 0;
        for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; br = (br + 0.02 * w) / 1.02; d[i] = w * 0.55 + br * 3; }
        noiseBuf = buf;
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    function tone(freq, dur, o) {
      o = o || {}; const c = ensure(); if (!c) return;
      const t0 = c.currentTime + (o.delay || 0), osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
      if (o.fEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.fEnd), t0 + dur);
      const a = o.attack || 0.005, v = o.gain || 0.2;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.05);
    }
    function noise(dur, o) {
      o = o || {}; const c = ensure(); if (!c) return;
      const t0 = c.currentTime + (o.delay || 0), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = noiseBuf; src.loop = true;
      f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 2000, t0); f.Q.value = o.q == null ? 1 : o.q;
      if (o.fEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.fEnd), t0 + dur);
      const a = o.attack || 0.005, v = o.gain || 0.3;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.05);
    }
    const bank = {
      paper() { noise(0.16, { f: 2600, q: 0.7, gain: 0.3, attack: 0.012 }); noise(0.1, { f: 1100, q: 1, gain: 0.14, delay: 0.07 }); },
      card() { noise(0.09, { f: 1800, q: 1.2, gain: 0.22 }); },
      stamp() { tone(110, 0.18, { gain: 0.5, fEnd: 55 }); noise(0.08, { type: 'lowpass', f: 700, gain: 0.3 }); },
      select() { tone(660, 0.07, { gain: 0.16 }); tone(990, 0.08, { gain: 0.12, delay: 0.05 }); },
      flip() { noise(0.22, { f: 900, q: 0.8, gain: 0.22, fEnd: 3200 }); },
      reveal() { [523, 659, 784].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.11, delay: i * 0.08 })); },
      bell() { [880, 1760, 2640].forEach((f, i) => tone(f, 1.2, { gain: 0.22 / (i + 1) })); tone(1174, 0.9, { gain: 0.16, delay: 0.28 }); },
      tick() { tone(1000, 0.045, { type: 'square', gain: 0.05 }); },
      go() { tone(523, 0.12, { type: 'square', gain: 0.1 }); tone(784, 0.32, { type: 'square', gain: 0.1, delay: 0.12 }); },
      correct() { tone(523, 0.12, { type: 'triangle', gain: 0.18 }); tone(784, 0.26, { type: 'triangle', gain: 0.18, delay: 0.1 }); },
      wrong() { tone(330, 0.15, { type: 'sawtooth', gain: 0.1 }); tone(220, 0.3, { type: 'sawtooth', gain: 0.1, delay: 0.12 }); },
      whoosh() { noise(0.5, { type: 'lowpass', f: 300, fEnd: 2200, gain: 0.22, attack: 0.15 }); },
      night() { tone(55, 2.6, { gain: 0.2, attack: 0.8 }); tone(82.4, 2.3, { gain: 0.1, attack: 0.9 }); noise(2.6, { type: 'lowpass', f: 420, gain: 0.05, attack: 1 }); },
      ember() { for (let i = 0; i < 4; i++) noise(0.03, { f: 3000 + Math.random() * 2000, q: 2, gain: 0.1, delay: Math.random() * 0.6 }); },
      deal() { for (let i = 0; i < 3; i++) noise(0.12, { f: 2400, q: 0.8, gain: 0.26, delay: i * 0.1 }); },
      press() { tone(240, 0.08, { gain: 0.22, fEnd: 180 }); noise(0.05, { type: 'lowpass', f: 1200, gain: 0.18 }); },
      pop() { tone(500, 0.08, { gain: 0.18, fEnd: 900 }); },
      camera() { noise(0.08, { type: 'highpass', f: 3000, gain: 0.25 }); tone(1800, 0.05, { gain: 0.08 }); },
      slide() { noise(0.18, { f: 700, q: 0.6, gain: 0.2, fEnd: 1400 }); },
      buzz() { tone(140, 0.35, { type: 'sawtooth', gain: 0.08 }); },
      pen() { noise(0.05, { f: 3200, q: 1.5, gain: 0.045, attack: 0.01 }); },
    };
    function play(name) {
      if (!settings.sfx || !ac || document.hidden) return;
      const now = performance.now(); if (last[name] && now - last[name] < 70) return; last[name] = now;
      try { if (bank[name]) bank[name](); } catch (e) {}
    }
    // نغمة غرفة خافتة جداً للمافيا (تتوقف بمجرد مغادرة المشهد)
    let pendingAmbient = false;
    function ambient(on) {
      if (!ac) { pendingAmbient = !!on; return; } // لا يُنشأ سياق الصوت قبل أول تفاعل من المستخدم
      const c = ac;
      if (on && !ambNodes) {
        const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = noiseBuf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(master); src.start();
        g.gain.linearRampToValueAtTime(0.05, c.currentTime + 2);
        ambNodes = { src, g };
      } else if (!on && ambNodes) {
        const n = ambNodes; ambNodes = null;
        try { n.g.gain.linearRampToValueAtTime(0, c.currentTime + 0.8); setTimeout(() => { try { n.src.stop(); } catch (e) {} }, 900); } catch (e) { try { n.src.stop(); } catch (e2) {} }
      }
    }
    function setVolume(v) { settings.vol = v; if (master && ac) master.gain.setTargetAtTime(settings.sfx ? v : 0, ac.currentTime, 0.02); }
    function setEnabled(on) { settings.sfx = on; if (on) ensure(); if (master && ac) master.gain.setTargetAtTime(on ? settings.vol : 0, ac.currentTime, 0.02); if (!on) ambient(false); }
    // إنشاء السياق عند أول تفاعل مستخدم فقط (سياسات المتصفح تمنع التشغيل التلقائي)
    const unlock = () => { if (settings.sfx) { ensure(); if (pendingAmbient && ac) { pendingAmbient = false; ambient(true); } } };
    document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    document.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden && ac) ambient(false); else if (!document.hidden && ac && body.dataset.uiScene === 'mafia') ambient(true); });
    return { play, ambient, setVolume, setEnabled, get enabled() { return settings.sfx; }, get volume() { return settings.vol; } };
  })();

  /* ============================================================
     2) عناصر مساعدة
     ============================================================ */
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  const isImg = (av) => typeof av === 'string' && /\.(jpg|jpeg|png|webp)$/i.test(av.trim());
  function avatarNode(av, cls) {
    if (isImg(av)) { const i = document.createElement('img'); i.src = av; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.draggable = false; if (cls) i.className = cls; return i; }
    return el('span', cls, av || '😎');
  }
  function activePlayers() { return (typeof E.getActivePlayers === 'function' ? E.getActivePlayers() : (S().players || []).filter((p) => !p.waiting)); }
  function playerById(id) { return activePlayers().find((p) => p.id === id) || null; }
  function seatAngle(i, n) { return -Math.PI / 2 + (i / Math.max(1, n)) * Math.PI * 2; }
  function fmtName(p) { return p ? (typeof E.formatBotName === 'function' ? E.formatBotName(p.name, p.isBot) : (p.name || '')) : ''; }
  function shortName(p) { return p ? ((p.name || '') + (p.isBot ? ' 🤖' : '')) : ''; }
  // هل أنا الدخيل؟ (نفس منطق المحرك: الضيف يعتمد youAreImposter، والمضيف يقارن المعرف)
  function iAmImposter() { const st = S(); return (typeof st.youAreImposter === 'boolean') ? st.youAreImposter : (st.imposterId === E.myId); }
  function fruitById(id) { const pool = E.FRUITS_POOL || []; return pool.find((f) => f.id === id) || { id, name: id, emoji: '🍎' }; }
  function fruitImg(id, cls) { const i = document.createElement('img'); i.src = 'assets/fruits/' + encodeURIComponent(id) + '.webp'; i.alt = ''; i.draggable = false; i.decoding = 'async'; if (cls) i.className = cls; i.onerror = () => { i.classList.add('ui-img-missing'); }; return i; }
  const on = (node, ev, fn, opts) => { if (node) node.addEventListener(ev, fn, opts || false); };

  // رموز SVG مشتركة (بدون نصوص داخلها)
  const SVG = {
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor"/><circle cx="12" cy="15.5" r="1.6" fill="#1a1208"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    bubble: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H11l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" fill="currentColor"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>',
    target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5.2-3.4 9.4-8 11-4.6-1.6-8-5.8-8-11V5z" fill="currentColor"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="currentColor"/></svg>',
    knife: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 54c10-2 20-8 26-16l12-14c3-4 2-9-2-12s-8-2-11 2L24 28c-7 8-11 17-14 26z" fill="#b3121f"/><path d="M30 34l10 10" stroke="#e8c770" stroke-width="4" stroke-linecap="round"/></svg>',
    badge: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6l7 6h9v9l6 7-6 7v9h-9l-7 6-7-6h-9v-9l-6-7 6-7v-9h9z" fill="#d9a93a"/><circle cx="32" cy="32" r="12" fill="#1b2438"/><path d="M26 32l4 4 8-8" fill="none" stroke="#f6de8e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cross: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="#e9f5ee"/><path d="M27 14h10v13h13v10H37v13H27V37H14V27h13z" fill="#1f9d63"/></svg>',
    citizen: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="#cbb992"/><circle cx="32" cy="26" r="9" fill="#3a2f22"/><path d="M14 54c3-10 10-15 18-15s15 5 18 15z" fill="#3a2f22"/></svg>',
    brush: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l6 6-8 8-6-6z" fill="#c92a2a"/><path d="M7 11l6 6-3 3c-2 2-6 2-8-1 2-1 2-2 2-4z" fill="#8e5a2b"/></svg>',
  };
  const svgWrap = (s, cls) => '<span class="ui-ico ' + (cls || '') + '" aria-hidden="true">' + s + '</span>';

  /* ============================================================
     3) الخلفية العامة والمشاهد + زر الصوت + الانتقال الافتتاحي
     ============================================================ */
  const ui = { backdrop: null, intro: null, soundPanel: null, lastScreen: null, prevPhase: '', myBarraVote: null, myPainterVote: null };
  function buildChrome() {
    const app = document.querySelector('.app');
    if (!app) return;
    // الخلفية
    const bd = el('div', 'ui-backdrop'); bd.id = 'ui-backdrop'; bd.setAttribute('aria-hidden', 'true');
    bd.innerHTML = '<div class="ub-img"></div><div class="ub-tint"></div><div class="ub-glow"></div><div class="ub-particles"></div>';
    app.parentNode.insertBefore(bd, app);
    ui.backdrop = bd;
    // زر المؤثرات في الشريط العلوي
    const tr = document.querySelector('.topbar-right');
    if (tr && !$('btn-ui-sound')) {
      const b = el('button', 'icon-btn ui-sound-btn'); b.id = 'btn-ui-sound'; b.type = 'button'; b.setAttribute('aria-label', 'إعدادات مؤثرات الواجهة');
      b.textContent = settings.sfx ? '🎧 مؤثرات' : '🚫 مؤثرات';
      tr.appendChild(b);
      const panel = el('div', 'ui-panel hidden'); panel.id = 'ui-sound-panel';
      panel.innerHTML =
        '<div class="ui-panel-title">🎧 مؤثرات الواجهة</div>' +
        '<label class="ui-panel-row"><span>الأصوات</span><input type="checkbox" id="ui-sfx-toggle" ' + (settings.sfx ? 'checked' : '') + ' /></label>' +
        '<label class="ui-panel-row"><span>مستوى الصوت</span><input type="range" id="ui-sfx-vol" min="0" max="100" value="' + Math.round(settings.vol * 100) + '" /></label>' +
        '<label class="ui-panel-row"><span>المؤثرات البصرية</span><select id="ui-fx-level"><option value="auto"' + (settings.fx === 'auto' ? ' selected' : '') + '>تلقائي</option><option value="full"' + (settings.fx === 'full' ? ' selected' : '') + '>كاملة</option><option value="lite"' + (settings.fx === 'lite' ? ' selected' : '') + '>خفيفة (للأجهزة الضعيفة)</option></select></label>' +
        '<div class="ui-panel-note">الأصوات تعمل بعد أول لمسة فقط، ولا تشغّل شيئاً تلقائياً.</div>';
      document.body.appendChild(panel);
      ui.soundPanel = panel;
      on(b, 'click', (e) => { e.stopPropagation(); panel.classList.toggle('hidden'); b.classList.toggle('playing', !panel.classList.contains('hidden')); });
      on(panel, 'click', (e) => e.stopPropagation());
      on(document, 'click', () => { if (!panel.classList.contains('hidden')) { panel.classList.add('hidden'); b.classList.remove('playing'); } });
      on($('ui-sfx-toggle'), 'change', (e) => { Sfx.setEnabled(e.target.checked); b.textContent = e.target.checked ? '🎧 مؤثرات' : '🚫 مؤثرات'; saveSettings(); if (e.target.checked) Sfx.play('select'); });
      on($('ui-sfx-vol'), 'input', (e) => { Sfx.setVolume(Number(e.target.value) / 100); saveSettings(); });
      on($('ui-sfx-vol'), 'change', () => Sfx.play('select'));
      on($('ui-fx-level'), 'change', (e) => { settings.fx = e.target.value; saveSettings(); applyPowerClass(); rebuildParticles(); });
    }
    // الانتقال الافتتاحي
    const intro = el('div', 'ui-intro hidden'); intro.id = 'ui-intro'; intro.setAttribute('aria-live', 'polite');
    intro.innerHTML = '<div class="ui-intro-inner"><div class="ui-intro-emblem"></div><div class="ui-intro-title"></div><div class="ui-intro-sub"></div></div>';
    document.body.appendChild(intro);
    ui.intro = intro;
    on(intro, 'click', () => hideIntro());
    document.addEventListener('keydown', (e) => { if (!intro.classList.contains('hidden') && (e.key === 'Escape' || e.key === 'Enter')) hideIntro(); }, true);
  }
  function syncBackdrop() {
    const bd = ui.backdrop; if (!bd) return;
    const st = S(); const ph = st ? st.phase : 'home';
    const inHome = !st || ph === 'home' || ph === 'rooms' || ph === 'waiting-approval';
    const scene = inHome ? '' : (st.gameMode || '');
    if (bd.dataset.scene !== scene) {
      bd.dataset.scene = scene;
      body.dataset.uiScene = scene;
      bd.classList.remove('ub-enter'); void bd.offsetWidth; bd.classList.add('ub-enter');
      buildParticles(scene);
      Sfx.ambient(scene === 'mafia' && /^(mafia_|result)/.test(ph));
    }
  }
  let particleTimer = null;
  function buildParticles(scene) {
    const box = ui.backdrop && ui.backdrop.querySelector('.ub-particles'); if (!box) return;
    clearNode(box); clearTimeout(particleTimer);
    if (!scene || liteMode() || reduced()) return;
    const kinds = { barra: 'dust', mafia: 'ember', fruits: 'bokeh', painter: 'speck', ffa: 'streak' };
    const kind = kinds[scene]; if (!kind) return;
    const n = kind === 'streak' ? 5 : 14;
    for (let i = 0; i < n; i++) {
      const p = el('i', 'ub-p ub-p-' + kind);
      p.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%');
      p.style.setProperty('--y', (Math.random() * 100).toFixed(1) + '%');
      p.style.setProperty('--d', (8 + Math.random() * 10).toFixed(1) + 's');
      p.style.setProperty('--delay', (-Math.random() * 14).toFixed(1) + 's');
      p.style.setProperty('--s', (0.5 + Math.random()).toFixed(2));
      box.appendChild(p);
    }
  }
  function rebuildParticles() { if (ui.backdrop) buildParticles(ui.backdrop.dataset.scene || ''); }
  const INTROS = {
    barra: { t: 'المجلس السري', s: 'اجلس حول الطاولة… وأحدهم لا يعرف السالفة', e: '🤫' },
    fruits: { t: 'طاولة الفواكه', s: 'ثلاث بطاقات متشابهة… وبينجوو!', e: '🍌' },
    painter: { t: 'المرسم', s: 'لوحة واحدة… ودخيل بين الفرش', e: '🎨' },
    ffa: { t: 'الساحة', s: 'أسرع جواب صحيح ينتزع النقاط', e: '⚡' },
    mafia: { t: 'الطاولة المظلمة', s: 'أطفئوا الأنوار… وابدأوا الليلة', e: '🩸' },
  };
  let introTimer = null;
  function showIntro(game) {
    const info = INTROS[game]; const box = ui.intro; if (!info || !box || reduced()) return;
    box.querySelector('.ui-intro-title').textContent = info.t;
    box.querySelector('.ui-intro-sub').textContent = info.s;
    box.querySelector('.ui-intro-emblem').textContent = info.e;
    box.classList.remove('hidden'); box.classList.remove('ui-intro-out');
    Sfx.play('whoosh');
    clearTimeout(introTimer); introTimer = setTimeout(() => hideIntro(), 1500);
  }
  function hideIntro() { const box = ui.intro; if (!box || box.classList.contains('hidden')) return; clearTimeout(introTimer); box.classList.add('ui-intro-out'); setTimeout(() => box.classList.add('hidden'), 420); }

  /* ============================================================
     4) ملاحظة تغيّر النصوص (مؤشرات الوقت والعدّاد) — بدون تعديل المحرك
     ============================================================ */
  const Timers = (() => {
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        const t = m.target.nodeType === 3 ? m.target.parentNode : m.target; if (!t) continue;
        const id = t.id;
        if (id === 'hud-timer') ringSet('ui-ring-painter', Number(t.textContent) || 0, (S().painterTurnSecs || E.TURN_SECONDS));
        else if (id === 'ffa-hud-timer') { ringSet('ui-ring-ffa', Number(t.textContent) || 0, E.FFA_Q_SECONDS); if (Number(t.textContent) <= 5 && S().phase === 'ffa_question') Sfx.play('tick'); }
        else if (id === 'barra-guess-timer') { ringSet('ui-ring-barra', Number(t.textContent) || 0, 10); if (Number(t.textContent) <= 5) Sfx.play('tick'); }
        else if (id === 'ffa-cd-val') { const v = t.textContent; const sb = t.closest('.secret-box'); if (sb) { sb.classList.remove('ui-pop'); void sb.offsetWidth; sb.classList.add('ui-pop'); } Sfx.play('tick'); }
        else if (id === 'ffa-hud-score') { const v = Number(t.textContent) || 0; if (v > lastScore) bumpLane(); lastScore = v; }
        else if (id === 'fruits-hud-turn') { /* handled in fruits hook */ }
      }
    });
    let lastScore = 0, started = false;
    const targets = ['hud-timer', 'ffa-hud-timer', 'barra-guess-timer', 'ffa-cd-val', 'ffa-hud-score'];
    function start() {
      if (started) return; started = true;
      targets.forEach((id) => { const n = $(id); if (n) obs.observe(n, { childList: true, characterData: true, subtree: true }); });
    }
    return { start };
  })();
  function ringSet(id, value, total) {
    const r = $(id); if (!r) return;
    const p = Math.max(0, Math.min(1, total ? value / total : 0));
    r.style.setProperty('--p', p.toFixed(3));
    const lab = r.querySelector('.ui-ring-fill'); if (lab) lab.textContent = value > 0 ? Math.ceil(value) : '';
    r.classList.toggle('is-low', p <= 0.3);
  }
  function ringNode(id, cls) { const r = el('div', 'ui-ring ' + (cls || '')); r.id = id; r.style.setProperty('--p', '1'); r.innerHTML = '<span class="ui-ring-fill"></span>'; return r; }

  /* ============================================================
     5) البطاقة السرية القابلة للقلب (برا السالفة + الرسّام)
     ============================================================ */
  function ensureDossier(box, opts) {
    if (!box) return null;
    opts = opts || {};
    if (!box.classList.contains('ui-dossier')) {
      box.classList.add('ui-dossier');
      const inner = el('div', 'ud-inner'), front = el('div', 'ud-face ud-front'), back = el('div', 'ud-face ud-back');
      while (box.firstChild) front.appendChild(box.firstChild);
      back.innerHTML = '<div class="ud-seal">' + SVG.lock + '</div><div class="ud-back-title">' + (opts.backTitle || 'سري') + '</div><div class="ud-back-sub">' + (opts.backSub || 'اضغط لعرض بطاقتك') + '</div>';
      inner.appendChild(back); inner.appendChild(front); box.appendChild(inner);
      on(box, 'click', () => {
        const open = box.classList.toggle('is-open');
        Sfx.play(open ? 'flip' : 'card');
        if (open) setTimeout(() => Sfx.play('paper'), 260);
      });
      box.setAttribute('role', 'button'); box.setAttribute('tabindex', '0');
      on(box, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); box.click(); } });
    }
    if (opts.frontKind) box.dataset.kind = opts.frontKind;
    return box;
  }
  function closeDossier(box) { if (box && box.classList.contains('is-open')) box.classList.remove('is-open'); }

  /* ============================================================
     6) المشاهد المخصصة لكل لعبة
     ============================================================ */
  // ---------- أدوات المجلس (برا السالفة) ----------
  function ensureCouncil(screenEl, centerSel, kind) {
    if (!screenEl) return null;
    let wrap = screenEl.querySelector(':scope > .ui-council');
    if (!wrap) {
      wrap = el('div', 'ui-council ui-council-' + kind);
      const light = el('div', 'uc-light'), table = el('div', 'uc-table'), ring = el('div', 'uc-ring'), seats = el('div', 'uc-seats'), spot = el('div', 'uc-spot'), center = el('div', 'uc-center');
      table.appendChild(ring); wrap.appendChild(light); wrap.appendChild(table); wrap.appendChild(spot); wrap.appendChild(seats); wrap.appendChild(center);
      const c = screenEl.querySelector(centerSel); if (c) center.appendChild(c);
      const hud = screenEl.querySelector(':scope > .hud');
      screenEl.insertBefore(wrap, hud ? hud.nextSibling : screenEl.firstChild);
    }
    return wrap;
  }
  function paintCouncil(wrap, opts, animate) {
    if (!wrap) return;
    wrap.classList.toggle('ui-animate', !!animate);
    const list = activePlayers(); const n = list.length;
    const seats = wrap.querySelector('.uc-seats'); clearNode(seats);
    const size = Math.max(30, Math.min(56, Math.floor(330 / Math.max(1, n))));
    wrap.style.setProperty('--seat', size + 'px');
    list.forEach((p, i) => {
      const a = seatAngle(i, n); const s = el('div', 'uc-seat'); s.dataset.pid = p.id; s.style.setProperty('--i', i);
      s.style.left = (50 + Math.cos(a) * 42) + '%'; s.style.top = (50 + Math.sin(a) * 40) + '%';
      if (p.id === E.myId) s.classList.add('is-me');
      if (opts && opts.askerId && p.id === opts.askerId) s.classList.add('is-asking');
      if (opts && opts.targetId && p.id === opts.targetId) s.classList.add('is-target');
      s.appendChild(avatarNode(p.avatar, 'uc-avatar'));
      s.appendChild(el('span', 'uc-name', shortName(p)));
      seats.appendChild(s);
    });
    // مؤشر الدور ينتقل بسلاسة حول الطاولة
    const spot = wrap.querySelector('.uc-spot');
    const idx = opts && opts.askerId ? list.findIndex((p) => p.id === opts.askerId) : -1;
    if (idx >= 0) { const a = seatAngle(idx, n); spot.style.left = (50 + Math.cos(a) * 42) + '%'; spot.style.top = (50 + Math.sin(a) * 40) + '%'; spot.classList.add('on'); }
    else spot.classList.remove('on');
  }

  const Barra = {
    enter(name) {
      const st = S();
      if (name === 'barra-role') {
        const box = ensureDossier($('screen-barra-role').querySelector('.secret-box'), { backTitle: 'سري', backSub: 'اضغط لعرض بطاقتك' });
        closeDossier(box);
        const wrap = ensureCouncil($('screen-barra-role'), '.secret-box', 'role');
        paintCouncil(wrap, {}, true);
        Sfx.play('card');
      } else if (name === 'barra-qa') {
        const wrap = ensureCouncil($('screen-barra-qa'), '.secret-box', 'qa');
        const pair = (st.barraPairs || [])[st.barraPairIdx] || {};
        paintCouncil(wrap, { askerId: pair.askerId, targetId: pair.targetId }, true);
      }
    },
    update(name) {
      const st = S();
      if (name === 'barra-qa') {
        const wrap = ensureCouncil($('screen-barra-qa'), '.secret-box', 'qa');
        const pair = (st.barraPairs || [])[st.barraPairIdx] || {};
        paintCouncil(wrap, { askerId: pair.askerId, targetId: pair.targetId });
      } else if (name === 'barra-role') {
        const box = $('screen-barra-role').querySelector('.secret-box.ui-dossier');
        if (box) {
          const out = (typeof st.youAreOut === 'boolean') ? st.youAreOut : (st.barraOutId === E.myId);
          box.dataset.kind = out ? 'out' : 'in';
          let note = box.querySelector('.ud-note');
          if (!note) { note = el('div', 'ud-note'); box.querySelector('.ud-front').appendChild(note); }
          note.textContent = out ? 'لا تعرف الكلمة — استمع جيداً للأسئلة وستتاح لك فرصة التخمين' : 'احتفظ بها سِرّاً… أحدهم هنا لا يعرفها';
        }
      }
    },
    afterVote() {
      const list = $('barra-vote-list'); if (!list) return;
      // المضيف يعيد بناء القائمة عند كل تحديث؛ نعيد إظهار اختيار هذا اللاعب إن وُجد
      const btns = list.querySelectorAll('.vote-btn');
      if (ui.myBarraVote != null && btns[ui.myBarraVote] && !list.querySelector('.vote-btn.selected')) btns[ui.myBarraVote].classList.add('selected');
      const status = $('barra-vote-status');
      const voted = !!list.querySelector('.vote-btn.selected');
      if (status) status.textContent = voted ? 'تم التصويت ✓ ننتظر باقي اللاعبين' : 'اختر الملف الذي تشك فيه';
      if (status) status.classList.toggle('is-done', voted);
    },
    afterReveal() {
      const out = playerById(S().barraOutId); const stage = $('screen-barra-reveal'); if (!stage) return;
      let card = stage.querySelector('.ui-reveal-card');
      if (!card) { card = el('div', 'ui-reveal-card'); card.innerHTML = '<div class="urc-inner"><div class="urc-back">' + svgWrap(SVG.lock) + '</div><div class="urc-front"><div class="urc-avatar"></div><div class="urc-name"></div><div class="urc-tag">برا السالفة</div></div></div>'; $('screen-barra-reveal').insertBefore(card, $('screen-barra-reveal').querySelector('.secret-box')); }
      const av = card.querySelector('.urc-avatar'); clearNode(av); if (out) av.appendChild(avatarNode(out.avatar, ''));
      card.querySelector('.urc-name').textContent = out ? shortName(out) : '---';
      card.classList.remove('is-flipped'); void card.offsetWidth; card.classList.add('is-flipped');
      Sfx.play('reveal');
    },
    afterGuess() {
      const t = $('barra-guess-timer'); if (t && !$('ui-ring-barra')) { const r = ringNode('ui-ring-barra'); t.parentNode.appendChild(r); }
    },
  };

  // ---------- طاولة الفواكه ----------
  const Fruits = {
    prevSig: '', prevTurn: -1, entered: false, preloaded: false,
    afterRender(entering) {
      const st = S(); const screen = $('screen-fruits'); if (!screen) return;
      if (!Fruits.preloaded) { Fruits.preloaded = true; (E.FRUITS_POOL || []).forEach((f) => { const i = new Image(); i.src = 'assets/fruits/' + encodeURIComponent(f.id) + '.webp'; }); } // تحميل مسبق لصور الفواكه مرة واحدة
      const list = activePlayers(); const n = list.length; const turnIdx = n ? (st.fruitTurnIndex % n) : 0;
      // 1) المقاعد حول الطاولة (إعادة بناء واجهة الحلقة فقط — نفس بيانات المحرك)
      const ring = $('fruits-ring'); if (ring) {
        clearNode(ring); ring.classList.add('ui-fruit-seats'); ring.classList.toggle('ui-animate', !!entering);
        const size = Math.max(30, Math.min(52, Math.floor(300 / Math.max(1, n))));
        screen.style.setProperty('--seat', size + 'px');
        list.forEach((p, i) => {
          const a = seatAngle(i, n) + Math.PI / n; const s = el('div', 'fs-seat'); s.dataset.pid = p.id; s.style.setProperty('--i', i);
          s.style.left = (50 + Math.cos(a) * 44) + '%'; s.style.top = (50 + Math.sin(a) * 43) + '%';
          if (p.id === E.myId) s.classList.add('is-me');
          if (i === turnIdx) s.classList.add('is-turn');
          if (p.disconnected) s.classList.add('is-off');
          s.appendChild(avatarNode(p.avatar, 'fs-avatar'));
          s.appendChild(el('span', 'fs-name', shortName(p)));
          ring.appendChild(s);
        });
        // بطاقات اليد المخفية لكل لاعب (عدد فقط، دون محتوى)
        list.forEach((p, i) => {
          const hand = st.fruitHands && st.fruitHands[p.id]; if (!Array.isArray(hand)) return;
          const s = ring.children[i]; const c = el('span', 'fs-cards'); c.textContent = hand.length; s.appendChild(c);
        });
      }
      // 2) زر البينجو: الشكل فقط؛ الحدث الأصلي كما هو
      const pBtn = $('btn-pingo');
      if (pBtn && !pBtn.dataset.uiBound) { pBtn.dataset.uiBound = '1'; on(pBtn, 'pointerdown', () => { if (!pBtn.classList.contains('disabled-pingo')) Sfx.play('press'); }); }
      // 3) البطاقات: صور الفواكه بدل الإيموجي + حركة التوزيع للبطاقات الجديدة فقط
      const hand = (st.fruitHands && st.fruitHands[E.myId]) || [];
      const row = $('fruits-cards-row');
      if (row) {
        const sig = hand.join('|');
        const grew = hand.length > (Fruits.prevLen == null ? hand.length : Fruits.prevLen);
        const newGame = entering || Fruits.prevLen == null;
        row.querySelectorAll('.fruit-card-btn').forEach((b, i) => {
          const f = fruitById(hand[i]);
          const em = b.querySelector('.fruit-card-emoji');
          if (em && !em.dataset.img) { em.dataset.img = '1'; clearNode(em); em.appendChild(fruitImg(f.id, 'fruit-img')); }
          const nm = b.querySelector('.fruit-card-name'); if (nm) nm.textContent = f.name;
          b.classList.remove('is-new', 'is-dealt');
          if (newGame) { b.classList.add('is-dealt'); b.style.setProperty('--d', (i * 90) + 'ms'); }   // توزيع البطاقات عند دخول الشاشة فقط
          else if (grew && i === hand.length - 1) b.classList.add('is-new');                           // البطاقة الجديدة فقط عند استلامها
        });
        if (newGame || grew) Sfx.play('deal');
        Fruits.prevLen = hand.length; Fruits.prevSig = sig;
      }
      // 4) نقل مؤشر الدور بسلاسة
      let marker = screen.querySelector('.ui-turn-marker');
      if (!marker) { marker = el('div', 'ui-turn-marker'); const tw = screen.querySelector('.fruit-table-wrap'); if (tw) tw.insertBefore(marker, tw.firstChild); }
      if (marker && n) {
        const a = seatAngle(turnIdx, n) + Math.PI / n;
        marker.style.left = (50 + Math.cos(a) * 44) + '%'; marker.style.top = (50 + Math.sin(a) * 43) + '%';
        marker.classList.toggle('on', n > 0);
      }
      if (Fruits.prevTurn !== turnIdx && Fruits.prevTurn >= 0 && !entering) Sfx.play('card');
      Fruits.prevTurn = turnIdx;
    },
    resultCard() {
      const st = S(); const box = $('ui-result-extra'); if (!box) return;
      const w = playerById(st.fruitWinnerId);
      const m = /بطاقات\s+(\S+)/.exec(st.resultDetail || ''); const fname = m ? m[1] : '';
      const pool = E.FRUITS_POOL || []; const f = pool.find((x) => x.name === fname) || pool.find((x) => st.resultEmoji && x.emoji === st.resultEmoji) || null;
      const wrap = el('div', 'ui-bingo');
      const trio = el('div', 'ui-bingo-trio');
      for (let i = 0; i < 3; i++) trio.appendChild(f ? fruitImg(f.id, 'ui-bingo-fruit') : el('span', 'ui-bingo-emoji', st.resultEmoji || '🍉'));
      wrap.appendChild(el('div', 'ui-bingo-word', 'BINGO!'));
      wrap.appendChild(trio);
      wrap.appendChild(el('div', 'ui-bingo-sub', (f ? f.name + ' ' : '') + (w ? '• الفائز: ' + fmtName(w) : '')));
      box.appendChild(wrap);
      Sfx.play('bell');
    },
  };

  // ---------- المرسم (الرسّام الدخيل) ----------
  const Painter = {
    enter(name) {
      if (name === 'role') {
        const box = ensureDossier($('screen-role').querySelector('.secret-box'), { backTitle: 'سرك', backSub: 'اضغط لعرض بطاقتك' });
        closeDossier(box);
        if (box) box.dataset.kind = iAmImposter() ? 'out' : 'in';
        Sfx.play('card');
      }
      if (name === 'draw') {
        const cw = $('screen-draw').querySelector('.canvas-wrap'); if (!cw) return;
        if (!cw.querySelector('.ui-turn-avatar')) { const a = el('div', 'ui-turn-avatar'); cw.appendChild(a); }
        if (!cw.querySelector('.ui-timer-badge')) { const tb = el('div', 'ui-timer-badge'); tb.appendChild(ringNode('ui-ring-painter')); cw.appendChild(tb); }
        if (!$('screen-draw').querySelector('.ui-pen')) { const pen = el('div', 'ui-pen'); $('screen-draw').querySelector('.canvas-wrap').appendChild(pen); }
        const r = $('ui-ring-painter'); if (r) ringSet('ui-ring-painter', S().turnTimer || 0, S().painterTurnSecs || E.TURN_SECONDS);
      }
    },
    update(name) {
      if (name === 'role') { const box = $('screen-role').querySelector('.secret-box.ui-dossier'); if (box) box.dataset.kind = iAmImposter() ? 'out' : 'in'; }
    },
    afterHUD() {
      const cw = $('screen-draw') && $('screen-draw').querySelector('.canvas-wrap'); if (!cw) return;
      const st = S(); const list = activePlayers(); const cp = list[st.turnIndex];
      const av = cw.querySelector('.ui-turn-avatar');
      if (av && cp) { if (av.dataset.pid !== cp.id) { av.dataset.pid = cp.id; clearNode(av); av.appendChild(avatarNode(cp.avatar, '')); av.title = fmtName(cp); } av.classList.toggle('is-me', cp.id === E.myId); }
      const ring = $('ui-ring-painter'); if (ring) ringSet('ui-ring-painter', st.turnTimer || 0, st.painterTurnSecs || E.TURN_SECONDS);
      const canDraw = st.phase === 'draw' && cp && cp.id === E.myId;
      cw.classList.toggle('ui-can-draw', !!canDraw);
    },
    afterVote() { const l = $('vote-list'); if (!l) return; l.classList.add('ui-portraits'); const btns = l.querySelectorAll('.vote-btn'); if (ui.myPainterVote != null && btns[ui.myPainterVote] && !l.querySelector('.vote-btn.selected')) btns[ui.myPainterVote].classList.add('selected'); },
    afterGuess() { const g = $('painter-guess-options'); if (g) g.classList.add('ui-slips'); },
    gallery() {
      const st = S(); const box = $('ui-result-extra'); if (!box) return;
      const strokes = Array.isArray(st.strokes) ? st.strokes : [];
      const frame = el('div', 'ui-gallery');
      const inner = el('div', 'ui-gallery-frame');
      const cv = document.createElement('canvas'); cv.width = 500; cv.height = 500; cv.className = 'ui-gallery-canvas';
      const c2 = cv.getContext('2d'); c2.fillStyle = '#fbf6ea'; c2.fillRect(0, 0, 500, 500);
      strokes.forEach((s) => { c2.strokeStyle = s.color || '#111'; c2.lineWidth = s.size || 5; c2.lineCap = 'round'; c2.lineJoin = 'round'; c2.beginPath(); c2.moveTo(s.x1, s.y1); c2.lineTo(s.x2, s.y2); c2.stroke(); });
      inner.appendChild(cv); frame.appendChild(inner);
      const authors = [...new Set(strokes.map((s) => s.authorId).filter(Boolean))].map((id) => playerById(id)).filter(Boolean);
      const plaque = el('div', 'ui-gallery-plaque');
      plaque.appendChild(el('div', 'ugp-title', 'لوحة الجولة'));
      plaque.appendChild(el('div', 'ugp-word', st.word ? ('الكلمة: ' + st.word) : (st.resultDetail || '')));
      plaque.appendChild(el('div', 'ugp-artists', authors.length ? ('بريشة: ' + authors.map(fmtName).join('، ')) : ''));
      frame.appendChild(plaque); box.appendChild(frame);
      Sfx.play('reveal');
    },
  };

  // ---------- الساحة (الكل ضد الكل) ----------
  const FFA = {
    lastCount: -1,
    lanes() {
      const st = S(); const screen = $('screen-ffa-question'); if (!screen) return;
      let lanes = screen.querySelector('.ui-lanes'); if (!lanes) { lanes = el('div', 'ui-lanes'); screen.insertBefore(lanes, screen.querySelector('.question-box')); }
      const list = activePlayers();
      if (lanes.children.length !== list.length || [...lanes.children].some((c, i) => c.dataset.pid !== list[i].id)) {
        clearNode(lanes);
        list.forEach((p, i) => { const l = el('div', 'ui-lane'); l.dataset.pid = p.id; l.style.setProperty('--hue', (Math.round((i * 137) % 360)) + ''); l.appendChild(avatarNode(p.avatar, 'ul-avatar')); l.appendChild(el('span', 'ul-name', shortName(p))); l.appendChild(el('span', 'ul-score', String(p.score || 0))); if (p.id === E.myId) l.classList.add('is-me'); lanes.appendChild(l); });
      } else { [...lanes.children].forEach((c, i) => { const sc = c.querySelector('.ul-score'); const v = list[i].score || 0; if (sc && sc.textContent !== String(v)) { sc.textContent = v; c.classList.remove('ui-bump'); void c.offsetWidth; c.classList.add('ui-bump'); } }); }
      // مؤقت دائري
      const bar = screen.querySelector('.ink-bar-wrap');
      if (bar && !$('ui-ring-ffa')) { const holder = el('div', 'ui-ring-holder ui-ring-bar'); holder.appendChild(ringNode('ui-ring-ffa')); screen.appendChild(holder); }
      const holder = screen.querySelector('.ui-ring-bar'); if (holder && bar) { holder.style.top = (bar.offsetTop + bar.offsetHeight / 2) + 'px'; }
      ringSet('ui-ring-ffa', st.ffaTimer || 0, E.FFA_Q_SECONDS);
    },
    countdown(entering) {
      const sb = $('screen-ffa-countdown') && $('screen-ffa-countdown').querySelector('.secret-box'); if (!sb) return;
      if (!sb.querySelector('.ui-cd-label')) { const l = el('div', 'ui-cd-label'); l.id = 'ui-cd-label'; sb.appendChild(l); }
      if (entering) { sb.classList.remove('ui-pop'); }
    },
    go() {
      const screen = $('screen-ffa-question'); if (!screen) return;
      let go = screen.querySelector('.ui-go'); if (!go) { go = el('div', 'ui-go'); screen.appendChild(go); }
      go.textContent = 'انطلق!'; go.classList.remove('on'); void go.offsetWidth; go.classList.add('on');
      Sfx.play('go');
    },
    feedback(ok, pts) {
      const lanes = document.querySelector('#screen-ffa-question .ui-lanes'); if (!lanes) return;
      const my = lanes.querySelector('.ui-lane.is-me'); if (!my) return;
      my.classList.remove('is-boost', 'is-miss'); void my.offsetWidth; my.classList.add(ok ? 'is-boost' : 'is-miss');
      const fb = $('ffa-feedback'); if (fb) { fb.classList.remove('ui-flash'); void fb.offsetWidth; fb.classList.add('ui-flash'); fb.classList.toggle('ok', !!ok); }
      Sfx.play(ok ? 'correct' : 'wrong');
    },
    podium(ulId) {
      const ul = $(ulId); if (!ul) return; ul.classList.add('ui-podium');
    },
    resultCard() {
      const st = S(); const box = $('ui-result-extra'); if (!box) return;
      const champ = [...activePlayers()].sort((a, b) => (b.score || 0) - (a.score || 0))[0];
      const w = el('div', 'ui-champion');
      if (champ) { const av = el('div', 'ucp-avatar'); av.appendChild(avatarNode(champ.avatar, '')); w.appendChild(av); w.appendChild(el('div', 'ucp-crown', '👑')); w.appendChild(el('div', 'ucp-name', fmtName(champ))); w.appendChild(el('div', 'ucp-score', (champ.score || 0) + ' نقطة')); }
      box.appendChild(w);
    },
  };

  // ---------- الطاولة المظلمة (المافيا) ----------
  function noirFigure(variant) {
    const v = variant % 4; const hat = v !== 3; const cigar = v === 0 || v === 2; const tie = ['#7a1f1f', '#1f3b6b', '#3b2a1a', '#4a1f4a'][v];
    const coat = ['#16131a', '#1a151c', '#141217', '#1b1611'][v];
    const d1 = (-(Math.random() * 6)).toFixed(2) + 's', d2 = (-(Math.random() * 8)).toFixed(2) + 's', d3 = (-(Math.random() * 9)).toFixed(2) + 's';
    return '<svg class="mf-fig" viewBox="0 0 64 100" aria-hidden="true" style="--d1:' + d1 + ';--d2:' + d2 + ';--d3:' + d3 + '">' +
      '<ellipse class="mf-shadow" cx="32" cy="95" rx="22" ry="5" fill="rgba(0,0,0,.55)"/>' +
      '<path class="mf-body" d="M8 96 Q10 60 32 57 Q54 60 56 96 Z" fill="' + coat + '" stroke="#2a2226" stroke-width="1"/>' +
      '<path d="M22 58 L32 80 L42 58 Z" fill="#f2ede4" opacity=".9"/>' +
      '<path d="M29 60 L32 78 L35 60 Z" fill="' + tie + '"/>' +
      '<path d="M20 58 L28 70 L22 92 Z" fill="#0c0a0e" opacity=".85"/><path d="M44 58 L36 70 L42 92 Z" fill="#0c0a0e" opacity=".85"/>' +
      '<path d="M10 92 Q12 64 30 58" fill="none" stroke="rgba(230,190,120,.35)" stroke-width="1.2"/>' +
      '<g class="mf-head"><rect x="28" y="50" width="8" height="10" fill="#6b4f3c"/>' +
      '<ellipse cx="32" cy="40" rx="12.5" ry="13.5" fill="#7d5c45"/>' +
      '<path d="M20 38 Q24 36 26 37" stroke="#3a2a20" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M38 37 Q40 36 44 38" stroke="#3a2a20" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="26.5" cy="40" rx="3.4" ry="2.2" fill="#efe6dc"/><ellipse cx="37.5" cy="40" rx="3.4" ry="2.2" fill="#efe6dc"/>' +
      '<circle class="mf-pupil" cx="26.5" cy="40.2" r="1.5" fill="#1a0f0d"/><circle class="mf-pupil" cx="37.5" cy="40.2" r="1.5" fill="#1a0f0d"/>' +
      '<rect class="mf-lid" x="22.5" y="37.4" width="8" height="5.2" rx="2.4" fill="#7d5c45"/>' +
      '<path d="M29 46 Q32 48 35 46" stroke="#3a2a20" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
      (hat ? '<ellipse cx="32" cy="29" rx="21" ry="4.2" fill="#0b090c"/><path d="M21 28 Q22 14 32 13 Q42 14 43 28 Z" fill="#120f14"/><path d="M21 25 Q32 27 43 25 L43 28 L21 28 Z" fill="#5a1a1a"/></svg>' : '<path d="M20 30 Q22 18 32 18 Q42 18 44 30 Q38 26 32 27 Q26 26 20 30 Z" fill="#1b1416"/>') +
      (cigar ? '<rect x="40" y="47" width="10" height="2.6" rx="1" fill="#5a3a22" transform="rotate(-8 40 47)"/><circle class="mf-ember" cx="50" cy="45.6" r="1.6" fill="#ff6a1a"/><path class="mf-smoke" d="M51 44 Q54 38 50 32 Q47 27 51 22" fill="none" stroke="rgba(220,210,205,.45)" stroke-width="1.6" stroke-linecap="round"/>' : '') +
      '</g></svg>';
  }
  const Mafia = {
    afterRole() {
      const st = S(); const stage = $('mafia-pov-stage'); if (!stage) return;
      const myRole = (st.mafiaRoles && st.mafiaRoles[E.myId]) || 'citizen';
      const slot = $('mafia-pov-card'); if (slot) slot.dataset.role = myRole;
      const front = slot && slot.querySelector('.mafia-card-front');
      if (front && !front.querySelector('.mf-emblem')) { const e = el('span', 'mf-emblem'); front.insertBefore(e, front.firstChild); }
      if (front) { const e = front.querySelector('.mf-emblem'); const map = { mafia: SVG.knife, police: SVG.badge, doctor: SVG.cross, citizen: SVG.citizen }; e.innerHTML = map[myRole] || SVG.citizen; }
      // شخصيات حيّة حول الطاولة حسب ترتيب اللاعبين الحقيقي (بدون أي معلومة سرية)
      const others = activePlayers().filter((p) => p.id !== E.myId);
      const arc = $('mafia-suspects-arc');
      if (arc) {
        clearNode(arc);
        const n = others.length; const w = Math.max(40, Math.min(74, Math.floor(440 / Math.max(1, n))));
        arc.style.setProperty('--figw', w + 'px');
        others.forEach((p, i) => {
          const d = el('div', 'mafia-suspect'); d.dataset.pid = p.id; d.style.setProperty('--i', i);
          const t = n > 1 ? i / (n - 1) : 0.5; // 0..1 across the arc
          d.style.setProperty('--tx', (8 + t * 84) + '%');
          d.style.setProperty('--ty', (Math.abs(t - 0.5) * 2 * 16) + 'px');
          if (p.disconnected) d.classList.add('is-off');
          d.innerHTML = noirFigure(i + (p.name || '').length) + '<span class="mafia-suspect-name"></span>';
          d.querySelector('.mafia-suspect-name').textContent = shortName(p);
          d.appendChild(el('div', 'mafia-mini-card', '؟'));
          arc.appendChild(d);
        });
      }
      const opp = $('mafia-opp-cards'); if (opp) clearNode(opp); // البطاقات المغلقة تظهر أمام كل شخصية
      // لوحة اللاعبين: تمييز نفسي وحالة الاتصال
      const ul = $('mafia-all-players');
      if (ul) { const list = activePlayers(); [...ul.children].forEach((li, i) => { const p = list[i]; if (!p) return; li.classList.toggle('is-me', p.id === E.myId); li.classList.toggle('is-off', !!p.disconnected); if (p.isBot) li.classList.add('is-bot'); }); }
      if (!stage.querySelector('.ui-mf-cigar')) { const cg = el('div', 'ui-mf-cigar'); cg.innerHTML = '<span class="mfc-stick"></span><span class="mfc-ember"></span><span class="mfc-smoke s1"></span><span class="mfc-smoke s2"></span>'; stage.appendChild(cg); }
      if (!stage.querySelector('.ui-mf-gun')) { const g = el('div', 'ui-mf-gun'); g.innerHTML = '<svg viewBox="0 0 120 48" aria-hidden="true"><path d="M4 20h70l6-8h30v10h-18l-4 6h-20l-10 18h-16l8-18h-46z" fill="#0a0809" stroke="#2b2226" stroke-width="1.5"/></svg>'; stage.appendChild(g); }
    },
    afterNight() {
      const st = S(); const screen = $('screen-mafia-night'); if (!screen) return;
      screen.dataset.step = st.mafiaStep || 'mafia';
      let nar = screen.querySelector('.ui-night-nar');
      if (!nar) { nar = el('div', 'ui-night-nar'); const banner = screen.querySelector('.mafia-night-table-banner'); if (banner) banner.appendChild(nar); }
      const N = { mafia: 'خفتت الأضواء… المافيا تتحرك في الظلام لتختار ضحيتها', doctor: 'الطبيب يتسلّل بين المقاعد لينقذ روحاً واحدة الليلة', police: 'الشرطي يوجّه مصباحه نحو وجهٍ مشبوه… مع من يحقق الليلة؟' };
      const myRole = (st.mafiaRoles && st.mafiaRoles[E.myId]) || 'citizen';
      const myStep = !!(st.mafiaAlive && st.mafiaAlive[E.myId]) && myRole === st.mafiaStep;
      nar.textContent = (N[st.mafiaStep] || '') + (myStep ? '' : (st.mafiaAlive && st.mafiaAlive[E.myId] ? ' — لا فعل لك هذه الليلة، انتظر الفجر' : ' — أنت خارج الجولة، تابع ما يحدث'));
      let win = screen.querySelector('.ui-night-window'); if (!win) { win = el('div', 'ui-night-window'); win.innerHTML = '<span class="unw-moon"></span><span class="unw-bar b1"></span><span class="unw-bar b2"></span><span class="unw-fog f1"></span><span class="unw-fog f2"></span>'; screen.insertBefore(win, screen.firstChild); }
    },
    afterReport() {
      const ul = $('mafia-status-list'); if (ul) ul.classList.add('ui-status-list');
    },
  };

  /* ============================================================
     7) شاشة النتيجة (مشتركة) — إضافات لكل لعبة
     ============================================================ */
  function enhanceResult() {
    const screen = $('screen-result'); if (!screen) return;
    let box = screen.querySelector('#ui-result-extra');
    if (!box) { box = el('div'); box.id = 'ui-result-extra'; screen.insertBefore(box, $('result-lb-list')); }
    clearNode(box);
    const mode = S().gameMode;
    screen.dataset.game = mode || '';
    if (mode === 'fruits') Fruits.resultCard();
    else if (mode === 'painter') Painter.gallery();
    else if (mode === 'ffa') FFA.resultCard();
    else if (mode === 'barra') {
      const st = S(); const out = playerById(st.barraOutId);
      const w = el('div', 'ui-word-reveal');
      w.appendChild(el('div', 'uwr-label', 'الكلمة الصحيحة'));
      w.appendChild(el('div', 'uwr-word', st.barraWord || '---'));
      if (out) w.appendChild(el('div', 'uwr-out', 'اللي كان برا السالفة: ' + fmtName(out)));
      box.appendChild(w);
    }
    if (mode === 'fruits' || mode === 'ffa') burstConfetti(screen, mode);
  }
  function burstConfetti(screen, mode) {
    if (liteMode() || reduced()) return;
    const layer = el('div', 'ui-confetti'); const n = 18;
    for (let i = 0; i < n; i++) {
      const c = el('i', 'ui-confetti-piece' + (mode === 'fruits' ? ' fruit' : ''));
      c.style.setProperty('--tx', (Math.random() * 2 - 1) * 160 + 'px');
      c.style.setProperty('--ty', (-120 - Math.random() * 220) + 'px');
      c.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      c.style.setProperty('--delay', (Math.random() * 0.25) + 's');
      c.style.setProperty('--c', [' #ffd43b', '#ff6b6b', '#2dd48f', '#74c0fc', '#f59f00', '#e599f7'][i % 6]);
      layer.appendChild(c);
    }
    screen.appendChild(layer); setTimeout(() => layer.remove(), 2200);
  }

  /* ============================================================
     8) إدارة الشاشات: دخول/تحديث + الخطافات
     ============================================================ */
  function onScreen(name) {
    const st = S(); const phase = st.phase || '';
    const entering = ui.lastScreen !== name;
    const elScr = $('screen-' + name);
    if (entering && elScr) { elScr.classList.remove('ui-enter'); void elScr.offsetWidth; elScr.classList.add('ui-enter'); }
    // الانتقال الافتتاحي عند بدء لعبة من اللوبي
    const isGame = /^(barra_|fruits$|role$|draw$|vote$|guess$|ffa_|mafia_)/.test(name);
    if (entering && isGame && (ui.prevPhase === 'lobby' || ui.prevPhase === 'result' || ui.prevPhase === 'marathon_final')) showIntro(st.gameMode);
    syncBackdrop();
    Sfx.ambient(st.gameMode === 'mafia' && /^(mafia_role|mafia_night|mafia_report|result)/.test(phase));
    if (name === 'barra-role' || name === 'barra-qa') { if (entering) Barra.enter(name); Barra.update(name); }
    else if (name === 'barra-vote') { if (entering) ui.myBarraVote = null; Barra.afterVote(); }
    else if (name === 'barra-reveal') { if (entering) Barra.afterReveal(); }
    else if (name === 'barra-guess') Barra.afterGuess();
    else if (name === 'fruits') Fruits.afterRender(entering);
    else if (name === 'role') { if (entering) Painter.enter('role'); else Painter.update('role'); }
    else if (name === 'draw') { if (entering) Painter.enter('draw'); Painter.afterHUD(); }
    else if (name === 'vote') { if (entering) ui.myPainterVote = null; Painter.afterVote(); }
    else if (name === 'guess') Painter.afterGuess();
    else if (name === 'ffa-countdown') FFA.countdown(entering);
    else if (name === 'ffa-question') { if (ui.prevPhase === 'ffa_countdown') FFA.go(); FFA.lanes(); }
    else if (name === 'ffa-standings') FFA.podium('ffa-lb-list');
    else if (name === 'mafia-role') Mafia.afterRole();
    else if (name === 'mafia-night') { if (entering) Sfx.play('night'); Mafia.afterNight(); }
    else if (name === 'mafia-report') Mafia.afterReport();
    else if (name === 'result') enhanceResult();
    ui.lastScreen = name; ui.prevPhase = phase;
  }
  // خطافات العرض تستدعي هذه الدوال (انظر الجسر في index.html)
  window.SadFoKUI = {
    onScreen,
    onDrawHUD: () => Painter.afterHUD(),
    onFfaFeedback: (ok, pts) => FFA.feedback(ok, pts),
    onFruitsRender: () => { if (ui.lastScreen === 'fruits') Fruits.afterRender(false); },
    onBarraVoteRender: () => Barra.afterVote(),
    onPainterVoteRender: () => Painter.afterVote(),
    onPainterGuessRender: () => Painter.afterGuess(),
  };
  function hookAll() {
    // أصوات اختيار عامة على أزرار التصويت/الخيارات (الحدث الأصلي ينفّذ كما هو)
    document.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button');
      if (!b) return;
      if (b.closest('#barra-vote-list')) ui.myBarraVote = [...b.parentNode.children].indexOf(b);
      if (b.closest('#vote-list')) ui.myPainterVote = [...b.parentNode.children].indexOf(b);
      if (b.closest('#barra-vote-list, #vote-list, #mafia-action-list')) Sfx.play('select');
      else if (b.closest('#barra-options-grid, #painter-guess-options')) Sfx.play('paper');
      else if (b.id === 'btn-pass-fruit') Sfx.play('card');
      else if (b.id === 'btn-ffa-submit') Sfx.play('press');
      else if (b.id === 'btn-barra-next-qa' || b.id === 'btn-barra-to-guess' || b.id === 'btn-barra-start-qa') Sfx.play('paper');
    });
    // قلم الرسّام: صوت خفيف أثناء الرسم فقط
    const cv = $('board');
    if (cv) { let penT = 0; on(cv, 'pointerdown', () => { if (S().phase === 'draw') Sfx.play('paper'); }); on(cv, 'pointermove', () => { const now = performance.now(); if (now - penT > 140) { penT = now; if ($('screen-draw') && $('screen-draw').querySelector('.canvas-wrap.ui-can-draw')) Sfx.play('pen'); } }); }
  }

  /* ============================================================
     9) تهيئة
     ============================================================ */
  function init() {
    buildChrome();
    Timers.start();
    hookAll();
    syncBackdrop();
    // مزامنة الخلفية عند تبديل الثيم (تبديل اللعبة من اللوبي)
    let mo = null;
    try { mo = new MutationObserver(() => { if (ui.backdrop && ui.backdrop.dataset.scene !== '' ) syncBackdrop(); }); mo.observe(body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', () => { rebuildParticles(); });
    window.addEventListener('resize', debounce(() => { applyPowerClass(); }, 200));
  }
  function debounce(fn, ms) { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; }

  init();
})();
