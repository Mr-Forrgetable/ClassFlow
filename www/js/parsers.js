/* ClassFlow Parsers: CSV, HTML (ZFSoft/QZ/URP/Generic Table), and JSON Academic Portals */
(function (global) {
  'use strict';

  const COLORS = [
    'mist', 'mint', 'lavender', 'peach', 'sakura', 'ice',
    'butter', 'sage', 'coral', 'periwinkle', 'seafoam', 'lilac',
    'sky', 'amber', 'rose', 'teal'
  ];

  function hashColor(name) {
    let h = 0;
    const str = String(name || 'Course');
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    }
    return COLORS[Math.abs(h) % COLORS.length];
  }

  function expandWeeks(expr, weekTypeHint, maxWeeks) {
    const cap = maxWeeks || 24;
    const result = new Set();
    let s = String(expr || '').trim();
    if (!s) {
      for (let w = 1; w <= 16; w++) result.add(w);
      return Array.from(result);
    }

    let globalFilter = weekTypeHint || 'all'; // 'all' | 'odd' | 'even'
    if (/单周|单/.test(s) && !/双/.test(s)) globalFilter = 'odd';
    else if (/双周|双/.test(s) && !/单/.test(s)) globalFilter = 'even';

    // Normalize punctuation
    s = s.replace(/[，、；;]/g, ',').replace(/[～~—–－]/g, '-');

    const segments = s.split(',');
    for (const rawSeg of segments) {
      const seg = rawSeg.trim();
      if (!seg) continue;
      let segFilter = globalFilter;
      if (/单/.test(seg)) segFilter = 'odd';
      else if (/双/.test(seg)) segFilter = 'even';

      const rangeMatch = seg.match(/(\d+)\s*-\s*(\d+)/);
      if (rangeMatch) {
        const a = Math.max(1, parseInt(rangeMatch[1], 10));
        const b = Math.min(cap, parseInt(rangeMatch[2], 10));
        for (let w = Math.min(a, b); w <= Math.max(a, b); w++) {
          if (segFilter === 'odd' && w % 2 === 0) continue;
          if (segFilter === 'even' && w % 2 === 1) continue;
          result.add(w);
        }
      } else {
        const nums = seg.match(/\d+/g);
        if (nums) {
          for (const n of nums) {
            const w = parseInt(n, 10);
            if (w >= 1 && w <= cap) result.add(w);
          }
        }
      }
    }

    if (result.size === 0) {
      for (let w = 1; w <= 16; w++) result.add(w);
    }
    return Array.from(result).sort((a, b) => a - b);
  }

  function formatWeeksLabel(weeksArr) {
    if (!Array.isArray(weeksArr) || weeksArr.length === 0) return '1-16周';
    const sorted = Array.from(new Set(weeksArr)).sort((a, b) => a - b);
    const allOdd = sorted.length > 1 && sorted.every(w => w % 2 === 1);
    const allEven = sorted.length > 1 && sorted.every(w => w % 2 === 0);

    // Check continuous with step 1 or 2
    if (allOdd || allEven) {
      let step2 = true;
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] - sorted[i - 1] !== 2) { step2 = false; break; }
      }
      if (step2) {
        return sorted[0] + '-' + sorted[sorted.length - 1] + '周(' + (allOdd ? '单' : '双') + ')';
      }
    }

    const ranges = [];
    let start = sorted[0], prev = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === prev + 1) {
        prev = sorted[i];
      } else {
        ranges.push(start === prev ? String(start) : start + '-' + prev);
        start = prev = sorted[i];
      }
    }
    ranges.push(start === prev ? String(start) : start + '-' + prev);
    return ranges.join(',') + '周';
  }

  function parseDayOfWeek(val) {
    const s = String(val || '').trim();
    if (!s) return 0;
    const map = {
      '1': 1, '一': 1, '周一': 1, '星期一': 1, '礼拜一': 1, 'mon': 1, 'monday': 1,
      '2': 2, '二': 2, '周二': 2, '星期二': 2, '礼拜二': 2, 'tue': 2, 'tuesday': 2,
      '3': 3, '三': 3, '周三': 3, '星期三': 3, '礼拜三': 3, 'wed': 3, 'wednesday': 3,
      '4': 4, '四': 4, '周四': 4, '星期四': 4, '礼拜四': 4, 'thu': 4, 'thursday': 4,
      '5': 5, '五': 5, '周五': 5, '星期五': 5, '礼拜五': 5, 'fri': 5, 'friday': 5,
      '6': 6, '六': 6, '周六': 6, '星期六': 6, '礼拜六': 6, 'sat': 6, 'saturday': 6,
      '7': 7, '0': 7, '日': 7, '天': 7, '周日': 7, '周天': 7, '星期日': 7, '星期天': 7, 'sun': 7, 'sunday': 7
    };
    const low = s.toLowerCase();
    if (map[low]) return map[low];
    const m = s.match(/(?:星期|周|礼拜)?([一二三四五六日天1-7])/);
    if (m && map[m[1]]) return map[m[1]];
    return 0;
  }

  function parsePeriodRange(val, defaultStart, defaultEnd) {
    const s = String(val || '').trim().replace(/[～~—–－]/g, '-');
    const m = s.match(/(\d+)\s*-\s*(\d+)/);
    if (m) {
      const a = Math.max(1, parseInt(m[1], 10));
      const b = Math.max(a, parseInt(m[2], 10));
      return { start: a, end: Math.min(16, b) };
    }
    const single = s.match(/(\d+)/);
    if (single) {
      const a = Math.max(1, Math.min(16, parseInt(single[1], 10)));
      return { start: a, end: a };
    }
    return { start: defaultStart || 1, end: defaultEnd || (defaultStart || 1) };
  }

  function normalizeCourse(raw, source) {
    const name = String(raw.name || '').trim();
    if (!name) return null;
    const day = Math.max(1, Math.min(7, parseInt(raw.day, 10) || 1));
    const start = Math.max(1, Math.min(14, parseInt(raw.startPeriod, 10) || 1));
    const end = Math.max(start, Math.min(14, parseInt(raw.endPeriod, 10) || start));
    const weeks = Array.isArray(raw.weeks) && raw.weeks.length > 0
      ? Array.from(new Set(raw.weeks.map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= 24))).sort((a, b) => a - b)
      : expandWeeks(raw.weeksText || '1-16', raw.weekType);

    return {
      id: raw.id || ('c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7)),
      name: name,
      teacher: String(raw.teacher || '').trim(),
      room: String(raw.room || '').trim(),
      day: day,
      startPeriod: start,
      endPeriod: end,
      weeks: weeks,
      color: raw.color && COLORS.includes(raw.color) ? raw.color : hashColor(name),
      note: String(raw.note || '').trim(),
      source: source || raw.source || 'manual'
    };
  }

  function deduplicateCourses(list) {
    const seen = new Set();
    const out = [];
    for (const c of list) {
      if (!c) continue;
      const normName = String(c.name || '').replace(/\s+/g, '').toLowerCase();
      const weeksKey = Array.isArray(c.weeks) ? c.weeks.join(',') : '';
      const key = [normName, c.day, c.startPeriod, c.endPeriod, weeksKey].join('|');
      if (!seen.has(key)) {
        seen.add(key);
        out.push(c);
      }
    }
    return out;
  }

  /* ================= CSV PARSER ================= */
  function parseCSVRows(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const cleaned = String(text || '').replace(/^\uFEFF/, '');

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inQuotes) {
        if (ch === '"') {
          if (cleaned[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field.trim());
          field = '';
        } else if (ch === '\r') {
          if (cleaned[i + 1] === '\n') i++;
          row.push(field.trim());
          if (row.some(cell => cell !== '')) rows.push(row);
          row = [];
          field = '';
        } else if (ch === '\n') {
          row.push(field.trim());
          if (row.some(cell => cell !== '')) rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field.trim());
      if (row.some(cell => cell !== '')) rows.push(row);
    }
    return rows;
  }

  function parseCSV(text) {
    const rows = parseCSVRows(text);
    const warnings = [];
    if (rows.length === 0) {
      return { courses: [], warnings: ['CSV 文件为空'], detected: 'CSV' };
    }

    const header = rows[0].map(h => h.toLowerCase().replace(/\s+/g, ''));
    const findCol = (patterns) => header.findIndex(h => patterns.some(p => h.includes(p)));

    let idxName = findCol(['课程名', '课程名称', '课程', 'name', 'course', 'subject', 'title']);
    let idxDay = findCol(['星期', '周几', 'day', 'weekday']);
    let idxStart = findCol(['开始节', '起始节', 'start']);
    let idxEnd = findCol(['结束节', '终止节', 'end']);
    let idxPeriod = findCol(['节次', '节数', 'period', 'section', 'slot']);
    let idxRoom = findCol(['教室', '地点', '上课地点', 'room', 'location', 'place']);
    let idxTeacher = findCol(['教师', '老师', '任课', 'teacher', 'instructor']);
    let idxWeeks = findCol(['周次', '周数', '上课周', 'weeks', 'week']);
    let idxWeekType = findCol(['单双周', '周类型', 'weektype']);
    let idxNote = findCol(['备注', '说明', 'note', 'remark']);

    let startRow = 1;
    // If no header detected, assume default order: 课程名称,星期,开始节次,结束节次,教室,教师,周次,备注
    if (idxName === -1 && idxDay === -1) {
      startRow = 0;
      idxName = 0; idxDay = 1; idxStart = 2; idxEnd = 3;
      idxRoom = 4; idxTeacher = 5; idxWeeks = 6; idxNote = 7;
    }

    const courses = [];
    for (let r = startRow; r < rows.length; r++) {
      const cols = rows[r];
      const name = idxName >= 0 ? cols[idxName] : '';
      if (!name) {
        warnings.push('第 ' + (r + 1) + ' 行缺少课程名称，已跳过');
        continue;
      }
      const day = parseDayOfWeek(idxDay >= 0 ? cols[idxDay] : '');
      if (!day) {
        warnings.push('第 ' + (r + 1) + ' 行「' + name + '」星期格式无法识别，已跳过');
        continue;
      }

      let startPeriod = 1, endPeriod = 2;
      if (idxStart >= 0 && cols[idxStart]) {
        const sp = parsePeriodRange(cols[idxStart]);
        startPeriod = sp.start;
        endPeriod = (idxEnd >= 0 && cols[idxEnd]) ? parsePeriodRange(cols[idxEnd]).end : sp.end;
      } else if (idxPeriod >= 0 && cols[idxPeriod]) {
        const pr = parsePeriodRange(cols[idxPeriod]);
        startPeriod = pr.start;
        endPeriod = pr.end;
      }

      const weeksRaw = idxWeeks >= 0 ? cols[idxWeeks] : '1-16';
      const weekTypeRaw = idxWeekType >= 0 ? cols[idxWeekType] : '';
      let wt = 'all';
      if (/单|odd/i.test(weekTypeRaw)) wt = 'odd';
      else if (/双|even/i.test(weekTypeRaw)) wt = 'even';

      const c = normalizeCourse({
        name: name,
        day: day,
        startPeriod: startPeriod,
        endPeriod: Math.max(startPeriod, endPeriod),
        room: idxRoom >= 0 ? cols[idxRoom] : '',
        teacher: idxTeacher >= 0 ? cols[idxTeacher] : '',
        weeks: expandWeeks(weeksRaw, wt),
        note: idxNote >= 0 ? cols[idxNote] : ''
      }, 'csv');

      if (c) courses.push(c);
    }

    return {
      courses: deduplicateCourses(courses),
      warnings: warnings,
      detected: 'CSV 课表'
    };
  }

  /* ================= JSON / ZFSOFT API PARSER ================= */
  function parseJSONSchedule(text) {
    try {
      const data = JSON.parse(text);
      const list = Array.isArray(data)
        ? data
        : (Array.isArray(data.kbList) ? data.kbList : (Array.isArray(data.courses) ? data.courses : null));
      if (!list) return null;

      const courses = [];
      for (const item of list) {
        // New ZFSoft JSON format (kcmc, xqj, jcs, zcd, cdmc, xm)
        if (item.kcmc || item.xqj || item.jcs) {
          const pr = parsePeriodRange(item.jcs || item.jc || '1-2');
          const c = normalizeCourse({
            name: item.kcmc || item.courseName,
            day: parseDayOfWeek(item.xqj || item.xqjmc || 1),
            startPeriod: pr.start,
            endPeriod: pr.end,
            room: item.cdmc || item.jxdd || '',
            teacher: item.xm || item.jsxm || '',
            weeks: expandWeeks(item.zcd || '1-16'),
            note: item.kcxz || item.xf ? ('学分 ' + (item.xf || '')) : ''
          }, 'edu');
          if (c) courses.push(c);
        } else if (item.name) {
          const c = normalizeCourse(item, 'json');
          if (c) courses.push(c);
        }
      }
      if (courses.length > 0) {
        return { courses: deduplicateCourses(courses), warnings: [], detected: '教务 JSON / 备份数据' };
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  /* ================= HTML PARSER (ZFSoft / QZ / URP / Generic) ================= */
  function parseCellLines(lines, day, defaultStart, defaultEnd, source) {
    const cleanLines = lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (cleanLines.length === 0) return [];

    // Split multiple courses inside a single cell if separated by blank lines or repeated patterns
    const results = [];
    let current = [];

    const flush = (chunk) => {
      if (chunk.length === 0) return;
      const name = chunk[0].replace(/^[★☆●◆■\s]+/, '').replace(/[（(]?(?:必修|选修|限选|任选)[)）]?$/, '').trim();
      if (!name || /^(?:星期|周[一二三四五六日天]|节次|时间|上午|下午|晚上|第\d+节)$/.test(name)) return;

      let teacher = '';
      let room = '';
      let weeksText = '';
      let periodRange = { start: defaultStart, end: defaultEnd };

      for (let i = 1; i < chunk.length; i++) {
        let line = chunk[i];
        // Strip verbose ZFSoft list-view metadata if present
        line = line.replace(/(?:教学班(?:组成)?|考核方式|选课备注|课程学时组成|周学时|总学时|学分)[:：].*$/g, '').trim();
        if (!line) continue;

        // Handle combined line like "校区:南区 上课地点:教学楼212 教师：张老师"
        const locMatch = line.match(/(?:上课地点|教室|地点)[:：]\s*([^\s教师周次]+)/);
        if (locMatch && !room) {
          room = locMatch[1].trim();
        }
        const teaMatch = line.match(/(?:教师|老师)[:：]\s*([^\s教学班校区]+)/);
        if (teaMatch && !teacher) {
          teacher = teaMatch[1].trim();
        }
        if (locMatch || teaMatch) continue;

        // Check explicit labels
        if (/^(?:周次|周数|时间)[:：]/.test(line)) {
          weeksText = line.replace(/^(?:周次|周数|时间)[:：]\s*/, '');
          continue;
        }
        if (/^(?:教室|地点|上课地点)[:：]/.test(line)) {
          room = line.replace(/^(?:教室|地点|上课地点)[:：]\s*/, '');
          continue;
        }
        if (/^(?:教师|老师)[:：]/.test(line)) {
          teacher = line.replace(/^(?:教师|老师)[:：]\s*/, '');
          continue;
        }

        // Extract period like (1-2节) or [01-02节]
        const pMatch = line.match(/[(\[（【]?\s*(\d{1,2})\s*[-~～]\s*(\d{1,2})\s*节\s*[)\]）】]?/);
        if (pMatch) {
          periodRange = { start: parseInt(pMatch[1], 10), end: parseInt(pMatch[2], 10) };
        }

        // Extract weeks like 1-16周(单) or 1-8,10-16周
        const wMatch = line.match(/(\d+(?:\s*[-~～]\s*\d+)?(?:\s*[,，、]\s*\d+(?:\s*[-~～]\s*\d+)?)*\s*周(?:\s*[(\[（]?(?:单|双|单周|双周)[)\]）]?)?)/);
        if (wMatch) {
          weeksText = wMatch[1];
          // Sometimes teacher or room is on the same line
          const rest = line.replace(wMatch[0], '').replace(/[(\[（【]\s*\d+\s*[-~～]\s*\d+\s*节\s*[)\]）】]/, '').trim();
          if (rest && !room && /(?:楼|教|室|馆|场|区|栋|院|\d{3,4})/.test(rest)) {
            room = rest;
          } else if (rest && !teacher && rest.length <= 12) {
            teacher = rest;
          }
          continue;
        }

        // Heuristic: room vs teacher
        if (!room && /(?:楼|教|室|馆|场|区|栋|实验|机房|阶梯|综合|多媒体|[A-Za-z]\d{2,4}|\d{3,4})/.test(line)) {
          room = line;
        } else if (!teacher) {
          teacher = line.replace(/^(?:主讲|任课)?[:：]?/, '');
        } else if (!room) {
          room = line;
        }
      }

      const c = normalizeCourse({
        name: name,
        day: day,
        startPeriod: periodRange.start,
        endPeriod: Math.max(periodRange.start, periodRange.end),
        teacher: teacher,
        room: room,
        weeks: expandWeeks(weeksText || '1-16')
      }, source || 'html');
      if (c) results.push(c);
    };

    for (const line of cleanLines) {
      if (line === '---SPLIT---') {
        flush(current);
        current = [];
      } else {
        current.push(line);
      }
    }
    flush(current);
    return results;
  }

  function extractTextBlocksFromEl(el) {
    // Convert <br>, <p>, <div>, <hr> into line breaks
    const clone = el.cloneNode(true);
    clone.querySelectorAll('script, style').forEach(n => n.remove());
    clone.querySelectorAll('hr').forEach(n => n.replaceWith(document.createTextNode('\n---SPLIT---\n')));
    clone.querySelectorAll('br').forEach(n => n.replaceWith(document.createTextNode('\n')));
    clone.querySelectorAll('p, div, li').forEach(n => {
      n.prepend(document.createTextNode('\n'));
      n.append(document.createTextNode('\n'));
    });
    const raw = clone.textContent || '';
    // Double blank line often separates two courses in ZFSoft/QZ
    return raw.replace(/\n{3,}/g, '\n---SPLIT---\n').split('\n');
  }

  function parseHTML(htmlText, source) {
    const trimmed = String(htmlText || '').trim();
    if (!trimmed) {
      return { courses: [], warnings: ['HTML 内容为空'], detected: 'HTML' };
    }

    // Check if user pasted JSON directly
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const jsonRes = parseJSONSchedule(trimmed);
      if (jsonRes) return jsonRes;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'text/html');
    const courses = [];
    const warnings = [];
    let detected = '通用 HTML 课表';

    // 1. Try New ZFSoft (#kbgrid_table_0 with td id="day-period" and .timetable_con)
    // Strictly require td[id="day-period"] so list-view / detail tables below the grid are NEVER misassigned to Monday 1-2!
    const zfRoot = doc.querySelector('#kbgrid_table_0') || doc;
    const zfBlocks = Array.from(zfRoot.querySelectorAll('.timetable_con')).filter(block => {
      const td = block.closest('td');
      return !!(td && td.id && /^\d+-\d+$/.test(td.id));
    });
    if (zfBlocks.length > 0) {
      detected = '正方教务系统 (新版)';
      zfBlocks.forEach(block => {
        const td = block.closest('td');
        const parts = td.id.split('-');
        const day = parseInt(parts[0], 10);
        const start = parseInt(parts[1], 10);
        const rs = parseInt(td.getAttribute('rowspan') || '1', 10);
        const end = start + Math.max(1, rs) - 1;

        const titleEl = block.querySelector('.title, u, b, strong');
        const lines = extractTextBlocksFromEl(block);
        if (titleEl && titleEl.textContent.trim()) {
          const title = titleEl.textContent.trim();
          const filtered = lines.map(l => l.trim()).filter(l => l && l !== title);
          filtered.unshift(title);
          courses.push(...parseCellLines(filtered, day, start, end, source || 'html'));
        } else {
          courses.push(...parseCellLines(lines, day, start, end, source || 'html'));
        }
      });
      if (courses.length > 0) {
        return { courses: deduplicateCourses(courses), warnings, detected };
      }
    }

    // 2. Try QiangZhi (强智教务 .kbcontent / #kbtable)
    const qzBlocks = doc.querySelectorAll('.kbcontent, .kbcontent1');
    if (qzBlocks.length > 0) {
      detected = '强智教务系统';
      qzBlocks.forEach(block => {
        const text = (block.textContent || '').trim();
        if (!text || text.length < 2) return;
        const td = block.closest('td');
        const tr = td ? td.closest('tr') : null;
        if (!td || !tr) return;

        // Infer day from cell index within row
        const cells = Array.from(tr.children);
        const colIdx = cells.indexOf(td);
        const day = Math.max(1, Math.min(7, colIdx));

        // Infer period from row text
        const rowHeader = tr.children[0] ? tr.children[0].textContent : '';
        const pr = parsePeriodRange(rowHeader, 1, 2);

        // QZ separates multiple courses with "---------------------"
        const rawHtml = block.innerHTML.replace(/-{5,}/g, '<hr>');
        const tmp = document.createElement('div');
        tmp.innerHTML = rawHtml;
        const lines = extractTextBlocksFromEl(tmp);
        courses.push(...parseCellLines(lines, day, pr.start, pr.end, source || 'html'));
      });
      if (courses.length > 0) {
        return { courses: deduplicateCourses(courses), warnings, detected };
      }
    }

    // 3. Generic HTML <table> timetable heuristic parser (works for Old ZFSoft #Table1, URP, custom HTML tables)
    const tables = Array.from(doc.querySelectorAll('table'));
    let bestTableCourses = [];

    for (const table of tables) {
      const rows = Array.from(table.querySelectorAll('tr'));
      if (rows.length < 2) continue;

      // Find header row containing weekday names
      let headerRowIdx = -1;
      let dayColMap = {}; // colIndex -> day(1..7)

      for (let r = 0; r < Math.min(4, rows.length); r++) {
        const cells = Array.from(rows[r].children);
        const tempMap = {};
        let colCursor = 0;
        let matchedDays = 0;
        for (const cell of cells) {
          const cs = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10));
          const d = parseDayOfWeek(cell.textContent);
          if (d >= 1 && d <= 7) {
            tempMap[colCursor] = d;
            matchedDays++;
          }
          colCursor += cs;
        }
        if (matchedDays >= 5) {
          headerRowIdx = r;
          dayColMap = tempMap;
          break;
        }
      }

      if (headerRowIdx === -1) continue;

      // Walk table grid accounting for rowspan & colspan
      const occupied = {}; // "r,c" -> true
      const tableCourses = [];
      let currentPeriod = 1;

      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const cells = Array.from(rows[r].children);
        let c = 0;
        let rowPeriodStart = currentPeriod;
        let rowPeriodEnd = currentPeriod;

        // Check first cell text for period number
        const firstText = cells[0] ? cells[0].textContent.trim() : '';
        if (/\d/.test(firstText) && !parseDayOfWeek(firstText)) {
          const pr = parsePeriodRange(firstText, currentPeriod, currentPeriod);
          rowPeriodStart = pr.start;
          rowPeriodEnd = pr.end;
        }

        for (const cell of cells) {
          while (occupied[r + ',' + c]) c++;
          const rs = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10));
          const cs = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10));
          for (let dr = 0; dr < rs; dr++) {
            for (let dc = 0; dc < cs; dc++) {
              occupied[(r + dr) + ',' + (c + dc)] = true;
            }
          }

          const day = dayColMap[c];
          if (day) {
            const text = (cell.textContent || '').replace(/\u00a0/g, ' ').trim();
            if (text.length >= 2) {
              const endP = Math.max(rowPeriodEnd, rowPeriodStart + rs - 1);
              const lines = extractTextBlocksFromEl(cell);
              tableCourses.push(...parseCellLines(lines, day, rowPeriodStart, endP, source || 'html'));
            }
          }
          c += cs;
        }
        currentPeriod = Math.max(currentPeriod + 1, rowPeriodEnd + 1);
      }

      if (tableCourses.length > bestTableCourses.length) {
        bestTableCourses = tableCourses;
      }
    }

    if (bestTableCourses.length > 0) {
      return { courses: deduplicateCourses(bestTableCourses), warnings, detected };
    }

    warnings.push('未能从该 HTML 中识别出标准课表表格，请确认页面包含完整的周课表内容');
    return { courses: [], warnings, detected: '未识别' };
  }

  /* ================= EXPORTERS (CSV / JSON / ICS) ================= */
  function toCSV(courses) {
    const dayNames = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const esc = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const header = ['课程名称', '星期', '开始节次', '结束节次', '教室', '教师', '周次', '备注'];
    const lines = [header.join(',')];
    for (const c of courses) {
      lines.push([
        esc(c.name),
        esc(dayNames[c.day] || c.day),
        c.startPeriod,
        c.endPeriod,
        esc(c.room),
        esc(c.teacher),
        esc(formatWeeksLabel(c.weeks)),
        esc(c.note)
      ].join(','));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  function toICS(courses, semesterStartISO, timeSlots) {
    const startBase = new Date((semesterStartISO || '2026-09-07') + 'T00:00:00');
    // Adjust to Monday of that week
    const dow = startBase.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    startBase.setDate(startBase.getDate() + diffToMon);

    const pad = (n) => String(n).padStart(2, '0');
    const fmtDT = (d, hm) => {
      const parts = String(hm || '08:00').split(':');
      return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate())
        + 'T' + pad(parts[0] || 8) + pad(parts[1] || 0) + '00';
    };
    const escICS = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ClassFlow//Timetable//CN',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:ClassFlow 课程表'
    ];

    for (const c of courses) {
      const sSlot = timeSlots[(c.startPeriod || 1) - 1] || { start: '08:00', end: '08:45' };
      const eSlot = timeSlots[(c.endPeriod || c.startPeriod || 1) - 1] || sSlot;
      for (const w of (c.weeks || [])) {
        const dt = new Date(startBase.getTime());
        dt.setDate(dt.getDate() + (w - 1) * 7 + (c.day - 1));
        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + c.id + '-w' + w + '@classflow.app');
        lines.push('DTSTART:' + fmtDT(dt, sSlot.start));
        lines.push('DTEND:' + fmtDT(dt, eSlot.end));
        lines.push('SUMMARY:' + escICS(c.name));
        if (c.room) lines.push('LOCATION:' + escICS(c.room));
        const desc = [c.teacher ? ('教师: ' + c.teacher) : '', '第' + w + '周', c.note || ''].filter(Boolean).join(' | ');
        if (desc) lines.push('DESCRIPTION:' + escICS(desc));
        lines.push('END:VEVENT');
      }
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  /* ================= SAMPLE DATA ================= */
  const SAMPLE_CSV = [
    '课程名称,星期,开始节次,结束节次,教室,教师,周次,备注',
    '高等数学(上),周一,1,2,理教 204,陈明远,1-16周,期中测验第8周',
    '数据结构与算法,周一,5,6,信息楼 B301,林清禾,1-16周,需带笔记本',
    '大学物理,周二,3,4,物理楼 108,周景行,1-16周(单),实验课另行通知',
    '计算机组成原理,周三,1,2,信息楼 A205,王致远,1-14周,',
    '英语听说进阶,周四,5,6,外语楼 402,Sarah Li,2-16周(双),口语展示',
    '操作系统实验,周五,3,4,实验中心 503,赵云帆,3-15周,提交实验报告'
  ].join('\n');

  const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>示例教务课表</title></head>
<body>
<table id="Table1" border="1">
  <tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th><th>星期六</th><th>星期日</th></tr>
  <tr>
    <td>1-2节</td>
    <td>人工智能导论<br>1-16周<br>张书恒<br>新工科楼 302</td>
    <td></td>
    <td>概率论与数理统计<br>1-16周<br>李婉清<br>理教 105</td>
    <td></td>
    <td>软件工程实践<br>1-12周<br>吴思远<br>信息楼 C401</td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td>3-4节</td>
    <td></td>
    <td>机器学习基础<br>1-16周(单)<br>张书恒<br>新工科楼 208</td>
    <td></td>
    <td>数据库系统概论<br>1-16周<br>刘正阳<br>信息楼 A102</td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td>5-6节</td>
    <td>现代设计美学<br>2-14周(双)<br>苏曼<br>人文楼 201</td>
    <td></td>
    <td>体育(羽毛球)<br>1-16周<br>高健<br>综合体育馆 2号场</td>
    <td></td>
    <td></td>
    <td></td>
    <td></td>
  </tr>
</table>
</body></html>`;

  global.ClassFlowParsers = {
    COLORS: COLORS,
    hashColor: hashColor,
    expandWeeks: expandWeeks,
    formatWeeksLabel: formatWeeksLabel,
    parseDayOfWeek: parseDayOfWeek,
    parseCSV: parseCSV,
    parseHTML: parseHTML,
    parseJSONSchedule: parseJSONSchedule,
    toCSV: toCSV,
    toICS: toICS,
    SAMPLE_CSV: SAMPLE_CSV,
    SAMPLE_HTML: SAMPLE_HTML
  };
})(window);
