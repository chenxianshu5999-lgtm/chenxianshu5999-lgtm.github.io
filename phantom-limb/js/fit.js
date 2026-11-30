// Added for the web version: the stage is a fixed 1680 x 800, so on a smaller
// window it is scaled down to fit instead of being cut off. On a phone held
// upright a note asks for landscape.
(function () {
  var W = 1680, H = 800;
  var note = document.createElement('div');
  note.id = 'rotate-note';
  note.textContent = '请把手机横过来';
  document.body.appendChild(note);


  // On a phone a side window opens as a new tab with no way back, so it gets
  // a back button: it closes the tab, which returns to the demo where it was.
  var side = /\/newtabs\//.test(decodeURIComponent(location.pathname)) || /newpage\.html$/.test(location.pathname);
  var touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (side && touch) {
    var back = document.createElement('button');
    back.id = 'back-to-demo';
    back.type = 'button';
    back.textContent = '← 返回';
    var bs = document.createElement('style');
    bs.textContent = '#back-to-demo{position:fixed;z-index:100001;top:calc(env(safe-area-inset-top,0px) + 10px);left:calc(env(safe-area-inset-left,0px) + 10px);' +
      'padding:7px 12px;font:13px sans-serif;letter-spacing:.05em;color:#fff;background:rgba(0,0,0,.6);border:1px solid #777;border-radius:4px;opacity:.8;-webkit-tap-highlight-color:transparent}';
    document.head.appendChild(bs);
    document.body.appendChild(back);
    back.addEventListener('click', function () {
      try { if (window.opener && !window.opener.closed) window.opener.focus(); } catch (e) {}
      window.close();
      // Some in-app browsers do not let a page close itself.
      setTimeout(function () {
        if (history.length > 1) history.back();
        else location.href = /newtabs/.test(location.pathname) ? '../index.html' : 'index.html';
      }, 300);
    });
  }
  function fit() {
    var c = document.querySelector('#game .konvajs-content');
    var vw = window.innerWidth, vh = window.innerHeight;
    var phone = Math.min(screen.width, screen.height) < 600 || ('ontouchstart' in window && Math.min(vw, vh) < 600);
    note.style.display = phone && vh > vw ? 'flex' : 'none';
    if (!c) return;
    var s = Math.min(vw / W, vh / H, 1);
    c.style.flex = 'none';
    c.style.transformOrigin = 'center center';
    c.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', function () { setTimeout(fit, 250); });
  fit();
})();
