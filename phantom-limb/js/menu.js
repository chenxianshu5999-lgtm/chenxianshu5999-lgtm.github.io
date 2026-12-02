// Added for the web version: a settings button in the top-right corner opens
// a small panel with the colour filters, restart, and three save slots.
// Progress itself is kept automatically (see game.js, "pl-progress"), so a
// refresh carries on where the reader was; the slots are separate copies
// that stay until they are overwritten, whatever happens to the progress.
(function () {
  var SLOTS_KEY = 'pl-slots', FILTER_KEY = 'pl-filter', N = 3;
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var css = document.createElement('style');
  css.textContent =
    '#pl-gear{position:fixed;z-index:100001;top:calc(env(safe-area-inset-top,0px) + 12px);right:calc(env(safe-area-inset-right,0px) + 12px);' +
    'width:38px;height:38px;padding:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);border:1px solid #666;border-radius:50%;color:#ddd;cursor:pointer;opacity:0;transform:translateX(70px);transition:transform .28s ease,opacity .28s ease;-webkit-tap-highlight-color:transparent}' +
    '#pl-gear.on,#pl-gear.peek{opacity:.85;transform:none}' +
    '#pl-hot{position:fixed;z-index:100000;top:0;right:0;width:90px;height:80px}' +
    '#pl-gear svg{width:20px;height:20px}' +
    // The gear stays invisible until its corner is clicked; a one-time hint says where it is.
    '#pl-hint{position:fixed;z-index:100002;top:calc(env(safe-area-inset-top,0px) + 58px);right:calc(env(safe-area-inset-right,0px) + 18px);padding:7px 12px;font:13px/1.4 sans-serif;letter-spacing:.05em;color:#fff;background:rgba(0,0,0,.72);border:1px solid #888;border-radius:4px;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#pl-hint:before{content:"";position:absolute;top:-7px;right:12px;border:7px solid transparent;border-top:0;border-bottom-color:#888}' +
    '#pl-hint .ring{position:fixed;top:calc(env(safe-area-inset-top,0px) + 12px);right:calc(env(safe-area-inset-right,0px) + 12px);width:36px;height:36px;border:1px dashed #aaa;border-radius:50%;pointer-events:none;animation:pl-blink 1.6s ease-in-out infinite}' +
    '@keyframes pl-blink{50%{opacity:.25}}' +
    '#pl-rhint{margin-top:28px;display:flex;flex-direction:column;align-items:center;gap:10px;font-size:13px;color:#ccc;cursor:pointer}' +
    '#pl-rhint .phone{position:relative;width:132px;height:64px;border:1px solid #888;border-radius:8px}' +
    '#pl-rhint .dot{position:absolute;top:5px;right:5px;width:11px;height:11px;border:1px solid #fff;border-radius:50%;animation:pl-blink 1.6s ease-in-out infinite}' +
    '#pl-rhint .tip{position:absolute;top:2px;right:22px;font-size:11px;color:#fff;white-space:nowrap}' +
    '#pl-rhint small{font-size:11px;color:#777}' +
    '#rotate-note{flex-direction:column}@media (orientation:portrait) and (max-width:600px){#pl-hint{display:none}}' +
    '#pl-panel{position:fixed;z-index:100001;top:calc(env(safe-area-inset-top,0px) + 58px);right:calc(env(safe-area-inset-right,0px) + 12px);width:260px;max-height:calc(100dvh - 76px);overflow:auto;' +
    'background:rgba(12,12,12,.94);border:1px solid #555;border-radius:6px;color:#ddd;font:13px/1.5 sans-serif;padding:12px 14px 14px;display:none;box-shadow:0 6px 24px rgba(0,0,0,.5)}' +
    '#pl-panel.is-open{display:block}' +
    '#pl-panel h3{margin:10px 0 6px;font-size:11px;font-weight:normal;letter-spacing:.12em;color:#888}#pl-panel h3:first-child{margin-top:0}' +
    '#pl-panel button{font:inherit;color:#ddd;background:rgba(255,255,255,.04);border:1px solid #555;border-radius:4px;padding:6px 10px;cursor:pointer}' +
    '#pl-panel button:hover{border-color:#999}#pl-panel button.active{background:rgba(255,255,255,.2);border-color:#fff}' +
    '#pl-filters{display:flex;flex-wrap:wrap;gap:6px}#pl-filters .accessibility-button{min-width:0;padding:5px 8px;font-size:12px}' +
    '.pl-slot{display:flex;align-items:center;gap:6px;margin-bottom:6px}.pl-slot .info{flex:1;min-width:0;font-size:12px;color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.pl-slot button{padding:4px 8px;font-size:12px}.pl-slot button:disabled{opacity:.35;cursor:default}' +
    '#pl-restart.armed{border-color:#e66;color:#f99}#pl-msg{margin-top:8px;font-size:12px;color:#9c9;min-height:1em}' +
    '.accessibility-controls{display:none!important}' +
    '@media (max-height:500px){#pl-gear{width:32px;height:32px;top:8px;right:8px}#pl-hint{top:46px;right:12px}#pl-hint .ring{width:30px;height:30px;top:8px;right:8px}#pl-panel{top:46px;right:8px;width:300px;padding:8px 10px 10px;max-height:calc(100dvh - 54px)}' +
    '#pl-panel h3{margin:6px 0 4px}.pl-slot{margin-bottom:4px}}';
  document.head.appendChild(css);

  var gear = document.createElement('button');
  gear.id = 'pl-gear'; gear.type = 'button'; gear.setAttribute('aria-label', '设置');
  gear.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

  var panel = document.createElement('div');
  panel.id = 'pl-panel';
  panel.innerHTML = '<h3>色彩</h3><div id="pl-filters"></div>' +
    '<h3>存档</h3><div id="pl-slots"></div>' +
    '<h3>进度</h3><button type="button" id="pl-restart">重新开始</button><div id="pl-msg"></div>' +
    '<h3>退出</h3><button type="button" id="pl-exit">退出</button>';
  // An invisible corner zone: the mouse entering it slides the gear in from
  // the right; on a touch screen a tap there opens the menu.
  var hot = document.createElement('div');
  hot.id = 'pl-hot';
  document.body.append(hot, gear, panel);
  var hideT = 0;
  var peek = function () { clearTimeout(hideT); gear.classList.add('peek'); };
  var unpeek = function () { clearTimeout(hideT); hideT = setTimeout(function () { gear.classList.remove('peek'); }, 400); };
  [hot, gear].forEach(function (el) {
    el.addEventListener('mouseenter', peek);
    el.addEventListener('mouseleave', unpeek);
  });
  ['mousedown', 'pointerdown', 'touchstart'].forEach(function (t) {
    hot.addEventListener(t, function (e) { e.stopPropagation(); });
  });
  hot.addEventListener('click', function (e) { e.stopPropagation(); gear.click(); });

  // Clicks on the menu must not reach the game (its first click starts it).
  ['mousedown', 'pointerdown', 'touchstart', 'click'].forEach(function (t) {
    gear.addEventListener(t, function (e) { e.stopPropagation(); });
    panel.addEventListener(t, function (e) { e.stopPropagation(); });
  });

  // Colour filters: the existing buttons are moved in, and the choice is kept.
  var filters = panel.querySelector('#pl-filters');
  document.querySelectorAll('.accessibility-controls .accessibility-button').forEach(function (b) {
    filters.appendChild(b);
    b.addEventListener('click', function () {
      var on = filters.querySelector('.active');
      write(FILTER_KEY, on ? on.id : null);
    });
  });
  var savedFilter = read(FILTER_KEY, null);
  if (savedFilter && document.getElementById(savedFilter)) document.getElementById(savedFilter).click();

  var msg = panel.querySelector('#pl-msg');
  var say = function (t) { msg.textContent = t; clearTimeout(say.t); say.t = setTimeout(function () { msg.textContent = ''; }, 2500); };
  var progress = function () { return read('pl-progress', []); };
  var stamp = function (d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  };
  var go = function (list, folds) { write('pl-progress', list); write('pl-folded', folds || []); location.reload(); };

  function drawSlots() {
    var slots = read(SLOTS_KEY, []), box = panel.querySelector('#pl-slots');
    box.innerHTML = '';
    for (var i = 0; i < N; i++) (function (i) {
      var s = slots[i], row = document.createElement('div');
      row.className = 'pl-slot';
      var info = document.createElement('span');
      info.className = 'info';
      info.textContent = (i + 1) + '　' + (s ? s.p.length + ' 节 · ' + (s.p[s.p.length - 1] || '开头') + ' · ' + s.t : '空');
      var save = document.createElement('button'); save.type = 'button'; save.textContent = '存';
      var load = document.createElement('button'); load.type = 'button'; load.textContent = '读'; load.disabled = !s;
      save.addEventListener('click', function () {
        var all = read(SLOTS_KEY, []);
        all[i] = { p: progress(), f: read('pl-folded', []), t: stamp(new Date()) };
        write(SLOTS_KEY, all); drawSlots(); say('已存入 ' + (i + 1));
      });
      load.addEventListener('click', function () { var all = read(SLOTS_KEY, []); if (all[i]) go(all[i].p, all[i].f); });
      row.append(info, save, load); box.appendChild(row);
    })(i);
  }

  // Restart asks twice; it clears the progress but never the save slots.
  var restart = panel.querySelector('#pl-restart'), armed = 0;
  restart.addEventListener('click', function () {
    if (!armed) {
      restart.classList.add('armed'); restart.textContent = '再点一次确认（存档会保留）';
      armed = setTimeout(function () { armed = 0; restart.classList.remove('armed'); restart.textContent = '重新开始'; }, 3000);
      return;
    }
    go([]);
  });

  // Exit goes back to the demo's page on the site (the one with "Play the
  // demo"); progress is already kept, so nothing is lost.
  panel.querySelector('#pl-exit').addEventListener('click', function () {
    location.href = '../#phantom-limb';
  });

  gear.addEventListener('click', function () {
    var open = panel.classList.toggle('is-open');
    gear.classList.toggle('on', open);
    if (open) drawSlots();
    dismissHints();
  });
  document.addEventListener('pointerdown', function (e) {
    if (panel.classList.contains('is-open') && !panel.contains(e.target) && !gear.contains(e.target)) {
      panel.classList.remove('is-open'); gear.classList.remove('on');
    }
  }, true);

  // One-time hints. On a computer (or a phone already sideways) a note under
  // the corner says to click there; on the "turn your phone" screen a small
  // sideways phone shows where the button will be. Either goes on one click
  // and is not shown again.
  var HINT_KEY = 'pl-hint-seen', hint = null, rhint = null;
  function dismissHints() {
    if (hint) { hint.remove(); hint = null; }
    if (rhint) { rhint.remove(); rhint = null; }
    write(HINT_KEY, 1);
  }
  if (!read(HINT_KEY, 0)) {
    hint = document.createElement('div');
    hint.id = 'pl-hint';
    var touchy = window.matchMedia && matchMedia('(hover: none)').matches;
    hint.innerHTML = '<span class="ring"></span>' + (touchy ? '点击此处呼出设置菜单' : '鼠标移到此处呼出设置菜单');
    document.body.appendChild(hint);
    hint.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    hint.addEventListener('click', function (e) { e.stopPropagation(); dismissHints(); });
    // Any other click (e.g. the one that starts the game) also clears it.
    document.addEventListener('pointerdown', function onDown(e) {
      if (!hint) return document.removeEventListener('pointerdown', onDown, true);
      var note = document.getElementById('rotate-note');
      if (note && note.style.display !== 'none' && note.contains(e.target)) return;
      if (e.target !== hint && !gear.contains(e.target) && e.target !== hot) dismissHints();
    }, true);
    hot.addEventListener('mouseenter', function () { if (hint) dismissHints(); });

    var note = document.getElementById('rotate-note');
    if (note) {
      rhint = document.createElement('div');
      rhint.id = 'pl-rhint';
      rhint.innerHTML = '<div class="phone"><span class="tip">设置在这里 →</span><span class="dot"></span></div>' +
        '<div>横过来后，点右上角这个位置可以呼出设置菜单</div><small>点一下关闭提示</small>';
      note.appendChild(rhint);
      rhint.addEventListener('click', function (e) { e.stopPropagation(); dismissHints(); });
    }
  }
})();
