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
      themeButton.setAttribute('aria-pressed', dark ? 'true' : 'false');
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

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  // Turning a phone and turning it back returns to the same line. Browsers alone lose it near the page end,
  // where the turned page is too short to reach the spot.
  if (window.matchMedia('(pointer: coarse)').matches) {
    var width = root.clientWidth, place = window.scrollY, turnedAt = 0, left = null;
    window.addEventListener('scroll', function () {
      if (root.clientWidth !== width) return;
      place = window.scrollY;
      // Just after a turn it is the browser that scrolls, not the visitor.
      if (left && performance.now() - turnedAt < 500) left.rest = place;
    }, { passive: true });
    window.addEventListener('resize', function () {
      if (root.clientWidth === width) return;
      if (!left || Math.abs(place - left.rest) > 2) left = { width: width, y: place };
      width = root.clientWidth;
      turnedAt = performance.now();
      if (left.width === width) window.scrollTo({ top: left.y, behavior: 'instant' });
      place = left.rest = window.scrollY;
    });
  }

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
  // On a computer: zooming the page or resizing the window keeps the line being read where it is on the screen.
  if (!window.matchMedia('(pointer: fine)').matches) return;
  // at: where on the screen that line is (0 top, 1 bottom); rest: where the page came to rest after the last change.
  var root = document.documentElement, width = root.clientWidth, line = null, at = 0, rest = -9, timer = 0;
  function note() {
    timer = 0;
    line = null;
    if (window.scrollY < 2 || root.clientWidth !== width) return;
    var best = Infinity, all = document.querySelectorAll('main h1,main h2,main h3,main p,main li,main dt,main dd');
    for (var i = 0; i < all.length; i++) {
      var box = all[i].getBoundingClientRect(), off = Math.abs(box.top / window.innerHeight - 0.3);
      if (box.height && off < best) { best = off; line = all[i]; at = box.top / window.innerHeight; }
    }
  }
  window.addEventListener('scroll', function () {
    if (root.clientWidth !== width || Math.abs(window.scrollY - rest) <= 2) return;
    rest = -9;
    window.clearTimeout(timer);
    timer = window.setTimeout(note, 120);
  }, { passive: true });
  window.addEventListener('resize', function () {
    if (root.clientWidth === width) return;
    width = root.clientWidth;
    // Still scrolling: no line has been noted for this place yet.
    if (timer || !line) return;
    window.scrollBy({ top: line.getBoundingClientRect().top - at * window.innerHeight, behavior: 'instant' });
    rest = window.scrollY;
  });
  note();
})();
