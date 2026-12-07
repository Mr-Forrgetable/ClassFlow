/**
 * Glass Tab Menu — Adapted from LeiBox `glass-tab-menu` (https://leibox.pantoria.cn)
 * Design reference attribution: solutionb (https://x.com/SolutionB2u/status/2113575003341881728/video/1)
 * Retains LeiBox five-spring morph choreography: frosted 4-tab bar expanding into 6-action grid,
 * translucent sliding lens selection, and rotating elastic plus toggle.
 */
(function (global) {
  'use strict';

  var STYLE_ID = 'leibox-glass-tab-menu-style';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.gt-dock-root{',
      '  position:fixed;left:0;right:0;',
      '  bottom:calc(var(--safe-bottom, env(safe-area-inset-bottom, 0px)) + 12px);',
      '  z-index:38;display:flex;justify-content:center;',
      '  pointer-events:none;user-select:none;-webkit-user-select:none;',
      '  --gt-panel-bg:linear-gradient(160deg,rgba(255,255,255,.72),rgba(246,247,252,.52));',
      '  --gt-panel-border:rgba(255,255,255,.88);',
      '  --gt-panel-shadow:inset 0 1px 1.5px rgba(255,255,255,.95),inset 0 0 14px rgba(255,255,255,.16),0 14px 36px -10px rgba(28,32,48,.22),0 2px 10px rgba(28,32,48,.08);',
      '  --gt-sel-rgb:255,255,255;',
      '  --gt-sel-border:rgba(255,255,255,.92);',
      '  --gt-sel-shadow-rgb:64,68,92;',
      '  --gt-lens-bg:rgba(255,255,255,.22);',
      '  --gt-ink:rgba(28,30,38,.58);',
      '  --gt-ink-active:#11131a;',
      '  --gt-action-bg:linear-gradient(145deg,rgba(110,114,134,.11),rgba(98,102,122,.16));',
      '  --gt-action-border:rgba(255,255,255,.32);',
      '  --gt-action-active:rgba(255,255,255,.46);',
      '  --gt-action-ink:#171923;',
      '  --gt-toggle-bg-a:rgba(255,255,255,.74);',
      '  --gt-toggle-bg-b:rgba(245,246,252,.54);',
      '  --gt-plus:#14161f;',
      '}',
      'html.dark .gt-dock-root,body.dark .gt-dock-root,html[data-theme="dark"] .gt-dock-root,.gt-dock-root[data-gt-theme="dark"]{',
      '  --gt-panel-bg:linear-gradient(160deg,rgba(34,36,46,.76),rgba(20,22,30,.64));',
      '  --gt-panel-border:rgba(255,255,255,.18);',
      '  --gt-panel-shadow:inset 0 1px 1px rgba(255,255,255,.22),inset 0 0 16px rgba(255,255,255,.05),0 18px 42px -10px rgba(0,0,0,.62),0 2px 10px rgba(0,0,0,.34);',
      '  --gt-sel-rgb:255,255,255;',
      '  --gt-sel-border:rgba(255,255,255,.24);',
      '  --gt-sel-shadow-rgb:0,0,0;',
      '  --gt-lens-bg:rgba(255,255,255,.12);',
      '  --gt-ink:rgba(240,242,250,.56);',
      '  --gt-ink-active:#ffffff;',
      '  --gt-action-bg:linear-gradient(145deg,rgba(255,255,255,.10),rgba(255,255,255,.06));',
      '  --gt-action-border:rgba(255,255,255,.14);',
      '  --gt-action-active:rgba(255,255,255,.22);',
      '  --gt-action-ink:#f4f5fa;',
      '  --gt-toggle-bg-a:rgba(40,42,54,.80);',
      '  --gt-toggle-bg-b:rgba(22,24,32,.66);',
      '  --gt-plus:#f5f6fa;',
      '}',
      'html[data-theme="warm-oat"] .gt-dock-root{',
      '  --gt-panel-bg:linear-gradient(160deg,rgba(255,252,246,.78),rgba(246,241,232,.62));',
      '  --gt-panel-border:rgba(255,255,255,.88);',
      '  --gt-sel-rgb:255,255,255;',
      '  --gt-ink:rgba(76,65,54,.58);',
      '  --gt-ink-active:#2a2118;',
      '  --gt-action-bg:linear-gradient(145deg,rgba(140,122,100,.10),rgba(120,104,86,.15));',
      '  --gt-action-ink:#2d241b;',
      '  --gt-toggle-bg-a:rgba(255,252,246,.80);',
      '  --gt-toggle-bg-b:rgba(246,241,232,.64);',
      '  --gt-plus:#2a2118;',
      '}',
      '.gt-dock-root.gt-hidden{opacity:0;pointer-events:none!important;transform:translateY(24px);transition:opacity .22s ease,transform .22s ease;}',
      '.gt-cluster{position:relative;height:60px;pointer-events:none;}',
      '.gt-panel{',
      '  position:absolute;left:0;bottom:0;height:60px;',
      '  border:1.5px solid var(--gt-panel-border);',
      '  border-radius:30px;',
      '  background:var(--gt-panel-bg);',
      '  box-shadow:var(--gt-panel-shadow);',
      '  backdrop-filter:blur(24px) saturate(1.45);',
      '  -webkit-backdrop-filter:blur(24px) saturate(1.45);',
      '  pointer-events:auto;overflow:hidden;',
      '  transform:translateZ(0);will-change:width,height,left,border-radius;',
      '}',
      '.gt-tabs{',
      '  position:absolute;left:50%;bottom:0;height:60px;',
      '  display:grid;grid-template-columns:repeat(4,1fr);',
      '  padding:5px 6px;box-sizing:border-box;',
      '  transform-origin:center bottom;will-change:transform,opacity,filter;',
      '}',
      '.gt-selection,.gt-lens{',
      '  position:absolute;left:6px;top:5px;height:48px;',
      '  border-radius:24px;box-sizing:border-box;pointer-events:none;',
      '  will-change:transform,opacity;',
      '}',
      '.gt-selection{',
      '  z-index:0;border:1px solid var(--gt-sel-border);',
      '}',
      '.gt-lens{',
      '  z-index:2;opacity:0;border:0;background:var(--gt-lens-bg);',
      '  backdrop-filter:blur(1.2px);-webkit-backdrop-filter:blur(1.2px);',
      '}',
      '.gt-tab,.gt-toggle,.gt-action{',
      '  all:unset;box-sizing:border-box;position:relative;',
      '  display:flex;align-items:center;justify-content:center;',
      '  cursor:pointer;touch-action:manipulation;',
      '  -webkit-tap-highlight-color:transparent;',
      '}',
      '.gt-tab{',
      '  z-index:1;flex-direction:column;gap:2px;height:48px;border-radius:24px;',
      '  color:var(--gt-ink);transition:color .2s ease;',
      '}',
      '.gt-tab[aria-selected="true"]{color:var(--gt-ink-active);}',
      '.gt-tab svg{width:20px;height:20px;display:block;flex:none;transition:transform .22s cubic-bezier(.22,1,.36,1);}',
      '.gt-tab[aria-selected="true"] svg{transform:scale(1.06);}',
      '.gt-tab span{font-size:10px;font-weight:650;line-height:1.1;letter-spacing:.01em;white-space:nowrap;}',
      '.gt-menu{',
      '  position:absolute;left:50%;bottom:0;',
      '  display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);',
      '  gap:8px;padding:10px;box-sizing:border-box;',
      '  transform-origin:center bottom;opacity:0;pointer-events:none;',
      '  will-change:transform,opacity,filter;',
      '}',
      '.gt-action{',
      '  flex-direction:column;gap:6px;padding:6px 4px;border-radius:20px;',
      '  background:var(--gt-action-bg);',
      '  border:1px solid var(--gt-action-border);',
      '  box-shadow:inset 0 1px 1px rgba(255,255,255,.16);',
      '  color:var(--gt-action-ink);font-size:11px;font-weight:600;line-height:1.15;',
      '  transition:background-color .15s ease,transform .15s ease;',
      '}',
      '.gt-action svg{width:22px;height:22px;display:block;flex:none;}',
      '.gt-action:active{background:var(--gt-action-active);transform:scale(.95);}',
      '.gt-toggle{',
      '  position:absolute;right:0;bottom:0;width:60px;height:60px;',
      '  border:1.5px solid var(--gt-panel-border);border-radius:50%;',
      '  background:linear-gradient(155deg,var(--gt-toggle-bg-a),var(--gt-toggle-bg-b));',
      '  box-shadow:var(--gt-panel-shadow);',
      '  backdrop-filter:blur(24px) saturate(1.45);',
      '  -webkit-backdrop-filter:blur(24px) saturate(1.45);',
      '  pointer-events:auto;transform-origin:center;will-change:transform;',
      '}',
      '.gt-plus{position:relative;display:block;width:20px;height:20px;}',
      '.gt-plus:before,.gt-plus:after{',
      '  content:"";position:absolute;left:8.75px;top:1px;width:2.5px;height:18px;',
      '  border-radius:2px;background:var(--gt-plus);',
      '}',
      '.gt-plus:after{transform:rotate(90deg);}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function clamp(n, a, b) {
    if (a === undefined) a = 0;
    if (b === undefined) b = 1;
    return Math.min(b, Math.max(a, n));
  }

  function smooth(a, b, n) {
    var t = clamp((n - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function stepSpring(state, h, stiffness, damping) {
    state.v += ((state.target - state.p) * stiffness - state.v * damping) * h;
    state.p += state.v * h;
    if (Math.abs(state.p - state.target) < 0.0001 && Math.abs(state.v) < 0.001) {
      state.p = state.target;
      state.v = 0;
    }
    return state.p !== state.target || state.v !== 0;
  }

  function mount(hostEl, cfg) {
    injectStyles();
    if (!hostEl) return null;
    cfg = cfg || {};
    var tabDefs = Array.isArray(cfg.tabs) ? cfg.tabs.slice(0, 4) : [];
    var actionDefs = Array.isArray(cfg.actions) ? cfg.actions.slice(0, 6) : [];
    var tabCount = Math.max(1, tabDefs.length);

    var BAR_H = 60;
    var MENU_H = 192;
    var TOGGLE_W = 60;
    var GAP = 10;

    var root = document.createElement('nav');
    root.className = 'gt-dock-root';
    root.setAttribute('aria-label', cfg.ariaLabel || '主导航');
    if (cfg.theme) root.setAttribute('data-gt-theme', cfg.theme);

    var cluster = document.createElement('div');
    cluster.className = 'gt-cluster';

    var panel = document.createElement('div');
    panel.className = 'gt-panel';

    var tabsEl = document.createElement('div');
    tabsEl.className = 'gt-tabs';
    tabsEl.setAttribute('role', 'tablist');
    tabsEl.style.gridTemplateColumns = 'repeat(' + tabCount + ', 1fr)';

    var selectionEl = document.createElement('span');
    selectionEl.className = 'gt-selection';
    selectionEl.setAttribute('aria-hidden', 'true');

    var lensEl = document.createElement('span');
    lensEl.className = 'gt-lens';
    lensEl.setAttribute('aria-hidden', 'true');

    tabsEl.appendChild(selectionEl);
    tabsEl.appendChild(lensEl);

    var tabButtons = tabDefs.map(function (t, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gt-tab';
      btn.setAttribute('role', 'tab');
      btn.dataset.tab = t.key;
      btn.setAttribute('aria-label', t.label);
      btn.setAttribute('aria-selected', 'false');
      btn.innerHTML = (t.icon || '') + '<span>' + t.label + '</span>';
      tabsEl.appendChild(btn);
      return btn;
    });

    var menuEl = document.createElement('div');
    menuEl.className = 'gt-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.setAttribute('aria-label', '快捷操作');

    var actionButtons = actionDefs.map(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gt-action';
      btn.setAttribute('role', 'menuitem');
      btn.dataset.action = a.key;
      btn.innerHTML = (a.icon || '') + '<span>' + a.label + '</span>';
      menuEl.appendChild(btn);
      return btn;
    });

    panel.appendChild(tabsEl);
    panel.appendChild(menuEl);

    var toggleEl = document.createElement('button');
    toggleEl.type = 'button';
    toggleEl.className = 'gt-toggle';
    toggleEl.setAttribute('aria-label', '展开快捷菜单');
    toggleEl.setAttribute('aria-haspopup', 'menu');
    toggleEl.setAttribute('aria-expanded', 'false');
    var plusEl = document.createElement('span');
    plusEl.className = 'gt-plus';
    plusEl.setAttribute('aria-hidden', 'true');
    toggleEl.appendChild(plusEl);

    cluster.appendChild(panel);
    cluster.appendChild(toggleEl);
    root.appendChild(cluster);
    hostEl.innerHTML = '';
    hostEl.appendChild(root);

    var media = window.matchMedia('(prefers-reduced-motion: reduce)');
    var opening = { p: 0, v: 0, target: 0 };
    var selection = { p: 0, v: 0, target: 0 };
    var compression = { p: 0, v: 0, target: 0 };
    var press = { p: 0, v: 0, target: 0 };
    var content = { p: 0, v: 0, target: 0 };

    var initialIdx = Math.max(0, tabDefs.findIndex(function (t) { return t.key === cfg.activeKey; }));
    selection.p = initialIdx;
    selection.target = initialIdx;
    var selected = initialIdx;

    var barW = 286;
    var slotW = (barW - 12) / tabCount;
    var frame = 0;
    var last = 0;
    var destroyed = false;
    var morphDelay = 0;
    var pendingKick = 0;
    var compressionDelay = 0;
    var contentDelay = 0;

    function isDarkSurface() {
      var explicit = root.getAttribute('data-gt-theme');
      if (explicit === 'dark') return true;
      if (explicit === 'light') return false;
      var html = document.documentElement;
      if (html.getAttribute('data-theme') === 'warm-oat') return false;
      if (html.classList.contains('dark') || document.body.classList.contains('dark') || html.getAttribute('data-theme') === 'dark') return true;
      return false;
    }

    function measure() {
      var vw = window.innerWidth || 360;
      var clusterW = Math.min(Math.max(vw - 24, 288), 376);
      barW = clusterW - TOGGLE_W - GAP;
      slotW = (barW - 12) / tabCount;
      cluster.style.width = clusterW + 'px';
      tabsEl.style.width = barW + 'px';
      menuEl.style.width = barW + 'px';
      menuEl.style.height = MENU_H + 'px';
      selectionEl.style.width = slotW + 'px';
      lensEl.style.width = slotW + 'px';
      draw();
    }

    function syncAria() {
      tabButtons.forEach(function (btn, i) {
        btn.setAttribute('aria-selected', String(i === selected));
      });
    }

    function draw() {
      var p = clamp(opening.p, 0, 1);
      var c = clamp(compression.p, -0.02, 0.42);
      var width = barW * (1 - c);
      var height = BAR_H + (MENU_H - BAR_H) * clamp(opening.p, 0, 1.02);
      var travel = clamp(Math.abs(selection.v) / 7, 0, 1);

      panel.style.width = width.toFixed(2) + 'px';
      panel.style.left = ((barW - width) / 2).toFixed(2) + 'px';
      panel.style.height = height.toFixed(2) + 'px';
      panel.style.borderRadius = (30 + 5 * p).toFixed(2) + 'px';

      var blur = 14 * Math.sin(p * Math.PI);
      var reveal = clamp(content.p, 0, 1);
      var menuBlur = 14 * (1 - reveal);

      tabsEl.style.transform = 'translateX(-50%) scaleX(' + (width / barW).toFixed(4) + ')';
      tabsEl.style.opacity = String(1 - smooth(0.03, 0.39, p));
      tabsEl.style.filter = blur > 0.08 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
      tabsEl.style.pointerEvents = opening.target || p > 0.38 ? 'none' : 'auto';

      menuEl.style.transform = 'translateX(-50%) scale(' + (width / barW).toFixed(4) + ',' + (height / MENU_H).toFixed(4) + ')';
      menuEl.style.opacity = reveal.toFixed(4);
      menuEl.style.filter = menuBlur > 0.08 ? 'blur(' + menuBlur.toFixed(2) + 'px)' : 'none';
      menuEl.style.pointerEvents = opening.target && reveal > 0.62 ? 'auto' : 'none';

      var selTransform = 'translate3d(' + (selection.p * slotW).toFixed(2) + 'px,0,0) scale(' + (1 + travel * 0.08).toFixed(4) + ',' + (1 + travel * 0.22).toFixed(4) + ')';
      selectionEl.style.transform = selTransform;
      lensEl.style.transform = selTransform;
      lensEl.style.opacity = travel.toFixed(3);

      var dark = isDarkSurface();
      if (dark) {
        var alphaD = Math.max(0.04, 0.16 - 0.12 * travel);
        selectionEl.style.background = 'rgba(255,255,255,' + alphaD.toFixed(3) + ')';
        selectionEl.style.boxShadow = '0 ' + (5 - 2 * travel).toFixed(1) + 'px ' + (14 + 4 * travel).toFixed(1) + 'px rgba(0,0,0,' + (0.28 - 0.1 * travel).toFixed(3) + ')';
      } else {
        var alphaL = Math.max(0.06, 0.94 - 0.88 * travel);
        selectionEl.style.background = 'rgba(255,255,255,' + alphaL.toFixed(3) + ')';
        selectionEl.style.boxShadow = '0 ' + (5 - 2 * travel).toFixed(1) + 'px ' + (14 + 4 * travel).toFixed(1) + 'px rgba(64,68,92,' + (0.14 - 0.06 * travel).toFixed(3) + ')';
      }

      var pulse = clamp(press.p, 0, 0.48);
      plusEl.style.transform = 'rotate(' + (45 * p).toFixed(2) + 'deg)';
      toggleEl.style.transform = 'scale(' + (1 + pulse * 0.28).toFixed(4) + ')';
    }

    function settle() {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      last = 0;
      morphDelay = 0;
      pendingKick = 0;
      compressionDelay = 0;
      contentDelay = 0;
      [opening, selection, compression, press, content].forEach(function (st) {
        st.p = st.target;
        st.v = 0;
      });
      draw();
    }

    function tick(time) {
      frame = 0;
      if (destroyed) return;
      if (media.matches) {
        settle();
        return;
      }
      var dt = Math.min(0.032, (time - (last || time - 16)) / 1000);
      last = time;
      var moving = false;
      for (var i = 0; i < 3; i++) {
        var h = dt / 3;
        if (morphDelay > 0) {
          morphDelay = Math.max(0, morphDelay - h);
          moving = true;
        } else {
          moving = stepSpring(opening, h, 400, 26) || moving;
        }
        if (compressionDelay > 0) {
          compressionDelay = Math.max(0, compressionDelay - h);
          moving = true;
        } else if (pendingKick) {
          compression.v = Math.min(20, compression.v + pendingKick);
          pendingKick = 0;
        }
        if (contentDelay > 0) {
          contentDelay = Math.max(0, contentDelay - h);
          moving = true;
        } else {
          moving = stepSpring(content, h, 480, 30) || moving;
        }
        moving = stepSpring(selection, h, 330, 26) || moving;
        moving = stepSpring(compression, h, 400, 22) || moving;
        moving = stepSpring(press, h, 420, 24) || moving;
      }
      draw();
      if (moving) frame = requestAnimationFrame(tick);
      else last = 0;
    }

    function wake() {
      if (destroyed) return;
      if (media.matches) {
        settle();
        return;
      }
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function setOpen(value) {
      if (destroyed) return;
      var next = value ? 1 : 0;
      if (next !== opening.target && !media.matches) {
        var gap = Math.abs(next - opening.p);
        morphDelay = gap > 0.95 ? 0.075 : 0;
        compressionDelay = gap > 0.95 ? 0.09 : 0;
        contentDelay = next && gap > 0.95 ? 0.17 : 0;
        pendingKick = 17 * gap;
        press.v = Math.min(18, press.v + 16);
      }
      opening.target = next;
      content.target = next;
      toggleEl.setAttribute('aria-expanded', String(Boolean(next)));
      toggleEl.setAttribute('aria-label', next ? '关闭快捷菜单' : '展开快捷菜单');
      if (typeof cfg.onHaptic === 'function') cfg.onHaptic(next ? 'medium' : 'light');
      draw();
      wake();
    }

    function selectIndex(index, notify) {
      index = Math.max(0, Math.min(tabCount - 1, index));
      var changed = index !== selected;
      selected = index;
      selection.target = index;
      syncAria();
      wake();
      if (notify && typeof cfg.onTabChange === 'function' && tabDefs[index]) {
        cfg.onTabChange(tabDefs[index].key, index, changed);
      }
    }

    tabButtons.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        if (opening.target) return;
        selectIndex(i, true);
      });
    });

    // Finger slide scrub across the 4 tabs
    var scrubbing = false;
    var scrubStartX = 0;
    var scrubMoved = false;
    tabsEl.addEventListener('touchstart', function (e) {
      if (opening.target || !e.touches || e.touches.length !== 1) return;
      scrubbing = true;
      scrubMoved = false;
      scrubStartX = e.touches[0].clientX;
    }, { passive: true });
    tabsEl.addEventListener('touchmove', function (e) {
      if (!scrubbing || opening.target || !e.touches || e.touches.length !== 1) return;
      var x = e.touches[0].clientX;
      if (!scrubMoved && Math.abs(x - scrubStartX) < 10) return;
      scrubMoved = true;
      var rect = tabsEl.getBoundingClientRect();
      var rel = clamp((x - rect.left - 6) / Math.max(1, rect.width - 12), 0, 0.9999);
      var idx = Math.floor(rel * tabCount);
      if (idx !== selected) {
        selectIndex(idx, true);
      }
    }, { passive: true });
    tabsEl.addEventListener('touchend', function () { scrubbing = false; }, { passive: true });
    tabsEl.addEventListener('touchcancel', function () { scrubbing = false; }, { passive: true });

    toggleEl.addEventListener('click', function () {
      setOpen(!opening.target);
    });

    actionButtons.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        var def = actionDefs[i];
        setOpen(false);
        if (def && typeof cfg.onAction === 'function') {
          setTimeout(function () { cfg.onAction(def.key); }, 90);
        }
      });
    });

    function onDocPointerDown(e) {
      if (opening.target && !cluster.contains(e.target)) {
        setOpen(false);
      }
    }
    function onDocKeyDown(e) {
      if (e.key === 'Escape' && opening.target) setOpen(false);
    }
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeyDown);
    window.addEventListener('resize', measure);

    // Re-tint selection pill when html/body theme class or data-theme changes
    var themeObserver = new MutationObserver(function () { draw(); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });

    syncAria();
    measure();

    return {
      el: root,
      setActive: function (key) {
        var idx = tabDefs.findIndex(function (t) { return t.key === key; });
        if (idx >= 0) selectIndex(idx, false);
      },
      setOpen: setOpen,
      setHidden: function (hidden) {
        root.classList.toggle('gt-hidden', Boolean(hidden));
        if (hidden && opening.target) setOpen(false);
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        if (frame) cancelAnimationFrame(frame);
        document.removeEventListener('pointerdown', onDocPointerDown, true);
        document.removeEventListener('keydown', onDocKeyDown);
        window.removeEventListener('resize', measure);
        themeObserver.disconnect();
        hostEl.innerHTML = '';
      }
    };
  }

  global.LeiBoxGlassTabMenu = { mount: mount };
})(window);
