/* AKA-BIO: draws the route map. No libraries, no cookies. */
(function () {
  'use strict';
function run() {
  var root = document.querySelector('.aka'); if (!root || root.dataset.ready) return; root.dataset.ready = '1';
  var NS = 'http://www.w3.org/2000/svg', calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(p, n, a) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; }
  function all(s, r) { return [].slice.call((r || root).querySelectorAll(s)); }

  /* ---- route map ---- */
  var LAND = 'ACD4HzD/fwDA//93AAAAAAAAABjAy/v//////P8AgAL8fzj4/QPw//8fAAAAAPsAAIDA+///////////1//vIfZx8QOA//8HAAAA0P8/gAC+0/////////////////d7zB/g/x8AAAAA8P//yf//s/////////////////8X4Hvg/w0AAAAA/P/n/P///P////////////////8b9APA/wCAHwAA/PE////////////////////////cwA+A/wDABwAA//n//////////////////////z8ggAcAPwAAAADgP/7//////////////////////x8AfAAAPgAAAADwP/7///////////////8f/////w8A/AAAAAAAAADgfwz///////////////8P/P///w8A/hgAAAAAAABwPvj//////////////wMA+P///z8A+D8AAAAAADgAHPj//////////////wDAwP////8D+H8AAAAAADCAHf7/////////////PwDgoP////8//v8AAAAAAHaAA/7/////////////DwDwQP////8//v8DAAAAAMeA////////////////nwDgQP7///9//v8HAAAAAOfx/////////////////wdgAPz///////8LAAAAAMD5/////////////////wUgAPz//////wcEAAAAAAj+/////////////////wQAAND//////x0eAAAAAID//////////////////wAAAOD//////w8cAAAAAMD/////////////////fwAAAOD//////68AAAAAAID////Nf/z/////////fwIAAOD//////3cAAAAAAID/8//4P/7/////////HwIAAOD//////wgAAAAAAIA/83+AP/7/////////Dx4AAPD//////wAAAAAAAP6Dhj8APvz/////////AQcAAOD//////wAAAAAAAP4DHH8efvj/////////AAAAAOD/////HwAAAAAAAP6AUOP///z///////98AAEAAOD/////DwAAAAAAAP8AAMb/f/j//////z8wAAEAAMD/////DwAAAAAAAH4ADM7/f/j//////39hgAEAAMD/////BwAAAAAAAAj+AMDk///////////h4AAAAID/////BwAAAAAAALj/ARDk/////////39gfAAAAAD+////AQAAAAAAAPz/AADw//////////8AHQAAAAD8////AAAAAAAAAP7/BwLw//////////8BAQAAAADo//9/AAAAAAAAAP//Hz/5//////////8BAAAAAADI//9wAAAAAAAAAP//////f/////////8BAAAAAADQ/w9AAAAAAAAAgP/////7f/7///////8BAAAAAAAw/wPAAAAAAAAA4P/////3f/z///////8BAAAAAABA/gOAAAAAAAAA4P/////n/8D///////8AAAAAAABA/gMAAgAAAAAA8P/////P/xDg/////38AAAAAAACA/AMAAAAAAAAA+P////+P/z/A/////z8BAAAAAAAA+AOgAAAAAAAA+P////+f//8A/////w8BAAAAAAAA8AMGBgAAAAAA/P////+//38A/z/8PwEAAAAAAAAA8AcDHAAAAAAA+P////8//z8A/B/8HwAAAAAAAAAA4IcD4AEAAAAA+P////8//j8A/A/4nwACAAAAAAAAgP8BAAAAAAAA+P////9//A8A+AfwHwADAAAAAAAAAP4BAAAAAAAA+P////9//AMA+AHYPwADAAAAAAAAAMAfAAAAAAAA/P///////AEA+ADAfwABAAAAAAAAAAAfAAAAAAAA+P//////OQAA8ADAfwAIAAAAAAAAAAAcAAAAAAAA+P//////BwAA8ACAfgAAAAAAAAAAAAAYIAEAAAAA8P//////BwEA4ACAfAAMAAAAAAAAAAAYsD8AAAAA4P///////wEAYAAAEAAcAAAAAAAAAADg+n8AAAAAwP///////wAAYAGAAAAQAAAAAAAAAACA/v8BAAAAwP///////wAAAAGAAAAYAAAAAAAAAAAA/P8DAAAAgP/7////fwAAAAEAAyAIAAAAAAAAAAAA/P8/AAAAAG7w////fwAAAAAwB3AAAAAAAAAAAAAA/P9/AAAAAAAA////PwAAAABgRjgAAAAAAAAAAAAA/P9/AAAAAAAA////HwAAAADABj4AAAAAAAAAAAAA/v//AAAAAAAA////BwAAAACAg38AAAAAAAAAAAAA//9/AAAAAACA////AwAAAAAAhz8AAAAAAAAAAACA//9/BwAAAACA////AwAAAAAADz8CBgAAAAAAAACA////DwAAAAAA////AQAAAAAADp8B4AAAAAAAAACA/////wEAAAAA/v//AAAAAAAAHBBi/QcAAAAAAACA/////wMAAAAA/P9/AAAAAAAAGAAA4B8CAAAAAACA/////w8AAAAA/P//AAAAAAAAIAAAiD8BAAAAAAAA/////w8AAAAA/P9/AAAAAAAA4AMAgD8AAAAAAAAA/v///w8AAAAA+P9/AAAAAAAAACgzAGcAAAAAAAAA/v///wcAAAAA+P//AAAAAAAAAAAJAMAAAAAAAAAA/P///wMAAAAA+P//AAAAAAAAAAAAAAAAAAAAAAAA+P///wMAAAAA+P//gAAAAAAAAAAAPgYAAAAAAAAA+P///wEAAAAA/P//gAAAAAAAAAAAHwYAAAAAAAAA8P///wEAAAAA/P//wQAAAAAAAABwDw4AAAAAAAAA4P///wEAAAAA/v//8AAAAAAAAADwPw4AAAAAAAAAgP///wEAAAAA/v8/+AAAAAAAAAD8/x4AAAAAAAAAAP///wAAAAAA/P8feAAAAAAAAAD+/x8AAAAAAAAAAP///wAAAAAA/P8PcAAAAAAAAAD//z8AAAAAAAAAAP//fwAAAAAA+P8PeBAAAAAAAOD//38AAAAAAAAAAP//fwAAAAAA8P8POAAAAAAAAPj///8BAAAAAAAAAP//DwAAAAAA8P8POAAAAAAAAPj///8BAAAAAAAAAP//AwAAAAAA8P8POAAAAAAAAPj///8DAAAAAAAAgP//AQAAAAAA8P8DAAAAAAAAAPj///8HAAAAAAAAgP//AQAAAAAA8P8DAAAAAAAAAPj///8HAAAAAAAAgP//AQAAAAAA4P8DAAAAAAAAAPD///8HAAAAAAAAgP//AAAAAAAAwP8BAAAAAAAAAPD///8HAAAAAAAAgP9/AAAAAAAAwP8AAAAAAAAAAPD///8DAAAAAAAAgP8/AAAAAAAAgH8AAAAAAAAAAOAf+P8DAAAAAAAAgP8fAAAAAAAAgB8AAAAAAAAAAPAH8P8BAAAAAAAAwP8DAAAAAAAAAAAAAAAAAAAAAGAAkP8BAAAAAAAAwP8DAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAAAA4P8DAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAAAA4P8BAAAAAAAAAAAAAAAAAAAAAAAAADQAAAAAAAAA4D8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4C8AAAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAAwA8AAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAwA8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA0A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', COLS = 240, ROWS = 96, bits = Uint8Array.from(atob(LAND), function (c) { return c.charCodeAt(0); });
  var map = root.querySelector('.aka-map'), cv = map.querySelector('canvas'), ctx = cv.getContext('2d'), S = JSON.parse(map.dataset.stops), go = calm ? 1 : 0, hot = -1;
  // where each name sits beside its dot: left, right, above or below
  var SIDE = { 'Khulna': ['-100%', '40%'], 'Dhaka': ['-20%', '-170%'], 'Al Bayda': ['-50%', '60%'], 'Bangkok': ['10%', '50%'], 'Seoul': ['12%', '-50%'], 'Leuven': ['-50%', '-170%'], 'Toronto': ['-60%', '-170%'], 'Brisbane': ['-50%', '60%'], 'Houston': ['-60%', '60%'], 'New York': ['12%', '-20%'] };
  var pins = {}; S.forEach(function (s) { if (pins[s[2]]) return; var p = document.createElement('span'); p.textContent = s[2];
    p.style.left = (s[0] + 140) / 3 + '%'; p.style.top = (72 - s[1]) / 1.2 + '%'; p.style.setProperty('--tx', SIDE[s[2]][0]); p.style.setProperty('--ty', SIDE[s[2]][1]);
    root.querySelector('.aka-pins').appendChild(p); pins[s[2]] = p; });
  function drawMap() {
    var w = cv.clientWidth, h = cv.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2); if (!w) return;
    cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    var cw = w / COLS, ch = h / ROWS, r = Math.max(.7, cw * .33), i, x, y;
    ctx.fillStyle = '#c3cbe4';
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) { i = y * COLS + x; if (bits[i >> 3] & (1 << (i & 7))) { ctx.beginPath(); ctx.arc((x + .5) * cw, (y + .5) * ch, r, 0, 6.3); ctx.fill(); } }
    var P = S.map(function (s) { return [(s[0] + 140) / 300 * w, (72 - s[1]) / 120 * h]; }), n = (P.length - 1) * go;
    ctx.strokeStyle = '#1946f7'; ctx.lineCap = 'round';
    for (i = 0; i < P.length - 1; i++) {
      var t = Math.max(0, Math.min(1, n - i)); if (!t) break;
      var a = P[i], b = P[i + 1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - Math.abs(b[0] - a[0]) * .16 - 6;
      ctx.lineWidth = hot === i + 1 ? 4 : 1.8; ctx.beginPath(); ctx.moveTo(a[0], a[1]);
      for (var k = 1; k <= 30; k++) { var u = k / 30 * t, v = 1 - u; ctx.lineTo(v * v * a[0] + 2 * v * u * mx + u * u * b[0], v * v * a[1] + 2 * v * u * my + u * u * b[1]); }
      ctx.stroke();
    }
    P.forEach(function (p, j) { ctx.beginPath(); ctx.arc(p[0], p[1], hot === j ? 8 : w < 600 ? 3.5 : 5, 0, 6.3); ctx.fillStyle = hot === j ? '#1946f7' : '#0d1430'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.strokeStyle = '#1946f7'; });
  }
  map.land = bits; // the 3D map uses the same coastline
  function play() { if (go) return; var t0; requestAnimationFrame(function f(t) { t0 = t0 || t; go = Math.min(1, (t - t0) / 3200) || .001; drawMap(); if (go < 1) requestAnimationFrame(f); }); }
  if (!calm && window.IntersectionObserver) new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); play(); } }, { threshold: .35 }).observe(map); else go = 1;
  all('.aka-stops a').forEach(function (a) {
    var on = function (v) { return function () { hot = v ? +a.dataset.stop : -1; for (var k in pins) pins[k].classList.toggle('on', v && k === S[+a.dataset.stop][2]); drawMap(); }; };
    a.addEventListener('mouseenter', on(1)); a.addEventListener('focus', on(1)); a.addEventListener('mouseleave', on(0)); a.addEventListener('blur', on(0)); });
  drawMap();

  /* ---- keep the citation figures beside each place equal to the tables ---- */
  function totals() {
    var n = {}, sum = 0; all('[data-akx-group]').forEach(function (g) { var v = +g.querySelector('[data-akx-total]').textContent.replace(/\D/g, ''); n[g.dataset.akxGroup] = v; sum += v; });
    all('[data-aka-sum]').forEach(function (e) { e.textContent = e.dataset.akaSum.split('+').reduce(function (a, k) { return a + n[k]; }, 0).toLocaleString('en-US'); });
    all('[data-aka-bar]').forEach(function (e) { e.style.width = 100 * n[e.dataset.akaBar] / sum + '%'; });
  }
  if (window.MutationObserver) { var mo = new MutationObserver(totals); all('[data-akx-total]').forEach(function (e) { mo.observe(e, { childList: true, characterData: true, subtree: true }); }); }

  var lastW = 0; function fit() { if (root.clientWidth && root.clientWidth !== lastW) { lastW = root.clientWidth; drawMap(); } }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(root); else window.addEventListener('resize', fit);

}
  /* ---- research pages: one opens at a time, in place of the career page ---- */
  function show(id, focus) {
    var home = document.querySelector('.aka'), box = document.querySelector('.akr'); if (!home || !box) return false;
    var t = id && document.getElementById(id), pg = t && t.closest('.akr-page');
    if (id && !t) return false;
    home.hidden = !!pg; box.hidden = !pg;
    [].forEach.call(box.children, function (p) { p.hidden = p !== pg; });
    if (pg) { window.scrollTo(0, 0); if (focus) { var h = t.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    else if (t) { var q = t.closest('details'); if (q) q.open = true; t.scrollIntoView(); } else window.scrollTo(0, 0);
    return true;
  }
  function links(e) {
    var a = e.target.closest && e.target.closest('.aka a[href^="#"], .akr a[href^="#"]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    var id = a.getAttribute('href').slice(1); if (!show(id, true)) return;
    e.preventDefault(); try { history.pushState(null, '', '#' + id); } catch (x) {}
  }
  function fromURL() { show(decodeURIComponent(location.hash.slice(1))); }
  function start() {
    run(); var box = document.querySelector('.akr'); if (!box) return;
    if (!window.AKABio.on) { window.AKABio.on = 1; document.addEventListener('click', links); window.addEventListener('popstate', fromURL); }
    box.hidden = true; if (location.hash) fromURL();
  }
  window.AKABio = { run: start };
  if (!window.AKX_MANUAL) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
})();
