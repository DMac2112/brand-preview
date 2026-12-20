(function () {
  'use strict';

  var cleanups = new WeakMap();
  var variants = [
    { id: 'grid', label: 'Siatka' },
    { id: 'bento', label: 'Bento' },
    { id: 'strip', label: 'Pas' }
  ];

  function element(tag, className, content) {
    var node = document.createElement(tag);
    node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }

  function appendLink(parent, project) {
    if (!project.url) return;
    var row = element('div', 'pv-links');
    var link = element('a', 'pv-link', project.linkLabel || 'Zobacz stronę');
    link.href = project.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', link.textContent + ': ' + project.label + ' (otwiera się w nowej karcie)');
    row.appendChild(link);
    if (project.page) {
      var about = element('a', 'pv-link pv-about', 'O projekcie');
      about.href = project.page;
      about.setAttribute('aria-label', 'O projekcie: ' + project.label);
      row.appendChild(about);
    }
    parent.appendChild(row);
  }

  function appendCopy(parent, project, includeTitle, includeDescription) {
    if (includeTitle) parent.appendChild(element('h3', 'pv-title', project.label));
    if (project.status) parent.appendChild(element('p', 'pv-status', project.status));
    if (includeDescription && project.description) {
      parent.appendChild(element('p', 'pv-description', project.description));
    }
    appendLink(parent, project);
  }

  /* Before/after: old site on the left of the seam, new one on the right.
     A native range input carries keyboard and screen readers; the pointer works on the whole picture.
     It opens on the old site, then moves once to the middle when the card comes into view. */
  function compare(media, after, project, base) {
    var wrap = element('div', 'pv-compare');
    var before = element('img', 'pv-image pv-before');
    var range = element('input', 'pv-range');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var touched = false, drag = null, frame = 0;

    before.width = after.width;
    before.height = after.height;
    before.sizes = after.sizes;
    before.srcset = project.before.srcset;
    before.src = base + project.before.image;
    before.alt = 'Poprzednia strona: ' + project.label;
    before.loading = 'lazy';
    before.decoding = 'async';
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '1';
    range.setAttribute('aria-label', 'Porównaj poprzednią i nową stronę: ' + project.label);

    function set(value) {
      value = Math.max(0, Math.min(100, value));
      range.value = String(Math.round(value));
      range.setAttribute('aria-valuetext', 'Poprzednia strona: ' + range.value + '%, nowa strona: ' + (100 - range.value) + '%');
      wrap.style.setProperty('--seam', value + '%');
      wrap.classList.toggle('is-old', value > 80);
      wrap.classList.toggle('is-new', value < 20);
    }
    function take() {
      touched = true;
      window.cancelAnimationFrame(frame);
    }
    function follow(event) {
      var box = wrap.getBoundingClientRect();
      set((event.clientX - box.left) / box.width * 100);
    }
    function release(event) {
      if (!drag) return;
      if (event.type === 'pointerup' && !drag.moved) follow(event);
      drag = null;
    }

    range.addEventListener('input', function () { take(); set(Number(range.value)); });
    wrap.addEventListener('pointerdown', function (event) {
      if (event.button) return;
      take();
      drag = { moved: false, touch: event.pointerType === 'touch', x: event.clientX, y: event.clientY };
      wrap.setPointerCapture(event.pointerId);
      // A finger may be starting a page scroll, so only a mouse or pen moves the seam straight away.
      if (event.pointerType !== 'touch') { event.preventDefault(); range.focus({ preventScroll: true }); follow(event); }
    });
    wrap.addEventListener('pointermove', function (event) {
      if (!drag) return;
      if (!drag.moved && drag.touch) {
        var dx = Math.abs(event.clientX - drag.x), dy = Math.abs(event.clientY - drag.y);
        if (dx < 6 || dx < dy) return;
      }
      drag.moved = true;
      follow(event);
    });
    wrap.addEventListener('pointerup', release);
    wrap.addEventListener('pointercancel', release);

    media.classList.add('pv-media-compare');
    wrap.appendChild(after);
    wrap.appendChild(before);
    wrap.appendChild(element('span', 'pv-side pv-side-old', 'Przed'));
    wrap.appendChild(element('span', 'pv-side pv-side-new', 'Po'));
    wrap.appendChild(range);
    var seam = element('span', 'pv-seam');
    seam.setAttribute('aria-hidden', 'true');
    seam.innerHTML = '<span class="pv-grip"><svg viewBox="0 0 24 24" focusable="false"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></span>';
    wrap.appendChild(seam);
    media.appendChild(wrap);

    if (still || !window.IntersectionObserver) { set(50); return; }
    set(100);
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      observer.disconnect();
      var begin = 0;
      function glide(now) {
        if (touched || !wrap.isConnected) return;
        if (!begin) begin = now;
        var t = Math.max(0, Math.min(1, (now - begin - 500) / 1100));
        set(100 - 50 * t * t * (3 - 2 * t));
        if (t < 1) frame = window.requestAnimationFrame(glide);
      }
      frame = window.requestAnimationFrame(glide);
    }, { threshold: 0.7 });
    observer.observe(wrap);
  }

  function card(project, id, base, index) {
    var article = element('article', 'pv-card' + (project.image ? '' : ' pv-card-text'));
    article.dataset.projectIndex = String(index + 1);
    var media = element('div', 'pv-media' + (project.image ? '' : ' pv-metal'));
    article.appendChild(media);

    if (project.image) {
      var img = element('img', 'pv-image');
      if (project.width && project.height) {
        img.width = project.width;
        img.height = project.height;
      }
      if (project.srcset) {
        img.srcset = project.srcset;
        img.sizes = '(max-width: 760px) calc(100vw - 140px), (max-width: 1100px) 38vw, (max-width: 1560px) 25vw, 384px';
      }
      img.src = base + project.image;
      img.alt = (project.before ? 'Nowa strona: ' : 'Zrzut ekranu strony: ') + project.label;
      img.loading = 'lazy';
      img.decoding = 'async';
      media.appendChild(img);
      if (project.before) compare(media, img, project, base);
    } else if (id === 'strip') {
      var label = element('span', 'pv-metal-title', project.label);
      label.setAttribute('aria-hidden', 'true');
      media.appendChild(label);
    } else {
      media.appendChild(element('h3', 'pv-metal-title', project.label));
      var metalCopy = element('div', 'pv-metal-copy');
      if (project.description) {
        metalCopy.appendChild(element('p', 'pv-description', project.description));
      }
      if (id === 'bento') appendCopy(metalCopy, project, false, false);
      media.appendChild(metalCopy);
    }

    if (project.image || id !== 'bento') {
      var caption = element('div', 'pv-caption');
      appendCopy(caption, project, Boolean(project.image) || id === 'strip',
        Boolean(project.image) || id === 'strip');
      article.appendChild(caption);
    }
    return article;
  }

  function attachStrip(mount, row) {
    var track = element('div', 'pv-progress');
    track.setAttribute('aria-hidden', 'true');
    var fill = element('span', 'pv-progress-fill');
    track.appendChild(fill);
    mount.appendChild(track);

    function updateProgress() {
      var distance = row.scrollWidth - row.clientWidth;
      var progress = distance > 0 ? row.scrollLeft / distance : 1;
      fill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, progress)) + ')';
    }

    function onKeydown(event) {
      if (event.target !== row || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        row.scrollTo({ left: event.key === 'Home' ? 0 : row.scrollWidth, behavior: 'auto' });
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var first = row.firstElementChild;
      var gap = parseFloat(window.getComputedStyle(row).columnGap) || 0;
      var step = first ? first.getBoundingClientRect().width + gap : row.clientWidth;
      row.scrollBy({
        left: event.key === 'ArrowRight' ? step : -step,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }

    row.addEventListener('scroll', updateProgress, { passive: true });
    row.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', updateProgress, { passive: true });
    var observer = null;
    if (window.ResizeObserver) {
      observer = new ResizeObserver(updateProgress);
      observer.observe(row);
      Array.prototype.forEach.call(row.children, function (child) { observer.observe(child); });
    }
    updateProgress();
    cleanups.set(mount, function () {
      row.removeEventListener('scroll', updateProgress);
      row.removeEventListener('keydown', onKeydown);
      window.removeEventListener('resize', updateProgress);
      if (observer) observer.disconnect();
    });
  }

  window.ProjectVariants = {
    list: variants,
    render: function (id, mount, projects, base) {
      if (!mount) return;
      var cleanup = cleanups.get(mount);
      if (cleanup) cleanup();
      cleanups.delete(mount);
      if (!variants.some(function (variant) { return variant.id === id; })) id = 'grid';
      mount.replaceChildren();
      mount.className = 'pv pv-' + id;
      var container = mount;
      if (id === 'strip') {
        container = element('div', 'pv-row');
        container.tabIndex = 0;
        container.setAttribute('role', 'region');
        container.setAttribute('aria-label', 'Przewijana lista realizacji');
        mount.appendChild(container);
      }
      (projects || []).forEach(function (project, index) {
        container.appendChild(card(project, id, base || '', index));
      });
      if (id === 'strip') attachStrip(mount, container);
    }
  };
}());
