// ============================================================
// Blueprint Tools — Code12.gs
// Draft Settings Tables
// Adds draft tabs to the project's settings table (a Google Sheet) by copying
// the template tabs (Assignment, Discussion, Classic Quiz, New Quiz), either one
// tab per group of similar activities (the default) or one per activity, and
// links each activity's tool line to its new tab. Filling the tabs in stays
// manual.
// ------------------------------------------------------------
// Last updated on 2026-12-17 at 10:00 MST
// ------------------------------------------------------------
//
// NAMES AND LINKS follow the Canvas Extractor's linked extraction
// (shared/linkedTabs.ts, electron/ipc/comprehensivePlan.ts), so a Sheet made
// by either tool reads the same:
//   - Type letters in front: "A - ", "D - ", "CQ - ", "NQ - ". Added by the
//     tool, never typed, so a rename cannot drop them.
//   - A lone activity in a numbered module is "Module 1 Quiz" (two in one
//     module: "Module 1 Quiz A", "Module 1 Quiz B"); any other keeps its title
//     without the activity number. A group is named from the words its titles
//     share, last word plural: "Module Quizzes".
//   - Names stop at 60 characters, not counting the letters.
//   - Tab colours from the template Sheet: assignments #3C78D8, discussions
//     #93C47D, quizzes #E06666.
//   - The tool line's "Link to settings tab" becomes "Module 1 Quiz Settings
//     Tab" (the letter last when there is one), linked to the tab, in blue
//     #0000EE, underlined, not bold. The "; " before it stays red.
//
// Spec: docs/dev-handoff/HANDOFF.md section 3.3. Mockups: DraftTabs.png,
// A1Title.png. UI: Sidebar12.html. Runs BEFORE Deploy Settings Tables
// (Code11.gs), which then links each activity to its tab.
//
// CONTRACT.
//  - Preview first: previewDraft12 only reads. Nothing is created until the
//    user confirms the list of tab names and presses "Create".
//  - A whole template tab is copied (Sheet.copyTo), never rebuilt, so the
//    conditional formatting that depends on fixed cell positions comes along.
//  - NO CELL IS EDITED. Cell A1 stays exactly as the template has it (Greg chose
//    option A in A1Title.png). Only the new tab's NAME and COLOUR are set.
//    Points and Assignment Group keep the template's "XX", for the designer
//    and faculty to decide.
//  - In the blueprint, only the settings-tab words on the tool lines of the
//    activities a tab is for are changed, and only when "Link each activity"
//    is ticked. A link that is already there is kept unless "Replace" is
//    ticked.
//  - Existing tabs are never changed, renamed, moved or deleted. A proposed
//    name that matches an existing tab is skipped.
//  - The "Check when settings are finalized:" box is never ticked or unticked.
//    If a template tab arrives with it ticked, the result warns about it.
//
// GAS FLAT NAMESPACE. Every name in this file ends in 12 (or 12_ for private
// helpers). Reuses, does NOT redefine:
//   scanActivities11_, loadSettingsTable11, getDeployInit11   (Code11.gs)
//   normBase9_                                                (Code9.gs)
//   SETTINGS_LINK_BLUE, styleSettingsLinks_                   (Code16.gs)
//
// SCOPES. Needs the Sheets scope "spreadsheets" (read and write), approved by
// Greg on 2026-11-03 and already in appsscript.json.
//
// FLAGS. Open questions are marked "DEFAULT:" in a comment.
// ============================================================


// ── CONSTANTS ────────────────────────────────────────────────

var BP_VER_Code12 = '2026-12-17 10:00';  // keep equal to "Last updated on" above; Code14.gs reads it

var MAX_TAB_NAME_12 = 100;          // Google's limit, letters included
var TAB_NAME_LIMIT_12 = 60;         // the extractor's limit, letters not included

// Template kind for each Canvas tool, and that kind's letters and tab colour.
var TOOL_KIND_12 = {
  'Assignment': 'Assignment', 'Assignment (Not Graded)': 'Assignment', 'Discussion': 'Discussion',
  'Quiz (Classic)': 'Classic Quiz', 'Quiz (New)': 'New Quiz'
};
var KIND_PREFIX_12 = { 'Assignment': 'A', 'Discussion': 'D', 'Classic Quiz': 'CQ', 'New Quiz': 'NQ' };
var KIND_COLOR_12  = { 'Assignment': '#3C78D8', 'Discussion': '#93C47D', 'Classic Quiz': '#E06666', 'New Quiz': '#E06666' };
var EDGE_WORDS_12  = ['a', 'an', 'and', 'the', 'of', 'for', 'to', 'in', 'on', 'with', 'or'];
var TEMPLATE_TAB_RE_12 = /template/i;
// "Check when settings are finalized:" (Course Settings) and "Check when settings
// below are finalized:" (activity tabs). Both wordings are in use.
var FINALIZE_RE_12 = /settings\s+(?:below\s+)?are\s+finalized/i;

// Which template tab a Canvas tool is copied from: a regex on the template
// tab's name. DEFAULT: tabs are found by name, since the template names are not
// stored anywhere else. "Page" has no settings tab.
var TOOL_TEMPLATE_RE_12 = {
  'Assignment':              /assignment/i,
  'Assignment (Not Graded)': /assignment/i,
  'Discussion':              /discussion/i,
  'Quiz (Classic)':          /classic/i,
  'Quiz (New)':              /\bnew\b/i
};

// "Topic 3", "Week 2" ... labels that make otherwise identical activities look
// different. Removed when grouping and when suggesting a name.
var TOPIC_LABEL_RE_12 = /\b(?:topic|week|module|unit|part)\s*\d+\b/gi;


// ── MENU ENTRY ───────────────────────────────────────────────

function showDraftSidebar12() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar12')
    .setTitle('Draft Settings Tables')
    .setWidth(320);
  DocumentApp.getUi().showSidebar(html);
}


// ── SIDEBAR API ──────────────────────────────────────────────
// The sidebar opens with getDeployInit11 (finds the settings table through the
// Dashboard link) and loadSettingsTable11 ("Choose a different file"), both in
// Code11.gs.

/**
 * Read-only. Proposes the tabs to create.
 * @param {{tableId: string, mode: 'group'|'each', devTabId, sections}} state
 * @returns {{table, templates, existing, proposals, skipped, warnings}}
 */
function previewDraft12(state) {
  var doc = DocumentApp.getActiveDocument();
  var table = loadSettingsTable11(state.tableId);
  var acts = scanActivities11_(doc, state);
  // 'each' (one tab per activity) or 'group' (the default). The names the
  // sidebar used before 2026-12 still work: 'activity' is 'each'.
  var mode = state.mode === 'each' || state.mode === 'activity' ? 'each' : 'group';

  var templates = table.tabs.filter(function (t) { return TEMPLATE_TAB_RE_12.test(t.name); });
  var existingNames = table.tabs.map(function (t) { return t.name; });
  var warnings = [];

  // Which template serves each tool.
  var tmplFor = {};
  Object.keys(TOOL_TEMPLATE_RE_12).forEach(function (tool) {
    for (var i = 0; i < templates.length; i++) {
      if (TOOL_TEMPLATE_RE_12[tool].test(templates[i].name) && !(tool === 'Quiz (New)' && /classic/i.test(templates[i].name))) { tmplFor[tool] = templates[i]; break; }
    }
  });

  // Group activities. 'group' (default): activities of one tool whose titles
  // match once topic labels and numbers are dropped share a tab. 'each': every
  // activity gets its own.
  var groups = [], byKey = {}, skipped = { page: 0, unknown: 0 };
  acts.forEach(function (m) {
    var modNum = m.extra ? null : moduleNumber12_(m.label);
    m.activities.forEach(function (a) {
      if (a.isPage) { skipped.page++; return; }
      if (!TOOL_TEMPLATE_RE_12[a.tool]) { skipped.unknown++; return; }
      var key = mode === 'each' ? a.id : a.tool + '|' + normBase9_(stripTopic12_(withoutNumbering12_(a.title)));
      var g = byKey[key];
      if (!g) { g = byKey[key] = { key: key, tool: a.tool, kind: TOOL_KIND_12[a.tool], items: [] }; groups.push(g); }
      g.items.push({ id: a.id, title: a.title, label: m.label, modNum: modNum });
    });
  });

  // Names: the extractor's rules (see the file header).
  var names = groups.map(function (g) {
    if (g.items.length > 1) return proposeName12_(g.items.map(function (it) { return withoutNumbering12_(it.title); }));
    var it = g.items[0];
    return it.modNum !== null ? 'Module ' + it.modNum + ' ' + kindWord12_(g.kind) : withoutNumbering12_(it.title);
  });
  names = letterRepeats12_(names, groups.map(function (g) { return g.items.length === 1 && g.items[0].modNum !== null; }));

  // Unique per type letters. A name that is already a tab in the Sheet is
  // shown as existing and not created (most likely Draft made it on an
  // earlier run), so opening Draft again never offers duplicates.
  var used = {}, existingSet = {};
  existingNames.forEach(function (n) { existingSet[n.toLowerCase()] = true; });
  var proposals = groups.map(function (g, gi) {
    var prefix = KIND_PREFIX_12[g.kind] + ' - ';
    var name = uniqueName12_(prefix, names[gi], used);
    var exists = !!existingSet[(prefix + name).toLowerCase()];
    var tm = tmplFor[g.tool] || null;
    return {
      key: g.key, name: name, prefix: prefix, kind: g.kind, tool: g.tool, count: g.items.length,
      activities: g.items.map(function (it) { return it.label + ' › ' + it.title; }),
      ids: g.items.map(function (it) { return it.id; }),
      titles: g.items.map(function (it) { return it.title; }),
      templateGid: tm ? tm.gid : '', templateName: tm ? tm.name : '',
      exists: exists,
      noTemplate: !tm
    };
  });

  var missing = [];
  proposals.forEach(function (p) { if (p.noTemplate && missing.indexOf(p.tool) === -1) missing.push(p.tool); });
  if (missing.length) warnings.push('No template tab found for: ' + missing.join(', ') + '. Those tabs cannot be created. Template tabs are found by name (the tab name must contain “Template” and the tool’s name).');
  if (!templates.length) warnings.push('This settings table has no tab with “Template” in its name, so there is nothing to copy.');

  // A template that arrives with the finalize box already ticked: warn, never untick.
  var ticked = [];
  var usedTemplates = {};
  proposals.forEach(function (p) { if (p.templateGid) usedTemplates[p.templateGid] = p.templateName; });
  Object.keys(usedTemplates).forEach(function (gid) {
    if (isFinalizedTicked12_(sheetByGid12_(SpreadsheetApp.openById(table.id), gid))) ticked.push(usedTemplates[gid]);
  });
  if (ticked.length) warnings.push('The “Check when settings are finalized:” box is already ticked on ' + ticked.join(', ') + '. New copies will arrive ticked. This tool never changes that box; untick it on each new tab by hand.');

  return {
    table: { id: table.id, name: table.name, url: table.url },
    templates: templates.map(function (t) { return { gid: t.gid, name: t.name, prefix: templatePrefix12_(t.name) }; }),
    existing: existingNames,
    proposals: proposals,
    skipped: skipped,
    warnings: warnings,
    activityCount: acts.reduce(function (s, m) { return s + m.activities.length; }, 0)
  };
}

/**
 * Creates the tabs the user confirmed, then (with state.link) links each
 * activity's tool line to its new tab. The sidebar sends the final list; the
 * server re-checks every name and template before copying anything.
 * @param {{tableId: string, link: boolean, replace: boolean, devTabId, sections,
 *          tabs: Array<{name: string, prefix: string, templateGid: string,
 *                       ids: string[], titles: string[]}>}} state
 *   name is without the type letters; prefix is "A - " etc. ids/titles are the
 *   activities the tab is for, as the preview showed them.
 * @returns {{created: Array<{name, gid, url}>, skipped: string[], warnings: string[],
 *            links: {added, replaced, kept, problems: string[]}}}
 */
function applyDraft12(state) {
  var table = loadSettingsTable11(state.tableId);
  var ss = SpreadsheetApp.openById(table.id);
  var taken = {};
  table.tabs.forEach(function (t) { taken[t.name.toLowerCase()] = true; });
  var res = { created: [], skipped: [], warnings: [], links: { added: 0, replaced: 0, kept: 0, problems: [] } };
  var toLink = [];

  (state.tabs || []).forEach(function (req) {
    var bare = cleanName12_(req.name);
    var prefix = /^(A|D|CQ|NQ) - $/.test(req.prefix || '') ? req.prefix : '';
    var name = prefix + bare;
    if (!bare) { res.skipped.push('A tab with no name was skipped.'); return; }
    if (bare.length > TAB_NAME_LIMIT_12 || name.length > MAX_TAB_NAME_12) { res.skipped.push('“' + name.slice(0, 30) + '…” is longer than ' + TAB_NAME_LIMIT_12 + ' characters.'); return; }
    if (taken[name.toLowerCase()]) { res.skipped.push('“' + name + '” already exists (or appears twice), so it was not created.'); return; }
    var tmpl = sheetByGid12_(ss, req.templateGid);
    if (!tmpl || !TEMPLATE_TAB_RE_12.test(tmpl.getName())) { res.skipped.push('“' + name + '”: the template tab could not be found.'); return; }
    try {
      var copy = tmpl.copyTo(ss);        // whole tab, formatting and all; cells untouched
      copy.setName(name);
      if (copy.isSheetHidden()) copy.showSheet();
      var kind = prefixKind12_(prefix) || templateKind12_(tmpl.getName());
      if (kind && KIND_COLOR_12[kind]) copy.setTabColor(KIND_COLOR_12[kind]);
      taken[name.toLowerCase()] = true;
      var url = table.url + '#gid=' + copy.getSheetId();
      res.created.push({ name: name, gid: String(copy.getSheetId()), url: url });
      if (isFinalizedTicked12_(copy)) res.warnings.push('“' + name + '” arrived with “Check when settings are finalized:” ticked (it is ticked on the template). It was left as it is.');
      if (req.ids && req.ids.length) toLink.push({ words: settingsTabLinkText12_(bare), url: url, ids: req.ids, titles: req.titles || [] });
    } catch (e) {
      res.skipped.push('“' + name + '”: ' + (e && e.message || e));
    }
  });

  if (state.link !== false && toLink.length) linkActivities12_(state, toLink, res.links);
  return res;
}

/**
 * Writes each new tab's link onto its activities' tool lines: the settings-tab
 * words become "<name> Settings Tab", linked, blue, underlined, not bold.
 * Re-scans the tab, so a blueprint edited since the preview is caught.
 */
function linkActivities12_(state, toLink, out) {
  // Turn the tab's smart chips into text first and back into chips after, as
  // every tool that edits the Development tab does (Code16.gs), so the text
  // offsets below are the real ones and no chip is lost.
  var doc = prepareDevTabForEdit_();
  try {
    linkActivitiesIn12_(doc, state, toLink, out);
  } finally {
    var docId = doc.getId();
    doc.saveAndClose();
    var note = applySmartChips_(docId, null);
    if (note) out.problems.push(note);
  }
}

function linkActivitiesIn12_(doc, state, toLink, out) {
  var byId = {};
  scanActivities11_(doc, state).forEach(function (m) {
    m.activities.forEach(function (a) { a.moduleLabel = m.label; byId[a.id] = a; });
  });
  toLink.forEach(function (L) {
    L.ids.forEach(function (id, k) {
      var a = byId[id];
      if (!a || (L.titles[k] !== undefined && a.title !== L.titles[k])) {
        out.problems.push((L.titles[k] || id) + ': the blueprint changed since the preview, so it was not linked. Run Deploy Settings Tables to link it.');
        return;
      }
      if (a.isPage || !a.phraseFound) { out.problems.push(a.moduleLabel + ' › ' + a.title + ': no settings-tab words on its tool line, so it was not linked.'); return; }
      if (a.existingUrl && !state.replace) { out.kept++; return; }
      try {
        var t = a._el, s0 = a._s;
        // Insert the new words after the old ones, then delete the old ones,
        // so anything else on the line keeps its place and formatting.
        // insertTextAt_ (Code.gs): the words usually end the line, and
        // insertText cannot insert at the very end of the text.
        insertTextAt_(t, a._e + 1, L.words);
        t.deleteText(s0, a._e);
        var e0 = s0 + L.words.length - 1;
        t.setLinkUrl(s0, e0, L.url);
        t.setForegroundColor(s0, e0, SETTINGS_LINK_BLUE);
        t.setUnderline(s0, e0, true);
        t.setBold(s0, e0, false);
        if (a.existingUrl) out.replaced++; else out.added++;
      } catch (e) {
        out.problems.push(a.title + ': ' + (e && e.message || e));
      }
    });
  });
}


// ── HELPERS ──────────────────────────────────────────────────

function sheetByGid12_(ss, gid) {
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) if (String(sheets[i].getSheetId()) === String(gid)) return sheets[i];
  return null;
}

/** "Discussion: Topic 1" -> "Discussion: " with the topic label and stray numbers removed. */
function stripTopic12_(title) {
  return String(title || '').replace(TOPIC_LABEL_RE_12, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Every "Check when settings (below) are finalized:" box on this tab, top to
 * bottom, as true (ticked) / false (unticked). The box is the first filled cell
 * to the RIGHT of the label in the same row (empty cells, e.g. the hidden part of
 * a merge, are skipped); a label with anything else there is ignored. Some tabs
 * have two boxes (the Discussion Template's reply-reminder assignment).
 * READ ONLY. Shared with the Status Check (Code13.gs).
 */
function finalizeBoxes12_(sheet) {
  var out = [];
  if (!sheet) return out;
  var vals = sheet.getDataRange().getValues();
  for (var r = 0; r < vals.length; r++) {
    for (var c = 0; c < vals[r].length; c++) {
      if (typeof vals[r][c] !== 'string' || !FINALIZE_RE_12.test(vals[r][c])) continue;
      for (var k = c + 1; k < vals[r].length; k++) {
        if (vals[r][k] === '' || vals[r][k] === null) continue;
        if (typeof vals[r][k] === 'boolean') out.push(vals[r][k]);
        break;
      }
      break;   // one label per row
    }
  }
  return out;
}

/** Is any finalize box on this tab ticked? READ ONLY. */
function isFinalizedTicked12_(sheet) {
  return finalizeBoxes12_(sheet).indexOf(true) !== -1;
}


// ── NAMES (the Canvas Extractor's rules) ─────────────────────

/** "Module 3: Birds" → 3. A module named without a number has none (null). */
function moduleNumber12_(label) {
  var m = /\bmodule\s+(\d+)\b/i.exec(label || '');
  return m ? Number(m[1]) : null;
}

/** "1.09 Module Quiz" → "Module Quiz". */
function withoutNumbering12_(title) {
  var t = String(title || '');
  var out = t.replace(/^\s*\d+(?:\.\d+)*[a-z]?\s*[-–—:.)]?\s+/i, '').trim();
  return out || t.trim();
}

/** Both kinds of quiz are a Quiz; the letters tell them apart. */
function kindWord12_(kind) {
  return kind === 'Assignment' || kind === 'Discussion' ? kind : 'Quiz';
}

function plural12_(word) {
  if (/quiz$/i.test(word)) return word + 'zes';
  if (/(ss|x|ch|sh)$/i.test(word)) return word + 'es';
  if (/s$/i.test(word)) return word;
  if (/[^aeiou]y$/i.test(word)) return word.slice(0, -1) + 'ies';
  return word + 's';
}

/** The words two titles share, in order (longest common subsequence). */
function sharedWords12_(a, b) {
  var key = function (w) { return w.toLowerCase(); };
  var len = [];
  for (var i = 0; i <= a.length; i++) { len.push([]); for (var j = 0; j <= b.length; j++) len[i].push(0); }
  for (i = a.length - 1; i >= 0; i--) for (j = b.length - 1; j >= 0; j--) {
    len[i][j] = key(a[i]) === key(b[j]) ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  }
  var out = []; i = 0; j = 0;
  while (i < a.length && j < b.length) {
    if (key(a[i]) === key(b[j])) { out.push(a[i]); i++; j++; }
    else if (len[i + 1][j] >= len[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** A group's name from the words all its titles share, last word plural ("Module Quizzes"). */
function proposeName12_(labels) {
  if (!labels.length) return 'Untitled';
  if (labels.length === 1) return labels[0];
  var words = labels.map(function (l) {
    return String(l).trim().split(/\s+/)
      .map(function (w) { return w.replace(/^[^A-Za-z0-9À-ɏ]+|[^A-Za-z0-9À-ɏ]+$/g, ''); })
      .filter(function (w) { return /[A-Za-zÀ-ɏ]/.test(w); });
  });
  var common = words.slice(1).reduce(function (acc, w) { return sharedWords12_(acc, w); }, words[0]);
  while (common.length && EDGE_WORDS_12.indexOf(common[0].toLowerCase()) !== -1) common = common.slice(1);
  while (common.length && EDGE_WORDS_12.indexOf(common[common.length - 1].toLowerCase()) !== -1) common = common.slice(0, -1);
  if (!common.length) return labels[0] + ' and ' + (labels.length - 1) + ' more';
  common[common.length - 1] = plural12_(common[common.length - 1]);
  return common.join(' ');
}

/** Two module tabs with the same name each get a letter: "Module 1 Quiz A", "Module 1 Quiz B". */
function letterRepeats12_(names, lettered) {
  var count = {}, seen = {};
  names.forEach(function (n, i) { if (lettered[i]) count[n.toLowerCase()] = (count[n.toLowerCase()] || 0) + 1; });
  return names.map(function (n, i) {
    var key = n.toLowerCase();
    if (!lettered[i] || (count[key] || 0) < 2) return n;
    var k = seen[key] || 0; seen[key] = k + 1;
    return n + ' ' + (k < 26 ? String.fromCharCode(65 + k) : k + 1);
  });
}

/** Characters Sheets and Excel refuse in a tab name, spaces tidied. */
function cleanName12_(raw) {
  return String(raw || '').replace(/[\[\]:*?\/\\]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').trim();
}

/** A name (without letters) no other tab with the same letters has; records it in `used`. */
function uniqueName12_(prefix, raw, used) {
  var base = cleanName12_(raw).slice(0, TAB_NAME_LIMIT_12).replace(/'+$/, '').trim() || 'Untitled';
  var name = base;
  for (var n = 2; used[(prefix + name).toLowerCase()]; n++) {
    var suffix = ' (' + n + ')';
    name = base.slice(0, TAB_NAME_LIMIT_12 - suffix.length).trim() + suffix;
  }
  used[(prefix + name).toLowerCase()] = true;
  return name;
}

/** The link's words: "Module 1 Quiz Settings Tab", or "Module 1 Quiz Settings Tab A". */
function settingsTabLinkText12_(name) {
  var m = /^(Module \d+ (?:Assignment|Discussion|Quiz)) ([A-Z])$/.exec(name);
  return m ? m[1] + ' Settings Tab ' + m[2] : name + ' Settings Tab';
}

/** The template kind a template tab's name is for, or ''. */
function templateKind12_(tabName) {
  if (/classic/i.test(tabName)) return 'Classic Quiz';
  if (/\bnew\b/i.test(tabName) && /quiz/i.test(tabName)) return 'New Quiz';
  if (/discussion/i.test(tabName)) return 'Discussion';
  if (/assignment/i.test(tabName)) return 'Assignment';
  return '';
}
function templatePrefix12_(tabName) {
  var k = templateKind12_(tabName);
  return k ? KIND_PREFIX_12[k] + ' - ' : '';
}
function prefixKind12_(prefix) {
  for (var k in KIND_PREFIX_12) if (KIND_PREFIX_12[k] + ' - ' === prefix) return k;
  return '';
}
