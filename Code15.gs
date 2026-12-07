// ============================================================
// Blueprint Tools — Code15.gs
// Create Video List
// Scans the tabs the user picks for links to video, then writes them to a
// Google Sheet copied from a template and saved next to the blueprint.
// ------------------------------------------------------------
// Last updated on 2026-12-07 at 18:33 MST
// ------------------------------------------------------------
// PROTOTYPE. Written 2026-10-25. Run in Google at least three times (2026-10-25
// and 2026-10-26) to make the sample Video List sheets. The renumbered Code15
// version (2026-11-03) has not been run yet.
// (Renumbered from Code10.gs / Sidebar10.html on 2026-11-03 so it could join the
// Blueprint Tools repo without a file-name clash; names changed from ...10 to ...15.
// Added to this repo on 2026-12-06. Only these header and comment lines differ from
// the prototype in the private repo.)
// ------------------------------------------------------------
//
// What it does, in order:
//   1. Walks every picked tab — body paragraphs, list items and table cells —
//      and collects each hyperlink plus each bare-text URL, remembering the
//      module and heading (or Design Map row) it sits under.
//   2. Classifies every link from the URL itself, not from the name of the
//      section it sits in: video, needs review, or skip. See classifyLink15_.
//   3. Looks up Google Drive file types, then YouTube and Vimeo length/titles.
//      Panopto, publishers and the rest stay "Unknown" in this prototype.
//   4. Copies the template Sheet (or adds tabs to an earlier list), writes the
//      rows, and rewrites the Totals formulas to point at the new tabs.
//
// GAS FLAT NAMESPACE. Every function and var here ends in 15 / 15_ so it cannot
// collide with another file. Shared helpers relied on, defined elsewhere — do
// NOT redefine them here:
//   collectTabs                                              (Code.gs)
//
// SCOPES. This file needs three scopes beyond the other tools, all listed in
// appsscript.json: spreadsheets, drive, youtube.readonly. The YouTube Data API
// v3 advanced service must also be switched on (Services > YouTube).
// ============================================================


// ── CONSTANTS ────────────────────────────────────────────────

// The template Sheet that gets copied. It lives in a personal Google Drive for now
// (shared so anyone with the link can view it); swap this ID when the template moves.
// Everyone who runs the tool needs at least view access to it.
var BP_VER_Code15 = '2026-12-07 18:33';  // keep equal to "Last updated on" above; Code14.gs reads it

var VIDEO_LIST_TEMPLATE_ID_15 = '1e_tEV_zlZUZbCqiysHE2G-Fz430BEEkbY7CrCpBMkwo';

var VIDEO_LIST_PREFIX_15 = 'Video List';   // file title prefix; also how an earlier list is found
var VIDEOS_TAB_15  = 'Videos';             // tab names inside the template
var TOTALS_TAB_15  = 'Totals';
var LISTS_TAB_15   = 'Lists';
var FIRST_ROW_15   = 3;                    // row 1 = course title, row 2 = column headers
var LAST_ROW_15    = 2000;                 // the template's grid and validations end here
var NUM_COLS_15    = 16;                   // A..P are written; Q and R are formulas already in the template

// Apps Script stops a run at 6 minutes. Lookups stop at 4.5 so the sheet still
// gets written; whatever was not looked up stays "Unknown" and a warning says so.
var TIME_BUDGET_MS_15     = 270000;
var MAX_DRIVE_LOOKUPS_15  = 150;
var MAX_VIMEO_LOOKUPS_15  = 40;
var MAX_SKIPPED_SHOWN_15  = 300;

// Link text that names nothing. For these the title comes from the words before
// the link instead: "Insertion Sort [recording]" becomes "Insertion Sort (recording)".
var GENERIC_TEXT_RE_15 =
  /^(here|link|this|this link|this video|click here|click|watch|watch here|watch video|view|open|url|website|page|more|read more|download|(?:[a-z]+ )?(?:video|videos|recording|recordings))$/i;

// Words that make an unrecognised link worth a second look.
var VIDEO_WORDS_RE_15 = /\b(video|videos|watch|recording|recorded|lecture|screencast|tutorial|webinar|clip|film|movie)\b/i;
// Row labels and headings that say "video content lives here".
var VIDEO_SECTION_RE_15 = /video|multimedia|media|watch|lecture|recording/i;

var MODULE_ROW_RE_15     = /^\W*module\s*0?(\d+)\b/i;
var HEADING_MODULE_RE_15 = /^\W*(module|week|unit)\s*0?(\d+)\b/i;

var VIDEO_EXT_RE_15 = /\.(mp4|m4v|mov|webm|mkv|avi|wmv|mpg|mpeg)$/i;
var AUDIO_EXT_RE_15 = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;
var DOC_EXT_RE_15   = /\.(pdf|docx?|pptx?|xlsx?|csv|txt|rtf|zip|png|jpe?g|gif|svg)$/i;

// Help articles, reference sites and calendars. Checked BEFORE the video words,
// so "Adding Accessibility Text to Videos in the LMS" never lands in review.
var SKIP_HOSTS_RE_15 =
  /(^|\.)(atlassian\.net|confluence\.boisestate\.edu|support\.panopto\.com|community\.canvaslms\.com|github\.com|githubusercontent\.com|wikipedia\.org|calendar\.google\.com|calendar\.app\.google|forms\.gle|forms\.google\.com|mail\.google\.com)$/;
// Audio-only hosts. Audio is not listed; a video podcast on YouTube or Vimeo is.
var AUDIO_HOSTS_RE_15 = /(^|\.)(podcasts\.apple\.com|spotify\.com|soundcloud\.com|anchor\.fm|podbean\.com)$/;
var PLACEHOLDER_HOSTS_RE_15 = /(^|\.)(example\.(com|org|net)|fake\.com)$/;

// Publisher platforms. A link to one of these is listed as a video only when
// the link text or the URL says so; otherwise it goes to review.
var PUBLISHERS_15 = [
  { name: 'Publisher: Cengage',            re: /(^|\.)(cengage\.com|webassign\.net|cengagebrain\.com)$/ },
  { name: 'Publisher: Pearson',            re: /(^|\.)(pearson\.com|pearsoned\.com|pearsonmylabandmastering\.com|mypearson\.com|pearsoncmg\.com)$/ },
  { name: 'Publisher: McGraw Hill',        re: /(^|\.)(mheducation\.com|mhhe\.com|aleks\.com|mcgrawhill\.com|mcgraw-hill\.com)$/ },
  { name: 'Publisher: Wiley',              re: /(^|\.)(wiley\.com|wileyplus\.com)$/ },
  { name: 'Publisher: Macmillan Learning', re: /(^|\.)(macmillanlearning\.com|saplinglearning\.com|macmillanhighered\.com|bfwpub\.com)$/ },
  { name: 'Publisher: W. W. Norton',       re: /(^|\.)wwnorton\.com$/ },
  { name: 'Publisher: SAGE',               re: /(^|\.)sagepub\.com$/ },
  { name: 'Publisher: Elsevier',           re: /(^|\.)(elsevier\.com|sciencedirect\.com)$/ },
  { name: 'Publisher: Jones & Bartlett',   re: /(^|\.)(jblearning\.com|jbpub\.com)$/ }
];

// Streaming services that are video by nature.
var STREAMING_15 = [
  { name: 'Films on Demand',   re: /(^|\.)(infobase\.com|fod\.infobase\.com)$/ },
  { name: 'Kanopy',            re: /(^|\.)kanopy\.com$/ },
  { name: 'Alexander Street',  re: /(^|\.)alexanderstreet\.com$/ },
  { name: 'Canvas Studio',     re: /(^|\.)instructuremedia\.com$/ }
];


// ── SIDEBAR ──────────────────────────────────────────────────

function showVideoListSidebar15() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar15')
    .setTitle('Create Video List')
    .setWidth(340);
  DocumentApp.getUi().showSidebar(html);
}

/**
 * Everything the sidebar needs to draw itself: the document's tabs (with the
 * likely ones pre-checked) and any earlier video list in the blueprint's folder.
 */
function getVideoListSidebarData15() {
  var doc  = DocumentApp.getActiveDocument();
  var data = { docName: doc.getName(), tabs: [], existing: [], folderName: '', error: '' };

  var tabs = collectTabs(doc);
  for (var i = 0; i < tabs.length; i++) {
    data.tabs.push({
      index:   i,
      title:   tabs[i].title,
      checked: /design|development|\bdev\b|export|extract|course content|content from/i.test(tabs[i].title)
    });
  }

  try {
    DriveApp.getFileById(VIDEO_LIST_TEMPLATE_ID_15).getName();
  } catch (e) {
    data.error = 'The Video List template could not be opened. Ask the tool owner to share it with you (view access is enough).';
  }

  try {
    var folder = blueprintFolder15_(doc);
    data.folderName = folder.getName();
    data.existing   = findExistingLists15_(folder, doc.getName());
  } catch (e2) {
    // A blueprint nobody can place in a folder just means no earlier list to offer.
    Logger.log('getVideoListSidebarData15: folder lookup failed: ' + e2);
  }
  return data;
}

/** The folder holding the blueprint, or My Drive when it has none. */
function blueprintFolder15_(doc) {
  var parents = DriveApp.getFileById(doc.getId()).getParents();
  return parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
}

function listTitlePrefix15_(docName) {
  return VIDEO_LIST_PREFIX_15 + ' - ' + safeName15_(docName);
}

function safeName15_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Earlier lists for this blueprint in its folder, newest first. */
function findExistingLists15_(folder, docName) {
  var prefix = listTitlePrefix15_(docName);
  var files  = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
  var found  = [];
  while (files.hasNext() && found.length < 15) {
    var f = files.next();
    if (f.getName().indexOf(prefix) === 0) {
      found.push({ id: f.getId(), name: f.getName(), url: f.getUrl(), modified: f.getLastUpdated().getTime() });
    }
  }
  found.sort(function (a, b) { return b.modified - a.modified; });
  return found.map(function (x) {
    return { id: x.id, name: x.name, url: x.url,
             modified: Utilities.formatDate(new Date(x.modified), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') };
  });
}


// ── MAIN ENTRY (sidebar-callable) ────────────────────────────

/**
 * @param {{tabIndexes:number[], duplicates:string, existingAction:string,
 *          existingId:string, lookups:boolean}} params
 *   duplicates:     'merge' = one row listing every location, 'separate' = a row per location
 *   existingAction: 'new' = separate new spreadsheet, 'addTabs' = add to existingId
 */
function createVideoList15(params) {
  var started  = Date.now();
  var doc      = DocumentApp.getActiveDocument();
  var tabs     = collectTabs(doc);
  var warnings = [];
  var picked   = (params.tabIndexes || []).filter(function (i) { return tabs[i]; });
  if (!picked.length) throw new Error('Pick at least one tab to scan.');

  // 1. Collect every link.
  var out = { items: [], skipped: [], skippedCount: 0 };
  picked.forEach(function (i) { scanTab15_(tabs[i], out); });

  // 2. Drive links need a look at the file's type.
  resolveDriveLinks15_(out, started, warnings);

  // 3. Fold repeats together (or not), videos first and review items last.
  var entries = buildEntries15_(out.items, params.duplicates === 'separate');

  // 4. Length and title lookups.
  if (params.lookups !== false) lookupDetails15_(entries, started, warnings);

  // Where no lookup gave a length, use one the author typed next to the link.
  var stated = 0;
  entries.forEach(function (e) {
    if (e.kind === 'video' && !e.seconds) {
      var secs = parseStatedLength15_(e.title + ' ' + e.note);
      if (secs) { e.seconds = secs; e.stated = true; stated++; }
    }
  });
  if (stated) warnings.push(stated + ' length(s) were read from the blueprint\'s own notes, such as "(43m)". They are the author\'s estimates; Data source says "From blueprint note".');

  var videos = entries.filter(function (e) { return e.status === 'Video'; });
  var review = entries.filter(function (e) { return e.status === 'Needs review'; });

  var result = {
    ok: true, none: false, url: '', name: '', savedNote: '',
    videoCount: uniqueKeys15_(videos), videoRows: videos.length, reviewCount: review.length,
    skippedCount: out.skippedCount, byPlatform: platformCounts15_(videos),
    skipped: out.skipped, warnings: warnings
  };

  if (!entries.length) { result.none = true; return result; }
  if (entries.length > LAST_ROW_15 - FIRST_ROW_15 + 1) {
    throw new Error('Found ' + entries.length + ' rows, which is more than the spreadsheet holds (' +
                    (LAST_ROW_15 - FIRST_ROW_15 + 1) + '). Pick fewer tabs.');
  }

  // 5. Write the spreadsheet.
  var written = writeSpreadsheet15_(doc, params, videos.concat(review), picked.map(function (i) { return tabs[i].title; }),
                                    out.skippedCount, warnings);
  result.url = written.url;
  result.name = written.name;
  result.savedNote = written.savedNote;
  return result;
}


// ── SCANNING ─────────────────────────────────────────────────

function scanTab15_(tab, out) {
  var state = {
    tab: tab.title, h: ['', '', '', '', '', ''], tableModule: '', rowLabel: '',
    lastVideoTitle: '', pendingItem: null
  };
  walkContainer15_(tab.body, state, out);
}

function walkContainer15_(container, state, out) {
  var T = DocumentApp.ElementType;
  var n = container.getNumChildren();
  for (var i = 0; i < n; i++) {
    var child = container.getChild(i);
    var type  = child.getType();
    if (type === T.PARAGRAPH)      processParagraph15_(child.asParagraph(), state, out);
    else if (type === T.LIST_ITEM) processParagraph15_(child.asListItem(), state, out);
    else if (type === T.TABLE)     walkTable15_(child.asTable(), state, out);
  }
}

function walkTable15_(table, state, out) {
  var savedModule = state.tableModule;
  var savedLabel  = state.rowLabel;
  for (var r = 0; r < table.getNumRows(); r++) {
    var row   = table.getRow(r);
    var cells = row.getNumCells();
    var label = cleanLabel15_(row.getCell(0).getText());
    var second = cells > 1 ? row.getCell(1).getText().trim() : '';
    var mh = label.match(MODULE_ROW_RE_15);
    // A Design Map module banner: "Module 3: Title" alone in its row.
    if (mh && (cells === 1 || !second)) {
      state.tableModule = 'Module ' + parseInt(mh[1], 10);
      continue;
    }
    state.rowLabel = label;
    for (var c = 0; c < cells; c++) {
      state.pendingItem = null;   // a note never carries over into the next cell
      walkContainer15_(row.getCell(c), state, out);
    }
  }
  state.tableModule = savedModule;
  state.rowLabel    = savedLabel;
}

function cleanLabel15_(t) {
  var first = String(t || '').split(/[\n\u000b]/)[0];
  return first.replace(/^[#*\s]+/, '').replace(/[*\s]+$/, '').slice(0, 60);
}

function cleanHeading15_(t) {
  return String(t || '').replace(/^[^A-Za-z0-9#]+/, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/** 0 for Heading 1 through 5 for Heading 6; -1 for normal text and Title. */
function headingLevel15_(heading) {
  var H = DocumentApp.ParagraphHeading;
  var all = [H.HEADING1, H.HEADING2, H.HEADING3, H.HEADING4, H.HEADING5, H.HEADING6];
  for (var i = 0; i < all.length; i++) if (heading === all[i]) return i;
  return -1;
}

function processParagraph15_(para, state, out) {
  var text = para.getText();
  var lv = headingLevel15_(para.getHeading());
  if (lv >= 0) {
    state.h[lv] = cleanHeading15_(text);
    for (var k = lv + 1; k < 6; k++) state.h[k] = '';
    state.lastVideoTitle = '';
  }

  // The Dev tab template names each video in a "Video: Title" line above its Embed line.
  var vm = text.match(/^\s*Video:\s*(.+?)\s*(\(H3\))?\s*$/i);
  if (vm && !/title of video/i.test(vm[1])) state.lastVideoTitle = vm[1].slice(0, 150);

  if (lv >= 0) state.pendingItem = null;
  if (!text) return;
  var runs = extractLinks15_(para.editAsText());

  // A Design Map cell often puts the link in one paragraph and the note about it
  // in the next. A paragraph with no link of its own fills the note of the last
  // link that had none.
  if (!runs.length) {
    if (state.pendingItem && lv < 0) {
      state.pendingItem.note = text.replace(/[\n\u000b]+/g, ' / ').replace(/\s+/g, ' ').trim().slice(0, 300);
      state.pendingItem = null;
    }
    return;
  }

  var last = null;
  for (var j = 0; j < runs.length; j++) {
    var made = handleLink15_(runs[j], text, runs[j + 1], state, out);
    if (made) last = made;
  }
  state.pendingItem = (last && !last.note) ? last : null;
}

/**
 * Hyperlinks (a run of text carrying a link) plus bare URLs typed or pasted as
 * plain text. Runs come back in document order.
 */
function extractLinks15_(textEl) {
  var txt = textEl.getText();
  if (!txt) return [];
  var idx  = textEl.getTextAttributeIndices();
  var runs = [];
  for (var i = 0; i < idx.length; i++) {
    var start = idx[i];
    var end   = (i + 1 < idx.length) ? idx[i + 1] : txt.length;
    var url   = textEl.getLinkUrl(start);
    if (!url) continue;
    var strike = !!textEl.isStrikethrough(start);
    var flagged = isBrokenMark15_(textEl.getBackgroundColor(start));
    var last = runs[runs.length - 1];
    if (last && last.url === url && last.end === start) {
      last.end = end;
      last.strike = last.strike && strike;
      last.flagged = last.flagged || flagged;
    } else {
      runs.push({ url: url, start: start, end: end, strike: strike, flagged: flagged, bare: false });
    }
  }
  var re = /(https?:\/\/[^\s<>"\]]+|www\.[^\s<>"\]]+)/gi;
  var m;
  while ((m = re.exec(txt)) !== null) {
    var s = m.index, e = s + m[0].length;
    var overlaps = runs.some(function (r) { return s < r.end && e > r.start; });
    if (!overlaps) runs.push({ url: m[0], start: s, end: e, strike: !!textEl.isStrikethrough(s),
                               flagged: isBrokenMark15_(textEl.getBackgroundColor(s)), bare: true });
  }
  runs.sort(function (a, b) { return a.start - b.start; });
  return runs;
}

// The Canvas Extractor highlights a link that cannot work — a mistyped or
// incomplete address, or a YouTube or Vimeo video that has been deleted — in
// Google Docs' "light red 3". Such a link is listed as Needs review.
var BROKEN_LINK_HIGHLIGHT_15 = '#f4cccc';
var BROKEN_LINK_REASON_15 = 'Highlighted light red in the blueprint: the Canvas Extractor found that this link ' +
                            'cannot work as written, or that the video has been deleted';
function isBrokenMark15_(color) {
  return String(color || '').toLowerCase() === BROKEN_LINK_HIGHLIGHT_15;
}

function handleLink15_(run, txt, nextRun, state, out) {
  var linkText = txt.substring(run.start, run.end).replace(/\s+/g, ' ').trim();
  var location = locationOf15_(state);
  var cls = classifyLink15_(run.url, linkText, { videoHint: location.videoHint });

  if (cls.kind === 'skip') {
    out.skippedCount++;
    if (out.skipped.length < MAX_SKIPPED_SHOWN_15) {
      out.skipped.push({ text: linkText.slice(0, 80), url: (cls.url || run.url).slice(0, 140), reason: cls.reason });
    }
    return null;
  }

  var pre  = precedingText15_(txt, run.start);
  var post = txt.substring(run.end, nextRun ? nextRun.start : txt.length)
                .replace(/^[\s\]\)>.\-:;,]+/, '').replace(/[\n\u000b]+/g, ' / ').replace(/\s+/g, ' ').trim().slice(0, 300);

  var item = {
    cls: cls,
    title: titleOf15_(run, linkText, pre, txt, state),
    url: cls.url,
    strike: run.strike,
    flagged: !!run.flagged,
    source: state.tab,
    module: location.module,
    detail: location.detail,
    note: post
  };
  out.items.push(item);
  return item;
}

/** Module, finer location and whether the surroundings talk about video. */
function locationOf15_(state) {
  var h = state.h;
  var module = state.tableModule;
  if (!module) {
    for (var i = 0; i < 4 && !module; i++) {
      var m = h[i].match(HEADING_MODULE_RE_15);
      if (m) module = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + parseInt(m[2], 10);
    }
  }
  if (!module) module = h[1] ? h[1].slice(0, 60) : (h[0] ? h[0].slice(0, 60) : '');

  var detail = '';
  if (state.rowLabel) {
    detail = state.rowLabel;
  } else {
    var parts = [];
    for (var j = 2; j < 6; j++) {
      if (h[j] && !/^due by/i.test(h[j]) && !HEADING_MODULE_RE_15.test(h[j])) parts.push(h[j]);
    }
    detail = parts.slice(-2).join(' › ');
  }
  var hintText = state.rowLabel + ' ' + h[2] + ' ' + h[3] + ' ' + h[4];
  return {
    module: module || '(no module heading)',
    detail: detail,
    videoHint: VIDEO_SECTION_RE_15.test(hintText)
  };
}

function isGenericText15_(t) {
  var s = String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return !s || GENERIC_TEXT_RE_15.test(s);
}

/** The words just before a link on its own line, trimmed of list markers and brackets. */
function precedingText15_(txt, start) {
  var seg = txt.substring(0, start);
  seg = seg.substring(Math.max(seg.lastIndexOf('\n'), seg.lastIndexOf('\u000b')) + 1);
  seg = seg.replace(/[\s\[\(<:\-–—|]+$/, '').replace(/^[\s#*•\-–~\[\(]+/, '').trim();
  if (/^\d*$/.test(seg)) return '';
  if (seg.length > 100) {
    var cut = seg.slice(-100);
    seg = cut.substring(cut.indexOf(' ') + 1);
  }
  return seg;
}

function titleOf15_(run, linkText, pre, txt, state) {
  var urlText = run.bare || /^(https?:\/\/|www\.)/i.test(linkText);
  if (!urlText && linkText) {
    if (!isGenericText15_(linkText)) return linkText.slice(0, 200);
    return pre ? (pre + ' (' + linkText + ')').slice(0, 200) : linkText;
  }
  if (state.lastVideoTitle && /^\s*embed/i.test(txt)) return state.lastVideoTitle;
  return pre ? pre.slice(0, 200) : '';   // empty: a lookup title or the URL fills it in later
}


// ── CLASSIFICATION ───────────────────────────────────────────
// Pure functions from here to "DRIVE": no Apps Script services, so they can be
// run and tested outside Google.

function skip15_(url, reason)            { return { kind: 'skip',   url: url, reason: reason, platform: '', key: '', id: '' }; }
function review15_(url, platform, reason) { return { kind: 'review', url: url, reason: reason, platform: platform || 'Other / unknown', key: keyFromUrl15_(url), id: '' }; }
function video15_(url, platform, key, id) { return { kind: 'video',  url: url, reason: '', platform: platform, key: key || keyFromUrl15_(url), id: id || '' }; }

/** Cleans a raw URL: scheme added, trailing punctuation dropped, proxy and redirect wrappers unwrapped. '' when it is not a web link. */
function normalizeUrl15_(raw, depth) {
  var u = String(raw || '').trim().replace(/^[<(\[\s]+/, '').replace(/[>\]\s]+$/, '');
  u = u.replace(/[.,;:!?'"]+$/, '');
  if (u.charAt(u.length - 1) === ')' && u.indexOf('(') === -1) u = u.slice(0, -1);
  if (/^www\./i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\//i.test(u)) return '';
  if ((depth || 0) < 2) {
    var host = hostOf15_(u);
    var inner = null;
    if (/ezproxy|\.proxy\.|libproxy/.test(host)) inner = queryParam15_(u, 'url') || queryParam15_(u, 'qurl');
    else if (/(^|\.)google\.com$/.test(host) && /^\/url/.test(pathOf15_(u))) inner = queryParam15_(u, 'q') || queryParam15_(u, 'url');
    if (inner) {
      var again = normalizeUrl15_(inner, (depth || 0) + 1);
      if (again) return again;
    }
  }
  return u;
}

function hostOf15_(u) {
  return String(u).replace(/^https?:\/\//i, '').split(/[\/?#]/)[0].replace(/:\d+$/, '').toLowerCase();
}
function pathOf15_(u) {
  var m = String(u).replace(/^https?:\/\/[^\/?#]*/i, '').match(/^[^?#]*/);
  return m ? m[0] : '';
}
function queryOf15_(u) {
  var m = String(u).match(/\?([^#]*)/);
  return m ? m[1] : '';
}
function queryParam15_(u, name) {
  var parts = queryOf15_(u).split('&');
  for (var i = 0; i < parts.length; i++) {
    var kv = parts[i].split('=');
    if (kv[0] === name && kv[1] !== undefined) {
      try { return decodeURIComponent(kv[1].replace(/\+/g, ' ')); } catch (e) { return kv[1]; }
    }
  }
  return '';
}

/** Two links to the same video must give the same key, whatever tracking they carry. */
function keyFromUrl15_(u) {
  var q = queryOf15_(u).split('&').filter(function (p) {
    return p && !/^(utm_|fbclid|si=|feature=|t=|start=)/i.test(p);
  }).sort().join('&');
  return (hostOf15_(u).replace(/^www\./, '') + pathOf15_(u).replace(/\/+$/, '') + (q ? '?' + q : '')).toLowerCase();
}

/**
 * Decides what a link is from its URL, falling back on its text and on whether
 * it sits in a video section.
 * @param {string} raw        the URL as found
 * @param {string} linkText   the visible text (may be the URL itself)
 * @param {{videoHint:boolean}} ctx
 * @returns {{kind:string, url:string, reason:string, platform:string, key:string, id:string}}
 *   kind is 'video', 'review', 'skip', or 'drive' (a file whose type still has to be looked up)
 */
function classifyLink15_(raw, linkText, ctx) {
  ctx = ctx || {};
  var url = normalizeUrl15_(raw);
  if (!url) return skip15_('', 'Not a web link');

  var host = hostOf15_(url), path = pathOf15_(url), lpath = path.toLowerCase(), m, i;
  var text = String(linkText || '');
  var saysVideo = VIDEO_WORDS_RE_15.test(text);

  if (PLACEHOLDER_HOSTS_RE_15.test(host)) return skip15_(url, 'Placeholder link');
  if (SKIP_HOSTS_RE_15.test(host))        return skip15_(url, 'Help page or reference site');
  if (AUDIO_HOSTS_RE_15.test(host))       return skip15_(url, 'Audio');

  // YouTube
  if (/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host)) {
    var yid = '';
    if (/youtu\.be$/.test(host)) { m = path.match(/^\/([\w-]{11})/); yid = m ? m[1] : ''; }
    else if (lpath === '/watch')  { yid = queryParam15_(url, 'v'); }
    else { m = path.match(/^\/(?:embed|shorts|live|v)\/([\w-]+)/i); yid = m ? m[1] : ''; }
    if (/^[\w-]{11}$/.test(yid)) return video15_(url, 'YouTube', 'yt:' + yid, yid);
    if (/^\/(playlist|channel|c|user|@)/i.test(path) || lpath === '/' || lpath === '')
      return review15_(url, 'YouTube', 'YouTube playlist or channel page, not a single video');
    return review15_(url, 'YouTube', "YouTube link, couldn't read the video ID");
  }

  // Vimeo
  if (/(^|\.)vimeo\.com$/.test(host)) {
    m = path.match(/\/(\d{6,})/);
    if (m) return video15_(url, 'Vimeo', 'vimeo:' + m[1], m[1]);
    return review15_(url, 'Vimeo', 'Vimeo link without a video number');
  }

  // TED
  if (/(^|\.)ted\.com$/.test(host)) {
    return /^\/talks\//.test(lpath) ? video15_(url, 'TED') : skip15_(url, 'TED page, not a talk');
  }

  // Panopto. Only a viewer or embed link is a video; folders and the home page are not.
  if (/(^|\.)panopto\.(com|eu)$/.test(host)) {
    if (/\/pages\/(viewer|embed)\.aspx$/.test(lpath)) {
      var pid = (queryParam15_(url, 'id') || '').toLowerCase();
      return video15_(url, 'Panopto', pid ? 'pan:' + pid : '', pid);
    }
    if (/\/pages\/(sessions\/list|home)\.aspx$/.test(lpath) || lpath === '/' || lpath === '') return skip15_(url, 'Panopto folder or home page');
    return review15_(url, 'Panopto', 'Panopto link that is not a viewer or embed page');
  }

  // Kaltura
  if (/(^|\.)kaltura\.com$/.test(host) || /^kaf\./.test(host)) {
    return /(\/media\/|entry_id|\/id\/|\/playlist\/)/.test(lpath + '?' + queryOf15_(url))
      ? video15_(url, 'Kaltura') : review15_(url, 'Kaltura', "Kaltura link, can't tell whether it's a video");
  }

  // Zoom recordings
  if (/(^|\.)zoom\.us$/.test(host)) {
    return /^\/rec\//.test(lpath) ? video15_(url, 'Zoom') : skip15_(url, 'Zoom meeting link');
  }

  // Google Drive and Docs
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    m = path.match(/\/file\/d\/([\w-]+)/);
    var did = m ? m[1] : ((lpath === '/open' || lpath === '/uc') ? queryParam15_(url, 'id') : '');
    if (did) return { kind: 'drive', url: url, reason: '', platform: 'Google Drive', key: 'drive:' + did, id: did };
    if (/\/folders\//.test(lpath) || /^\/drive\//.test(lpath)) return skip15_(url, 'Drive folder');
    if (host === 'docs.google.com') return skip15_(url, 'Google Docs, Sheets, Slides or Forms file');
    return review15_(url, 'Google Drive', 'Google Drive link of an unrecognised kind');
  }

  // LinkedIn Learning, Khan Academy
  if (/(^|\.)linkedin\.com$/.test(host)) {
    return /^\/learning\//.test(lpath) ? video15_(url, 'LinkedIn Learning') : skip15_(url, 'LinkedIn page');
  }
  if (/(^|\.)khanacademy\.org$/.test(host)) {
    return /\/v\//.test(lpath) ? video15_(url, 'Khan Academy') : skip15_(url, 'Khan Academy page, not a video');
  }

  // Streaming services
  for (i = 0; i < STREAMING_15.length; i++) {
    if (STREAMING_15[i].re.test(host)) return video15_(url, STREAMING_15[i].name);
  }

  // Links back into Canvas: skip unless they look like media.
  if (/(^|\.)instructure\.com$/.test(host) || /^canvas\./.test(host)) {
    return /(media_objects|media_attachments|external_tools|studio)/.test(lpath + '?' + queryOf15_(url))
      ? review15_(url, 'Other / unknown', 'Link into Canvas that may be media')
      : skip15_(url, 'Link into Canvas');
  }

  // Publishers
  for (i = 0; i < PUBLISHERS_15.length; i++) {
    if (PUBLISHERS_15[i].re.test(host)) {
      return (saysVideo || ctx.videoHint || /video|watch|lecture|media/.test(lpath))
        ? video15_(url, PUBLISHERS_15[i].name)
        : review15_(url, PUBLISHERS_15[i].name, "Publisher link, can't tell whether it's a video");
    }
  }

  // Anything else: judge by file type, then by words.
  if (VIDEO_EXT_RE_15.test(path)) return video15_(url, 'Other / unknown');
  if (AUDIO_EXT_RE_15.test(path)) return skip15_(url, 'Audio');
  if (DOC_EXT_RE_15.test(path))   return skip15_(url, 'Document or image file');
  if (saysVideo)       return review15_(url, 'Other / unknown', "Link text mentions video, but the URL isn't recognized");
  if (ctx.videoHint)   return review15_(url, 'Other / unknown', "Link is in a video section, but the URL isn't recognized");
  return skip15_(url, 'Not recognized as video');
}

/**
 * A length someone typed next to a link: "(43m)", "[36 minutes]", "(1h)", "(61 min)",
 * "(2hr 30 min)". Only text in brackets counts, so "11:59 p.m." and "Chapter 3" never match.
 * Returns seconds, 0 when none is found. The first one found wins.
 */
function parseStatedLength15_(text) {
  var re = /[\(\[]\s*[≈~]?\s*(?:(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b)?\s*,?\s*(?:(\d+)\s*(?:minutes?|mins?|m)\b)?\s*[\)\]]?/gi;
  var s = String(text || ''), m;
  while ((m = re.exec(s)) !== null) {
    if (m[1] || m[2]) return Math.round((parseFloat(m[1]) || 0) * 3600 + (parseInt(m[2], 10) || 0) * 60);
  }
  return 0;
}

/** "PT1H2M3S" to seconds. 0 when it cannot be read (a live stream reports PT0S). */
function parseIsoDuration15_(iso) {
  var m = String(iso || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
}


// ── DRIVE ────────────────────────────────────────────────────

/** Looks up each Drive file once and turns its link into video, review or skip. */
function resolveDriveLinks15_(out, started, warnings) {
  var cache = {}, lookups = 0, over = false;
  var keep = [];
  out.items.forEach(function (item) {
    if (item.cls.kind !== 'drive') { keep.push(item); return; }
    var id = item.cls.id;
    if (!cache[id]) {
      if (lookups >= MAX_DRIVE_LOOKUPS_15 || Date.now() - started > TIME_BUDGET_MS_15) {
        over = true;
        cache[id] = { kind: 'review', reason: "Google Drive link, file type wasn't checked (too many Drive links)" };
      } else {
        lookups++;
        cache[id] = driveFileKind15_(id);
      }
    }
    var r = cache[id];
    if (r.kind === 'skip') {
      out.skippedCount++;
      if (out.skipped.length < MAX_SKIPPED_SHOWN_15) out.skipped.push({ text: item.title.slice(0, 80), url: item.url.slice(0, 140), reason: r.reason });
      return;
    }
    item.cls = { kind: r.kind, url: item.cls.url, reason: r.reason || '', platform: 'Google Drive', key: item.cls.key, id: id };
    if (!item.title && r.name) item.title = r.name;
    keep.push(item);
  });
  out.items = keep;
  if (over) warnings.push('Some Google Drive links were not checked because there were too many. They are in Needs review.');
}

function driveFileKind15_(id) {
  try {
    var f = DriveApp.getFileById(id);
    var mime = f.getMimeType() || '', name = f.getName() || '';
    if (/^video\//.test(mime) || (VIDEO_EXT_RE_15.test(name) && /octet-stream/.test(mime))) return { kind: 'video', name: name };
    if (/^(audio|image|text)\//.test(mime) || /^application\/(pdf|msword|vnd\.|zip|rtf)/.test(mime)) {
      return { kind: 'skip', reason: 'Google Drive file is not a video (' + mime.split('/').pop().slice(0, 40) + ')' };
    }
    return { kind: 'review', reason: "Google Drive link, file type couldn't be determined", name: name };
  } catch (e) {
    return { kind: 'review', reason: "Google Drive link couldn't be opened (no access, or not found)" };
  }
}


// ── ENTRIES (one row each) ───────────────────────────────────

/**
 * Turns the collected links into rows. In 'merge' mode a video that appears more
 * than once becomes one row whose location columns list every place, one per line.
 */
function buildEntries15_(items, separate) {
  var order = [], byKey = {};
  items.forEach(function (it) {
    var status = it.cls.kind === 'video' && !it.flagged ? 'Video' : 'Needs review';
    var reason = it.flagged ? BROKEN_LINK_REASON_15 : it.cls.reason;
    var loc = { source: it.source, module: it.module, detail: it.detail };
    if (!separate && it.cls.key && byKey[it.cls.key]) {
      var e = byKey[it.cls.key];
      e.locs.push(loc);
      e.strikes.push(it.strike);
      if (!e.title && it.title) e.title = it.title;
      if (!e.note && it.note) e.note = it.note;
      if (it.flagged) {
        // The same address marked broken anywhere is broken everywhere.
        e.status = 'Needs review';
        e.reason = BROKEN_LINK_REASON_15;
        e.flagged = true;
      } else if (status === 'Video' && !e.flagged) {
        e.status = 'Video';   // a recognised link beats a flagged copy of it
      }
      return;
    }
    var entry = {
      key: it.cls.key, id: it.cls.id, kind: it.cls.kind, platform: it.cls.platform, url: it.url,
      title: it.title, note: it.note, reason: reason, status: status, flagged: !!it.flagged,
      locs: [loc], strikes: [it.strike],
      seconds: 0, captions: 'Unknown', looked: false
    };
    order.push(entry);
    if (!separate && entry.key) byKey[entry.key] = entry;
  });
  var vids = order.filter(function (e) { return e.status === 'Video'; });
  var rev  = order.filter(function (e) { return e.status !== 'Video'; });
  return vids.concat(rev);
}

function uniqueKeys15_(entries) {
  var seen = {}, n = 0;
  entries.forEach(function (e) {
    var k = e.key || e.url;
    if (!seen[k]) { seen[k] = true; n++; }
  });
  return n;
}

function platformCounts15_(videos) {
  var seen = {}, counts = {}, list = [];
  videos.forEach(function (e) {
    var k = e.key || e.url;
    if (seen[k]) return;
    seen[k] = true;
    counts[e.platform] = (counts[e.platform] || 0) + 1;
  });
  Object.keys(counts).forEach(function (p) { list.push([p, counts[p]]); });
  list.sort(function (a, b) { return b[1] - a[1]; });
  return list;
}


// ── LOOKUPS (YouTube, Vimeo) ─────────────────────────────────

function lookupDetails15_(entries, started, warnings) {
  // YouTube: up to 50 videos per request, one quota unit each request.
  var ytEntries = entries.filter(function (e) { return e.kind === 'video' && e.platform === 'YouTube' && e.id; });
  if (ytEntries.length) {
    if (typeof YouTube === 'undefined') {
      warnings.push("The YouTube service isn't switched on in this project, so YouTube lengths and titles were not looked up.");
    } else {
      try {
        var ids = [], seen = {};
        ytEntries.forEach(function (e) { if (!seen[e.id]) { seen[e.id] = true; ids.push(e.id); } });
        var info = {};
        for (var i = 0; i < ids.length; i += 50) {
          var res = YouTube.Videos.list('snippet,contentDetails', { id: ids.slice(i, i + 50).join(','), maxResults: 50 });
          (res.items || []).forEach(function (it) {
            info[it.id] = {
              title: it.snippet && it.snippet.title,
              seconds: parseIsoDuration15_(it.contentDetails && it.contentDetails.duration),
              captions: it.contentDetails && it.contentDetails.caption
            };
          });
        }
        ytEntries.forEach(function (e) {
          var d = info[e.id];
          if (!d) {
            e.status = 'Needs review';
            e.reason = 'YouTube video not found (private, removed, or a mistyped ID)';
            return;
          }
          e.looked = true;
          e.seconds = d.seconds;
          if (!e.title || /^(https?:\/\/|www\.)/i.test(e.title)) e.title = d.title || e.title;
          // The "caption" flag says captions exist; it does not say who made them,
          // so Caption type stays Unknown. Only "true" is reported.
          if (d.captions === 'true') e.captions = 'Yes';
        });
      } catch (err) {
        warnings.push('YouTube lookup failed (' + String(err.message || err).slice(0, 120) + '). Lengths for YouTube videos are blank.');
      }
    }
  }

  // Vimeo: a public lookup, one request per video.
  var vimeo = entries.filter(function (e) { return e.kind === 'video' && e.platform === 'Vimeo' && e.id; });
  var done = 0, skippedVimeo = 0;
  vimeo.forEach(function (e) {
    if (done >= MAX_VIMEO_LOOKUPS_15 || Date.now() - started > TIME_BUDGET_MS_15) { skippedVimeo++; return; }
    done++;
    try {
      var resp = UrlFetchApp.fetch('https://vimeo.com/api/oembed.json?url=' + encodeURIComponent('https://vimeo.com/' + e.id),
                                   { muteHttpExceptions: true });
      if (resp.getResponseCode() === 200) {
        var j = JSON.parse(resp.getContentText());
        e.looked = true;
        e.seconds = +j.duration || 0;
        if (!e.title || /^(https?:\/\/|www\.)/i.test(e.title)) e.title = j.title || e.title;
      }
    } catch (err2) { /* a failed lookup leaves the row as it was */ }
  });
  if (skippedVimeo) warnings.push(skippedVimeo + ' Vimeo video(s) were not looked up (limit or time).');
}


// ── SPREADSHEET ──────────────────────────────────────────────

function writeSpreadsheet15_(doc, params, entries, scannedTabs, skippedCount, warnings) {
  var tz     = Session.getScriptTimeZone();
  var stamp  = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH.mm');
  var name   = listTitlePrefix15_(doc.getName()) + ' - ' + stamp;
  var folder = blueprintFolder15_(doc);
  var savedNote = '';
  var ss, vName, tName;

  var template = SpreadsheetApp.openById(VIDEO_LIST_TEMPLATE_ID_15);

  if (params.existingAction === 'addTabs' && params.existingId) {
    ss = SpreadsheetApp.openById(params.existingId);
    vName = uniqueTabName15_(ss, VIDEOS_TAB_15 + ' ' + stamp);
    tName = uniqueTabName15_(ss, TOTALS_TAB_15 + ' ' + stamp);
    template.getSheetByName(VIDEOS_TAB_15).copyTo(ss).setName(vName);
    template.getSheetByName(TOTALS_TAB_15).copyTo(ss).setName(tName);
    if (!ss.getSheetByName(LISTS_TAB_15)) template.getSheetByName(LISTS_TAB_15).copyTo(ss).setName(LISTS_TAB_15);
    name = ss.getName();
  } else {
    var copy;
    try {
      copy = DriveApp.getFileById(VIDEO_LIST_TEMPLATE_ID_15).makeCopy(name, folder);
    } catch (e) {
      // No permission to add files to the blueprint's folder.
      copy = DriveApp.getFileById(VIDEO_LIST_TEMPLATE_ID_15).makeCopy(name);
      savedNote = "You can't add files to the blueprint's folder, so the list was saved in your My Drive instead.";
    }
    ss = SpreadsheetApp.openById(copy.getId());
    vName = VIDEOS_TAB_15 + ' ' + stamp;
    tName = TOTALS_TAB_15 + ' ' + stamp;
    ss.getSheetByName(VIDEOS_TAB_15).setName(vName);
    ss.getSheetByName(TOTALS_TAB_15).setName(tName);
  }

  var vSheet = ss.getSheetByName(vName);
  var tSheet = ss.getSheetByName(tName);
  var lSheet = ss.getSheetByName(LISTS_TAB_15);

  fillVideosSheet15_(vSheet, lSheet, doc.getName(), entries);
  fillTotalsSheet15_(tSheet, vName, doc.getName(), stamp, scannedTabs, skippedCount, entries, warnings);

  if (params.existingAction === 'addTabs') {
    ss.setActiveSheet(vSheet);
  }
  return { url: ss.getUrl(), name: name, savedNote: savedNote };
}

function uniqueTabName15_(ss, base) {
  var n = base, i = 2;
  while (ss.getSheetByName(n)) n = base + ' (' + (i++) + ')';
  return n;
}

/** Text typed into a cell is parsed like the UI does: a leading = + - @ would become a formula or number. */
function safeCell15_(s) {
  s = String(s || '');
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function fillVideosSheet15_(sheet, lists, courseTitle, entries) {
  sheet.getRange('A1').setValue(safeCell15_(courseTitle));

  var n = entries.length;
  var values = [], links = [];
  entries.forEach(function (e) {
    var locSource = e.locs.map(function (l) { return l.source; }).join('\n');
    var locModule = e.locs.map(function (l) { return l.module; }).join('\n');
    var locDetail = e.locs.map(function (l) { return l.detail || ''; }).join('\n');
    var title = e.title && !/^(https?:\/\/|www\.)/i.test(e.title) ? e.title : (e.title || e.url);
    var inCanvas = e.strikes.every(function (s) { return s; }) ? 'Yes' : 'No';
    values.push([
      safeCell15_(title), e.url, e.platform || 'Other / unknown', safeCell15_(locSource), safeCell15_(locModule),
      safeCell15_(locDetail), safeCell15_(e.note || ''),
      e.seconds ? e.seconds / 86400 : '', e.captions || 'Unknown', 'Unknown', '',
      e.looked ? 'Auto' : (e.stated ? 'From blueprint note' : 'Not checked'), inCanvas, e.status, e.status === 'Video' ? '' : e.reason, ''
    ]);
    links.push([SpreadsheetApp.newRichTextValue().setText(title).setLinkUrl(e.url).build()]);
  });

  sheet.getRange(FIRST_ROW_15, 1, n, NUM_COLS_15).setValues(values);
  sheet.getRange(FIRST_ROW_15, 1, n, 1).setRichTextValues(links);

  // A tab copied from the template loses the cross-sheet dropdown; set it again.
  if (lists) {
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(lists.getRange('A2:A60'), true).setAllowInvalid(true).build();
    sheet.getRange(FIRST_ROW_15, 3, LAST_ROW_15 - FIRST_ROW_15 + 1, 1).setDataValidation(rule);
  }
}

/**
 * Writes the Totals tab. Every number is a formula over the Videos tab; they are
 * written here, not copied, because a copied tab's references to the Videos tab
 * would still point at the template's.
 */
function fillTotalsSheet15_(t, vName, docName, stamp, scannedTabs, skippedCount, entries, warnings) {
  var V = "'" + vName.replace(/'/g, "''") + "'!";
  var Q = V + '$Q$3:$Q', H = V + '$H$3:$H', J = V + '$J$3:$J', C = V + '$C$3:$C', D = V + '$D$3:$D', N = V + '$N$3:$N', R = V + '$R$3:$R';

  t.getRange('B2').setValue(safeCell15_(docName));
  t.getRange('B3').setValue("'" + stamp);   // text, so it is not turned into a date
  t.getRange('B4').setValue(safeCell15_(scannedTabs.join(', ')));
  t.getRange('B18').setValue(skippedCount);

  t.getRange('B8:D8').setFormulas([[
    '=SUMIFS(' + Q + ',' + R + ',1)',
    '=SUMIFS(' + H + ',' + Q + ',1,' + R + ',1)',
    '=C8*1440']]);
  t.getRange('B11:D15').setFormulas([
    ['=SUM(' + Q + ')', '=SUMIFS(' + H + ',' + Q + ',1)', '=C11*1440'],
    ['=COUNTIFS(' + Q + ',1,' + J + ',"Human reviewed")', '=SUMIFS(' + H + ',' + Q + ',1,' + J + ',"Human reviewed")', '=C12*1440'],
    ['=COUNTIFS(' + Q + ',1,' + J + ',"Auto-generated only")+COUNTIFS(' + Q + ',1,' + J + ',"None")',
     '=SUMIFS(' + H + ',' + Q + ',1,' + J + ',"Auto-generated only")+SUMIFS(' + H + ',' + Q + ',1,' + J + ',"None")', '=C13*1440'],
    ['=B11-B12-B13', '=C11-C12-C13', '=C14*1440'],
    ['=B13+B14', '=C13+C14', '=C15*1440']]);
  t.getRange('B16').setFormula('=COUNTIFS(' + Q + ',1,' + H + ',"")');
  t.getRange('B17').setFormula('=COUNTIF(' + N + ',"Needs review")');

  var plat = [], i;
  for (i = 0; i < 30; i++) {
    var r = 21 + i;
    plat.push(['=IF(Lists!A' + (i + 2) + '="","",Lists!A' + (i + 2) + ')',
               '=IF($A' + r + '="","",COUNTIFS(' + Q + ',1,' + C + ',$A' + r + '))',
               '=IF($A' + r + '="","",SUMIFS(' + H + ',' + Q + ',1,' + C + ',$A' + r + '))',
               '=IF($A' + r + '="","",C' + r + '*1440)']);
  }
  t.getRange('A21:D50').setFormulas(plat);

  var sources = [], seen = {};
  entries.forEach(function (e) {
    e.locs.forEach(function (l) { if (!seen[l.source]) { seen[l.source] = true; sources.push(l.source); } });
  });
  if (sources.length > 6) warnings.push('More than 6 source tabs; the Totals tab lists the first 6.');
  var srcRows = [];
  for (i = 0; i < 6; i++) {
    var rr = 53 + i;
    srcRows.push([sources[i] || '',
                  '=IF($A' + rr + '="","",COUNTIFS(' + Q + ',1,' + D + ',$A' + rr + '))',
                  '=IF($A' + rr + '="","",SUMIFS(' + H + ',' + Q + ',1,' + D + ',$A' + rr + '))',
                  '=IF($A' + rr + '="","",C' + rr + '*1440)']);
  }
  t.getRange('A53:A58').setValues(srcRows.map(function (x) { return [safeCell15_(x[0])]; }));
  t.getRange('B53:D58').setFormulas(srcRows.map(function (x) { return [x[1], x[2], x[3]]; }));
}
