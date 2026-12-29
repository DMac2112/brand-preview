/* V6 legal page (polityka-prywatnosci.html) and 404.html: theme switch (same localStorage key as the main page),
   current year and section index highlight. No network, no cookies. */
(function () {
  'use strict';
  var root = document.documentElement;

  var themeButton = document.querySelector('.theme');
  var themeColor = document.querySelector('meta[name="theme-color"]');
  function syncTheme() {
    var dark = root.dataset.theme === 'dark';
    if (themeButton) {
      themeButton.setAttribute('aria-label', dark ? 'Włącz tryb jasny' : 'Włącz tryb ciemny');
    }
    if (themeColor) themeColor.setAttribute('content', dark ? '#111315' : '#F7F8F9');
  }
  syncTheme();
  if (themeButton) themeButton.addEventListener('click', function () {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('dm-theme', root.dataset.theme); } catch (e) {}
    syncTheme();
  });
  // Back and Forward bring the page back as it was left: take the theme chosen on another page since.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    try { root.dataset.theme = localStorage.getItem('dm-theme') === 'dark' ? 'dark' : 'light'; } catch (x) {}
    syncTheme();
  });

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  // highlight the section being read in the index
  var links = [].slice.call(document.querySelectorAll('.index a[href^="#"]'));
  if (links.length && 'IntersectionObserver' in window) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      var current = null;
      for (var i = 0; i < links.length; i++) {
        var id = links[i].getAttribute('href').slice(1);
        if (visible[id]) { current = id; break; }
      }
      if (!current) return;
      links.forEach(function (a) {
        if (a === byId[current]) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-10% 0px -55% 0px' });
    links.forEach(function (a) {
      var target = document.getElementById(a.getAttribute('href').slice(1));
      if (target) io.observe(target);
    });
  }
})();

(function () {
  // Turning a phone or resizing the window: what stood near the top stays near the top.
  // at: its distance from the top, tall: the window's height then; part: for one that began above the window, how much of it was above the upper third.
  var root = document.documentElement, width = root.clientWidth, line = null, at = 0, tall = 1, part = 0, rest = -9, high = 0, queued = 0, settling = 0;
  function note() {
    queued = 0;
    if (settling || root.clientWidth !== width) return;
    line = null;
    if (window.scrollY < 2) return;
    tall = window.innerHeight;
    var third = tall / 3, best = Infinity, all = document.querySelectorAll('main h1,main h2,main h3,main p,main li,main dt,main dd,main img');
    for (var i = 0; i < all.length; i++) {
      var box = all[i].getBoundingClientRect();
      if (!box.height || box.bottom <= 0 || box.right <= 0 || box.left >= width) continue;
      // First choice: the highest one that starts in the upper third. Else the smallest one across it, else the nearest.
      var off = box.top >= 0 && box.top < third ? box.top : box.top < third && box.bottom > third ? 1e5 + box.height : 2e5 + Math.abs(box.top - third);
      if (off < best) { best = off; line = all[i]; at = box.top; part = (third - box.top) / box.height; }
    }
  }
  function place() {
    if (!line || !line.isConnected) return;
    var box = line.getBoundingClientRect(), third = window.innerHeight / 3;
    window.scrollBy({ top: box.top - (at < 0 ? third - part * box.height : Math.min(at, Math.max(third, at * window.innerHeight / tall))), behavior: 'instant' });
    rest = window.scrollY;
    high = window.innerHeight;
  }
  function settled() { window.clearTimeout(settling); settling = 0; }
  window.addEventListener('scroll', function () {
    // The page's own scroll after a change is not the visitor's. Nor is the browser's own when only the height of the window changes.
    if (queued || settling || root.clientWidth !== width || Math.abs(window.scrollY - rest) <= 2) return;
    if (rest >= 0 && window.innerHeight !== high) { rest = window.scrollY; high = window.innerHeight; return; }
    rest = -9;
    queued = window.requestAnimationFrame(note);
  }, { passive: true });
  window.addEventListener('resize', function () {
    if (root.clientWidth === width) return;
    width = root.clientWidth;
    settled();
    if (!line) return;
    // Once the layout has settled; a visitor who is already moving the page is left alone.
    settling = window.setTimeout(function () { place(); settled(); }, 250);
    window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { if (settling) place(); }); });
  });
  ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(function (type) {
    window.addEventListener(type, function () { settled(); rest = -9; }, { passive: true });
  });
  note();
})();
