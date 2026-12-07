/*!
 * ClassFlow · 课程卡片惯性拖拽
 * 动效来源：LeiBox「日历惯性拖拽」(velocity-drag, https://leibox.pantoria.cn)。
 * 物理手感（跟手阻尼、速度倾斜、悬浮玻璃形变、弹性落位）移植自该组件源码，
 * 并改造为适配 ClassFlow 周课表的触屏长按拖拽 + 节次吸附。
 * Retain source notices and design-reference attribution of the original component.
 */
(function () {
  'use strict';

  var LONG_PRESS_MS = 360;
  var MOVE_CANCEL_PX = 9;
  var EDGE_SCROLL_ZONE = 72;
  var EDGE_SCROLL_SPEED = 9;

  function init(opts) {
    var canvas = opts.canvas;
    var scroller = opts.scroller;
    if (!canvas) return;

    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}

    var pressTimer = null;
    var pending = null; // { block, x, y, id }
    var drag = null;    // active drag state
    var raf = 0;

    var ghost = null, ghostOrig = null, ghostNew = null, slotMark = null;

    function pointOf(e) {
      if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      if (e.changedTouches && e.changedTouches.length) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
      return { x: e.clientX, y: e.clientY };
    }

    function clearPress() {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
      pending = null;
    }

    function layout() {
      var cols = canvas.querySelectorAll('.day-column');
      var rects = [];
      for (var i = 0; i < cols.length; i++) rects.push(cols[i].getBoundingClientRect());
      var firstCell = canvas.querySelector('.day-grid-cell');
      var slotH = firstCell ? firstCell.getBoundingClientRect().height : 58;
      var periods = cols.length ? cols[0].querySelectorAll('.day-grid-cell').length : 12;
      return { cols: rects, slotH: slotH || 58, periods: periods, canvasRect: canvas.getBoundingClientRect() };
    }

    function resolveTarget(ptX, ptY) {
      var L = layout();
      if (!L.cols.length) return null;
      var best = 0, bestDist = Infinity;
      for (var i = 0; i < L.cols.length; i++) {
        var c = L.cols[i];
        var cx = c.left + c.width / 2;
        var d = Math.abs(ptX - cx);
        if (d < bestDist) { bestDist = d; best = i; }
      }
      var span = drag.span;
      var ghostTop = ptY - drag.grabY;
      var rel = ghostTop - L.canvasRect.top;
      var startP = Math.round(rel / L.slotH) + 1;
      startP = Math.max(1, Math.min(L.periods - span + 1, startP));
      return { day: best + 1, startPeriod: startP, endPeriod: startP + span - 1, L: L };
    }

    function periodLabel(t) {
      var p = t.startPeriod === t.endPeriod ? '第' + t.startPeriod + '节' : '第' + t.startPeriod + '-' + t.endPeriod + '节';
      return (opts.dayLabel ? opts.dayLabel(t.day) : '周' + t.day) + ' · ' + p;
    }

    function placeSlotMark(t) {
      if (!slotMark || !t) return;
      var L = t.L;
      var col = L.cols[t.day - 1];
      if (!col) return;
      var canvasRect = L.canvasRect;
      slotMark.style.display = 'block';
      slotMark.style.left = (col.left - canvasRect.left + 1.5) + 'px';
      slotMark.style.width = (col.width - 3) + 'px';
      slotMark.style.top = ((t.startPeriod - 1) * L.slotH + 2) + 'px';
      slotMark.style.height = ((t.endPeriod - t.startPeriod + 1) * L.slotH - 4) + 'px';
    }

    function buildGhost(block, rect, cs) {
      ghost = document.createElement('div');
      ghost.className = 'cf-drag-ghost';
      ghostOrig = document.createElement('div');
      ghostOrig.className = 'cf-ghost-orig';
      ghostOrig.innerHTML = block.innerHTML;
      ghostOrig.style.color = cs.color;
      ghostOrig.style.padding = cs.padding;
      ghostOrig.style.display = 'flex';
      ghostOrig.style.flexDirection = 'column';
      ghostOrig.style.justifyContent = 'space-between';
      ghostNew = document.createElement('div');
      ghostNew.className = 'cf-ghost-new';
      ghostNew.style.color = cs.color;
      ghost.appendChild(ghostOrig);
      ghost.appendChild(ghostNew);
      ghost.style.width = rect.width + 'px';
      ghost.style.height = rect.height + 'px';
      ghost.style.background = cs.backgroundColor;
      ghost.style.borderRadius = cs.borderRadius;
      ghost.style.transition = 'none';
      document.body.appendChild(ghost);

      slotMark = document.createElement('div');
      slotMark.className = 'cf-drop-slot';
      canvas.appendChild(slotMark);
    }

    function activate(p) {
      var block = p.block;
      var course = opts.getCourse(p.id);
      if (!course) return;
      var rect = block.getBoundingClientRect();
      var cs = window.getComputedStyle(block);
      drag = {
        id: p.id,
        block: block,
        course: course,
        span: Math.max(1, course.endPeriod - course.startPeriod + 1),
        grabX: p.x - rect.left,
        grabY: p.y - rect.top,
        tx: p.x, ty: p.y, px: p.x, py: p.y,
        vx: 0, vy: 0, rx: 0, ry: 0, rz: 0, scale: 1,
        phase: 'drag', // drag | drop
        target: null,
        lastKey: '',
        dropX: 0, dropY: 0, newBlockId: null,
        cancelled: false
      };
      buildGhost(block, rect, cs);
      block.style.opacity = '0';
      document.body.classList.add('cf-dragging');
      void ghost.offsetWidth;
      ghost.style.transition = '';
      ghost.style.opacity = '1';
      requestAnimationFrame(function () {
        if (!ghost) return;
        ghost.classList.add('is-morphing');
      });
      if (opts.onPickup) opts.onPickup();
      var t = resolveTarget(drag.tx, drag.ty);
      drag.target = t;
      if (t) { ghostNew.textContent = periodLabel(t); placeSlotMark(t); drag.lastKey = t.day + ':' + t.startPeriod; }
      attachMoveListeners();
      startLoop();
    }

    function onMove(e) {
      if (!drag || drag.phase !== 'drag') return;
      if (e.cancelable) e.preventDefault();
      var pt = pointOf(e);
      drag.tx = pt.x; drag.ty = pt.y;
    }

    function onEnd(e) {
      if (!drag || drag.phase !== 'drag') return;
      if (e && e.type !== 'mouseup' && e.stopPropagation) e.stopPropagation();
      var cancelled = !!(e && e.type === 'touchcancel');
      finishDrag(cancelled);
    }

    function attachMoveListeners() {
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onEnd, true);
      window.addEventListener('touchcancel', onEnd, true);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onEnd);
    }
    function detachMoveListeners() {
      window.removeEventListener('touchmove', onMove, { passive: false });
      window.removeEventListener('touchend', onEnd, true);
      window.removeEventListener('touchcancel', onEnd, true);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
    }

    function finishDrag(cancelled) {
      detachMoveListeners();
      window.__cfDragSuppressClickUntil = Date.now() + 450;
      document.body.classList.remove('cf-dragging');
      var t = drag.target;
      var c = drag.course;
      var changed = !cancelled && t && (t.day !== c.day || t.startPeriod !== c.startPeriod);
      drag.phase = 'drop';
      if (slotMark) slotMark.style.display = 'none';
      ghost.classList.remove('is-morphing');
      if (changed) {
        opts.commit(drag.id, t.day, t.startPeriod, t.endPeriod);
        var nb = canvas.querySelector('.course-block[data-cid="' + drag.id + '"]');
        if (nb) { nb.style.opacity = '0'; drag.block = nb; }
        else drag.block = null;
      }
      startLoop();
    }

    function cleanup() {
      if (drag && drag.block && drag.block.isConnected) drag.block.style.opacity = '';
      var again = drag && canvas.querySelector('.course-block[data-cid="' + drag.id + '"]');
      if (again) again.style.opacity = '';
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (slotMark && slotMark.parentNode) slotMark.parentNode.removeChild(slotMark);
      ghost = ghostOrig = ghostNew = slotMark = null;
      drag = null;
    }

    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    function frame() {
      raf = 0;
      if (!drag) return;
      var tRotX = 0, tRotY = 0, tRotZ = 0, tScale = 1;

      if (drag.phase === 'drag') {
        // 边缘自动滚动
        if (scroller) {
          var sr = scroller.getBoundingClientRect();
          if (drag.ty < sr.top + EDGE_SCROLL_ZONE) scroller.scrollTop -= EDGE_SCROLL_SPEED;
          else if (drag.ty > sr.bottom - EDGE_SCROLL_ZONE) scroller.scrollTop += EDGE_SCROLL_SPEED;
        }
        var ox = drag.px, oy = drag.py;
        drag.px += (drag.tx - drag.px) * 0.45;
        drag.py += (drag.ty - drag.py) * 0.45;
        drag.vx = drag.px - ox;
        drag.vy = drag.py - oy;
        if (!reduced) {
          tRotY = clamp(drag.vx * 0.8, -25, 25);
          tRotX = clamp(-drag.vy * 0.8, -25, 25);
          tRotZ = clamp(drag.vx * 0.08, -8, 8);
        }
        tScale = 1.04;

        var t = resolveTarget(drag.tx, drag.ty);
        if (t) {
          drag.target = t;
          var key = t.day + ':' + t.startPeriod;
          if (key !== drag.lastKey) {
            drag.lastKey = key;
            ghostNew.textContent = periodLabel(t);
            if (opts.onSlotChange) opts.onSlotChange();
          }
          placeSlotMark(t);
        }
      } else {
        var dropRect = null;
        if (drag.block && drag.block.isConnected) dropRect = drag.block.getBoundingClientRect();
        else {
          var nb = canvas.querySelector('.course-block[data-cid="' + drag.id + '"]');
          if (nb) { drag.block = nb; dropRect = nb.getBoundingClientRect(); }
        }
        if (!dropRect) {
          if (ghost) ghost.style.opacity = '0';
          cleanup();
          return;
        }
        drag.dropX = dropRect.left + drag.grabX;
        drag.dropY = dropRect.top + drag.grabY;
        var fx = (drag.dropX - drag.px) * 0.35;
        var fy = (drag.dropY - drag.py) * 0.35;
        drag.vx = (drag.vx + fx) * 0.58;
        drag.vy = (drag.vy + fy) * 0.58;
        drag.px += drag.vx;
        drag.py += drag.vy;
        var dist = Math.abs(drag.dropX - drag.px) + Math.abs(drag.dropY - drag.py);
        var speed = Math.abs(drag.vx) + Math.abs(drag.vy);
        if (dist < 0.5 && speed < 0.5) {
          ghost.style.opacity = '0';
          var committed = drag.target && !drag.cancelled;
          cleanup();
          return;
        }
      }

      drag.rx += (tRotX - drag.rx) * 0.2;
      drag.ry += (tRotY - drag.ry) * 0.2;
      drag.rz += (tRotZ - drag.rz) * 0.2;
      drag.scale += (tScale - drag.scale) * 0.2;

      ghost.style.transform =
        'translate(' + drag.px.toFixed(2) + 'px,' + drag.py.toFixed(2) + 'px) ' +
        'translate(-' + drag.grabX.toFixed(2) + 'px,-' + drag.grabY.toFixed(2) + 'px) ' +
        'perspective(1200px) rotateX(' + drag.rx.toFixed(2) + 'deg) rotateY(' + drag.ry.toFixed(2) + 'deg) ' +
        'rotateZ(' + drag.rz.toFixed(2) + 'deg) scale(' + drag.scale.toFixed(3) + ')';
      raf = requestAnimationFrame(frame);
    }

    function startLoop() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function blockFromEvent(e) {
      var el = e.target && e.target.closest ? e.target.closest('.course-block') : null;
      if (!el || el.getAttribute('data-draggable') !== '1' || !el.getAttribute('data-cid')) return null;
      return el;
    }

    function onStart(e) {
      if (drag) return;
      if (e.type === 'mousedown' && e.button !== 0) return;
      if (e.touches && e.touches.length !== 1) { clearPress(); return; }
      var block = blockFromEvent(e);
      if (!block) return;
      var pt = pointOf(e);
      clearPress();
      pending = { block: block, x: pt.x, y: pt.y, id: block.getAttribute('data-cid') };
      pressTimer = setTimeout(function () {
        var p = pending;
        pressTimer = null;
        pending = null;
        if (p) activate(p);
      }, LONG_PRESS_MS);
    }

    function onPreMove(e) {
      if (!pending || drag) return;
      var pt = pointOf(e);
      if (Math.abs(pt.x - pending.x) > MOVE_CANCEL_PX || Math.abs(pt.y - pending.y) > MOVE_CANCEL_PX) clearPress();
    }

    function onPreEnd() {
      if (!drag) clearPress();
    }

    canvas.addEventListener('touchstart', onStart, { passive: true });
    canvas.addEventListener('touchmove', onPreMove, { passive: true });
    canvas.addEventListener('touchend', onPreEnd, { passive: true });
    canvas.addEventListener('touchcancel', onPreEnd, { passive: true });
    canvas.addEventListener('mousedown', onStart);
    canvas.addEventListener('mousemove', onPreMove);
    canvas.addEventListener('mouseup', onPreEnd);
    canvas.addEventListener('contextmenu', function (e) {
      if (e.target.closest && e.target.closest('.course-block[data-draggable="1"]')) e.preventDefault();
    });
  }

  window.ClassFlowVelocityDrag = { init: init };
})();
