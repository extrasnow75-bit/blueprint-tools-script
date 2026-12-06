// ============================================================
// Blueprint Tools — Code2.gs
// Adds activity directions to the Development tab of a blueprint doc.
// ------------------------------------------------------------
// Last updated on 2026-12-06 at 12:00 MST
// ============================================================

// -----------------------------------------------------------
// CONSTANTS
// -----------------------------------------------------------

var BP_VER_Code2 = '2026-12-06 12:00';  // keep equal to "Last updated on" above; Code14.gs reads it

const DEFAULT_SOURCE_URL =
  'https://docs.google.com/document/d/1jTBx3itcf-sI8RFbxzFEpGjkPZ-uFRsXJlWcgKhgywM/edit';

const DIRECTIONS_PLACEHOLDER_TEXT = 'Directions go here\u2026'; // U+2026 ellipsis

// Direction options keyed by tool type (as it appears before the semicolon in the doc).
const DIRECTION_OPTIONS = {
  'Page': {
    defaultChoice: 'Readings and Multimedia',
    options: [
      'Readings and Multimedia',
      'Zoom Meetings (Scheduled)',
      'Proctored Exams Instructions Page',
      'Course Evaluation Page',
      '[Leave Blank]'
    ]
  },
  'Assignment': {
    defaultChoice: 'Document Upload',
    options: [
      'Document Upload',
      'Text Entry',
      'Video Assignment (Panopto)',
      'Group Assignment Submission',
      'Peer Review of Assignment',
      'Peer Review of Assignment - Reminder',
      'Journal Assignment (Private: Student-Instructor)',
      'Journal Discussion (Not Private: Student-Student)',
      'LTI Assignments (External Tool Integrations)',
      'Perusall LTI Reading Annotations Assignment',
      'Perusall LTI Video Annotations Assignment',
      'Canvas Annotation Tool Practice Activity',
      'Canvas Annotation Tool Activity',
      'Course Evaluation Assignment',
      'Proof of Completion: AI Literacy Course',
      '[Leave Blank]'
    ]
  },
  'Assignment (Not Graded)': {
    defaultChoice: 'Discussion Reply Reminder',
    options: [
      'Discussion Reply Reminder',
      'Video Discussion Reply Reminder',
      '[Leave Blank]'
    ]
  },
  'Discussion': {
    defaultChoice: 'Discussion with Reply Reminder',
    options: [
      'Discussion with Reply Reminder',
      'Video Discussion with Reply Reminder',
      'Discussion: Class Introductions',
      'Video Discussion: Class Introductions',
      '[Leave Blank]'
    ]
  },
  'Quiz (Classic)': {
    defaultChoice: 'Module Quiz',
    options: [
      'Module Quiz',
      'Syllabus Quiz',
      'Proctored Exam',
      'Module Evaluation',
      'Mid-Course Evaluation',
      '[Leave Blank]'
    ]
  },
  'Quiz (New)': {
    defaultChoice: 'Module Quiz',
    options: [
      'Module Quiz',
      '[Leave Blank]'
    ]
  }
};

// Known tool-type strings that appear as standalone lines in the source doc (skip them).
const KNOWN_TOOL_NAMES = [
  'page',
  'assignment',
  'assignment (not graded)',
  'discussion',
  'quiz (classic)',
  'quiz (new)'
];


// -----------------------------------------------------------
// MENU
// -----------------------------------------------------------

/**
 * Creates the custom menu when the document is opened.
 */
// -----------------------------------------------------------
// SIDEBAR
// -----------------------------------------------------------

/**
 * Opens the directions sidebar (360 px wide).
 */
function showDirectionsSidebar() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar2')
    .setTitle('Deploy Activity Directions')
    .setWidth(360);
  DocumentApp.getUi().showSidebar(html);
}


// -----------------------------------------------------------
// SERVER FUNCTIONS CALLED BY SIDEBAR
// -----------------------------------------------------------

/**
 * Returns the data the sidebar needs on load:
 *   { defaultUrl, activities, directionOptions, moduleList }
 *
 * activities:    [{title, toolType}] — deduplicated, ordered (from first module)
 * directionOptions: the DIRECTION_OPTIONS constant (serialised for the client)
 * moduleList:    ['Module 1', 'Module 2', …] — all numbered modules found
 */
/**
 * Single-pass scan of the Development tab body that returns both the ordered
 * module list and each module's deduplicated activity pattern.
 * Avoids the double tab-walk that separate per-list / per-pattern calls produce.
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @returns {{ moduleList: string[], activitiesByModule: Object }}
 */
function collectAllModuleActivities(body) {
  var H2 = DocumentApp.ParagraphHeading.HEADING2;
  var H4 = DocumentApp.ParagraphHeading.HEADING4;
  var moduleList         = [];
  var activitiesByModule = {};
  var seenByModule       = {};
  var currentModule      = null;
  var numChildren        = body.getNumChildren();

  for (var i = 0; i < numChildren; i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para    = child.asParagraph();
    var heading = para.getHeading();
    var text    = para.getText().trim();

    if (heading === H2) {
      var match = text.match(/^((?:module|week)\s+\d+)/i);
      if (match) {
        currentModule = match[1];
        moduleList.push(currentModule);
        activitiesByModule[currentModule] = [];
        seenByModule[currentModule]       = {};
      } else {
        currentModule = null;
      }
      continue;
    }

    if (!currentModule) continue;

    if (heading === H4) {
      var actTitle = stripActivityHeading(text);
      var toolType = getToolTypeForSlot(body, para, i);
      if (!seenByModule[currentModule][actTitle]) {
        seenByModule[currentModule][actTitle] = true;
        activitiesByModule[currentModule].push({ title: actTitle, toolType: toolType });
      }
    }
  }

  return { moduleList: moduleList, activitiesByModule: activitiesByModule };
}

function getSidebarData() {
  var doc  = DocumentApp.getActiveDocument();
  var body = getDevelopmentTabBody(doc);

  if (!body) {
    return {
      defaultUrl:         DEFAULT_SOURCE_URL,
      activities:         [],
      directionOptions:   DIRECTION_OPTIONS,
      moduleList:         ['Module 1'],
      activitiesByModule: { 'Module 1': [] }
    };
  }

  var data       = collectAllModuleActivities(body);
  var moduleList = data.moduleList.length > 0 ? data.moduleList : ['Module 1'];

  return {
    defaultUrl:         DEFAULT_SOURCE_URL,
    activities:         data.activitiesByModule[moduleList[0]] || [],
    directionOptions:   DIRECTION_OPTIONS,
    moduleList:         moduleList,
    activitiesByModule: data.activitiesByModule
  };
}

/**
 * Returns the activity pattern for a specific module title.
 * Called by the sidebar when the user changes the model-module dropdown.
 *
 * @param {string} moduleTitle — e.g. "Module 2" or "Week 3"
 * @returns {Array<{title: string, toolType: string|null}>}
 */
function getActivityPatternForModule(moduleTitle) {
  return getActivityPattern(moduleTitle);
}

/**
 * Lists the activity titles that have directions in one model module, so the
 * sidebar can offer a per-activity picker (deploy only the chosen activities).
 * Titles are in document order; placeholder-only slots are excluded by
 * readModuleContent_, so this reflects activities that actually have content.
 *
 * @param {string} modelModuleTitle
 * @returns {{ activities: string[] }}
 */
function getModelActivitiesNoAi(modelModuleTitle) {
  var doc     = DocumentApp.getActiveDocument();
  var devBody = getDevelopmentTabBody(doc);
  if (!devBody) return { activities: [] };
  var content = readModuleContent_(devBody, modelModuleTitle);
  return { activities: Object.keys(content) };
}

// -----------------------------------------------------------
// DEPLOY FROM MODEL MODULE
// -----------------------------------------------------------

/**
 * Reads the content currently in each activity slot of the given module.
 * Returns a map of strippedActivityTitle → [elements].
 * Slots that still contain only the placeholder are excluded.
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @param {string} moduleTitle  e.g. "Module 1"
 * @returns {Object}
 */
function readModuleContent_(body, moduleTitle) {
  var escaped  = moduleTitle.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  var moduleRe = new RegExp('^' + escaped + '[:\\s]', 'i');
  var H2 = DocumentApp.ParagraphHeading.HEADING2;
  var H4 = DocumentApp.ParagraphHeading.HEADING4;

  var content      = {};
  var inTarget     = false;
  var currentTitle = null;
  var currentEls   = [];
  var pastPreamble = false;
  var numChildren  = body.getNumChildren();

  function saveActivity() {
    if (!currentTitle) return;
    while (currentEls.length > 0) {
      var last = currentEls[currentEls.length - 1];
      if (last.getType() === DocumentApp.ElementType.PARAGRAPH &&
          last.asParagraph().getText().trim() === '') {
        currentEls.pop();
      } else break;
    }
    // If the only element is still the placeholder, discard (no content set yet).
    if (currentEls.length === 1 &&
        currentEls[0].getType() === DocumentApp.ElementType.PARAGRAPH) {
      var txt = currentEls[0].asParagraph().getText();
      if (txt === DIRECTIONS_PLACEHOLDER_TEXT || txt === 'Directions go here...') {
        currentEls = [];
      }
    }
    if (currentEls.length > 0) content[currentTitle] = currentEls.slice();
  }

  for (var i = 0; i < numChildren; i++) {
    var child = body.getChild(i);
    var type  = child.getType();

    if (type === DocumentApp.ElementType.PARAGRAPH) {
      var para    = child.asParagraph();
      var heading = para.getHeading();
      var text    = para.getText().trim();

      if (heading === H2) {
        if (moduleRe.test(text)) {
          inTarget = true;
        } else if (inTarget) {
          saveActivity();
          break;
        }
        continue;
      }

      if (!inTarget) continue;

      if (heading === H4) {
        saveActivity();
        currentTitle = stripActivityHeading(text);
        currentEls   = [];
        pastPreamble = false;
        continue;
      }

      if (!currentTitle) continue;

      // Structural due-date markers are NOT activity directions. Skip them so
      // the deploy tools (AI adaptation + No-AI copy) never fold them into an
      // activity's content and reproduce them in a target module — which
      // already has its own "Due by" headers from "Add Activity Titles."
      //   • "Due by … Mountain Time"            (the H3 due-date header)
      //   • "… text header in Canvas" / "Do not build in Canvas" (its annotation)
      if (/due by .+mountain time/i.test(text) ||
          /(text header in canvas|do not build in canvas)/i.test(text)) {
        continue;
      }

      // Structural slot lines are NOT activity directions either. The
      // "Estimated time:" and suffix-bearing tool-line checks are skipped
      // ANYWHERE in the slot.
      //
      // They used to be gated on !pastPreamble, but "Estimated time:" precedes
      // the tool line in a slot and matched neither test — so it ended the
      // preamble and was captured as content, and the now-ungated tool line was
      // captured right after it. Deploy then pasted both into targets that
      // already had their own pair, duplicating them.
      if (/^estimated time/i.test(text))       continue;
      if (/link to settings tab$/i.test(text)) continue;
      // The old circle marker is as distinctive as either phrase above — no
      // real directions text would ever contain "⏺" — so it is just as safe
      // to skip anywhere in the slot. Needed for older Page lines ("Page ⏺").
      if (text.indexOf(LEGACY_TOOL_MARKER) !== -1) continue;

      // A Page line is the tool name alone ("Page"), so nothing above catches
      // it. (When this runs inside Deploy, prepareDevTabForEdit_ has already
      // turned the tool chip into that text; in a read-only sidebar the chip
      // reads as a blank line and is skipped as one.) Unlike the checks above, this one is NOT safe to
      // run "anywhere in the slot": "Page", "Discussion", etc. are short
      // enough that real directions text could plausibly say one verbatim as
      // its own paragraph. Gating it on !pastPreamble confines it to before
      // any real content has been seen — where the tool line always sits by
      // construction — so a same-named paragraph deep in genuine content is
      // never mistaken for it.
      // toolLineNames_ (Code16.gs): the six tools, "Select Tool" and "External Link".
      if (!pastPreamble && toolLineNames_().indexOf(text) !== -1) continue;

      // Skip leading blank lines only.
      if (!pastPreamble) {
        if (text === '') continue;
        pastPreamble = true;
      }

      currentEls.push(child);

    } else {
      // Table or list item — always treat as content.
      if (inTarget && currentTitle) {
        pastPreamble = true;
        currentEls.push(child);
      }
    }
  }

  if (inTarget) saveActivity();
  return content;
}


/**
 * Finds the model-content entry whose key matches actTitle.
 * Tries exact match first, then case-insensitive fallback.
 *
 * @param {Object} modelContent  return value of readModuleContent_
 * @param {string} actTitle
 * @returns {Array|null}
 */
function findMatchingModelContent_(modelContent, actTitle) {
  if (modelContent[actTitle]) return modelContent[actTitle];
  var lower = actTitle.toLowerCase();
  for (var key in modelContent) {
    if (key.toLowerCase() === lower) return modelContent[key];
  }
  return null;
}


/**
 * Copies directions from the model module into each checked target module.
 * Activities are matched by stripped title (case-insensitive).
 * Only slots that still have the placeholder are filled; already-filled slots
 * are left untouched.
 *
 * @param {Object} params
 *   .modelModuleTitle   {string}
 *   .targetModuleTitles {string[]}
 * @returns {string} plain-text summary shown in the sidebar
 */
function applyDirectionsFromModel(params) {
  var modelModuleTitle   = params.modelModuleTitle;
  var targetModuleTitles = params.targetModuleTitles;

  // Optional per-activity filter (case-insensitive on stripped title).
  // Empty/undefined ⇒ deploy all activities (backward compatible).
  var selectedSet = null;
  if (params.selectedActivities && params.selectedActivities.length) {
    selectedSet = {};
    params.selectedActivities.forEach(function (t) {
      selectedSet[String(t).toLowerCase()] = true;
    });
  }

  // Tool and icon chips → text first, so the model module's icons are copied
  // as labels (DocumentApp cannot copy a chip) and turned back into chips at
  // the end. See Code16.gs.
  var blueprintDoc = prepareDevTabForEdit_();
  var devBody      = getDevelopmentTabBody(blueprintDoc);
  if (!devBody) throw new Error('Could not find a "Development" tab in this document.');

  var modelContent = readModuleContent_(devBody, modelModuleTitle);
  if (Object.keys(modelContent).length === 0) {
    throw new Error(
      'No directions found in “' + modelModuleTitle + '”. ' +
      'Run “Create Model Module” on it first, then try again.'
    );
  }

  var H2 = DocumentApp.ParagraphHeading.HEADING2;
  var H4 = DocumentApp.ParagraphHeading.HEADING4;
  var totalReplaced = 0;
  var totalNoMatch  = 0;

  for (var m = 0; m < targetModuleTitles.length; m++) {
    var targetTitle = targetModuleTitles[m];
    var escaped     = targetTitle.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    var moduleRe    = new RegExp('^' + escaped + '[:\\s]', 'i');
    var inTarget    = false;
    var numChildren = devBody.getNumChildren();

    for (var i = 0; i < numChildren; i++) {
      var child = devBody.getChild(i);
      if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;

      var para    = child.asParagraph();
      var heading = para.getHeading();
      var rawText = para.getText();          // fetched once, reused below
      var text    = rawText.trim();

      if (heading === H2) {
        if (moduleRe.test(text)) { inTarget = true; }
        else if (inTarget)       { break; }
        continue;
      }

      if (!inTarget || heading !== H4) continue;

      // Cheap in-memory checks first: skip unchosen activities before the
      // placeholder scan (findDirectionsPlaceholder crosses the document
      // service up to ~11 times per activity).
      var actTitle = stripActivityHeading(rawText);

      if (selectedSet && !selectedSet[actTitle.toLowerCase()]) continue; // not chosen

      var placeholder = findDirectionsPlaceholder(devBody, para, i);
      if (!placeholder) continue;

      var modelElements = findMatchingModelContent_(modelContent, actTitle);

      if (!modelElements || modelElements.length === 0) {
        totalNoMatch++;
        Logger.log('applyDirectionsFromModel: no content for "' + actTitle + '" in model');
        continue;
      }

      replaceWithCopiedElements(devBody, placeholder, modelElements);
      totalReplaced++;

      var delta = modelElements.length - 1;
      numChildren += delta;
      i += delta;
    }
  }

  var docId = blueprintDoc.getId();
  blueprintDoc.saveAndClose();
  var chipNote = applySmartChips_(docId, null);

  // Structured counts so the sidebar can call this once per target module and
  // accumulate totals across the run (enabling per-module progress + ETA).
  return {
    replaced: totalReplaced,
    noMatch:  totalNoMatch,
    targets:  targetModuleTitles.length,
    chipNote: chipNote
  };
}


/**
 * Given a Google Doc URL (or bare doc ID), opens the document and returns its title.
 * Called by the sidebar when the URL field loses focus.
 *
 * @param {string} url
 * @returns {string} document title, or an error message starting with "Error:"
 */
function getDocTitleFromUrl(url) {
  try {
    var docId = extractDocId(url);
    if (!docId) return 'Error: Could not read the document ID from that URL. Please check the link and try again.';
    var doc = DocumentApp.openById(docId);
    return doc.getName();
  } catch (e) {
    if (e.message && e.message.toLowerCase().includes('action not allowed')) {
      return 'Error: You don’t have permission to access this document. Make sure it’s shared with your Google account.';
    }
    return 'Error: Could not open the document. ' + e.message;
  }
}


/**
 * Main entry point called by the sidebar Run button.
 *
 * @param {Object} params
 *   params.sourceUrl  {string}  — URL of the Activity Directions source document
 *   params.selections {Object}  — map of activityTitle → directionName
 *
 * @returns {string} summary text
 */
function applyDirections(params) {
  var sourceUrl  = params.sourceUrl;
  var selections = params.selections; // { "Readings and Multimedia": "Readings and Multimedia", ... }

  // ---- Open source document and collect all tab bodies ----
  var sourceDocId = extractDocId(sourceUrl);
  if (!sourceDocId) throw new Error('Invalid source document URL.');
  var sourceDoc  = DocumentApp.openById(sourceDocId);
  var sourceTabs = collectTabs(sourceDoc);
  // Where the source's icon chips sit, so the copies can be given their
  // labels (Code16.gs). Null if the Docs service cannot read the source.
  var sourceChips = sourceChipMap_(sourceDocId, sourceTabs);

  // ---- Open the blueprint (active) document and find the Development tab ----
  var blueprintDoc = DocumentApp.getActiveDocument();
  var devBody = getDevelopmentTabBody(blueprintDoc);
  if (!devBody) throw new Error('Could not find a "Development" tab in this document.');

  // ---- Walk the blueprint body, find every H4 activity slot, replace placeholder ----
  var replacedCount   = 0;
  var skippedCount    = 0;
  var notFoundCount   = 0;

  var numChildren = devBody.getNumChildren();

  for (var i = 0; i < numChildren; i++) {
    var child = devBody.getChild(i);

    // We only care about H4 paragraphs (activity headings).
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para = child.asParagraph();
    if (para.getHeading() !== DocumentApp.ParagraphHeading.HEADING4) continue;

    // Find the "Directions go here…" paragraph inside this slot.
    var placeholder = findDirectionsPlaceholder(devBody, para, i);
    if (!placeholder) continue;

    // Determine which activity title this slot belongs to (strip number + time estimate).
    var rawTitle    = para.getText();
    var actTitle    = stripActivityHeading(rawTitle);

    // Look up the user's selection for this activity title.
    var directionName = selections[actTitle];
    if (!directionName) {
      // Title not in selections map — skip silently (shouldn't happen if sidebar is correct).
      continue;
    }

    // "[Leave Blank]" means do not touch the placeholder.
    if (directionName === '[Leave Blank]') {
      skippedCount++;
      continue;
    }

    // Find the content elements in the source document.
    var sourceElements = findDirectionElements(sourceTabs, directionName);
    if (!sourceElements || sourceElements.length === 0) {
      notFoundCount++;
      Logger.log('Direction not found in source doc: ' + directionName);
      continue;
    }

    // Replace the placeholder paragraph with the copied content.
    replaceWithCopiedElements(devBody, placeholder, sourceElements,
                              chipsForElements_(sourceChips, sourceElements));
    replacedCount++;

    // After inserting, the body has grown — recalculate numChildren and i.
    // The placeholder was removed (–1) and N elements were inserted (+N).
    var delta = sourceElements.length - 1;
    numChildren += delta;
    i += delta;
  }

  // ---- Icon labels → smart chips ----
  var docId = blueprintDoc.getId();
  blueprintDoc.saveAndClose();
  var chipNote = applySmartChips_(docId, null);

  // ---- Build summary string ----
  var summary =
    '\u2705 Activity Directions Added!\n\n' +
    'Directions replaced: '     + replacedCount  + '\n' +
    'Left blank (skipped): '    + skippedCount   + '\n' +
    'Not found in source: '     + notFoundCount;

  return chipNote ? summary + '\n\n' + chipNote : summary;
}


// -----------------------------------------------------------
// ACTIVITY PATTERN DISCOVERY
// -----------------------------------------------------------

/**
 * Scans the specified module of the Development tab and returns an ordered,
 * deduplicated list of activity descriptors found there.
 *
 * @param {string} [moduleTitle] — e.g. "Module 1" or "Week 3". Defaults to "Module 1".
 * @returns {Array<{title: string, toolType: string|null}>}
 */
function getActivityPattern(moduleTitle) {
  moduleTitle = moduleTitle || 'Module 1';
  // Escape regex special chars in the title, then match the H2 heading start.
  var escaped  = moduleTitle.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  var moduleRe = new RegExp('^' + escaped + '[:\\s]', 'i');

  var doc  = DocumentApp.getActiveDocument();
  var body = getDevelopmentTabBody(doc);
  if (!body) {
    Logger.log('getActivityPattern: Development tab not found.');
    return [];
  }

  var activities     = [];
  var seenTitles     = {};
  var inTargetModule = false;

  var numChildren = body.getNumChildren();

  for (var i = 0; i < numChildren; i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para = child.asParagraph();

    var heading = para.getHeading();
    var text    = para.getText().trim();

    // Detect H2 boundaries.
    if (heading === DocumentApp.ParagraphHeading.HEADING2) {
      if (moduleRe.test(text)) {
        inTargetModule = true;
        continue;
      }
      if (inTargetModule) {
        // Hit the next H2 — target module is over.
        break;
      }
      continue;
    }

    if (!inTargetModule) continue;

    // H4 = activity slot heading.
    if (heading === DocumentApp.ParagraphHeading.HEADING4) {
      var actTitle  = stripActivityHeading(text);
      var toolType  = getToolTypeForSlot(body, para, i); // pass known index — avoids a linear getChildIndex

      if (!seenTitles[actTitle]) {
        seenTitles[actTitle] = true;
        activities.push({ title: actTitle, toolType: toolType });
      }
    }
  }

  return activities;
}


/**
 * Given the body and an H4 paragraph (activity heading), returns the tool type
 * found in the tool line immediately following the heading:
 *   {Tool chip}; Link to settings tab — current format (chip read through the
 *                                        Docs service: chipToolAtChild_)
 *   {Page chip}                       — current format for Page
 *   "<Tool>; Link to settings tab"    — the same line while it is text
 *   "Page"                            — likewise
 *   "<Tool> ⏺ Link to settings tab"   — 2026-09 format, every tool
 *   "<Tool> ⏺; Link to settings tab"  — pre-2026-09, every tool but Page
 *   "Page ⏺"                          — pre-2026-09, Page (no Settings tab
 *                                        in Canvas to link to)
 *   "<Tool>; Link to settings tab"    — legacy, built before the marker landed
 *   "Page"                            — bare, briefly how a resolved Page
 *                                        line read for one commit before the
 *                                        marker started applying to it too
 *
 * The tool type is the text before the marker (or, lacking a marker, before
 * the semicolon), trimmed — or the whole line, trimmed, in the bare case.
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @param {GoogleAppsScript.Document.Paragraph} headingPara
 * @returns {string|null}
 */
function getToolTypeForSlot(body, headingPara, knownIndex) {
  var startIndex = (knownIndex !== undefined) ? knownIndex : body.getChildIndex(headingPara);
  var numChildren = body.getNumChildren();

  // Scan forward up to 6 siblings.
  for (var j = startIndex + 1; j < Math.min(startIndex + 7, numChildren); j++) {
    var child = body.getChild(j);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para = child.asParagraph();

    // Stop if we hit another H4 or a higher heading.
    var h = para.getHeading();
    if (h === DocumentApp.ParagraphHeading.HEADING4 ||
        h === DocumentApp.ParagraphHeading.HEADING3 ||
        h === DocumentApp.ParagraphHeading.HEADING2) break;

    var text    = para.getText();
    var trimmed = text.trim();

    // A tool chip reads as empty text here, so ask the Docs service which
    // tool it shows (Code16.gs). Null when this line has no tool chip.
    var chipTool = chipToolAtChild_(body, j);
    if (chipTool) return normalizeToolName(chipTool) || chipTool;

    // The old circle marker identifies a 2026-09 line, Page included.
    // LEGACY_TOOL_MARKER comes from Code16.gs: Apps Script gives every
    // .gs file one shared global namespace.
    var markerIdx = text.indexOf(LEGACY_TOOL_MARKER);
    if (markerIdx !== -1) {
      var toolType = text.substring(0, markerIdx).trim();
      if (!toolType) return null;
      return normalizeToolName(toolType) || toolType;
    }

    // No marker: a bare tool name (the current Page line, as text), or a
    // "<Tool>; Link to settings tab" line. A bare, exact match against one of
    // the six known tool names catches the former.
    if (toolLineNames_().indexOf(trimmed) !== -1) return trimmed;

    // Confirm this is actually the tool line BEFORE looking for a separator.
    // Without this the loop returns on the first paragraph carrying one, and
    // "Estimated time: 1 hour; reading" sits above the tool line — it has no
    // marker, falls through to the semicolon, and yields "Estimated time: 1
    // hour" as the tool type. The wrong directions then get deployed. This is
    // the same predicate setNearbyTool keys on in Code.gs.
    if (!/link to settings tab/i.test(text)) continue;

    var sepIdx = text.indexOf(';');
    if (sepIdx !== -1) {
      var toolType2 = text.substring(0, sepIdx).trim();
      if (!toolType2) return null;
      // Normalize the same way the Course Pattern Table is read, so a line
      // hand-typed in the Development tab as "Assignment (Ungraded)" resolves
      // to the canonical "Assignment (Not Graded)" and finds its DIRECTION_OPTIONS
      // entry. Fall back to the raw text when nothing matches (e.g. the
      // "Select Tool" placeholder), which is what callers expect.
      return normalizeToolName(toolType2) || toolType2;
    }
  }

  return null;
}


// -----------------------------------------------------------
// TAB UTILITIES
// -----------------------------------------------------------

/**
 * Returns the Body of the "Development" tab in the given document.
 * Returns null if no such tab is found.
 *
 * @param {GoogleAppsScript.Document.Document} doc
 * @returns {GoogleAppsScript.Document.Body|null}
 */
function getDevelopmentTabBody(doc) {
  var tabs = collectTabs(doc);
  for (var i = 0; i < tabs.length; i++) {
    if (/\bdevelopment\b/i.test(tabs[i].title)) {
      return tabs[i].body;
    }
  }
  return null;
}


// collectTabs is defined once in Code.gs (shared GAS namespace) and used here;
// the duplicate definition that used to live in this file was removed so there
// is a single source of truth.


// -----------------------------------------------------------
// SOURCE DOCUMENT SEARCHING
// -----------------------------------------------------------

/**
 * Searches all tabs of the source document for an H2 heading that exactly matches
 * directionName, then collects the body content that follows (skipping intro lines)
 * until the next H2.
 *
 * Uses body.getNumChildren() / body.getChild(i) to capture ALL element types.
 *
 * @param {Array<{title: string, body: GoogleAppsScript.Document.Body}>} sourceTabs
 * @param {string} directionName  — e.g. "Readings and Multimedia"
 * @returns {Array<GoogleAppsScript.Document.Element>|null}
 */
function findDirectionElements(sourceTabs, directionName) {
  for (var t = 0; t < sourceTabs.length; t++) {
    var body = sourceTabs[t].body;
    var numChildren = body.getNumChildren();

    for (var i = 0; i < numChildren; i++) {
      var child = body.getChild(i);
      if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;

      var para = child.asParagraph();
      if (para.getHeading() !== DocumentApp.ParagraphHeading.HEADING2) continue;
      if (para.getText().trim() !== directionName) continue;

      // Found the H2. Now find where content actually starts (skip intro lines).
      var contentStartIndex = findContentStartByIndex(body, i);

      // Collect all elements from contentStartIndex until the next H2 (exclusive).
      var elements = [];
      for (var j = contentStartIndex; j < numChildren; j++) {
        var el = body.getChild(j);

        if (el.getType() === DocumentApp.ElementType.PARAGRAPH) {
          var elPara = el.asParagraph();
          if (elPara.getHeading() === DocumentApp.ParagraphHeading.HEADING2) {
            // Reached the next section — stop.
            break;
          }
        }

        elements.push(el);
      }

      // Where this run of elements sits in the source, so the chips in it can
      // be looked up (chipsForElements_ in Code16.gs).
      elements.sourceTab   = t;
      elements.sourceStart = contentStartIndex;

      // Trim trailing blank paragraphs.
      while (elements.length > 0) {
        var last = elements[elements.length - 1];
        if (last.getType() === DocumentApp.ElementType.PARAGRAPH &&
            last.asParagraph().getText().trim() === '') {
          elements.pop();
        } else {
          break;
        }
      }

      return elements;
    }
  }

  return null; // not found in any tab
}


/**
 * Given the body and the index of an H2 heading, returns the index of the first
 * element that is "real content" — i.e., after skipping:
 *   - H3 paragraphs (demo activity headers)
 *   - Blank / smart-chip lines (getText().trim() === '')
 *   - "Estimated time…" lines
 *   - Known tool-name lines
 *   - Demo activity number lines (start with "X.XX" or /^\d+\.\d+/)
 *   - "Note to add…" lines
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @param {number} h2Index
 * @returns {number}
 */
function findContentStartByIndex(body, h2Index) {
  var H2 = DocumentApp.ParagraphHeading.HEADING2;
  var H3 = DocumentApp.ParagraphHeading.HEADING3;
  var numChildren = body.getNumChildren();

  // PRIMARY: anchor on the first section-heading marker — a paragraph whose text
  // ends with "(H2)", "(H3)", or "(H4)". Every direction block in the source doc
  // begins its real content with such a marker (e.g. "Overview (H2)", "[Reading
  // Icon] Required Readings (H2)", "Activity Directions (H2)"), and NONE of the
  // boilerplate lines above it — the demo title ("X.XX …"), "Estimated time:", or
  // the tool line ("{Tool}; Link to settings tab", or an older "⏺" form) — ever contain one. Anchoring here is
  // far more robust than enumerating every boilerplate line to skip: it doesn't
  // depend on the demo header's heading style, on the tool being a dropdown chip
  // (whose getText() is unreliable), or on how long the block's intro is — the
  // exact things that made the fallback heuristic below miss the tool-line blocks.
  var MARKER_RE = /\(H[2-4]\)\s*$/i;

  // Some tool types have no "Instructions" section of their own — e.g. Classic
  // Quizzes builds instructions into the quiz-creation UI, so the template
  // marks this with a disclaimer note like `["Instructions" H2 is built into
  // Classic Quizzes]` instead of a real (H2)/(H3)/(H4) marker. Without this
  // check, the marker search below has nothing of its own to find and walks
  // straight past the block's actual content to the next marker it finds —
  // a LATER sub-section's, such as "Technical Support (H2)" — dropping
  // everything in between (the real instructions) along the way.
  var NO_MARKER_NOTE_RE = /^\[.*built into.*\]\s*$/i;

  for (var m = h2Index + 1; m < numChildren; m++) {
    var mc = body.getChild(m);
    if (mc.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var mp = mc.asParagraph();
    // Reached the next section's real H2 heading without finding a marker —
    // give up and let the fallback heuristic decide.
    if (mp.getHeading() === H2) break;
    var mText = mp.getText().trim();
    if (NO_MARKER_NOTE_RE.test(mText)) return m + 1;
    if (MARKER_RE.test(mText)) return m;
  }

  // FALLBACK (no marker found): the original demo-header + boilerplate-denylist
  // heuristic. Kept so an unusual block that lacks (Hn) markers still degrades
  // gracefully instead of returning nothing.
  // Pass 1: find the H3 demo-activity header that marks the start of the
  // example block (look within the next 10 elements to avoid overshooting).
  var h3Index = -1;
  for (var k = h2Index + 1; k < Math.min(h2Index + 10, numChildren); k++) {
    var c = body.getChild(k);
    if (c.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var p = c.asParagraph();
    if (p.getHeading() === H2) break;   // hit the next section — no H3 found
    if (p.getHeading() === H3) { h3Index = k; break; }
  }

  // Pass 2: start scanning from just after the H3 (or after H2 if no H3 found),
  // skipping boilerplate lines until we reach real content.
  var i = (h3Index >= 0) ? h3Index + 1 : h2Index + 1;

  while (i < numChildren) {
    var child = body.getChild(i);
    var type  = child.getType();

    if (type === DocumentApp.ElementType.PARAGRAPH) {
      var para    = child.asParagraph();
      var heading = para.getHeading();
      var text    = para.getText().trim();

      // Stop scanning if we hit another H2 — nothing to copy.
      if (heading === H2) break;

      // Skip any additional H3 headings.
      if (heading === H3)                                              { i++; continue; }

      // Skip blank lines (also catches smart chips which return '').
      if (text === '')                                                 { i++; continue; }

      // Skip "Estimated time" lines.
      if (/^estimated time/i.test(text))                              { i++; continue; }

      // Skip known tool-name lines.
      if (KNOWN_TOOL_NAMES.indexOf(text.toLowerCase()) !== -1)        { i++; continue; }

      // Skip demo activity number prefixes (e.g. "X.XX …" or "1.01 …").
      if (/^X\.XX/i.test(text) || /^\d+\.\d+/.test(text))            { i++; continue; }

      // Skip "Note to add…" instructor notes.
      if (/^note to add/i.test(text))                                 { i++; continue; }

      // Skip the "{Tool chip}; Link to settings tab" line (and any older "⏺"
      // variant) — the wording is what is matched.
      if (/link to settings tab/i.test(text))                         { i++; continue; }

      // This line is real content — stop skipping.
      break;
    } else {
      // Non-paragraph element (e.g. table, list) — treat as content.
      break;
    }
  }

  return i;
}


// -----------------------------------------------------------
// PLACEHOLDER FINDING & REPLACEMENT
// -----------------------------------------------------------

/**
 * Starting from the H4 heading paragraph, scans forward to find the
 * "Directions go here…" paragraph within the same activity slot.
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @param {GoogleAppsScript.Document.Paragraph} headingPara
 * @returns {GoogleAppsScript.Document.Paragraph|null}
 */
function findDirectionsPlaceholder(body, headingPara, knownIndex) {
  var startIndex  = (knownIndex !== undefined) ? knownIndex : body.getChildIndex(headingPara);
  var numChildren = body.getNumChildren();

  for (var i = startIndex + 1; i < Math.min(startIndex + 12, numChildren); i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;

    var para    = child.asParagraph();
    var heading = para.getHeading();

    // Stop if we leave this slot (hit another H4 or higher).
    if (heading === DocumentApp.ParagraphHeading.HEADING4 ||
        heading === DocumentApp.ParagraphHeading.HEADING3 ||
        heading === DocumentApp.ParagraphHeading.HEADING2) break;

    var text = para.getText();

    // Match the placeholder — handle both U+2026 and three literal dots.
    if (text === DIRECTIONS_PLACEHOLDER_TEXT ||
        text === 'Directions go here...') {
      return para;
    }
  }

  return null;
}


/**
 * Removes the placeholder paragraph and inserts copies of sourceElements
 * at the same position in the correct forward order.
 *
 * @param {GoogleAppsScript.Document.Body}           body
 * @param {GoogleAppsScript.Document.Paragraph}      placeholder
 * @param {Array<GoogleAppsScript.Document.Element>} sourceElements
 */
function replaceWithCopiedElements(body, placeholder, sourceElements, sourceChips) {
  var insertIdx = body.getChildIndex(placeholder);
  placeholder.removeFromParent();

  // Insert in REVERSE order at insertIdx so final order is correct.
  var insertedCount = 0;
  for (var k = sourceElements.length - 1; k >= 0; k--) {
    var el   = sourceElements[k];
    var type = el.getType();

    if (type === DocumentApp.ElementType.PARAGRAPH) {
      var newPara = body.insertParagraph(insertIdx, el.asParagraph().copy());
      // DocumentApp cannot copy a dropdown chip; give the copy the chip's
      // label as text instead ("[Reading Icon]"). The chip pass at the end
      // of the run turns it into a chip from this document's own list.
      if (sourceChips) writeChipLabels_(newPara, sourceChips[k]);
      insertedCount++;
    } else if (type === DocumentApp.ElementType.LIST_ITEM) {
      var srcItem = el.asListItem();
      var newItem = body.insertListItem(insertIdx, srcItem.copy());
      // Re-apply glyph type and nesting level — copying a ListItem across
      // documents drops the bullet/number because the source ListId doesn't
      // exist in the destination document.
      newItem.setGlyphType(srcItem.getGlyphType());
      newItem.setNestingLevel(srcItem.getNestingLevel());
      if (sourceChips) writeChipLabels_(newItem, sourceChips[k]);
      insertedCount++;
    } else if (type === DocumentApp.ElementType.TABLE) {
      body.insertTable(insertIdx, el.asTable().copy());
      insertedCount++;
    } else {
      Logger.log('replaceWithCopiedElements: skipping unsupported element type: ' + type);
    }
  }

  // Restart list numbering for this activity. Copied list items keep the SOURCE
  // list's ID, and Google Docs numbers every item sharing an ID continuously —
  // so an ordered list copied into many activities would count 1,2,3,…,N across
  // the whole document instead of restarting at 1 in each activity. Give each
  // contiguous run of inserted list items a fresh, unique list ID to fix this.
  restartCopiedListNumbering_(body, insertIdx, insertedCount);
}

/**
 * Walks the just-inserted element range and gives every contiguous run of list
 * items its own fresh list ID, so numbering restarts per run (per activity).
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @param {number} startIdx  index of the first inserted element
 * @param {number} count     number of elements inserted
 */
function restartCopiedListNumbering_(body, startIdx, count) {
  // Collect inserted elements by reference (references survive the later
  // seed insert/remove, so it's safe to gather them all up front).
  var inserted = [];
  // Hoisted: this runs once per copied direction block, and `count` is 10-40
  // elements, so re-reading the child count each iteration cost thousands of
  // round trips across a full course. Nothing here inserts, so it cannot change.
  var numChildren = body.getNumChildren();
  for (var p = startIdx; p < startIdx + count && p < numChildren; p++) {
    inserted.push(body.getChild(p));
  }

  var run = [];
  for (var i = 0; i <= inserted.length; i++) {
    var isItem = (i < inserted.length) &&
                 inserted[i].getType() === DocumentApp.ElementType.LIST_ITEM;
    if (isItem) {
      run.push(inserted[i].asListItem());
    } else if (run.length > 0) {
      freshListId_(body, run); // close the current run
      run = [];
    }
  }
}

/**
 * Assigns a brand-new, unique list ID to every item in one list run, so its
 * numbering restarts at 1 instead of continuing another activity's list.
 *
 * A list ID can't be minted directly. The seed item must be created in
 * ISOLATION: if it is inserted next to an existing list, Docs merges it into
 * that list (reusing the shared source ID) and setListId becomes a no-op — which
 * is why an adjacent seed silently failed. So we surround the seed with a plain
 * paragraph on BOTH sides; Docs can't attach it to any existing list and gives it
 * a fresh unique ID. We point the whole run at that ID, then delete the scratch
 * elements; the run keeps the new, distinct ID.
 *
 * The scratch trio is built at the TOP of the body (index 0), not appended at the
 * end. There is always real content after index 0, so none of the scratch elements
 * is ever the section's last paragraph — appending at the end left the separator as
 * the final paragraph, and removing it threw "Can't remove the last paragraph in a
 * document section."
 *
 * @param {GoogleAppsScript.Document.Body} body
 * @param {Array<GoogleAppsScript.Document.ListItem>} runItems
 */
function freshListId_(body, runItems) {
  var guardBefore = body.insertParagraph(0, '');  // plain para before the seed
  var seed        = body.insertListItem(1, '');    // isolated → fresh list ID
  var guardAfter  = body.insertParagraph(2, '');   // plain para after the seed
  for (var i = 0; i < runItems.length; i++) runItems[i].setListId(seed);
  seed.removeFromParent();
  guardAfter.removeFromParent();
  guardBefore.removeFromParent();
}


// -----------------------------------------------------------
// HELPERS
// -----------------------------------------------------------

// Precomposed Unicode fractions a designer can type into a time estimate.
// Same set parseTimeToMinutes3 (Code3.gs) already normalizes to decimals —
// deliberately identical, so the two cannot drift into disagreeing about what
// counts as a time.
var FRACTION_CHARS = '¼½¾⅓⅔⅛⅜⅝⅞';

/**
 * Strips the number prefix (e.g. "1.01 ") and the time estimate suffix
 * (e.g. " (30 min)") from an H4 activity heading, returning just the title.
 *
 * Examples:
 *   "1.01 Readings and Multimedia (30 min)"  →  "Readings and Multimedia"
 *   "2.03 Module Quiz (20 min)"              →  "Module Quiz"
 *   "1.07 Weekly reflection (½ hr)"          →  "Weekly reflection"
 *
 * The fraction case is not cosmetic. This function is how applyDirectionsFromModel
 * pairs a model module's activities with the target modules', so while "(½ hr)"
 * went unstripped and "(30 min)" did not, the same activity written both ways
 * across two modules did not match and the slot was silently reported as having
 * no counterpart.
 *
 * @param {string} raw
 * @returns {string}
 */
function stripActivityHeading(raw) {
  // Remove leading number prefix like "1.01 " or "10.03 ".
  var stripped = raw.replace(/^\d+\.\d+\s+/, '');

  // Remove trailing time estimate like " (30 min)", " (1 hr)", " (½ hr)",
  // " (1½ hr)" or " (TBD)". A fraction is accepted both as the opening
  // character and inside the run, so a mixed number works either way round.
  var timeSuffix = new RegExp(
    '\\s*\\(\\s*(?:TBD|[\\d' + FRACTION_CHARS + '][\\d\\w\\s./' + FRACTION_CHARS + ']*' +
    '(?:min|mins|hr|hrs|hour|hours)?)\\s*\\)\\s*$', 'i');

  stripped = stripped.replace(timeSuffix, '');
  return stripped.trim();
}


/**
 * Extracts a Google Doc ID from a full URL or returns the input unchanged
 * if it looks like a bare ID.
 *
 * @param {string} urlOrId
 * @returns {string|null}
 */
function extractDocId(urlOrId) {
  if (!urlOrId) return null;

  // Try to pull /d/<id> from a standard Docs URL.
  var match = urlOrId.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];

  // If it doesn't contain a slash it might already be a bare ID.
  if (urlOrId.indexOf('/') === -1 && urlOrId.length > 20) {
    return urlOrId.trim();
  }

  return null;
}
