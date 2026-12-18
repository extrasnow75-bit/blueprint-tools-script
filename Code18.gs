// ============================================================
// Blueprint Tools — Code18.gs
// Project Project Setup Assistant: Dashboard details from the Multi-Semester List
// Finds this course's row in the eCampus Multi-Semester List and offers to
// fill the top of the Dashboard tab from it: First taught, Cycle (with the
// cycle's dates from the Course Design & Development Schedule calendar),
// Course Length, Project Type, Faculty Developer and IDC.
// ------------------------------------------------------------
// Last updated on 2026-12-17 at 15:04 MST
// ------------------------------------------------------------
//
// UI: section 5 of Sidebar10.html (Project Setup Assistant). Spec: HANDOFF.md
// section 11.
//
// CONTRACT. Same as Project Setup Assistant: nothing is written until the user has
// previewed and pressed Apply. Apply re-reads the list and the Dashboard and
// writes only the lines the user ticked. A line that already holds something
// different is offered unticked, so nothing is overwritten silently.
//
// THE LIST. One tab per DEVELOPMENT semester ("Spring 2026"). Column C holds
// "DEPT NUM-Faculty name" (the header over it is the tab's own name); every
// other column is found by its header text, never by letter. The list holds
// faculty names, so nothing from it is logged or stored.
//
// PEOPLE CHIPS. A person chip needs an email address.
//   • IDC: the person running the script, if their name matches the row's
//     "Assigned IDC" (a first name, sometimes with a last initial). Their
//     email comes from DriveApp (the Drive scope is already granted;
//     Session.getActiveUser().getEmail() would need an extra scope).
//   • Faculty Developer: matched by name against the people the blueprint and
//     its folder are shared with. No match → the name goes in as plain text.
//
// GAS FLAT NAMESPACE. Every name here ends in 18 (or 18_). Reuses, does NOT
// redefine:
//   CDD_CALENDAR_ID_17, CAL_WINDOW_DAYS_17, DAY_MS_17,
//   buildCycleInstances17, fmt17                  (Code17.gs)
//   chipCopyStyle_                                (Code16.gs)
//
// SCOPES. Uses only scopes already in appsscript.json: spreadsheets (read the
// list), calendar.readonly (cycle dates), drive (who is running it, who the
// blueprint is shared with), documents + the Docs advanced service (write
// chips).
// ============================================================

var BP_VER_Code18 = '2026-12-17 15:04';  // keep equal to "Last updated on" above; Code14.gs reads it

// The live Multi-Semester List. Only Boise State accounts can open it; anyone
// else is asked for a link to a copy they can open (remembered per user).
// TESTING: points at a test copy of the list. Put the live ID back after testing. Live list ID: 1vlDDuro4pwPk0JDLXQmMH3sVCT2JmYKKTKhjYeDP05A
var MSL_SHEET_ID_18   = '1-K_MrN-6aiPsYQf4Fmf2Wc_06qXandWFCJZlVDnfD2s';
var MSL_USER_PROP_18  = 'bp.msl.sheetId';
var MSL_TAB_RE_18     = /^\s*(spring|summer|fall)\s+(\d{4})\s*$/i;
var MSL_SEASON_ORDER_18 = { spring: 1, summer: 2, fall: 3 };

// Columns found by header (spaces and case ignored). Column C is the key.
var MSL_KEY_COL_18 = 3;
var MSL_HEADERS_18 = {
  title:   'coursetitle',
  type:    'projecttype',
  status:  'status',
  start:   'projectstartdate',
  taught:  'firsttaught',
  idc:     'assignedidc'
};

// The Dashboard lines this step can fill, matched at the start of a paragraph.
// Only spaces after the colon, never \s: an empty line ends in its newline.
var DASH_LINES_18 = [
  { key: 'firstTaught', label: 'First taught',      kind: 'text',     re: /^\s*first\s+taught\s*:[ \t\u00a0]*/i },
  { key: 'cycle',       label: 'Cycle',             kind: 'text',     re: /^\s*(?:design\s+)?cycle\s*:[ \t\u00a0]*/i },
  { key: 'length',      label: 'Course Length',     kind: 'dropdown', re: /^\s*course\s+length\s*:[ \t\u00a0]*/i },
  { key: 'projectType', label: 'Project Type',      kind: 'dropdown', re: /^\s*project\s+type\s*:[ \t\u00a0]*/i },
  { key: 'faculty',     label: 'Faculty Developer', kind: 'people',   re: /^\s*faculty\s+developers?\s*:[ \t\u00a0]*/i },
  { key: 'idc',         label: 'IDC',               kind: 'people',   re: /^\s*idc\s*:[ \t\u00a0]*/i }
];

// The template's "type @ to add a person" placeholder after a team label.
var PERSON_PLACEHOLDER_18 = '';
// Stand-in character for a chip while reading a paragraph's text.
var CHIP_CHAR_18 = '￼';


// ── SIDEBAR API ──────────────────────────────────────────────

/**
 * Preview. Finds the course in the list and proposes each Dashboard line for
 * every matching row (usually one; a deferred course can be in two tabs).
 *
 * @param {{dept:string, number:string, sheetUrl?:string}} req
 * @returns {Object} {ok, message, needLink, listName, rows:[{key, label, warn,
 *   fields:[{key,label,kind,current,proposed,status,note}]}], pick}
 */
function getDashboardDetails18(req) {
  req = req || {};
  var out = { ok: false, message: '', needLink: false, listName: '', rows: [], pick: '' };
  if (req.sheetUrl) {
    var pasted = mslIdFromUrl18_(req.sheetUrl);
    if (!pasted) { out.needLink = true; out.message = 'That doesn’t look like a Google Sheets link.'; return out; }
    PropertiesService.getUserProperties().setProperty(MSL_USER_PROP_18, pasted);
  }
  var dept = String(req.dept || '').trim(), number = String(req.number || '').trim();
  if (!dept || !number) { out.message = 'Fill in the Dept and Course number in section 1 first.'; return out; }

  var list = openMsl18_();
  if (!list.ss) { out.needLink = true; out.message = list.message; return out; }
  out.listName = list.ss.getName();

  var cands = findMslRows18_(list.ss, dept, number);
  if (!cands.length) {
    out.message = 'No row for ' + dept.toUpperCase() + ' ' + number.toUpperCase() +
      ' in the Multi-Semester List’s semester tabs. Nothing on the Dashboard will change.';
    return out;
  }

  var ctx = detailsContext18_();
  out.rows = cands.map(function (c) {
    return { key: c.key, label: c.label, warn: c.warn,
             fields: proposeFields18_(c, ctx).map(publicField18_) };
  });
  out.pick = cands[0].key;
  out.ok = true;
  if (ctx.dashError) out.message = ctx.dashError;
  return out;
}

/**
 * Apply. Re-reads the list and the Dashboard, then writes the ticked lines.
 * @param {{dept, number, rowKey, fields:string[]}} req
 * @returns {{report: Array<{ok:boolean, text:string}>}}
 */
function applyDashboardDetails18(req) {
  req = req || {};
  var report = [];
  var want = {};
  (req.fields || []).forEach(function (k) { want[k] = true; });
  if (!Object.keys(want).length) return { report: report };

  var list = openMsl18_();
  if (!list.ss) return { report: [{ ok: false, text: 'Dashboard details: ' + list.message }] };
  var cands = findMslRows18_(list.ss, req.dept, req.number);
  var cand = cands.filter(function (c) { return c.key === req.rowKey; })[0];
  if (!cand) return { report: [{ ok: false, text: 'Dashboard details: the chosen row is no longer in the Multi-Semester List. Preview again.' }] };

  var ctx = detailsContext18_();
  if (!ctx.dash) return { report: [{ ok: false, text: 'Dashboard details: ' + (ctx.dashError || 'could not read the Dashboard tab.') }] };

  var edits = [];
  proposeFields18_(cand, ctx).forEach(function (f) {
    if (!want[f.key]) return;
    if (f.status !== 'add' && f.status !== 'replace') {
      report.push({ ok: false, text: 'Dashboard › ' + f.label + ': skipped. ' + (f.note || 'Nothing to write.') });
      return;
    }
    edits.push(f);
  });
  if (!edits.length) return { report: report };

  var res = writeDashboard18_(ctx.dash, edits);
  edits.forEach(function (f) {
    report.push({ ok: true, text: 'Dashboard › ' + f.label + ': filled in.' });
  });
  if (res.note) report.push({ ok: false, text: res.note });
  return { report: report };
}


// ── THE LIST ─────────────────────────────────────────────────

/** Opens the list the user last pasted, else the live list. */
function openMsl18_() {
  var saved = PropertiesService.getUserProperties().getProperty(MSL_USER_PROP_18);
  var ids = saved && saved !== MSL_SHEET_ID_18 ? [saved, MSL_SHEET_ID_18] : [MSL_SHEET_ID_18];
  for (var i = 0; i < ids.length; i++) {
    try { return { ss: SpreadsheetApp.openById(ids[i]) }; } catch (e) { /* try the next one */ }
  }
  return { ss: null, message: 'I couldn’t open the Multi-Semester List from this Google account. ' +
    'Open the sidebar from your Boise State account, or paste a link to a copy of the list you can open.' };
}

function mslIdFromUrl18_(url) {
  var m = String(url || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/) ||
          String(url || '').trim().match(/^([a-zA-Z0-9_-]{30,})$/);
  return m ? m[1] : '';
}

/**
 * Every row in the semester tabs whose column C names this course. Reads
 * column C alone first, then only the matching rows, so a 900-row tab costs
 * three calls rather than a 30,000-cell read.
 */
function findMslRows18_(ss, dept, number) {
  var out = [];
  ss.getSheets().forEach(function (sh) {
    var tm = MSL_TAB_RE_18.exec(sh.getName());
    if (!tm) return;
    var last = sh.getLastRow(), lastCol = sh.getLastColumn();
    if (last < 2) return;
    var head = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    var col = {};
    head.forEach(function (h, i) {
      var k = String(h || '').toLowerCase().replace(/\s+/g, '');
      Object.keys(MSL_HEADERS_18).forEach(function (f) { if (k === MSL_HEADERS_18[f] && !col[f]) col[f] = i; });
    });
    var keys = sh.getRange(2, MSL_KEY_COL_18, last - 1, 1).getValues();
    for (var r = 0; r < keys.length; r++) {
      var parsed = parseMslKey18(keys[r][0]);
      if (!parsed || !mslKeyMatches18(parsed, dept, number)) continue;
      var rowNum = r + 2;
      var vals = sh.getRange(rowNum, 1, 1, lastCol).getDisplayValues()[0];
      var get = function (f) { return col[f] === undefined ? '' : String(vals[col[f]] || '').trim(); };
      var struck = false;
      try { struck = sh.getRange(rowNum, MSL_KEY_COL_18).getTextStyle().isStrikethrough(); } catch (e) { /* unknown */ }
      var c = {
        key: sh.getName() + '!' + rowNum,
        tab: sh.getName(), season: cap18_(tm[1]), year: +tm[2], row: rowNum,
        code: parsed.code, faculty: parsed.faculty,
        title: get('title'), type: get('type'), status: get('status'),
        start: get('start'), taught: get('taught'), idc: get('idc'),
        struck: struck
      };
      var warn = [];
      if (struck) warn.push('crossed out in the list');
      if (/defer|withdr|cancel/i.test(c.status + ' ' + c.type)) warn.push('listed as ' + (c.status || c.type));
      c.warn = warn.join('; ');
      c.label = c.tab + ' · ' + (c.start || 'no cycle') + ' · ' + String(keys[r][0]).trim();
      out.push(c);
    }
  });
  // Best guess first: rows not crossed out or deferred, newest semester first.
  out.sort(function (a, b) {
    if (!!a.warn !== !!b.warn) return a.warn ? 1 : -1;
    if (a.year !== b.year) return b.year - a.year;
    return MSL_SEASON_ORDER_18[b.season.toLowerCase()] - MSL_SEASON_ORDER_18[a.season.toLowerCase()];
  });
  return out;
}


// ── CONTEXT: Dashboard, calendar, people ─────────────────────

function detailsContext18_() {
  var doc = DocumentApp.getActiveDocument();
  var ctx = { docId: doc.getId(), tz: Session.getScriptTimeZone(), dash: null, dashError: '',
              instances: null, calError: '', runner: null, shared: null };
  try { ctx.dash = readDashboard18_(ctx.docId); }
  catch (e) { ctx.dashError = 'Could not read the Dashboard tab: ' + (e && e.message || e); }
  if (ctx.dash === null && !ctx.dashError) ctx.dashError = 'No Dashboard tab was found in this blueprint.';
  return ctx;
}

/** Cycle instances from the CDD calendar, read once per call. */
function cycleInstances18_(ctx) {
  if (ctx.instances) return ctx.instances;
  ctx.instances = [];
  try {
    var cal = CalendarApp.getCalendarById(CDD_CALENDAR_ID_17);
    if (!cal) { ctx.calError = 'The Course Design & Development Schedule calendar isn’t in your Google Calendar, so no dates were added.'; return ctx.instances; }
    var now = new Date();
    var from = new Date(now.getTime() - CAL_WINDOW_DAYS_17 * DAY_MS_17);
    var to   = new Date(now.getTime() + CAL_WINDOW_DAYS_17 * DAY_MS_17);
    var events = cal.getEvents(from, to).map(function (ev) {
      return { title: ev.getTitle(), start: ev.getStartTime(),
               end: ev.isAllDayEvent() ? new Date(ev.getEndTime().getTime() - DAY_MS_17) : ev.getEndTime() };
    });
    ctx.instances = buildCycleInstances17(events);
  } catch (e) {
    ctx.calError = 'Could not read the Course Design & Development Schedule calendar, so no dates were added.';
  }
  return ctx.instances;
}

/** The person running the script: {name, email}. */
function runner18_(ctx) {
  if (ctx.runner) return ctx.runner;
  ctx.runner = { name: '', email: '' };
  try {
    var u = DriveApp.getRootFolder().getOwner();
    ctx.runner = { name: u.getName() || '', email: u.getEmail() || '' };
  } catch (e) { /* stays blank */ }
  return ctx.runner;
}

/** People the blueprint and its folder are shared with: [{name, email}]. */
function sharedPeople18_(ctx) {
  if (ctx.shared) return ctx.shared;
  var seen = {}, out = [];
  var add = function (users) {
    (users || []).forEach(function (u) {
      try {
        var email = u.getEmail();
        if (!email || seen[email]) return;
        seen[email] = true;
        out.push({ name: u.getName() || '', email: email });
      } catch (e) { /* skip */ }
    });
  };
  try {
    var f = DriveApp.getFileById(ctx.docId);
    add(f.getEditors()); add(f.getViewers());
    var parents = f.getParents();
    if (parents.hasNext()) { var p = parents.next(); add(p.getEditors()); add(p.getViewers()); }
  } catch (e) { /* sharing unreadable: names go in as text */ }
  ctx.shared = out;
  return out;
}


// ── PROPOSALS ────────────────────────────────────────────────

/**
 * One proposal per Dashboard line for list row `c`.
 * status: 'add' (line empty, will fill) | 'replace' (line holds something
 * else; offered unticked) | 'same' | 'none' (nothing to write; see note).
 */
function proposeFields18_(c, ctx) {
  var dash = ctx.dash;
  return DASH_LINES_18.map(function (spec) {
    var f = { key: spec.key, label: spec.label, kind: spec.kind, current: '', proposed: '',
              status: 'none', note: '', value: null, line: null };
    var line = dash && dash.lines[spec.key];
    if (!line) { f.note = 'No “' + spec.label + ':” line on the Dashboard.'; return f; }
    f.line = line;
    f.current = line.current;

    if (spec.key === 'firstTaught') {
      if (c.taught && !/^n\/?a$/i.test(c.taught)) f.value = f.proposed = c.taught;
      else f.note = 'The list has no term in its “First taught” column.';
    } else if (spec.key === 'cycle') {
      var cy = cycleText18(c.season, c.year, c.start);
      if (!cy.text) { f.note = 'The list’s “Project Start Date” column (“' + c.start + '”) doesn’t name a cycle.'; }
      else {
        var dates = cy.cycle ? cycleDates18_(ctx, c.season, cy.cycle, c.year) : '';
        f.value = f.proposed = cy.text + (dates ? ', ' + dates : '');
        if (!dates) f.note = ctx.calError || ('The calendar doesn’t show ' + c.season + ' Cycle ' + cy.cycle + ' ' + c.year + ' yet, so no dates were added.');
      }
    } else if (spec.key === 'length' || spec.key === 'projectType') {
      if (!line.dropdown) { f.note = 'The “' + spec.label + ':” line has no dropdown.'; return finish18_(f); }
      var src = spec.key === 'length' ? weeksFromTaught18(c.taught) : c.type;
      var opt = spec.key === 'length'
        ? matchLengthOption18(line.dropdown.options, src)
        : matchTypeOption18(line.dropdown.options, src);
      if (opt) { f.value = opt; f.proposed = opt.displayValue; }
      else if (src) f.note = 'The list says “' + (spec.key === 'length' ? c.taught : src) + '”, which isn’t one of the dropdown’s choices. Left as it is.';
      else f.note = 'The list doesn’t say.';
    } else if (spec.key === 'faculty') {
      if (!c.faculty.length) { f.note = 'The list row has no faculty name.'; return finish18_(f); }
      var people = sharedPeople18_(ctx);
      f.value = c.faculty.map(function (n) {
        var hit = matchPerson18(n, people);
        return hit ? { name: hit.name || n, email: hit.email } : { name: n, email: '' };
      });
      f.proposed = f.value.map(function (p) { return p.name + (p.email ? ' (person chip)' : ' (text)'); }).join(', ');
      if (f.value.some(function (p) { return !p.email; })) {
        f.note = 'Names shown as “(text)” aren’t shared on this blueprint or its folder, so no email was found. They go in as plain text; swap in a person chip later.';
      }
    } else if (spec.key === 'idc') {
      var me = runner18_(ctx);
      if (!c.idc) { f.note = 'The list row has no Assigned IDC.'; return finish18_(f); }
      if (!me.email) { f.note = 'Couldn’t tell who is running this tool.'; return finish18_(f); }
      f.value = [{ name: me.name || me.email, email: me.email }];
      f.proposed = (me.name || me.email) + ' (person chip)';
      if (!idcMatches18(me.name, c.idc)) {
        f.mismatch = true;
        f.note = 'The list says the IDC is ' + c.idc + ', and you are ' + (me.name || me.email) + '. Tick this only if you are the IDC.';
      }
    }
    return finish18_(f);
  });
}

function finish18_(f) {
  if (f.value === null) { f.status = 'none'; return f; }
  var cur = String(f.current || '').trim();
  if (!cur || cur === '--') f.status = f.mismatch ? 'replace' : 'add';
  else if (cur.toLowerCase() === String(f.proposed).replace(/ \((?:person chip|text)\)/g, '').toLowerCase()) f.status = 'same';
  else f.status = 'replace';
  return f;
}

function publicField18_(f) {
  return { key: f.key, label: f.label, kind: f.kind, current: f.current, proposed: f.proposed,
           status: f.status, note: f.note };
}

function cycleDates18_(ctx, season, cycle, year) {
  var inst = cycleInstances18_(ctx).filter(function (i) {
    return i.term === season && i.cycle === cycle && i.hasWeek1 && i.start.getFullYear() === year;
  })[0];
  if (!inst) return '';
  return fmt17(inst.start, ctx.tz) + ' – ' + fmt17(inst.end, ctx.tz) + ', ' +
         Utilities.formatDate(inst.end, ctx.tz, 'yyyy');
}


// ── PURE HELPERS (no Google services; tested outside Apps Script) ──

function cap18_(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }

/**
 * "CORE 400/500-Jane Doe" → {code:'CORE 400/500', dept:'CORE',
 * nums:['400','500'], faculty:['Jane Doe']}. Handles "NURS-DNP 506-…", "UX/UX-PRO 300-…",
 * "AMI 490/490L-…" and several faculty joined by "&", "and" or ",".
 */
function parseMslKey18(text) {
  var s = String(text || '').trim();
  // An optional cross-listing in brackets after the numbers is skipped:
  // "ECE 497/597(414/514)-…".
  var m = s.match(/^([A-Za-z]+(?:[-\/][A-Za-z]+)*)\s*(\d{3}[A-Za-z]?(?:\s*\/\s*\d{3}[A-Za-z]?)*)\s*(?:\([^)]*\))?\s*(?:-\s*(.*))?$/);
  if (!m) return null;
  var nums = m[2].split('/').map(function (x) { return x.trim().toUpperCase(); });
  var faculty = String(m[3] || '').split(/\s*(?:&|,|\band\b|\/)\s*/i)
    .map(function (x) { return x.replace(/\(.*?\)?$/, '').trim(); })
    .filter(function (x) { return x && /[A-Za-z]/.test(x); });
  return { code: m[1].toUpperCase() + ' ' + nums.join('/'), dept: m[1].toUpperCase(), nums: nums, faculty: faculty };
}

function mslKeyMatches18(parsed, dept, number) {
  var d = String(dept || '').toUpperCase().replace(/[^A-Z]/g, '');
  var n = String(number || '').toUpperCase().replace(/\s+/g, '');
  // "NURS-DNP" also matches a Dept typed as "NURS"; "UX/UX-PRO" matches
  // "UX" or "UX-PRO".
  var alts = [parsed.dept].concat(parsed.dept.split('/'), parsed.dept.split(/[-\/]/))
    .map(function (x) { return x.replace(/[^A-Z]/g, ''); });
  if (!d || !n || alts.indexOf(d) === -1) return false;
  return parsed.nums.some(function (x) { return x === n || x.replace(/\D/g, '') === n.replace(/\D/g, ''); });
}

/** "Spring", 2026, "Cycle 1" → {text:'Spring Cycle 1 (2026)', cycle:1}. */
function cycleText18(season, year, start) {
  var m = String(start || '').match(/cycle\s*#?\s*(\d+)/i);
  if (!m) return { text: '', cycle: 0 };
  return { text: season + ' Cycle ' + (+m[1]) + ' (' + year + ')', cycle: +m[1] };
}

/** "SU26 7W2" → 7, "FA26 15wks" → 15, "SU26 10w" → 10, "n/a" → 0. */
function weeksFromTaught18(taught) {
  var m = String(taught || '').match(/(\d+(?:\.\d+)?)\s*w/i);
  return m ? +m[1] : 0;
}

function matchLengthOption18(options, weeks) {
  if (!weeks) return null;
  return (options || []).filter(function (o) {
    var m = String(o.displayValue || '').match(/(\d+(?:\.\d+)?)\s*weeks?/i);
    return m && +m[1] === weeks;
  })[0] || null;
}

/** "Program Crse Redesign" matches the "Program Course Redesign" choice. */
function matchTypeOption18(options, type) {
  var norm = function (s) { return String(s || '').toLowerCase().replace(/\bcrse\b/g, 'course').replace(/[^a-z]/g, ''); };
  var t = norm(type);
  if (!t) return null;
  return (options || []).filter(function (o) { return norm(o.displayValue) === t; })[0] || null;
}

/** "Greg" or "John R" (first name, optional last initial) against a full name. */
function idcMatches18(fullName, assigned) {
  var n = String(fullName || '').toLowerCase().trim().split(/\s+/);
  var a = String(assigned || '').toLowerCase().replace(/\./g, '').trim().split(/\s+/);
  if (!n[0] || !a[0] || n[0] !== a[0]) return false;
  if (a[1]) { var last = n[n.length - 1] || ''; return n.length > 1 && last.charAt(0) === a[1].charAt(0); }
  return true;
}

/** A list name against shared people: same first and last name. */
function matchPerson18(name, people) {
  var t = String(name || '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').trim().split(/\s+/);
  if (t.length < 2) return null;
  var first = t[0], last = t[t.length - 1];
  var hits = (people || []).filter(function (p) {
    var q = String(p.name || '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').trim().split(/\s+/);
    return q.length >= 2 && q[0] === first && q[q.length - 1] === last;
  });
  return hits.length === 1 ? hits[0] : null;
}


// ── READING AND WRITING THE DASHBOARD (Docs advanced service) ─

/**
 * Finds the Dashboard lines through the Docs API, which (unlike DocumentApp)
 * can see dropdown and person chips. Returns null when there is no Dashboard.
 * lines[key] = {valueStart, valueEnd, current, dropdown?:{index, defId, style, options}}
 */
function readDashboard18_(docId) {
  var d = Docs.Documents.get(docId, { includeTabsContent: true });
  var tab = null;
  var visit = function (tabs) {
    (tabs || []).forEach(function (t) {
      if (!tab && /dashboard/i.test((t.tabProperties || {}).title || '')) tab = t;
      visit(t.childTabs);
    });
  };
  visit(d.tabs);
  if (!tab) return null;
  var dt = tab.documentTab || {};
  var defs = dt.dropdownDefinitions || {};
  var out = { docId: docId, tabId: tab.tabProperties.tabId, lines: {} };

  var walk = function (content) {
    (content || []).forEach(function (el) {
      if (el.paragraph) readDashParagraph18_(el.paragraph, defs, out.lines);
      else if (el.table) (el.table.tableRows || []).forEach(function (r) {
        (r.tableCells || []).forEach(function (c) { walk(c.content); });
      });
    });
  };
  walk((dt.body || {}).content);
  return out;
}

function readDashParagraph18_(para, defs, lines) {
  var els = para.elements || [];
  if (!els.length) return;
  var base = els[0].startIndex || 0, text = '', chips = [];
  els.forEach(function (e) {
    if (e.textRun) { text += e.textRun.content || ''; return; }
    var len = (e.endIndex || 0) - (e.startIndex || 0);
    chips.push({ at: e.startIndex, el: e });
    text += new Array(len + 1).join(CHIP_CHAR_18);
  });
  DASH_LINES_18.forEach(function (spec) {
    if (lines[spec.key]) return;   // first match wins
    var m = spec.re.exec(text);
    if (!m) return;
    var vs = base + m[0].length;
    var ve = base + text.replace(/\n$/, '').length;
    var line = { valueStart: vs, valueEnd: ve, current: '', dropdown: null };
    var parts = [];
    var plain = text.slice(m[0].length).replace(/\n$/, '');
    var buf = '';
    for (var i = 0; i < plain.length; i++) {
      var ch = plain.charAt(i);
      if (ch === CHIP_CHAR_18) {
        if (buf.trim()) parts.push(buf.trim()); buf = '';
        var chip = chips.filter(function (x) { return x.at === vs + i; })[0];
        if (!chip) continue;
        var e = chip.el;
        if (e.dropdown) {
          var p = e.dropdown.dropdownProperties || {};
          if (!line.dropdown) {
            var def = defs[p.dropdownDefinitionId] || {};
            line.dropdown = { index: chip.at, defId: p.dropdownDefinitionId, style: e.dropdown.textStyle || {},
                              options: ((def.dropdownDefinitionProperties || {}).options || []).map(function (o) {
                                return { optionId: o.optionId, displayValue: o.displayValue };
                              }) };
          }
          parts.push(p.displayValue || '');
        } else if (e.person) {
          var pp = e.person.personProperties || {};
          parts.push(pp.name || pp.email || 'a person');
        } else if (e.richLink) {
          parts.push(((e.richLink.richLinkProperties || {}).title) || 'a link');
        } else if (e.dateElement) {
          parts.push(((e.dateElement.dateElementProperties || {}).displayText) || 'a date');
        }
      } else if (ch !== PERSON_PLACEHOLDER_18) {
        buf += ch;
      }
    }
    if (buf.trim()) parts.push(buf.trim());
    line.current = parts.join(' ').trim();
    lines[spec.key] = line;
  });
}

/**
 * Writes the edits, last position first so earlier positions stay valid.
 * A person chip the API refuses is retried as plain text.
 */
function writeDashboard18_(dash, edits) {
  var build = function (peopleAsText) {
    var reqs = [];
    edits.slice().sort(function (a, b) { return b.line.valueStart - a.line.valueStart; }).forEach(function (f) {
      var tabId = dash.tabId, L = f.line;
      if (f.kind === 'dropdown') {
        var dd = L.dropdown;
        reqs.push({ deleteContentRange: { range: { startIndex: dd.index, endIndex: dd.index + 1, tabId: tabId } } });
        reqs.push({ insertDropdown: { location: { index: dd.index, tabId: tabId },
                                      dropdownDefinitionId: dd.defId, selectedOptionId: f.value.optionId } });
        reqs.push({ updateTextStyle: { range: { startIndex: dd.index, endIndex: dd.index + 1, tabId: tabId },
                                       textStyle: chipCopyStyle_(dd.style), fields: '*' } });
        return;
      }
      if (L.valueEnd > L.valueStart) {
        reqs.push({ deleteContentRange: { range: { startIndex: L.valueStart, endIndex: L.valueEnd, tabId: tabId } } });
      }
      var pos = L.valueStart;
      var addText = function (t) {
        reqs.push({ insertText: { location: { index: pos, tabId: tabId }, text: t } });
        reqs.push({ updateTextStyle: { range: { startIndex: pos, endIndex: pos + t.length, tabId: tabId },
                                       textStyle: { bold: false }, fields: 'bold' } });
        pos += t.length;
      };
      if (f.kind === 'text') { addText(String(f.value)); return; }
      f.value.forEach(function (p, i) {
        if (i > 0) addText(', ');
        if (p.email && !peopleAsText) {
          reqs.push({ insertPerson: { location: { index: pos, tabId: tabId }, personProperties: { email: p.email } } });
          pos += 1;
        } else {
          addText(p.name);
        }
      });
    });
    return reqs;
  };
  try {
    Docs.Documents.batchUpdate({ requests: build(false) }, dash.docId);
    return { note: '' };
  } catch (e) {
    var hasPeople = edits.some(function (f) { return f.kind === 'people' && f.value.some(function (p) { return p.email; }); });
    if (!hasPeople) throw e;
    Docs.Documents.batchUpdate({ requests: build(true) }, dash.docId);
    return { note: 'Person chips couldn’t be added, so the names went in as plain text. (' + (e && e.message || e) + ')' };
  }
}
