/* ClassFlow AI 助手 —— 与 PodHours / SpinVault 同一套：原生走 NDJSON，页面只负责拼事实与渲染 */
(function () {
  'use strict';

  var DEFAULT_AI = {
    baseUrl: 'https://ai.example.com:8443/t/YOUR_ACCESS_TOKEN',
    model: 'qwen3.5:9b',
    maxTokens: 420,
    firstTokenTimeoutMs: 45000,
    totalTimeoutMs: 150000
  };
  var LEGACY_RE = /^http:\/\/(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|localhost)(:\d+)?(\/.*)?$/i;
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ baseUrl: cfg.baseUrl, model: cfg.model }));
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
    fab.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.2"/></svg>';
    fab.style.cssText = 'position:fixed;right:18px;bottom:calc(150px + env(safe-area-inset-bottom,0px));width:52px;height:52px;border-radius:50%;border:none;z-index:9999;pointer-events:auto;display:flex;align-items:center;justify-content:center;color:#fff;background:linear-gradient(135deg,#4f8cff,#8b5cf6);box-shadow:0 8px 22px rgba(79,140,255,.42);';
    fab.addEventListener('click', openAi);
    document.body.appendChild(fab);

    var wrap = document.createElement('div');
    wrap.id = 'modal-ai';
    wrap.className = 'modal-backdrop';
    wrap.style.cssText = 'display:none;z-index:80;';
    wrap.innerHTML = [
      '<div class="dialog-card" style="width:100%;max-width:520px;max-height:86vh;display:flex;flex-direction:column;padding:0;overflow:hidden;">',
      '  <div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.08);">',
      '    <div style="flex:1;font-size:16px;font-weight:700;">AI 课程助理</div>',
      '    <span id="cf-ai-model-tag" style="font-size:11px;opacity:.65;"></span>',
      '    <button id="cf-ai-gear" class="icon-btn" style="width:32px;height:32px;" aria-label="AI 设置">⚙</button>',
      '    <button id="cf-ai-close" class="icon-btn" style="width:32px;height:32px;" aria-label="关闭">✕</button>',
      '  </div>',
      '  <div id="cf-ai-settings" style="display:none;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08);font-size:12px;">',
      '    <div style="opacity:.7;margin-bottom:6px;">Ollama 服务地址</div>',
      '    <input id="cf-ai-base" style="width:100%;padding:9px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;font-size:12px;" />',
      '    <div style="opacity:.7;margin:10px 0 6px;">模型名</div>',
      '    <input id="cf-ai-model" style="width:100%;padding:9px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;font-size:12px;" />',
      '    <div style="display:flex;gap:8px;margin-top:12px;">',
      '      <button id="cf-ai-test" class="btn btn-secondary" style="flex:1;height:36px;font-size:12px;">测试连接</button>',
      '      <button id="cf-ai-save" class="btn btn-primary" style="flex:1;height:36px;font-size:12px;">保存</button>',
      '    </div>',
      '    <div id="cf-ai-test-result" style="margin-top:8px;font-size:11px;opacity:.75;"></div>',
      '  </div>',
      '  <div id="cf-ai-body" style="flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px;"></div>',
      '  <div id="cf-ai-chips" style="display:flex;gap:8px;overflow-x:auto;padding:0 16px 8px;"></div>',
      '  <div style="display:flex;gap:8px;padding:10px 16px calc(14px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.08);">',
      '    <input id="cf-ai-input" placeholder="问课表：今天几节课？明天几点开始？" style="flex:1;padding:11px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;font-size:13px;" />',
      '    <button id="cf-ai-send" class="btn btn-primary" style="width:74px;height:42px;font-size:13px;">提问</button>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(wrap);

    el('cf-ai-close').addEventListener('click', closeAi);
    el('cf-ai-gear').addEventListener('click', function () {
      var box = el('cf-ai-settings');
      box.style.display = box.style.display === 'none' ? 'block' : 'none';
      if (box.style.display === 'block') {
        el('cf-ai-base').value = aiConfig.baseUrl;
        el('cf-ai-model').value = aiConfig.model;
      }
    });
    el('cf-ai-save').addEventListener('click', function () {
      var base = (el('cf-ai-base').value || '').trim().replace(/\/+$/, '');
      var model = (el('cf-ai-model').value || '').trim();
      if (!base) { setTestResult('地址不能为空'); return; }
      aiConfig.baseUrl = base;
      aiConfig.model = model || DEFAULT_AI.model;
      saveConfig(aiConfig);
      syncModelTag();
      setTestResult('已保存');
    });
    el('cf-ai-test').addEventListener('click', function () {
      var base = (el('cf-ai-base').value || '').trim().replace(/\/+$/, '');
      if (!base) { setTestResult('地址不能为空'); return; }
      var p = plugin();
      if (!p) { setTestResult('网页预览模式无法测试'); return; }
      setTestResult('测试中…');
      p.testAiConnection({ baseUrl: base }).then(function (r) {
        if (r && r.ok) setTestResult('已连通（' + (r.elapsedMs || 0) + ' ms，' + (r.modelCount || 0) + ' 个模型）');
        else setTestResult('连接失败：' + ((r && (r.error || ('HTTP ' + r.status))) || '未知错误'));
      }).catch(function (e) { setTestResult('连接失败：' + (e && e.message ? e.message : e)); });
    });
    el('cf-ai-send').addEventListener('click', submit);
    el('cf-ai-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
    });

    ['今天几节课？', '明天几点开始？', '这周哪天空？', '课前提醒怎么改？'].forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'pill-btn';
      b.style.cssText = 'flex:0 0 auto;font-size:12px;height:30px;padding:0 12px;';
      b.textContent = t;
      b.addEventListener('click', function () { el('cf-ai-input').value = t; submit(); });
      el('cf-ai-chips').appendChild(b);
    });

    bindStreamListener();

    // 兜底：自定义滚动容器可能拦截 click，这里在捕获阶段直接接管
    function hitFab(e) {
      var n = e.target;
      while (n && n !== document.body) {
        if (n.id === 'cf-ai-fab') return true;
        n = n.parentNode;
      }
      return false;
    }
    document.addEventListener('pointerdown', function (e) { if (hitFab(e)) { e.preventDefault(); openAi(); } }, true);
    document.addEventListener('touchstart', function (e) { if (hitFab(e)) { e.preventDefault(); openAi(); } }, { capture: true, passive: false });
  }

  function setTestResult(text) {
    var box = el('cf-ai-test-result');
    if (box) box.textContent = text;
  }

  function syncModelTag() {
    var tag = el('cf-ai-model-tag');
    if (tag) tag.textContent = aiConfig.model;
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
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;' + (role === 'user' ? 'justify-content:flex-end;' : 'justify-content:flex-start;');
    var card = document.createElement('div');
    card.style.cssText = 'max-width:86%;padding:10px 12px;border-radius:14px;font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word;' +
      (role === 'user'
        ? 'background:linear-gradient(135deg,#4f8cff,#8b5cf6);color:#fff;border-bottom-right-radius:4px;'
        : 'background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08);border-bottom-left-radius:4px;');
    card.textContent = text;
    row.appendChild(card);
    el('cf-ai-body').appendChild(row);
    el('cf-ai-body').scrollTop = el('cf-ai-body').scrollHeight;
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
  }

  function warmupIfNeeded() {
    var p = plugin();
    if (!p || typeof p.warmupAi !== 'function') return;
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
      bubble('ai', '⚠️ 网页预览模式无法调用本机模型，请在 Android 客户端里使用。');
      return;
    }

    activeRequestId = 'cf-' + Date.now();
    currentCard = null;
    currentText = '';
    setSending(true);

    var payload = [{ role: 'system', content: SYS_PROMPT }].concat(messages);
    p.streamAiChat({
      requestId: activeRequestId,
      baseUrl: aiConfig.baseUrl,
      model: aiConfig.model,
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
