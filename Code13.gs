// ============================================================
// Blueprint Tools — Code13.gs
// Development Status Check
// Reads the blueprint and reports where each activity stands: review stage
// (untouched, drafted, green, purple, yellow, struck through), settings-table
// links on tool lines, Home / Syllabus / Instructor Resources, module time vs.
// the credit-hour guideline, settings-table tabs marked finalized, and Media
// Deliverables that are Completed but not yet added to the Dev tab.
// ------------------------------------------------------------
// Last updated on 2026-12-18 at 17:00 MST
// ------------------------------------------------------------
//
// Spec: docs/dev-handoff/HANDOFF.md section 3.4. Mockups: Main.png (setup),
// StatusResultsB.png (results). UI: Sidebar13.html.
//
// READ-ONLY. The check never edits the blueprint or the settings table. In
// particular it NEVER ticks "Check when settings are finalized:" or "Link Added
// to Dev Tab (IDC)". The only writes are the optional "save the report" outputs
// (a new tab in the blueprint, or a new Google Doc in the blueprint's folder),
// and only when the user asks for them.
//
// GAS FLAT NAMESPACE. Every name in this file ends in 13 (or 13_ for private
// helpers). Reuses, does NOT redefine:
//   collectTabs, flattenDocsTabs_, LEGACY_TOOL_MARKER, CANVAS_TOOL_OPTIONS (Code.gs; the marker is in Code16.gs)
//   getDevelopmentTabBody, extractDocId                             (Code2.gs)
//   chipCtx11_, chipToolAt11_ (tool names that are dropdown chips)    (Code11.gs)
//   timeFromHeading3, timeFromEstLine3, fmtMinutes3, fmtHours3, roundUpQtr3  (Code3.gs: time parsing and formatting only)
//   scanDevStructure9_                                              (Code9.gs)
//   dashboardTab10_, locateInstructorResource10_                    (Code10.gs)
//   getDeployInit11, loadSettingsTable11                            (Code11.gs)
//
// SCOPES. Docs advanced service (already enabled) for the Creative Brief table;
// SpreadsheetApp for the finalized boxes (Sheets scope approved 2026-11-03);
// DriveApp for "save as a new Google Doc in the blueprint's folder" (existing
// drive scope).
//
// FLAGS. Things Greg has not confirmed, or that need a real blueprint to check,
// are marked "DEFAULT:" or "UNVERIFIED:" in a comment. Grep for them. Run
// spikeStatusSpike13 (Spikes.gs) first: it prints the highlight colours, the
// Home / Syllabus regions and the Media Deliverables checkbox data this file
// relies on.
// ============================================================


// ── CONSTANTS ────────────────────────────────────────────────

// Review stages, lowest first. 'revised' (yellow) is handled separately: any
// yellow makes an activity Revised (Greg's rule).
var BP_VER_Code13 = '2026-12-18 17:00';  // keep equal to "Last updated on" above; Code14.gs reads it

var STAGE_ORDER_13 = ['untouched', 'drafted', 'green', 'purple', 'built'];
var STAGE_LABEL_13 = {
  untouched: 'Untouched template', drafted: 'Drafted, not highlighted', green: 'Ready for QA (green)',
  purple: 'Approved by QA (purple)', revised: 'Revised (yellow)', built: 'Completed by the Dev team (struck through)'
};
// Wording (Greg, 2026-11-09): "handed off to the Dev team" = green, purple, yellow or struck through. Struck through also means the Dev team has COMPLETED it
// (the StatusResultsB mockup's wording). Greg may prefer "Highlighted for QA or
// later"; only STAGE_READY_13 and the sidebar label would change.
var STAGE_READY_13 = { green: true, purple: true, revised: true, built: true };

var PLACEHOLDER_REF_RE_13 = /refer to the template blueprint customization/i;
var MEDIA_STATUSES_13 = ['Not Started', 'In progress', 'Under review', 'Completed', 'Cancelled'];


// ── MENU ENTRY / SIDEBAR API ─────────────────────────────────

function showStatusSidebar13() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar13')
    .setTitle('Development Status Check')
    .setWidth(320);
  DocumentApp.getUi().showSidebar(html);
}

/**
 * Setup screen data: credits and course length from the Dashboard (editable in
 * the sidebar), how many numbered modules there are, and the settings table.
 */
function getStatusInit13() {
  var doc = DocumentApp.getActiveDocument();
  var tabs = listTabs13_(doc), guess = guessDevTab13_(tabs);
  var out = { devOk: tabs.length > 0, tabs: tabs, devTabId: guess ? guess.id : '', guessed: !!guess, course: {}, modules: 0, extras: 0, table: null, tableError: null, tableUrl: null, hasBrief: false, themes: [] };
  var dash = dashboardTab10_(doc).body, structured = null;
  try { structured = docsJson11_(doc); } catch (eDoc) { structured = null; }
  var cr = dashValue13_(doc, dash, /^\s*credits?\b/i, structured), wk = dashValue13_(doc, dash, /^\s*course\s*length\b/i, structured);
  out.course = { credits: parseNumber13_(cr), weeks: parseNumber13_(wk), modulesPerWeek: 1, creditsText: cr || '', weeksText: wk || '' };
  if (guess) {
    try { var ti = tabInfo13_(doc, devBody13_(doc, guess.id), null); out.modules = ti.modules; out.extras = ti.extras; out.themes = ti.themes; out.acts = ti.acts; out.sections = ti.sections; } catch (e) { /* shown as 0 */ }
  }
  out.timing = readTiming13_();
  for (var i = 0; i < tabs.length; i++) if (/^\s*creative brief\s*$/i.test(tabs[i].title)) out.hasBrief = true;
  var d = getDeployInit11();
  out.table = d.table; out.tableError = d.error; out.tableUrl = d.url;
  return out;
}

/** The last check's {ms, acts} for this blueprint, or null. */
function readTiming13_() {
  try { var t = JSON.parse(PropertiesService.getDocumentProperties().getProperty(TIMING_PROP_13) || 'null'); return t && t.ms ? t : null; } catch (e) { return null; }
}

/** Sidebar: the user picked another tab. Returns its module and section counts and its activity-theme list. */
function getTabInit13(tabId, keepNames) {
  var doc = DocumentApp.getActiveDocument();
  return tabInfo13_(doc, devBody13_(doc, tabId), keepNames && keepNames.length ? keepNames : null);
}

// ── CHOOSING THE TAB TO CHECK ────────────────────────────────

/** All tabs, children included: [{id, title}]. */
function listTabs13_(doc) {
  var out = [];
  (function walk(tabs) { tabs.forEach(function (t) { out.push({ id: t.getId(), title: t.getTitle() }); walk(t.getChildTabs()); }); })(doc.getTabs());
  return out;
}

/** Best guess for the Development tab: a tab with "Development" in its name, skipping ones marked "Don't use", old, archive, backup. */
function guessDevTab13_(tabs) {
  var dev = tabs.filter(function (t) { return /\bdevelopment\b/i.test(t.title); });
  var good = dev.filter(function (t) { return !/don.?t\s*use|do not use|\bold\b|archive|backup|unused/i.test(t.title); });
  return good[0] || null;
}

function devBody13_(doc, tabId) {
  if (tabId) {
    var t = doc.getTab(tabId);
    if (t) return t.asDocumentTab().getBody();
  }
  return getDevelopmentTabBody(doc);
}

/**
 * Numbered modules and "other sections" (every other Heading 2 that holds items) in a tab.
 */
function sectionsOf13_(body) {
  return { mods: scanDevStructure9_(body), extras: scanExtraSections13_(body) };
}

/**
 * Every Heading 2 section that is not a numbered "Module N" (Greg, 2026-11-08: a
 * module can be named anything: "Exam #1", "Project 2", "Course Resources",
 * "Instructor Resources"...). Code9's scan skips these on purpose (the title and
 * date tools must never touch them); the Status Check counts them.
 * Items in a section: its H4 activities when it has any, otherwise its H3 items
 * (the page titles in Course Resources / Instructor Resources). Sections with no
 * items are dropped (Home Page and Syllabus have their own checks).
 * Returns [{label, activities: [slot]}], slots shaped like the module scan's
 * (title, h4 = the heading paragraph, content).
 */
function scanExtraSections13_(body) {
  var T = DocumentApp.ElementType, H = DocumentApp.ParagraphHeading;
  var n = body.getNumChildren(), out = [], sec = null, slot = null, inExtra = false;
  function finish() {
    if (!sec) return;
    var use = sec.h4.length ? sec.h4 : sec.h3;
    if (use.length) out.push({ label: sec.label, activities: use });
  }
  function newSlot(para, trimmed) { return { rawTitle: trimmed, title: stripActivityHeading(trimmed), h4: para, content: [], sawPlaceholder: false }; }
  for (var i = 0; i < n; i++) {
    var child = body.getChild(i);
    if (child.getType() !== T.PARAGRAPH) { if (slot) slot.content.push(child); continue; }
    var para = child.asParagraph(), heading = para.getHeading(), text = para.getText(), trimmed = text.trim();
    if (heading === H.HEADING_1) { finish(); sec = null; slot = null; inExtra = false; continue; }
    if (heading === H.HEADING_2) {
      finish(); slot = null; sec = null;
      inExtra = !classifyHeading7_(trimmed);
      if (inExtra) sec = { label: trimmed, h4: [], h3: [] };
      continue;
    }
    if (!inExtra) continue;
    if (heading === H.HEADING_4) { slot = newSlot(para, trimmed); sec.h4.push(slot); continue; }
    if (heading === H.HEADING_3) { slot = newSlot(para, trimmed); sec.h3.push(slot); continue; }
    if (!slot) continue;
    // Preamble lines (never content): same tests as the module scan in Code9.gs.
    if (/^estimated time/i.test(trimmed) || isSettingsTabLine_(trimmed) || trimmed.indexOf(LEGACY_TOOL_MARKER) !== -1) continue;
    if (!slot.sawPlaceholder && slot.content.length === 0 && CANVAS_TOOL_OPTIONS.indexOf(trimmed) !== -1) continue;
    if (trimmed === '') continue;
    if (text === DIRECTIONS_PLACEHOLDER_TEXT || text === 'Directions go here...') { slot.sawPlaceholder = true; continue; }
    slot.content.push(para);
  }
  finish();
  return out;
}

/** Counts and the activity-theme list for one tab. keep = theme names to leave ticked (null: use the saved ones). */
function tabInfo13_(doc, body, keep) {
  var sec = sectionsOf13_(body), all = sec.mods.concat(sec.extras), out = { modules: sec.mods.length, extras: sec.extras.length, acts: 0, themes: [], sections: [] };
  sec.mods.forEach(function (m, i) { out.sections.push({ key: 'm' + i, label: m.displayLabel || ('Module ' + m.num), extra: false }); });
  sec.extras.forEach(function (x, i) { out.sections.push({ key: 'x' + i, label: x.label.length > 60 ? x.label.slice(0, 57) + '...' : x.label, extra: true }); });
  all.forEach(function (m) { out.acts += m.activities.length; });
  var saved = [];
  try { saved = JSON.parse(PropertiesService.getDocumentProperties().getProperty(THEME_PROP_13) || '[]'); } catch (e) { saved = []; }
  var names = PRESET_THEMES_13.slice();
  saved.forEach(function (t) { if (names.indexOf(t) === -1) names.push(t); });
  (keep || []).forEach(function (t) { if (names.indexOf(t) === -1) names.push(t); });
  var sugg = suggestThemes13_(all, names);
  var cand = names.concat(sugg), hits = {};
  all.forEach(function (m) { m.activities.forEach(function (a) { var t = matchTheme13_(a.title, cand); if (t) hits[t] = (hits[t] || 0) + 1; }); });
  function isChecked(t) { return keep ? keep.indexOf(t) !== -1 : (saved.length ? saved.indexOf(t) !== -1 : !!hits[t]); }
  names.forEach(function (t) { out.themes.push({ name: t, hits: hits[t] || 0, checked: isChecked(t), kind: PRESET_THEMES_13.indexOf(t) !== -1 ? 'common' : 'saved' }); });
  sugg.forEach(function (t) { out.themes.push({ name: t, hits: hits[t] || 0, checked: !!keep && keep.indexOf(t) !== -1, kind: 'suggested' }); });
  return out;
}

/**
 * Runs the check. Read-only.
 * @param {Object} opts  { credits, weeks, modulesPerWeek, tableId,
 *   tabGids: string[], checks: {stage, links, home, time, finalized, media} }
 * @returns {Object} the report (see buildReport13_ for the shape)
 */
function runStatusCheck13(opts) {
  var runStart = Date.now();
  var doc = DocumentApp.getActiveDocument();
  var checks = opts.checks || {};
  var devBody = devBody13_(doc, opts.devTabId);
  var chipCtx = chipCtx11_(doc, opts.devTabId || (guessDevTab13_(listTabs13_(doc)) || {}).id || '');
  if (!devBody) throw new Error('Could not find the tab to check. Pick it in the “Tab to check” box.');

  var report = {
    when: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d, h:mm a'),
    blueprint: doc.getName(), docId: doc.getId(),
    checks: checks,
    modules: [], totals: { activities: 0, ready: 0, stages: { untouched: 0, drafted: 0, green: 0, purple: 0, revised: 0, built: 0 }, linksPresent: 0, linksExpected: 0, mostly: {} },
    home: null, syllabus: null, resources: null, finalized: null, media: null, time: null, notes: []
  };

  // Modules and activities, then the other named sections (Course Resources, exams, projects...).
  var sec = sectionsOf13_(devBody);
  function addSection(m, label, short, extra) {
    var mod = { label: label, extra: !!extra, mins: 0, missingTimes: [], activities: [], counts: { untouched: 0, drafted: 0, green: 0, purple: 0, revised: 0, built: 0 }, ready: 0, mostly: 0, pctSum: 0, pct: 0, time: null };
    m.activities.forEach(function (slot) {
      var tool = readToolLine13_(devBody, slot.h4, chipCtx);
      var a = { title: slot.title, tool: tool.tool, stage: null, link: 'na' };
      if (checks.time) {
        var tmin = activityMinutes13_(devBody, slot);
        if (tmin === null || tmin === -1) mod.missingTimes.push({ module: label, title: slot.title, reason: tmin === -1 ? 'TBD' : 'not entered' });
        else mod.mins += tmin;
      }
      if (checks.stage) {
        var sd = stageOfSlot13_(slot, tool);
        a.stage = sd.stage; a.pct = sd.pct; a.module = mod.label; a.moduleShort = short;
        mod.pctSum += sd.pct;
        if (sd.mostly) {
          a.mostly = sd.mostly; a.waiting = sd.waiting;
          report.totals.mostly[sd.mostly] = (report.totals.mostly[sd.mostly] || 0) + 1;
          mod.mostly += 1;
        }
        mod.counts[a.stage]++;
        if (STAGE_READY_13[a.stage]) mod.ready++;
        report.totals.stages[a.stage]++;
      }
      if (checks.links && tool.tool && tool.tool !== 'Page') {
        // "Any link attribute counts, not the wording" (Greg): a link anywhere
        // on the tool line is enough; placeholder text without a link is missing.
        a.link = tool.hasLink ? 'ok' : 'missing';
        report.totals.linksExpected++;
        if (tool.hasLink) report.totals.linksPresent++;
      }
      mod.activities.push(a);
    });
    mod.pct = mod.activities.length ? Math.round(mod.pctSum / mod.activities.length) : 0;
    report.totals.activities += mod.activities.length;
    report.totals.ready += mod.ready;
    report.modules.push(mod);
  }
  sec.mods.forEach(function (m) {
    addSection(m, m.displayLabel || ('Module ' + m.num), m.num != null ? 'M' + m.num : (m.displayLabel || ('Module ' + m.num)), false);
  });
  // Extras come after the numbered modules so the time estimate (numbered modules only) still lines up.
  sec.extras.forEach(function (x) {
    var label = x.label.length > 70 ? x.label.slice(0, 67) + '...' : x.label;
    var short = x.label.replace(/\s*\(.*$/, '').trim(); if (short.length > 16) short = short.slice(0, 15) + '…';
    addSection(x, label, short, true);
  });

  // Course-total summaries (Greg, 2026-11-09).
  var stg = report.totals.stages;
  report.totals.summary = {
    notStarted: stg.untouched + stg.drafted,
    approved: stg.green + stg.revised,                       // approved by faculty + designer, not yet reviewed
    handedOff: stg.green + stg.purple + stg.revised + stg.built,
    devDone: stg.built                                       // struck through: completed by the Dev team
  };

  // Activity themes (Greg, 2026-11-07; named "Activity Themes" 2026-11-08): groups of activities by title keyword.
  var themes = (opts.themes || []).map(function (t) { return String(t || '').trim(); }).filter(String);
  if (checks.stage && themes.length) {
    report.themes = buildThemes13_(report.modules, themes);
    try { PropertiesService.getDocumentProperties().setProperty(THEME_PROP_13, JSON.stringify(themes)); } catch (e) { /* remembering is optional */ }
  }

  // Home, Syllabus, Instructor Resources.
  if (checks.home) {
    var regions = homeSyllabusRegions13_(devBody);
    report.home = describeRegion13_(regions.home, false);
    report.syllabus = describeRegion13_(regions.syllabus, true);
    var rctx = chipCtx;                                  // same tab, same cached download
    report.resources = {
      guide: resourceState13_(devBody, /Instructor Guide/i, rctx),
      suggestions: resourceState13_(devBody, /Course Suggestions?/i, rctx)
    };
  }

  // Module time vs. credit-hour guideline. Uses the tab chosen above (the shared Time Estimator
  // in Code3.gs always reads the first tab named "Development", which can be the wrong one) and
  // only the sections the user counts (Advanced box; default = the numbered modules).
  if (checks.time) {
    var credits = Number(opts.credits), weeks = Number(opts.weeks), mpw = Number(opts.modulesPerWeek) || 1;
    if (!credits || !weeks) {
      report.notes.push('Module time was skipped: credits and course length are both needed.');
    } else {
      var minHrs = roundUpQtr3((credits * 37.5) / weeks / mpw), maxHrs = roundUpQtr3((credits * 45) / weeks / mpw);
      var want = null;
      if (opts.timeSections) { want = {}; opts.timeSections.forEach(function (k) { want[k] = true; }); }
      var nm = 0, nx = 0, counted = 0, missingAll = [];
      report.modules.forEach(function (mod) {
        var key = mod.extra ? 'x' + (nx++) : 'm' + (nm++);
        if (want ? !want[key] : mod.extra) return;               // not counted toward the estimate
        var hrs = mod.mins / 60, over = hrs - maxHrs, under = minHrs - hrs;
        var status = over > 0.001 ? { type: 'over', diff: fmtHours3(over), target: fmtHours3(maxHrs) } : (under > 0.001 ? { type: 'under', diff: fmtHours3(under), target: fmtHours3(minHrs) } : { type: 'ok' });
        mod.time = { total: fmtMinutes3(mod.mins), status: status };
        counted++;
        missingAll = missingAll.concat(mod.missingTimes);
      });
      if (!counted) report.notes.push('Module time was skipped: no sections are selected to count toward the time estimate.');
      else report.time = { min: fmtHours3(minHrs), max: fmtHours3(maxHrs), missing: missingAll, counted: counted };
    }
  }

  // Settings-table tabs marked finalized (read only).
  if (checks.finalized && opts.tableId) {
    try { report.finalized = finalizedReport13_(opts.tableId, opts.tabGids || []); }
    catch (e) { report.notes.push('Settings table tabs could not be read: ' + (e && e.message || e)); }
  }

  // Media deliverables (Creative Brief tab).
  if (checks.media) {
    try { report.media = mediaReport13_(doc); }
    catch (e) { report.notes.push('Media deliverables could not be read: ' + (e && e.message || e)); }
  }

  report.ms = Date.now() - runStart;
  try { PropertiesService.getDocumentProperties().setProperty(TIMING_PROP_13, JSON.stringify({ ms: report.ms, acts: report.totals.activities })); } catch (eT) { /* timing memory is optional */ }

  return report;
}

/**
 * Optional output. dest: 'tab' (a new tab in this blueprint) or 'doc' (a new
 * Google Doc in the blueprint's folder). Never touches existing content.
 * @returns {{url: string, label: string}}
 */
var REPORT_TITLE_RE_13 = /^Status Check (\d{4}-\d{2}-\d{2} \d{2}:\d{2})( full| plain text short| plain text)$/;

function reportKind13_(format) {
  return format === 'plainshort' ? ' plain text short' : (format === 'plain' ? ' plain text' : ' full');
}

/**
 * Saves one report. replace = true: if an earlier Status Check report of the same
 * kind exists in the same place (a tab in this blueprint, or a Doc in its folder),
 * its contents are rewritten in place instead of making a new tab or Doc. The
 * sidebar asks the user to confirm first (previewStatusReplace13); only reports
 * named "Status Check <date> <kind>" are ever touched.
 */
function saveStatusReport13(report, dest, format, replace, tabId, title0) {
  report = applyFixes13(report);   // the designer's corrections from the sidebar, if any
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  var plain = (format === 'plain' || format === 'plainshort');
  var lines = plain ? plainLines13_(report, format === 'plainshort').map(function (t) { return { text: t, h: 0 }; })
                    : function (body) { writeStyledReport13_(body, report); };
  var kind = reportKind13_(format), title = title0 || ('Status Check ' + stamp + kind);
  if (dest === 'tab' && tabId) return writeIntoNewTab13_(tabId, title, lines);
  if (replace) {
    var doc = DocumentApp.getActiveDocument();
    if (dest === 'tab') {
      var pt = findPriorTab13_(doc, kind);
      if (pt) {
        var body = pt.tab.asDocumentTab().getBody();
        body.clear();
        writeLines13_(body, lines);
        rememberFp13_('tab:' + pt.tab.getId(), body);
        var renamed = renameTab13_(doc, pt.tab.getId(), title);
        return { url: doc.getUrl() + '?tab=' + encodeURIComponent(pt.tab.getId()), label: 'Replaced the contents of tab “' + (renamed ? title : pt.name) + '”' };
      }
    } else if (dest === 'doc') {
      var pd = findPriorDoc13_(doc, kind);
      if (pd) {
        var nd = DocumentApp.openById(pd.file.getId());
        nd.getBody().clear();
        writeLines13_(nd.getBody(), lines);
        rememberFp13_('doc:' + nd.getId(), nd.getBody());
        nd.setName((report.blueprint || doc.getName()) + ' - ' + title);
        nd.saveAndClose();
        return { url: pd.file.getUrl(), label: 'Replaced the contents of Google Doc “' + (report.blueprint || doc.getName()) + ' - ' + title + '” (its version history keeps the old one)' };
      }
    }
  }
  return saveLines13_(lines, title, dest, report.blueprint, null, report.docId);
}

/** Tells the sidebar which earlier reports a "replace" save would overwrite (nothing is changed here). */
function previewStatusReplace13(dests, formats) {
  var doc = DocumentApp.getActiveDocument(), out = [];
  (dests || []).forEach(function (d) {
    (formats || []).forEach(function (f) {
      var kind = reportKind13_(f), found = d === 'tab' ? findPriorTab13_(doc, kind) : findPriorDoc13_(doc, kind);
      var edited = null;
      if (found) {
        try {
          edited = d === 'tab' ? editedSince13_('tab:' + found.tab.getId(), found.tab.asDocumentTab().getBody())
                               : editedSince13_('doc:' + found.file.getId(), DocumentApp.openById(found.file.getId()).getBody());
        } catch (e) { edited = null; }
      }
      out.push({ dest: d, format: f, name: found ? found.name : null, edited: edited });
    });
  });
  return out;
}

/** Most recent tab in this blueprint named "Status Check <date> <kind>", or null. */
function findPriorTab13_(doc, kind) {
  var best = null;
  (function walk(tabs) {
    tabs.forEach(function (t) {
      var m = REPORT_TITLE_RE_13.exec(t.getTitle());
      if (m && m[2] === kind && (!best || m[1] > best.stamp)) best = { stamp: m[1], tab: t, name: t.getTitle() };
      walk(t.getChildTabs());
    });
  })(doc.getTabs());
  return best;
}

/** Most recent Doc in the blueprint's folder named "<blueprint> - Status Check <date> <kind>", or null. */
function findPriorDoc13_(doc, kind) {
  var parents = DriveApp.getFileById(doc.getId()).getParents();
  if (!parents.hasNext()) return null;
  var it = parents.next().getFilesByType(MimeType.GOOGLE_DOCS), prefix = doc.getName() + ' - ', best = null;
  while (it.hasNext()) {
    var f = it.next(), n = f.getName();
    if (n.indexOf(prefix) !== 0) continue;
    var m = REPORT_TITLE_RE_13.exec(n.slice(prefix.length));
    if (m && m[2] === kind && (!best || m[1] > best.stamp)) best = { stamp: m[1], file: f, name: n };
  }
  return best;
}

/**
 * Step 1 of saving to a new tab: adds an empty tab at the end of this blueprint
 * through the Docs API (DocumentApp has no way to add one). Returns {tabId}.
 */
function createReportTab13(title) {
  var id = DocumentApp.getActiveDocument().getId();
  var res = Docs.Documents.batchUpdate({ requests: [{ addDocumentTab: { tabProperties: { title: String(title).slice(0, 100) } } }] }, id);
  var rep = (res.replies || [])[0] || {};
  var tabId = rep.addDocumentTab && rep.addDocumentTab.tabProperties && rep.addDocumentTab.tabProperties.tabId;
  if (!tabId) throw new Error('Google did not return the new tab.');
  return { tabId: tabId };
}

/** Step 2: writes the report into the tab made by createReportTab13. */
function writeIntoNewTab13_(tabId, title, lines) {
  var doc = DocumentApp.getActiveDocument();
  var tab = doc.getTab(tabId);
  if (!tab) throw new Error('The new tab “' + title + '” was made but could not be opened. Close and reopen the blueprint, then delete that empty tab and try again.');
  var body = tab.asDocumentTab().getBody();
  body.clear();
  writeLines13_(body, lines);
  rememberFp13_('tab:' + tabId, body);
  return { url: doc.getUrl() + '?tab=' + encodeURIComponent(tabId), label: 'New tab “' + title + '” in this blueprint' };
}

// ── HAND-EDIT CHECK (Greg, 2026-12-18) ──
// When a report is saved, a fingerprint of its text is kept in the blueprint's
// document properties. Before "Replace my last report" overwrites it, the text is
// fingerprinted again: if it differs, someone edited the report by hand and the
// sidebar says so. Pictures and colours are not part of the fingerprint, only text.

var FP_PROP_13 = 'BP_STATUS_FP_13';

/** MD5 of the body's text, spaces collapsed (so harmless whitespace changes don't count). */
function fingerprint13_(body) {
  var t = String(body.getText() || '').replace(/\s+/g, ' ').trim();
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, t, Utilities.Charset.UTF_8));
}

/** Notes the fingerprint of a report just written. key = 'tab:<id>' or 'doc:<id>'. Never fails a save. */
function rememberFp13_(key, body) {
  try {
    var props = PropertiesService.getDocumentProperties();
    var map = JSON.parse(props.getProperty(FP_PROP_13) || '{}');
    map[key] = { fp: fingerprint13_(body), at: Date.now() };
    var keys = Object.keys(map).sort(function (a, b) { return map[b].at - map[a].at; });
    keys.slice(40).forEach(function (k) { delete map[k]; });     // keep the 40 most recent
    props.setProperty(FP_PROP_13, JSON.stringify(map));
  } catch (e) { /* the check is a safeguard; a save must not fail because of it */ }
}

/** true = edited since it was saved, false = unchanged, null = unknown (made before this check existed). */
function editedSince13_(key, body) {
  var map = {};
  try { map = JSON.parse(PropertiesService.getDocumentProperties().getProperty(FP_PROP_13) || '{}'); } catch (e) { return null; }
  if (!map[key]) return null;
  return map[key].fp !== fingerprint13_(body);
}

/** Renames a tab through the Docs API (DocumentApp can't). Returns true when it worked. */
function renameTab13_(doc, tabId, title) {
  try {
    doc.saveAndClose();   // write the new contents first
    Docs.Documents.batchUpdate({ requests: [{ updateDocumentTabProperties: { tabProperties: { tabId: tabId, title: String(title).slice(0, 100) }, fields: 'title' } }] }, doc.getId());
    return true;
  } catch (e) { return false; }
}

/** Plain text version for the sidebar's copy box (e.g. to paste into QuickBase). */
function statusPlainText13(report, short) {
  return plainLines13_(applyFixes13(report), !!short).join('\n');
}

/**
 * Writes a list of {text, h} lines to a new tab in this blueprint (dest 'tab') or
 * a new Google Doc in the blueprint's folder (dest 'doc'). Shared with the
 * Version Check (Code14.gs). Never touches existing content.
 * @returns {{url: string, label: string}}
 */
function saveLines13_(lines, title, dest, blueprintName, tabId, blueprintId) {
  if (dest === 'tab') {
    // DocumentApp can't add a tab (Greg's test, 2026-12-11: "This version of Apps
    // Script cannot add a tab"). The sidebar first calls createReportTab13 (Docs
    // API), then calls again with the new tab's id, because DocumentApp only sees
    // the new tab in a later server call.
    if (!tabId) return { needTab: true, title: title };
    return writeIntoNewTab13_(tabId, title, lines);
  }
  if (dest === 'doc') {
    // With the blueprint's name and id passed in, the (possibly huge) blueprint is
    // never opened here, which keeps memory use down.
    var bp = (blueprintName && blueprintId) ? null : DocumentApp.getActiveDocument();
    var nd = DocumentApp.create((blueprintName || bp.getName()) + ' - ' + title);
    writeLines13_(nd.getBody(), lines);
    rememberFp13_('doc:' + nd.getId(), nd.getBody());
    nd.saveAndClose();
    try {
      var parents = DriveApp.getFileById(blueprintId || bp.getId()).getParents();
      if (parents.hasNext()) DriveApp.getFileById(nd.getId()).moveTo(parents.next());
    } catch (e) { /* stays in My Drive; the label says where it is */ }
    return { url: nd.getUrl(), label: 'New Google Doc “' + nd.getName() + '”' };
  }
  throw new Error('Unknown save option.');
}

function writeLines13_(body, lines) {
  if (typeof lines === 'function') { lines(body); return; }   // a styled writer (full report)
  lines.forEach(function (l) {
    if (typeof l.bar === 'number') { barLine13_(body, l.text, l.bar); return; }
    var p = body.appendParagraph(l.text);
    if (l.h) p.setHeading(l.h === 1 ? DocumentApp.ParagraphHeading.HEADING1 : DocumentApp.ParagraphHeading.HEADING2);
    else p.setHeading(DocumentApp.ParagraphHeading.NORMAL);
  });
}

/**
 * A label line followed by a progress bar: a one-row table whose left cells are
 * shaded green for the percent done. If the table cannot be made, a row of block
 * characters is used instead. UNVERIFIED in a real document.
 */
function barLine13_(body, label, pct) {
  var p = body.appendParagraph(label);
  p.setHeading(DocumentApp.ParagraphHeading.NORMAL);
  pct = Math.max(0, Math.min(100, pct));
  try {
    var done = Math.round(pct / 5), cells = [];
    for (var i = 0; i < 20; i++) cells.push('');
    var t = body.appendTable([cells]);
    var row = t.getRow(0);
    for (var c = 0; c < 20; c++) {
      var cell = row.getCell(c);
      cell.setBackgroundColor(c < done ? '#8fd19e' : '#eeeeee');
      cell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(0).setPaddingRight(0);
      cell.setWidth(14);
    }
    t.setBorderWidth(0.5).setBorderColor('#bbbbbb');
  } catch (e) {
    var n = Math.round(pct / 5);
    body.appendParagraph(new Array(n + 1).join('\u2588') + new Array(21 - n).join('\u2591'));
  }
}


// ── STYLED FULL REPORT ───────────────────────────────────────
// The "Full graphical report" saved to a tab or a Google Doc, styled like
// Greg's early results mockup (2026-12-08): a blue headline box with a stacked
// stage bar and a colour key, stage tiles, and one card per module (time
// estimate with a coloured label, handed-off count with the module's bar).
// Docs can't fill a cell with a pattern, so "struck through" segments hold a
// small striped picture (hatchPng13, drawn to size). UNVERIFIED in a real document: image
// sizing inside table cells, and tables inside table cells (the bars in the
// boxes and cards). If anything throws, the plain-heading version
// (reportLines13_) is written instead, so a save never fails on styling.

var STAGE_COLOR_13 = { untouched: '#cccccc', drafted: '#ffffff', green: '#b9e0c5', purple: '#d9d2e9', revised: '#ffe14d', built: null };
var BAR_ORDER_13 = ['green', 'purple', 'revised', 'built', 'drafted', 'untouched'];
var KEY_LABEL_13 = { green: 'Green', purple: 'Purple', revised: 'Yellow', built: 'Struck through', drafted: 'Drafted, not highlighted', untouched: 'Untouched template' };
// Bar widths are worked out in 1/BAR_UNITS_13 steps. Each bar is ONE cell per
// stage that has activities (at most 6), not 40 cells: far fewer document
// elements, which matters when writing into a large blueprint (Greg's
// "Out of memory" on Create report, 2026-12-17).
var BAR_UNITS_13 = 100;
var BLUE_13 = '#0033a0';
var HATCH_CACHE_13 = {};

/** The striped "struck through" picture, drawn at exactly w x h pixels so it never stretches. */
function hatchBlob13_(w, h, outline) {
  w = Math.max(2, Math.min(1200, Math.round(w || 12))); h = Math.max(2, Math.round(h || 12));
  var key = w + 'x' + h + (outline ? 'o' : '');
  if (!HATCH_CACHE_13[key]) HATCH_CACHE_13[key] = hatchPng13(w, h, outline).map(function (b) { return b > 127 ? b - 256 : b; });
  return Utilities.newBlob(HATCH_CACHE_13[key], 'image/png', 'struck-through.png');
}

/**
 * PURE. A grey-on-white diagonal-stripe PNG, w x h pixels, as bytes 0-255.
 * outline = true draws a 1-pixel grey frame (for the small key and list squares,
 * which looked faint without one in Greg's test doc, 2026-12-18).
 * Uncompressed (stored) deflate, so no zip library is needed; the pictures are tiny.
 */
function hatchPng13(w, h, outline) {
  var raw = [];
  for (var y = 0; y < h; y++) {
    raw.push(0);   // filter: none
    for (var x = 0; x < w; x++) {
      var edge = outline && (x === 0 || y === 0 || x === w - 1 || y === h - 1);
      raw.push(edge ? 0x77 : ((x + y) % 6 < 2 ? 0x99 : 0xff));
    }
  }
  return pngEncode13_(w, h, 0, raw);   // 8-bit greyscale
}

/** PURE. A w x h PNG filled with one colour ('#rrggbb') and a 1-pixel grey frame: the stage squares. */
function solidPng13(w, h, hex) {
  var c = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)], raw = [];
  for (var y = 0; y < h; y++) {
    raw.push(0);
    for (var x = 0; x < w; x++) {
      var edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (edge) raw.push(0x77, 0x77, 0x77); else raw.push(c[0], c[1], c[2]);
    }
  }
  return pngEncode13_(w, h, 2, raw);   // 8-bit RGB
}

/** PURE. Wraps filtered scanlines in a PNG (stored deflate, no compression). colorType 0 = grey, 2 = RGB. */
function pngEncode13_(w, h, colorType, raw) {
  var z = [0x78, 0x01];
  for (var off = 0; off < raw.length || off === 0; off += 65535) {
    var len = Math.min(65535, raw.length - off), last = off + len >= raw.length;
    z.push(last ? 1 : 0, len & 255, len >> 8, ~len & 255, (~len >> 8) & 255);
    for (var q = off; q < off + len; q++) z.push(raw[q]);
    if (last) break;
  }
  var a = 1, b = 0;
  raw.forEach(function (v) { a = (a + v) % 65521; b = (b + a) % 65521; });
  z.push(b >> 8 & 255, b & 255, a >> 8 & 255, a & 255);
  var out = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  function u32(n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; }
  function chunk(type, data) {
    var td = type.split('').map(function (ch) { return ch.charCodeAt(0); }).concat(data);
    out.push.apply(out, u32(data.length));
    for (var i = 0; i < td.length; i++) out.push(td[i]);
    out.push.apply(out, u32(crc32_13_(td)));
  }
  chunk('IHDR', u32(w).concat(u32(h), [8, colorType, 0, 0, 0]));
  chunk('IDAT', z);
  chunk('IEND', []);
  return out;
}

/** A stage square as a picture (solid colour or stripes, with a grey frame), px x px. */
function swatchBlob13_(stage, px) {
  if (stage === 'built') return hatchBlob13_(px, px, true);
  var hex = STAGE_COLOR_13[stage] || '#cccccc', key = 's' + px + hex;
  if (!HATCH_CACHE_13[key]) HATCH_CACHE_13[key] = solidPng13(px, px, hex).map(function (b) { return b > 127 ? b - 256 : b; });
  return Utilities.newBlob(HATCH_CACHE_13[key], 'image/png', stage + '.png');
}

function crc32_13_(bytes) {
  var c = -1;
  for (var i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (var k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ -1) >>> 0;
}

function writeStyledReport13_(body, r) {
  try {
    styledReport13_(body, r);
  } catch (e) {
    body.clear();
    writeLines13_(body, reportLines13_(r));
    body.appendParagraph('(The styled layout could not be built: ' + (e && e.message ? e.message : e) + '. This is the plain version.)')
      .setHeading(DocumentApp.ParagraphHeading.NORMAL).editAsText().setItalic(true).setForegroundColor('#666666');
  }
}

// Short stage names for the activity rows (the full ones wrap in a narrow column).
var STAGE_SHORT_13 = { untouched: 'Untouched template', drafted: 'Drafted, not highlighted', green: 'Ready for QA (green)',
  purple: 'Approved by QA (purple)', revised: 'Revised (yellow)', built: 'Done by Dev (struck through)' };
var RED_13 = '#8a1c1c', GREEN_13 = '#1e6b2e', AMBER_13 = '#7a5a00', GREY_13 = '#666666';

/** "Module 3: The Mining Frontier" → "Module 3". */
function modShort13_(m) { return String(m.label).split(':')[0].trim(); }

/** "A", "A and B", "A, B and C". Module names share one word: "Modules 1 and 2". */
function joinAnd13_(list) {
  if (list.length > 1 && list.every(function (x) { return /^Module \S+$/.test(x); })) {
    return 'Modules ' + joinAnd13_(list.map(function (x) { return x.slice(7); }));
  }
  return list.length < 2 ? (list[0] || '') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
}

/** First n items, then "and N more". */
function listSome13_(list, n) {
  return list.length <= n ? joinAnd13_(list) : list.slice(0, n).join(', ') + ' and ' + (list.length - n) + ' more';
}

/** "8 hrs 15 min ✓" / "10 hrs 45 min ▲ 1 hr over" / "7 hrs ▼ 30 min under", with its colour. */
function timeText13_(m) {
  var st = m.time.status || {};
  if (st.type === 'over') return { text: m.time.total + ' ▲ ' + st.diff + ' over', color: RED_13 };
  if (st.type === 'under') return { text: m.time.total + ' ▼ ' + st.diff + ' under', color: AMBER_13 };
  return { text: m.time.total + ' ✓', color: GREEN_13 };
}

/**
 * PURE. The summary at the top of the full report (Greg, 2026-12-18): a one-line
 * verdict, key numbers, what needs attention (red = a problem, amber = worth a
 * look) and what is on track. Only checks that were run are mentioned. Each
 * attention item names the report section with the details.
 */
function summary13(r) {
  var ck = r.checks || {}, T = r.totals || {}, tot = T.activities || 0, sm = T.summary || {};
  var mods = (r.modules || []).filter(function (m) { return !m.extra; });
  var att = [], ok = [], kpis = [], verdict = [];
  var gone = (r.fixes && r.fixes.dismissed) || {}, dismissed = [];
  function add(level, id, icon, text, where) {
    var it = { id: id, level: level, icon: icon, text: text, where: where };
    if (gone.hasOwnProperty(id)) dismissed.push({ id: id, text: text, reason: gone[id] || '' }); else att.push(it);
  }
  function red(id, icon, text, where) { add('red', id, icon, text, where); }
  function amber(id, icon, text, where) { add('amber', id, icon, text, where); }

  // Media first: it is the one thing someone has to go and do today.
  if (r.media && r.media.found && r.media.flagged.length) {
    var nf = r.media.flagged.length;
    red('media', '!', nf + ' completed media ' + (nf === 1 ? 'item is' : 'items are') + ' not on the Dev tab', 'Media deliverables');
  }
  var done = [], notStarted = [], empty = [];
  if (ck.stage) {
    mods.forEach(function (m) {
      var n = m.activities.length;
      if (!n) return;
      if (m.ready === n) done.push(modShort13_(m));
      else if (m.counts.untouched === n) notStarted.push(modShort13_(m));
      else if (m.ready === 0) empty.push(modShort13_(m));
    });
    notStarted.forEach(function (s) { red('notstarted:' + s, '!', s + ' has not been started (nothing handed off)', 'Modules at a glance'); });
    if (empty.length) amber('empty', '!', joinAnd13_(empty) + (empty.length === 1 ? ' has' : ' have') + ' nothing handed off yet', 'Modules at a glance');
    verdict.push({ text: sm.handedOff + ' of ' + tot + ' activities (' + pctOf13_(sm.handedOff, tot) + '%) are handed off to the Dev team.', bold: true });
    if (done.length) verdict.push({ text: joinAnd13_(done) + (done.length === 1 ? ' is' : ' are') + ' done.' });
    if (notStarted.length) verdict.push({ text: joinAnd13_(notStarted) + (notStarted.length === 1 ? ' has' : ' have') + ' not been started.' });
    kpis.push({ big: pctOf13_(sm.handedOff, tot) + '%', of: '', label: 'handed off to the Dev team', note: sm.handedOff + ' of ' + tot + ' activities', color: GREY_13 });
  }
  if (r.time) {
    var timed = mods.filter(function (m) { return m.time; });
    var over = timed.filter(function (m) { return m.time.status.type === 'over'; });
    var under = timed.filter(function (m) { return m.time.status.type === 'under'; });
    over.forEach(function (m) { red('over:' + modShort13_(m), '▲', modShort13_(m) + ' is over the time target by ' + m.time.status.diff, 'Modules at a glance'); });
    under.forEach(function (m) { amber('under:' + modShort13_(m), '▼', modShort13_(m) + ' is under the time target by ' + m.time.status.diff, 'Modules at a glance'); });
    var inT = timed.length - over.length - under.length, bits = [];
    if (over.length) bits.push(over.length + ' over'); if (under.length) bits.push(under.length + ' under');
    kpis.push({ big: String(inT), of: ' of ' + timed.length, label: 'modules within the time target', note: bits.length ? bits.join(', ') : 'all within', color: bits.length ? RED_13 : GREEN_13 });
    var miss = (r.time.missing || []).length;
    if (miss) amber('notime', '?', miss + (miss === 1 ? ' activity has' : ' activities have') + ' no time entered', 'Notes');
  }
  if (ck.links) {
    var missing = [];
    (r.modules || []).forEach(function (m) { m.activities.forEach(function (a) { if (a.link === 'missing') missing.push(a.title); }); });
    if (missing.length) red('links', '!', missing.length + (missing.length === 1 ? ' activity has' : ' activities have') + ' no settings table link: ' + listSome13_(missing, 3), 'Module details');
    else if (T.linksExpected) ok.push('Every activity that needs one has a settings table link');
    kpis.push({ big: String(T.linksPresent), of: ' of ' + T.linksExpected, label: 'settings table links', note: missing.length ? missing.length + ' missing' : 'all linked', color: missing.length ? RED_13 : GREEN_13 });
  }
  if (r.finalized) {
    var notFin = r.finalized.tabs.filter(function (t) { return t.state === 'unticked'; });
    if (notFin.length) red('tabs', '!', notFin.length + ' settings ' + (notFin.length === 1 ? 'tab is' : 'tabs are') + ' not finalized', 'Settings table tabs');
    else if (r.finalized.counted) ok.push('Every settings table tab is marked finalized');
    kpis.push({ big: String(r.finalized.ticked), of: ' of ' + r.finalized.counted, label: 'settings tabs finalized', note: notFin.length ? notFin.length + ' not yet' : 'all finalized', color: notFin.length ? RED_13 : GREEN_13 });
  }
  if (r.home) {
    [['Home page', r.home], ['Syllabus', r.syllabus]].forEach(function (x) {
      if (!x[1] || !x[1].found) amber('home:' + x[0], '?', 'The ' + x[0].toLowerCase() + ' section was not found', 'Home and syllabus');
      else if (x[1].untouched) amber('home:' + x[0], '!', 'The ' + x[0].toLowerCase() + ' is still the untouched template', 'Home and syllabus');
      else if (STAGE_READY_13[x[1].stage]) ok.push(x[0] + ': ' + STAGE_SHORT_13[x[1].stage]);
    });
    [['Instructor Guide', r.resources.guide], ['Course Suggestions Document', r.resources.suggestions]].forEach(function (x) {
      if (x[1] === 'linked') ok.push('The ' + x[0] + ' is linked');
      else amber('res:' + x[0], '?', 'The ' + x[0] + ' is ' + (x[1] === 'not found' ? 'not found on the Dev tab' : 'not linked'), 'Home and syllabus');
    });
  }
  if (r.media && r.media.found) {
    if (r.media.reverse.length) amber('reverse', '?', r.media.reverse.length + ' media ' + (r.media.reverse.length === 1 ? 'item is' : 'items are') + ' ticked “Link Added” but have no Final Link', 'Media deliverables');
    if (!r.media.flagged.length) ok.push('No completed media is waiting to be added to the Dev tab');
  }
  if (ck.stage && done.length) {
    var doneOk = mods.filter(function (m) { return m.activities.length && m.ready === m.activities.length && (!m.time || m.time.status.type === 'ok'); }).map(modShort13_);
    if (doneOk.length) ok.unshift(joinAnd13_(doneOk) + (doneOk.length === 1 ? ' is' : ' are') + ' fully handed off' + (r.time ? ' and within the time target' : ''));
  }
  // Red first, then amber, each in the order found.
  att = att.filter(function (a) { return a.level === 'red'; }).concat(att.filter(function (a) { return a.level === 'amber'; }));
  var nRed = att.filter(function (a) { return a.level === 'red'; }).length;
  verdict.push(att.length ? { text: att.length + (att.length === 1 ? ' thing needs' : ' things need') + ' attention.', color: nRed ? RED_13 : AMBER_13, bold: true }
                          : { text: 'Nothing needs attention.', color: GREEN_13, bold: true });
  var nFix = (r.corrections || []).length;
  return { verdict: verdict, kpis: kpis, attention: att, ontrack: ok, dismissed: dismissed, corrected: nFix };
}

// ── FIX-IT STEP (Greg, 2026-12-18) ──
// The designer can correct what the check misread before saving or copying the
// report. Corrections travel with the report as report.fixes:
//   { stages: {'<module index>.<activity index>': stage}, tabs: {gid: 'ticked'|'unticked'},
//     dismissed: {attentionId: reason}, note: '...' }
// They change only this report. The blueprint, the settings table and the script
// are untouched, nobody is notified, and the next run starts from what is read again.
// Every correction is listed in the report's Notes.

/** PURE. A copy of the report with the designer's corrections applied and listed in report.corrections and the notes. */
function applyFixes13(report) {
  var f = report && report.fixes;
  if (!f) return report;
  var r = JSON.parse(JSON.stringify(report)), out = [];
  var stages = f.stages || {}, changed = false;
  Object.keys(stages).forEach(function (key) {
    var ij = key.split('.'), m = r.modules[+ij[0]], a = m && m.activities[+ij[1]], to = stages[key];
    if (!a || !a.stage || !STAGE_LABEL_13[to] || a.stage === to) return;
    a.correctedFrom = a.stage;
    out.push('Stage changed by the designer: ' + a.title + ' (' + modShort13_(m) + '), ' + STAGE_SHORT_13[a.stage] + ' → ' + STAGE_SHORT_13[to] + '.');
    a.pct = STAGE_READY_13[to] ? 100 : (to === 'untouched' ? 0 : (STAGE_READY_13[a.stage] ? 0 : a.pct));
    a.stage = to; delete a.mostly; delete a.waiting;
    changed = true;
  });
  if (changed) {   // recount everything that depends on stages
    var T = r.totals, K = ['untouched', 'drafted', 'green', 'purple', 'revised', 'built'];
    T.stages = {}; T.mostly = {}; T.ready = 0; K.forEach(function (k) { T.stages[k] = 0; });
    r.modules.forEach(function (m) {
      var c = {}, sum = 0; K.forEach(function (k) { c[k] = 0; }); m.ready = 0; m.mostly = 0;
      m.activities.forEach(function (a) {
        if (!a.stage) return;
        c[a.stage]++; T.stages[a.stage]++; sum += a.pct || 0;
        if (STAGE_READY_13[a.stage]) m.ready++;
        if (a.mostly) { m.mostly++; T.mostly[a.mostly] = (T.mostly[a.mostly] || 0) + 1; }
      });
      m.counts = c; m.pct = m.activities.length ? Math.round(sum / m.activities.length) : 0; T.ready += m.ready;
    });
    var st = T.stages;
    T.summary = { notStarted: st.untouched + st.drafted, approved: st.green + st.revised, handedOff: st.green + st.purple + st.revised + st.built, devDone: st.built };
    if (r.themes) r.themes = buildThemes13_(r.modules, r.themes.list.map(function (g) { return g.name; }));
  }
  if (r.finalized && f.tabs) {
    r.finalized.tabs.forEach(function (t) {
      var to = f.tabs[t.gid];
      if ((to !== 'ticked' && to !== 'unticked') || to === t.state) return;
      out.push('Settings tab marked ' + (to === 'ticked' ? 'finalized' : 'not finalized') + ' by the designer: ' + t.name + ' (the check read: ' + finalizedText13(t).replace(/^[✓✗] /, '').toLowerCase() + ').');
      t.correctedFrom = t.state; t.state = to;
      if (to === 'ticked') t.boxTicked = t.boxes;
    });
    var ticked = 0, counted = 0;
    r.finalized.tabs.forEach(function (t) { if (t.state !== 'none') { counted++; if (t.state === 'ticked') ticked++; } });
    r.finalized.ticked = ticked; r.finalized.counted = counted;
  }
  var note = String(f.note || '').trim();
  r.corrections = out;   // dismissals are listed separately, in the summary
  r.notes = (r.notes || []).concat(out);
  if (note) r.notes.push('Designer’s note: ' + note);
  return r;
}

/** For the sidebar's fix panel: the attention list and corrections after applying the current fixes. Reads nothing. */
function fixPreview13(report) {
  var r = applyFixes13(report), S = summary13(r);
  return { attention: S.attention, dismissed: S.dismissed, verdict: S.verdict.map(function (v) { return v.text; }).join(' '),
    changes: (r.notes || []).filter(function (n) { return /by the designer/.test(n); }) };
}

function styledReport13_(body, r) {
  var W = body.getPageWidth() - body.getMarginLeft() - body.getMarginRight();   // points
  if (!(W > 100)) W = 468;
  var H = DocumentApp.ParagraphHeading, S = summary13(r), ck = r.checks || {};
  var T = r.totals, tot = T.activities;

  var t = body.appendParagraph('DEVELOPMENT STATUS CHECK').setHeading(H.HEADING1);
  t.editAsText().setFontSize(20).setForegroundColor(BLUE_13).setBold(false);
  sty13_(body.appendParagraph(r.blueprint + '  ·  checked ' + r.when + '  ·  ' + countText13_(r) + '  ·  ' + tot + ' activities'), 10, GREY_13);
  spacer13_(body);

  // ── SUMMARY box ──
  var box = body.appendTable([['']]);
  box.setBorderWidth(2.25).setBorderColor(BLUE_13);
  var bc = pad13_(box.getRow(0).getCell(0), 10, 12), IW = W - 24;
  label13_(bc.getChild(0).asParagraph(), 'SUMMARY');
  var vp = bc.appendParagraph('');
  S.verdict.forEach(function (v, i) {
    var tx = vp.appendText((i ? ' ' : '') + v.text);
    tx.setFontSize(12).setBold(!!v.bold).setForegroundColor(v.color || (v.bold ? BLUE_13 : '#222222'));
  });
  vp.setSpacingAfter(6);
  if (S.corrected) {
    var cp = bc.appendParagraph('Corrected by the designer: ' + S.corrected + (S.corrected === 1 ? ' item' : ' items') + ' (listed under Notes).');
    cp.setHeading(H.NORMAL).setSpacingAfter(6); cp.editAsText().setFontSize(9).setItalic(true).setBold(false).setForegroundColor(GREY_13);
  }
  if (S.kpis.length) {
    var kt = bc.appendTable([S.kpis.map(function () { return ''; })]);
    kt.setBorderWidth(1).setBorderColor('#c9d3e6');
    S.kpis.forEach(function (k, i) {
      kt.setColumnWidth(i, Math.floor(IW / S.kpis.length));
      var c = pad13_(kt.getRow(0).getCell(i), 6, 8).setBackgroundColor('#f6f8fc');
      var p = c.getChild(0).asParagraph();
      p.appendText(k.big).setFontSize(20).setBold(true).setForegroundColor(BLUE_13);
      if (k.of) p.appendText(k.of).setFontSize(11).setBold(false).setForegroundColor('#555555');
      sty13_(c.appendParagraph(k.label), 9, '#444444');
      var np = c.appendParagraph(k.note); np.setHeading(H.NORMAL); np.editAsText().setFontSize(9).setBold(true).setForegroundColor(k.color);
    });
  }
  if (ck.stage) {
    bc.appendParagraph('').setSpacingAfter(0).editAsText().setFontSize(4);
    stageBar13_(bc, T.stages, tot, IW);
    colorKey13_(bc.appendParagraph(''));
  }
  attentionList13_(bc, 'NEEDS ATTENTION', S.attention.map(function (a) {
    return { icon: a.icon, text: a.text, where: a.where, fg: a.level === 'red' ? RED_13 : AMBER_13,
      bg: a.level === 'red' ? '#fdf1f1' : '#fff8dc', border: a.level === 'red' ? '#e3b3b3' : '#e8d38a' };
  }));
  attentionList13_(bc, 'ON TRACK', S.ontrack.map(function (s) {
    return { icon: '✓', text: s, fg: GREEN_13, bg: '#eef8f0', border: '#b7dcc0' };
  }));
  attentionList13_(bc, 'DISMISSED BY THE DESIGNER', S.dismissed.map(function (d) {
    return { icon: '–', text: d.text, where: d.reason ? 'reason: ' + d.reason : '', fg: GREY_13, bg: '#f4f4f4', border: '#d6d6d6' };
  }));

  // ── MODULES AT A GLANCE ──
  if (ck.stage || r.time) {
    section13_(body, 'MODULES AT A GLANCE');
    var head = ['MODULE']; if (ck.stage) head.push('HANDED OFF', 'STAGES'); if (r.time) head.push('TIME');
    var rows = [head];
    r.modules.forEach(function () { rows.push(head.map(function () { return ''; })); });
    var gt = body.appendTable(rows);
    gt.setBorderWidth(1).setBorderColor('#bbbbbb');
    var barCol = ck.stage ? 2 : -1, barW = 104;
    head.forEach(function (h, i) {
      var c = pad13_(gt.getRow(0).getCell(i), 4, 6).setBackgroundColor('#eef3fb');
      c.getChild(0).asParagraph().setText(h).editAsText().setFontSize(8.5).setBold(true).setForegroundColor('#333333');
    });
    if (barCol >= 0) gt.setColumnWidth(barCol, barW + 12);
    r.modules.forEach(function (m, ri) {
      var row = gt.getRow(ri + 1), ci = 0, n = m.activities.length;
      var mp = pad13_(row.getCell(ci++), 4, 6).getChild(0).asParagraph();
      mp.setText(m.label).editAsText().setFontSize(10).setBold(false).setForegroundColor('#222222');
      if (ck.stage) {
        var hp = pad13_(row.getCell(ci++), 4, 6).getChild(0).asParagraph();
        var col = n && m.ready === n ? GREEN_13 : (m.ready === 0 ? RED_13 : '#222222');
        hp.appendText(m.ready + ' of ' + n).setFontSize(10).setBold(true).setForegroundColor(col);
        hp.appendText(' · ' + pctOf13_(m.ready, n) + '%').setFontSize(9).setBold(false).setForegroundColor(GREY_13);
        var bcell = pad13_(row.getCell(ci++), 4, 6);
        stageBar13_(bcell, m.counts, n, barW);
      }
      if (r.time) {
        var tp = pad13_(row.getCell(ci++), 4, 6).getChild(0).asParagraph();
        if (m.time) { var tt = timeText13_(m); tp.appendText(tt.text).setFontSize(10).setBold(true).setForegroundColor(tt.color); }
        else tp.appendText('not counted').setFontSize(9).setBold(false).setForegroundColor(GREY_13);
      }
    });
    if (r.time) sty13_(body.appendParagraph('Time target per module: ' + r.time.min + ' – ' + r.time.max + '.'), 9, GREY_13);
  }

  // ── COURSE PROGRESS BY STAGE ──
  if (ck.stage) {
    section13_(body, 'COURSE PROGRESS BY STAGE');
    var keys = ['untouched', 'drafted', 'green', 'purple', 'revised', 'built'];
    var tiles = body.appendTable([['', ''], ['', ''], ['', '']]);
    tiles.setBorderWidth(0.5).setBorderColor('#dddddd');
    keys.forEach(function (k, i) {
      var p = pad13_(tiles.getRow(Math.floor(i / 2)).getCell(i % 2), 4, 8).getChild(0).asParagraph();
      swatch13_(p, k, 11);
      p.appendText('  ' + T.stages[k] + '  ').setFontSize(12).setBold(true).setForegroundColor('#222222');
      p.appendText(STAGE_SHORT_13[k] + ' · ' + pctOf13_(T.stages[k], tot) + '%').setFontSize(9).setBold(false).setForegroundColor('#555555');
    });
    Object.keys(T.mostly || {}).forEach(function (k) {
      sty13_(body.appendParagraph('Mostly ' + k + ' (counted as drafted, waiting on a few pieces): ' + T.mostly[k]), 9, '#555555');
    });
  }

  // ── BY ACTIVITY THEME ──
  if (r.themes) {
    section13_(body, 'BY ACTIVITY THEME');
    themeGroups13_(r).forEach(function (g) {
      var p = body.appendParagraph('');
      p.setHeading(H.NORMAL).setSpacingBefore(6);
      p.appendText(g.name).setFontSize(10.5).setBold(true).setForegroundColor('#222222');
      p.appendText('  ·  ' + g.ready + ' of ' + g.count + ' handed off  ·  ' + g.pct + '% complete').setFontSize(10).setBold(false).setForegroundColor('#444444');
      if (ck.stage) stageBar13_(body, countStages13_(g.acts), g.acts.length, W);
      sty13_(body.appendParagraph(g.acts.map(function (x) {
        return x.moduleShort + ' ' + (STAGE_READY_13[x.stage] ? '✓' : x.pct + '%');
      }).join('  ·  ')), 9, GREY_13);
    });
  }

  // ── MODULE DETAILS ──
  section13_(body, 'MODULE DETAILS');
  r.modules.forEach(function (m) {
    var mh = body.appendParagraph(String(m.label).toUpperCase()).setHeading(H.HEADING3);   // headings keep with the next line
    mh.editAsText().setFontSize(11).setBold(true).setForegroundColor('#222222');
    var sp = body.appendParagraph(''); sp.setHeading(H.NORMAL);
    if (ck.stage) sp.appendText(m.ready + ' of ' + m.activities.length + ' handed off').setFontSize(10).setForegroundColor('#222222');
    if (m.time) { var tt2 = timeText13_(m); sp.appendText((ck.stage ? '  ·  ' : '') + tt2.text).setFontSize(10).setBold(true).setForegroundColor(tt2.color); }
    if (!m.activities.length) { sty13_(body.appendParagraph('No activities found.'), 10, GREY_13); return; }
    var cols = ck.stage ? 3 : 1, arows = m.activities.map(function () { var x = []; for (var c = 0; c < cols; c++) x.push(''); return x; });
    var at = body.appendTable(arows);
    at.setBorderWidth(0.5).setBorderColor('#e0e0e0');
    if (ck.stage) { at.setColumnWidth(0, 20); at.setColumnWidth(2, 150); }
    m.activities.forEach(function (a, i) {
      var row = at.getRow(i), ci = 0;
      if (ck.stage) { var sc = pad13_(row.getCell(ci++), 2, 4); if (a.stage) swatch13_(sc.getChild(0).asParagraph(), a.stage, 10); }
      var tp = pad13_(row.getCell(ci++), 2, 4).getChild(0).asParagraph();
      tp.appendText(a.title).setFontSize(10).setBold(false).setForegroundColor('#222222');
      if (a.tool) tp.appendText(' (' + a.tool + ')').setFontSize(9).setForegroundColor(GREY_13);
      if (a.link === 'missing') tp.appendText('  · no settings table link').setFontSize(9).setBold(true).setForegroundColor(RED_13);
      if (ck.stage) {
        var stp = pad13_(row.getCell(ci++), 2, 4).getChild(0).asParagraph();
        stp.appendText(a.stage ? (a.mostly ? stageText13_(a) : STAGE_SHORT_13[a.stage]) : '').setFontSize(9).setBold(false).setForegroundColor('#444444');
        if (a.correctedFrom) stp.appendText(' · corrected').setFontSize(8.5).setItalic(true).setForegroundColor(GREY_13);
      }
    });
  });

  // ── HOME AND SYLLABUS ──
  if (r.home) {
    section13_(body, 'HOME AND SYLLABUS');
    var res = function (v) { return v === 'linked' ? ['✓ Linked', GREEN_13] : v === 'no link' ? ['? Not linked', AMBER_13] : ['? Not found on the Dev tab', AMBER_13]; };
    kvTable13_(body, [
      ['Home page', regionText13_(r.home, false), r.home && r.home.found ? r.home.stage : null],
      ['Syllabus', regionText13_(r.syllabus, true), r.syllabus && r.syllabus.found ? r.syllabus.stage : null],
      ['Instructor Guide'].concat(res(r.resources.guide)),
      ['Course Suggestions Document'].concat(res(r.resources.suggestions))
    ]);
  }

  // ── SETTINGS TABLE TABS ──
  if (r.finalized) {
    section13_(body, 'SETTINGS TABLE TABS');
    var fp = body.appendParagraph(''); fp.setHeading(H.NORMAL);
    fp.appendText(r.finalized.ticked + ' of ' + r.finalized.counted).setFontSize(10.5).setBold(true).setForegroundColor('#222222');
    fp.appendText(' tabs are marked finalized.').setFontSize(10.5).setBold(false);
    kvTable13_(body, r.finalized.tabs.map(function (ft) {
      return [ft.name, finalizedText13(ft), ft.state === 'ticked' ? GREEN_13 : ft.state === 'none' ? GREY_13 : RED_13];
    }));
  }

  // ── MEDIA DELIVERABLES ──
  if (r.media) {
    section13_(body, 'MEDIA DELIVERABLES');
    if (!r.media.found) sty13_(body.appendParagraph('Not checked: ' + (r.media.reason || 'the Creative Brief could not be read') + '.'), 10, GREY_13);
    else {
      if (r.media.flagged.length) {
        var n2 = r.media.flagged.length;
        alertBox13_(body, W, n2 + ' completed ' + (n2 === 1 ? 'item is' : 'items are') + ' not yet added to the Dev tab',
          r.media.flagged.map(function (i) { return i.type + ': ' + i.title + (i.row ? ' (Creative Brief, row ' + i.row + ')' : ''); }));
      } else {
        sty13_(body.appendParagraph('✓ No completed media is waiting to be added to the Dev tab.'), 10, GREEN_13);
      }
      r.media.reverse.forEach(function (i) { sty13_(body.appendParagraph('? Ticked “Link Added” but no Final Link: ' + i.type + ': ' + i.title), 10, AMBER_13); });
      var st = Object.keys(r.media.byStatus).filter(function (k) { return k !== 'Cancelled'; });
      if (st.length) kvTable13_(body, st.map(function (k) { return [k, String(r.media.byStatus[k]), '#222222']; }));
    }
  }

  // ── NOTES ──
  section13_(body, 'NOTES');
  var notes = r.notes.slice();
  if (r.time && r.time.missing && r.time.missing.length) {
    notes.push('No time entered for: ' + r.time.missing.map(function (x) { return x.title + ' (' + x.module + (x.reason === 'TBD' ? ', TBD' : '') + ')'; }).join('; ') + '.');
  }
  if (!notes.length) notes.push('None.');
  notes.forEach(function (n3) { sty13_(body.appendParagraph(n3), 10, '#333333'); });
}

/** A labelled list of coloured rows (icon | text · where) inside the summary box. Nothing is added for an empty list. */
function attentionList13_(cell, title, items) {
  if (!items.length) return;
  var lp = cell.appendParagraph(''); lp.setSpacingBefore(10);
  label13_(lp, title);
  var t = cell.appendTable(items.map(function () { return ['', '']; }));
  t.setBorderWidth(0.75).setBorderColor(items[0].border);
  t.setColumnWidth(0, 18);
  items.forEach(function (it, i) {
    var row = t.getRow(i);
    var ic = pad13_(row.getCell(0), 3, 4).setBackgroundColor(it.bg);
    ic.getChild(0).asParagraph().setAlignment(DocumentApp.HorizontalAlignment.CENTER)
      .setText(it.icon).editAsText().setFontSize(10).setBold(true).setForegroundColor(it.fg);
    var tc = pad13_(row.getCell(1), 3, 8).setBackgroundColor(it.bg);
    var p = tc.getChild(0).asParagraph();
    p.appendText(it.text).setFontSize(10).setBold(false).setForegroundColor('#222222');
    if (it.where) p.appendText('  · ' + it.where).setFontSize(8.5).setForegroundColor(GREY_13);
  });
}

/** Two-column list with light lines: [label, value, colour or stage]. A stage puts its square before the value. */
function kvTable13_(body, rows) {
  var t = body.appendTable(rows.map(function () { return ['', '']; }));
  t.setBorderWidth(0.5).setBorderColor('#e0e0e0');
  t.setColumnWidth(0, 170);
  rows.forEach(function (x, i) {
    var row = t.getRow(i);
    pad13_(row.getCell(0), 3, 4).getChild(0).asParagraph().setText(x[0]).editAsText().setFontSize(10).setBold(false).setForegroundColor('#555555');
    var p = pad13_(row.getCell(1), 3, 4).getChild(0).asParagraph(), color = '#222222';
    if (x[2] && STAGE_COLOR_13.hasOwnProperty(x[2])) { swatch13_(p, x[2], 10); p.appendText(' '); }
    else if (x[2]) color = x[2];
    p.appendText(x[1]).setFontSize(10).setBold(false).setForegroundColor(color);
  });
  return t;
}

/** Stage counts of a list of activities. */
function countStages13_(acts) {
  var c = {};
  acts.forEach(function (a) { if (a.stage) c[a.stage] = (c[a.stage] || 0) + 1; });
  return c;
}

/** PURE. How many of `cells` bar cells each stage gets (largest remainder, so they always add up). */
function barCells13(counts, total, cells) {
  var raw = BAR_ORDER_13.map(function (k) { return total ? cells * (counts[k] || 0) / total : 0; });
  var n = raw.map(Math.floor), left = cells - n.reduce(function (a, b) { return a + b; }, 0);
  if (!total) { n[BAR_ORDER_13.indexOf('untouched')] = cells; return n; }
  raw.map(function (v, i) { return [v - n[i], i]; }).sort(function (a, b) { return b[0] - a[0]; })
    .forEach(function (x) { if (left > 0 && x[0] > 0) { n[x[1]]++; left--; } });
  return n;
}

/**
 * A stacked stage bar appended to `container` (body or cell): a one-row table
 * with one cell per stage that has activities, each as wide as its share.
 * Struck-through segments hold a striped picture of the same size.
 */
function stageBar13_(container, counts, total, width) {
  var n = barCells13(counts, total, BAR_UNITS_13);
  // A stage with any activities keeps at least one step, taken from the widest.
  BAR_ORDER_13.forEach(function (k, i) {
    if (total && counts[k] > 0 && !n[i]) { n[i] = 1; var big = n.indexOf(Math.max.apply(null, n)); n[big]--; }
  });
  var segs = [];
  BAR_ORDER_13.forEach(function (k, i) { if (n[i] > 0) segs.push({ k: k, w: width * n[i] / BAR_UNITS_13 }); });
  if (!segs.length) segs.push({ k: 'untouched', w: width });
  var t = container.appendTable([segs.map(function () { return ''; })]);
  t.setBorderWidth(0.5).setBorderColor('#999999');
  segs.forEach(function (s, c) {
    var cw = Math.max(3, Math.floor(s.w * 10) / 10);
    t.setColumnWidth(c, cw);
    var cell = t.getRow(0).getCell(c).setPaddingTop(0).setPaddingBottom(0).setPaddingLeft(0).setPaddingRight(0);
    var p = cell.getChild(0).asParagraph().setSpacingBefore(0).setSpacingAfter(0).setLineSpacing(1);
    if (s.k === 'built') {
      var px = Math.max(3, Math.round(cw * 4 / 3) - 1);   // points to pixels
      p.appendInlineImage(hatchBlob13_(px, 12)).setWidth(px).setHeight(12);
    } else {
      cell.setBackgroundColor(STAGE_COLOR_13[s.k]);
      p.editAsText().setFontSize(7);
    }
  });
  return t;
}

/** A small stage square at the end of paragraph p: a picture with a grey frame (solid colour, or stripes for struck through). */
function swatch13_(p, stage, px) {
  p.appendInlineImage(swatchBlob13_(stage, px)).setWidth(px).setHeight(px);
}

/** The colour key under the headline bar. */
function colorKey13_(p) {
  BAR_ORDER_13.forEach(function (k, i) {
    if (i) p.appendText('    ').setFontSize(8);
    swatch13_(p, k, 9);
    p.appendText(' ' + KEY_LABEL_13[k]).setFontSize(8).setBold(false).setForegroundColor('#444444');
  });
  return p;
}

function alertBox13_(body, W, title, items) {
  var t = body.appendTable([['']]);
  t.setBorderWidth(2).setBorderColor('#8a1c1c');
  var c = pad13_(t.getRow(0).getCell(0), 8, 12).setBackgroundColor('#fde7e7');
  c.getChild(0).asParagraph().setText(title).editAsText().setFontSize(11).setBold(true).setForegroundColor('#5c1111');
  (items || []).forEach(function (s) {
    c.appendListItem(s).setGlyphType(DocumentApp.GlyphType.BULLET).editAsText().setFontSize(10).setBold(false).setForegroundColor('#5c1111');
  });
  spacer13_(body);
}

function pad13_(cell, v, h) {
  return cell.setPaddingTop(v).setPaddingBottom(v).setPaddingLeft(h).setPaddingRight(h);
}
function sty13_(p, size, color) {
  p.setHeading(DocumentApp.ParagraphHeading.NORMAL);
  if (p.getText()) p.editAsText().setFontSize(size).setForegroundColor(color).setBold(false);
  return p;
}
function label13_(p, text) {
  p.setText(text).editAsText().setFontSize(8).setBold(true).setForegroundColor('#555555');
  return p;
}
function section13_(body, text) {
  var p = body.appendParagraph(text).setHeading(DocumentApp.ParagraphHeading.HEADING2);   // headings keep with the next line
  p.editAsText().setFontSize(13).setForegroundColor(BLUE_13).setBold(true);
  return p;
}
/** A short empty line after a table, so the next table doesn't touch it. */
function spacer13_(body) {
  return body.appendParagraph('').setHeading(DocumentApp.ParagraphHeading.NORMAL).setSpacingAfter(0);
}


// ── THEMES ───────────────────────────────────────────────────

var THEME_PROP_13 = 'BP_STATUS_THEMES_13';
var TIMING_PROP_13 = 'BP_STATUS_TIMING_13';   // {ms, acts}: how long the last check took, for the "expected time" counter
var PRESET_THEMES_13 = ['Quizzes', 'Exams', 'Readings', 'Videos', 'Readings & Multimedia', 'Reflections', 'Assignments', 'Final Project'];
var THEME_STOP_13 = ['the', 'and', 'for', 'with', 'your', 'from', 'this', 'that', 'into', 'about', 'week', 'module', 'unit', 'part', 'activity', 'canvas', 'page', 'discussion', 'discussions'];

/** Lower-case words of a title, '&' read as 'and', plurals trimmed so Quizzes matches Quiz. */
function themeWords13_(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(String).map(function (w) {
    if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (w.length > 4 && /(sses|zzes|xes|ches|shes)$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1);
    return w.replace(/zz$/, 'z');
  });
}

/** The most specific theme whose words all appear, in order, in the title; '' if none. */
function matchTheme13_(title, themes) {
  var tw = ' ' + themeWords13_(title).join(' ') + ' ', best = '', bestN = 0, bestLen = 0;
  themes.forEach(function (t) {
    var kw = themeWords13_(t); if (!kw.length) return;
    if (tw.indexOf(' ' + kw.join(' ') + ' ') === -1) return;
    var len = kw.join(' ').length;
    if (kw.length > bestN || (kw.length === bestN && len > bestLen)) { best = t; bestN = kw.length; bestLen = len; }
  });
  return best;
}

/** Groups activities by theme. Each activity goes to its most specific theme only; unmatched ones go to "Other". */
function buildThemes13_(modules, themes) {
  var groups = {}, order = [], other = [];
  themes.forEach(function (t) { groups[t] = []; order.push(t); });
  modules.forEach(function (m) {
    m.activities.forEach(function (a) {
      var t = matchTheme13_(a.title, themes);
      var row = { module: a.module, moduleShort: a.moduleShort, title: a.title, tool: a.tool, stage: a.stage, pct: a.pct || 0, mostly: a.mostly, waiting: a.waiting };
      (t ? groups[t] : other).push(row);
    });
  });
  function summarize(name, acts) {
    var sum = 0, ready = 0;
    acts.forEach(function (x) { sum += x.pct; if (STAGE_READY_13[x.stage]) ready++; });
    return { name: name, count: acts.length, ready: ready, pct: acts.length ? Math.round(sum / acts.length) : 0, acts: acts };
  }
  var list = order.filter(function (t) { return groups[t].length; }).map(function (t) { return summarize(t, groups[t]); });
  return { list: list, other: other.length ? summarize('Other activities', other) : null };
}

/** Words or word pairs that recur in titles across several modules: candidate themes. */
function suggestThemes13_(modules, known) {
  var uni = {}, bi = {}, forms = {}, nMods = modules.length;
  var knownKeys = {}; known.forEach(function (t) { knownKeys[themeWords13_(t).join(' ')] = true; });
  modules.forEach(function (m, mi) {
    var seenU = {}, seenB = {};
    m.activities.forEach(function (a) {
      var raw = String(a.title || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(String);
      var w = themeWords13_(a.title);
      for (var i = 0; i < w.length; i++) {
        if (w[i].length >= 4 && !/^\d+$/.test(w[i]) && THEME_STOP_13.indexOf(w[i]) === -1 && !seenU[w[i]]) { seenU[w[i]] = true; uni[w[i]] = (uni[w[i]] || 0) + 1; forms[w[i]] = raw[i]; }
        if (i + 1 < w.length && w[i].length >= 3 && w[i + 1].length >= 3 && THEME_STOP_13.indexOf(w[i]) === -1 && THEME_STOP_13.indexOf(w[i + 1]) === -1) {
          var k = w[i] + ' ' + w[i + 1];
          if (!seenB[k]) { seenB[k] = true; bi[k] = (bi[k] || 0) + 1; forms[k] = raw[i] + ' ' + raw[i + 1]; }
        }
      }
    });
  });
  var need = Math.min(3, nMods), out = [];
  Object.keys(bi).forEach(function (k) { if (bi[k] >= need && !knownKeys[k]) out.push({ k: k, n: bi[k] + 0.5 }); });
  Object.keys(uni).forEach(function (k) {
    if (uni[k] < need || knownKeys[k]) return;
    var covered = Object.keys(bi).some(function (b) { return bi[b] >= need && b.split(' ').indexOf(k) !== -1 && bi[b] >= uni[k] * 0.8; });
    if (!covered) out.push({ k: k, n: uni[k] });
  });
  out.sort(function (x, y) { return y.n - x.n; });
  // Two suggestions that match exactly the same activities (e.g. "Reminder" and
  // "Topic Replies" in "Reminder: Discussion [Topic]: - Replies") are one theme
  // to the user: keep the more specific one (more words, then longer).
  var titles = [];
  modules.forEach(function (m) { m.activities.forEach(function (a) { titles.push(' ' + themeWords13_(a.title).join(' ') + ' '); }); });
  function matchSet(k) { var hits = []; titles.forEach(function (t, i) { if (t.indexOf(' ' + k + ' ') !== -1) hits.push(i); }); return hits.join(','); }
  var best = {};
  out.forEach(function (o) {
    var sig = matchSet(o.k), cur = best[sig];
    var w = o.k.split(' ').length;
    if (!cur || w > cur.w || (w === cur.w && o.k.length > cur.o.k.length)) best[sig] = { o: o, w: w };
  });
  out = out.filter(function (o) { var b = best[matchSet(o.k)]; return b && b.o === o; });
  return out.slice(0, 8).map(function (o) { return forms[o.k].replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); });
}


// ── ACTIVITY STAGE ───────────────────────────────────────────

/** Tool line under an activity heading: tool name, any link on it, its paragraph. */
function readToolLine13_(body, h4, ctx) {
  var out = { tool: '', hasLink: false, el: null };
  var H = DocumentApp.ParagraphHeading;
  var start = body.getChildIndex(h4), n = body.getNumChildren();
  for (var i = start + 1; i < Math.min(start + 8, n); i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para = child.asParagraph(), h = para.getHeading();
    if (h === H.HEADING2 || h === H.HEADING3 || h === H.HEADING4) break;
    var text = para.getText(), trimmed = text.trim();
    if (text.indexOf(LEGACY_TOOL_MARKER) === -1 && !isSettingsTabLine_(text) && CANVAS_TOOL_OPTIONS.indexOf(trimmed) === -1) continue;
    var cut = text.search(new RegExp('\\s*(?:' + LEGACY_TOOL_MARKER + '|;)'));
    out.tool = (cut === -1 ? trimmed : text.slice(0, cut)).trim();
    out.el = para.editAsText();
    out.hasLink = anyLink13_(out.el);
    if (!out.tool) out.tool = chipToolAt11_(ctx, body, h4);       // tool name is a dropdown chip (Code11.gs)
    return out;
  }
  if (!out.tool) out.tool = chipToolAt11_(ctx, body, h4);   // a tool line that is only a chip has no text
  return out;
}

function anyLink13_(textEl) {
  var idx = textEl.getTextAttributeIndices();
  for (var i = 0; i < idx.length; i++) if (textEl.getLinkUrl(idx[i])) return true;
  return false;
}

/**
 * Stage of one activity slot.
 * DEFAULT: untouched = no content under the heading (the directions placeholder
 * is still there or nothing is). Otherwise the stage comes from the highlight on
 * the activity's CONTENT text; if the content has no readable text (tables only),
 * the heading and tool line are used. Any yellow = Revised; otherwise the lowest
 * stage found (Greg confirmed yellow; "lowest" is my proposal, not confirmed).
 */
function stageOfSlot13_(slot, tool) {
  if (!slot.content.length) return { stage: 'untouched', pct: 0 };
  var segs = [];
  slot.content.forEach(function (el) { collectSegments13_(el, segs); });
  if (!segs.length) {
    collectSegments13_(slot.h4, segs);
    if (tool.el) collectSegments13_(tool.el, segs);
  }
  return stageDetail13_(segs);
}

/** Pushes {bg, strike} for each non-blank run of text inside an element. */
function collectSegments13_(el, out) {
  var T = DocumentApp.ElementType, type = el.getType();
  var t = null;
  if (type === T.TEXT) t = el.asText();
  else if (type === T.PARAGRAPH) t = el.asParagraph().editAsText();
  else if (type === T.LIST_ITEM) t = el.asListItem().editAsText();
  if (t) {
    var text = t.getText();
    if (!text) return;
    var idx = t.getTextAttributeIndices();
    for (var i = 0; i < idx.length; i++) {
      var end = i + 1 < idx.length ? idx[i + 1] : text.length;
      if (!text.substring(idx[i], end).trim()) continue;
      var piece = text.substring(idx[i], end).trim();
      out.push({ bg: t.getBackgroundColor(idx[i]), strike: !!t.isStrikethrough(idx[i]), fg: t.getForegroundColor(idx[i]), len: piece.length, text: piece });
    }
    return;
  }
  if (type === T.TABLE || type === T.TABLE_ROW || type === T.TABLE_CELL) {
    for (var c = 0; c < el.getNumChildren(); c++) collectSegments13_(el.getChild(c), out);
  }
}

function stageFromSegments13_(segs) { return stageDetail13_(segs).stage; }

// "Mostly" rule (Greg, 2026-11-07): when at least this share of an activity's
// text (red builder instructions excluded) sits at one finished stage and the
// rest is only unhighlighted text, the activity is still Drafted but is tagged
// "Mostly <stage>" and the leftover snippets are listed.
var MOSTLY_SHARE_13 = 0.85;
var MOSTLY_STAGES_13 = ['green', 'purple', 'built'];

/**
 * Bold red text is the instruction to the course developer (builder) and is
 * usually left unhighlighted, so it is ignored when working out the stage.
 * Any red counts, bold or not; the exact red is #ff0000 (RED in Code.gs) but a
 * nearby shade is accepted. UNVERIFIED: spikeStatusSpike13 lists the font colours.
 */
function isInstructionRed13_(hex) {
  var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
  if (!m) return false;
  var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  return r >= 0.55 && g <= 0.4 && b <= 0.4 && (r - Math.max(g, b)) >= 0.3;
}

/**
 * Cyan or blue highlight (hue 165 to 245): a designer's note to themselves, or a reminder
 * to link a Canvas course to a Drive item (Greg, 2026-11-09). Ignored like red builder text.
 */
function isNoteHighlight13_(hex) {
  var c = hueOf13_(hex);
  return !!c && c.h >= 165 && c.h < 245;
}

/**
 * {stage, pct, mostly, waiting}. pct = share of the activity's text (red
 * instructions excluded) that is highlighted green, purple or yellow, or struck
 * through; unhighlighted text counts as 0. mostly/waiting only for "Mostly" activities.
 */
function stageDetail13_(allSegs) {
  var segs = allSegs.filter(function (s) { return !isInstructionRed13_(s.fg) && !isNoteHighlight13_(s.bg); });
  if (!allSegs.length) return { stage: 'drafted', pct: 0 };          // content with no readable text (tables, images)
  if (!segs.length) return { stage: 'untouched', pct: 0 };           // only red instructions and cyan notes: nothing real yet
  var lowest = STAGE_ORDER_13.length, yellow = false, weight = {}, total = 0, hl = 0, drafted = [];
  segs.forEach(function (s) {
    var st = s.strike ? 'built' : stageOfColor13_(s.bg);
    var w = s.len || 1;
    weight[st] = (weight[st] || 0) + w;
    total += w;
    if (st !== 'drafted') hl += w;
    if (st === 'drafted') drafted.push(s.text || '');
    if (st === 'revised') { yellow = true; return; }
    var rank = STAGE_ORDER_13.indexOf(st);
    if (rank < lowest) lowest = rank;
  });
  var pct = total ? Math.round(100 * hl / total) : 0;
  if (yellow) return { stage: 'revised', pct: pct };
  var stage = STAGE_ORDER_13[lowest] || 'drafted';
  if (stage === 'drafted' && total) {
    var best = null;
    MOSTLY_STAGES_13.forEach(function (k) { if ((weight[k] || 0) > (best ? weight[best] : 0)) best = k; });
    // Only if the rest is purely unhighlighted (no other stage mixed in).
    var others = Object.keys(weight).filter(function (k) { return k !== best && k !== 'drafted'; });
    if (best && !others.length && weight[best] / total >= MOSTLY_SHARE_13) {
      var waiting = drafted.map(function (t) { return t.length > 40 ? t.slice(0, 37) + '...' : t; }).slice(0, 3);
      return { stage: 'drafted', pct: pct, mostly: best, waiting: waiting };
    }
  }
  return { stage: stage, pct: pct };
}

/**
 * Highlight colour to stage, by hue rather than exact hex, because the exact
 * hexes QA uses are not written down anywhere. UNVERIFIED: run spikeStatusSpike13
 * and check that every colour in the blueprint is classified the way you expect.
 * Cyan (the Design Map note highlight) and anything unrecognised count as
 * "drafted", not as a review stage.
 */
function stageOfColor13_(hex) {
  var c = hueOf13_(hex);
  if (!c) return 'drafted';
  var h = c.h;
  if (h >= 40 && h < 70) return 'revised';     // yellow
  if (h >= 75 && h < 165) return 'green';
  if (h >= 245 && h < 325) return 'purple';
  return 'drafted';                              // cyan, orange, red, pink, grey ...
}

function hueOf13_(hex) {
  var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
  if (!m) return null;
  var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d < 0.08 || l > 0.985) return null;        // white / grey: not a highlight
  var h;
  if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return { h: h, l: l };
}


// ── HOME / SYLLABUS ──────────────────────────────────────────

/**
 * Finds the Home and Syllabus sections in the Development tab. Each starts with
 * a single-cell header table ("Home (Course Navigation Menu Link)", "Syllabus
 * (Course Navigation Menu Link)") and runs to the next header table or H2.
 * UNVERIFIED: read from the template copy; the spike prints what it finds.
 */
function homeSyllabusRegions13_(body) {
  var T = DocumentApp.ElementType, H = DocumentApp.ParagraphHeading;
  var out = { home: null, syllabus: null }, cur = null, n = body.getNumChildren();
  for (var i = 0; i < n; i++) {
    var c = body.getChild(i), type = c.getType();
    if (type === T.TABLE) {
      var txt = c.asTable().getText().trim();
      if (/^home\b/i.test(txt))          { cur = out.home = { elements: [] }; continue; }
      if (/^syllabus\b/i.test(txt))      { cur = out.syllabus = { elements: [] }; continue; }
      if (/^modules\b/i.test(txt))       { cur = null; if (out.home || out.syllabus) break; continue; }
    }
    if (type === T.PARAGRAPH && c.asParagraph().getHeading() === H.HEADING2) {
      // Plain Heading 2 layout ("Home Page", "Syllabus"), as in a tab built from an extraction.
      var h2 = c.asParagraph().getText().trim();
      if (!out.home && /^home(\s+page)?\b/i.test(h2))  { cur = out.home = { elements: [] }; continue; }
      if (!out.syllabus && /^syllabus\b/i.test(h2))     { cur = out.syllabus = { elements: [] }; continue; }
      if (cur) cur = null; if (out.syllabus) break; continue;
    }
    if (cur) cur.elements.push(c);
  }
  return out;
}

/** Whether a section has text, a link, and which stage it is at. */
function describeRegion13_(region, isSyllabus) {
  if (!region) return { found: false };
  var text = '', link = false, segs = [];
  region.elements.forEach(function (el) {
    var t = null, ty = el.getType(), T = DocumentApp.ElementType;
    if (ty === T.PARAGRAPH) t = el.asParagraph().editAsText(); else if (ty === T.LIST_ITEM) t = el.asListItem().editAsText();
    if (t) { text += '\n' + t.getText(); if (!link && t.getText() && anyLink13_(t)) link = true; }
    collectSegments13_(el, segs);
  });
  var real = text.split('\n').map(function (s) { return s.trim(); }).filter(function (s) { return s && !/select syllabus format/i.test(s); }).join(' ');
  var untouched = !real || PLACEHOLDER_REF_RE_13.test(real);
  var res = { found: true, untouched: untouched, stage: untouched ? 'untouched' : stageFromSegments13_(segs) };
  if (isSyllabus) res.format = untouched ? '' : (link ? 'linked document' : 'written in place');
  return res;
}

/** "Credits" / "Course Length" value on the Dashboard: the cell beside the label, or text after it. */
/**
 * Dashboard field value. The value is usually a dropdown chip ("Course Length: [7 Weeks]"),
 * which DocumentApp cannot read (it returns empty text), so read it with the Docs API first
 * (found by Greg's spike run, 2026-11-08), then fall back to plain text. "--" and
 * "Select ..." placeholders count as empty.
 */
function dashValue13_(doc, dashBody, labelRe, structured) {
  var v = '';
  try { v = readDashChip13_(doc, labelRe, structured); } catch (e) { v = ''; }
  if (!v) v = readDashField13_(dashBody, labelRe);
  return /^\s*(--|—|select\b.*)\s*$/i.test(v || '') ? '' : (v || '');
}

function readDashChip13_(doc, labelRe, structured) {
  var tab = null;
  // Pass an already-downloaded document (Docs API) to avoid downloading it again for every field.
  flattenDocsTabs_(structured || docsJson11_(doc)).forEach(function (t) {
    if (!tab && /dashboard/i.test((t.tabProperties || {}).title || '')) tab = t;
  });
  if (!tab) return '';
  // Value in a paragraph: the first chip after the label, else the text after it.
  function inParagraph(p) {
    var els = p.elements || [], at = -1, i;
    for (i = 0; i < els.length; i++) if (els[i].textRun && labelRe.test(els[i].textRun.content || '')) { at = i; break; }
    if (at < 0) return null;
    var after = ((els[at].textRun.content || '').replace(/^[^:]*:?\s*/, '')).replace(/\|/g, '').trim();
    if (after) return after;
    for (i = at + 1; i < els.length; i++) {
      if (els[i].dropdown) return String(((els[i].dropdown.dropdownProperties || {}).displayValue) || '').trim();
      if (els[i].textRun) { var t = String(els[i].textRun.content || '').replace(/\|/g, '').trim(); if (t) return t; }
    }
    return '';
  }
  function firstValue(cell) {
    var out = '';
    (cell.content || []).forEach(function (blk) {
      if (out || !blk.paragraph) return;
      (blk.paragraph.elements || []).forEach(function (e) {
        if (out) return;
        if (e.dropdown) out = String(((e.dropdown.dropdownProperties || {}).displayValue) || '').trim();
        else if (e.textRun) out = String(e.textRun.content || '').replace(/\|/g, '').trim();
      });
    });
    return out;
  }
  var result = null;
  (function walk(content) {
    (content || []).forEach(function (el) {
      if (result !== null) return;
      if (el.paragraph) { var v = inParagraph(el.paragraph); if (v !== null) result = v; return; }
      if (el.table) (el.table.tableRows || []).forEach(function (row) {
        var cells = row.tableCells || [];
        for (var c = 0; c < cells.length && result === null; c++) {
          var hit = null;
          (cells[c].content || []).forEach(function (blk) { if (hit === null && blk.paragraph) hit = inParagraph(blk.paragraph); });
          if (hit !== null) { result = hit || (c + 1 < cells.length ? firstValue(cells[c + 1]) : ''); return; }
          walk(cells[c].content);
        }
      });
    });
  })(((tab.documentTab || {}).body || {}).content);
  return result || '';
}

function readDashField13_(dashBody, labelRe) {
  var T = DocumentApp.ElementType, tables = [];
  (function walk(el) {
    for (var i = 0; i < el.getNumChildren(); i++) {
      var c = el.getChild(i);
      if (c.getType() === T.TABLE) tables.push(c.asTable());
      else if (c.getType() === T.TABLE_CELL) walk(c);
    }
  })(dashBody);
  for (var t = 0; t < tables.length; t++) {
    var tb = tables[t];
    for (var r = 0; r < tb.getNumRows(); r++) {
      var row = tb.getRow(r);
      for (var c = 0; c < row.getNumCells(); c++) {
        var txt = row.getCell(c).getText().trim();
        if (!labelRe.test(txt)) continue;
        var rest = txt.replace(/^[^:]*:?\s*/, '').trim();
        if (rest && rest !== txt) return rest;
        if (c + 1 < row.getNumCells()) return row.getCell(c + 1).getText().trim();
        if (r + 1 < tb.getNumRows() && tb.getRow(r + 1).getNumCells() > c) return tb.getRow(r + 1).getCell(c).getText().trim();
      }
    }
  }
  return '';
}

function parseNumber13_(s) {
  var m = String(s || '').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}


// ── SETTINGS TABLE: FINALIZED BOXES (read only) ──────────────

/**
 * For each chosen tab: 'ticked', 'unticked', or 'none' (no finalize box found).
 * A tab with two boxes (Discussion Template) counts as ticked only when both are;
 * `boxes` and `boxTicked` say how many. READ ONLY: never writes a cell.
 * "none" tabs are listed but not counted as unfinished (Greg's rule).
 */
function finalizedReport13_(tableId, gids) {
  var ss = SpreadsheetApp.openById(extractDocId(tableId) || tableId);
  var want = {}; gids.forEach(function (g) { want[String(g)] = true; });
  var tabs = [], ticked = 0, counted = 0;
  ss.getSheets().forEach(function (sh) {
    if (!want[String(sh.getSheetId())]) return;
    var boxes = finalizeBoxes12_(sh), on = boxes.filter(function (b) { return b; }).length;
    var state = !boxes.length ? 'none' : (on === boxes.length ? 'ticked' : 'unticked');
    tabs.push({ name: sh.getName(), state: state, gid: String(sh.getSheetId()), boxes: boxes.length, boxTicked: on });
    if (state !== 'none') { counted++; if (state === 'ticked') ticked++; }
  });
  return { ticked: ticked, counted: counted, tabs: tabs, url: 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/edit' };
}

/** PURE. "✓ finalized" / "✗ not finalized (1 of 2 boxes ticked)" / "no finalize box found". */
function finalizedText13(t) {
  if (t.state === 'none') return 'no finalize box found';
  var extra = t.boxes > 1 && t.state !== 'ticked' ? ' (' + t.boxTicked + ' of ' + t.boxes + ' boxes ticked)' : '';
  return (t.state === 'ticked' ? '✓ Finalized' : '✗ Not finalized') + extra;
}


// ── MEDIA DELIVERABLES (Creative Brief tab) ──────────────────

/**
 * Reads the Media Deliverables table on the "Creative Brief" tab through the
 * Docs API. Columns are found by header text, not position.
 * UNVERIFIED (main risk, see HANDOFF 3.4): whether a ticked "Link Added to Dev
 * Tab (IDC)" box can be read. This assumes a Docs checklist item, whose ticked
 * state shows as strikethrough on the paragraph's closing newline. If no
 * checklist item is found the row's box is reported as "unknown" and the row is
 * NOT flagged, so a failed read can never produce a false alarm.
 * The box is never written.
 */
function mediaReport13_(doc) {
  var structured = docsJson11_(doc);
  var tab = null;
  flattenDocsTabs_(structured).forEach(function (t) {
    if (!tab && /^\s*creative brief\s*$/i.test((t.tabProperties || {}).title || '')) tab = t;
  });
  if (!tab) return { found: false, reason: 'no tab named “Creative Brief”' };
  var tabUrl = doc.getUrl() + '?tab=' + encodeURIComponent(tab.tabProperties.tabId);
  var content = ((tab.documentTab || {}).body || {}).content || [];

  // The "Media Deliverables" heading is itself a one-cell table in the template (found by
  // Greg's spike run, 2026-11-08), so find the table by its header row instead:
  // the one whose first row has both "Media Type" and "Final Link".
  var table = findMediaTable13_(content);
  if (!table) return { found: false, reason: 'no Media Deliverables table (one whose header row has “Media Type” and “Final Link”)', tabUrl: tabUrl };

  var rows = table.tableRows || [];
  if (!rows.length) return { found: false, reason: 'the Media Deliverables table is empty', tabUrl: tabUrl };
  var head = rows[0].tableCells.map(function (c) { return cellText13_(c); });
  function col(re) { for (var k = 0; k < head.length; k++) if (re.test(head[k])) return k; return -1; }
  var cType = col(/media\s*type/i), cTitle = col(/^\s*title/i), cLink = col(/final\s*link/i), cDev = col(/link\s*added/i), cStat = col(/media\s*status/i);
  if (cLink < 0 || cDev < 0 || cStat < 0) {
    return { found: false, reason: 'could not find the Final Link, Link Added, and Media Status columns by their headers', tabUrl: tabUrl };
  }

  var out = { found: true, tabUrl: tabUrl, items: 0, byStatus: {}, flagged: [], reverse: [], unknownBox: 0 };
  for (var r = 1; r < rows.length; r++) {
    var cells = rows[r].tableCells;
    var title = cTitle >= 0 ? cellText13_(cells[cTitle]) : '';
    var type = cType >= 0 ? cellText13_(cells[cType]) : '';
    if (/^select\s*type$/i.test(type)) type = '';                    // dropdown placeholder
    var hasFinal = cellHasLink13_(cells[cLink]);
    if (!title && !type && !hasFinal) continue;                       // blank row (Media Status defaults to Not Started)
    var status = statusOf13_(cells[cStat]);
    var box = checkboxState13_(cells[cDev]);                         // 'ticked' | 'unticked' | 'unknown'
    out.items++;
    var key = status || '(no status)';
    out.byStatus[key] = (out.byStatus[key] || 0) + 1;
    if (status === 'Cancelled') continue;                             // out of scope (Greg)
    if (box === 'unknown') out.unknownBox++;
    var item = { type: type, title: title, row: r + 1 };
    if (status === 'Completed' && hasFinal && box === 'unticked') out.flagged.push(item);
    if (box === 'ticked' && !hasFinal) out.reverse.push(item);
  }
  return out;
}

/**
 * Table (Docs API) whose first row has "Media Type" and "Final Link", or null.
 * Looks inside other tables too (layout tables), not just at the top level.
 */
function findMediaTable13_(content) {
  for (var i = 0; i < (content || []).length; i++) {
    var t = content[i].table;
    if (!t || !t.tableRows || !t.tableRows.length) continue;
    var head = t.tableRows[0].tableCells.map(function (c) { return cellText13_(c); }).join(' | ');
    if (/media\s*type/i.test(head) && /final\s*link/i.test(head)) return t;
    for (var r = 0; r < t.tableRows.length; r++) {
      var cells = t.tableRows[r].tableCells || [];
      for (var c = 0; c < cells.length; c++) {
        var inner = findMediaTable13_(cells[c].content);
        if (inner) return inner;
      }
    }
  }
  return null;
}

/** For the spike: one line per table (top level and nested) with its first row's text. */
function describeTables13_(content, depth, out) {
  (content || []).forEach(function (el) {
    var t = el.table;
    if (!t || !t.tableRows || !t.tableRows.length) return;
    out.push(new Array((depth || 0) + 1).join('  ') + 'table, ' + t.tableRows.length + ' rows; first row: ' +
      t.tableRows[0].tableCells.map(function (c) { return cellText13_(c).replace(/\s+/g, ' ').slice(0, 30); }).join(' | '));
    t.tableRows.forEach(function (row) { (row.tableCells || []).forEach(function (c) { describeTables13_(c.content, (depth || 0) + 1, out); }); });
  });
  return out;
}

function paraText13_(p) {
  return (p.elements || []).map(function (e) {
    if (e.textRun) return e.textRun.content;
    if (e.dropdown) return String(((e.dropdown.dropdownProperties || {}).displayValue) || '');
    return '';
  }).join('');
}

/** All text in a Docs API table cell. */
function cellText13_(cell) {
  var s = '';
  (cell.content || []).forEach(function (blk) {
    if (blk.paragraph) s += paraText13_(blk.paragraph) + ' ';
  });
  return s.replace(/\s+/g, ' ').trim();
}

/** Media Status is a dropdown chip: match it by its known option names anywhere in the cell. */
function statusOf13_(cell) {
  var hay = cellText13_(cell || {}) || JSON.stringify(cell || {});
  for (var i = 0; i < MEDIA_STATUSES_13.length; i++) {
    if (new RegExp(MEDIA_STATUSES_13[i].replace(/ /g, '\\s*'), 'i').test(hay)) return MEDIA_STATUSES_13[i];
  }
  return '';
}

function cellHasLink13_(cell) {
  var found = false;
  (cell.content || []).forEach(function (blk) {
    if (!blk.paragraph) return;
    (blk.paragraph.elements || []).forEach(function (e) {
      if (e.richLink) found = true;
      if (e.textRun) {
        if ((e.textRun.textStyle || {}).link) found = true;
        if (/https?:\/\//i.test(e.textRun.content || '')) found = true;
      }
    });
  });
  return found;
}

/** Checklist item: ticked shows as strikethrough on the paragraph's closing newline. */
function checkboxState13_(cell) {
  var state = 'unknown';
  (cell.content || []).forEach(function (blk) {
    var p = blk.paragraph;
    if (!p || !p.bullet) return;
    var els = p.elements || [], last = els[els.length - 1];
    var struck = false;
    els.forEach(function (e) { if (e.textRun && (e.textRun.textStyle || {}).strikethrough) struck = true; });
    if (last && last.textRun && (last.textRun.textStyle || {}).strikethrough) struck = true;
    state = struck ? 'ticked' : 'unticked';
  });
  return state;
}


// ── SAVED REPORT TEXT ────────────────────────────────────────

function reportLines13_(r) {
  var L = [], add = function (t, h) { L.push({ text: t, h: h || 0 }); }, bar = function (t, pct) { L.push({ text: t, h: 0, bar: pct }); };
  add('Development Status Check', 1);
  add(r.blueprint + ' · checked ' + r.when + ' · ' + r.totals.activities + ' activities · ' + countText13_(r));
  if (r.media && r.media.found && r.media.flagged.length) add('ACTION: ' + r.media.flagged.length + ' completed media ' + (r.media.flagged.length === 1 ? 'item has' : 'items have') + ' a Final Link but ' + (r.media.flagged.length === 1 ? 'is' : 'are') + ' not ticked “Link Added to Dev Tab”.');
  if (r.home) {
    add('Home and Syllabus', 2);
    add('Home: ' + regionText13_(r.home, false));
    add('Syllabus: ' + regionText13_(r.syllabus, true));
    add('Instructor Guide: ' + r.resources.guide + ' · Course Suggestions Document: ' + r.resources.suggestions);
  }
  if (r.checks.stage) {
    add('Course totals', 2);
    var T = r.totals, sm = T.summary || {}, tot = T.activities;
    add(pctOf13_(sm.handedOff, tot) + '% of the course activities have been handed off to the Dev team (' + sm.handedOff + ' of ' + tot + ').');
    add('Not started (untouched + drafted, not highlighted): ' + sm.notStarted + ' (' + pctOf13_(sm.notStarted, tot) + '%)');
    add('Approved by faculty and designer, not yet reviewed (green or yellow): ' + sm.approved + ' (' + pctOf13_(sm.approved, tot) + '%)');
    add('Handed off to the Dev team (green, yellow, purple, or struck through): ' + sm.handedOff + ' (' + pctOf13_(sm.handedOff, tot) + '%)');
    add('Completed by the Dev team (struck through): ' + sm.devDone + ' (' + pctOf13_(sm.devDone, tot) + '%)');
    Object.keys(STAGE_LABEL_13).forEach(function (k) { add(STAGE_LABEL_13[k] + ': ' + T.stages[k] + ' (' + pctOf13_(T.stages[k], tot) + '%)'); });
    Object.keys(T.mostly || {}).forEach(function (k) { add('Mostly ' + k + ' (counted as drafted, waiting on a few pieces): ' + T.mostly[k] + ' (' + pctOf13_(T.mostly[k], tot) + '%)'); });
  }
  if (r.checks.links) add('Settings table links: ' + r.totals.linksPresent + ' of ' + r.totals.linksExpected + ' (' + pctOf13_(r.totals.linksPresent, r.totals.linksExpected) + '%)');
  if (r.themes) {
    add('By activity theme', 2);
    themeGroups13_(r).forEach(function (g) {
      bar(g.name + ': ' + g.pct + '% complete · ' + g.ready + ' of ' + g.count + ' handed off · ' + g.acts.map(function (x) { return x.moduleShort + ' ' + x.pct + '%'; }).join(', '), g.pct);
    });
  }
  add('By module', 2);
  r.modules.forEach(function (m) {
    if (r.checks.stage) bar(m.label + ': ' + m.pct + '% complete · ' + m.ready + ' of ' + m.activities.length + ' handed off', m.pct);
    else add(m.label, 2);
    if (m.time) add('Time: ' + m.time.total + ' (' + (m.time.status.type === 'ok' ? 'within target' : m.time.status.type + ' by ' + m.time.status.diff) + ')' + (r.time ? ' · target ' + r.time.min + ' – ' + r.time.max : ''));
    m.activities.forEach(function (a) {
      add('• ' + a.title + (a.tool ? ' (' + a.tool + ')' : '') + (a.stage ? ' · ' + stageText13_(a) + ' · ' + a.pct + '%' : '') + (a.link === 'missing' ? ' · no settings table link' : ''));
    });
  });
  if (r.finalized) {
    add('Settings table tabs', 2);
    add(r.finalized.ticked + ' of ' + r.finalized.counted + ' tabs marked finalized.');
    r.finalized.tabs.forEach(function (t) { add('• ' + t.name + ': ' + finalizedText13(t)); });
  }
  if (r.media && r.media.found) {
    add('Media deliverables', 2);
    add(r.media.flagged.length ? 'Completed with a Final Link but not ticked “Link Added to Dev Tab”:' : 'No completed media is waiting to be added to the Dev tab.');
    r.media.flagged.forEach(function (i) { add('• ' + i.type + ': ' + i.title); });
    r.media.reverse.forEach(function (i) { add('• Ticked but no Final Link: ' + i.type + ': ' + i.title); });
    Object.keys(r.media.byStatus).forEach(function (k) { if (k !== 'Cancelled') add(k + ': ' + r.media.byStatus[k]); });
  }
  r.notes.forEach(function (n) { add('Note: ' + n); });
  return L;
}

/** "6 modules" or "6 modules + 4 other sections". */
/** Whole-number percent; 0 when the total is 0. */
function pctOf13_(n, total) { return total ? Math.round(100 * (n || 0) / total) : 0; }

function countText13_(r) {
  var extra = r.modules.filter(function (m) { return m.extra; }).length, nm = r.modules.length - extra;
  return nm + (nm === 1 ? ' module' : ' modules') + (extra ? ' + ' + extra + (extra === 1 ? ' other section' : ' other sections') : '');
}

var ADDRESS_RE_13 = /(https?:\/\/|www\.|(?:docs|drive)\.google\.com\/)\S+/i;

/**
 * 'linked' | 'no link' | 'not found' for an Instructor Resources item (Instructor Guide,
 * Course Suggestions Document). Greg (2026-11-09): the address only has to be there. A web
 * address typed as plain text under the item's heading counts, and so does a hyperlink on the
 * heading or on a phrase, or a smart chip (a Drive file shown as a small box). Chips are only
 * visible to the Docs API, so that is checked last, and only when nothing else was found.
 * ctx = {doc, tabId, structured}: a cache so the document is downloaded at most once.
 */
function resourceState13_(body, phraseRe, ctx) {
  var r = locateInstructorResource10_(body, phraseRe);
  if (r && r.existing) return 'linked';
  if (addressUnderHeading13_(body, phraseRe)) return 'linked';
  if (ctx) {
    try {
      if (!ctx.structured) ctx.structured = docsJson11_(ctx.doc);
      if (linkUnderHeadingApi13_(ctx.structured, ctx.tabId, phraseRe)) return 'linked';
    } catch (e) { /* fall through: report what the simple checks found */ }
  }
  return r ? 'no link' : 'not found';
}

function addressUnderHeading13_(body, phraseRe) {
  var T = DocumentApp.ElementType, H = DocumentApp.ParagraphHeading, n = body.getNumChildren(), inSec = false, inItem = false;
  for (var i = 0; i < n; i++) {
    var c = body.getChild(i), type = c.getType(), txt = '', h = null;
    if (type === T.PARAGRAPH) { var p = c.asParagraph(); txt = p.getText(); h = p.getHeading(); }
    else if (type === T.LIST_ITEM) txt = c.asListItem().getText();
    else if (type === T.TABLE) txt = c.asTable().getText();
    if (h === H.HEADING2) {
      if (inSec) return false;                       // left the Instructor Resources section
      inSec = /^\s*Instructor Resources/i.test(txt); inItem = false; continue;
    }
    if (!inSec) continue;
    if (h !== null && h !== H.NORMAL) { inItem = phraseRe.test(txt); if (inItem && ADDRESS_RE_13.test(txt)) return true; continue; }
    if (inItem && ADDRESS_RE_13.test(txt)) return true;
  }
  return false;
}

/**
 * Docs API pass for the same section: any hyperlink, smart chip or typed address in the
 * lines under the item's heading. tabId may be empty, then every tab is searched in order.
 */
function linkUnderHeadingApi13_(structured, tabId, phraseRe) {
  var tabs = flattenDocsTabs_(structured), pick = tabs;
  if (tabId) pick = tabs.filter(function (t) { return (t.tabProperties || {}).tabId === tabId; });
  var state, found = false;
  function elHasLink(p) {
    return (p.elements || []).some(function (e) {
      if (e.richLink) return true;
      var tr = e.textRun; if (!tr) return false;
      return !!((tr.textStyle || {}).link) || ADDRESS_RE_13.test(tr.content || '');
    });
  }
  function visit(el) {
    if (found || state.stop) return;
    if (el.paragraph) {
      var st = (el.paragraph.paragraphStyle || {}).namedStyleType || '', txt = paraText13_(el.paragraph);
      if (st === 'HEADING_2') {
        if (state.inSec) { state.stop = true; return; }
        state.inSec = /^\s*Instructor Resources/i.test(txt); state.inItem = false; return;
      }
      if (!state.inSec) return;
      if (/^HEADING_/.test(st)) { state.inItem = phraseRe.test(txt); if (state.inItem && elHasLink(el.paragraph)) found = true; return; }
      if (state.inItem && elHasLink(el.paragraph)) found = true;
    } else if (el.table && state.inSec && state.inItem) {
      (el.table.tableRows || []).forEach(function (row) { (row.tableCells || []).forEach(function (cell) { (cell.content || []).forEach(visit); }); });
    }
  }
  for (var i = 0; i < pick.length && !found; i++) {
    state = { inSec: false, inItem: false, stop: false };
    (((pick[i].documentTab || {}).body || {}).content || []).forEach(visit);
  }
  return found;
}

/**
 * Minutes for one activity: the time in parentheses at the end of its heading, else an
 * "Estimated time:" line right after it (the same two rules as the Time Estimator in Code3.gs,
 * which supplies the parsing). Returns minutes, -1 for TBD, or null when none is entered.
 */
function activityMinutes13_(body, slot) {
  var r = timeFromHeading3(slot.h4.getText().trim());
  if (r !== null) return r;
  var idx = body.getChildIndex(slot.h4);
  if (idx + 1 >= body.getNumChildren()) return null;
  var nx = body.getChild(idx + 1);
  if (nx.getType() !== DocumentApp.ElementType.PARAGRAPH) return null;
  var np = nx.asParagraph();
  if (np.getHeading() !== DocumentApp.ParagraphHeading.NORMAL) return null;
  var t = np.getText().trim();
  return /estimated\s*time/i.test(t) ? timeFromEstLine3(t) : null;
}

function stageText13_(a) {
  return a.mostly ? 'Mostly ' + a.mostly + (a.waiting && a.waiting.length ? ' (waiting on: ' + a.waiting.join('; ') + ')' : '') : STAGE_LABEL_13[a.stage];
}

function themeGroups13_(r) {
  if (!r.themes) return [];
  return r.themes.list.concat(r.themes.other ? [r.themes.other] : []);
}

/**
 * Plain text for QuickBase time entries: no headings, bullets, symbols, tables
 * or bars; one fact per line. short = course totals, themes and modules only.
 */
function plainLines13_(r, short) {
  var L = [], head = function (t) { if (L.length) L.push(''); L.push(String(t).toUpperCase()); };
  var mediaWaiting = r.media && r.media.found ? r.media.flagged.length : 0;
  head('Development Status Check');
  L.push(r.blueprint + ', checked ' + r.when + '.');

  var S = summary13(r);
  head('Summary');
  L.push(S.verdict.map(function (v) { return v.text; }).join(' '));
  S.attention.forEach(function (a) { L.push((a.level === 'red' ? 'Needs attention: ' : 'Worth a look: ') + a.text + '.'); });
  S.ontrack.forEach(function (t) { L.push('On track: ' + t + '.'); });
  S.dismissed.forEach(function (d) { L.push('Dismissed by the designer: ' + d.text + (d.reason ? ' (' + d.reason + ')' : '') + '.'); });
  if (S.corrected) L.push('Corrected by the designer: ' + S.corrected + (S.corrected === 1 ? ' item' : ' items') + ' (listed under Notes).');

  head('Course totals');
  if (!r.checks.stage && !r.checks.links) L.push('Not checked.');
  if (r.checks.stage) {
    var T = r.totals, sm = T.summary || {}, tot = T.activities;
    L.push(pctOf13_(sm.handedOff, tot) + ' percent of the course activities have been handed off to the Dev team (' + sm.handedOff + ' of ' + tot + ').');
    L.push('Not started (untouched or drafted, not highlighted): ' + sm.notStarted + ' (' + pctOf13_(sm.notStarted, tot) + ' percent).');
    L.push('Approved by faculty and designer, not yet reviewed (green or yellow): ' + sm.approved + ' (' + pctOf13_(sm.approved, tot) + ' percent).');
    L.push('Handed off to the Dev team (green, yellow, purple, or struck through): ' + sm.handedOff + ' (' + pctOf13_(sm.handedOff, tot) + ' percent).');
    L.push('Completed by the Dev team (struck through): ' + sm.devDone + ' (' + pctOf13_(sm.devDone, tot) + ' percent).');
    Object.keys(T.mostly || {}).forEach(function (k) { L.push(T.mostly[k] + ' activities are mostly ' + k + ' and waiting on a few pieces (' + pctOf13_(T.mostly[k], tot) + ' percent).'); });
  }
  if (r.checks.links) L.push('Settings table links: ' + r.totals.linksPresent + ' of ' + r.totals.linksExpected + ' (' + pctOf13_(r.totals.linksPresent, r.totals.linksExpected) + ' percent).');
  if (mediaWaiting) L.push(mediaWaiting + ' completed media ' + (mediaWaiting === 1 ? 'item is' : 'items are') + ' not yet added to the Dev tab.');

  head('By activity theme');
  var groups = themeGroups13_(r);
  if (!r.checks.stage) L.push('Not checked.');
  else if (!groups.length) L.push('No activity themes selected.');
  groups.forEach(function (g) {
    L.push(g.name + ' is ' + g.pct + ' percent complete (' + g.ready + ' of ' + g.count + ' handed off): ' + g.acts.map(function (x) { return x.moduleShort + ' ' + x.pct + ' percent'; }).join(', ') + '.');
  });

  head('By module');
  r.modules.forEach(function (m) {
    L.push(m.label + (r.checks.stage ? ' is ' + m.pct + ' percent complete (' + m.ready + ' of ' + m.activities.length + ' handed off)' : '') + (m.time ? ', time ' + m.time.total + ' (' + (m.time.status.type === 'ok' ? 'within target' : m.time.status.type + ' by ' + m.time.status.diff) + ')' : '') + '.');
  });
  if (!r.modules.length) L.push('No modules found.');

  if (!short) {
    r.modules.forEach(function (m) {
      head(m.label + ' activities');
      if (!m.activities.length) L.push('None.');
      m.activities.forEach(function (a) {
        L.push(a.title + (a.tool ? ' (' + a.tool + ')' : '') + (a.stage ? ': ' + stageText13_(a) + ', ' + a.pct + ' percent' : '') + (a.link === 'missing' ? ', no settings table link' : '') + '.');
      });
    });

    head('Home and syllabus');
    if (!r.home) L.push('Not checked.');
    else {
      var hs = [['Home', r.home, false], ['Syllabus', r.syllabus, true]];
      hs.forEach(function (x) {
        var bad = !x[1] || !x[1].found || x[1].untouched;
        L.push((bad ? 'Incomplete. ' : '') + x[0] + ': ' + regionText13_(x[1], x[2]).replace(/ \u00b7 /g, ', ') + '.');
      });
      L.push('Instructor Guide: ' + r.resources.guide + '. Course Suggestions Document: ' + r.resources.suggestions + '.');
    }

    head('Settings table tabs');
    if (!r.finalized) L.push('Not checked.');
    else L.push((r.finalized.ticked === 0 ? 'Incomplete. ' : '') + 'Marked finalized: ' + r.finalized.ticked + ' of ' + r.finalized.counted + '.');

    head('Media deliverables');
    if (!r.media) L.push('Not checked.');
    else if (!r.media.found) L.push(('Not checked. ' + (r.media.reason || '')).trim());
    else if (!r.media.flagged.length) L.push('None waiting.');
    else r.media.flagged.forEach(function (i) { L.push('Not yet added to the Dev tab: ' + i.type + ', ' + i.title + '.'); });

    head('Notes');
    if (!r.notes.length) L.push('None.');
    r.notes.forEach(function (n) { L.push(n); });
  }
  return L;
}

function regionText13_(reg, isSyllabus) {
  if (!reg || !reg.found) return 'section not found';
  return STAGE_LABEL_13[reg.stage] + (isSyllabus && reg.format ? ' · ' + reg.format : '');
}
