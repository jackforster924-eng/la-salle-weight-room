/* "Install the app" bar. Shows only where the site can be added as an app, and never inside the app itself or a frame.
   Settings come from the script tag: data-app (name), data-icon, data-bg, data-fg, data-btn, data-btn-fg. */
(function () {
  var tag = document.currentScript, d = tag ? tag.dataset : {}, KEY = 'install-bar-hidden';
  if (window.top !== window.self) return;
  if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true) return;
  var iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ask = null, bar = null, dlg = null;
  function hidden() { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < 30 * 864e5; } catch (e) { return false; } }
  function make(t, css, text) { var n = document.createElement(t); n.style.cssText = css; if (text) n.textContent = text; return n; }
  var font = 'font-family:inherit;line-height:1.25;letter-spacing:normal;text-transform:none;';
  function button(text, bg, fg) { var b = make('button', font + 'font-size:16px;font-weight:700;min-height:44px;padding:0 16px;margin:0;border:0;border-radius:6px;cursor:pointer;white-space:nowrap;background:' + bg + ';color:' + fg, text); b.type = 'button'; return b; }
  function remove() { if (bar) { bar.remove(); bar = null; } }
  function help() {
    if (!dlg) {
      dlg = make('dialog', font + 'border:0;border-radius:10px;padding:22px;width:min(400px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#16203a;font-size:17px;text-align:left');
      dlg.setAttribute('aria-label', 'Add ' + d.app + ' to your home screen');
      var ol = make('ol', 'margin:12px 0 14px;padding-left:22px;list-style:decimal');
      ['Tap the Share button (a square with an arrow). In newer versions of Safari it is under the ••• button.', 'Tap Add to Home Screen, then Add.', 'Open ' + d.app + ' from your home screen.'].forEach(function (t) { ol.append(make('li', 'margin:0 0 8px;padding:0', t)); });
      var ok = button('Got it', d.bg, d.fg); ok.onclick = function () { dlg.close(); };
      dlg.append(make('div', 'font-size:21px;font-weight:700', 'Add to your home screen'), ol, make('p', 'margin:0 0 16px;font-size:15px;color:#4a5468', 'No Add to Home Screen option? Open this page in Safari.'), ok);
      document.body.append(dlg);
    }
    dlg.showModal();
  }
  function show() {
    if (bar || hidden()) return;
    bar = make('aside', font + 'display:flex;align-items:center;gap:12px;padding:8px max(8px,env(safe-area-inset-right)) 8px max(14px,env(safe-area-inset-left));font-size:16px;background:' + d.bg + ';color:' + d.fg);
    bar.id = 'install-bar'; bar.setAttribute('aria-label', 'Install the app');
    var img = make('img', 'width:36px;height:36px;border-radius:8px;flex:none;display:block'); img.src = d.icon; img.alt = '';
    var name = make('span', 'flex:1;min-width:0;font-weight:700', d.app), go = button('Install the app', d.btn, d.btnFg);
    var x = make('button', font + 'width:44px;height:44px;flex:none;padding:0;margin:0;border:0;background:none;color:inherit;font-size:26px;cursor:pointer', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Hide this');
    go.onclick = function () { if (!ask) return help(); var a = ask; ask = null; a.prompt(); a.userChoice.then(function (r) { if (r.outcome === 'accepted') remove(); else remove(); }); };
    x.onclick = function () { try { localStorage.setItem(KEY, Date.now()); } catch (e) { } remove(); };
    bar.append(img, name, go, x);
    var head = document.querySelector('body > header'); if (head) head.before(bar); else document.body.prepend(bar);
    var css = document.createElement('style'); css.textContent = '@media print{#install-bar{display:none!important}}#install-bar button:focus-visible{outline:3px solid currentColor;outline-offset:2px}'; bar.append(css);
  }
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; show(); });
  addEventListener('appinstalled', remove);
  if (iOS) show();
})();
