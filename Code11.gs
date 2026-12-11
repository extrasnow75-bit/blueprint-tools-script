// ============================================================
// Blueprint Tools — Code11.gs
// Deploy Settings Tables
// Matches each activity in the Development tab to a tab in the project's
// settings table (a Google Sheet) and writes a link to that tab onto the
// activity's tool line (the "Link to settings tab" phrase, or the
// "Module 1 Quiz Settings Tab" words Draft Settings Tables writes).
// ------------------------------------------------------------
// Last updated on 2026-12-11 at 09:00 MST
// ------------------------------------------------------------
//
// Spec: docs/dev-handoff/HANDOFF.md section 3.2. Mockup: mockups/DeployB.png
// (by module). UI: Sidebar11.html.
//
// CONTRACT. Nothing is written until the user has pressed "Preview links" and
// then "Add links". Apply re-scans the Development tab (nothing is carried over
// from the preview except the user's picks), links only activities that have a
// tab picked, and never replaces a link that is already there unless "Replace
// links" is ticked. Only the "Link to settings tab" words get the link; no other
// text in the blueprint changes. The settings table itself is only READ.
//
// GAS FLAT NAMESPACE. Every name in this file ends in 11 (or 11_ for private
// helpers). Reuses, does NOT redefine:
//   collectTabs, LEGACY_TOOL_MARKER, CANVAS_TOOL_OPTIONS            (Code.gs; the marker is in Code16.gs)
//   getDevelopmentTabBody, extractDocId                      (Code2.gs)
//   listTabs13_, guessDevTab13_, devBody13_, scanExtraSections13_ (Code13.gs: tab picker, Other Canvas Modules)
//   scanDevStructure9_, matchKey9_, normTitle9_              (Code9.gs)
//   dashboardTab10_, findDashLabel10_, LINKDOCS_SLOTS_10     (Code10.gs)
//   pub10_                                                   (Code10.gs)
//
// SCOPES. Reads tab names with SpreadsheetApp.openById, which needs the Sheets
// scope https://www.googleapis.com/auth/spreadsheets. Greg approved it on
// 2026-11-03 (full scope, because Draft Settings Tables needs write access).
//
// FLAGS. Open questions are marked "DEFAULT:" in a comment.
// ============================================================


// ── CONSTANTS ────────────────────────────────────────────────

// The words that get the link. Same phrase Add Activity Titles writes (SETTINGS_TAB_PHRASE, Code16.gs).
var BP_VER_Code11 = '2026-12-11 09:00';  // keep equal to "Last updated on" above; Code14.gs reads it

var LINK_PHRASE_11 = 'Link to settings tab';

// Tabs that are never matched: the Course Settings tab and any template tab.
var EXCLUDED_TAB_RE_11 = /^\s*course\s*settings\s*$|template/i;

// Ways a settings tab is typically named for each Canvas tool. Compared with
// normTitle9_ output. Used only to SUGGEST a tab, never to match silently.
var TOOL_TAB_NAMES_11 = {
  'Assignment':              ['assignment'],
  'Assignment (Not Graded)': ['assignment', 'ungraded assignment', 'not graded assignment'],
  'Discussion':              ['discussion'],
  'Quiz (Classic)':          ['classic quiz', 'quiz classic', 'quiz'],
  'Quiz (New)':              ['new quiz', 'quiz new', 'quiz']
};


// ── MENU ENTRY ───────────────────────────────────────────────

function showDeploySidebar11() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar11')
    .setTitle('Deploy Settings Tables')
    .setWidth(320);
  DocumentApp.getUi().showSidebar(html);
}


// ── SIDEBAR API ──────────────────────────────────────────────

/**
 * On open: looks for the settings table the Dashboard already links. If there
 * is one, loads its tabs. Never throws for a missing link; the sidebar then asks
 * the user to paste one.
 */
function getDeployInit11() {
  var doc = DocumentApp.getActiveDocument();
  var tabs = listTabs13_(doc), guess = guessDevTab13_(tabs);
  var out = { found: false, url: null, table: null, error: null, devOk: tabs.length > 0,
              tabs: tabs, devTabId: guess ? guess.id : '', guessed: !!guess, sections: [] };
  if (guess) { try { out.sections = otherModules11_(doc, guess.id); } catch (eSec) { /* the list is optional */ } }
  var url = null;
  try {
    var slot = null;
    for (var i = 0; i < LINKDOCS_SLOTS_10.length; i++) if (LINKDOCS_SLOTS_10[i].key === 'settings') slot = LINKDOCS_SLOTS_10[i];
    var lab = findDashLabel10_(dashboardTab10_(doc).body, slot.dash);
    url = lab && lab.existing ? lab.existing : null;
  } catch (e) { /* fall through to "choose a file" */ }
  if (!url) return out;
  out.url = url;
  try {
    out.table = loadSettingsTable11(url);
    out.found = true;
  } catch (e) {
    out.error = String(e && e.message || e);
  }
  return out;
}

/**
 * "Other Canvas Modules": every Heading 2 section of the tab that is not a numbered module but
 * holds items (projects, exams, Course Resources, anything a designer named). The sidebar gets it
 * through getOtherModules11. Uses Code13.gs's scan.
 * @returns {Array<{key: string, label: string, items: number}>}  keys are x0, x1... in document order
 */
function otherModules11_(doc, tabId) {
  var body = devBody13_(doc, tabId);
  if (!body) return [];
  return scanExtraSections13_(body).map(function (x, i) {
    return { key: 'x' + i, label: x.label.length > 70 ? x.label.slice(0, 67) + '...' : x.label, items: x.activities.length };
  });
}

/** Sidebar-callable (no trailing underscore): the Other Canvas Modules list for the tab the user picked. */
function getOtherModules11(tabId) {
  return otherModules11_(DocumentApp.getActiveDocument(), tabId);
}

/**
 * Reads the settings table's tabs. Sidebar-callable ("Choose a different file").
 * @param {string} urlOrId
 * @returns {{id, name, url, tabs: Array<{gid, name, hidden, excluded}>}}
 */
function loadSettingsTable11(urlOrId) {
  var id = extractDocId(String(urlOrId || '').trim());
  if (!id) throw new Error('That does not look like a Google Sheets link. Paste the settings table’s address.');
  var ss;
  try { ss = SpreadsheetApp.openById(id); }
  catch (e) { throw new Error('Could not open that file as a Google Sheet. Check that you can open it and that it is a Sheet, not an Excel file. (' + (e && e.message || e) + ')'); }
  var tabs = ss.getSheets().map(function (sh) {
    var name = sh.getName();
    return { gid: String(sh.getSheetId()), name: name, hidden: sh.isSheetHidden(), excluded: EXCLUDED_TAB_RE_11.test(name) };
  });
  return { id: id, name: ss.getName(), url: 'https://docs.google.com/spreadsheets/d/' + id + '/edit', tabs: tabs };
}

/**
 * Preview. Read-only. Scans the Development tab, matches every activity to a
 * settings tab, and reports what Apply would do.
 * @param {{tableId: string}} state
 */
function previewDeploy11(state) {
  var doc = DocumentApp.getActiveDocument();
  var table = loadSettingsTable11(state.tableId);
  var acts = scanActivities11_(doc, state);
  var usable = table.tabs.filter(function (t) { return !t.excluded && !t.hidden; });
  var keys = usable.map(function (t) { return { tab: t, key: matchKey9_(t.name) }; });
  var usedGids = {};

  var modules = [];
  acts.forEach(function (m) {
    var mod = { label: m.label, extra: !!m.extra, activities: [] };
    m.activities.forEach(function (a) {
      var row = { id: a.id, title: a.title, tool: a.tool || '', status: '', gid: '', how: '', note: '', existing: a.existingUrl || '' };
      if (a.isPage) {
        row.status = 'page'; row.note = 'Page activities have no settings tab.';
      } else if (!a.phraseFound) {
        row.status = 'nophrase';
        row.note = 'No “' + LINK_PHRASE_11 + '” words on this tool line, so there is nothing to link.';
      } else {
        var guess = matchTab11_(a, keys);
        row.gid = guess.tab ? guess.tab.gid : '';
        row.how = guess.how;      // 'exact' | 'suggested' | 'none'
        row.note = guess.note;
        row.status = guess.tab ? guess.how : 'none';
        if (guess.tab) usedGids[guess.tab.gid] = true;
      }
      mod.activities.push(row);
    });
    modules.push(mod);
  });

  var unused = usable.filter(function (t) { return !usedGids[t.gid]; }).map(function (t) { return t.name; });
  var existingCount = 0;
  modules.forEach(function (m) { m.activities.forEach(function (r) { if (r.existing) existingCount++; }); });

  return {
    table: { id: table.id, name: table.name, url: table.url, tabs: usable.map(function (t) { return { gid: t.gid, name: t.name }; }), skipped: table.tabs.filter(function (t) { return t.excluded || t.hidden; }).map(function (t) { return t.name; }) },
    modules: modules,
    usedTab: state && state.devTabId ? { id: state.devTabId } : null,
    unusedTabs: unused,
    existingCount: existingCount
  };
}

/**
 * Apply. Re-scans the document, then writes links only for the picks the user
 * confirmed.
 * @param {{tableId: string, picks: Object<string,string>, titles: Object<string,string>, replace: boolean}} state
 *   picks: activity id -> tab gid ('' = leave unlinked). titles: activity id ->
 *   title the preview showed, used to refuse a stale preview.
 */
function applyDeploy11(state) {
  var doc = DocumentApp.getActiveDocument();
  var table = loadSettingsTable11(state.tableId);
  var gidOk = {};
  table.tabs.forEach(function (t) { if (!t.excluded) gidOk[t.gid] = true; });

  var acts = scanActivities11_(doc, state);
  var res = { added: 0, replaced: 0, same: 0, keptExisting: 0, skipped: 0, problems: [] };

  acts.forEach(function (m) {
    m.activities.forEach(function (a) {
      var gid = state.picks && state.picks[a.id];
      if (!gid) return;
      if (state.titles && state.titles[a.id] !== a.title) {
        res.skipped++; res.problems.push(m.label + ' › ' + a.title + ': the blueprint changed since the preview. Run the preview again.');
        return;
      }
      if (!gidOk[gid]) { res.skipped++; res.problems.push(a.title + ': that tab is no longer in the settings table.'); return; }
      if (a.isPage || !a.phraseFound) { res.skipped++; return; }
      var url = table.url + '#gid=' + gid;
      if (a.existingUrl) {
        if (sameUrl10_(a.existingUrl, url) && String(a.existingUrl).indexOf('gid=' + gid) !== -1) { res.same++; return; }
        if (!state.replace) { res.keptExisting++; return; }
      }
      try {
        a._el.setLinkUrl(a._s, a._e, url);
        if (a.existingUrl) res.replaced++; else res.added++;
      } catch (e) {
        res.skipped++; res.problems.push(a.title + ': ' + (e && e.message || e));
      }
    });
  });
  return res;
}


// ── TOOL NAMES THAT ARE DROPDOWN CHIPS ───────────────────────

/**
 * A tool line's Canvas tool name is sometimes a dropdown chip (blueprints made by the
 * Canvas extractor, found by Greg's CS 321 test, 2026-12). DocumentApp cannot read a
 * chip, so the tool name comes out empty. The Docs API can. This reads it, only when the
 * text gave no name, and downloads the document at most once (ctx.structured caches it).
 * ctx = {doc, tabId, structured}; build one with chipCtx11_. Used by Deploy, Draft and the
 * Status Check (Code13.gs).
 */
// The Docs API copy of a whole blueprint can be very large (every tab, every
// style), and the Status Check used to download it up to three times in one
// run, which caused "out of memory" on big blueprints (Greg, 2026-12-11).
// docsJson11_ downloads it once per run, keeping only each tab's id, title and
// body: the only parts Deploy, Draft and the Status Check read. Tabs nest at
// most three deep. If Google rejects the field list, the full copy is used.
var DOCS_FIELDS_11 = (function () {
  var t = 'tabProperties(tabId,title),documentTab(body)';
  return 'tabs(' + t + ',childTabs(' + t + ',childTabs(' + t + ')))';
})();
var DOCS_CACHE_11 = null;   // {id, json}: lives only for one server call

function docsJson11_(doc) {
  var id = doc.getId();
  if (DOCS_CACHE_11 && DOCS_CACHE_11.id === id) return DOCS_CACHE_11.json;
  var json;
  try { json = Docs.Documents.get(id, { includeTabsContent: true, fields: DOCS_FIELDS_11 }); }
  catch (e) { json = Docs.Documents.get(id, { includeTabsContent: true }); }
  DOCS_CACHE_11 = { id: id, json: json };
  return json;
}

function chipCtx11_(doc, tabId) {
  return { doc: doc, tabId: tabId || devTabId11_(doc), structured: null, items: null, offset: 0, failed: false };
}

/** Id of the tab getDevelopmentTabBody picks: the first tab with "Development" in its name. */
function devTabId11_(doc) {
  var found = '';
  (function walk(tabs) {
    tabs.forEach(function (t) {
      if (!found && /\bdevelopment\b/i.test(t.getTitle())) found = t.getId();
      if (!found) walk(t.getChildTabs());
    });
  })(doc.getTabs());
  return found;
}

/**
 * The chip's tool name on the tool line under this heading, or '' (no chip, or the Docs
 * API could not be read). Looks at the same lines as readToolLine11_.
 */
function chipToolAt11_(ctx, body, h4) {
  if (!ctx || ctx.failed) return '';
  try {
    if (!ctx.items) {
      if (!ctx.structured) ctx.structured = docsJson11_(ctx.doc);
      var tab = null;
      flattenDocsTabs_(ctx.structured).forEach(function (t) { if (!tab && (t.tabProperties || {}).tabId === ctx.tabId) tab = t; });
      if (!tab) { ctx.failed = true; return ''; }
      ctx.items = (((tab.documentTab || {}).body || {}).content || []).filter(function (e) { return !e.sectionBreak; });
    }
    var start = body.getChildIndex(h4), want = h4.getText().trim().slice(0, 30);
    function textAt(k) {
      var e = ctx.items[k];
      return e && e.paragraph ? (e.paragraph.elements || []).map(function (x) { return x.textRun ? x.textRun.content : ''; }).join('').trim().slice(0, 30) : null;
    }
    if (textAt(start) !== want) {                       // line up the two views of the document once
      var shifted = false;
      for (var d = -3; d <= 3 && !shifted; d++) if (d !== 0 && textAt(start + d) === want) { ctx.offset = d; shifted = true; }
      if (!shifted && textAt(start + ctx.offset) !== want) return '';
    }
    var n = ctx.items.length;
    for (var i = start + ctx.offset + 1; i < Math.min(start + ctx.offset + 8, n); i++) {
      var el = ctx.items[i];
      if (!el.paragraph) continue;
      var st = (el.paragraph.paragraphStyle || {}).namedStyleType || '';
      if (st === 'HEADING_2' || st === 'HEADING_3' || st === 'HEADING_4') break;
      var els = el.paragraph.elements || [];
      for (var k = 0; k < els.length; k++) {
        if (els[k].dropdown) {
          var name = String(((els[k].dropdown.dropdownProperties || {}).displayValue) || '').trim();
          return /^select tool$/i.test(name) ? '' : name;
        }
      }
    }
  } catch (e) { ctx.failed = true; }
  return '';
}


// ── SCAN THE DEVELOPMENT TAB ─────────────────────────────────

/**
 * Every activity in every numbered module, with its tool and tool-line link.
 * Private fields (_el/_s/_e) are for Apply only. Ids are "<module#>.<slot#>",
 * which is stable between Preview and Apply when the document has not changed.
 */
function scanActivities11_(doc, opts) {
  opts = opts || {};
  // The tab: the one the user picked, else the best guess, else the first "Development" tab.
  var guess = opts.devTabId ? null : guessDevTab13_(listTabs13_(doc));
  var tabId = opts.devTabId || (guess ? guess.id : '');
  var devBody = tabId ? devBody13_(doc, tabId) : getDevelopmentTabBody(doc);
  if (!devBody) throw new Error('Could not find the tab to read. Pick it in the “Tab to use” box.');
  var mods = scanDevStructure9_(devBody), out = [], chipCtx = chipCtx11_(doc, tabId);

  function addEntry(label, slots, idOf, extra) {
    var entry = { label: label, extra: !!extra, activities: [] };
    slots.forEach(function (slot, si) {
      var info = readToolLine11_(devBody, slot.h4, chipCtx);
      entry.activities.push({
        id: idOf(si),
        title: slot.title,
        tool: info.tool,
        isPage: info.tool === 'Page',
        phraseFound: info.found,
        existingUrl: info.existingUrl,
        namedLink: !!info.named,
        _el: info.el, _s: info.s, _e: info.e
      });
    });
    out.push(entry);
  }
  mods.forEach(function (m) {
    addEntry(m.displayLabel || ('Module ' + m.num), m.activities, function (si) { return m.num + '.' + (si + 1); }, false);
  });

  // Other Canvas Modules (projects, exams, Course Resources...): all included unless the sidebar
  // sends the keys of the ones that are ticked. Ids are "x<section>.<item>".
  var want = null;
  if (opts.sections) { want = {}; opts.sections.forEach(function (k) { want[k] = true; }); }
  scanExtraSections13_(devBody).forEach(function (x, i) {
    if (want && !want['x' + i]) return;
    addEntry(x.label.length > 70 ? x.label.slice(0, 67) + '...' : x.label, x.activities, function (si) { return 'x' + i + '.' + (si + 1); }, true);
  });
  return out;
}

/**
 * Finds the tool line under an activity heading (same rules as setNearbyTool in
 * Code.gs: within 8 paragraphs, stopping at the next heading) and the
 * "Link to settings tab" words in it.
 * @returns {{tool: string, found: boolean, existingUrl: string|null, el, s, e}}
 */
function readToolLine11_(body, h4, ctx) {
  var out = { tool: '', found: false, existingUrl: null, el: null, s: 0, e: 0 };
  var H = DocumentApp.ParagraphHeading;
  var start = body.getChildIndex(h4), n = body.getNumChildren();
  for (var i = start + 1; i < Math.min(start + 8, n); i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para = child.asParagraph(), h = para.getHeading();
    if (h === H.HEADING2 || h === H.HEADING3 || h === H.HEADING4) break;
    var text = para.getText(), trimmed = text.trim();
    var isToolLine = text.indexOf(LEGACY_TOOL_MARKER) !== -1 || isSettingsTabLine_(text) || CANVAS_TOOL_OPTIONS.indexOf(trimmed) !== -1;
    if (!isToolLine) continue;
    // Tool name = text before the marker or the old "; " separator.
    var cut = text.search(new RegExp('\\s*(?:' + LEGACY_TOOL_MARKER + '|;)'));
    out.tool = (cut === -1 ? trimmed : text.slice(0, cut)).trim();
    // The link words: "Link to settings tab", or the "Module 1 Quiz Settings
    // Tab" link Draft Settings Tables writes (settingsTabWords_, Code16.gs).
    var w = settingsTabWords_(text);
    if (w) {
      var t = para.editAsText();
      out.found = true; out.el = t; out.s = w.start; out.e = w.end - 1; out.named = w.named;
      out.existingUrl = t.getLinkUrl(w.start) || null;
    }
    if (!out.tool) out.tool = chipToolAt11_(ctx, body, h4);
    return out;
  }
  if (!out.tool) out.tool = chipToolAt11_(ctx, body, h4);   // a tool line that is only a chip has no text
  return out;
}


// ── MATCHING ─────────────────────────────────────────────────

/**
 * Picks a settings tab for one activity. Many activities may share one tab.
 * Strong: the title equals the tab name (ignoring case, punctuation, numbers) or
 * the part of the title before a colon does. Suggested (the user is asked to
 * confirm): a tab name that opens the title, shared keywords, or a tab named for
 * the Canvas tool. No match is a normal outcome and becomes a dropdown.
 * @param {Object} a  activity from scanActivities11_
 * @param {Array<{tab, key}>} keys  usable tabs with matchKey9_ forms
 * @returns {{tab: Object|null, how: string, note: string}}
 */
function matchTab11_(a, keys) {
  var t = matchKey9_(a.title);
  var head = matchKey9_(String(a.title).split(':')[0]);
  var best = null;   // {tab, rank, len, how, note}

  function offer(tab, rank, how, note) {
    var len = tab.name.length;
    if (!best || rank < best.rank || (rank === best.rank && len > best.len)) best = { tab: tab, rank: rank, len: len, how: how, note: note };
  }

  keys.forEach(function (k) {
    var kk = k.key;
    if (kk.raw === t.raw || (kk.norm && kk.norm === t.norm) || (kk.base && kk.base === t.base)) {
      offer(k.tab, 1, 'exact', 'Matched on the activity title.');
    } else if (kk.norm && head.norm && kk.norm === head.norm) {
      offer(k.tab, 2, 'exact', 'Matched on the title before the colon.');
    } else if (kk.base && kk.base.length >= 4 && t.base.indexOf(kk.base + ' ') === 0) {
      offer(k.tab, 3, 'suggested', 'The tab name opens the activity title. Please confirm.');
    } else {
      var score = keywordScore9_(kk, t);
      if (score >= KEYWORD_MIN_SCORE_9) offer(k.tab, 4, 'suggested', 'Matched on a shared keyword. Please confirm.');
    }
  });

  if (!best) {
    var names = TOOL_TAB_NAMES_11[a.tool] || [];
    for (var i = 0; i < keys.length; i++) {
      if (names.indexOf(keys[i].key.norm) !== -1) { offer(keys[i].tab, 5, 'suggested', 'Suggested from the tool name. Please confirm.'); break; }
    }
  }
  return best ? { tab: best.tab, how: best.how, note: best.note } : { tab: null, how: 'none', note: 'No match found. Pick a tab or leave it unlinked.' };
}
