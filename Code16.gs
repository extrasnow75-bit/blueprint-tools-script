/**
 * ================================================================
 * BLUEPRINT TOOLS  |  Code16.gs  |  Smart chips (shared by the tools that edit the Development tab)
 * ================================================================
 * Last updated on 2026-12-08 at 00:30 MST
 * ================================================================
 *
 * NO SIDEBAR16.HTML. This file is not a menu item and has no sidebar of its
 * own: it is a set of helpers that other tools call (Add Activity Titles,
 * Deploy Activity Directions, Create Model Module, Design Map → Dev Tab, Add
 * Module Dates & Holiday Modules, Deploy and Draft Settings Tables, Status
 * Check). There is no Sidebar16.html, and none is needed.
 *
 * The Blueprint template marks each Canvas item with a tool line whose tool
 * name is a dropdown smart chip from the template's "Tool/Page" list, and marks
 * each Blueprint icon with a chip from its "Icons" list:
 *
 *   {Assignment}; Link to settings tab     Assignment, Assignment (Not Graded),
 *                                          Discussion, Quiz (Classic), Quiz (New)
 *   {Page}                                 Page has no settings tab
 *   {[Reading Icon]} Required Readings     an icon, anywhere in a paragraph
 *   Due by {Monday} at …\t\t{Display header as:}
 *                                          a due-by Heading 3: the day is a chip
 *                                          from the "Due Days" list, and the
 *                                          "Text Header Display" chip ends it
 *   Readings and Multimedia\t\t{Text Header in Canvas}
 *                                          any other Heading 3 can end with the
 *                                          "Text Header Display" chip too
 *
 * This matches what the Canvas Extractor writes (docsToolChips.ts, v1.2.0 and
 * the 2026-12 all-tools build for the header chip). The
 * black circle (⏺) that used to follow the tool name is gone; older lines that
 * still carry it are recognised and upgraded.
 *
 * WHY THE TWO PASSES
 * DocumentApp cannot read, write or copy a dropdown chip: a chip reads as an
 * empty string. Only the Docs advanced service (Docs.Documents.get /
 * batchUpdate) can. So every tool that edits the Development tab works like
 * this:
 *
 *   1. prepareDevTabForEdit_()  — before any DocumentApp edit, turn the
 *      Development tab's Tool/Page, Icons, header and due-day chips back into
 *      ordinary text ("Assignment", "[Reading Icon]", "Tuesday"), keeping
 *      each chip's own formatting.
 *      The existing text-based logic then sees every tool line and icon.
 *   2. applySmartChips_()       — after the run is saved, turn tool names and
 *      "[X Icon]" labels into chips again, and bring the text after the tool
 *      name to the current form (drop the ⏺; Page gets nothing after it).
 *
 * Both passes copy the existing character formatting across, so QA's
 * light-green "ready for Canvas" highlight and reviewers' strikethrough survive.
 *
 * Sidebars that only READ the Development tab never change it: they look up a
 * chip's selected tool with chipToolAtChild_() instead.
 *
 * The chips are made from the Development tab's OWN "Tool/Page", "Icons",
 * "Text Header Display" and "Due Days" lists, found by title. Every tab has its own lists with their own random
 * ids, so a chip made here is the same as one picked by hand. When a list is
 * missing the text is left as it is and the run summary says so.
 */

var BP_VER_Code16 = '2026-12-08 00:30';  // keep equal to "Last updated on" above; Code14.gs reads it

const CHIP_TOOL_LIST_TITLE = 'Tool/Page';
const CHIP_ICON_LIST_TITLE = 'Icons';
const CHIP_HEADER_LIST_TITLE = 'Text Header Display';
// The "Text Header Display" list's options, as the template spells them. The
// chip sits at the end of a Heading 3, after two tabs.
const HEADER_DISPLAY_OPTIONS = ['Display header as:', 'Text Header in Canvas',
                                'Do not build in Canvas', 'Unpublished Text Header in Canvas'];
const HEADER_CHIP_GAP = '\t\t';
// The day in a "Due by … at 11:59 p.m. Mountain Time" header is a chip from
// the "Due Days" list. "Select Day" is the template's unset placeholder.
const CHIP_DAY_LIST_TITLE = 'Due Days';
const DUE_DAY_OPTIONS = ['Select Day', 'Monday', 'Tuesday', 'Wednesday', 'Thursday',
                         'Friday', 'Saturday', 'Sunday'];
// The day as text in a due-by header: "Due by " + day + " at 11:59".
const DUE_DAY_TEXT_RE = /^(\s*due by\s+)(select day|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?=\s+at 11:59\b)/i;
// The template's look for that chip: 11pt italic, not bold, in the header blue.
const HEADER_CHIP_LOOK = { italic: true, bold: false, fontSize: { magnitude: 11, unit: 'PT' },
                           foregroundColor: { color: { rgbColor: { red: 0, green: 0.2, blue: 0.627451 } } } };
const SETTINGS_TAB_PHRASE  = 'Link to settings tab';
// Draft Settings Tables (Code12.gs) replaces those words with a link that
// names the tab, as the Canvas Extractor's linked extraction does:
//   {Quiz (Classic)}; Module 1 Quiz Settings Tab      (blue, underlined, not bold)
// A lettered module tab keeps its letter last: "Module 1 Quiz Settings Tab A".
const SETTINGS_LINK_BLUE = '#0000EE';
const SETTINGS_TAB_NAMED_RE = /;\s*(\S(?:.*\S)?\s+Settings Tab(?: [A-Z])?)\s*$/;

/**
 * True when a line ends the way a tool line does: "Link to settings tab", or
 * "; <name> Settings Tab" written by Draft Settings Tables. Every tool that
 * skips or finds tool lines by their wording uses this.
 */
function isSettingsTabLine_(text) {
  const t = String(text || '');
  return /link to settings tab\s*$/i.test(t) || SETTINGS_TAB_NAMED_RE.test(t);
}

/**
 * Where the settings-tab words sit in a tool line's text: { start, end, named }
 * (end exclusive), or null. `named` is true for the "<name> Settings Tab" form.
 */
function settingsTabWords_(text) {
  const t = String(text || '');
  const at = t.toLowerCase().indexOf(SETTINGS_TAB_PHRASE.toLowerCase());
  if (at !== -1) return { start: at, end: at + SETTINGS_TAB_PHRASE.length, named: false };
  const m = SETTINGS_TAB_NAMED_RE.exec(t);
  if (!m) return null;
  const start = m.index + m[0].indexOf(m[1]);
  return { start: start, end: start + m[1].length, named: true };
}

/**
 * After a tool line has been given the red tool-line look, put a named
 * settings-tab link back to its own look: blue, underlined, not bold. Only
 * text that is actually linked is touched.
 */
function styleSettingsLinks_(textEl) {
  const w = settingsTabWords_(textEl.getText());
  if (!w || !w.named || !textEl.getLinkUrl(w.start)) return;
  textEl.setForegroundColor(w.start, w.end - 1, SETTINGS_LINK_BLUE);
  textEl.setUnderline(w.start, w.end - 1, true);
  textEl.setBold(w.start, w.end - 1, false);
}
// The circle that used to sit after the tool name. No longer written; still
// recognised so older Blueprints are read correctly and upgraded.
const LEGACY_TOOL_MARKER   = '⏺';   // ⏺ BLACK CIRCLE FOR RECORD
// Module items that are not in the template's Tool/Page list, so their name
// stays bold red text rather than becoming a chip. Their line is still
// recognised and brought to the current form ("External Link ⏺" → "External
// Link"), as the Canvas Extractor writes it.
const NON_CHIP_TOOL_NAMES = ['External Link'];
// Tools with no settings tab in Canvas: their line is the tool name alone.
const TOOLS_WITHOUT_SETTINGS_TAB = ['Page', 'External Link'];
// Requests per batchUpdate call. Edits are applied last-position-first, so
// splitting them across calls never moves an index a later call relies on.
const CHIP_BATCH_SIZE = 300;

// Every name a tool line may start with, longest first so "Assignment (Not
// Graded)" is tried before "Assignment". Built lazily: CANVAS_TOOL_OPTIONS and
// TOOL_PLACEHOLDER live in Code.gs, and Apps Script does not promise the order
// in which files are loaded.
let toolLineNamesCache_ = null;
function toolLineNames_() {
  if (!toolLineNamesCache_) {
    toolLineNamesCache_ = CANVAS_TOOL_OPTIONS.concat([TOOL_PLACEHOLDER], NON_CHIP_TOOL_NAMES)
      .sort(function (a, b) { return b.length - a.length; });
  }
  return toolLineNamesCache_;
}

// The text after the tool name, in any of the forms this suite has written:
//   ""                              current Page (and bare interim form)
//   "; Link to settings tab"        current form, and the pre-marker legacy form
//   " ⏺ Link to settings tab"       2026-09 form
//   " ⏺; Link to settings tab"      pre-2026-09 form
//   " ⏺"                            pre-2026-09 Page
// Anything else after the name (hand-written wording) is never rewritten.
const TOOL_STANDARD_REST_RE = /^(\s*⏺\s*;?\s*link to settings tab|\s*;\s*link to settings tab|\s*⏺)?\s*$/i;

const ICON_LABEL_RE = /^\[[A-Za-z][A-Za-z ]*? Icon\]$/;
/** "[Reading Icon]" and the like: the label an Icons chip shows. */
function chipIsIconValue_(value) { return ICON_LABEL_RE.test(value || ''); }
/** One of the "Text Header Display" options. */
function chipIsHeaderValue_(value) { return HEADER_DISPLAY_OPTIONS.indexOf(value) !== -1; }
/** One of the "Due Days" options, "Select Day" included. */
function chipIsDayValue_(value) { return DUE_DAY_OPTIONS.indexOf(value) !== -1; }
/** A day as written in any case → the option's own spelling, or null. */
function chipDayOption_(word) {
  const w = String(word || '').toLowerCase();
  for (let i = 0; i < DUE_DAY_OPTIONS.length; i++) {
    if (DUE_DAY_OPTIONS[i].toLowerCase() === w) return DUE_DAY_OPTIONS[i];
  }
  return null;
}
/** A tool name a Tool/Page chip shows, "Select Tool" included. */
function chipIsToolValue_(value) { return toolLineNames_().indexOf(value) !== -1; }

/** What follows the tool name on its line: nothing for Page, the phrase for the rest. */
function toolLineSuffix(tool) {
  return TOOLS_WITHOUT_SETTINGS_TAB.indexOf(tool) !== -1 ? '' : '; ' + SETTINGS_TAB_PHRASE;
}

/**
 * The smallest change that brings the text after a tool name (`rest`, one of
 * this suite's own forms) to `want`. Returns { from, to, text } as offsets into
 * `rest` (replace [from, to) with text), or null when nothing needs changing.
 *
 * When both keep the "Link to settings tab" words, only the separator before
 * them is replaced (" ⏺ " or " ⏺; " → "; "). The words stay as they are, so a
 * link on them (Deploy Settings Tables adds one) is kept.
 */
function toolRestEdit_(rest, want) {
  if (rest === want) return null;
  const at = rest.toLowerCase().indexOf(SETTINGS_TAB_PHRASE.toLowerCase());
  if (want && at !== -1) {
    const sep = want.slice(0, want.length - SETTINGS_TAB_PHRASE.length);
    return rest.slice(0, at) === sep ? null : { from: 0, to: at, text: sep };
  }
  return { from: 0, to: rest.length, text: want };
}

/**
 * Reads a tool line's text. Returns null when the text is not a tool line.
 *
 *   start    offset of the tool name (after any leading spaces)
 *   name     the tool name as written
 *   known    true when the name is one of the template's tools (or "Select Tool")
 *   rest     everything after the name
 *   standard true when `rest` is one of the forms this suite writes, and so may
 *            be rewritten to the current one
 *
 * A known name followed by nothing, a semicolon or the old circle is a tool
 * line. "Page Title/Link Title" is not: the name must stand on its own. A line
 * with some other name ("Assignment (Ungraded); Link to settings tab", typed by
 * hand) is still recognised by its ending, as it always was, but is reported as
 * not known so the chip pass leaves it as text.
 */
function parseToolLineText_(text) {
  const s    = String(text || '').replace(/\n$/, '');
  const lead = s.length - s.replace(/^\s+/, '').length;
  const names = toolLineNames_();
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (s.substr(lead, name.length) !== name) continue;
    const rest = s.slice(lead + name.length);
    if (rest.trim() === '' || /^\s*[;⏺]/.test(rest)) {
      return { start: lead, name: name, known: true, rest: rest,
               standard: TOOL_STANDARD_REST_RE.test(rest) };
    }
  }
  const m = /^(\s*)([^;⏺]*?[^\s;⏺])(\s*[;⏺].*link to settings tab\s*)$/i.exec(s);
  if (m) {
    return { start: m[1].length, name: m[2], known: false, rest: m[3],
             standard: TOOL_STANDARD_REST_RE.test(m[3]) };
  }
  return null;
}

/**
 * The "Text Header Display" choice written as text at the end of a Heading 3,
 * or null. Returns { gapStart, start, option, legacy }: gapStart is where the
 * whitespace before it begins, start where the option's words begin.
 *
 *   "…\t\tText Header in Canvas"     the current form (and a chip turned into
 *                                     text by the first pass, which keeps the
 *                                     whitespace that was before it)
 *   "Due by … Time Text Header in Canvas"
 *                                     what this suite wrote before 2026-12: one
 *                                     space, and "Unpublished text header" in
 *                                     lower case. Only on a due-by header.
 */
function parseHeaderDisplayText_(text) {
  const s = String(text || '').replace(/\n$/, '');
  // Longest first, so "Unpublished Text Header in Canvas" is not read as
  // "Text Header in Canvas".
  const opts = HEADER_DISPLAY_OPTIONS.slice().sort(function (x, y) { return y.length - x.length; });
  for (let i = 0; i < opts.length; i++) {
    const opt = opts[i];
    const m = new RegExp('([\\t ]+)(' + opt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\s*$', 'i').exec(s);
    if (!m) continue;
    const exact = m[2] === opt;
    const dueHeader = /^\s*due by\b/i.test(s);
    if (!exact && !dueHeader) continue;
    return { gapStart: m.index, start: m.index + m[1].length, option: opt,
             legacy: dueHeader && m[1] !== HEADER_CHIP_GAP };
  }
  return null;
}

// ── DOCS API HELPERS ──────────────────────────────────────────────

/** The Development tab in a Docs API document: exact title first, then any tab named "Development". */
function chipFindDevTab_(structured, devTabTitle) {
  const tabs = flattenDocsTabs_(structured);
  if (devTabTitle) {
    for (let i = 0; i < tabs.length; i++) {
      if (tabs[i].tabProperties && tabs[i].tabProperties.title === devTabTitle) return tabs[i];
    }
  }
  for (let i = 0; i < tabs.length; i++) {
    if (tabs[i].tabProperties && /\bdevelopment\b/i.test(tabs[i].tabProperties.title || '')) return tabs[i];
  }
  return null;
}

/** The tab's "Tool/Page", "Icons", "Text Header Display" and "Due Days" lists: { id, opts: displayValue → optionId }, or null. */
function chipLists_(documentTab) {
  const defs = (documentTab && documentTab.dropdownDefinitions) || {};
  const out  = { tool: null, icon: null, header: null, day: null };
  Object.keys(defs).forEach(function (id) {
    const p = defs[id].dropdownDefinitionProperties || {};
    const opts = {};
    (p.options || []).forEach(function (o) { opts[o.displayValue] = o.optionId; });
    if (p.title === CHIP_TOOL_LIST_TITLE && !out.tool) out.tool = { id: id, opts: opts };
    if (p.title === CHIP_ICON_LIST_TITLE && !out.icon) out.icon = { id: id, opts: opts };
    if (p.title === CHIP_HEADER_LIST_TITLE && !out.header) out.header = { id: id, opts: opts };
    if (p.title === CHIP_DAY_LIST_TITLE && !out.day) out.day = { id: id, opts: opts };
  });
  return out;
}

/** Every paragraph in the content, including those inside table cells. */
function chipParagraphs_(content, out) {
  out = out || [];
  (content || []).forEach(function (el) {
    if (el.paragraph) out.push(el);
    else if (el.table) {
      (el.table.tableRows || []).forEach(function (row) {
        (row.tableCells || []).forEach(function (cell) { chipParagraphs_(cell.content, out); });
      });
    }
  });
  return out;
}

/**
 * A paragraph's text with one stand-in character (U+FFFC) for each position a
 * chip, picture or other object takes, so a position in the text plus `base`
 * is its position in the document. The trailing newline is dropped.
 */
function chipParagraphText_(el) {
  const elements = el.paragraph.elements || [];
  let text = '';
  elements.forEach(function (e) {
    if (e.textRun) text += e.textRun.content || '';
    else text += new Array(Math.max(1, (e.endIndex || 0) - (e.startIndex || 0)) + 1).join('￼');
  });
  const base = elements.length ? elements[0].startIndex : el.startIndex;
  return { text: text.replace(/\n$/, ''), base: base };
}

/** The text style at a document position within the paragraph (text or chip). */
function chipStyleAt_(el, docIndex) {
  const elements = el.paragraph.elements || [];
  for (let i = 0; i < elements.length; i++) {
    const e = elements[i];
    if (docIndex >= e.startIndex && docIndex < e.endIndex) {
      if (e.textRun)  return e.textRun.textStyle || {};
      if (e.dropdown) return e.dropdown.textStyle || {};
      return {};
    }
  }
  return {};
}

function chipIsHeading3_(el) {
  return !!(el.paragraph.paragraphStyle && el.paragraph.paragraphStyle.namedStyleType === 'HEADING_3');
}

/**
 * True when the chip at elements[idx] is a Text Header Display chip the passes
 * can take apart and put back: the last thing in a Heading 3, with a tab or a
 * space before it. One that does not fit is left as a chip.
 */
function chipIsHeaderSlot_(el, idx) {
  const elements = el.paragraph.elements || [];
  const e = elements[idx];
  const value = (e.dropdown.dropdownProperties || {}).displayValue || '';
  if (!chipIsHeading3_(el) || !chipIsHeaderValue_(value)) return false;
  for (let k = idx + 1; k < elements.length; k++) {
    if (!elements[k].textRun || /\S/.test(elements[k].textRun.content || '')) return false;
  }
  const prev = elements[idx - 1];
  return !!(prev && prev.textRun && /[\t ]$/.test(prev.textRun.content || ''));
}

/**
 * True when the chip at elements[idx] is the day in a due-by Heading 3: a
 * "Due Days" value with only "Due by " before it.
 */
function chipIsDaySlot_(el, idx) {
  const elements = el.paragraph.elements || [];
  const value = (elements[idx].dropdown.dropdownProperties || {}).displayValue || '';
  if (!chipIsHeading3_(el) || !chipIsDayValue_(value)) return false;
  let before = '';
  for (let k = 0; k < idx; k++) {
    if (!elements[k].textRun) return false;
    before += elements[k].textRun.content || '';
  }
  return /^\s*due by\s+$/i.test(before);
}

/** The template's header-chip look, on top of whatever else the text carried. */
function chipHeaderStyle_(style) {
  const s = chipCopyStyle_(style);
  Object.keys(HEADER_CHIP_LOOK).forEach(function (k) {
    s[k] = JSON.parse(JSON.stringify(HEADER_CHIP_LOOK[k]));
  });
  return s;
}

function chipIsRedBold_(style) {
  const c = style && style.foregroundColor && style.foregroundColor.color &&
            style.foregroundColor.color.rgbColor;
  return !!style && style.bold === true && !!c &&
         (c.red || 0) >= 0.99 && (c.green || 0) < 0.1 && (c.blue || 0) < 0.1;
}

/** A copy of a text style, for setting on new text with fields "*". */
function chipCopyStyle_(style) {
  return JSON.parse(JSON.stringify(style || {}));
}

/** The chip look the template uses for a tool name: bold red, on top of whatever else the text carried. */
function chipToolStyle_(style) {
  const s = chipCopyStyle_(style);
  s.bold = true;
  s.foregroundColor = { color: { rgbColor: { red: 1, green: 0, blue: 0 } } };
  return s;
}

/**
 * Turns edits into batchUpdate requests and sends them, last position first.
 * Each edit replaces the range [start, end) with either text or a chip:
 *   { start, end, text, style }                        → plain text
 *   { start, end, listId, optionId, style }            → a dropdown chip
 */
function chipApplyEdits_(docId, tabId, edits) {
  if (edits.length === 0) return;
  edits.sort(function (a, b) { return b.start - a.start; });
  let batch = [];
  const flush = function () {
    if (batch.length === 0) return;
    Docs.Documents.batchUpdate({ requests: batch }, docId);
    batch = [];
  };
  edits.forEach(function (e) {
    const reqs = [];
    if (e.end > e.start) {
      reqs.push({ deleteContentRange: { range: { startIndex: e.start, endIndex: e.end, tabId: tabId } } });
    }
    let len = 0;
    if (e.listId) {
      reqs.push({ insertDropdown: { location: { index: e.start, tabId: tabId },
                                    dropdownDefinitionId: e.listId,
                                    selectedOptionId: e.optionId } });
      len = 1;
    } else if (e.text) {
      reqs.push({ insertText: { location: { index: e.start, tabId: tabId }, text: e.text } });
      len = e.text.length;
    }
    if (len > 0) {
      reqs.push({ updateTextStyle: { range: { startIndex: e.start, endIndex: e.start + len, tabId: tabId },
                                     textStyle: e.style || {}, fields: '*' } });
    }
    if (batch.length + reqs.length > CHIP_BATCH_SIZE) flush();
    Array.prototype.push.apply(batch, reqs);
  });
  flush();
}

// ── PASS 1: CHIPS → TEXT (before editing) ─────────────────────────

/**
 * Call at the start of any tool that EDITS the Development tab, in place of
 * DocumentApp.getActiveDocument(). Turns the tab's Tool/Page chips (at the
 * start of a line), Icons chips, Text Header Display chips (at the end of a
 * Heading 3) and Due Days chips (the day in a due-by header) back into text,
 * then returns the document,
 * freshly opened so DocumentApp sees that text.
 *
 * Never fails the run: if the Docs service is unavailable the document is
 * returned unchanged and the chips stay invisible to the run, as before.
 */
function prepareDevTabForEdit_() {
  let doc = DocumentApp.getActiveDocument();
  const docId = doc.getId();
  chipReadDisabled_ = true;   // the read-only lookup goes stale once we edit
  let changed = 0;
  try {
    // Nothing is pending in DocumentApp yet; closing first means the copy
    // reopened below is read after the chip edits, not before them.
    doc.saveAndClose();
    changed = chipsToText_(docId);
  } catch (e) {
    Logger.log('prepareDevTabForEdit_: chips left in place: ' + ((e && e.message) || e));
  }
  doc = DocumentApp.openById(docId);
  Logger.log('prepareDevTabForEdit_: %s chip(s) turned into text.', changed);
  return doc;
}

function chipsToText_(docId) {
  const structured = Docs.Documents.get(docId, { includeTabsContent: true });
  const tab = chipFindDevTab_(structured, null);
  if (!tab) return 0;
  const tabId = tab.tabProperties.tabId;

  const edits = [];
  chipParagraphs_(tab.documentTab.body && tab.documentTab.body.content).forEach(function (el) {
    const elements = el.paragraph.elements || [];
    elements.forEach(function (e, idx) {
      if (!e.dropdown) return;
      const props = e.dropdown.dropdownProperties || {};
      const value = props.displayValue || '';
      if (!value) return;
      // Recognised by what the chip shows rather than by its list, so a chip
      // that arrived from another document's list is caught too. A tool chip
      // is only a tool line when it starts the line; one inside a sentence is
      // left alone, since the chip pass would not put it back.
      const isTool = idx === 0 && chipIsToolValue_(value);
      const isIcon = chipIsIconValue_(value);
      const isHeader = chipIsHeaderSlot_(el, idx);
      const isDay = chipIsDaySlot_(el, idx);
      if (!isTool && !isIcon && !isHeader && !isDay) return;
      edits.push({ start: e.startIndex, end: e.endIndex, text: value,
                   style: chipCopyStyle_(e.dropdown.textStyle) });
    });
  });
  chipApplyEdits_(docId, tabId, edits);
  return edits.length;
}

// ── PASS 2: TEXT → CHIPS (after the run is saved) ─────────────────

/**
 * Call at the end of any tool that edits the Development tab, AFTER
 * doc.saveAndClose() (so the Docs service sees the run's edits).
 *
 *   • Each tool line's name becomes a chip from the tab's "Tool/Page" list,
 *     and the text after it is brought to the current form when it is one of
 *     the forms this suite writes (hand-written wording is left alone).
 *   • Each "[Name Icon]" label becomes a chip from the tab's "Icons" list.
 *   • The day in a "Due by … at 11:59 p.m." Heading 3 becomes a chip from
 *     the tab's "Due Days" list.
 *   • A Text Header Display choice at the end of a Heading 3 ("…\t\tText
 *     Header in Canvas") becomes a chip from the tab's "Text Header Display"
 *     list. Headers this suite wrote before 2026-12 (one space, then the
 *     words) are brought to the template's form: two tabs, then the chip.
 *
 * Cosmetic like the blue borders: the run's work is already saved, so a
 * failure is logged and reported, never thrown. Returns a note for the run
 * summary, or '' when there is nothing worth saying.
 */
function applySmartChips_(docId, devTabTitle) {
  chipReadDisabled_ = true;
  try {
    const r = textToChips_(docId, devTabTitle);
    Logger.log('applySmartChips_: %s tool chip(s), %s icon chip(s), %s header chip(s), %s day chip(s), %s tool line(s) reworded.',
               r.tools, r.icons, r.headers, r.days, r.reworded);
    const notes = [];
    if (r.noToolList && r.toolLines > 0) {
      notes.push('⚠ The Development tab has no "' + CHIP_TOOL_LIST_TITLE + '" dropdown list, so ' +
                 r.toolLines + ' Canvas tool name(s) were left as red text instead of smart chips.');
    }
    if (r.noIconList && r.iconLabels > 0) {
      notes.push('⚠ The Development tab has no "' + CHIP_ICON_LIST_TITLE + '" dropdown list, so ' +
                 r.iconLabels + ' icon label(s) were left as text instead of smart chips.');
    }
    if (r.noHeaderList && r.headerLabels > 0) {
      notes.push('⚠ The Development tab has no "' + CHIP_HEADER_LIST_TITLE + '" dropdown list, so ' +
                 r.headerLabels + ' "Display header as" choice(s) were left as text instead of smart chips.');
    }
    if (r.noDayList && r.dayLabels > 0) {
      notes.push('⚠ The Development tab has no "' + CHIP_DAY_LIST_TITLE + '" dropdown list, so ' +
                 r.dayLabels + ' due day(s) were left as text instead of smart chips.');
    }
    if (r.unknownIcons.length > 0) {
      notes.push('⚠ Not in the template\'s Icons list, left as text: ' + r.unknownIcons.join(', '));
    }
    return notes.join('\n');
  } catch (e) {
    Logger.log('applySmartChips_: failed (run already saved): ' + ((e && e.message) || e));
    return '⚠ Tool names and icons could not be turned into smart chips this time ' +
           '(they are still there as red text). Running the tool again usually fixes this.';
  }
}

function textToChips_(docId, devTabTitle) {
  const result = { tools: 0, icons: 0, headers: 0, days: 0, reworded: 0, toolLines: 0,
                   iconLabels: 0, headerLabels: 0, dayLabels: 0, noToolList: false,
                   noIconList: false, noHeaderList: false, noDayList: false, unknownIcons: [] };
  const structured = Docs.Documents.get(docId, { includeTabsContent: true });
  const tab = chipFindDevTab_(structured, devTabTitle);
  if (!tab) return result;
  const tabId = tab.tabProperties.tabId;
  const lists = chipLists_(tab.documentTab);
  result.noToolList = !lists.tool;
  result.noIconList = !lists.icon;
  result.noHeaderList = !lists.header;
  result.noDayList = !lists.day;
  const unknownIcons = {};

  const edits = [];
  chipParagraphs_(tab.documentTab.body && tab.documentTab.body.content).forEach(function (el) {
    const pt = chipParagraphText_(el);
    const text = pt.text, base = pt.base;
    if (!text) return;

    // ── Tool line ──
    const first = (el.paragraph.elements || [])[0];
    let toolName = null, nameStart = -1, nameLen = 0, nameStyle = null, isChip = false;
    let rest = null;
    if (first && first.dropdown && lists.tool &&
        first.dropdown.dropdownProperties.dropdownDefinitionId === lists.tool.id) {
      // Already a chip: only the text after it may need bringing up to date.
      toolName  = first.dropdown.dropdownProperties.displayValue;
      nameStart = first.startIndex;
      nameLen   = 1;
      nameStyle = first.dropdown.textStyle || {};
      isChip    = true;
      rest      = text.slice(1);
    } else {
      const parsed = parseToolLineText_(text);
      if (parsed && parsed.known) {
        const style = chipStyleAt_(el, base + parsed.start);
        // Drawn like a tool line. Keeps a sentence that merely starts with
        // "Page;" from being taken for one.
        if (chipIsRedBold_(style)) {
          toolName  = parsed.name;
          nameStart = base + parsed.start;
          nameLen   = parsed.name.length;
          nameStyle = style;
          rest      = parsed.rest;
        }
      }
    }
    if (toolName) {
      result.toolLines++;
      // The text after the name, when it is one of our own forms.
      if (TOOL_STANDARD_REST_RE.test(rest)) {
        const fix = toolRestEdit_(rest, toolLineSuffix(toolName));
        if (fix) {
          edits.push({ start: nameStart + nameLen + fix.from, end: nameStart + nameLen + fix.to,
                       text: fix.text, style: chipToolStyle_(nameStyle) });
          result.reworded++;
        }
      }
      // External Link has no option in the list: its name stays as text.
      if (!isChip && lists.tool && lists.tool.opts[toolName]) {
        edits.push({ start: nameStart, end: nameStart + nameLen, listId: lists.tool.id,
                     optionId: lists.tool.opts[toolName], style: chipToolStyle_(nameStyle) });
        result.tools++;
      }
    }

    // ── Chips from some other list ──
    // A chip copied in from another document (the Activity Directions source,
    // or pasted by hand) points at that document's list, not this tab's. Swap
    // it for one from this tab's list. When the copy also carried the label
    // as text — Deploy writes it in, in case the copy dropped the chip — the
    // chip is the duplicate and is removed; the label becomes the chip below.
    (el.paragraph.elements || []).forEach(function (e, idx) {
      if (!e.dropdown) return;
      const props = e.dropdown.dropdownProperties || {};
      const value = props.displayValue || '';
      const ours  = (lists.tool && props.dropdownDefinitionId === lists.tool.id) ||
                    (lists.icon && props.dropdownDefinitionId === lists.icon.id) ||
                    (lists.header && props.dropdownDefinitionId === lists.header.id) ||
                    (lists.day && props.dropdownDefinitionId === lists.day.id);
      if (ours) return;
      const isIcon = chipIsIconValue_(value);
      const isTool = idx === 0 && chipIsToolValue_(value);
      const isDay  = !isIcon && !isTool && chipIsDaySlot_(el, idx);
      const isHeader = !isIcon && !isTool && !isDay && chipIsHeading3_(el) && chipIsHeaderValue_(value);
      if (!isIcon && !isTool && !isHeader && !isDay) return;
      const pos = e.startIndex - base;
      if (text.slice(0, pos).slice(-value.length) === value ||
          text.substr(pos + 1, value.length) === value) {
        edits.push({ start: e.startIndex, end: e.endIndex, text: '' });
        return;
      }
      const list = isIcon ? lists.icon : (isHeader ? lists.header : (isDay ? lists.day : lists.tool));
      if (list && list.opts[value]) {
        edits.push({ start: e.startIndex, end: e.endIndex, listId: list.id,
                     optionId: list.opts[value], style: chipCopyStyle_(e.dropdown.textStyle) });
        if (isIcon) result.icons++; else if (isHeader) result.headers++;
        else if (isDay) result.days++; else result.tools++;
      }
    });

    // ── Text Header Display choice at the end of a Heading 3 ──
    const hd = chipIsHeading3_(el) ? parseHeaderDisplayText_(text) : null;
    if (hd) {
      result.headerLabels++;
      const start = base + hd.start;
      const end   = base + text.replace(/\s+$/, '').length;
      if (lists.header && lists.header.opts[hd.option]) {
        edits.push({ start: start, end: end, listId: lists.header.id,
                     optionId: lists.header.opts[hd.option],
                     style: chipHeaderStyle_(chipStyleAt_(el, start)) });
        result.headers++;
        if (hd.legacy) {
          // Our older one space becomes the template's two tabs, in the
          // header's own style so the tabs do not change its line height.
          edits.push({ start: base + hd.gapStart, end: start, text: HEADER_CHIP_GAP,
                       style: chipCopyStyle_(chipStyleAt_(el, base + hd.gapStart)) });
        }
      } else if (hd.legacy && hd.option !== text.slice(hd.start).replace(/\s+$/, '')) {
        // No list to make the chip from: at least use the template's spelling.
        edits.push({ start: start, end: end, text: hd.option,
                     style: chipCopyStyle_(chipStyleAt_(el, start)) });
      }
    }

    // ── The day in a due-by header ──
    // "Due by Tuesday at 11:59 p.m. …" → "Due by {Tuesday} at 11:59 p.m. …",
    // so the designer can change the day from the template's own list.
    const dd = chipIsHeading3_(el) ? DUE_DAY_TEXT_RE.exec(text) : null;
    if (dd) {
      result.dayLabels++;
      const day = chipDayOption_(dd[2]);
      const start = base + dd[1].length;
      if (lists.day && day && lists.day.opts[day]) {
        edits.push({ start: start, end: start + dd[2].length, listId: lists.day.id,
                     optionId: lists.day.opts[day], style: chipCopyStyle_(chipStyleAt_(el, start)) });
        result.days++;
      }
    }

    // ── Icon labels, anywhere in the paragraph ──
    const iconRe = /\[([A-Za-z][A-Za-z ]*?) Icon\]/g;
    let m;
    while ((m = iconRe.exec(text)) !== null) {
      result.iconLabels++;
      if (!lists.icon) continue;
      const optionId = lists.icon.opts[m[0]];
      if (!optionId) { unknownIcons[m[0]] = true; continue; }
      const start = base + m.index;
      edits.push({ start: start, end: start + m[0].length, listId: lists.icon.id,
                   optionId: optionId, style: chipCopyStyle_(chipStyleAt_(el, start)) });
      result.icons++;
    }
  });

  chipApplyEdits_(docId, tabId, edits);
  result.unknownIcons = Object.keys(unknownIcons);
  return result;
}

// ── READ-ONLY LOOKUP (sidebars) ───────────────────────────────────

// Built once per execution from the Docs service: Development tab child index
// → the tool selected in the Tool/Page chip that starts that paragraph.
// Indexes only line up with DocumentApp's while nothing has been edited, so
// any tool that edits switches the lookup off (it turns chips into text
// first, so it does not need it).
let chipReadCache_    = null;
let chipReadDisabled_ = false;

/**
 * The tool chosen in a Tool/Page chip at the start of the body child at
 * `index`, or null. For the sidebars that read the Development tab without
 * editing it; DocumentApp reads a chip as empty text.
 */
function chipToolAtChild_(body, index) {
  if (chipReadDisabled_) return null;
  if (!chipReadCache_) chipReadCache_ = buildChipReadCache_();
  if (chipReadCache_.count < 0) return null;
  // Same shape as the tab the cache was built from, or the indexes mean nothing.
  if (chipReadCache_.bodyCount === undefined) chipReadCache_.bodyCount = body.getNumChildren();
  if (chipReadCache_.bodyCount !== chipReadCache_.count) return null;
  return chipReadCache_.byIndex[index] || null;
}

function buildChipReadCache_() {
  try {
    const docId = DocumentApp.getActiveDocument().getId();
    const structured = Docs.Documents.get(docId, { includeTabsContent: true });
    const tab = chipFindDevTab_(structured, null);
    if (!tab) return { count: -1 };
    const lists = chipLists_(tab.documentTab);
    // DocumentApp's body children are the Docs API's top-level elements minus
    // the section breaks.
    const content = ((tab.documentTab.body && tab.documentTab.body.content) || [])
      .filter(function (el) { return !el.sectionBreak; });
    const byIndex = {};
    if (lists.tool) {
      content.forEach(function (el, i) {
        const first = el.paragraph && (el.paragraph.elements || [])[0];
        if (first && first.dropdown &&
            first.dropdown.dropdownProperties.dropdownDefinitionId === lists.tool.id) {
          byIndex[i] = first.dropdown.dropdownProperties.displayValue;
        }
      });
    }
    return { count: content.length, byIndex: byIndex };
  } catch (e) {
    Logger.log('chipToolAtChild_: chip lookup unavailable: ' + ((e && e.message) || e));
    return { count: -1 };
  }
}

// ── CHIPS IN A SOURCE DOCUMENT (Deploy Activity Directions) ───────

/**
 * Deploy copies paragraphs out of the Activity Directions document with
 * DocumentApp, which cannot see dropdown chips and may drop them from the
 * copy. Its icons ("[Reading Icon] Required Readings (H2)") are chips, so they
 * would silently vanish. This reads where each icon/tool chip sits in the
 * source, so the copy can be given the chip's label as text; the chip pass at
 * the end of the run turns that label into a chip from the Blueprint's own list.
 *
 * Returns, per source tab (in collectTabs order), a map of body child index →
 * [{ offset, text }], where offset counts only text characters — the same
 * offsets DocumentApp's editAsText() uses. A tab whose shape does not line up
 * with DocumentApp's is null. Returns null when the Docs service is unavailable.
 */
function sourceChipMap_(sourceDocId, sourceTabs) {
  try {
    const structured = Docs.Documents.get(sourceDocId, { includeTabsContent: true });
    const tabs = flattenDocsTabs_(structured);
    return sourceTabs.map(function (st, t) {
      const tab = tabs[t];
      if (!tab || !tab.tabProperties || tab.tabProperties.title !== st.title) return null;
      const content = ((tab.documentTab && tab.documentTab.body && tab.documentTab.body.content) || [])
        .filter(function (el) { return !el.sectionBreak; });
      if (content.length !== st.body.getNumChildren()) return null;
      const byIndex = {};
      content.forEach(function (el, i) {
        if (!el.paragraph) return;
        let offset = 0;
        const chips = [];
        (el.paragraph.elements || []).forEach(function (e, idx) {
          if (e.textRun) { offset += (e.textRun.content || '').replace(/\n$/, '').length; return; }
          if (!e.dropdown) return;
          const value = (e.dropdown.dropdownProperties || {}).displayValue || '';
          if (chipIsIconValue_(value) || (idx === 0 && chipIsToolValue_(value))) {
            chips.push({ offset: offset, text: value });
          }
        });
        if (chips.length) byIndex[i] = chips;
      });
      return byIndex;
    });
  } catch (e) {
    Logger.log('sourceChipMap_: source chips not read: ' + ((e && e.message) || e));
    return null;
  }
}

/**
 * The chips for each element findDirectionElements returned, as an array
 * parallel to it (undefined where there are none). Those elements are one
 * unbroken run of a tab's body starting at elements.sourceStart.
 */
function chipsForElements_(chipMap, elements) {
  if (!chipMap || !elements || elements.sourceTab === undefined) return null;
  const byIndex = chipMap[elements.sourceTab];
  if (!byIndex) return null;
  return elements.map(function (el, k) { return byIndex[elements.sourceStart + k]; });
}

/** Writes each chip's label into a copied paragraph or list item, last first so offsets hold. */
function writeChipLabels_(copied, chips) {
  if (!chips || !chips.length) return;
  const t = copied.editAsText();
  chips.slice().sort(function (a, b) { return b.offset - a.offset; }).forEach(function (c) {
    insertTextAt_(t, c.offset, c.text);
  });
}
