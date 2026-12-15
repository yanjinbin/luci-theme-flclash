/*
 * flclash-theme.js — Theme controller for luci-theme-flclash
 * Handles color-scheme (<meta name="color-scheme">), 7 FlClash accent seeds,
 * compact/full rail toggle, mobile drawer, appearance popover, and Cmd+K palette.
 */
(function () {
  'use strict';

  var SCHEME_KEY = 'flclash.colorScheme';
  var ACCENT_KEY = 'flclash.accent';
  var NAV_KEY = 'flclash.navMode';

  var ACCENTS = [
    { id: 'blue', label: 'Blue', hex: '#007aff' },
    { id: 'purple', label: 'Purple', hex: '#cb30e0' },
    { id: 'pink', label: 'Pink', hex: '#ff2d55' },
    { id: 'red', label: 'Red', hex: '#ff383c' },
    { id: 'orange', label: 'Orange', hex: '#de7405' },
    { id: 'yellow', label: 'Yellow', hex: '#b08c00' },
    { id: 'green', label: 'Green', hex: '#00a741' }
  ];

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }

  function safeSet(key, val) {
    try {
      if (val == null) localStorage.removeItem(key);
      else localStorage.setItem(key, val);
    } catch (_) {}
  }

  function getMetaScheme() {
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      meta.content = 'light dark';
      document.head.appendChild(meta);
    }
    return meta;
  }

  function applyScheme(value, persist) {
    var normalized = (value === 'light' || value === 'dark') ? value : 'light dark';
    getMetaScheme().content = normalized;
    if (persist) {
      safeSet(SCHEME_KEY, normalized === 'light dark' ? null : normalized);
    }
    syncControls();
  }

  function applyAccent(accent, persist) {
    var valid = ACCENTS.some(function (a) { return a.id === accent; }) ? accent : 'blue';
    if (valid === 'blue') {
      delete document.documentElement.dataset.accent;
    } else {
      document.documentElement.dataset.accent = valid;
    }
    if (persist) {
      safeSet(ACCENT_KEY, valid === 'blue' ? null : valid);
    }
    syncControls();
  }

  function applyNavMode(mode, persist) {
    var compact = mode === 'compact';
    if (compact) {
      document.documentElement.dataset.nav = 'compact';
    } else {
      delete document.documentElement.dataset.nav;
    }
    if (persist) {
      safeSet(NAV_KEY, compact ? 'compact' : null);
    }
    syncControls();
  }

  function setDrawerOpen(open) {
    var backdrop = document.getElementById('fl-backdrop');
    if (open) {
      document.documentElement.dataset.drawer = 'open';
      if (backdrop) backdrop.hidden = false;
    } else {
      delete document.documentElement.dataset.drawer;
      if (backdrop) backdrop.hidden = true;
    }
  }

  function syncControls() {
    var currentScheme = getMetaScheme().content || 'light dark';
    var currentAccent = document.documentElement.dataset.accent || 'blue';
    var currentNav = document.documentElement.dataset.nav === 'compact' ? 'compact' : 'full';
    var osDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

    document.querySelectorAll('[data-fl-scheme]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.flScheme === currentScheme));
      if (btn.dataset.flScheme === 'light dark' && btn.dataset.flSystemLabel) {
        btn.textContent = btn.dataset.flSystemLabel + ' (' + (osDark ? '暗' : '亮') + ')';
      }
    });

    document.querySelectorAll('[data-fl-accent]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.flAccent === currentAccent));
    });

    document.querySelectorAll('[data-fl-nav]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.flNav === currentNav));
    });

    var quickScheme = document.getElementById('fl-quick-scheme');
    if (quickScheme) {
      var isDark = currentScheme === 'dark' || (currentScheme === 'light dark' && osDark);
      quickScheme.setAttribute('data-dark', String(isDark));
    }

    var railToggle = document.getElementById('fl-rail-toggle');
    if (railToggle) {
      railToggle.setAttribute('aria-pressed', String(currentNav === 'compact'));
    }
  }

  function initCommandPalette() {
    var dialog = document.getElementById('fl-cmd-dialog');
    var input = document.getElementById('fl-cmd-input');
    var list = document.getElementById('fl-cmd-list');
    if (!dialog || !input || !list) return;

    function collectCommands() {
      var items = [];
      document.querySelectorAll('#mainmenu a[href]').forEach(function (a) {
        var text = (a.textContent || '').trim();
        if (!text) return;
        items.push({
          title: text,
          section: a.dataset.section || 'Navigation',
          action: function () {
            if (a.getAttribute('href').startsWith('#')) {
              a.click();
            } else {
              window.location.href = a.href;
            }
          }
        });
      });

      ACCENTS.forEach(function (seed) {
        items.push({
          title: 'Theme Accent: ' + seed.label,
          section: 'Appearance',
          action: function () { applyAccent(seed.id, true); }
        });
      });

      items.push(
        { title: 'Color Scheme: System', section: 'Appearance', action: function () { applyScheme('light dark', true); } },
        { title: 'Color Scheme: Light', section: 'Appearance', action: function () { applyScheme('light', true); } },
        { title: 'Color Scheme: Dark', section: 'Appearance', action: function () { applyScheme('dark', true); } }
      );
      return items;
    }

    function render(query) {
      var q = (query || '').trim().toLowerCase();
      var commands = collectCommands().filter(function (c) {
        return !q || c.title.toLowerCase().includes(q) || c.section.toLowerCase().includes(q);
      });
      list.textContent = '';
      commands.slice(0, 14).forEach(function (cmd, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fl-cmd-item';
        btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');

        var titleSpan = document.createElement('span');
        titleSpan.textContent = cmd.title;
        var secSpan = document.createElement('span');
        secSpan.className = 'fl-pill';
        secSpan.textContent = cmd.section;

        btn.appendChild(titleSpan);
        btn.appendChild(secSpan);
        btn.addEventListener('click', function () {
          dialog.close();
          cmd.action();
        });
        list.appendChild(btn);
      });
    }

    function openPalette() {
      input.value = '';
      render('');
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      input.focus();
    }

    document.querySelectorAll('[data-fl-open-cmd]').forEach(function (btn) {
      btn.addEventListener('click', openPalette);
    });

    input.addEventListener('input', function () {
      render(input.value);
    });

    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        var first = list.querySelector('.fl-cmd-item');
        if (first) {
          ev.preventDefault();
          first.click();
        }
      }
    });

    dialog.addEventListener('click', function (ev) {
      if (ev.target === dialog) dialog.close();
    });

    document.addEventListener('keydown', function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        if (dialog.open) dialog.close();
        else openPalette();
      }
    });
  }

  function init() {
    var storedScheme = safeGet(SCHEME_KEY);
    if (storedScheme === 'light' || storedScheme === 'dark') {
      applyScheme(storedScheme, false);
    }
    var storedAccent = safeGet(ACCENT_KEY);
    if (storedAccent) applyAccent(storedAccent, false);
    var storedNav = safeGet(NAV_KEY);
    if (storedNav === 'compact') applyNavMode('compact', false);

    // Build swatches if container exists
    document.querySelectorAll('[data-fl-swatches]').forEach(function (wrap) {
      wrap.textContent = '';
      ACCENTS.forEach(function (seed) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fl-swatch';
        btn.style.setProperty('--swatch', seed.hex);
        btn.dataset.flAccent = seed.id;
        btn.setAttribute('aria-label', seed.label);
        btn.title = seed.label;
        btn.addEventListener('click', function () {
          applyAccent(seed.id, true);
        });
        wrap.appendChild(btn);
      });
    });

    document.querySelectorAll('[data-fl-scheme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyScheme(btn.dataset.flScheme, true);
      });
    });

    document.querySelectorAll('[data-fl-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyNavMode(btn.dataset.flNav, true);
      });
    });

    var railToggle = document.getElementById('fl-rail-toggle');
    if (railToggle) {
      railToggle.addEventListener('click', function () {
        applyNavMode(document.documentElement.dataset.nav === 'compact' ? 'full' : 'compact', true);
      });
    }

    var quickScheme = document.getElementById('fl-quick-scheme');
    if (quickScheme) {
      quickScheme.addEventListener('click', function () {
        var cur = getMetaScheme().content || 'light dark';
        var osDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        var isDark = cur === 'dark' || (cur === 'light dark' && osDark);
        applyScheme(isDark ? 'light' : 'dark', true);
      });
    }

    // Appearance popover toggle
    var popBtn = document.getElementById('fl-appearance-btn');
    var pop = document.getElementById('fl-appearance-popover');
    if (popBtn && pop) {
      popBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var nextHidden = !pop.hidden;
        pop.hidden = nextHidden;
        popBtn.setAttribute('aria-expanded', String(!nextHidden));
      });
      document.addEventListener('click', function (ev) {
        if (!pop.hidden && !pop.contains(ev.target) && ev.target !== popBtn) {
          pop.hidden = true;
          popBtn.setAttribute('aria-expanded', 'false');
        }
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && !pop.hidden) {
          pop.hidden = true;
          popBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }

    // Mobile drawer
    var menuBtn = document.getElementById('fl-menu-btn');
    var backdrop = document.getElementById('fl-backdrop');
    if (menuBtn) {
      menuBtn.addEventListener('click', function () {
        setDrawerOpen(document.documentElement.dataset.drawer !== 'open');
      });
    }
    if (backdrop) {
      backdrop.addEventListener('click', function () { setDrawerOpen(false); });
    }

    // Cross-tab sync (never clears stored override on OS matchMedia changes)
    window.addEventListener('storage', function (ev) {
      if (ev.key === SCHEME_KEY) applyScheme(ev.newValue || 'light dark', false);
      if (ev.key === ACCENT_KEY) applyAccent(ev.newValue || 'blue', false);
      if (ev.key === NAV_KEY) applyNavMode(ev.newValue || 'full', false);
    });

    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncControls);
    }

    syncControls();
    initCommandPalette();
  }

  window.FlClashTheme = {
    ACCENTS: ACCENTS,
    applyScheme: applyScheme,
    applyAccent: applyAccent,
    applyNavMode: applyNavMode
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
