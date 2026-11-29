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
