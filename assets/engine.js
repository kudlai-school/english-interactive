/* Рушій інтерактивних завдань.
   Робить спільне для всіх сторінок: перевіряє код класу з посилання (?k=…),
   питає ім'я та прізвище, надсилає результат у Google-таблицю й показує «Готово!».
   Зміст завдання кожна сторінка будує сама у функції render().

   Як користуватися на сторінці:
     Lesson.create({
       topic: 'Ферма',            // тема (піде в таблицю)
       task: 'Vocabulary 1',      // назва завдання (піде в таблицю)
       render: function (stage) { // малює завдання в stage; викликається й при «Пройти ще раз»
         ...
         Lesson.finish({ result: '7/10', answers: 'cat ✓; dog ✗ (cow)', summary: 'Правильно 7 з 10' });
       }
     });

   Допоміжне: Lesson.audio(src, label) — кнопка озвучки; Lesson.shuffle(array). */
(function () {
  'use strict';

  var BASE = new URL('.', document.currentScript.src).href; // …/assets/
  var CFG = window.LESSON_CONFIG || {};
  var MIN_NAME = 2;
  var MAX_NAME = 60;

  var state = {
    code: null, cls: null, name: '', opts: null,
    startedAt: 0, pending: null, sending: false
  };
  var ui = {};

  /* ---------- дрібні помічники ---------- */

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var key in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, key) || attrs[key] == null) continue;
        if (key === 'text') node.textContent = attrs[key];
        else if (key === 'html') node.innerHTML = attrs[key];
        else if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), attrs[key]);
        else node.setAttribute(key, attrs[key]);
      }
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child == null || child === false) continue;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function normalizeName(raw) {
    var s = String(raw || '')
      .replace(/[’ʼ‘`´]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return s.split(' ').map(function (word) {
      return word.split('-').map(function (part) {
        if (!part) return part;
        // УВЕСЬ ВЕЛИКИМИ → звичайно, але «МакДональд» не чіпаємо
        if (part.length > 1 && part === part.toLocaleUpperCase('uk')) part = part.toLocaleLowerCase('uk');
        return part.charAt(0).toLocaleUpperCase('uk') + part.slice(1);
      }).join('-');
    }).join(' ');
  }

  function nameProblem(name) {
    if (!name) return 'Напиши, будь ласка, ім’я та прізвище.';
    var letters = name.match(/\p{L}/gu) || [];
    if (name.length < MIN_NAME || letters.length < MIN_NAME) return 'Тут замало літер. Напиши ім’я та прізвище.';
    if (name.length > MAX_NAME) return 'Задовго. Напиши лише ім’я та прізвище.';
    return '';
  }

  /* ---------- каркас сторінки ---------- */

  function buildShell(opts) {
    document.documentElement.classList.add('lx');
    document.title = opts.task + ' · ' + opts.topic;

    ui.classChip = el('span', { 'class': 'lx-chip lx-chip--class', hidden: '' });
    ui.nameChip = el('span', { 'class': 'lx-chip lx-chip--name', hidden: '' });
    ui.stage = el('main', { 'class': 'lx-stage', id: 'lx-stage', 'aria-live': 'polite' });

    var header = el('header', { 'class': 'lx-top' },
      el('div', { 'class': 'lx-titles' },
        el('div', { 'class': 'lx-topic', text: opts.topic }),
        el('h1', { 'class': 'lx-task', text: opts.task })
      ),
      el('div', { 'class': 'lx-chips' }, ui.classChip, ui.nameChip)
    );

    ui.app = el('div', { 'class': 'lx-app' }, header, ui.stage);
    document.body.appendChild(ui.app);
  }

  function show(node, mod) {
    ui.stage.innerHTML = '';
    ui.stage.className = 'lx-stage' + (mod ? ' lx-stage--' + mod : '');
    ui.stage.appendChild(node);
    window.scrollTo(0, 0);
  }

  function screen(icon, title, text) {
    var card = el('section', { 'class': 'lx-card lx-screen' },
      el('div', { 'class': 'lx-screen-icon', 'aria-hidden': 'true', text: icon }),
      el('h2', { 'class': 'lx-screen-title', text: title }),
      text ? el('p', { 'class': 'lx-screen-text', text: text }) : null
    );
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) card.appendChild(arguments[i]);
    return card;
  }

  function button(label, onClick, kind) {
    return el('button', { type: 'button', 'class': 'lx-btn' + (kind ? ' lx-btn--' + kind : ''), onclick: onClick }, label);
  }

  /* ---------- екрани ---------- */

  function showLoading() {
    show(el('div', { 'class': 'lx-loading', 'aria-label': 'Завантаження' },
      el('span'), el('span'), el('span')));
  }

  function showLinkError(kind) {
    var text = kind === 'offline'
      ? 'Не вдалося завантажити завдання. Перевір інтернет і онови сторінку.'
      : 'Посилання неповне або застаріле. Попроси надіслати його ще раз.';
    var title = kind === 'offline' ? 'Немає зв’язку' : 'Завдання не відкривається';
    var extra = kind === 'offline' ? button('Оновити сторінку', function () { location.reload(); }) : null;
    show(screen(kind === 'offline' ? '📡' : '🔗', title, text, extra), 'center');
  }

  function showNameForm() {
    var input = el('input', {
      'class': 'lx-input', id: 'lx-name', type: 'text', name: 'student',
      autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false',
      maxlength: String(MAX_NAME + 20), placeholder: 'Напр., Марія Коваленко',
      'aria-describedby': 'lx-name-error'
    });
    // пастка для ботів: людина цього поля не бачить
    var trap = el('input', { 'class': 'lx-hp', type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
    var error = el('p', { 'class': 'lx-error', id: 'lx-name-error', role: 'alert' });

    var form = el('form', { 'class': 'lx-card lx-screen lx-name', novalidate: '' },
      el('div', { 'class': 'lx-screen-icon lx-wave', 'aria-hidden': 'true', text: '👋' }),
      el('h2', { 'class': 'lx-screen-title', text: 'Привіт! Як тебе звати?' }),
      el('label', { 'class': 'lx-label', 'for': 'lx-name', text: 'Ім’я та прізвище' }),
      input, trap, error,
      el('button', { type: 'submit', 'class': 'lx-btn lx-btn--big' }, 'Почати ', el('span', { 'aria-hidden': 'true', text: '→' }))
    );

    input.addEventListener('input', function () {
      error.textContent = '';
      input.classList.remove('is-invalid');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = normalizeName(input.value);
      var problem = nameProblem(name);
      if (problem) {
        error.textContent = problem;
        input.classList.add('is-invalid');
        input.focus();
        return;
      }
      state.name = name;
      state.trap = trap.value;
      ui.nameChip.textContent = name;
      ui.nameChip.hidden = false;
      startTask();
    });

    show(form, 'center');
    setTimeout(function () { input.focus(); }, 50);
  }

  function startTask() {
    state.startedAt = Date.now();
    state.pending = null;
    var holder = el('div', { 'class': 'lx-task-area' });
    show(holder);
    state.opts.render(holder);
  }

  function showSending() {
    show(screen('📨', 'Надсилаю відповіді…', 'Зачекай кілька секунд.'), 'center');
  }

  function showDone(res) {
    var opts = state.pending || {};
    var first = state.name.split(' ')[0];
    var again = button('Пройти ще раз', function () { startTask(); }, 'ghost');
    var note = res && res.demo
      ? el('p', { 'class': 'lx-note', text: 'Тестовий режим: результат нікуди не надіслано.' })
      : el('p', { 'class': 'lx-note', text: 'Відповіді надіслано ✓' });
    var card = screen('⭐', 'Готово, ' + first + '!', opts.summary || 'Молодець, завдання виконано!', note, el('div', { 'class': 'lx-actions' }, again));
    card.classList.add('lx-done');
    show(card, 'center');
    confetti();
    state.pending = null;
  }

  function showFailed(reason) {
    if (reason === 'bad_code') { state.pending = null; showLinkError('code'); return; }
    var retry = button('Надіслати ще раз', function () { submit(); });
    show(screen('😕', 'Не вийшло надіслати', 'Перевір інтернет і натисни кнопку ще раз. Твої відповіді збережені на цій сторінці, поки ти її не закриєш.',
      el('div', { 'class': 'lx-actions' }, retry)), 'center');
  }

  /* ---------- надсилання ---------- */

  function send(payload) {
    if (!CFG.scriptUrl) {
      return new Promise(function (resolve) { setTimeout(function () { resolve({ ok: true, demo: true }); }, 700); });
    }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 20000);
    // тіло-рядок іде як text/plain — так Apps Script приймає запит без зайвих перевірок браузера
    return fetch(CFG.scriptUrl, { method: 'POST', body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        clearTimeout(timer);
        if (!data || !data.ok) { var err = new Error((data && data.error) || 'server'); err.reason = data && data.error; throw err; }
        return data;
      }, function (err) { clearTimeout(timer); throw err; });
  }

  function submit() {
    if (state.sending || !state.pending) return;
    state.sending = true;
    var p = state.pending;
    var payload = {
      v: 1,
      k: state.code,
      name: state.name,
      topic: state.opts.topic,
      task: state.opts.task,
      result: String(p.result == null ? '' : p.result),
      answers: String(p.answers == null ? '' : p.answers),
      page: location.pathname,
      seconds: Math.round((Date.now() - state.startedAt) / 1000),
      website: state.trap || ''
    };
    showSending();
    send(payload).then(function (res) {
      state.sending = false;
      showDone(res);
    }, function (err) {
      state.sending = false;
      showFailed(err && err.reason);
    });
  }

  window.addEventListener('beforeunload', function (e) {
    if (state.pending) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- конфеті ---------- */

  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var colors = ['#FF7A45', '#FFC93C', '#3CB4A6', '#7CC6FE', '#EF5A6F', '#9B7BEA'];
    var box = el('div', { 'class': 'lx-confetti', 'aria-hidden': 'true' });
    for (var i = 0; i < 60; i++) {
      var s = el('i');
      s.style.left = (Math.random() * 100) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.6) + 's';
      s.style.animationDuration = (1.8 + Math.random() * 1.4) + 's';
      s.style.setProperty('--drift', (Math.random() * 160 - 80) + 'px');
      s.style.setProperty('--spin', (Math.random() * 720 - 360) + 'deg');
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 4000);
  }

  /* ---------- озвучка ---------- */

  var current = null;

  function audio(src, label) {
    var sound = new Audio(src);
    sound.preload = 'auto';
    var btn = el('button', { type: 'button', 'class': 'lx-audio', 'aria-label': label || 'Послухати' },
      el('span', { 'class': 'lx-audio-icon', 'aria-hidden': 'true',
        html: '<svg viewBox="0 0 24 24" width="28" height="28"><path fill="currentColor" d="M4 9.5v5a1 1 0 0 0 1 1h3l4.2 3.6A1 1 0 0 0 14 18.3V5.7a1 1 0 0 0-1.8-.8L8 8.5H5a1 1 0 0 0-1 1Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' }),
      label ? el('span', { 'class': 'lx-audio-label', text: label }) : null
    );
    function stop() { btn.classList.remove('is-playing'); }
    sound.addEventListener('ended', stop);
    sound.addEventListener('pause', stop);
    btn.addEventListener('click', function () {
      if (current && current !== sound) current.pause();
      current = sound;
      sound.currentTime = 0;
      btn.classList.add('is-playing');
      var p = sound.play();
      if (p && p.catch) p.catch(stop);
    });
    btn.play = function () { btn.click(); };
    return btn;
  }

  /* ---------- старт ---------- */

  function create(opts) {
    if (!opts || !opts.topic || !opts.task || typeof opts.render !== 'function') {
      throw new Error('Lesson.create: потрібні topic, task і render');
    }
    state.opts = opts;
    var start = function () {
      buildShell(opts);
      showLoading();
      state.code = (new URLSearchParams(location.search).get('k') || '').trim().toLowerCase();
      fetch(BASE + 'classes.json', { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (data) {
          var cls = state.code && data.classes && Object.prototype.hasOwnProperty.call(data.classes, state.code) ? data.classes[state.code] : null;
          if (!cls) { showLinkError('code'); return; }
          state.cls = cls;
          ui.classChip.textContent = 'Клас ' + cls;
          ui.classChip.hidden = false;
          showNameForm();
        }, function () { showLinkError('offline'); });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }

  function finish(result) {
    state.pending = result || {};
    submit();
  }

  window.Lesson = { create: create, finish: finish, audio: audio, shuffle: shuffle, el: el };
})();
