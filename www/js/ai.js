/* ClassFlow AI 助手 —— 与 PodHours / SpinVault 同一套：原生走 NDJSON，页面只负责拼事实与渲染 */
(function () {
  'use strict';

  var DEFAULT_AI = {
    baseUrl: 'https://www.toyro.cn/t/YOUR_ACCESS_TOKEN',
    model: 'qwen3.5:9b',
    maxTokens: 420,
    firstTokenTimeoutMs: 45000,
    totalTimeoutMs: 150000,
    engine: 'local',
    cloudBaseUrl: 'https://api.deepseek.com',
    cloudModel: 'deepseek-chat'
  };
var LEGACY_RE = /^(?:https?:\/\/8\.148\.83\.171(?::\d+)?|http:\/\/(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|localhost)(?::\d+)?)(?:\/.*)?$/i;
  var STORAGE_KEY = 'classflow_ai_config_v1';
  var SYS_PROMPT = [
    '你是 ClassFlow 的课程表助理。规则：',
    '1) 只能使用 <facts> 里的数据回答，禁止编造课程名、时间、地点、老师；',
    '2) 数字必须与 facts 一致，可以把分钟换算成小时；',
    '3) 先给一句结论，再给 2-3 条具体建议，每条不超过 25 字，中文口语；',
    '4) facts 与问题无关时正常聊天，不要硬扯课程；',
    '5) 不要输出 JSON，不要暴露思考过程。'
  ].join('\n');

  var aiConfig = loadConfig();
  var activeRequestId = null;
  var messages = [];
  var listenerBound = false;
  var warmupAt = 0;

  function loadConfig() {
    var cfg = Object.assign({}, DEFAULT_AI);
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          if (saved.baseUrl) cfg.baseUrl = saved.baseUrl;
          if (saved.model) cfg.model = saved.model;
          if (saved.engine === 'cloud' || saved.engine === 'local') cfg.engine = saved.engine;
          if (saved.cloudBaseUrl) cfg.cloudBaseUrl = saved.cloudBaseUrl;
          if (saved.cloudModel) cfg.cloudModel = saved.cloudModel;
        }
      }
    } catch (_) {}
    if (LEGACY_RE.test(cfg.baseUrl)) {
      cfg.baseUrl = DEFAULT_AI.baseUrl;
      saveConfig(cfg);
    }
    return cfg;
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      engine: cfg.engine,
      cloudBaseUrl: cfg.cloudBaseUrl,
      cloudModel: cfg.cloudModel
    }));
    } catch (_) {}
  }

  function plugin() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AiChat) || null;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* ---------- 事实聚合：只把算好的结论喂给模型 ---------- */

  function loadCfState() {
    try {
      var raw = localStorage.getItem('classflow_state_v1');
      if (!raw) return { courses: [], timeSlots: [], settings: {} };
      var st = JSON.parse(raw) || {};
      if (!Array.isArray(st.courses)) st.courses = [];
      if (!Array.isArray(st.timeSlots)) st.timeSlots = [];
      if (!st.settings) st.settings = {};
      return st;
    } catch (e) {
      return { courses: [], timeSlots: [], settings: {} };
    }
  }

  function parseLocalYMD(s) {
    var p = String(s || '').split('-');
    if (p.length < 3) return new Date();
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  }

  function mondayOf(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var dow = x.getDay();
    x.setDate(x.getDate() + (dow === 0 ? -6 : 1 - dow));
    return x;
  }

  function computeWeekFromState(st) {
    var settings = (st && st.settings) || {};
    var startMon = mondayOf(parseLocalYMD(settings.semesterStart));
    var todayMon = mondayOf(new Date());
    var diffDays = Math.round((todayMon.getTime() - startMon.getTime()) / 86400000);
    var w = Math.floor(diffDays / 7) + 1;
    var total = settings.totalWeeks || 20;
    return Math.max(1, Math.min(total, w));
  }

  function buildFacts(question) {
    var st = loadCfState();
    var courses = Array.isArray(st.courses) ? st.courses : [];
    var slots = Array.isArray(st.timeSlots) ? st.timeSlots : [];
    var week = computeWeekFromState(st);
    var now = new Date();
    var dow = now.getDay() === 0 ? 7 : now.getDay();

    function slotTime(p) {
      var s = slots[p - 1];
      if (!s) return { start: '--:--', end: '--:--' };
      return { start: s.start || '--:--', end: s.end || '--:--' };
    }

    function inWeek(c) {
      var weeks = c.weeks;
      if (!Array.isArray(weeks) || weeks.length === 0) return true;
      return weeks.indexOf(week) >= 0;
    }

    function collect(day) {
      return courses.filter(function (c) {
        return inWeek(c) && Number(c.day) === day;
      }).sort(function (a, b) { return a.startPeriod - b.startPeriod; })
        .map(function (c) {
          var t = slotTime(c.startPeriod);
          return {
            name: c.name || '',
            teacher: c.teacher || '',
            room: c.room || '',
            start: t.start,
            end: t.end,
            periods: c.startPeriod + '-' + c.endPeriod
          };
        });
    }

    var today = collect(dow);
    var tomorrowDow = dow === 7 ? 1 : dow + 1;
    var tomorrow = collect(tomorrowDow);

    var byDay = [1, 2, 3, 4, 5, 6, 7].map(function (d) {
      return { day: d, count: collect(d).length };
    });
    var busiest = byDay.slice().sort(function (a, b) { return b.count - a.count; })[0] || { day: 1, count: 0 };
    var freeDays = byDay.filter(function (x) { return x.count === 0; }).map(function (x) { return x.day; });

    var names = {};
    collect(1).concat(collect(2), collect(3), collect(4), collect(5), collect(6), collect(7)).forEach(function (c) {
      if (c.name) names[c.name] = (names[c.name] || 0) + 1;
    });

    return {
      termName: (st.settings && st.settings.termName) || '',
      week: week,
      today: todayKey(now),
      weekday: dow,
      nowTime: pad(now.getHours()) + ':' + pad(now.getMinutes()),
      totalCourses: courses.length,
      todayCourses: today,
      tomorrowCourses: tomorrow,
      busiestDay: busiest,
      freeDays: freeDays,
      courseNames: Object.keys(names),
      reminderMinutes: (st.settings && st.settings.reminderMinutes) || 20,
      question: question
    };
  }

  function routeIntent(q) {
    var s = (q || '').toLowerCase();
    if (/今天|今日/.test(s) && /课|上什么/.test(s)) return 'today';
    if (/明天|明日/.test(s)) return 'tomorrow';
    if (/这周|本周|一周|周课表|整体/.test(s)) return 'week';
    if (/空|没课|空闲|哪几天/.test(s)) return 'free';
    if (/几点|什么时候|时间/.test(s)) return 'time';
    if (/提醒/.test(s)) return 'reminder';
    return 'chat';
  }

  function localAnswer(intent, facts) {
    function fmt(list) {
      if (!list.length) return '没有课';
      return list.map(function (c) { return c.start + ' ' + c.name + (c.room ? '（' + c.room + '）' : ''); }).join('；');
    }
    if (intent === 'today') return '今天（周' + '一二三四五六日'[facts.weekday - 1] + '）共 ' + facts.todayCourses.length + ' 节课：' + fmt(facts.todayCourses);
    if (intent === 'tomorrow') return '明天共 ' + facts.tomorrowCourses.length + ' 节课：' + fmt(facts.tomorrowCourses);
    if (intent === 'week') return '本周（第 ' + facts.week + ' 周）共 ' + facts.totalCourses + ' 门课，最忙的是周' + '一二三四五六日'[facts.busiestDay.day - 1] + '（' + facts.busiestDay.count + ' 节）';
    if (intent === 'free') return facts.freeDays.length ? ('没课的日子：周' + facts.freeDays.map(function (d) { return '一二三四五六日'[d - 1]; }).join('、')) : '这周每天都有课';
    if (intent === 'time') return facts.todayCourses.length ? ('今天第一节 ' + facts.todayCourses[0].start + '，最后一节 ' + facts.todayCourses[facts.todayCourses.length - 1].end + ' 结束') : '今天没课';
    if (intent === 'reminder') return '课前 ' + facts.reminderMinutes + ' 分钟提醒，可在设置里调整';
    return '';
  }

  /* ---------- 渲染 ---------- */

  function el(id) { return document.getElementById(id); }

  function ensureUi() {
    if (el('cf-ai-fab')) return;
    var fab = document.createElement('button');
    fab.id = 'cf-ai-fab';
    fab.setAttribute('aria-label', 'AI 助手');
    fab.innerHTML = '<span style="font-size:15px;font-weight:800;letter-spacing:.5px;line-height:1;">AI</span>';
    fab.className = 'cf-ai-fab';
    fab.addEventListener('click', openAi);
    document.body.appendChild(fab);
    makeFabDraggable(fab);

    var wrap = document.createElement('div');
    wrap.id = 'modal-ai';
    wrap.className = 'modal-backdrop';
    wrap.style.cssText = 'display:none;z-index:80;';
    wrap.innerHTML = [
      '<div class="sheet-panel cf-ai-sheet">',
      '  <div class="sheet-handle"></div>',
      '  <div class="cf-ai-head">',
      '    <div class="cf-ai-title">AI 课程助理</div>',
      '    <span class="cf-ai-model" id="cf-ai-model-tag"></span>',
      '    <button id="cf-ai-gear" class="cf-ai-icon" aria-label="AI 设置">⚙</button>',
      '    <button id="cf-ai-close" class="cf-ai-icon" aria-label="关闭">✕</button>',
      '  </div>',
      '  <div id="cf-ai-body" class="cf-ai-body"></div>',
      '  <div id="cf-ai-chips" class="cf-ai-chips"></div>',
      '  <div class="cf-ai-inputrow">',
      '    <input id="cf-ai-input" class="cf-ai-input" placeholder="问问你的课表…" />',
      '    <button id="cf-ai-send" class="cf-ai-send">提问</button>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(wrap);

    el('cf-ai-close').addEventListener('click', closeAi);
    el('cf-ai-gear').addEventListener('click', openSettingsPage);
    mountSettings();
    el('cf-ai-send').addEventListener('click', submit);
    el('cf-ai-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
    });

    ['今天几节课？', '明天几点开始？', '这周哪天空？', '课前提醒怎么改？'].forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'cf-ai-chip';
      b.textContent = t;
      b.addEventListener('click', function () { el('cf-ai-input').value = t; submit(); });
      el('cf-ai-chips').appendChild(b);
    });

    bindStreamListener();


  }

  /* ---------- AI 设置：挂在「设置」页里 ---------- */

  var SETTINGS_HTML = [
    '<div class="setting-row">',
    '  <div>',
    '    <div class="setting-label">引擎</div>',
    '    <div class="setting-hint">本地模型需要一台开着的电脑，云端需要一个自己的 API Key</div>',
    '  </div>',
    '</div>',
    '<div class="cf-ai-row" style="margin-bottom:10px;">',
    '  <button id="cf-ai-engine-local" class="cf-ai-btn">本地 Ollama</button>',
    '  <button id="cf-ai-engine-cloud" class="cf-ai-btn">云端 API</button>',
    '</div>',
    '<div id="cf-ai-local-group">',
    '  <div class="cf-ai-label">Ollama 服务地址</div>',
    '  <input id="cf-ai-base" class="cf-ai-field" placeholder="https://…/t/&lt;令牌&gt;" />',
    '  <div class="cf-ai-label">模型名</div>',
    '  <input id="cf-ai-model" class="cf-ai-field" placeholder="qwen3.5:9b" />',
    '</div>',
    '<div id="cf-ai-cloud-group" hidden>',
    '  <div class="cf-ai-label">接口地址（OpenAI 兼容，一般到 /v1）</div>',
    '  <input id="cf-ai-cloud-base" class="cf-ai-field" placeholder="https://api.deepseek.com" />',
    '  <div class="cf-ai-label">模型名</div>',
    '  <input id="cf-ai-cloud-model" class="cf-ai-field" placeholder="deepseek-chat" />',
    '  <div class="cf-ai-label">API Key（加密存在本机，不会出现在网页里）</div>',
    '  <input id="cf-ai-cloud-key" class="cf-ai-field" type="password" autocomplete="off" placeholder="sk-…" />',
    '  <div class="cf-ai-row" style="margin-top:8px;">',
    '    <button id="cf-ai-key-save" class="cf-ai-btn">保存 Key</button>',
    '    <button id="cf-ai-key-clear" class="cf-ai-btn">清除 Key</button>',
    '  </div>',
    '  <div id="cf-ai-key-state" class="cf-ai-testresult"></div>',
    '</div>',
    '<div class="cf-ai-row" style="margin-top:10px;">',
    '  <button id="cf-ai-test" class="cf-ai-btn">测试连接</button>',
    '  <button id="cf-ai-save" class="cf-ai-btn primary">保存</button>',
    '</div>',
    '<div id="cf-ai-test-result" class="cf-ai-testresult"></div>'
  ].join('');

  function mountSettings() {
    var host = el('ai-settings-mount');
    if (!host || host.dataset.built === '1') return;
    host.dataset.built = '1';
    host.innerHTML = SETTINGS_HTML;

    el('cf-ai-base').value = aiConfig.baseUrl;
    el('cf-ai-model').value = aiConfig.model;
    el('cf-ai-cloud-base').value = aiConfig.cloudBaseUrl;
    el('cf-ai-cloud-model').value = aiConfig.cloudModel;
    setEngine(aiConfig.engine, true);
    refreshKeyState();

    el('cf-ai-engine-local').addEventListener('click', function () { setEngine('local'); });
    el('cf-ai-engine-cloud').addEventListener('click', function () { setEngine('cloud'); refreshKeyState(); });
    el('cf-ai-key-save').addEventListener('click', function () {
      var p = plugin();
      if (!p || typeof p.saveCloudApiKey !== 'function') { setKeyState('网页预览模式无法保存'); return; }
      var val = (el('cf-ai-cloud-key').value || '').trim();
      if (!val) { setKeyState('请输入 API Key'); return; }
      setKeyState('保存中…');
      p.saveCloudApiKey({ apiKey: val }).then(function (r) {
        el('cf-ai-cloud-key').value = '';
        setKeyState(r && r.hasKey ? '已保存：' + (r.masked || '') : '已清除');
      }).catch(function (e) { setKeyState('保存失败：' + (e && e.message ? e.message : e)); });
    });
    el('cf-ai-key-clear').addEventListener('click', function () {
      var p = plugin();
      if (!p || typeof p.saveCloudApiKey !== 'function') return;
      p.saveCloudApiKey({ apiKey: '' }).then(function () {
        setKeyState('已清除本机 Key');
      }).catch(function (e) { setKeyState('清除失败：' + (e && e.message ? e.message : e)); });
    });
    el('cf-ai-save').addEventListener('click', function () {
      if (aiConfig.engine === 'cloud') {
        var cb = (el('cf-ai-cloud-base').value || '').trim().replace(/\/+$/, '');
        var cm = (el('cf-ai-cloud-model').value || '').trim();
        if (!cb) { setTestResult('接口地址不能为空'); return; }
        aiConfig.cloudBaseUrl = cb;
        aiConfig.cloudModel = cm || DEFAULT_AI.cloudModel;
      } else {
        var base = (el('cf-ai-base').value || '').trim().replace(/\/+$/, '');
        var model = (el('cf-ai-model').value || '').trim();
        if (!base) { setTestResult('地址不能为空'); return; }
        aiConfig.baseUrl = base;
        aiConfig.model = model || DEFAULT_AI.model;
      }
      saveConfig(aiConfig);
      syncModelTag();
      setTestResult('已保存');
    });
    el('cf-ai-test').addEventListener('click', function () {
      var isCloud = aiConfig.engine === 'cloud';
      var base = isCloud
        ? (el('cf-ai-cloud-base').value || '').trim().replace(/\/+$/, '')
        : (el('cf-ai-base').value || '').trim().replace(/\/+$/, '');
      if (!base) { setTestResult('地址不能为空'); return; }
      var p = plugin();
      if (!p) { setTestResult('网页预览模式无法测试'); return; }
      setTestResult('测试中…');
      var payload = { baseUrl: base, engine: isCloud ? 'cloud' : 'local' };
      var typedKey = (el('cf-ai-cloud-key').value || '').trim();
      if (isCloud && typedKey) payload.apiKey = typedKey;
      p.testAiConnection(payload).then(function (r) {
        if (r && r.ok) setTestResult('已连通（' + (r.elapsedMs || 0) + ' ms，' + (r.modelCount || 0) + ' 个模型）');
        else setTestResult('连接失败：' + ((r && (r.error || ('HTTP ' + r.status))) || '未知错误'));
      }).catch(function (e) { setTestResult('连接失败：' + (e && e.message ? e.message : e)); });
    });
  }

  /** 从 AI 弹窗跳到「设置」页的 AI 卡片 */
  function openSettingsPage() {
    closeAi();
    var tabBtn = document.querySelector('.tab-btn[data-tab="settings"]');
    if (tabBtn) tabBtn.click();
    setTimeout(function () {
      mountSettings();
      var card = el('ai-settings-card');
      if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 260);
  }

  /* ---------- 悬浮按钮拖动 ---------- */

  var FAB_POS_KEY = 'classflow_ai_fab_pos';

  function makeFabDraggable(fab) {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(FAB_POS_KEY) || 'null'); } catch (_) {}
    if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
      applyFabPos(fab, saved.left, saved.top);
    }

    var dragging = false;
    var moved = false;
    var startX = 0, startY = 0, baseLeft = 0, baseTop = 0;

    fab.addEventListener('pointerdown', function (e) {
      var r = fab.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      baseLeft = r.left;
      baseTop = r.top;
      try { fab.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });

    fab.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (!moved) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        moved = true;
        fab.classList.add('dragging');
      }
      applyFabPos(fab, baseLeft + dx, baseTop + dy);
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      fab.classList.remove('dragging');
      if (!moved) { openAi(); return; }
      // 吸附到最近的一侧
      var r = fab.getBoundingClientRect();
      var w = window.innerWidth;
      var left = r.left + r.width / 2 < w / 2 ? 12 : w - r.width - 12;
      var top = Math.min(Math.max(72, r.top), window.innerHeight - r.height - 96);
      applyFabPos(fab, left, top, true);
    }
    fab.addEventListener('pointerup', endDrag);
    fab.addEventListener('pointercancel', function () { dragging = false; fab.classList.remove('dragging'); });

    /* 触摸兜底：个别 WebView 对 pointermove 支持不稳，这里用 touch 事件再走一遍 */
    var pointerActive = false;
    fab.addEventListener('pointerdown', function () { pointerActive = true; });

    fab.addEventListener('touchstart', function (e) {
      if (pointerActive) return;
      var t0 = e.touches[0];
      var r = fab.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = t0.clientX;
      startY = t0.clientY;
      baseLeft = r.left;
      baseTop = r.top;
    }, { passive: true });

    fab.addEventListener('touchmove', function (e) {
      if (!dragging || pointerActive) return;
      var t0 = e.touches[0];
      var dx = t0.clientX - startX;
      var dy = t0.clientY - startY;
      if (!moved) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        moved = true;
        fab.classList.add('dragging');
      }
      e.preventDefault();
      applyFabPos(fab, baseLeft + dx, baseTop + dy);
    }, { passive: false });

    fab.addEventListener('touchend', function () {
      if (!dragging || pointerActive) return;
      dragging = false;
      fab.classList.remove('dragging');
      if (!moved) { openAi(); return; }
      var r = fab.getBoundingClientRect();
      var w = window.innerWidth;
      var left = r.left + r.width / 2 < w / 2 ? 12 : w - r.width - 12;
      var top = Math.min(Math.max(72, r.top), window.innerHeight - r.height - 96);
      applyFabPos(fab, left, top, true);
    });
  }

  function applyFabPos(fab, left, top, persist) {
    var w = window.innerWidth;
    var h = window.innerHeight;
    var size = fab.offsetWidth || 52;
    left = Math.min(Math.max(8, left), w - size - 8);
    top = Math.min(Math.max(64, top), h - size - 88);
    fab.style.left = left + 'px';
    fab.style.top = top + 'px';
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
    if (persist) {
      try { localStorage.setItem(FAB_POS_KEY, JSON.stringify({ left: left, top: top })); } catch (_) {}
    }
  }

  function setTestResult(text) {
    var box = el('cf-ai-test-result');
    if (box) box.textContent = text;
  }

  function setEngine(engine, silent) {
    aiConfig.engine = (engine === 'cloud') ? 'cloud' : 'local';
    if (!silent) saveConfig(aiConfig);
    var l = el('cf-ai-engine-local');
    var c = el('cf-ai-engine-cloud');
    if (l) l.className = 'cf-ai-btn' + (aiConfig.engine === 'local' ? ' primary' : '');
    if (c) c.className = 'cf-ai-btn' + (aiConfig.engine === 'cloud' ? ' primary' : '');
    var lg = el('cf-ai-local-group');
    var cg = el('cf-ai-cloud-group');
    if (lg) lg.hidden = aiConfig.engine !== 'local';
    if (cg) cg.hidden = aiConfig.engine !== 'cloud';
    syncModelTag();
  }

  function setKeyState(text) {
    var box = el('cf-ai-key-state');
    if (box) box.textContent = text;
  }

  function refreshKeyState() {
    var p = plugin();
    if (!p || typeof p.getCloudApiKeyState !== 'function') { setKeyState(''); return; }
    p.getCloudApiKeyState().then(function (r) {
      if (r && r.hasKey) setKeyState('本机已保存：' + (r.masked || ''));
      else setKeyState('尚未保存 API Key');
    }).catch(function () { setKeyState(''); });
  }

  function syncModelTag() {
    var tag = el('cf-ai-model-tag');
    if (tag) tag.textContent = aiConfig.engine === 'cloud' ? aiConfig.cloudModel : aiConfig.model;
  }

  function bindStreamListener() {
    if (listenerBound) return;
    var p = plugin();
    if (!p || typeof p.addListener !== 'function') return;
    listenerBound = true;
    p.addListener('aiStream', function (ev) {
      if (!ev || ev.requestId !== activeRequestId) return;
      if (ev.type === 'delta') appendDelta(ev.delta);
      else if (ev.type === 'done') finishStream(ev.text || '');
      else if (ev.type === 'error') finishStream(null, ev.error || '出错了');
      else if (ev.type === 'aborted') finishStream(null, '已停止');
    });
  }

  /* ---------- 消息渲染 ---------- */

  function bubble(role, text) {
    var card = document.createElement('div');
    card.className = 'cf-ai-msg ' + (role === 'user' ? 'user' : (role === 'ai' ? 'ai' : 'sys'));
    card.textContent = text;
    var body = el('cf-ai-body');
    body.appendChild(card);
    body.scrollTop = body.scrollHeight;
    return card;
  }

  var currentCard = null;
  var currentText = '';

  function appendDelta(delta) {
    if (!currentCard) { currentCard = bubble('ai', ''); currentText = ''; }
    currentText += delta || '';
    currentCard.textContent = currentText;
    el('cf-ai-body').scrollTop = el('cf-ai-body').scrollHeight;
  }

  function finishStream(fullText, error) {
    if (fullText && currentCard) {
      currentText = fullText;
      currentCard.textContent = fullText;
    }
    if (error) {
      var card = currentCard || bubble('ai', '');
      card.textContent = (currentText ? currentText + '\n\n' : '') + '⚠️ ' + error;
    }
    currentCard = null;
    currentText = '';
    activeRequestId = null;
    setSending(false);
  }

  function setSending(sending) {
    var btn = el('cf-ai-send');
    if (!btn) return;
    btn.textContent = sending ? '停止' : '提问';
  }

  /* ---------- 主流程 ---------- */

  function openAi() {
    try {
      ensureUi();
      var m = el('modal-ai');
      m.style.display = 'flex';
      m.style.opacity = '1';
      m.style.pointerEvents = 'auto';
      m.classList.add('open');
      var fab = el('cf-ai-fab'); if (fab) fab.classList.add('hidden');
      syncModelTag();
      if (!el('cf-ai-body').children.length) {
        bubble('ai', '我是课程助理，可以问：今天几节课、明天几点开始、这周哪天空、课前提醒怎么改。');
      }
      warmupIfNeeded();
    } catch (e) {
      var msg = 'AI 打开失败：' + (e && e.message ? e.message : e);
      try { if (typeof showToast === 'function') showToast(msg); } catch (_) {}
      console.warn(msg, e);
    }
  }

  function closeAi() {
    var m = el('modal-ai');
    m.classList.remove('open');
    m.style.display = 'none';
    var fab = el('cf-ai-fab'); if (fab) fab.classList.remove('hidden');
  }

  function warmupIfNeeded() {
    var p = plugin();
    if (!p || typeof p.warmupAi !== 'function') return;
    if (aiConfig.engine !== 'local') return;
    var now = Date.now();
    if (now - warmupAt < 5 * 60 * 1000) return;
    warmupAt = now;
    p.warmupAi({ baseUrl: aiConfig.baseUrl, model: aiConfig.model }).catch(function () {});
  }

  function submit() {
    var input = el('cf-ai-input');
    var q = (input.value || '').trim();
    if (!q) return;
    input.value = '';

    if (activeRequestId) {
      var p0 = plugin();
      if (p0 && typeof p0.abortAiChat === 'function') p0.abortAiChat({ requestId: activeRequestId });
      finishStream(null, '已停止');
      return;
    }

    bubble('user', q);
    var facts = buildFacts(q);
    var intent = routeIntent(q);
    var quick = localAnswer(intent, facts);
    if (quick) bubble('ai', quick);

    messages.push({ role: 'user', content: '<facts>' + JSON.stringify(facts) + '</facts>\n' + q });
    if (messages.length > 6) messages = messages.slice(messages.length - 6);

    var p = plugin();
    if (!p) {
      bubble('ai', '⚠️ 网页预览模式无法调用模型，请在 Android 客户端里使用。');
      return;
    }

    activeRequestId = 'cf-' + Date.now();
    currentCard = null;
    currentText = '';
    setSending(true);

    var payload = [{ role: 'system', content: SYS_PROMPT }].concat(messages);
    p.streamAiChat({
      requestId: activeRequestId,
      engine: aiConfig.engine,
      baseUrl: aiConfig.engine === 'cloud' ? aiConfig.cloudBaseUrl : aiConfig.baseUrl,
      model: aiConfig.engine === 'cloud' ? aiConfig.cloudModel : aiConfig.model,
      messagesJson: JSON.stringify(payload),
      maxTokens: aiConfig.maxTokens,
      firstTokenTimeoutMs: aiConfig.firstTokenTimeoutMs,
      totalTimeoutMs: aiConfig.totalTimeoutMs,
      connectTimeoutMs: 5000
    }).then(function (r) {
      if (r && r.ok && r.model) {
        var aiText = currentText;
        messages.push({ role: 'assistant', content: aiText || '' });
      } else if (r && !r.ok && r.error) {
        finishStream(null, r.error);
      }
    }).catch(function (e) {
      finishStream(null, e && e.message ? e.message : String(e));
    });
  }

  window.ClassFlowAi = { open: openAi, close: closeAi, facts: buildFacts };

  document.addEventListener('DOMContentLoaded', function () {
    if (el('cf-ai-fab')) return;
    try { ensureUi(); } catch (e) { console.warn('AI UI init failed', e); }
  });
})();
