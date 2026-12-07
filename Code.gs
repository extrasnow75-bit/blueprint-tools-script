/**
 * ================================================================
 * BLUEPRINT TOOLS  |  'Add Activity Titles, Tools, Due Date Headers, & Times'
 * ================================================================
 * Last updated on 2026-12-08 at 00:55 MST
 * ================================================================
 */
var BP_VER_Code = '2026-12-08 00:55';  // keep equal to "Last updated on" above; Code14.gs reads it

const RED       = '#ff0000';
const DEEP_BLUE = '#0033a0';
const BLACK     = '#000000';
const GREY_CHIP = '#e8eaed'; // the OLD Canvas-tool highlight. No longer applied —
                             // kept only so _clearGreyChip can recognise and
                             // remove it from Blueprints built before the marker.
const FONT      = 'Arial';
// ── SPACING (measured from the Blueprint template, 2026-09-04) ────
// The template builds its white space out of paragraph SPACING, not out of
// blank paragraphs: every one of its 14 due-by headers has a NON-blank
// paragraph immediately above it, and the room comes from a 20pt space-before.
// Headers this tool inserted carried no spacing at all, which is why they read
// as crowded no matter how many empty paragraphs sat nearby. Docs stores these
// as twips (20 per point); these are the template's own values converted to
// the points DocumentApp expects.
const DUE_SPACE_BEFORE         = 20;    // above a "Due by ..." header
const DUE_SPACE_AFTER          = 1;     // below it
const TITLE_SPACE_BEFORE       = 35;    // above an activity title ...
const TITLE_SPACE_AFTER_HEADER = 15;    // ... unless it sits under a due header
const LINE_SPACE_AFTER         = 3;     // "Estimated time:" and the tool line
const RIGHT_INDENT             = 10.5;  // due headers and the directions line
// A due-by marker line, in either of the two shapes a Blueprint can hold: the
// template's placeholder, whose day sits in a dropdown chip and so reads as
// empty ("Due by  at 11:59 p.m. Mountain Time"), and a header this tool inserted,
// which carries a real day. Keying on the fixed wording catches both.
const DUE_HEADER_RE = /due by\b.*mountain time/i;
// The pattern that authorises DELETION, and it is deliberately much stricter
// than the one above. DUE_HEADER_RE only decides what gets a blue border, so
// being permissive there costs nothing. Here a false positive destroys the
// user's writing, so the line must START with "Due by" and carry no more than a
// short tail — enough for "Unpublished Text Header in Canvas" or a trailing
// "Display header as:" chip, nowhere near enough for a sentence.
//
// The case this exists to refuse: a Directions paragraph reading "Submit your
// draft to the dropbox. This is due by Sunday at 11:59 p.m. Mountain Time."
// It matches DUE_HEADER_RE and must never be deleted.
const DUE_MARKER_RE = /^\s*due by\b[^.]{0,20}?\bat 11:59 p\.m\. mountain time\b.{0,60}$/i;
// The placeholder's companion chip, for the case where it is its own paragraph
// rather than a right-tabbed run on the due-by line.
const DISPLAY_AS_RE = /display header as/i;
// A Course Pattern Table row whose cells are merged into one full-width cell
// ("Module #.1: [Title]") is not an activity but a Canvas text header. It is
// built above the next activity row in every module, with "#" replaced by the
// module number:
//
//   Module 3.1: [Title]\t\t{Display header as:}     blue Heading 3, borders
//
// See isTextHeaderRow_.
// The "Text Header Display" option that means "not decided yet". Headers are
// built with it unless the sidebar picks one choice for the whole course.
const DISPLAY_CHOICE_DEFAULT = 'Display header as:';
// The Canvas-tool line (2026-11, matching the template and the Canvas
// Extractor): the tool name is a dropdown smart chip from the Development tab's
// "Tool/Page" list, followed by "; Link to settings tab" in bold red — except
// Page, which has no settings tab and is the chip alone:
//
//   {Assignment}; Link to settings tab
//   {Page}
//
// The black circle (⏺) that used to follow the tool name is gone. Lines that
// still carry it, in any of its earlier forms, are recognised and upgraded.
// The chip handling, the suffix rule (toolLineSuffix) and the line parser
// (parseToolLineText_) live in Code16.gs. DocumentApp cannot see chips,
// so this tool writes the line as bold red text and Code16.gs turns the
// name into a chip once the run is saved.
// The complete set of Canvas tools a slot may be tagged with. These strings are
// load-bearing downstream — they are the DIRECTION_OPTIONS keys in Code2.gs and
// the normaliseToolKey values in Sidebar5 — so they must match exactly.
const CANVAS_TOOL_OPTIONS = [
  'Assignment',
  'Assignment (Not Graded)',
  'Discussion',
  'Page',
  'Quiz (Classic)',
  'Quiz (New)'
];
// Sentinel the pre-flight panel sends when a tool cell should stay untagged.
// The slot is not left blank — it keeps the TOOL_PLACEHOLDER line, so the
// designer still sees a prompt to pick a tool by hand.
const TOOL_LEAVE_UNCHANGED = '[Leave unchanged]';
// The un-set tool name. setNearbyTool swaps this for a real tool when one is
// known; until then it stays put, marked like any tagged tool.
const TOOL_PLACEHOLDER = 'Select Tool';
// Upper bound on modules, enforced server-side in processBlueprint. Matches the
// max="52" on the sidebar's numModules input (one module per week, a full year).
const MAX_MODULES = 52;
// ── MENU ──────────────────────────────────────────────────────────
function onOpen() {
  DocumentApp.getUi()
    .createMenu('🎓 Blueprint Tools')
    // Position 1: sets up the project (links documents, fills in the course
    // identity) before any of the tools below build into the blueprint.
    // See docs/dev-handoff/HANDOFF.md section 3 for the full menu order.
    .addItem('Setup Assistant',                 'showLinkDocsSidebar10')
    .addSeparator()
    .addItem('Add Activity Titles, Tools, Due Date Headers, & Times', 'showSidebar')
    // Position 2, directly under the tool that creates the headings and slots
    // it writes into. Replaces "Add Module Titles & Module Dates (Beta)", whose
    // title half now lives here and whose dates half became the Specialty Tool
    // below — see project_blueprint_designmap_dev_tab.md, section 3.
    // Separated like every other pair below it. The first item's name is long
    // enough to wrap, and without a rule between the two there is no telling
    // where it ends and this one begins.
    .addSeparator()
    .addItem('Design Map → Dev Tab (Module Titles, Objectives, & More)',
                                                       'showDesignMapSidebar9')
    .addSeparator()
    .addItem('Create Model Module',                    'showModelModuleNoAiSidebar')
    .addSeparator()
    .addItem('Deploy Activity Directions',             'showDirectionsSidebar')
    .addSeparator()
    .addItem('Time Estimator',                         'showTimeEstimatorSidebar')
    .addSeparator()
    // Positions 7 and 8 in the final order: Draft makes the tabs, Deploy links them.
    .addItem('Draft Settings Tables',                  'showDraftSidebar12')
    .addSeparator()
    .addItem('Deploy Settings Tables',                 'showDeploySidebar11')
    .addSeparator()
    .addItem('Specialty Tool: Add Module Dates &/or Holiday Modules',
                                                       'showModuleDatesSidebar8')
    .addSeparator()
    .addItem('Development Status Check',               'showStatusSidebar13')
    .addSeparator()
    .addItem('Create Video List',                      'showVideoListSidebar15')
    .addSeparator()
    .addItem('Specialty Tool: Set Up a Gemini Notebook', 'showSetupNotebookSidebar17')
    .addSeparator()
    // Second from the bottom, directly above KB Article.
    .addItem('Maintenance: Blueprint Tools Version Check', 'showVersionDialog14')
    .addSeparator()
    .addItem('Help: KB Article',                       'showKbArticle')
    .addToUi();
}
function showSidebar() {
  const html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('Add Activity Titles, Tools, Due Date Headers, & Times')
    .setWidth(320);
  DocumentApp.getUi().showSidebar(html);
}
// ── KB ARTICLE ────────────────────────────────────────────────────
// A menu can't open a URL directly, so show a small dialog that opens the
// Knowledge Base article in a new tab (with a click-through link as a fallback
// in case the browser blocks the automatic pop-up).
const KB_ARTICLE_URL =
  'https://boisestateecampus.atlassian.net/wiki/spaces/EKB/pages/5133959171/Blueprint+Tools';
function showKbArticle() {
  const url  = KB_ARTICLE_URL;
  const html = HtmlService.createHtmlOutput(
      '<div style="font-family:Arial,sans-serif;font-size:13px;color:#333;padding:4px 2px;">' +
      '<p style="margin:0 0 12px;">Opening the Blueprint Tools Knowledge Base article in a new tab&hellip;</p>' +
      '<p style="margin:0;">If it doesn’t open, ' +
      '<a href="' + url + '" target="_blank" rel="noopener" style="color:#0033a0;font-weight:bold;">' +
      'click here to open the KB Article &rarr;</a></p>' +
      '<script>try{window.open(' + JSON.stringify(url) + ',"_blank","noopener");}catch(e){}</script>' +
      '</div>')
    .setWidth(340)
    .setHeight(120);
  DocumentApp.getUi().showModalDialog(html, 'KB Article');
}
// ── MAIN ──────────────────────────────────────────────────────────
function processBlueprint(params) {
  // The sidebar's max="52" and parseInt are client-side only — google.script.run
  // is callable directly, so the bound has to hold here too. An unbounded value
  // drives the createModule/deleteModule loops below past the 6-minute limit and
  // leaves a half-built Development tab behind.
  const requested = Number(params.numModules);
  if (!Number.isInteger(requested) || requested < 1 || requested > MAX_MODULES)
    throw new Error(`Number of modules must be a whole number from 1 to ${MAX_MODULES}.`);
  // Deleting modules removes everything in them, so a lower number than the
  // Development tab has now needs the sidebar's confirmation, which names
  // that count. A stale confirmation (the tab changed since the sidebar
  // asked) or a direct call without one stops here, before anything changes.
  // Checked before prepareDevTabForEdit_ so nothing has been touched yet;
  // module headings are plain text, so the chips do not affect the count.
  {
    const dev = collectTabs(DocumentApp.getActiveDocument())
      .find(t => /\bdevelopment\b/i.test(t.title));
    const now = dev ? countExistingModules(dev.body) : 0;
    if (requested < now && Number(params.confirmModulesNow) !== now) {
      throw new Error(`The Development tab has ${now} modules. Running with ${requested} would ` +
        `delete Modules ${requested + 1}–${now} and everything in them. Nothing was changed. ` +
        `Click Run Again, then confirm when asked, or enter ${now} or more.`);
    }
  }
  // Turns the Development tab's tool and icon smart chips back into text so
  // this run can see them (Code16.gs). applySmartChips_ at the end turns
  // them back into chips.
  const doc  = prepareDevTabForEdit_();
  const tabs = collectTabs(doc);
  const designTab = tabs.find(t => /\bdesign\b/i.test(t.title));
  const devTab    = tabs.find(t => /\bdevelopment\b/i.test(t.title));
  if (!designTab || !devTab)
    throw new Error('Could not find "Design" and/or "Development" tabs.');
  // Customize flags. Absent means ON, so an older caller (or a direct
  // google.script.run call) behaves exactly as it did before this panel
  // existed. Coerced with !== false rather than a truthy test so a literal
  // false is the only thing that switches an item off.
  const doTitles = params.doTitles     !== false;
  const doTools  = params.doTools      !== false;
  const doTimes  = params.doTimes      !== false;
  const doDue    = params.doDueHeaders !== false;
  if (!doTitles && !doTools && !doTimes && !doDue)
    throw new Error('Nothing to do — tick at least one item in the Customize menu.');
  // The checkbox is the master switch and the dropdown only says HOW, so an
  // unticked box wins over its select. The sidebar disables the select to match,
  // but google.script.run is callable directly, so the rule has to hold here too.
  if (!doTimes) params.timeEstimates = false;
  // params.numbered is deliberately NOT forced off with doTitles. Unticking
  // "activity titles" means "do not rewrite a title that already exists"; a
  // slot this run has to CREATE has no existing text to preserve and still
  // needs to match its numbered neighbours. Its select stays enabled to match.
  params.doTitles = doTitles;
  params.doTools  = doTools;
  params.doTimes  = doTimes;
  params.doDueHeaders = doDue;

  // A tool mapping on a run that is not writing tools would be silently
  // ignored downstream; drop it here so parseCoursePattern reports the raw
  // cells as unrecognized and the summary says so.
  const activities = parseCoursePattern(designTab.body, doTools ? params.toolOverrides : null);
  if (activities.length === 0)
    throw new Error('No activities found in the course pattern table.');
  const stats      = { created: 0, deleted: 0, filled: 0, tools: 0, slotsDeleted: 0,
                       headers: 0, headersRemoved: 0, textHeaders: 0, textHeaderNames: [],
                       headerSlotsRemoved: 0, headerSlotsKept: [], slotsKept: [] };
  const numModules = requested;
  const existing   = countExistingModules(devTab.body);
  for (let m = existing; m > numModules; m--) {
    deleteModule(devTab.body, m);
    stats.deleted++;
  }
  const afterMod  = Math.min(existing, numModules);
  let   insertIdx = findModuleInsertionPoint(devTab.body, afterMod);
  // Modules created THIS run, tracked by number. A slot inside one of these has
  // no designer text to protect — the same reasoning insertActivitySlot already
  // applies to a slot added to an existing module — so fillSlot must write its
  // title regardless of doTitles, or a Customize run that also grows the module
  // count leaves brand-new headings reading the literal "Activity Title"
  // placeholder forever, with nothing to distinguish them from real content.
  const createdModules = new Set();
  for (let m = afterMod + 1; m <= numModules; m++) {
    insertIdx = createModule(devTab.body, m, params, insertIdx, activities);
    createdModules.add(m);
    stats.created++;
  }
  for (let m = 1; m <= numModules; m++) {
    processModule(devTab.body, m, activities, params, stats, createdModules.has(m));
  }
  // Add blue top/bottom borders to every due-by header in the Development tab.
  // Paragraph borders are single-valued style attributes, so re-applying the
  // same spec to a header that already has it is a harmless no-op — which lets
  // us border all headers uniformly without tracking which are new.
  // Must be last: it persists the document (saveAndClose) so the Docs API can
  // read the freshly inserted headers.
  //
  // Gated on doDue for two reasons. It is the only part of this tool that needs
  // the Docs ADVANCED SERVICE, which is unavailable on some accounts — so a run
  // with due headers switched off now completes there instead of erroring at
  // the very end. And with no headers inserted there is nothing new to border.
  const docId = doc.getId();
  if (doDue) applyDueHeaderBorders(doc, devTab.title, stats.textHeaderNames);
  else       doc.saveAndClose();
  // Tool names and icon labels → smart chips, and every tool line brought to
  // the current form (no ⏺; Page is the chip alone). Runs whatever the
  // Customize boxes say: it changes how the lines look, not what they say.
  const chipNote = applySmartChips_(docId, devTab.title);
  const summary  = buildSummary(stats, params, activities, numModules);
  return chipNote ? summary + '\n\n' + chipNote : summary;
}
// ── COLLECT TABS ──────────────────────────────────────────────────
function collectTabs(doc) {
  const result = [];
  function walk(tab) {
    result.push({ title: tab.getTitle(), body: tab.asDocumentTab().getBody() });
    tab.getChildTabs().forEach(walk);
  }
  doc.getTabs().forEach(walk);
  return result;
}
// ── PARSE COURSE PATTERN TABLE ────────────────────────────────────
/**
 * Reads the Course Pattern Table into activity records.
 *
 * @param {GoogleAppsScript.Document.Body} body  the Design tab body
 * @param {Object} [toolOverrides]  user picks from the sidebar's pre-flight
 *   panel, keyed by LOWERCASED raw cell text → canonical tool name (or
 *   TOOL_LEAVE_UNCHANGED). Keying by cell text rather than activity name means one
 *   pick resolves every row that shares the same spelling.
 * @returns {Array<{name, tool, rawTool, dueDay, time, textHeaders}>}  `tool` is
 *   null when the cell was blank OR unrecognized and unresolved; `rawTool` keeps
 *   the original cell text so callers can tell those two cases apart.
 *   `textHeaders` lists the text-header rows just above this activity (see
 *   isTextHeaderRow_); they are not activities and take no slot. Header
 *   rows with no activity below them are listed in the array's own
 *   `unplacedHeaders` property.
 */
function parseCoursePattern(body, toolOverrides) {
  const overrides  = toolOverrides || {};
  const activities = [];
  activities.unplacedHeaders = [];
  activities.textHeaderRows  = [];   // every header row found, for the summary
  activities.dayFixes        = [];   // misspelled due days read anyway ("By Frday" → Friday)
  activities.dayUnknown      = [];   // due-day cells that could not be read ("By ??")
  for (const table of body.getTables()) {
    if (table.getNumRows() < 2) continue;
    const headerRow = table.getRow(0);
    const numCells  = headerRow.getNumCells();
    if (numCells < 2) continue;
    let actCol = -1, toolCol = -1, dayCol = -1, timeCol = -1;
    for (let c = 0; c < numCells; c++) {
      const h = headerRow.getCell(c).getText().toLowerCase();
      if      (actCol  < 0 && (h.includes('activity') || h.includes('assessment'))) actCol  = c;
      else if (toolCol < 0 && (h.includes('tool') || h.includes('canvas')))         toolCol = c;
      else if (dayCol  < 0 && (h.includes('due') || h.includes('day')))             dayCol  = c;
      else if (timeCol < 0 && (h.includes('time') || h.includes('estimate')))       timeCol = c;
    }
    if (actCol < 0) continue;
    let pendingHeaders = [];
    for (let r = 1; r < table.getNumRows(); r++) {
      const row  = table.getRow(r);
      const n    = row.getNumCells();
      const name = actCol < n ? row.getCell(actCol).getText().trim() : '';
      if (!name) continue;
      if (isTextHeaderRow_(row, actCol, n)) { pendingHeaders.push(name); activities.textHeaderRows.push(name); continue; }
      const rawTool = toolCol < n ? row.getCell(toolCol).getText().trim() : '';
      let   tool    = normalizeToolName(rawTool);
      // A non-empty cell we couldn't interpret may have been resolved by the
      // user in the pre-flight panel. Validate the pick against the canonical
      // list so a stale or hand-edited value can't inject an unknown tool name.
      if (!tool && rawTool) {
        const picked = overrides[rawTool.toLowerCase()];
        if (picked && CANVAS_TOOL_OPTIONS.indexOf(picked) !== -1) tool = picked;
      }
      activities.push({
        name,
        tool,
        rawTool,
        dueDay: readDueDayCell_(dayCol < n ? row.getCell(dayCol).getText().trim() : '', name, activities),
        time:   timeCol < n ? row.getCell(timeCol).getText().trim() : '',
        textHeaders: pendingHeaders
      });
      pendingHeaders = [];
    }
    Array.prototype.push.apply(activities.unplacedHeaders, pendingHeaders);
  }
  return activities;
}
/**
 * True when a Course Pattern Table row is a text header: its Activity cell is
 * merged across the columns beside it, as in the template's
 * "Module #.1: [Title]" rows. A merged cell has a column span over 1; the cells
 * it swallowed have a span of 0. An activity row that is simply not filled in
 * yet has no merged cells, so it is never mistaken for a header.
 */
function isTextHeaderRow_(row, actCol, numCells) {
  try {
    if (row.getCell(actCol).getColSpan() > 1) return true;
    // Merged from a column to the left of the Activity column.
    for (let c = actCol + 1; c < numCells; c++) if (row.getCell(c).getColSpan() !== 0) return false;
    return numCells > actCol + 1;
  } catch (e) {
    return false;   // getColSpan unavailable: treat as an activity, as before
  }
}
/** Reads a Due Day cell, noting misspellings it fixed and cells it could not read. */
function readDueDayCell_(text, name, activities) {
  if (!text) return null;
  const day = parseDueDay(text);
  if (day) {
    if (!DAY_ALIASES.some(([re]) => re.test(text))) activities.dayFixes.push(`"${text}" → ${day} (${name})`);
    return day;
  }
  activities.dayUnknown.push(`"${text}" (${name})`);
  return null;
}
// ── PRE-FLIGHT: UNRECOGNIZED TOOL CELLS ───────────────────────────
/**
 * Sidebar-callable. Scans the Course Pattern Table for Canvas Tool cells that
 * normalizeToolName cannot interpret, so the user can map them to a real tool
 * BEFORE the run rather than discovering a missing tool line afterwards.
 *
 * An unrecognized cell is otherwise silent: the activity simply gets no tool
 * line, and the summary still reports success. That is how "Assignment
 * (Ungraded)" went unnoticed.
 *
 * Blank cells are NOT reported — a row with no Canvas tool is legitimate, and
 * flagging it would nag on every run.
 *
 * Results are grouped by cell text, so a spelling used by six activities is one
 * dropdown, not six.
 *
 * @returns {{unrecognized: Array<{rawTool: string, activities: string[]}>,
 *            toolOptions: string[], leaveUnchanged: string, error?: string}}
 */
function scanCoursePatternTools() {
  const base = { unrecognized: [], toolOptions: CANVAS_TOOL_OPTIONS, leaveUnchanged: TOOL_LEAVE_UNCHANGED };
  const doc  = DocumentApp.getActiveDocument();
  const tabs = collectTabs(doc);
  // How many modules the Development tab has now, so the sidebar can start the
  // module count there and ask before a lower number deletes modules.
  const devTab = tabs.find(t => /\bdevelopment\b/i.test(t.title));
  if (devTab) base.existingModules = countExistingModules(devTab.body);
  const designTab = tabs.find(t => /\bdesign\b/i.test(t.title));
  if (!designTab) {
    // Non-fatal: the sidebar still opens and Run reports the missing tab.
    base.error = 'Could not find a "Design" tab in this document.';
    return base;
  }

  const byCell = {};
  const order  = [];
  for (const act of parseCoursePattern(designTab.body)) {
    if (act.tool || !act.rawTool) continue;   // recognized, or legitimately blank
    const key = act.rawTool.toLowerCase();
    if (!byCell[key]) {
      byCell[key] = { rawTool: act.rawTool, activities: [] };
      order.push(key);
    }
    byCell[key].activities.push(act.name);
  }

  base.unrecognized = order.map(k => byCell[k]);
  Logger.log('scanCoursePatternTools: %s unrecognized tool cell(s).', base.unrecognized.length);
  return base;
}
// ── NORMALIZE TOOL NAME ───────────────────────────────────────────
function normalizeToolName(raw) {
  const t = raw.toLowerCase().trim();
  if (!t) return null;
  // Designers write this cell several ways — "Assignment (Ungraded)",
  // "Assignment (Not Graded)", "non-graded". All normalize to the official
  // Canvas marker "Assignment (Not Graded)", which is a DISTINCT tool type
  // downstream: it has its own direction menu in Code2.gs (DIRECTION_OPTIONS)
  // and its own key in Sidebar5's normaliseToolKey. Falling through to plain
  // 'Assignment' silently offers the graded-assignment directions instead.
  //
  // "Ungraded" is only ever a qualifier on an ASSIGNMENT. A cell that names a
  // different tool — "Discussion (Ungraded)", "Page (Ungraded)" — keeps that
  // tool, so the check is gated on no other tool being named. Without the gate
  // it swallows every ungraded cell and rewrites discussions as assignments.
  // Anchored on \b so the Feedback column's "Auto graded" can never match.
  const ungraded = /\b(un|non[- ]?|not )graded\b/.test(t);
  if (ungraded && !/discussion|page|quiz/.test(t))       return 'Assignment (Not Graded)';
  if (t.includes('assignment'))                          return ungraded ? 'Assignment (Not Graded)' : 'Assignment';
  if (t.includes('discussion'))                          return 'Discussion';
  if (t.includes('page'))                                return 'Page';
  if (t.includes('quiz') && t.includes('new'))           return 'Quiz (New)';
  if (t.includes('quiz'))                                return 'Quiz (Classic)';
  return null;
}
// ── PARSE DUE DAY ─────────────────────────────────────────────────
const DAY_ALIASES = [
  [/\bthursday\b/i,  'Thursday'],  [/\btuesday\b/i,   'Tuesday'],
  [/\bsaturday\b/i,  'Saturday'],  [/\bwednesday\b/i, 'Wednesday'],
  [/\bmonday\b/i,    'Monday'],    [/\bsunday\b/i,    'Sunday'],
  [/\bfriday\b/i,    'Friday'],    [/\bthurs\b/i,     'Thursday'],
  [/\btues\b/i,      'Tuesday'],   [/\bthur\b/i,      'Thursday'],
  [/\bwed\b/i,       'Wednesday'], [/\bmon\b/i,       'Monday'],
  [/\bfri\b/i,       'Friday'],    [/\bsat\b/i,       'Saturday'],
  [/\bsun\b/i,       'Sunday'],    [/\bthu\b/i,       'Thursday'],
  [/\btue\b/i,       'Tuesday']
];
function parseDueDay(text) {
  if (!text) return null;
  for (const [re, full] of DAY_ALIASES) {
    if (re.test(text)) return full;
  }
  return fuzzyDueDay_(text);
}
// Common misspellings: "Frday", "Wensday", "Thrusday", "Tusday", "Satruday".
// A word that starts with the day's first letter and is at most two letter
// edits away (a swap of two neighbours counts as one) is read as that day.
// Anything further off ("ZxhHGday", "??") is not a day and is reported.
const DAY_NAMES_ = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function fuzzyDueDay_(text) {
  const words = String(text).toLowerCase().match(/[a-z]{4,}/g) || [];
  let best = null, bestD = 3;
  for (const w of words) {
    for (const day of DAY_NAMES_) {
      const d = day.toLowerCase();
      if (w[0] !== d[0]) continue;
      const dist = dayEditDistance_(w, d);
      if (dist < bestD) { best = day; bestD = dist; }
    }
  }
  return best;
}
// Letter edits between two words: add, remove, change, or swap two neighbours.
function dayEditDistance_(a, b) {
  const d = [];
  for (let i = 0; i <= a.length; i++) { d.push([i]); for (let j = 1; j <= b.length; j++) d[i].push(i ? 0 : j); }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
// ── DUE DAY GROUPS ────────────────────────────────────────────────
function getDueDayGroups(activities) {
  const groups = [], seen = new Set();
  for (let i = 0; i < activities.length; i++) {
    const day = activities[i].dueDay;
    if (!day || seen.has(day)) continue;
    seen.add(day);
    groups.push({ day, startIndex: i });
  }
  return groups;
}
// The Development tab's module count, for the sidebar (null with no such tab).
function countDevModules() {
  const dev = collectTabs(DocumentApp.getActiveDocument())
    .find(t => /\bdevelopment\b/i.test(t.title));
  return dev ? countExistingModules(dev.body) : null;
}
// ── COUNT EXISTING MODULES ────────────────────────────────────────
function countExistingModules(body) {
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  let count = 0;
  for (const p of body.getParagraphs()) {
    if (p.getHeading() === H2 && /^Module\s+\d+[:\s]/i.test(p.getText().trim())) count++;
  }
  return count;
}
// ── FIND MODULE INSERTION POINT ───────────────────────────────────
function findModuleInsertionPoint(body, afterModNum) {
  if (afterModNum <= 0) return -1;
  const paras = body.getParagraphs();
  const H2    = DocumentApp.ParagraphHeading.HEADING2;
  const modRe = new RegExp(`^Module\\s+${afterModNum}[:\\s]`, 'i');
  let inMod   = false;
  for (let i = 0; i < paras.length; i++) {
    if (paras[i].getHeading() !== H2) continue;
    const t = paras[i].getText().trim();
    if (modRe.test(t)) { inMod = true; continue; }
    if (inMod) return i;
  }
  return -1;
}
// ── INDENTATION ───────────────────────────────────────────────────
// There is deliberately no getTemplateIndent(). It read module 1's first slot
// and fell back to 36pt, but `getIndentStart() || 36` treats a legitimate ZERO
// indent as "unset" - and zero is exactly what the current template specifies
// (every H4 in it carries an explicit left=0, firstLine=0). So a correctly
// formatted Blueprint was pushed to a half-inch indent, which showed from
// Module 8 on because the template ships 7 modules and everything past them is
// built by createModule.
//
// Every line this tool writes is now zeroed EXPLICITLY rather than left alone:
// omitting the call would preserve the legacy indent in Blueprints built on the
// older template, where the indent is real and no longer wanted.
function zeroIndent_(para) {
  para.setIndentStart(0);
  para.setIndentFirstLine(0);
  return para;
}
// ── CREATE MODULE ─────────────────────────────────────────────────
function createModule(body, modNum, params, insertIdx, activities) {
  const H2     = DocumentApp.ParagraphHeading.HEADING2;
  const H3     = DocumentApp.ParagraphHeading.HEADING3;
  const H4     = DocumentApp.ParagraphHeading.HEADING4;
  const NORMAL = DocumentApp.ParagraphHeading.NORMAL;
  let   idx    = insertIdx;
  function add(text) {
    return (idx < 0) ? body.appendParagraph(text) : body.insertParagraph(idx++, text);
  }
  // Module heading — H2, bold
  const hPara = add(`Module ${modNum}: Title (start date - end date)`);
  hPara.setHeading(H2);
  hPara.setSpacingBefore(0);
  hPara.setSpacingAfter(0);
  _fmt(hPara.editAsText(), { font: FONT, bold: true });
  // Module overview — H3, NOT bold, Arial 15pt, black
  const ovPara = add(`Module ${modNum} Overview`);
  ovPara.setHeading(H3);
  ovPara.setSpacingBefore(3);
  ovPara.setSpacingAfter(1);
  _fmt(ovPara.editAsText(), { font: FONT, size: 15, bold: false, color: BLACK });
  // Refer-to note — Normal text, Arial 11pt, black, not italic
  const refPara = add('[Refer to the Template Blueprint Customization by Program document to populate this section.]');
  refPara.setHeading(NORMAL);
  _fmt(refPara.editAsText(), { font: FONT, size: 11, bold: false, italic: false, color: BLACK });
  // Activity slots — one per activity in the course pattern table
  for (let slot = 1; slot <= activities.length; slot++) {
    const prefix = params.numbered ? `${modNum}.${String(slot).padStart(2,'0')} ` : '';
    // Activity title — H4, Arial 15pt, black, NOT bold, NOT italic
    const aPara = add(`${prefix}Activity Title`);
    aPara.setHeading(H4);
    zeroIndent_(aPara);
    aPara.setSpacingBefore(TITLE_SPACE_BEFORE);
    _fmt(aPara.editAsText(), { font: FONT, size: 15, bold: false, italic: false, color: BLACK });
    // Estimated time
    const ePara = add('Estimated time:');
    ePara.setHeading(NORMAL);
    zeroIndent_(ePara);
    ePara.setSpacingAfter(LINE_SPACE_AFTER);
    _fmt(ePara.editAsText(), { font: FONT, size: 11, italic: true });
    // Select Tool; Link to settings tab  (the name becomes a chip at the end of the run)
    const tPara = add(TOOL_PLACEHOLDER + toolLineSuffix(TOOL_PLACEHOLDER));
    tPara.setHeading(NORMAL);
    zeroIndent_(tPara);
    tPara.setSpacingAfter(LINE_SPACE_AFTER);
    _fmtToolLine(tPara);
    // Directions
    const dPara = add('Directions go here\u2026');
    dPara.setHeading(NORMAL);
    zeroIndent_(dPara);
    dPara.setIndentEnd(RIGHT_INDENT);
    _fmt(dPara.editAsText(), { font: FONT, size: 11 });
  }
  // Spacer between modules
  const spacer = add('');
  spacer.setHeading(NORMAL);
  return idx;
}
// ── DELETE MODULE ─────────────────────────────────────────────────
function deleteModule(body, modNum) {
  const paras = body.getParagraphs();
  const H2    = DocumentApp.ParagraphHeading.HEADING2;
  const modRe = new RegExp(`^Module\\s+${modNum}[:\\s]`, 'i');
  let start = -1, end = paras.length;
  for (let i = 0; i < paras.length; i++) {
    if (paras[i].getHeading() !== H2) continue;
    const t = paras[i].getText().trim();
    if (modRe.test(t) && start < 0) { start = i; continue; }
    if (start >= 0) { end = i; break; }
  }
  if (start < 0) return;
  for (let i = end - 1; i >= start; i--) {
    try { paras[i].removeFromParent(); } catch(e) {}
  }
}
// ── PROCESS ONE MODULE ────────────────────────────────────────────
function processModule(body, modNum, activities, params, stats, isNewModule) {
  const slots     = getSlotsInModule(body, modNum);
  const slotParas = [];
  // A Blueprint built before 2026-12-07 has an activity slot for each merged
  // "Module #.1: [Title]" row, because those rows used to count as
  // activities. They are text headers now and take no slot. Filling slots by
  // position with that old slot still in place would put every activity's
  // directions under the NEXT activity's title. So the old header slot is
  // taken out of the count first: deleted when it holds only placeholders,
  // otherwise left exactly as it is and listed in the summary.
  const headerKeys = textHeaderSlotKeys_(activities, modNum);
  const live = [];
  for (const s of slots) {
    if (headerKeys.has(slotTitleKey_(s.para.getText()))) {
      if (slotHasDesignerContent_(body, s.para)) {
        stats.headerSlotsKept.push(`Module ${modNum}: "${s.para.getText().trim()}"`);
      } else {
        removeSlot(body, s.para);
        stats.headerSlotsRemoved++;
      }
      continue;
    }
    live.push(s.para);
  }
  for (let i = 0; i < live.length; i++) {
    const para = live[i];
    if (i < activities.length) {
      fillSlot(body, para, modNum, i + 1, activities[i], params, stats, isNewModule);
      slotParas.push(para);
    } else if (slotHasDesignerContent_(body, para)) {
      // A slot past the end of the pattern table that someone has written in
      // is never deleted silently. It stays; the summary names it.
      stats.slotsKept.push(`Module ${modNum}: "${para.getText().trim()}"`);
    } else {
      removeSlot(body, para);
      stats.slotsDeleted++;
    }
  }
  slots.length = live.length;   // getIndexAfterSlots below counts only real slots
  for (let i = 0; i < live.length; i++) slots[i] = { slotNum: i + 1, para: live[i] };
  if (activities.length > slots.length) {
    let idx = getIndexAfterSlots(body, modNum, slots);
    for (let s = slots.length + 1; s <= activities.length; s++) {
      const result = insertActivitySlot(body, modNum, s, activities[s - 1], params, idx, stats);
      idx = result.idx;
      slotParas.push(result.h4Para);
    }
  }
  // Gated here rather than inside placeDueHeaders so the collect/remove pass
  // never runs either: with the box unticked the module's original markers,
  // and any text headers, are left untouched.
  if (params.doDueHeaders !== false) {
    placeDueHeaders(body, slotParas, activities, params, stats, modNum);
  }
}
// ── GET INDEX AFTER LAST SLOT ─────────────────────────────────────
function getIndexAfterSlots(body, modNum, slots) {
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const H4 = DocumentApp.ParagraphHeading.HEADING4;
  if (slots.length > 0) {
    const lastH4 = slots[slots.length - 1].para;
    const start  = body.getChildIndex(lastH4);
    let lastIdx  = start;
    // Hoisted: this loop only walks forward and never inserts, so re-reading the
    // child count every iteration is a round trip that returns the same number.
    const n = body.getNumChildren();
    for (let i = start + 1; i < n; i++) {
      const child = body.getChild(i);
      if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) break;
      const para = child.asParagraph();
      const h    = para.getHeading();
      if (h === H2 || h === H3 || h === H4) break;
      if (!para.getText()) break; // stop before empty spacer between modules
      lastIdx = i;
    }
    return lastIdx + 1;
  }
  // No existing slots: insert before next module's H2 (or end of body)
  const modRe = new RegExp(`^Module\\s+${modNum}[:\\s]`, 'i');
  const n = body.getNumChildren();
  let inModule = false, lastIdx = 0;
  for (let i = 0; i < n; i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) {
      if (inModule) lastIdx = i;
      continue;
    }
    const para = child.asParagraph();
    if (para.getHeading() === H2) {
      if (modRe.test(para.getText().trim())) { inModule = true; lastIdx = i; continue; }
      if (inModule) return i;
    }
    if (inModule) lastIdx = i;
  }
  return lastIdx + 1;
}
// ── INSERT A NEW ACTIVITY SLOT AT INDEX ───────────────────────────
function insertActivitySlot(body, modNum, slotNum, activity, params, insertIdx, stats) {
  const H4     = DocumentApp.ParagraphHeading.HEADING4;
  const NORMAL = DocumentApp.ParagraphHeading.NORMAL;
  let idx = insertIdx;
  function ins(text) { return body.insertParagraph(idx++, text); }
  let title = activity.name;
  if (params.timeEstimates && activity.time) title += ` (${activity.time})`;
  const prefix = params.numbered ? `${modNum}.${String(slotNum).padStart(2,'0')} ` : '';
  const aPara  = ins(prefix + title);
  aPara.setHeading(H4);
  zeroIndent_(aPara);
  aPara.setSpacingBefore(TITLE_SPACE_BEFORE);
  _fmt(aPara.editAsText(), { font: FONT, size: 15, bold: false, italic: false, color: BLACK });
  stats.filled++;
  // params.timeEstimates is overloaded: with doTimes on it means "time in the
  // title (true) vs. on this line (false)", but processBlueprint also forces
  // it false to represent doTimes being OFF. !params.timeEstimates alone can't
  // tell those apart, so doTimes has to be checked directly or a slot created
  // with time estimates unticked gets the real time written here anyway.
  const estText = (params.doTimes !== false && !params.timeEstimates && activity.time)
    ? 'Estimated time: ' + activity.time : 'Estimated time:';
  const ePara = ins(estText);
  ePara.setHeading(NORMAL);
  zeroIndent_(ePara);
  ePara.setSpacingAfter(LINE_SPACE_AFTER);
  _fmt(ePara.editAsText(), { font: FONT, size: 11, italic: true });
  const tPara = ins(TOOL_PLACEHOLDER + toolLineSuffix(TOOL_PLACEHOLDER));
  tPara.setHeading(NORMAL);
  zeroIndent_(tPara);
  tPara.setSpacingAfter(LINE_SPACE_AFTER);
  _fmtToolLine(tPara);
  const dPara = ins('Directions go here…');
  dPara.setHeading(NORMAL);
  zeroIndent_(dPara);
  dPara.setIndentEnd(RIGHT_INDENT);
  _fmt(dPara.editAsText(), { font: FONT, size: 11 });
  // Not gated on doTitles: a slot that did not exist before this run has no
  // designer text to protect, and an H4 IS the slot — creating it untitled
  // would leave an unusable blank heading behind.
  if (params.doTools !== false && activity.tool &&
      setNearbyTool(body, aPara, activity.tool)) stats.tools++;
  return { idx, h4Para: aPara };
}
// ── GET SLOTS IN MODULE ───────────────────────────────────────────
function getSlotsInModule(body, modNum) {
  const H2    = DocumentApp.ParagraphHeading.HEADING2;
  const H4    = DocumentApp.ParagraphHeading.HEADING4;
  const modRe = new RegExp(`^Module\\s+${modNum}[:\\s]`, 'i');
  let inModule = false, counter = 0;
  const slots  = [];
  for (const para of body.getParagraphs()) {
    const h = para.getHeading();
    // Only H2 rows need their text (the module-boundary test); deferring
    // getText() past the heading check drops a round-trip on every other row.
    if (h === H2) {
      const t = para.getText().trim();
      if (modRe.test(t)) { inModule = true; continue; }
      if (inModule) break;
    }
    if (!inModule || h !== H4) continue;
    slots.push({ slotNum: ++counter, para });
  }
  return slots;
}
// ── FILL ONE SLOT ─────────────────────────────────────────────────
function fillSlot(body, headingPara, modNum, slotNum, activity, params, stats, isNewModule) {
  // doTitles off: leave this heading exactly as the designer left it — text,
  // spacing and character formatting alike. This is the whole point of the
  // switch, so it must not "just" re-normalize the spacing either; a title
  // someone deliberately restyled would come back changed and the checkbox
  // would look broken. That protection only applies to a slot that existed
  // before this run, though — a slot inside a module createModule just built
  // has no designer text to protect, so isNewModule overrides the toggle here
  // the same way insertActivitySlot's title write is never gated on it at all.
  if (params.doTitles !== false || isNewModule) {
    let title = activity.name;
    if (params.timeEstimates && activity.time) title += ` (${activity.time})`;
    const prefix   = params.numbered ? `${modNum}.${String(slotNum).padStart(2,'0')} ` : '';
    const fullText = prefix + title;
    headingPara.setText(fullText);
    zeroIndent_(headingPara);
    // Normalize to the between-activities value. placeDueHeaders drops this to
    // TITLE_SPACE_AFTER_HEADER on whichever titles end up under a due header, and
    // it runs after every slot is filled - so a title that STOPS being the first
    // one under a header on a later run is corrected back to 35pt here.
    headingPara.setSpacingBefore(TITLE_SPACE_BEFORE);
    _fmt(headingPara.editAsText(), { font: FONT, size: 15, bold: false, italic: false, color: BLACK });
    stats.filled++;
  }
  if (params.doTools !== false && activity.tool &&
      setNearbyTool(body, headingPara, activity.tool)) stats.tools++;
  if (params.doTimes !== false) {
    setNearbyEstimate(body, headingPara, activity.time, params.timeEstimates);
  }
}
// ── SET TOOL WITH FORMATTING ──────────────────────────────────────
function setNearbyTool(body, headingPara, toolValue) {
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const H4 = DocumentApp.ParagraphHeading.HEADING4;
  const startIdx   = body.getChildIndex(headingPara);
  if (startIdx < 0) return false;
  const numChildren = body.getNumChildren();
  for (let i = startIdx + 1; i < Math.min(startIdx + 8, numChildren); i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    const para = child.asParagraph();
    const h    = para.getHeading();
    if (h === H2 || h === H3 || h === H4) break;
    // Any form of the line: current ("Assignment; Link to settings tab",
    // "Page"), the ⏺ forms, the "Select Tool" placeholder, or a hand-typed
    // name ending in "Link to settings tab". A tool chip reads here as plain
    // text because prepareDevTabForEdit_ turned it back into text first.
    const text   = para.getText();
    const parsed = parseToolLineText_(text);
    if (!parsed) continue;
    try {
      // Edit characters in place rather than setText(): setText() resets every
      // character attribute, background included, which would strip QA's
      // light-green "ready for Canvas" highlight off the line on every re-run.
      // Text inserted next to existing text takes on its formatting, so the
      // highlight carries over to anything written here.
      const t    = para.editAsText();
      const want = toolLineSuffix(toolValue);
      // The text after the name — only when it is one of this suite's own
      // forms. Hand-written wording after the name is left exactly as it is.
      // Done before the name so the name's offsets still hold.
      // toolRestEdit_ (Code16.gs) changes only the separator when the
      // "Link to settings tab" words stay, so a link on them is kept.
      const fix = parsed.standard ? toolRestEdit_(parsed.rest, want) : null;
      if (fix) {
        const from = parsed.start + parsed.name.length + fix.from;
        if (fix.to > fix.from) t.deleteText(from, from + (fix.to - fix.from) - 1);
        if (fix.text) insertTextAt_(t, from, fix.text);
      }
      if (parsed.name !== toolValue) {
        // Insert the new name after the old one, then remove the old one, so
        // the new name picks up the old name's formatting.
        insertTextAt_(t, parsed.start + parsed.name.length, toolValue);
        t.deleteText(parsed.start, parsed.start + parsed.name.length - 1);
      }
      _fmtToolLine(para);
      Logger.log(`  Tool → ${toolValue}`);
      return true;
    } catch(e) {
      Logger.log(`  Tool error: ${e.message}`);
      return false;
    }
  }
  return false;
}
// ── SET ESTIMATED TIME LINE ───────────────────────────────────────
function setNearbyEstimate(body, headingPara, time, timeInTitle) {
  // If time goes in the title, or there's no time value, leave the line as-is
  if (timeInTitle || !time) return;
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const H4 = DocumentApp.ParagraphHeading.HEADING4;
  const startIdx    = body.getChildIndex(headingPara);
  if (startIdx < 0) return;
  const numChildren = body.getNumChildren();
  for (let i = startIdx + 1; i < Math.min(startIdx + 5, numChildren); i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) break;
    const para = child.asParagraph();
    const h    = para.getHeading();
    if (h === H2 || h === H3 || h === H4) break;
    if (/^Estimated time/i.test(para.getText())) {
      para.setText('Estimated time: ' + time);
      _fmt(para.editAsText(), { font: FONT, size: 11, italic: true });
      return;
    }
  }
}
// ── SLOT HELPERS ──────────────────────────────────────────────────
// A slot title compared by its words alone: no "1.03 " numbering in front, no
// "(30 min)" time after, any case.
function slotTitleKey_(text) {
  return String(text || '').replace(/^\s*\d+\.\d+\s+/, '').replace(/\s*\([^()]*\)\s*$/, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
// Slot-title keys of the pattern table's text-header rows, as an older run
// would have titled their slot: the name as written, and with "#" as the
// module number.
function textHeaderSlotKeys_(activities, modNum) {
  const keys = new Set();
  const names = (activities.unplacedHeaders || []).slice();
  for (const a of activities) Array.prototype.push.apply(names, a.textHeaders || []);
  for (const n of names) {
    keys.add(slotTitleKey_(n));
    keys.add(slotTitleKey_(n.replace(/#/g, String(modNum))));
  }
  keys.delete('');
  return keys;
}
// True when anything under a slot's title is more than what this tool or the
// template puts there: the "Estimated time" line, the tool line and
// "Directions go here…". Covers the same lines removeSlot would delete.
function slotHasDesignerContent_(body, headingPara) {
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const H4 = DocumentApp.ParagraphHeading.HEADING4;
  const start = body.getChildIndex(headingPara);
  if (start < 0) return true;   // cannot see it: treat as written in
  const n = body.getNumChildren();
  for (let i = start + 1; i < n; i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) break;
    const para = child.asParagraph();
    const h    = para.getHeading();
    if (h === H4 || h === H3 || h === H2) break;
    const t = para.getText().trim();
    if (!t || /^Estimated time\b/i.test(t) || parseToolLineText_(t) ||
        t === 'Directions go here…' || t === 'Directions go here...' ||
        /^(\[[A-Za-z][A-Za-z ]*? Icon\]\s*)+$/.test(t)) continue;
    return true;
  }
  return false;
}
// ── REMOVE EXTRA SLOT ─────────────────────────────────────────────
// FIX: Use body.getChildIndex() instead of paras.indexOf()
function removeSlot(body, headingPara) {
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const H4 = DocumentApp.ParagraphHeading.HEADING4;
  const start       = body.getChildIndex(headingPara);
  if (start < 0) return;
  const numChildren = body.getNumChildren();
  const toRemove    = [headingPara];
  for (let i = start + 1; i < numChildren; i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) break;
    const para = child.asParagraph();
    const h    = para.getHeading();
    if (h === H4 || h === H3 || h === H2) break;
    toRemove.push(para);
  }
  for (let i = toRemove.length - 1; i >= 0; i--) {
    try { toRemove[i].removeFromParent(); } catch(e) {}
  }
}
// ── MODULE SPAN ───────────────────────────────────────────────────
// Child-index range [start, end) covering one module's content, derived from the
// module's own activity slots: walk back from the first slot to its H2 heading,
// forward from the last slot to the next one.
//
// Deriving the span from the slots beats rescanning the body for "Module N:".
// A full-body scan per module is O(modules x body), and at the 52-module ceiling
// that is real time against the 6-minute limit. This costs a handful of round
// trips instead. Callers must pass a non-empty slotParas.
//
// Returns null — meaning "do not clear anything" — when the module's own H2
// cannot be found above the first slot. FAILING CLOSED IS THE WHOLE POINT: an
// earlier version defaulted start to 0, so a module heading that had been hand
// restyled, or that lived inside a table (getSlotsInModule walks getParagraphs,
// which descends into cells; this walks top-level children, which does not),
// silently produced a span covering the ENTIRE tab. clearDueHeaders would then
// sweep every module in the document, chips and all, unrecoverably.
//
// The end bound stops at the last slot's own content block rather than running
// on to the next H2 or to the end of the body. Markers only ever sit ABOVE a
// slot, so nothing that needs clearing lives past the last one — and for the
// final module in the tab, running to the end would put trailing course-wrap
// content inside the deletion span for no benefit at all.
function getModuleSpan(body, slotParas) {
  const H2 = DocumentApp.ParagraphHeading.HEADING2;
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const H4 = DocumentApp.ParagraphHeading.HEADING4;
  const n  = body.getNumChildren();
  const firstIdx = body.getChildIndex(slotParas[0]);
  const lastIdx  = body.getChildIndex(slotParas[slotParas.length - 1]);
  if (firstIdx < 0 || lastIdx < 0) {
    Logger.log('getModuleSpan: slot is not a top-level child; skipping clear.');
    return null;
  }
  let start = -1;
  for (let i = firstIdx - 1; i >= 0; i--) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    if (child.asParagraph().getHeading() === H2) { start = i + 1; break; }
  }
  if (start < 0) {
    Logger.log('getModuleSpan: no module heading above the first slot; skipping clear.');
    return null;
  }
  let end = n;
  for (let i = lastIdx + 1; i < n; i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) { end = i; break; }
    const para = child.asParagraph();
    const h    = para.getHeading();
    if (h === H2 || h === H3 || h === H4) { end = i; break; }
    if (!para.getText()) { end = i; break; }   // the spacer between modules
  }
  return { start, end };
}
// ── COLLECT EXISTING DUE-BY MARKERS ───────────────────────────────
// Find every due-by marker in a module span — the template's chip placeholders
// and any header a previous run inserted alike — and return the ELEMENTS rather
// than their indices, so the caller can insert replacements before removing
// them without the indices going stale underneath it.
//
// Two shapes are handled: the due-by line itself, and a "Display header as:"
// paragraph immediately beside it, for the case where that chip is its own
// paragraph rather than a right-tabbed run on the same line.
//
// Tables are NOT touched. An earlier version removed any table containing the
// due-by wording, which would have destroyed an entire rubric or schedule table
// over a single matching row. That branch was speculative — written before we
// knew how the band is laid out — and speculation is not worth an unrecoverable
// deletion. If a band ever does turn out to be a table, the Logger line below
// reports it and we can handle that shape once we have a real example.
//
// A dropdown chip reads as empty string through Apps Script, so a paragraph made
// up ENTIRELY of chips cannot be told from a blank spacer and is deliberately
// left alone rather than guessed at.
//
// Text headers: with `textNames` (lower-cased names from the pattern table's
// "Text Header" rows), a Heading 3 whose name is one of them is collected too,
// so a re-run replaces it rather than adding a second copy. A Heading 3 with
// any other name is the designer's own and is never touched. `wantDue` false
// leaves the due-by markers alone (the module has no due day to put back).
function collectDueMarkers(body, span, wantDue, textNames) {
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const marks = [];
  let tablesSeen = 0;
  for (let i = span.start; i < span.end; i++) {
    const child = body.getChild(i);
    const type  = child.getType();
    if (type === DocumentApp.ElementType.TABLE) {
      if (DUE_HEADER_RE.test(child.asTable().getText())) tablesSeen++;
      continue;
    }
    if (type !== DocumentApp.ElementType.PARAGRAPH) continue;
    const text = child.asParagraph().getText();
    if (DUE_MARKER_RE.test(text)) { if (wantDue !== false) marks.push(i); continue; }
    if (textNames && textNames.size && child.asParagraph().getHeading() === H3 &&
        textNames.has(textHeaderName_(text).toLowerCase())) marks.push(i);
  }
  if (tablesSeen > 0) {
    Logger.log('collectDueMarkers: %s table(s) in this module contain due-by ' +
               'wording and were LEFT IN PLACE. If the placeholder band is a ' +
               'table, that is why it survived.', tablesSeen);
  }
  // Pick up a "Display header as:" paragraph adjacent to a marked line. Keying
  // on adjacency keeps the blast radius tight: the phrase belongs to this band
  // and nothing else, but there is no reason to hunt for it across the module.
  const idxs = marks.slice();
  for (const i of marks) {
    if (!DUE_MARKER_RE.test(body.getChild(i).asParagraph().getText())) continue;
    for (const j of [i - 1, i + 1]) {
      if (j < span.start || j >= span.end || idxs.indexOf(j) !== -1) continue;
      const sib = body.getChild(j);
      if (sib.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
      if (DISPLAY_AS_RE.test(sib.asParagraph().getText())) idxs.push(j);
    }
  }
  return idxs.map(i => body.getChild(i));
}
// Detach previously collected marker elements. Element references stay valid
// across insertions elsewhere in the body, which is why collectDueMarkers hands
// back elements: no index arithmetic survives an insert, but these do.
function removeDueMarkers(elements) {
  let removed = 0;
  for (const el of elements) {
    try { el.removeFromParent(); removed++; }
    catch (e) {
      Logger.log('removeDueMarkers: could not remove element: %s', (e && e.message) || e);
    }
  }
  Logger.log('removeDueMarkers: removed %s old due-by marker(s).', removed);
  return removed;
}
// ── PLACE DUE-DAY HEADERS ─────────────────────────────────────────
// Insert fresh due-by headers and text headers from the Course Pattern Table,
// and retire the module's existing markers.
//
// The template ships every module with placeholder markers — "Due by
// {Select Day} at 11:59 p.m. Mountain Time  {Display header as:}". The
// replacement header has the same two chips (made by the chip pass at the end
// of the run): the day set from the pattern table, and the Canvas choice set
// from the sidebar ("Display header as:" by default). Leaving the placeholders
// in place stacked them directly above the headers this tool
// inserts, so QA read every due date twice.
//
// Wiping the module rather than trying to tell a placeholder from a previously
// inserted header is deliberate. Sniffing for the placeholder leaves stale
// headers behind the moment a due day changes between runs: the old day no
// longer matches the new one, so nothing removes it and the doubling returns —
// this time in a form that looks legitimate, which is worse. Rebuilding makes
// the module match the pattern table exactly on every run, by construction, and
// it is how the rest of this tool already treats modules 1..N (fillSlot
// overwrites titles outright; removeSlot deletes surplus slots).
//
// GATE: nothing is removed unless this module actually has headers going in.
// A run made while the pattern table's due-day column is still blank — an
// ordinary mid-build state — would otherwise strip the placeholders and put
// nothing back.
function placeDueHeaders(body, slotParas, activities, params, stats, modNum) {
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  // hasOwnProperty, not a bare lookup: google.script.run is callable directly,
  // so params.canvasOption can be anything. A bare lookup of "constructor" or
  // "toString" resolves up the prototype chain to a truthy function, which the
  // || fallback does not catch — the function body would then be stringified
  // into the heading and throw the annotation's styling offsets off. The same
  // reasoning already guards numModules and toolOverrides upstream.
  const CANVAS_TEXT = {
    choose:      DISPLAY_CHOICE_DEFAULT,
    display:     'Text Header in Canvas',
    doNotBuild:  'Do not build in Canvas',
    unpublished: 'Unpublished Text Header in Canvas'
  };
  const canvasText = Object.prototype.hasOwnProperty.call(CANVAS_TEXT, params.canvasOption)
    ? CANVAS_TEXT[params.canvasOption]
    : DISPLAY_CHOICE_DEFAULT;
  // In slot order, as the Course Pattern Table reads: any text headers (the
  // table's merged rows above this activity), then the due header that starts
  // with it, then the activity. "#" in a text header is the module number.
  const dueAt = {};
  for (const g of getDueDayGroups(activities)) dueAt[g.startIndex] = g.day;
  let targets = [];
  for (let i = 0; i < activities.length && i < slotParas.length; i++) {
    for (const name of (activities[i].textHeaders || [])) {
      const label = modNum ? name.replace(/#/g, String(modNum)) : name;
      targets.push({ kind: 'text', label: label, targetPara: slotParas[i] });
    }
    if (dueAt[i]) targets.push({ kind: 'due', label: dueAt[i], targetPara: slotParas[i] });
  }
  // The gate. Also covers a module with fewer slots than the pattern expects:
  // no slot to hang a header on means nothing lands here, so nothing is cleared.
  if (targets.length === 0) return 0;
  const span = getModuleSpan(body, slotParas);
  // A text header from a row like "Module #.1: [Title]" is a placeholder the
  // designer fills in. Once its Heading 3 reads "Module 3.1: Photosynthesis",
  // it no longer matches by name, so it is matched by the words before the
  // colon instead, and left exactly as the designer wrote it (choice and all).
  // Building a fresh "[Title]" header above it every run was the bug.
  const skippedLabels = [];
  if (span) {
    const written = writtenTextHeaders_(body, span, targets);
    if (written.size > 0) {
      targets = targets.filter(t => !(t.kind === 'text' && written.has(t.label.toLowerCase())));
      written.forEach(function (name, label) {
        skippedLabels.push(label);
        if (stats.textHeaderNames.indexOf(name) === -1) stats.textHeaderNames.push(name);
      });
    }
  }
  const hasDue    = targets.some(t => t.kind === 'due');
  const textNames = new Set(targets.filter(t => t.kind === 'text').map(t => t.label.toLowerCase()));
  // Collect the old markers, INSERT the replacements, and only then remove what
  // was collected. Ordering matters against the 6-minute execution limit: Docs
  // persists as it goes, so a run that dies mid-loop after clearing but before
  // inserting would leave a module stripped with nothing put back. This
  // ordering makes the worst case a duplicate instead, which re-running fixes.
  // An unfilled "[Title]" copy left beside a filled-in header (an earlier run
  // added it) is collected too, and not put back.
  const removeNames = new Set(textNames);
  skippedLabels.forEach(function (l) { removeNames.add(l); });
  const oldMarks = span ? collectDueMarkers(body, span, hasDue, removeNames) : [];
  // A designer may already have picked "Do not build in Canvas" (or another
  // choice) in a header an earlier run made. When the sidebar leaves the choice
  // to each header, that pick is carried over to the new header instead of
  // being reset. Picking one choice in the sidebar sets every header to it.
  const kept = {};
  if (canvasText === DISPLAY_CHOICE_DEFAULT) {
    for (const el of oldMarks) {
      const t  = el.asParagraph().getText();
      const hd = parseHeaderDisplayText_(t);
      if (!hd || hd.option === DISPLAY_CHOICE_DEFAULT) continue;
      const day = DUE_DAY_TEXT_RE.exec(t);
      const key = day ? 'due:' + day[2].toLowerCase()
                      : 'text:' + textHeaderName_(t).toLowerCase();
      if (!kept[key]) kept[key] = hd.option;
    }
  }
  let dueCount = 0;
  for (const { kind, label, targetPara } of targets) {
    const childIdx = body.getChildIndex(targetPara);
    // The Canvas choice rides on the SAME paragraph as the header, after two
    // tabs, as in the template. As its own paragraph it fell outside the
    // header's blue top/bottom borders. Everything is written as text here;
    // the chip pass at the end of the run (applySmartChips_, Code16.gs) turns
    // the choice into a "Text Header Display" chip and a due header's day into
    // a "Due Days" chip, so the designer can change either from its menu.
    const key    = (kind === 'due' ? 'due:' : 'text:') + label.toLowerCase();
    const choice = kept[key] || canvasText;
    const headerText = kind === 'due' ? `Due by ${label} at 11:59 p.m. Mountain Time` : label;
    const headerPara = body.insertParagraph(childIdx, `${headerText}${HEADER_CHIP_GAP}${choice}`);
    headerPara.setHeading(H3);
    // A paragraph made by insertParagraph carries the document's DEFAULT
    // spacing, not the template header's, and setHeading does not supply it
    // either - so without these three lines the blue rules sit hard against the
    // text above and below them.
    headerPara.setSpacingBefore(DUE_SPACE_BEFORE);
    headerPara.setSpacingAfter(DUE_SPACE_AFTER);
    headerPara.setIndentEnd(RIGHT_INDENT);
    zeroIndent_(headerPara);
    // The template gives a title sitting directly under a header 15pt of space
    // rather than the usual 35, because the header's own 20pt has already
    // separated it from the activity above. This is the only point in the run
    // that knows which title that is, and it happens after fillSlot has
    // normalized every title to 35.
    targetPara.setSpacingBefore(TITLE_SPACE_AFTER_HEADER);
    const headerTxt = headerPara.editAsText();
    _fmt(headerTxt, { font: FONT, size: 15, bold: true, italic: false, color: DEEP_BLUE });
    if (kind === 'due') {
      // The day chip's text is black in the template, like its Select Day.
      const dayStart = 'Due by '.length;
      headerTxt.setForegroundColor(dayStart, dayStart + label.length - 1, BLACK);
      dueCount++;
    } else {
      stats.textHeaders++;
      if (stats.textHeaderNames.indexOf(label.toLowerCase()) === -1)
        stats.textHeaderNames.push(label.toLowerCase());
    }
    // Re-style just the choice (after the header and the two tabs). Red italic
    // is how it reads if the tab has no "Text Header Display" list and it has
    // to stay text; the chip pass gives a chip the template's look.
    const annotStart = headerText.length + HEADER_CHIP_GAP.length;
    const annotEnd   = annotStart + choice.length - 1;
    headerTxt.setFontSize(annotStart, annotEnd, 11);
    headerTxt.setBold(annotStart, annotEnd, false);
    headerTxt.setItalic(annotStart, annotEnd, true);
    headerTxt.setForegroundColor(annotStart, annotEnd, RED);
  }
  // Replacements are in; now retire the originals.
  stats.headersRemoved += removeDueMarkers(oldMarks);
  stats.headers += dueCount;
  return dueCount;
}
// "Module 3.1:" from a text-header row like "Module 3.1: [Title]" (lower case,
// spaces tidied), or null when the row has no "label: [placeholder]" shape.
function textHeaderPrefix_(label) {
  const m = /^\s*([^:\[\]]{1,60}:)\s*\[[^\]]*\]/.exec(String(label || ''));
  return m ? m[1].replace(/\s+/g, ' ').trim().toLowerCase() : null;
}
// Text headers in a module span that a designer has already filled in: a
// Heading 3 starting with a text target's "Module 3.1:" words but no longer
// its exact placeholder name. Returns a Map of target label (lower case) →
// the heading's own name (lower case), so the caller can skip that target
// and still border the heading.
function writtenTextHeaders_(body, span, targets) {
  const H3 = DocumentApp.ParagraphHeading.HEADING3;
  const byPrefix = {};
  for (const t of targets) {
    if (t.kind !== 'text') continue;
    const p = textHeaderPrefix_(t.label);
    if (p) byPrefix[p] = t.label.toLowerCase();
  }
  const found = new Map();
  if (Object.keys(byPrefix).length === 0) return found;
  for (let i = span.start; i < span.end; i++) {
    const child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    const para = child.asParagraph();
    if (para.getHeading() !== H3) continue;
    // `own` is spelled exactly as borderDueHeaders_ will read it back.
    const own  = textHeaderName_(para.getText()).toLowerCase();
    const name = own.replace(/\s+/g, ' ');
    for (const p in byPrefix) {
      if (name !== byPrefix[p] && name.indexOf(p) === 0) found.set(byPrefix[p], own);
    }
  }
  return found;
}
// The name part of a text-header Heading 3: the text before the two tabs and
// the Canvas choice. "Readings and Multimedia\t\tText Header in Canvas" →
// "Readings and Multimedia". A heading with no choice is all name.
function textHeaderName_(text) {
  const s  = String(text || '');
  const hd = parseHeaderDisplayText_(s);
  return (hd ? s.slice(0, hd.gapStart) : s.split('\t')[0]).trim();
}
// ── BLUE BORDERS ON DUE-BY HEADERS ────────────────────────────────
// QA wants a blue horizontal line above and below each "Due by …" header,
// matching the eCampus template. The DocumentApp API cannot set paragraph
// borders, so this runs as a Phase-2 post-pass via the Docs advanced service.
//
// It borders EVERY due-by header in the Development tab. A paragraph border is
// a single-valued style attribute (one borderTop / one borderBottom per
// paragraph), so re-applying the same spec to a header that already has it is
// a harmless no-op — no stacking, no visible change. That lets us skip any
// new-vs-existing tracking and simply normalize them all to the same look.
//
// Border spec, measured from the template's .docx export (2026-09-04):
// #0000FF, 1.5 pt, 2 pt padding, solid, top + bottom. This was #0000E7 for a
// while - close enough to pass on its own, visibly off beside a template
// header that the tool had not touched.
function applyDueHeaderBorders(doc, devTabTitle, textHeaderNames) {
  // Persist the DocumentApp inserts so the Docs API sees the new headers.
  const docId = doc.getId();
  doc.saveAndClose();

  // The module edits are now saved. The border pass is purely cosmetic, so any
  // Docs-API failure here (advanced service disabled, permissions, transient
  // error) must NOT surface as a full-run failure — log it and return.
  try {
    borderDueHeaders_(docId, devTabTitle, textHeaderNames);
  } catch (e) {
    Logger.log('applyDueHeaderBorders: border pass failed (run already saved): ' +
               ((e && e.message) || e));
  }
}
// Docs-API worker for applyDueHeaderBorders. Kept separate so the caller can
// guard it in try/catch without deep-nesting the whole body.
// Text headers this run built (textHeaderNames, lower case) get the same
// borders. Other Heading 3s are left as the designer made them.
function borderDueHeaders_(docId, devTabTitle, textHeaderNames) {
  const textNames = new Set(textHeaderNames || []);
  // Re-read via the Docs API. Locate the Development tab BY TITLE (the
  // DocumentApp tab id and the Docs API tabId are not guaranteed to match, so
  // we don't rely on that) and read its own tabId for the ranges.
  const structured = Docs.Documents.get(docId, { includeTabsContent: true });
  const allTabs    = flattenDocsTabs_(structured);
  // Log counts/ids only — tab titles can encode course/program identifiers and
  // would then persist in Cloud Logging beyond the document's sharing scope.
  Logger.log('applyDueHeaderBorders: Docs API returned %s tab(s).', allTabs.length);

  let tab = null;
  for (const t of allTabs) {                 // exact title first
    if (t.tabProperties && t.tabProperties.title === devTabTitle) { tab = t; break; }
  }
  if (!tab) {                                // fall back to a loose match
    for (const t of allTabs) {
      if (t.tabProperties && /\bdevelopment\b/i.test(t.tabProperties.title || '')) { tab = t; break; }
    }
  }
  if (!tab) {
    Logger.log('applyDueHeaderBorders: Development tab not found in Docs API response.');
    return;
  }

  const tabId   = tab.tabProperties.tabId;
  const content = (tab.documentTab && tab.documentTab.body && tab.documentTab.body.content) || [];

  const BLUE = {
    color:     { color: { rgbColor: { red: 0, green: 0, blue: 1 } } },
    width:     { magnitude: 1.5, unit: 'PT' },
    padding:   { magnitude: 2,   unit: 'PT' },
    dashStyle: 'SOLID'
  };

  // 3. One border request per due-by header in the tab.
  const requests = [];
  for (const el of content) {
    if (!el.paragraph || !el.paragraph.elements) continue;
    const text = el.paragraph.elements
      .map(e => (e.textRun && e.textRun.content) || '').join('');
    const isText = textNames.size > 0 && el.paragraph.paragraphStyle &&
      el.paragraph.paragraphStyle.namedStyleType === 'HEADING_3' &&
      textNames.has(textHeaderName_(text.replace(/\n$/, '')).toLowerCase());
    if (!DUE_HEADER_RE.test(text) && !isText) continue;
    requests.push({
      updateParagraphStyle: {
        range: { startIndex: el.startIndex, endIndex: el.endIndex, tabId: tabId },
        paragraphStyle: { borderTop: BLUE, borderBottom: BLUE },
        fields: 'borderTop,borderBottom'
      }
    });
  }

  // 4. Apply. updateParagraphStyle does not change text length, so there is
  //    no index drift and request order is irrelevant.
  Logger.log('applyDueHeaderBorders: bordering %s due-by header(s) (tab id %s).',
             requests.length, tabId);
  if (requests.length > 0) {
    Docs.Documents.batchUpdate({ requests: requests }, docId);
    Logger.log('applyDueHeaderBorders: batchUpdate applied.');
  }
}
// Flatten a Docs API document's tabs (including nested child tabs) into a
// single ordered array.
function flattenDocsTabs_(structuredDoc) {
  const out = [];
  function walk(list) {
    (list || []).forEach(function (t) { out.push(t); walk(t.childTabs); });
  }
  walk(structuredDoc.tabs);
  return out;
}
// ── FORMAT HELPER ─────────────────────────────────────────────────
function _fmt(textEl, opts) {
  if (opts.font   !== undefined) textEl.setFontFamily(opts.font);
  if (opts.size   !== undefined) textEl.setFontSize(opts.size);
  if (opts.bold   !== undefined) textEl.setBold(opts.bold);
  if (opts.italic !== undefined) textEl.setItalic(opts.italic);
  if (opts.color  !== undefined) textEl.setForegroundColor(opts.color);
  return textEl;
}
// Paint a Canvas-tool line: Arial 11 bold red throughout. Also strips the old
// grey chip if the line is carrying one.
//
// Every place that writes this line goes through here, so the two paths that
// fill a slot — building it fresh and swapping a real tool into an existing
// "Select Tool" line — can no longer drift apart in formatting.
function _fmtToolLine(para) {
  const pt   = para.editAsText();
  const text = pt.getText();
  if (text.length === 0) return;
  _fmt(pt, { font: FONT, size: 11, bold: true, italic: false, color: RED });
  _clearGreyChip(pt, text.length);
  // A link Draft Settings Tables wrote ("; Module 1 Quiz Settings Tab") keeps
  // its blue, underlined look (Code16.gs).
  styleSettingsLinks_(pt);
}
// Text.insertText cannot insert at the very end of the text; appendText does.
function insertTextAt_(textEl, offset, s) {
  if (offset >= textEl.getText().length) textEl.appendText(s);
  else textEl.insertText(offset, s);
}
// Remove the old grey chip from a tool line, and ONLY the old grey chip.
//
// A blanket setBackgroundColor(null) would also wipe the light-green "ready for
// Canvas" highlight QA applies by hand — the very marking this whole change
// exists to protect. So the colour is checked first and the line is left alone
// unless it is carrying our grey.
//
// The chip always started at offset 0, and a highlight is applied to the whole
// line, so testing the first character is enough to tell grey from green. That
// keeps this to two DocumentApp round trips on affected lines and one on the
// rest, rather than a per-character scan on every activity in the course.
// Takes the Text element and its length rather than the Paragraph: the only
// caller has both in hand already, so re-deriving them here was two wasted
// round trips on every tool line in the course.
function _clearGreyChip(pt, len) {
  if (len === 0) return;
  if (pt.getBackgroundColor(0) !== GREY_CHIP) return;
  pt.setBackgroundColor(0, len - 1, null);
}
// ── BUILD SUMMARY ─────────────────────────────────────────────────
// Sidebar header choice → what the summary calls it. Object.create(null) so a
// stray value like "constructor" finds nothing rather than a function.
const HEADER_CHOICE_LABELS = Object.assign(Object.create(null), {
  choose:      '"Display header as:" (choose in each header)',
  display:     'Text Header in Canvas',
  doNotBuild:  'Do not build in Canvas',
  unpublished: 'Unpublished Text Header in Canvas'
});
function buildSummary(stats, params, activities, numModules) {
  // Tool cells we still couldn't interpret — either the user chose "leave
  // unchanged" in the pre-flight panel or skipped it. These activities keep the
  // "Select Tool" placeholder, so name the cell text here: the fix belongs in
  // the Course Pattern Table, and this run's pick doesn't persist back to the
  // Design tab.
  const unknownTools = [];
  for (const act of activities) {
    if (act.tool || !act.rawTool) continue;
    if (unknownTools.indexOf(act.rawTool) === -1) unknownTools.push(act.rawTool);
  }
  const doTitles = params.doTitles     !== false;
  const doTools  = params.doTools      !== false;
  const doTimes  = params.doTimes      !== false;
  const doDue    = params.doDueHeaders !== false;

  // Only worth raising when tools were actually being written. On a run with
  // that box unticked the tool lines were not touched at all, so an
  // "unrecognized tool" warning would describe work that never happened.
  const unknownNote = (!doTools || unknownTools.length === 0) ? null :
    '\n⚠ Unrecognized Canvas Tool, still "Select Tool": ' +
    unknownTools.map(t => `"${t}"`).join(', ') +
    '\n   Correct these in the Course Pattern Table to fix them permanently.';

  // Name what was switched off. A shorter-than-expected summary otherwise
  // reads as a partial failure rather than as the run the user asked for.
  const off = [];
  if (!doTitles) off.push('activity titles');
  if (!doTools)  off.push('Canvas tools');
  if (!doTimes)  off.push('time estimates');
  if (!doDue)    off.push('"Due by…" markers and text headers');
  const offNote = off.length === 0 ? null :
    '\nSkipped (unticked in Customize): ' + off.join(', ') +
    (doDue ? '' : '\n   The original "Due by…" markers and their dropdown menus were left in place.');

  return [
    '✅ Blueprint Development Tab Updated!',
    '',
    `Modules: ${numModules} total`,
    stats.created      > 0 ? `  + ${stats.created} new module(s) created`  : null,
    stats.deleted      > 0 ? `  − ${stats.deleted} module(s) removed`       : null,
    doTitles ? `Activities set: ${stats.filled}` :
      (stats.created > 0
        ? `Activity titles: left unchanged, except the ${stats.created} new module(s) just created`
        : 'Activity titles: left unchanged'),
    doTools  ? `Tools assigned: ${stats.tools}`  : 'Canvas tools: left unchanged',
    stats.slotsDeleted > 0 ? `Extra slots removed: ${stats.slotsDeleted}`   : null,
    stats.headerSlotsRemoved > 0
      ? `Old empty slot(s) for text-header rows removed: ${stats.headerSlotsRemoved}` : null,
    stats.headerSlotsKept.length > 0
      ? '⚠ Old slot(s) for a text-header row kept because they have writing in them: ' +
        stats.headerSlotsKept.join('; ') +
        '\n   That row is now a text header. Move the writing where it belongs, then delete the slot.' : null,
    stats.slotsKept.length > 0
      ? '⚠ Extra slot(s) kept because they have writing in them: ' + stats.slotsKept.join('; ') +
        '\n   The Course Pattern Table has fewer activities than this module. Delete these by hand if they are not needed.' : null,
    doDue ? `Due-day headers inserted: ${stats.headers}` : 'Due-day headers: left unchanged',
    (doDue && stats.textHeaders > 0) ? `Text headers inserted: ${stats.textHeaders}` : null,
    (doDue && stats.headersRemoved > 0)
      ? `  − ${stats.headersRemoved} old header(s) and marker(s) replaced` : null,
    (doDue && activities.textHeaderRows && activities.textHeaderRows.length > 0)
      ? 'Text header rows read from the Course Pattern Table (merged rows): ' +
        activities.textHeaderRows.map(h => `"${h}"`).join(', ') : null,
    (activities.dayFixes && activities.dayFixes.length > 0)
      ? 'Misspelled due days read as: ' + activities.dayFixes.join('; ') : null,
    (activities.dayUnknown && activities.dayUnknown.length > 0)
      ? '⚠ Due Day not recognised, so no due-date header for: ' + activities.dayUnknown.join('; ') +
        '\n   Fix these in the Course Pattern Table.' : null,
    (doDue && activities.unplacedHeaders && activities.unplacedHeaders.length > 0)
      ? '⚠ Text header row(s) with no activity below them in the Course Pattern Table, not built: ' +
        activities.unplacedHeaders.map(h => `"${h}"`).join(', ') : null,
    '',
    `Numbered: ${params.numbered ? 'Yes' : 'No'}`,
    `Time estimates: ${doTimes
        ? (params.timeEstimates ? 'Yes, in activity titles' : 'Yes, on the "Estimated time" line')
        : 'Not written'}`,
    doDue ? `Header display: ${HEADER_CHOICE_LABELS[params.canvasOption] ||
                               HEADER_CHOICE_LABELS.choose}` : null,
    offNote,
    unknownNote
  ].filter(l => l !== null).join('\n');
}
