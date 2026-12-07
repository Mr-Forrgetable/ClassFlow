(function () {
  'use strict';

  const STORAGE_KEY = 'classflow_state_v1';
  const DAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const MODAL_STACK_IDS = [
    'modal-confirm',
    'modal-ios-picker',
    'modal-import-preview',
    'modal-edu-portal',
    'modal-time-slots',
    'modal-course-form',
    'modal-course-detail',
    'modal-privacy'
  ];

  const SWATCH_HEX = {
    mist: '#93c5fd',
    mint: '#6ee7b7',
    lavender: '#c4b5fd',
    peach: '#fdba74',
    sakura: '#f9a8d4',
    ice: '#67e8f9',
    butter: '#fde047',
    sage: '#a3e635',
    coral: '#fca5a5',
    periwinkle: '#a5b4fc',
    seafoam: '#5eead4',
    lilac: '#d8b4fe',
    sky: '#7dd3fc',
    amber: '#fcd34d',
    rose: '#fda4af',
    teal: '#5eead4',
    indigo: '#818cf8',
    emerald: '#6ee7b7',
    violet: '#c4b5fd',
    orange: '#fdba74',
    cyan: '#67e8f9',
    pink: '#f9a8d4'
  };

  const DEFAULT_TIME_SLOTS = [
    { start: '08:00', end: '08:45' },
    { start: '08:55', end: '09:40' },
    { start: '10:00', end: '10:45' },
    { start: '10:55', end: '11:40' },
    { start: '14:00', end: '14:45' },
    { start: '14:55', end: '15:40' },
    { start: '16:00', end: '16:45' },
    { start: '16:55', end: '17:40' },
    { start: '19:00', end: '19:45' },
    { start: '19:55', end: '20:40' },
    { start: '20:50', end: '21:35' },
    { start: '21:45', end: '22:30' },
    { start: '22:35', end: '23:15' },
    { start: '23:20', end: '23:55' }
  ];

  function formatLocalYMD(d) {
    const pad = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseLocalYMD(iso) {
    if (typeof iso === 'string') {
      const m = iso.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (m) {
        return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
      }
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function getMondayOfDate(d) {
    const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = copy.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    copy.setDate(copy.getDate() + diff);
    return copy;
  }

  function getCurrentMondayISO() {
    return formatLocalYMD(getMondayOfDate(new Date()));
  }

  function createDefaultState() {
    const startISO = getCurrentMondayISO();
    const starterCourses = [
      {
        id: 'demo_1',
        name: '高等数学(上)',
        teacher: '陈明远',
        room: '理教 204',
        day: 1,
        startPeriod: 1,
        endPeriod: 2,
        weeks: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16],
        color: 'indigo',
        note: '示例课程，可点击编辑或删除',
        source: 'manual'
      },
      {
        id: 'demo_2',
        name: '数据结构与算法',
        teacher: '林清禾',
        room: '信息楼 B301',
        day: 2,
        startPeriod: 3,
        endPeriod: 4,
        weeks: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16],
        color: 'emerald',
        note: '上机实验请带电脑',
        source: 'manual'
      },
      {
        id: 'demo_3',
        name: '大学物理实验',
        teacher: '周景行',
        room: '物理楼 108',
        day: 3,
        startPeriod: 5,
        endPeriod: 6,
        weeks: [1,3,5,7,9,11,13,15],
        color: 'amber',
        note: '单周上课',
        source: 'manual'
      },
      {
        id: 'demo_4',
        name: '英语听说进阶',
        teacher: 'Sarah Li',
        room: '外语楼 402',
        day: 4,
        startPeriod: 1,
        endPeriod: 2,
        weeks: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16],
        color: 'sky',
        note: '',
        source: 'manual'
      },
      {
        id: 'demo_5',
        name: '人工智能导论',
        teacher: '张书恒',
        room: '新工科楼 302',
        day: 5,
        startPeriod: 3,
        endPeriod: 4,
        weeks: [1,2,3,4,5,6,7,8,9,10,11,12],
        color: 'violet',
        note: '第 12 周结课汇报',
        source: 'manual'
      }
    ];
    return {
      settings: {
        termName: '2026 秋季学期',
        semesterStart: startISO,
        totalWeeks: 20,
        maxPeriods: 12,
        showWeekends: true,
        showInactiveCourses: true,
        theme: 'dark',
        lastEduUrl: '',
        reminderEnabled: true,
        reminderMinutes: 20
      },
      timeSlots: DEFAULT_TIME_SLOTS.map(s => ({ start: s.start, end: s.end })),
      courses: starterCourses
    };
  }

  let state = loadState();
  let activeTab = 'timetable';
  let viewingWeek = computeActualWeek();
  let selectedCourseId = null;
  let editingCourseId = null;
  let formState = {
    day: 1,
    startPeriod: 1,
    endPeriod: 2,
    weeks: [],
    color: 'indigo'
  };
  let previewItems = []; // { course, selected }
  let previewMeta = { detected: '', warnings: [] };
  let confirmCallback = null;
  let lastBackPressMs = 0;
  let toastTimer = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return {
        settings: Object.assign({}, def.settings, parsed.settings || {}),
        timeSlots: Array.isArray(parsed.timeSlots) && parsed.timeSlots.length >= 8
          ? parsed.timeSlots
          : def.timeSlots,
        courses: Array.isArray(parsed.courses) ? parsed.courses : []
      };
    } catch (_) {
      return createDefaultState();
    }
  }

  function syncToNativeWidgetsAndReminders() {
    try {
      const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
      if (!plugin || typeof plugin.syncSchedule !== 'function') return;
      const payload = JSON.stringify({
        termName: state.settings.termName || '',
        semesterStart: state.settings.semesterStart || getCurrentMondayISO(),
        totalWeeks: state.settings.totalWeeks || 20,
        reminderEnabled: state.settings.reminderEnabled !== false,
        reminderMinutes: state.settings.reminderMinutes || 20,
        timeSlots: state.timeSlots || DEFAULT_TIME_SLOTS,
        courses: state.courses || []
      });
      plugin.syncSchedule({ payload: payload }).catch(() => {});
    } catch (_) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
    syncToNativeWidgetsAndReminders();
  }

  function haptic(level) {
    try {
      if (window.ClassFlowHaptic && typeof window.ClassFlowHaptic.trigger === 'function') {
        window.ClassFlowHaptic.trigger(level || 'tap');
      }
    } catch (_) {}
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function computeActualWeek() {
    const startMon = getMondayOfDate(parseLocalYMD(state.settings.semesterStart || getCurrentMondayISO()));
    const todayMon = getMondayOfDate(new Date());
    const diffDays = Math.round((todayMon.getTime() - startMon.getTime()) / 86400000);
    const w = Math.floor(diffDays / 7) + 1;
    return Math.max(1, Math.min(state.settings.totalWeeks || 20, w));
  }

  function setActualWeek(targetWeek) {
    const total = state.settings.totalWeeks || 20;
    const w = Math.max(1, Math.min(total, parseInt(targetWeek, 10) || 1));
    const todayMon = getMondayOfDate(new Date());
    todayMon.setDate(todayMon.getDate() - (w - 1) * 7);
    state.settings.semesterStart = formatLocalYMD(todayMon);
    viewingWeek = w;
    saveState();
    renderSettings();
    renderTimetable();
    if (activeTab === 'today') renderToday();
    showToast('已校准：本周为第 ' + w + ' 周，日期已与星期对齐');
  }

  function getWeekDates(weekNum) {
    const startMon = getMondayOfDate(parseLocalYMD(state.settings.semesterStart || getCurrentMondayISO()));
    const weekMon = new Date(startMon.getFullYear(), startMon.getMonth(), startMon.getDate() + (weekNum - 1) * 7);
    const dates = [];
    for (let i = 0; i < 7; i++) {
      dates.push(new Date(weekMon.getFullYear(), weekMon.getMonth(), weekMon.getDate() + i));
    }
    return dates;
  }

  function isSameDate(a, b) {
    return a.getFullYear() === b.getFullYear()
      && a.getMonth() === b.getMonth()
      && a.getDate() === b.getDate();
  }

  const THEME_META = {
    dark:         { label: '暗夜流光', tone: 'dark',  color: '#0f141e' },
    light:        { label: '晨光浅色', tone: 'light', color: '#f2f5fa' },
    'mist-blue':  { label: '雾霭晴蓝', tone: 'light', color: '#eaf0f7' },
    'sage-green': { label: '青岚薄荷', tone: 'light', color: '#ecf3ef' },
    'sakura-mist':{ label: '柔雾樱粉', tone: 'light', color: '#f6eff2' },
    'warm-oat':   { label: '燕麦暖砂', tone: 'light', color: '#f5f1ea' }
  };

  function applyTheme() {
    const key = THEME_META[state.settings.theme] ? state.settings.theme : 'dark';
    const metaInfo = THEME_META[key];
    document.documentElement.setAttribute('data-theme', key);
    document.documentElement.setAttribute('data-tone', metaInfo.tone);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', metaInfo.color);
  }

  function sanitizeCorruptedListCourses() {
    if (!Array.isArray(state.courses) || state.courses.length === 0) return 0;
    const before = state.courses.length;
    const dirtyRe = /(?:教学班(?:组成)?|考核方式|选课备注|课程学时组成|总学时)[:：]/;
    // Remove corrupted ZFSoft list-view entries that were misassigned to Monday 1-2
    const cleaned = state.courses.filter(c => {
      const roomStr = String(c.room || '');
      const isCorruptedListRow = c.day === 1 && c.startPeriod === 1 && c.endPeriod === 2 && dirtyRe.test(roomStr);
      return !isCorruptedListRow;
    });
    // Also clean verbose metadata out of any remaining room strings
    cleaned.forEach(c => {
      if (c.room && dirtyRe.test(c.room)) {
        const loc = c.room.match(/(?:上课地点|教室|地点)[:：]\s*([^\s教师周次]+)/);
        c.room = loc ? loc[1].trim() : c.room.replace(dirtyRe, '').trim();
      }
    });
    state.courses = cleaned;
    const removed = before - cleaned.length;
    if (removed > 0) saveState();
    return removed;
  }

  /* ================= MODAL STACK & BACK HANDLER ================= */
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    document.body.classList.add('modal-open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open, .modal-fullscreen.open')) {
      document.body.classList.remove('modal-open');
    }
  }

  function isModalOpen(id) {
    const el = document.getElementById(id);
    return !!(el && el.classList.contains('open'));
  }

  window.ClassFlowNative = {
    onBackPressed: function () {
      for (const id of MODAL_STACK_IDS) {
        if (isModalOpen(id)) {
          closeModal(id);
          return 'HANDLED';
        }
      }
      if (activeTab !== 'timetable') {
        switchTab('timetable');
        return 'HANDLED';
      }
      const now = Date.now();
      if (now - lastBackPressMs < 2000) {
        lastBackPressMs = 0;
        return 'EXIT_NOW';
      }
      lastBackPressMs = now;
      showToast('再滑一次返回桌面');
      return 'HANDLED';
    }
  };

  /* ================= CUSTOM PICKER & CONFIRM ================= */
  function openPicker(title, options, currentVal, onSelect, footerConfig) {
    document.getElementById('picker-title').textContent = title;
    const list = document.getElementById('picker-options');
    list.innerHTML = '';
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'picker-option' + (String(opt.value) === String(currentVal) ? ' selected' : '');
      btn.innerHTML = '<span>' + escapeHtml(opt.label) + '</span>'
        + (String(opt.value) === String(currentVal) ? '<span>✓</span>' : '');
      btn.addEventListener('click', () => {
        haptic('tick');
        closeModal('modal-ios-picker');
        onSelect(opt.value);
      });
      list.appendChild(btn);
    });
    const footer = document.getElementById('picker-footer');
    if (footer) {
      if (footerConfig && footerConfig.label && typeof footerConfig.onClick === 'function') {
        footer.innerHTML = '';
        const fBtn = document.createElement('button');
        fBtn.className = 'btn btn-secondary btn-full btn-sm';
        fBtn.textContent = footerConfig.label;
        fBtn.addEventListener('click', () => {
          haptic('tap');
          closeModal('modal-ios-picker');
          footerConfig.onClick();
        });
        footer.appendChild(fBtn);
        footer.classList.remove('hidden');
      } else {
        footer.innerHTML = '';
        footer.classList.add('hidden');
      }
    }
    openModal('modal-ios-picker');
  }

  function openConfirm(title, message, okLabel, onOk, isDanger) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    const okBtn = document.getElementById('btn-confirm-ok');
    okBtn.textContent = okLabel || '确认';
    okBtn.className = 'btn ' + (isDanger === false ? 'btn-primary' : 'btn-danger');
    okBtn.style.flex = '1';
    okBtn.style.height = '40px';
    confirmCallback = onOk;
    openModal('modal-confirm');
  }

  /* ================= TAB SWITCHING & SLIDING DOCK ================= */
  const TAB_ORDER = ['timetable', 'today', 'import', 'settings'];

  function positionTabIndicator(index, dragPx) {
    const ind = document.getElementById('tabbar-indicator');
    if (!ind) return;
    if (typeof dragPx === 'number') {
      ind.classList.add('dragging');
      ind.style.transform = 'translate3d(' + dragPx.toFixed(1) + 'px, 0, 0) scale(1.04, 1.06)';
    } else {
      ind.classList.remove('dragging');
      ind.style.transform = 'translate3d(' + (index * 100) + '%, 0, 0)';
    }
  }

  let glassTabBar = null;

  function switchTab(tab, silentHaptic) {
    activeTab = tab;
    if (!silentHaptic) haptic('tick');
    const idx = Math.max(0, TAB_ORDER.indexOf(tab));
    positionTabIndicator(idx);
    if (glassTabBar) glassTabBar.setActive(tab);
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.view-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === 'view-' + tab);
    });
    if (tab === 'timetable') renderTimetable();
    else if (tab === 'today') renderToday();
    else if (tab === 'settings') renderSettings();
  }

  /* ================= RENDER TIMETABLE ================= */
  function renderTimetable() {
    const actualWeek = computeActualWeek();
    const totalWeeks = state.settings.totalWeeks || 20;
    viewingWeek = Math.max(1, Math.min(totalWeeks, viewingWeek));

    document.getElementById('label-current-week').textContent = '第 ' + viewingWeek + ' 周';
    const backBtn = document.getElementById('btn-back-today-week');
    backBtn.classList.toggle('hidden', viewingWeek === actualWeek);

    const activeCount = state.courses.filter(c => (c.weeks || []).includes(viewingWeek)).length;
    document.getElementById('label-term-sub').textContent =
      (state.settings.termName || '本学期') + ' · 本周 ' + activeCount + ' 门课';

    const showWeekends = state.settings.showWeekends !== false;
    const dayCount = showWeekends ? 7 : 5;
    const dates = getWeekDates(viewingWeek);
    const today = new Date();

    // Weekday Header
    const headerEl = document.getElementById('weekday-header');
    headerEl.className = 'weekday-header' + (showWeekends ? '' : ' five-days');
    let headerHtml = '<div class="weekday-corner">' + (dates[0].getMonth() + 1) + '月</div>';
    for (let d = 1; d <= dayCount; d++) {
      const dt = dates[d - 1];
      const isTod = isSameDate(dt, today);
      headerHtml += '<div class="weekday-cell' + (isTod ? ' is-today' : '') + '">'
        + '<div class="weekday-name">' + DAY_NAMES[d] + '</div>'
        + '<div class="weekday-date">' + (dt.getMonth() + 1) + '/' + dt.getDate() + '</div>'
        + '</div>';
    }
    headerEl.innerHTML = headerHtml;

    // Time Axis
    const maxPeriods = state.settings.maxPeriods || 12;
    const axisEl = document.getElementById('time-axis');
    let axisHtml = '';
    for (let p = 1; p <= maxPeriods; p++) {
      const slot = state.timeSlots[p - 1] || { start: '', end: '' };
      axisHtml += '<div class="time-slot-label">'
        + '<div class="time-slot-num">' + p + '</div>'
        + '<div class="time-slot-clock">' + escapeHtml(slot.start) + '</div>'
        + (slot.end ? '<div class="time-slot-end">' + escapeHtml(slot.end) + '</div>' : '')
        + '</div>';
    }
    axisEl.innerHTML = axisHtml;

    // Days Canvas
    const canvasEl = document.getElementById('days-canvas');
    canvasEl.className = 'days-canvas' + (showWeekends ? '' : ' five-days');
    canvasEl.innerHTML = '';

    const slotHeight = 58;
    for (let d = 1; d <= dayCount; d++) {
      const col = document.createElement('div');
      const isTod = isSameDate(dates[d - 1], today);
      col.className = 'day-column' + (isTod ? ' is-today' : '');

      for (let p = 1; p <= maxPeriods; p++) {
        const cell = document.createElement('div');
        cell.className = 'day-grid-cell';
        cell.addEventListener('click', () => {
          haptic('tick');
          openCourseForm(null, { day: d, startPeriod: p, endPeriod: Math.min(maxPeriods, p + 1) });
        });
        col.appendChild(cell);
      }

      // Filter courses for this day
      const dayCourses = state.courses.filter(c => {
        if (c.day !== d) return false;
        const active = (c.weeks || []).includes(viewingWeek);
        return active || state.settings.showInactiveCourses;
      });

      // Group overlapping courses into clusters so we NEVER stack multiple DOM cards on top of each other
      dayCourses.sort((a, b) => {
        if (a.startPeriod !== b.startPeriod) return a.startPeriod - b.startPeriod;
        const aAct = (a.weeks || []).includes(viewingWeek) ? 1 : 0;
        const bAct = (b.weeks || []).includes(viewingWeek) ? 1 : 0;
        if (aAct !== bAct) return bAct - aAct;
        return (b.endPeriod - b.startPeriod) - (a.endPeriod - a.startPeriod);
      });

      const clusters = [];
      for (const c of dayCourses) {
        const last = clusters[clusters.length - 1];
        if (last && c.startPeriod <= last.maxEnd) {
          last.courses.push(c);
          if (c.endPeriod > last.maxEnd) last.maxEnd = c.endPeriod;
        } else {
          clusters.push({ courses: [c], maxEnd: c.endPeriod });
        }
      }

      clusters.forEach(cluster => {
        // Prioritize active course in this week as the visible card
        cluster.courses.sort((a, b) => {
          const aAct = (a.weeks || []).includes(viewingWeek) ? 1 : 0;
          const bAct = (b.weeks || []).includes(viewingWeek) ? 1 : 0;
          if (aAct !== bAct) return bAct - aAct;
          return a.startPeriod - b.startPeriod;
        });

        const primary = cluster.courses[0];
        const count = cluster.courses.length;
        const active = (primary.weeks || []).includes(viewingWeek);
        const startP = Math.max(1, Math.min(maxPeriods, primary.startPeriod));
        const endP = Math.max(startP, Math.min(maxPeriods, primary.endPeriod));
        const topPx = (startP - 1) * slotHeight + 2;
        const heightPx = (endP - startP + 1) * slotHeight - 4;

        const block = document.createElement('div');
        block.className = 'course-block c-' + (primary.color || 'mist') + (active ? '' : ' inactive-week');
        block.style.top = topPx + 'px';
        block.style.height = heightPx + 'px';
        block.dataset.cid = primary.id;
        if (count === 1) block.dataset.draggable = '1';

        const topTags = (!active || count > 1)
          ? '<div class="course-block-top">'
            + (active ? '<span></span>' : '<span class="course-block-badge">非本周</span>')
            + (count > 1 ? '<span class="course-block-multi">' + count + '门</span>' : '')
            + '</div>'
          : '';

        block.innerHTML =
          '<div>'
          + topTags
          + '<div class="course-block-title">' + escapeHtml(primary.name) + '</div>'
          + '</div>'
          + '<div>'
          + (primary.room ? '<div class="course-block-meta">@' + escapeHtml(primary.room) + '</div>' : '')
          + (primary.teacher && (endP - startP >= 1) ? '<div class="course-block-meta">' + escapeHtml(primary.teacher) + '</div>' : '')
          + '</div>';

        block.addEventListener('click', (e) => {
          e.stopPropagation();
          if (Date.now() < (window.__cfDragSuppressClickUntil || 0)) return;
          haptic('tap');
          if (count > 1) {
            openSlotCoursesModal(cluster.courses);
          } else {
            openCourseDetail(primary.id);
          }
        });
        col.appendChild(block);
      });

      canvasEl.appendChild(col);
    }
  }

  /* ================= RENDER TODAY VIEW ================= */
  function parseHMToMin(hm) {
    const parts = String(hm || '08:00').split(':');
    return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
  }

  function renderToday() {
    const now = new Date();
    const actualWeek = computeActualWeek();
    const todayDow = now.getDay() === 0 ? 7 : now.getDay();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    const todayCourses = state.courses
      .filter(c => c.day === todayDow && (c.weeks || []).includes(actualWeek))
      .sort((a, b) => a.startPeriod - b.startPeriod);

    const tomorrowDow = todayDow === 7 ? 1 : todayDow + 1;
    const tomorrowWeek = todayDow === 7 ? actualWeek + 1 : actualWeek;
    const tomorrowCourses = state.courses
      .filter(c => c.day === tomorrowDow && (c.weeks || []).includes(tomorrowWeek))
      .sort((a, b) => a.startPeriod - b.startPeriod);

    let statusText = '今日无课，好好休息';
    if (todayCourses.length > 0) {
      let ongoing = null;
      let upcoming = null;
      for (const c of todayCourses) {
        const sSlot = state.timeSlots[c.startPeriod - 1] || { start: '08:00' };
        const eSlot = state.timeSlots[c.endPeriod - 1] || { end: '09:40' };
        const sMin = parseHMToMin(sSlot.start);
        const eMin = parseHMToMin(eSlot.end);
        if (nowMin >= sMin && nowMin <= eMin) { ongoing = c; break; }
        if (nowMin < sMin && !upcoming) { upcoming = { c, diff: sMin - nowMin }; }
      }
      if (ongoing) statusText = '正在上课 · ' + ongoing.name;
      else if (upcoming) {
        const h = Math.floor(upcoming.diff / 60);
        const m = upcoming.diff % 60;
        statusText = '距下节还有 ' + (h > 0 ? h + '小时' : '') + m + '分钟';
      } else {
        statusText = '今日课程已全部结束';
      }
    }

    const dateStr = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + DAY_NAMES[todayDow];
    document.getElementById('today-top-sub').textContent = '第 ' + actualWeek + ' 周 · ' + dateStr;

    const container = document.getElementById('today-scroll-content');
    let html = '<div class="today-hero">'
      + '<div class="today-hero-top">'
      + '<div><div class="today-date-big">' + escapeHtml(dateStr) + '</div>'
      + '<div class="top-bar-sub" style="margin-top:4px;">第 ' + actualWeek + ' 周 · 今日共 ' + todayCourses.length + ' 门课</div></div>'
      + '<div class="today-status-chip">' + escapeHtml(statusText) + '</div>'
      + '</div></div>';

    if (todayCourses.length === 0) {
      html += '<div class="glass-card empty-state">'
        + '<div class="empty-state-icon">☀️</div>'
        + '<div class="empty-state-title">今天没有安排课程</div>'
        + '<div>点击右上角「加课」或前往「导入」批量导入课表</div>'
        + '</div>';
    } else {
      html += '<div class="section-label">今日课程时间轴</div>';
      todayCourses.forEach(c => {
        const sSlot = state.timeSlots[c.startPeriod - 1] || { start: '--:--' };
        const eSlot = state.timeSlots[c.endPeriod - 1] || { end: '--:--' };
        html += '<div class="today-item" data-detail-id="' + escapeHtml(c.id) + '">'
          + '<div class="today-time-col">'
          + '<div class="today-time-start">' + escapeHtml(sSlot.start) + '</div>'
          + '<div class="today-time-end">' + escapeHtml(eSlot.end) + '</div>'
          + '</div>'
          + '<div class="today-course-card c-' + (c.color || 'indigo') + '">'
          + '<div class="today-course-title"><span>' + escapeHtml(c.name) + '</span><span style="font-size:11px;opacity:0.85;">第 ' + c.startPeriod + '-' + c.endPeriod + ' 节</span></div>'
          + '<div class="today-course-meta">'
          + (c.room ? '<span>📍 ' + escapeHtml(c.room) + '</span>' : '')
          + (c.teacher ? '<span>👤 ' + escapeHtml(c.teacher) + '</span>' : '')
          + '</div></div></div>';
      });
    }

    html += '<div class="section-label">明日预告 (' + DAY_NAMES[tomorrowDow] + ')</div>';
    if (tomorrowCourses.length === 0) {
      html += '<div class="glass-card" style="color:var(--text-secondary);text-align:center;">明天无课</div>';
    } else {
      html += '<div class="glass-card">';
      tomorrowCourses.forEach(c => {
        const sSlot = state.timeSlots[c.startPeriod - 1] || { start: '--:--' };
        html += '<div class="setting-row" data-detail-id="' + escapeHtml(c.id) + '" style="cursor:pointer;">'
          + '<div style="flex:1;min-width:0;">'
          + '<div class="setting-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(c.name) + '</div>'
          + '<div class="setting-hint" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">第 ' + c.startPeriod + '-' + c.endPeriod + ' 节 (' + escapeHtml(sSlot.start) + ')' + (c.room ? ' · ' + escapeHtml(c.room) : '') + '</div>'
          + '</div>'
          + '<span style="color:var(--text-muted);font-size:12px;flex-shrink:0;white-space:nowrap;">详情 ›</span>'
          + '</div>';
      });
      html += '</div>';
    }

    container.innerHTML = html;
    container.querySelectorAll('[data-detail-id]').forEach(el => {
      el.addEventListener('click', () => {
        haptic('tap');
        openCourseDetail(el.dataset.detailId);
      });
    });
  }

  /* ================= COURSE DETAIL & FORM ================= */
  function openCourseDetail(courseId) {
    const c = state.courses.find(x => x.id === courseId);
    if (!c) return;
    selectedCourseId = courseId;
    const actionsEl = document.getElementById('detail-single-actions');
    if (actionsEl) actionsEl.classList.remove('hidden');

    const sSlot = state.timeSlots[c.startPeriod - 1] || { start: '' };
    const eSlot = state.timeSlots[c.endPeriod - 1] || { end: '' };
    const timeRange = (sSlot.start && eSlot.end) ? (' (' + sSlot.start + ' - ' + eSlot.end + ')') : '';
    const weeksLabel = window.ClassFlowParsers.formatWeeksLabel(c.weeks);

    document.getElementById('detail-content').innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">'
      + '<span style="width:12px;height:36px;border-radius:6px;background:' + (SWATCH_HEX[c.color] || SWATCH_HEX.mist) + ';"></span>'
      + '<div><div style="font-size:19px;font-weight:800;">' + escapeHtml(c.name) + '</div>'
      + '<div style="font-size:12px;color:var(--text-secondary);">' + DAY_NAMES[c.day] + ' 第 ' + c.startPeriod + '-' + c.endPeriod + ' 节' + escapeHtml(timeRange) + '</div></div>'
      + '</div>'
      + '<div class="glass-card" style="margin-bottom:0;">'
      + '<div class="setting-row"><span class="setting-hint" style="margin:0;">教室</span><span class="setting-label">' + escapeHtml(c.room || '未填写') + '</span></div>'
      + '<div class="setting-row"><span class="setting-hint" style="margin:0;">教师</span><span class="setting-label">' + escapeHtml(c.teacher || '未填写') + '</span></div>'
      + '<div class="setting-row"><span class="setting-hint" style="margin:0;">周次</span><span class="setting-label">' + escapeHtml(weeksLabel) + '</span></div>'
      + (c.note ? '<div class="setting-row"><span class="setting-hint" style="margin:0;">备注</span><span class="setting-label" style="max-width:72%;text-align:right;">' + escapeHtml(c.note) + '</span></div>' : '')
      + '</div>';

    openModal('modal-course-detail');
  }

  function openSlotCoursesModal(slotCourses) {
    if (!Array.isArray(slotCourses) || slotCourses.length === 0) return;
    selectedCourseId = null;
    const actionsEl = document.getElementById('detail-single-actions');
    if (actionsEl) actionsEl.classList.add('hidden');

    const first = slotCourses[0];
    const container = document.getElementById('detail-content');
    let html = '<div style="margin-bottom:12px;">'
      + '<div style="font-size:17px;font-weight:800;">' + DAY_NAMES[first.day] + ' 该时段共有 ' + slotCourses.length + ' 门课</div>'
      + '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">可单独编辑或删除不需要的重叠/重复课程</div>'
      + '</div>';

    slotCourses.forEach(c => {
      const isAct = (c.weeks || []).includes(viewingWeek);
      const weeksLabel = window.ClassFlowParsers.formatWeeksLabel(c.weeks);
      html += '<div class="glass-card" style="padding:12px 14px;margin-bottom:10px;">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">'
        + '<div style="display:flex;align-items:center;gap:8px;min-width:0;">'
        + '<span style="width:8px;height:28px;border-radius:4px;flex-shrink:0;background:' + (SWATCH_HEX[c.color] || SWATCH_HEX.mist) + ';"></span>'
        + '<div style="min-width:0;">'
        + '<div style="font-weight:700;font-size:14px;">' + escapeHtml(c.name) + '</div>'
        + '<div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">第 ' + c.startPeriod + '-' + c.endPeriod + ' 节 · ' + escapeHtml(weeksLabel) + (c.room ? ' · ' + escapeHtml(c.room) : '') + (c.teacher ? ' · ' + escapeHtml(c.teacher) : '') + '</div>'
        + '</div></div>'
        + '<span class="import-tag" style="margin-left:0;' + (isAct ? '' : 'background:var(--bg-card-subtle);color:var(--text-muted);') + '">' + (isAct ? '本周' : '非本周') + '</span>'
        + '</div>'
        + '<div class="action-row" style="margin-top:10px;">'
        + '<button class="btn btn-secondary btn-sm slot-btn-edit" data-id="' + escapeHtml(c.id) + '" style="flex:1;">编辑</button>'
        + '<button class="btn btn-danger btn-sm slot-btn-del" data-id="' + escapeHtml(c.id) + '" style="width:84px;">删除</button>'
        + '</div></div>';
    });

    container.innerHTML = html;
    container.querySelectorAll('.slot-btn-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        closeModal('modal-course-detail');
        openCourseForm(btn.dataset.id);
      });
    });
    container.querySelectorAll('.slot-btn-del').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = state.courses.find(x => x.id === btn.dataset.id);
        if (!target) return;
        openConfirm('删除课程', '确定删除「' + target.name + '」吗？', '删除', () => {
          state.courses = state.courses.filter(x => x.id !== target.id);
          saveState();
          haptic('heavy');
          showToast('已删除「' + target.name + '」');
          const remaining = slotCourses.filter(x => x.id !== target.id);
          renderTimetable();
          if (activeTab === 'today') renderToday();
          if (remaining.length > 0) {
            openSlotCoursesModal(remaining);
          } else {
            closeModal('modal-course-detail');
          }
        }, true);
      });
    });

    openModal('modal-course-detail');
  }

  function renderFormWeekChips() {
    const totalWeeks = state.settings.totalWeeks || 20;
    const container = document.getElementById('week-chips-container');
    container.innerHTML = '';
    for (let w = 1; w <= totalWeeks; w++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'week-chip' + (formState.weeks.includes(w) ? ' selected' : '');
      btn.textContent = String(w);
      btn.addEventListener('click', () => {
        haptic('tick');
        if (formState.weeks.includes(w)) {
          formState.weeks = formState.weeks.filter(x => x !== w);
        } else {
          formState.weeks.push(w);
          formState.weeks.sort((a, b) => a - b);
        }
        renderFormWeekChips();
      });
      container.appendChild(btn);
    }
  }

  function renderColorSwatches() {
    const container = document.getElementById('color-swatches');
    container.innerHTML = '';
    window.ClassFlowParsers.COLORS.forEach(col => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch' + (formState.color === col ? ' selected' : '');
      btn.style.background = SWATCH_HEX[col];
      btn.setAttribute('aria-label', col);
      btn.addEventListener('click', () => {
        haptic('tick');
        formState.color = col;
        renderColorSwatches();
      });
      container.appendChild(btn);
    });
  }

  function syncFormPickersUI() {
    document.getElementById('val-f-day').textContent = DAY_NAMES[formState.day] || '周一';
    document.getElementById('val-f-start').textContent = '第 ' + formState.startPeriod + ' 节';
    document.getElementById('val-f-end').textContent = '第 ' + formState.endPeriod + ' 节';
  }

  function openCourseForm(courseId, preset) {
    editingCourseId = courseId || null;
    const totalWeeks = state.settings.totalWeeks || 20;
    const defaultWeeks = [];
    for (let w = 1; w <= Math.min(16, totalWeeks); w++) defaultWeeks.push(w);

    if (editingCourseId) {
      const c = state.courses.find(x => x.id === editingCourseId);
      if (!c) return;
      document.getElementById('form-modal-title').textContent = '编辑课程';
      document.getElementById('f-name').value = c.name || '';
      document.getElementById('f-room').value = c.room || '';
      document.getElementById('f-teacher').value = c.teacher || '';
      document.getElementById('f-note').value = c.note || '';
      formState = {
        day: c.day,
        startPeriod: c.startPeriod,
        endPeriod: c.endPeriod,
        weeks: Array.isArray(c.weeks) ? c.weeks.slice() : defaultWeeks,
        color: c.color || 'indigo'
      };
    } else {
      document.getElementById('form-modal-title').textContent = '手动添加课程';
      document.getElementById('f-name').value = '';
      document.getElementById('f-room').value = '';
      document.getElementById('f-teacher').value = '';
      document.getElementById('f-note').value = '';
      formState = {
        day: (preset && preset.day) || 1,
        startPeriod: (preset && preset.startPeriod) || 1,
        endPeriod: (preset && preset.endPeriod) || 2,
        weeks: defaultWeeks,
        color: window.ClassFlowParsers.COLORS[state.courses.length % window.ClassFlowParsers.COLORS.length]
      };
    }

    syncFormPickersUI();
    renderFormWeekChips();
    renderColorSwatches();
    openModal('modal-course-form');
  }

  function saveCourseFromForm() {
    const name = document.getElementById('f-name').value.trim();
    if (!name) {
      showToast('请输入课程名称');
      return;
    }
    if (formState.weeks.length === 0) {
      showToast('请至少选择一个上课周次');
      return;
    }
    const payload = {
      id: editingCourseId || ('c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
      name: name,
      room: document.getElementById('f-room').value.trim(),
      teacher: document.getElementById('f-teacher').value.trim(),
      day: formState.day,
      startPeriod: formState.startPeriod,
      endPeriod: Math.max(formState.startPeriod, formState.endPeriod),
      weeks: formState.weeks.slice().sort((a, b) => a - b),
      color: formState.color,
      note: document.getElementById('f-note').value.trim(),
      source: 'manual'
    };

    if (editingCourseId) {
      const idx = state.courses.findIndex(c => c.id === editingCourseId);
      if (idx >= 0) state.courses[idx] = payload;
    } else {
      state.courses.push(payload);
    }

    saveState();
    closeModal('modal-course-form');
    haptic('tap');
    showToast(editingCourseId ? '课程已更新' : '已添加「' + name + '」');
    renderTimetable();
    if (activeTab === 'today') renderToday();
  }

  /* ================= IMPORT PIPELINE (EDU / HTML / CSV) ================= */
  function readFileSmartEncoding(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const buf = reader.result;
          let text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
          // Fallback to GB18030 if UTF-8 produced replacement chars (common for Excel GBK CSV or older ZFSoft HTML)
          const badCount = (text.match(/\uFFFD/g) || []).length;
          if (badCount >= 2) {
            try {
              const gbkText = new TextDecoder('gb18030', { fatal: false }).decode(buf);
              const gbkBad = (gbkText.match(/\uFFFD/g) || []).length;
              if (gbkBad < badCount) text = gbkText;
            } catch (_) {}
          }
          resolve(text);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(reader.error || new Error('文件读取失败'));
      reader.readAsArrayBuffer(file);
    });
  }

  function openImportPreview(result) {
    if (!result || !Array.isArray(result.courses) || result.courses.length === 0) {
      const msg = (result && result.warnings && result.warnings[0]) || '未识别到有效课程数据';
      showToast(msg);
      return;
    }
    previewItems = result.courses.map(c => ({ course: c, selected: true }));
    previewMeta = { detected: result.detected || '课表', warnings: result.warnings || [] };
    renderImportPreview();
    openModal('modal-import-preview');
  }

  function renderImportPreview() {
    const selectedCount = previewItems.filter(x => x.selected).length;
    const summaryEl = document.getElementById('preview-summary');
    summaryEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;">'
      + '<div><div style="font-weight:700;font-size:15px;">识别来源：' + escapeHtml(previewMeta.detected) + '</div>'
      + '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">共解析 ' + previewItems.length + ' 门课程，已勾选 ' + selectedCount + ' 门</div></div>'
      + '</div>'
      + (previewMeta.warnings.length > 0
        ? '<div style="margin-top:8px;font-size:11px;color:var(--warning);">提示：' + escapeHtml(previewMeta.warnings.slice(0, 2).join('；')) + '</div>'
        : '');

    const listEl = document.getElementById('preview-list');
    listEl.innerHTML = '';
    previewItems.forEach((item, idx) => {
      const c = item.course;
      const row = document.createElement('div');
      row.className = 'preview-item';
      row.innerHTML =
        '<div class="preview-check' + (item.selected ? ' checked' : '') + '">' + (item.selected ? '✓' : '') + '</div>'
        + '<div style="flex:1;min-width:0;">'
        + '<div style="font-weight:700;font-size:14px;">' + escapeHtml(c.name) + '</div>'
        + '<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">'
        + DAY_NAMES[c.day] + ' 第' + c.startPeriod + '-' + c.endPeriod + '节 · '
        + escapeHtml(window.ClassFlowParsers.formatWeeksLabel(c.weeks))
        + (c.room ? ' · ' + escapeHtml(c.room) : '')
        + (c.teacher ? ' · ' + escapeHtml(c.teacher) : '')
        + '</div></div>';
      row.addEventListener('click', () => {
        haptic('tick');
        previewItems[idx].selected = !previewItems[idx].selected;
        renderImportPreview();
      });
      listEl.appendChild(row);
    });
  }

  function commitImport(mode) {
    const chosen = previewItems.filter(x => x.selected).map(x => x.course);
    if (chosen.length === 0) {
      showToast('请至少勾选一门课程');
      return;
    }
    const doApply = () => {
      if (mode === 'replace') {
        state.courses = chosen;
      } else {
        // Auto-deduplicate when appending so repeated imports never stack identical cards
        const merged = state.courses.concat(chosen);
        const seen = new Set();
        state.courses = merged.filter(c => {
          const normName = String(c.name || '').replace(/\s+/g, '').toLowerCase();
          const key = [normName, c.day, c.startPeriod, c.endPeriod, (c.weeks || []).join(',')].join('|');
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      saveState();
      closeModal('modal-import-preview');
      closeModal('modal-edu-portal');
      haptic('heavy');
      showToast((mode === 'replace' ? '已覆盖导入 ' : '已追加导入 ') + chosen.length + ' 门课程');
      switchTab('timetable');
    };

    if (mode === 'replace' && state.courses.length > 0) {
      openConfirm(
        '覆盖当前课表？',
        '当前课表中已有 ' + state.courses.length + ' 门课程，覆盖后原课程将被替换为新导入的 ' + chosen.length + ' 门课程。',
        '确认覆盖',
        doApply,
        true
      );
    } else {
      doApply();
    }
  }

  async function launchNativeEduPortal(overrideUrl) {
    const urlInput = document.getElementById('edu-url-input');
    let url = (overrideUrl || (urlInput ? urlInput.value : '') || '').trim();
    if (!url) {
      showToast('请先搜索学校或输入教务系统网址');
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      url = 'https://' + url;
    }
    if (urlInput && !overrideUrl) {
      urlInput.value = url;
    }
    state.settings.lastEduUrl = url;
    saveState();

    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.EduPortal;
    if (plugin && typeof plugin.openPortal === 'function') {
      try {
        const res = await plugin.openPortal({ url: url });
        if (res && res.html) {
          const parsed = window.ClassFlowParsers.parseHTML(res.html, 'edu');
          openImportPreview(parsed);
        } else if (res && res.cancelled) {
          showToast('已退出教务导入页面');
        }
      } catch (err) {
        showToast('教务浏览器启动失败：' + (err && err.message ? err.message : '未知错误'));
      }
    } else {
      showToast('网页预览模式已填入网址，打包 App 后将自动打开内置浏览器');
    }
  }

  function renderSchoolSearchResults(query) {
    const container = document.getElementById('edu-school-results');
    const webBtn = document.getElementById('btn-search-school-web');
    if (!container || !window.ClassFlowSchools) return;
    const q = String(query || '').trim();
    const matches = window.ClassFlowSchools.searchSchools(q);

    if (webBtn) {
      webBtn.textContent = q
        ? ('在内置浏览器中搜索「' + q + ' 教务系统」并进入')
        : '未找到？在内置浏览器中搜索高校教务系统';
    }

    container.innerHTML = '';
    if (matches.length === 0) {
      container.innerHTML = '<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:10px 4px;">内置词库暂未收录「' + escapeHtml(q) + '」，点击下方按钮即可在内置浏览器直接搜索进入</div>';
      return;
    }

    matches.forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'school-item';
      btn.innerHTML =
        '<div class="school-item-main">'
        + '<div class="school-item-name">' + escapeHtml(s.name) + '</div>'
        + '<div class="school-item-url">' + escapeHtml(s.url) + '</div>'
        + '</div>'
        + '<span class="school-item-tag">' + escapeHtml(s.system) + ' ›</span>';
      btn.addEventListener('click', () => {
        haptic('tap');
        const urlInput = document.getElementById('edu-url-input');
        if (urlInput) urlInput.value = s.url;
        launchNativeEduPortal(s.url);
      });
      container.appendChild(btn);
    });
  }

  /* ================= EXPORTS ================= */
  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }

  /* ================= SETTINGS & TIME SLOTS ================= */
  function renderSettings() {
    const actualWeek = computeActualWeek();
    document.getElementById('setting-term-name').value = state.settings.termName || '';
    const actualWeekEl = document.getElementById('val-actual-week');
    if (actualWeekEl) actualWeekEl.textContent = '第 ' + actualWeek + ' 周';
    document.getElementById('setting-start-date').value = state.settings.semesterStart || getCurrentMondayISO();
    document.getElementById('val-total-weeks').textContent = (state.settings.totalWeeks || 20) + ' 周';
    document.getElementById('val-max-periods').textContent = (state.settings.maxPeriods || 12) + ' 节';
    const themeInfo = THEME_META[state.settings.theme] || THEME_META.dark;
    document.getElementById('val-theme').textContent = themeInfo.label;
    document.getElementById('setting-course-count').textContent = '共 ' + state.courses.length + ' 门课程';

    const tWeekends = document.getElementById('toggle-weekends');
    tWeekends.classList.toggle('on', state.settings.showWeekends !== false);
    tWeekends.setAttribute('aria-checked', String(state.settings.showWeekends !== false));

    const tInactive = document.getElementById('toggle-inactive-courses');
    tInactive.classList.toggle('on', state.settings.showInactiveCourses !== false);
    tInactive.setAttribute('aria-checked', String(state.settings.showInactiveCourses !== false));

    const tReminder = document.getElementById('toggle-reminder');
    if (tReminder) {
      const remOn = state.settings.reminderEnabled !== false;
      tReminder.classList.toggle('on', remOn);
      tReminder.setAttribute('aria-checked', String(remOn));
    }
    const remMinEl = document.getElementById('val-reminder-minutes');
    if (remMinEl) {
      remMinEl.textContent = '提前 ' + (state.settings.reminderMinutes || 20) + ' 分钟';
    }
  }

  function openTimeSlotsEditor() {
    const list = document.getElementById('time-slots-editor-list');
    const maxP = state.settings.maxPeriods || 12;
    let html = '<div class="glass-card">';
    for (let i = 0; i < maxP; i++) {
      const slot = state.timeSlots[i] || DEFAULT_TIME_SLOTS[i] || { start: '08:00', end: '08:45' };
      html += '<div class="setting-row">'
        + '<div class="setting-label">第 ' + (i + 1) + ' 节</div>'
        + '<div style="display:flex;align-items:center;gap:6px;">'
        + '<input type="time" class="form-input slot-start" data-idx="' + i + '" value="' + escapeHtml(slot.start) + '" style="width:104px;padding:6px 8px;">'
        + '<span style="color:var(--text-muted);">-</span>'
        + '<input type="time" class="form-input slot-end" data-idx="' + i + '" value="' + escapeHtml(slot.end) + '" style="width:104px;padding:6px 8px;">'
        + '</div></div>';
    }
    html += '</div>';
    list.innerHTML = html;
    openModal('modal-time-slots');
  }

  /* ================= EVENT BINDINGS ================= */
  function bindEvents() {
    // Bottom Glass Tab Menu (LeiBox glass-tab-menu)
    const gtHost = document.getElementById('cf-glass-tab-host');
    if (gtHost && window.LeiBoxGlassTabMenu) {
      glassTabBar = window.LeiBoxGlassTabMenu.mount(gtHost, {
        ariaLabel: '主导航',
        activeKey: activeTab,
        tabs: [
          { key: 'timetable', label: '课表', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>' },
          { key: 'today', label: '今日', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' },
          { key: 'import', label: '导入', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' },
          { key: 'settings', label: '设置', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' }
        ],
        actions: [
          { key: 'add-course', label: '添加课程', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>' },
          { key: 'edu-import', label: '教务导入', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>' },
          { key: 'back-week', label: '回到本周', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>' },
          { key: 'time-slots', label: '作息时间', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>' },
          { key: 'export-ics', label: '导出日历', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' },
          { key: 'theme', label: '切换主题', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>' }
        ],
        onHaptic: (lvl) => haptic(lvl === 'medium' ? 'tap' : 'tick'),
        onTabChange: (key) => switchTab(key),
        onAction: (key) => {
          if (key === 'add-course') openCourseForm(null);
          else if (key === 'edu-import') { switchTab('import'); document.getElementById('btn-open-edu-portal')?.click(); }
          else if (key === 'back-week') { viewingWeek = computeActualWeek(); switchTab('timetable'); showToast('已回到第 ' + viewingWeek + ' 周'); }
          else if (key === 'time-slots') document.getElementById('btn-open-time-slots')?.click();
          else if (key === 'export-ics') document.getElementById('btn-export-ics')?.click();
          else if (key === 'theme') document.getElementById('btn-pick-theme')?.click();
        }
      });
    }

    // Timetable top controls
    document.getElementById('btn-prev-week').addEventListener('click', () => {
      if (viewingWeek > 1) { viewingWeek--; haptic('tick'); renderTimetable(); }
    });
    document.getElementById('btn-next-week').addEventListener('click', () => {
      if (viewingWeek < (state.settings.totalWeeks || 20)) { viewingWeek++; haptic('tick'); renderTimetable(); }
    });
    document.getElementById('btn-back-today-week').addEventListener('click', () => {
      viewingWeek = computeActualWeek();
      haptic('tick');
      renderTimetable();
    });
    document.getElementById('btn-week-picker').addEventListener('click', () => {
      const total = state.settings.totalWeeks || 20;
      const actual = computeActualWeek();
      const opts = [];
      for (let w = 1; w <= total; w++) {
        opts.push({ value: w, label: '第 ' + w + ' 周' + (w === actual ? ' (本周)' : '') });
      }
      openPicker('切换查看周次', opts, viewingWeek, (val) => {
        viewingWeek = parseInt(val, 10);
        renderTimetable();
      }, {
        label: '周次不对？点击校准「本周是第几周」',
        onClick: () => {
          const calOpts = [];
          for (let w = 1; w <= total; w++) {
            calOpts.push({ value: w, label: '本周是 第 ' + w + ' 周' });
          }
          openPicker('校准当前周次', calOpts, actual, (val) => setActualWeek(val));
        }
      });
    });
    document.getElementById('btn-add-course').addEventListener('click', () => {
      haptic('tap');
      openCourseForm(null);
    });
    document.getElementById('btn-today-add').addEventListener('click', () => {
      haptic('tap');
      const now = new Date();
      openCourseForm(null, { day: now.getDay() === 0 ? 7 : now.getDay(), startPeriod: 1, endPeriod: 2 });
    });

    // Course Detail Modal
    document.getElementById('modal-course-detail').addEventListener('click', (e) => {
      if (e.target.id === 'modal-course-detail') closeModal('modal-course-detail');
    });
    document.getElementById('btn-detail-edit').addEventListener('click', () => {
      closeModal('modal-course-detail');
      openCourseForm(selectedCourseId);
    });
    document.getElementById('btn-detail-delete').addEventListener('click', () => {
      const c = state.courses.find(x => x.id === selectedCourseId);
      if (!c) return;
      openConfirm('删除课程', '确定删除「' + c.name + '」吗？此操作无法撤销。', '删除', () => {
        state.courses = state.courses.filter(x => x.id !== selectedCourseId);
        saveState();
        closeModal('modal-course-detail');
        haptic('heavy');
        showToast('已删除「' + c.name + '」');
        renderTimetable();
        if (activeTab === 'today') renderToday();
      }, true);
    });

    // Course Form Modal
    document.getElementById('btn-form-close').addEventListener('click', () => closeModal('modal-course-form'));
    document.getElementById('btn-form-save').addEventListener('click', saveCourseFromForm);

    document.getElementById('btn-pick-day').addEventListener('click', () => {
      const opts = [1,2,3,4,5,6,7].map(d => ({ value: d, label: DAY_NAMES[d] }));
      openPicker('选择星期', opts, formState.day, (val) => {
        formState.day = parseInt(val, 10);
        syncFormPickersUI();
      });
    });
    document.getElementById('btn-pick-start-period').addEventListener('click', () => {
      const maxP = state.settings.maxPeriods || 12;
      const opts = [];
      for (let p = 1; p <= maxP; p++) opts.push({ value: p, label: '第 ' + p + ' 节' });
      openPicker('开始节次', opts, formState.startPeriod, (val) => {
        formState.startPeriod = parseInt(val, 10);
        if (formState.endPeriod < formState.startPeriod) formState.endPeriod = formState.startPeriod;
        syncFormPickersUI();
      });
    });
    document.getElementById('btn-pick-end-period').addEventListener('click', () => {
      const maxP = state.settings.maxPeriods || 12;
      const opts = [];
      for (let p = formState.startPeriod; p <= maxP; p++) opts.push({ value: p, label: '第 ' + p + ' 节' });
      openPicker('结束节次', opts, formState.endPeriod, (val) => {
        formState.endPeriod = parseInt(val, 10);
        syncFormPickersUI();
      });
    });

    document.querySelectorAll('[data-week-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        haptic('tick');
        const total = state.settings.totalWeeks || 20;
        const mode = btn.dataset.weekPreset;
        if (mode === 'clear') {
          formState.weeks = [];
        } else {
          formState.weeks = [];
          for (let w = 1; w <= total; w++) {
            if (mode === 'all' || (mode === 'odd' && w % 2 === 1) || (mode === 'even' && w % 2 === 0)) {
              formState.weeks.push(w);
            }
          }
        }
        renderFormWeekChips();
      });
    });

    // Import Hub
    document.getElementById('btn-open-edu-portal').addEventListener('click', () => {
      document.getElementById('edu-url-input').value = state.settings.lastEduUrl || '';
      const searchInput = document.getElementById('edu-school-search');
      if (searchInput) searchInput.value = '';
      renderSchoolSearchResults('');
      openModal('modal-edu-portal');
    });
    document.getElementById('btn-edu-close').addEventListener('click', () => closeModal('modal-edu-portal'));
    const schoolSearchInput = document.getElementById('edu-school-search');
    if (schoolSearchInput) {
      schoolSearchInput.addEventListener('input', () => renderSchoolSearchResults(schoolSearchInput.value));
    }
    const searchWebBtn = document.getElementById('btn-search-school-web');
    if (searchWebBtn) {
      searchWebBtn.addEventListener('click', () => {
        const q = schoolSearchInput ? schoolSearchInput.value.trim() : '';
        const url = window.ClassFlowSchools.buildSearchEngineUrl(q);
        launchNativeEduPortal(url);
      });
    }
    document.getElementById('btn-launch-edu-webview').addEventListener('click', () => launchNativeEduPortal());
    document.getElementById('btn-parse-pasted-edu').addEventListener('click', () => {
      const raw = document.getElementById('edu-paste-html').value.trim();
      if (!raw) { showToast('请先粘贴 HTML 源码或 JSON'); return; }
      const parsed = window.ClassFlowParsers.parseHTML(raw, 'edu');
      openImportPreview(parsed);
    });
    document.getElementById('btn-copy-bookmarklet').addEventListener('click', () => {
      const script = "javascript:(function(){var h=document.documentElement.outerHTML;document.querySelectorAll('iframe').forEach(function(f){try{h+='\\n'+f.contentDocument.documentElement.outerHTML;}catch(e){}});navigator.clipboard.writeText(h).then(function(){alert('课表源码已复制，请返回 ClassFlow 粘贴解析');});})();";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(script).then(() => showToast('已复制浏览器提取脚本')).catch(() => showToast('复制失败，请手动复制'));
      } else {
        showToast('当前环境不支持剪贴板 API');
      }
    });

    // HTML File Import
    const htmlInput = document.getElementById('input-file-html');
    document.getElementById('btn-pick-html').addEventListener('click', () => { htmlInput.value = ''; htmlInput.click(); });
    htmlInput.addEventListener('change', async () => {
      const file = htmlInput.files && htmlInput.files[0];
      if (!file) return;
      try {
        const text = await readFileSmartEncoding(file);
        const parsed = window.ClassFlowParsers.parseHTML(text, 'html');
        openImportPreview(parsed);
      } catch (err) {
        showToast('读取 HTML 文件失败');
      }
    });
    document.getElementById('btn-demo-html').addEventListener('click', () => {
      const parsed = window.ClassFlowParsers.parseHTML(window.ClassFlowParsers.SAMPLE_HTML, 'html');
      openImportPreview(parsed);
    });

    // CSV File Import
    const csvInput = document.getElementById('input-file-csv');
    document.getElementById('btn-pick-csv').addEventListener('click', () => { csvInput.value = ''; csvInput.click(); });
    csvInput.addEventListener('change', async () => {
      const file = csvInput.files && csvInput.files[0];
      if (!file) return;
      try {
        const text = await readFileSmartEncoding(file);
        const parsed = window.ClassFlowParsers.parseCSV(text);
        openImportPreview(parsed);
      } catch (err) {
        showToast('读取 CSV 文件失败');
      }
    });
    document.getElementById('btn-demo-csv').addEventListener('click', () => {
      const parsed = window.ClassFlowParsers.parseCSV(window.ClassFlowParsers.SAMPLE_CSV);
      openImportPreview(parsed);
    });
    document.getElementById('btn-download-csv-tpl').addEventListener('click', () => {
      downloadTextFile('ClassFlow_课表模板.csv', '\uFEFF' + window.ClassFlowParsers.SAMPLE_CSV, 'text/csv;charset=utf-8');
      showToast('已下载 CSV 导入模板');
    });

    // Exporters
    document.getElementById('btn-export-csv').addEventListener('click', () => {
      if (state.courses.length === 0) { showToast('当前没有可导出的课程'); return; }
      downloadTextFile('ClassFlow_课表导出.csv', window.ClassFlowParsers.toCSV(state.courses), 'text/csv;charset=utf-8');
      showToast('已导出 CSV 文件');
    });
    document.getElementById('btn-export-ics').addEventListener('click', () => {
      if (state.courses.length === 0) { showToast('当前没有可导出的课程'); return; }
      const ics = window.ClassFlowParsers.toICS(state.courses, state.settings.semesterStart, state.timeSlots);
      downloadTextFile('ClassFlow_课表日历.ics', ics, 'text/calendar;charset=utf-8');
      showToast('已导出 ICS 日历文件');
    });
    document.getElementById('btn-export-json').addEventListener('click', () => {
      downloadTextFile('ClassFlow_备份.json', JSON.stringify(state.courses, null, 2), 'application/json;charset=utf-8');
      showToast('已导出 JSON 备份');
    });

    // Import Preview Modal
    document.getElementById('btn-preview-close').addEventListener('click', () => closeModal('modal-import-preview'));
    document.getElementById('btn-preview-toggle-all').addEventListener('click', () => {
      const allSel = previewItems.every(x => x.selected);
      previewItems.forEach(x => { x.selected = !allSel; });
      renderImportPreview();
    });
    document.getElementById('btn-import-append').addEventListener('click', () => commitImport('append'));
    document.getElementById('btn-import-replace').addEventListener('click', () => commitImport('replace'));

    // Settings
    document.getElementById('setting-term-name').addEventListener('change', (e) => {
      state.settings.termName = e.target.value.trim() || '本学期';
      saveState();
      renderTimetable();
    });
    document.getElementById('btn-pick-actual-week').addEventListener('click', () => {
      const total = state.settings.totalWeeks || 20;
      const actual = computeActualWeek();
      const opts = [];
      for (let w = 1; w <= total; w++) {
        opts.push({ value: w, label: '本周是 第 ' + w + ' 周' });
      }
      openPicker('校准当前所在周次', opts, actual, (val) => setActualWeek(val));
    });
    document.getElementById('setting-start-date').addEventListener('change', (e) => {
      if (e.target.value) {
        const snappedMon = formatLocalYMD(getMondayOfDate(parseLocalYMD(e.target.value)));
        state.settings.semesterStart = snappedMon;
        e.target.value = snappedMon;
        viewingWeek = computeActualWeek();
        saveState();
        renderSettings();
        renderTimetable();
        if (activeTab === 'today') renderToday();
        showToast('已对齐周一 (' + snappedMon + ')，当前为第 ' + viewingWeek + ' 周');
      }
    });
    document.getElementById('btn-pick-total-weeks').addEventListener('click', () => {
      const opts = [12, 16, 18, 20, 22, 24].map(n => ({ value: n, label: n + ' 周' }));
      openPicker('本学期总周数', opts, state.settings.totalWeeks, (val) => {
        state.settings.totalWeeks = parseInt(val, 10);
        saveState();
        renderSettings();
        renderTimetable();
      });
    });
    document.getElementById('btn-pick-max-periods').addEventListener('click', () => {
      const opts = [8, 10, 11, 12, 13, 14].map(n => ({ value: n, label: n + ' 节' }));
      openPicker('每日最大节数', opts, state.settings.maxPeriods, (val) => {
        state.settings.maxPeriods = parseInt(val, 10);
        saveState();
        renderSettings();
        renderTimetable();
      });
    });
    document.getElementById('btn-open-time-slots').addEventListener('click', openTimeSlotsEditor);
    document.getElementById('btn-slots-close').addEventListener('click', () => closeModal('modal-time-slots'));
    document.getElementById('btn-slots-save').addEventListener('click', () => {
      const starts = document.querySelectorAll('#time-slots-editor-list .slot-start');
      const ends = document.querySelectorAll('#time-slots-editor-list .slot-end');
      starts.forEach((el, i) => {
        if (!state.timeSlots[i]) state.timeSlots[i] = { start: '08:00', end: '08:45' };
        state.timeSlots[i].start = el.value || '08:00';
      });
      ends.forEach((el, i) => {
        if (!state.timeSlots[i]) state.timeSlots[i] = { start: '08:00', end: '08:45' };
        state.timeSlots[i].end = el.value || '08:45';
      });
      saveState();
      closeModal('modal-time-slots');
      renderTimetable();
      showToast('作息时间表已保存');
    });

    document.getElementById('toggle-weekends').addEventListener('click', () => {
      haptic('tick');
      state.settings.showWeekends = !state.settings.showWeekends;
      saveState();
      renderSettings();
      renderTimetable();
    });
    document.getElementById('toggle-inactive-courses').addEventListener('click', () => {
      haptic('tick');
      state.settings.showInactiveCourses = !state.settings.showInactiveCourses;
      saveState();
      renderSettings();
      renderTimetable();
    });
    document.getElementById('btn-pick-theme').addEventListener('click', () => {
      openPicker('选择界面主题', [
        { value: 'dark',        label: '暗夜流光 (深邃低饱和)' },
        { value: 'light',       label: '晨光浅色 (清透冷白)' },
        { value: 'mist-blue',   label: '雾霭晴蓝 (莫兰迪浅蓝)' },
        { value: 'sage-green',  label: '青岚薄荷 (莫兰迪浅绿)' },
        { value: 'sakura-mist', label: '柔雾樱粉 (莫兰迪淡粉)' },
        { value: 'warm-oat',    label: '燕麦暖砂 (低饱和米杏)' }
      ], state.settings.theme, (val) => {
        state.settings.theme = val;
        saveState();
        applyTheme();
        renderSettings();
      });
    });

    const toggleRemBtn = document.getElementById('toggle-reminder');
    if (toggleRemBtn) {
      toggleRemBtn.addEventListener('click', () => {
        haptic('tick');
        state.settings.reminderEnabled = !(state.settings.reminderEnabled !== false);
        saveState();
        renderSettings();
        if (state.settings.reminderEnabled) {
          const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
          if (plugin && typeof plugin.requestNotificationPermission === 'function') {
            plugin.requestNotificationPermission().catch(() => {});
          }
          showToast('已开启临近上课前 ' + (state.settings.reminderMinutes || 20) + ' 分钟弹窗提醒');
        } else {
          showToast('已关闭课前弹窗提醒');
        }
      });
    }

    const pickRemMinBtn = document.getElementById('btn-pick-reminder-minutes');
    if (pickRemMinBtn) {
      pickRemMinBtn.addEventListener('click', () => {
        openPicker('选择提前提醒时长', [
          { value: 10, label: '提前 10 分钟' },
          { value: 15, label: '提前 15 分钟' },
          { value: 20, label: '提前 20 分钟 (推荐)' },
          { value: 30, label: '提前 30 分钟' }
        ], state.settings.reminderMinutes || 20, (val) => {
          state.settings.reminderMinutes = parseInt(val, 10) || 20;
          saveState();
          renderSettings();
          showToast('已设为上课前 ' + state.settings.reminderMinutes + ' 分钟提醒');
        });
      });
    }

    const testRemBtn = document.getElementById('btn-test-reminder');
    if (testRemBtn) {
      testRemBtn.addEventListener('click', async () => {
        haptic('tap');
        const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
        if (plugin && typeof plugin.sendTestReminder === 'function') {
          const sample = state.courses[0] || { name: '高等数学(上)', room: '南区 教学楼 212', startPeriod: 1, endPeriod: 2 };
          const sSlot = state.timeSlots[(sample.startPeriod || 1) - 1] || { start: '08:00' };
          const eSlot = state.timeSlots[(sample.endPeriod || 2) - 1] || { end: '09:40' };
          try {
            await plugin.sendTestReminder({
              name: sample.name,
              room: sample.room || '待定教室',
              timeRange: sSlot.start + ' - ' + eSlot.end,
              minutes: state.settings.reminderMinutes || 20
            });
            showToast('已发送课前提醒弹窗，请查看手机顶部通知栏');
          } catch (_) {
            showToast('发送失败，请在系统设置中允许 ClassFlow 通知权限');
          }
        } else {
          showToast('请在安装到手机后的 App 内测试原生弹窗提醒');
        }
      });
    }

    // ===== 后台保活：忽略电池优化 =====
    function batteryPlugin() {
      return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
    }

    async function refreshBatteryOptStatus() {
      const statusEl = document.getElementById('battery-opt-status');
      const btn = document.getElementById('btn-battery-opt');
      if (!statusEl) return;
      const plugin = batteryPlugin();
      if (!plugin || typeof plugin.isIgnoringBatteryOptimizations !== 'function') {
        statusEl.textContent = '仅 Android App 内可用（网页预览无法检测）';
        if (btn) btn.style.display = 'none';
        return;
      }
      try {
        const res = await plugin.isIgnoringBatteryOptimizations();
        if (res && res.ignoring) {
          statusEl.textContent = '已加入白名单 · 后台不会被省电策略清理';
          statusEl.style.color = 'var(--accent)';
          if (btn) { btn.textContent = '已完成'; btn.disabled = true; }
        } else {
          statusEl.textContent = '未加入白名单 · 锁屏提醒可能被系统拦截';
          statusEl.style.color = '';
          if (btn) { btn.textContent = '去设置'; btn.disabled = false; }
        }
      } catch (e) {
        statusEl.textContent = '检测失败：' + (e && e.message ? e.message : e);
      }
    }

    const batteryBtn = document.getElementById('btn-battery-opt');
    if (batteryBtn) {
      batteryBtn.addEventListener('click', async () => {
        haptic('tap');
        const plugin = batteryPlugin();
        if (!plugin || typeof plugin.requestIgnoreBatteryOptimizations !== 'function') {
          showToast('请在 App 内操作');
          return;
        }
        try {
          await plugin.requestIgnoreBatteryOptimizations();
          showToast('请在系统弹窗中选「允许」');
        } catch (_) {
          showToast('打开设置失败，请手动到系统设置中关闭省电限制');
        }
      });
    }

    const batteryRefreshBtn = document.getElementById('btn-battery-refresh');
    if (batteryRefreshBtn) {
      batteryRefreshBtn.addEventListener('click', () => {
        haptic('tap');
        refreshBatteryOptStatus();
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshBatteryOptStatus();
    });
    refreshBatteryOptStatus();

    document.getElementById('btn-dedup-courses').addEventListener('click', () => {
      const before = state.courses.length;
      sanitizeCorruptedListCourses();
      const seen = new Set();
      state.courses = state.courses.filter(c => {
        const normName = String(c.name || '').replace(/\s+/g, '').toLowerCase();
        const key = [normName, c.day, c.startPeriod, c.endPeriod, (c.weeks || []).join(',')].join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const removed = before - state.courses.length;
      saveState();
      renderSettings();
      renderTimetable();
      if (activeTab === 'today') renderToday();
      haptic('tap');
      showToast(removed > 0 ? ('已清理 ' + removed + ' 条异常/重复课程') : '当前没有重复或异常课程');
    });

    document.getElementById('btn-clear-all').addEventListener('click', () => {
      if (state.courses.length === 0) { showToast('当前课表已经是空的'); return; }
      openConfirm(
        '清空全部课程？',
        '将永久删除当前课表中的全部 ' + state.courses.length + ' 门课程，建议先在「导入」页备份 JSON 或 CSV。',
        '确认清空',
        () => {
          state.courses = [];
          saveState();
          haptic('heavy');
          showToast('已清空全部课程');
          renderSettings();
          renderTimetable();
        },
        true
      );
    });

    const rowPrivacy = document.getElementById('row-privacy');
    if (rowPrivacy) rowPrivacy.addEventListener('click', () => openModal('modal-privacy'));
    const btnPrivacyClose = document.getElementById('btn-privacy-close');
    if (btnPrivacyClose) btnPrivacyClose.addEventListener('click', () => closeModal('modal-privacy'));

    // 课程卡片长按惯性拖拽（LeiBox velocity-drag 动效）：拖到其他星期/节次即可调课
    if (window.ClassFlowVelocityDrag) {
      window.ClassFlowVelocityDrag.init({
        canvas: document.getElementById('days-canvas'),
        scroller: document.querySelector('.timetable-scroll'),
        getCourse: (id) => state.courses.find(c => c.id === id) || null,
        dayLabel: (d) => DAY_NAMES[d] || ('周' + d),
        onPickup: () => haptic('heavy'),
        onSlotChange: () => haptic('tick'),
        commit: (id, day, startP, endP) => {
          const c = state.courses.find(x => x.id === id);
          if (!c) return;
          c.day = day;
          c.startPeriod = startP;
          c.endPeriod = endP;
          saveState();
          haptic('tap');
          showToast('已调整「' + c.name + '」至 ' + (DAY_NAMES[day] || ('周' + day)) + ' 第' + startP + (endP > startP ? '-' + endP : '') + '节（每周）');
          renderTimetable();
          if (activeTab === 'today') renderToday();
        }
      });
    }

    // Timetable horizontal swipe to switch prev/next week
    const ttWrap = document.querySelector('.timetable-wrap');
    if (ttWrap) {
      let touchStartX = 0;
      let touchStartY = 0;
      let trackingSwipe = false;
      ttWrap.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const x = e.touches[0].clientX;
        const w = window.innerWidth || 360;
        // Ignore system edge-back zones (< 22px from left/right screen edge)
        if (x < 22 || x > w - 22) {
          trackingSwipe = false;
          return;
        }
        touchStartX = x;
        touchStartY = e.touches[0].clientY;
        trackingSwipe = true;
      }, { passive: true });

      ttWrap.addEventListener('touchend', (e) => {
        if (!trackingSwipe || !e.changedTouches || e.changedTouches.length === 0) return;
        trackingSwipe = false;
        if (document.body.classList.contains('cf-dragging') || Date.now() < (window.__cfDragSuppressClickUntil || 0)) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) >= 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          const total = state.settings.totalWeeks || 20;
          if (dx < 0) {
            if (viewingWeek < total) {
              viewingWeek++;
              haptic('tick');
              renderTimetable();
            } else {
              showToast('已是最后一周');
            }
          } else {
            if (viewingWeek > 1) {
              viewingWeek--;
              haptic('tick');
              renderTimetable();
            } else {
              showToast('已是第 1 周');
            }
          }
        }
      }, { passive: true });
    }

    // Picker & Confirm dismiss
    document.getElementById('btn-picker-close').addEventListener('click', () => closeModal('modal-ios-picker'));
    document.getElementById('modal-ios-picker').addEventListener('click', (e) => {
      if (e.target.id === 'modal-ios-picker') closeModal('modal-ios-picker');
    });
    document.getElementById('btn-confirm-cancel').addEventListener('click', () => closeModal('modal-confirm'));
    document.getElementById('modal-confirm').addEventListener('click', (e) => {
      if (e.target.id === 'modal-confirm') closeModal('modal-confirm');
    });
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      const cb = confirmCallback;
      confirmCallback = null;
      closeModal('modal-confirm');
      if (typeof cb === 'function') cb();
    });
  }

  /* ================= INIT ================= */
  sanitizeCorruptedListCourses();
  applyTheme();
  bindEvents();
  renderTimetable();
  renderSettings();
  syncToNativeWidgetsAndReminders();
  if (state.settings.reminderEnabled !== false) {
    try {
      const p = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
      if (p && typeof p.requestNotificationPermission === 'function') {
        p.requestNotificationPermission().catch(() => {});
      }
    } catch (_) {}
  }
// ===== 小组件风格切换 =====
  function setWidgetStyleUi(style) {
    document.querySelectorAll('.widget-style-opt').forEach(function (b) {
      b.classList.toggle('active', b.dataset.style === style);
    });
  }

  async function refreshWidgetStyle() {
    var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
    if (!plugin || typeof plugin.getWidgetStyle !== 'function') return;
    try {
      var r = await plugin.getWidgetStyle();
      setWidgetStyleUi((r && r.style) || 'glass');
    } catch (_) {}
  }

  document.addEventListener('click', async function (e) {
    var btn = e.target.closest && e.target.closest('.widget-style-opt');
    if (!btn) return;
    var style = btn.dataset.style;
    setWidgetStyleUi(style);
    var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
    if (plugin && typeof plugin.setWidgetStyle === 'function') {
      try {
        await plugin.setWidgetStyle({ style: style });
        showToast('小组件风格已切换');
      } catch (err) {
        showToast('切换失败：' + (err && err.message ? err.message : err));
      }
    } else {
      showToast('网页预览不支持切换小组件');
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refreshWidgetStyle();
  });
  refreshWidgetStyle();// ===== 平台差异：iOS 隐藏 Android 专属设置 =====
  function applyPlatformVisibility() {
    var platform = (window.Capacitor && typeof window.Capacitor.getPlatform === 'function')
      ? window.Capacitor.getPlatform() : 'web';
    var isAndroid = platform === 'android';
    var start = document.getElementById('android-only-start');
    var end = document.getElementById('android-only-end');
    if (start && end) {
      var el = start.nextElementSibling;
      while (el && el !== end) {
        el.style.display = isAndroid ? '' : 'none';
        el = el.nextElementSibling;
      }
    }
    var hint = document.getElementById('ios-only-hint');
    if (hint) hint.style.display = isAndroid ? 'none' : '';
  }
  applyPlatformVisibility();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) applyPlatformVisibility();
  });
  function currentIsMiui() {
    try {
      var m = navigator.userAgent || '';
      return /miui|hyperos|xiaoqin/i.test(m);
    } catch (e) { return false; }
  }
  // 一键添加小组件（Android 8+ 的 requestPinAppWidget）
  (function bindPinWidget() {
    var btn = document.getElementById('btn-pin-widget');
    var status = document.getElementById('pin-widget-status');
    if (!btn) return;
    btn.addEventListener('click', async function () {
      var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
      if (!plugin || !plugin.requestPinWidget) {
        if (status) status.textContent = '当前环境不支持（需要 Android App）';
        return;
      }
      btn.disabled = true;
      try {
        var r = await plugin.requestPinWidget();
        if (r && r.requested) {
          if (status) status.textContent = currentIsMiui() ? '已发起添加请求（澎湃/MIUI 不弹确认框，请回桌面看看组件是否已直接放上去）' : '已发起添加请求，请在弹出的系统确认框里点「添加」';
          showToast('已发起添加请求');
        } else if (r && r.supported === false) {
          if (status) status.textContent = '这台手机不支持一键添加，请长按桌面→添加小组件→搜 ClassFlow';
          showToast('请手动添加小组件');
        } else {
          if (status) status.textContent = '系统没有响应（桌面可能不支持一键添加）';
        }
      } catch (e) {
        if (status) status.textContent = '调用失败：' + (e && e.message ? e.message : e);
      }
      btn.disabled = false;
    });
  })();

  // 小组件诊断：生成 → 复制 / 分享
  (function bindDiagWidget() {
    var btn = document.getElementById('btn-diag-widget');
    var pre = document.getElementById('diag-output');
    var acts = document.getElementById('diag-actions');
    if (!btn || !pre) return;
    var last = '';
    btn.addEventListener('click', async function () {
      var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
      if (!plugin || !plugin.collectWidgetDiagnostics) {
        pre.style.display = 'block';
        pre.textContent = '当前环境不支持（需要在 Android App 内运行）';
        return;
      }
      btn.disabled = true;
      btn.textContent = '生成中…';
      try {
        var r = await plugin.collectWidgetDiagnostics();
        last = (r && r.report) || '(空)';
        pre.style.display = 'block';
        pre.textContent = last;
        if (acts) acts.style.display = 'flex';
        btn.textContent = '重新生成';
      } catch (e) {
        pre.style.display = 'block';
        pre.textContent = '生成失败：' + (e && e.message ? e.message : e);
        btn.textContent = '生成诊断日志';
      }
      btn.disabled = false;
    });
    var copyBtn = document.getElementById('btn-diag-copy');
    if (copyBtn) copyBtn.addEventListener('click', async function () {
      if (!last) return;
      try {
        await navigator.clipboard.writeText(last);
        showToast('已复制');
      } catch (e) {
        showToast('复制失败，请长按选择文本');
      }
    });
    var shareBtn = document.getElementById('btn-diag-share');
    if (shareBtn) shareBtn.addEventListener('click', async function () {
      if (!last) return;
      var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
      try {
        await plugin.shareText({ text: last, title: '分享 ClassFlow 诊断日志' });
      } catch (e) {
        showToast('分享失败：' + (e && e.message ? e.message : e));
      }
    });
  })();
  // 关于页版本号跟随真实安装包，不再写死
  (function fillAboutVersion() {
    var el = document.getElementById('about-version');
    if (!el) return;
    var plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScheduleSync;
    if (!plugin || !plugin.getAppVersion) return;
    plugin.getAppVersion().then(function (r) {
      if (r && r.versionName) el.textContent = 'v' + r.versionName + ' · build ' + r.versionCode;
    }).catch(function () {});
  })();
  // ===== 云备份：自建 SQLite 同步服务 =====
  (function initCloudSync() {
    var CFG_KEY = 'cf_sync_cfg_v1';
    var LAST_KEY = 'cf_sync_last_v1';
    var DEFAULTS = window.SYNC_DEFAULTS || { url: '', token: '' };
    var elUrl = document.getElementById('sync-url');
    var elTok = document.getElementById('sync-token');
    var elDev = document.getElementById('sync-device');
    var elUp = document.getElementById('btn-sync-upload');
    var elDown = document.getElementById('btn-sync-download');
    var elStatus = document.getElementById('sync-status');
    if (!elUrl || !elUp) return;

    function loadCfg() {
      try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}') || {}; } catch (e) { return {}; }
    }
    function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }
    function guessDevice() {
      var ua = navigator.userAgent || '';
      var m = ua.match(/Android[^;)]*;\s*([^;)]+?)\s*(?:Build|\))/);
      return (m ? m[1] : 'Android').replace(/\s+/g, ' ').trim().slice(0, 40);
    }
    function readForm() {
      var c = loadCfg();
      return {
        url: migrateLegacyUrl((elUrl.value || c.url || DEFAULTS.url || '').trim()),
        token: (elTok.value || c.token || DEFAULTS.token || '').trim(),
        device: (elDev.value || c.device || guessDevice()).trim()
      };
    }
    var LEGACY_URL_RE = /^https?:\/\/8\.148\.83\.171(?::\d+)?/i;
    function migrateLegacyUrl(u) {
      var s = String(u || '');
      return LEGACY_URL_RE.test(s) ? s.replace(LEGACY_URL_RE, 'https://www.toyro.cn') : s;
    }
    function baseOf(url) {
      var u = String(url || '').trim().replace(/\/+$/, '');
      if (!u) return '';
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      return u;
    }
    function setStatus(text, kind) {
      if (!elStatus) return;
      elStatus.textContent = text;
      elStatus.style.color = kind === 'err' ? '#d1435b' : (kind === 'warn' ? '#c08a1e' : (kind === 'ok' ? '#2f7d5c' : ''));
    }
    function fmt(ts) {
      if (!ts) return '—';
      var d = new Date(ts * 1000);
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    function localSize() {
      var raw = localStorage.getItem(STORAGE_KEY) || '';
      return Math.round(raw.length / 1024);
    }
    function refreshHint(extra) {
      var last = localStorage.getItem(LAST_KEY) || '';
      var parts = ['本机课表约 ' + localSize() + ' KB'];
      if (last) parts.push('上次备份 ' + last);
      if (extra) parts.unshift(extra);
      setStatus(parts.join(' · '), extra ? 'ok' : '');
    }
    function syncHdrs(c) {
      var h = { 'Content-Type': 'application/json' };
      if (c.token) h['X-Sync-Token'] = c.token;
      return h;
    }
    function withTimeout(promise, ms) {
      return new Promise(function (resolve, reject) {
        var t = setTimeout(function () { reject(new Error('请求超时（' + Math.round(ms / 1000) + ' 秒）')); }, ms);
        promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
      });
    }
    function upload() {
      var c = readForm();
      var base = baseOf(c.url);
      if (!base) { setStatus('先填写同步地址', 'warn'); elUrl.focus(); return; }
      saveCfg(c);
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { setStatus('本机还没有课表数据，先导入或手动加课', 'warn'); return; }
      var payload;
      try { payload = { device: c.device, data: { state: JSON.parse(raw), savedAt: Date.now() } }; }
      catch (e) { setStatus('本机数据解析失败：' + e.message, 'err'); return; }
      setStatus('正在上传…');
      elUp.disabled = true;
      withTimeout(fetch(base + '/put/classflow', {
        method: 'PUT', headers: syncHdrs(c), body: JSON.stringify(payload)
      }), 25000).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error) || '服务端返回失败');
        saveCfg(c);
        var stamp = fmt(j.updated_at);
        localStorage.setItem(LAST_KEY, stamp);
        setStatus('已上传 · ' + stamp + ' · ' + Math.round((j.size || 0) / 1024) + ' KB', 'ok');
      }).catch(function (e) {
        setStatus('上传失败：' + (e && e.message ? e.message : e), 'err');
      }).then(function () { elUp.disabled = false; });
    }
    function download() {
      var c = readForm();
      var base = baseOf(c.url);
      if (!base) { setStatus('先填写同步地址', 'warn'); elUrl.focus(); return; }
      saveCfg(c);
      setStatus('正在读取服务器备份…');
      elDown.disabled = true;
      withTimeout(fetch(base + '/get/classflow', { headers: syncHdrs(c) }), 25000)
        .then(function (r) { return r.json().then(function (j) { return { code: r.status, j: j }; }); })
        .then(function (res) {
          var j = res.j;
          if (res.code === 404) throw new Error('服务器上还没有备份');
          if (!j || !j.ok) throw new Error((j && j.error) || ('HTTP ' + res.code));
          var state = j.data && j.data.state;
          if (!state || !state.courses) throw new Error('备份内容不完整');
          var msg = '服务器备份：' + (j.device || '未知设备') + '\n保存时间：' + fmt(j.updated_at) +
            '\n课程数：' + (state.courses ? state.courses.length : 0) +
            '\n\n用这份备份覆盖本机课表？（本机现有数据会被替换）';
          if (!window.confirm(msg)) { setStatus('已取消恢复', 'warn'); return; }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          saveCfg(c);
          var stamp = fmt(j.updated_at);
          localStorage.setItem(LAST_KEY, stamp);
          setStatus('已恢复 · ' + stamp + '，正在重新加载…', 'ok');
          setTimeout(function () { location.reload(); }, 600);
        })
        .catch(function (e) {
          setStatus('读取失败：' + (e && e.message ? e.message : e), 'err');
        })
        .then(function () { elDown.disabled = false; });
    }

    var cfg0 = loadCfg();
    elUrl.value = elUrl.value || cfg0.url || DEFAULTS.url || '';
    elTok.value = elTok.value || cfg0.token || DEFAULTS.token || '';
    elDev.value = elDev.value || cfg0.device || guessDevice();
    elUp.addEventListener('click', upload);
    elDown.addEventListener('click', download);
    refreshHint();
  })();})();
