# Blueprint Tools: development handoff

Written 2026-11-02 at the end of a long design conversation in Claude Chat. Everything below was decided or learned there.

**Status (updated 2026-11-02, Claude Code session):** Tool 1 (Setup Assistant) is BUILT but UNTESTED: `Code10.gs`, `Sidebar10.html`, menu item in `Code.gs`, and the throwaway `Spikes.gs`. The Drive scope was added to `appsscript.json` with Greg's OK (see 3.6). Tools 2 to 5 are not started. Two new tool ideas were added this session (sections 11 and 12), and one idea is parked (section 13). Everything else below is the original spec.

Read this whole file, then `docs/dev-handoff/mockups/*.png` (sidebar mockups), then start at "Build order".

## 0. Who you are working for

Greg is an instructional designer and UX/UI designer. He is not a trained coder; he "vibe codes." The organization (Boise State eCampus) runs on Google Workspace, so everything is Google Apps Script.

- He wants workflow automation and efficiency.
- He does not want flattery. Do not compliment his questions or ideas.
- Explain things in plain language. Say what to click or test, not just what changed.
- He cannot always run scripts (he was driving when part of this was discussed). Do not assume he can test immediately; batch questions and tests.
- Ask before building when a wrong guess is expensive. Otherwise decide, state what you decided, and move on.

## 1. The project

Repo: `extrasnow75-bit/blueprint-tools-script` (GitHub). A Google Apps Script project bound to course "blueprint" Google Docs. It adds a **🎓 Blueprint Tools** menu (see `onOpen()` in `Code.gs`).

Existing files: `Code.gs`, `Code2.gs`, `Code3.gs`, `Code5.gs`, `Code8.gs`, `Code9.gs` and matching `Sidebar*.html`. About 5,500 lines. Work is on branch **`link-project-documents`**, not `master`. Do not merge to master without Greg asking.

### Conventions you must follow

- **File naming:** new files continue the numbering: `Code10.gs` / `Sidebar10.html`, `Code11.gs` / `Sidebar11.html`, and so on. (Greg stated this.)
- **Flat shared namespace.** Every `.gs` file shares one global scope. A function or constant defined twice does not error; the later one silently wins. So:
  - Give every new function and constant the file-number suffix (existing examples: `showDesignMapSidebar9`, `classifyHeading7_`, `normTitle9_`). Private helpers end with `_`.
  - Before defining anything, grep the whole repo for the name.
  - Reuse existing helpers rather than copying them (list in section 6).
- **File header style:** see the top of `Code9.gs`. It has a title, a short description, a `Last updated on YYYY-MM-DD at HH:MM MDT` line, and notes on shared helpers. Match it and keep the date current.
- **Sidebars:** 320px wide, Arial 13px, blue `#0033a0` headings, 44px minimum button height. The mockups show the style.
- **Scopes:** `appsscript.json` currently has `documents`, `script.container.ui`, `script.external_request`, plus the Docs v1 advanced service. **Any new scope changes the authorization prompt for every user of the script.** List exactly what you want to add and why, and get Greg's OK before editing `appsscript.json`.
- **Never overwrite user content silently.** Existing tools follow a "never-overwrite" contract. New tools show a preview and apply only what the user confirms.
- Commit messages and PR text: follow the attribution lines Claude Code gives you for the session.

## 2. Blueprint structure (what the code reads)

Three tabs: **Dashboard**, **Design**, **Development**.

- Development tab: `H2` = module; `H3` = "Due by … Mountain Time" headers; `H4` = activities (for example `1.03 Discussion: Topic 1`). Under each H4 is a tool line shaped like `<Tool> ⏺ Link to settings tab`. `TOOL_MARKER = '⏺'`. The tool name may be plain text or a dropdown smart chip. The "Link to settings tab" wording varies in real blueprints, and sometimes there is extra text after the link. Directions placeholder text: `Directions go here…`
- **Development tab order in the template (read 2026-11-02 from the template blueprint copy):** a "Development" banner, then single-cell header tables **Home (Course Navigation Menu Link)**, **Syllabus (Course Navigation Menu Link)** (with a "Select Syllabus Format" label), **Modules (Course Navigation Menu Link)**; then the H2 **Instructor Resources** (unpublished module; H3 items `COURSE ### Instructor Guide` and `COURSE ### Course Suggestions (if applicable)`, each followed by "Unpublished external link; load in a new tab"); then H2 **Course Resources** (published module; H3 `Page Title/Link Title` items, each a Page); then Module 1, Module 2, and so on. Untouched Home and Syllabus text is the placeholder `[Refer to the Template Blueprint Customization by Program document … to populate this section.]`.
- Other tabs in the template: Dashboard, Design, **Creative Brief** (sections "Creative Brief", "Media Deliverables", "Helpful Media Resources"), and **Media Notes** (5 tabs total). Dashboard title placeholder: `COURSE ###: Title`. Design tab: "Add catalog description here" is a bullet under **Course Information**, right after a line linking the undergrad and grad catalogs.
- The Media Deliverables table (template) has **eight** columns: Media Type, Title, Duration, Notes, Final Link (Embed in Canvas), Link Added to Dev Tab (IDC), Media Status, **Vetting Status**. Template rows are "Banner + Course Card" and six "Select Type" rows, all with empty Title/Final Link and status "Not Started". Untouched rows must never be flagged. In the template's text export, the "Link Added to Dev Tab" cell shows up as an **empty list item**, which fits a checklist checkbox (not a chip).
- Tool names normalize through `normalizeToolName(raw)` in `Code.gs`. `External Assignment` (a type-in variant) already maps to `Assignment`. `Assignment (Not Graded)` exists and uses the normal Assignment tab of the settings table template.
- Color Key (the document `11b03xRjWkJ6MvQvtUhg6CaRGmwjNAE478HQkzLYNZ3s`): light green 3 = ready for QA, light purple 3 = approved by QA, yellow = revised, strikethrough = built in Canvas. **Read the exact hex values from the Color Key or a test blueprint with `getBackgroundColor`; do not rely on memory.** The mockups use `#b7e1cd` (green) and `#d9d2e9` (purple) as stand-ins.
- Dashboard: has a Team Information chip column and a "Course Documents" column with labels (Settings Tables, Syllabus, Instructor Guide, Course Suggestions, Schedule of Deliverables, Google Folder, and others). Course length appears as text such as `Course Length: 7 Weeks` in the 505 copy (the template may use a chip, such as "15 Weeks"). Greg will add a **Credits dropdown chip** to a test blueprint (numeric option values) and ask a colleague to add it to the template.
- **Quickbase integration was dropped** (the API token is too risky). Never propose it again.

## 3. The tools, in build order

Menu order (final, with a separator between every item):

1. Setup Assistant
2. Add Activity Titles, Tools, Due Date Headers, & Times *(existing)*
3. Design Map → Dev Tab *(existing)*
4. Create Model Module *(existing)*
5. Deploy Activity Directions *(existing)*
6. Time Estimator *(existing)*
7. Draft Settings Tables
8. Deploy Settings Tables
9. Specialty Tool: Add Module Dates &/or Holiday Modules *(existing)*
10. Development Status Check
11. Create Video List
12. Blueprint Tools Version Check (second from the bottom, directly above KB Article)
13. KB Article *(existing)*

Build order: **10 → 11 → 12 → 13 → 14**, one branch per tool after the first (for example `deploy-settings-tables`). Greg preferred building the settings-table tools before the Status Check. The Version Check (`Code14.gs` / `Sidebar14.html`) comes last.

### 3.1 Setup Assistant (`Code10.gs` / `Sidebar10.html`)

Mockup: `mockups/LinkDocs.png` (updated 2026-11-02 to show Dept / Number / Name, the catalog description with the name-mismatch warning, the six-document preview with checkboxes, and the End-of-Project Report). **Greg has not yet reviewed this updated version.** The sample text is illustrative: the catalog title is invented, the description is a placeholder, and the "APPAI 507" → "APPAI 505" change is only there to show replace-old-title mode.

**A. Link documents**
- Find the blueprint's parent Drive folder (almost always the project folder). List its files.
- Match files to the Dashboard "Course Documents" labels. Names usually follow a pattern but vary.
- The user confirms each match with a dropdown, and can paste a URL for anything missing.
- Add links on the Dashboard. Also add the Instructor Guide and Course Suggestions links in the Development tab's Instructor Resources.
- Course Suggestions (and the End-of-Project Report) may not exist; skip with a notice and let the user paste a URL.
- Copying the End-of-Project Report template into the project folder is NOT part of Setup Assistant or the planned setup-data tool (Greg, 2026-11-03): a different tool does that. Setup Assistant only fills in and links a report copy that already exists in the folder.
- Greg always has edit access to the project documents, but not to the template files.

**B. Fill the course identity into project documents.** Sidebar fields: **Dept**, **Course number**, **Course name**, with a live preview. Per-document preview with a checkbox per document, shown before any change. Documents (six):

| Document | What to replace |
|---|---|
| Blueprint | Dashboard title `COURSE ###: Title`; also the Development tab's Instructor Resources headings `COURSE ### Instructor Guide` and `COURSE ### Course Suggestions (if applicable)` |
| Agenda / Schedule of Deliverables | title line |
| Course Suggestions | `Course ###: Course Title` (H2) |
| Instructor Guide | title line; `Welcome to Course Name.` in the sample announcement (separate checkbox, on by default) |
| Syllabus | `Syllabus: Course ###` |
| End-of-Project Report | `COURSE XXX` → dept + number only (no name); case-sensitive; **three tabs**, so search every tab (the Media Summary tab has no course reference) |

Rules Greg confirmed: in `Course ###` the word "Course" stands for the department code, so it becomes e.g. `CS 321`. The end-of-project report gets dept + number only.

**Re-run / replace-old-title mode.** Finished projects are already filled in, and titles are inconsistent. Real examples from APPAI 505:

- Dashboard and Course Suggestions: `APPAI 505: Mathematical Foundations for Artificial Intelligence`
- Syllabus: `... (AI) Syllabus`
- Instructor Guide: `APPAI 505- Mathematical Foundations for Artificial Intelligence (Incomplete)` (hyphen, no colon, trailing note)

So exact-string replacement does not work. Find the title line by position and pattern (a short heading paragraph starting with a department code and number), show the match in the preview, and **replace only the identifier part**; leave extras like "(Incomplete)" or "Syllabus" alone. (Proposed; Greg had not confirmed this yet. Ask.) Any other occurrence (for example link text such as "CS 321 Agreement" in the CS 321 Agenda) must appear as an **unchecked** item in the preview, never replaced by default.

Shared tokens proposed for templates: `{{DEPT}}`, `{{COURSE_NUMBER}}`, `{{COURSE_NAME}}`, with a "COURSE ###" style fallback and the existing placeholder patterns above. Greg is asking colleagues to add tokens to templates; until then, match the existing placeholders.

**C. Catalog description.** Fetch the Boise State catalog description for the course and place it in the blueprint's **Design tab**, in the "Add catalog description here" bullet under "Course Information". Preview before writing.

- Undergraduate catalog: `https://www.boisestate.edu/registrar-catalog/#/home`; graduate catalog: `https://www.boisestate.edu/graduatecatalog/#/home`.
- **Rule: course number 500 and above uses the graduate catalog; below 500, undergraduate.** Show which catalog was used with a "check the other catalog" link (some courses appear in both). If it is in neither, say so and allow pasting.
- **Unresolved and unverified.** Both catalogs are hash-routed single-page apps. `UrlFetchApp` cannot run JavaScript. I could not confirm a machine-readable endpoint (my fetch tool was blocked). **First step: a spike.** Open a course page in a browser, check the Network tab for the request that returns the course text, and see whether it can be called with `UrlFetchApp` (the scope is already present; `Code8.gs` already fetches the registrar calendar this way). If there is no usable endpoint, fall back to: sidebar builds the right catalog search link from Dept and Number, and the user pastes the description; the script still places it with a preview.
- Compare the catalog title to the typed course name. If it differs, show both side by side with a warning but still allow insertion. Normalize before comparing: ignore case, punctuation, "&" vs "and", and text in parentheses (the Syllabus title has "(AI)").
- Record the catalog year or retrieval date in the preview. Older catalogs probably exist only as archived PDFs (ScholarWorks), not live pages; do not try to fetch older versions.

**Implementation notes (added after the build).**
- Files: `Code10.gs` (server), `Sidebar10.html` (UI), menu item `showLinkDocsSidebar10` first in `onOpen()`. Every place the handoff left a question open is marked `DEFAULT:` in the code; grep for it.
- Flow: fill in Dept / Number / Name, press **Preview all changes**, review, press **Apply**. Apply stays disabled until a preview has run on the current inputs. Apply re-scans every document and applies only ticked items.
- Dashboard "Course Documents" labels are plain paragraphs in the template; the link goes ON the existing label text (no new text). Google Folder links the parent folder.
- Instructor Resources has two forms: template (heading `COURSE ### Instructor Guide`, then "Unpublished external link...") and finished (heading plus a body sentence with a linked phrase). Default: if a linked phrase exists in the body text under the heading, that is the link spot; otherwise the heading text is linked. Existing links are never replaced unless "Replace links" is ticked.
- Identity: placeholder lines (`COURSE ###: Title`, `Course ###: Course Title`, `Syllabus: Course ###`, `COURSE XXX`) get the new identity; lines that already carry a code get only the code swapped. The Agenda and Instructor Guide placeholders are still unconfirmed, so only those two shapes are matched.
- Catalog: found 2026-11-02 in Greg's browser Network tab. The catalogs run on Kuali: `GET https://boisestate.kuali.co/api/v1/catalog/search/<catalogId>?q=cs%20321&limit=20` returns a JSON array (fields: code, subjectCode.name, number, title, description, pid, type). No sign-in needed in the browser. `fetchCatalogCourse10` uses it, with a button in the sidebar; the user can still paste. Still unverified: discovering the current catalog IDs (`/api/v1/catalog/public/catalogs`, run `spikeCatalogSpike10`) and the graduate catalog's ID. Prerequisites are not fetched yet (a separate course-detail request would be needed). The tool places the description only where the "Add catalog description here" bullet still exists.
- Schedule of Deliverables: Greg's existing project setup tool copies a template (A to E) into the project folder and puts the project name in the FILE TITLE only; the body is left unfilled. So Setup Assistant does not pick or copy templates and never opens the template folder. It fills the body of whatever copy it finds: A and C (Project Information table cells beside "Course Prefix/Number:" and "Course Title:"), B (title line `DEPT ###: Course Title`), E (title `DEPT ###: [Course Name]` plus `DEPT ### ...` link labels, handled as "Leftover placeholders", checked by default). D has no course fields and reports "No title line recognized". Unconfirmed: whether the `<<link Blueprint here>>` placeholders in A and the E link labels should also be linked to files.
- Syllabus (Greg, 2026-11-02): keep it mostly manual. The tool only fixes the heading: the program template has the dept already filled (`AMI ### Syllabus`), the faculty-owned template has `DEPT ### Syllabus`. The subtitle line `Course Title` is left alone for now. A .docx syllabus cannot be edited (link only).
- Catalog source link (Greg, 2026-11-02): wherever the catalog description is written (Design tab bullet, syllabus Course Description), it ends with a linked entry such as "(2026-2027 Undergraduate Catalog: CS321 - Data Structures)" (year, level, course code and title). The link goes to the course's own catalog page, `.../#/courses/<pid>?q=...&bc=true&bcCurrent=<title>&bcItemType=courses`, mirroring the address the catalog itself produced. Only when the description came from the lookup. Syllabus: the description is inserted as a new black paragraph above the purple "Insert Boise State catalog description" instructions, which are left in place (default; replacing them would delete text). Unchecking is per document in the preview.
- No catalog description (Greg, 2026-11-02): new courses in programs that have not launched may not be in the catalog yet. The lookup then returns a plain-English message with a timestamp ("Checked the graduate catalog for ... on <date and time>. The course is not listed yet..."), writes nothing, and the Design tab and syllabus placeholders stay untouched. A listed course with an empty description is treated the same way. Network errors get a different message ("could not be reached ... nothing was checked").
- Schedule links (Greg, 2026-11-02: yes): Template A's `<<link Blueprint here>>` placeholders become "<CODE> Blueprint" linked to the blueprint; Template E's `DEPT ### Blueprint / Syllabus / Instructor Guide / Google Drive folder` lines are linked. Other labels and Templates B, C, D are untouched. One checkbox in section 4.
- Syllabus subtitle (Greg): fill the course name only when the syllabus has a standalone `Course Title` / `[Course Name]` placeholder paragraph; templates vary by department, so nothing else is guessed. Program and master syllabi follow departmental templates; faculty-owned courses share one template.
- Only fill what has a placeholder (Greg): no Dashboard link for the Student-Facing Content folder. Greg will not add a test row to the live multi-semester sheet.
- Known gaps: Syllabus titles of the form `... (AI) Syllabus` with no code are reported as "No title line recognized". The `^` anchor in `Body.findText` (used to find Dashboard labels) is unverified; `spikeLabelsSpike10` checks it.
- Test results from Greg: pending.

### 3.2 Deploy Settings Tables (`Code11.gs` / `Sidebar11.html`)

Mockups: `DeployA.png` (flat list), `DeployB.png` (by module). Greg liked the grouped/by-module direction; confirm which one before building.

- Find the settings table (Google Sheet) through the Dashboard's Settings Tables link, or let the user choose a file.
- Match settings-table **tabs** to Development-tab **activities**. Many activities can share one tab (many-to-one). Dropdown override per activity. Preview before any change.
- Write a link onto the tool line (the "Link to settings tab" phrase). Page activities have no settings tab; skip them.
- Never match the Course Settings tab or the template tabs.
- Option to replace links that already exist.

**Built (2026-11-03, branch `deploy-settings-tables`; untested in Apps Script).** `Code11.gs` / `Sidebar11.html`, menu item after Time Estimator. DEFAULT: by-module layout (B). Finds the settings table from the Dashboard's "Settings Tables" link (or the user pastes one), reads tab names, previews a match for every activity, user fixes picks, "Add links" writes the link onto the words "Link to settings tab" only (`.../edit#gid=<tab id>`). Matching (many activities to one tab): title equals tab name or the part before the colon = exact; tab name opening the title, shared keyword, or a tab named for the Canvas tool = suggested (pre-selected, yellow); otherwise no match (dropdown). Course Settings, anything with "Template" in the name, and hidden tabs are never matched. Page activities and tool lines without the phrase are skipped. Existing links are kept unless "Replace" is ticked. Sheets scope: Greg approved the full `spreadsheets` scope on 2026-11-03 (one prompt now; Draft needs write). Added to `appsscript.json` in its own commit.

### 3.3 Draft Settings Tables (`Code12.gs` / `Sidebar12.html`)

Mockup: `DraftTabs.png`. Also `A1Title.png`.

- Purpose: quick draft tabs in the settings table by duplicating the template tabs (Assignment, Discussion, Classic Quiz, New Quiz). Everything else (editing tab contents) stays manual.
- Group activities by similar titles (strip numbers and topic labels). Modes: **one per kind of activity (default)**, one per Canvas tool, one per activity. Never default to ~30 tabs.
- Section is called **"Settings Table Tab Names"** (not "tab names"; that confuses people with blueprint tabs). Names are editable, up to 100 characters, and unique.
- "Add another tab (exam, evaluation, survey…)" button.
- **Cell A1 stays exactly as in the template** (Greg chose option A). Do not edit any cell contents.
- Copy whole tabs; never rebuild them. Conditional formatting depends on fixed cell positions.
- **The tool must never tick the "Check when settings are finalized:" box.** If a template tab arrives ticked, warn; do not untick it.
- A "Split off" control (to pull one activity out of a group) was proposed but not mocked up.

**Built (2026-11-03, branch `draft-settings-tables`, which also contains the Deploy work; untested in Apps Script).** `Code12.gs` / `Sidebar12.html`, menu item directly above Deploy. Finds the settings table like Deploy does (reuses `getDeployInit11` / `loadSettingsTable11`). Modes: one per kind of activity (default; groups by tool plus the title with "Topic N"/"Week N" labels and numbers removed), one per Canvas tool, one per activity. Names are editable (max 100, unique, case-insensitive, live check), each row has a checkbox and a Show list of its activities, and "Add another tab" adds a custom tab copied from a chosen template. Template tabs are found by name (contains "Template" plus assignment / discussion / classic / new). Page activities and tool lines with no tool chosen are skipped. Copies the whole tab with `Sheet.copyTo` and sets only its name; no cell is edited, A1 stays as the template has it (option A). A name that already exists is flagged and skipped; existing tabs are never touched. If the template's "Check when settings are finalized:" box is ticked, the tool warns before and after and leaves it ticked (never changes the box). DEFAULT: template tab names are guessed from their wording; confirm against the real settings table.

### 3.4 Development Status Check (`Code13.gs` / `Sidebar13.html`)

Mockups: `Main.png` (setup), `StatusResultsB.png` (results; Greg picked B), `StatusResultsA.png` (alternative, not chosen).

Counts **whole activities** (not paragraphs) by stage:

1. untouched template text 2. drafted, not highlighted 3. green = ready for QA 4. purple = approved by QA 5. yellow = revised 6. strikethrough = built in Canvas.

Mixed formatting inside one activity: any yellow makes it "Revised" (Greg's rule); otherwise count it at the lowest stage (my proposal; not explicitly confirmed).

Other checks: Home text present; Instructor Guide URL; Course Suggestions URL; a settings-table link on every non-Page tool line (**any link attribute counts**, not the wording; placeholder text without a link counts as missing; report this per activity next to the red tool name); module time vs. credit-hour guideline.

Time target per module = credits × 37.5 to credits × 45 hours ÷ weeks ÷ modules per week, rounded up to ¼ hour. Example: 3 credits over 7 weeks gives 16¼ – 19½ hrs. Reuse `runTimeEstimator(credits, weeks, modulesPerWeek)` from `Code3.gs`. Credits come from the Dashboard dropdown chip; weeks from Course Length.

**Settings-table finalized check (added late).** Row text `Check when settings are finalized:` followed by a checkbox, one per settings-table tab. Match on the shorter phrase "settings are finalized" and find the row by text, not position. Report "N of M tabs finalized", with each tab listed. Tabs with "Template" in the name start unchecked; every other tab (including Course Settings) starts checked; the user can toggle each one. A tab with no such row is listed as "no finalize box found", not counted as unfinished. **Read-only: no tool may tick this box.** Activity-level counting ("31 of 35 activities have finalized settings") is a possible later addition via the links Deploy writes.

**Syllabus section (added late; Greg's request).** The Development tab has a **Syllabus (Course Navigation Menu Link)** section before the modules. Sometimes it is filled out completely (the syllabus becomes a Canvas page); sometimes it holds a link to a separate syllabus document. **Apply the same stage rules as everything else:** untouched placeholder text, text present but not highlighted, green, purple, yellow (revised), struck through. Also report which format it is (content written in place vs. a link to a document). Proposed, not confirmed with Greg: (a) apply the same stage rules to the **Home** section; (b) report Home and Syllabus on their own lines and **do not count them in the "N of M activities" totals**, since they are not module activities; (c) for a linked syllabus, the "text present" check is a link in the section, and the stage still comes from its highlight.

**Media deliverables check (added late; Greg's screenshot and description).** Each blueprint has a **Creative Brief** tab (the blueprint has about 5 tabs: Dashboard, Design, Development, Creative Brief, and one more). It has a section called **"Media Deliverables"** with a table. Columns (from the template and the filled-in APPAI 507 report's Media Summary): Media Type | Title | Duration | Notes | **Final Link (Embed in Canvas)** | **Link Added to Dev Tab (IDC)** | **Media Status**. In Greg's screenshot, "Link Added to Dev Tab (IDC)" holds a **checkbox** (one row ticked, one not), "Media Status" holds a **dropdown chip** (for example "Completed"), and Notes holds date chips.

- Find the section by its heading text and the table after it. **Find the columns by header text, not position** ("Final Link", "Link Added to Dev Tab", "Media Status"; the headers have extra words and sometimes a link).
- **Headline result, shown prominently (a callout near the top of the results, above the activity counts):** media items whose **Media Status is Completed and that have a Final Link, but whose "Link Added to Dev Tab (IDC)" box is not ticked.** List each by media type and title, with a "Go to it" link to its row. If there are none, say so in one line.
- Secondary: counts of media items by Media Status value.
- **Read-only, like the settings-table box: never tick the "Link Added to Dev Tab" box.**
- **Unverified and the main risk:** whether the checkbox's ticked/unticked state can be read. It may be a Docs checklist item, a smart chip, or something else; a checked checklist item may only show as struck-through text, which would not exist in an empty cell. **Spike first (item 8 below).** If the state cannot be read, a fallback is to ask Greg to have the template's column changed to a dropdown chip (for example Yes / No), which the Docs API can read the same way as the Credits chip. Ask Greg before assuming.
- **Answered by Greg (2026-11-02):**
  - Media Status dropdown options are exactly: **Not Started, In progress, Under review, Completed, Cancelled.** "Completed" means the item is done. Treat **Cancelled** as out of scope (never flag a Cancelled item).
  - **Also flag rows that are ticked "Link Added to Dev Tab" but have no Final Link.** Greg says this would be unusual, so show it as a smaller secondary warning, not in the headline callout.
  - The tab is **always named exactly "Creative Brief."**
- The mockups (`Main.png`, `StatusResultsB.png`) do **not** show this check yet. Add a "Media deliverables (Creative Brief tab)" checkbox to the setup screen and the callout to the results screen.

**Report order (Greg's rule: roughly the order of the Development tab, Home first, media last; confirmed 2026-11-02, except where noted).** This replaces the order in the current `StatusResultsB` mockup, which has the totals at the very top.

1. Header (the report's top line, not a Development tab section; Greg approved it as is): date and time the check was run, number of activities counted, number of modules counted. It shows which version of the blueprint the report describes.
2. Home: whether home screen text has been added, and its stage (see the Syllabus note above).
3. Syllabus: format (written in place or linked document) and stage.
4. Instructor Resources: Instructor Guide URL present; Course Suggestions URL present.
5. **Course totals** (Greg asked for these before the modules): activities ready for the dev team out of the total; the six stage counts (untouched, drafted, green, purple, yellow, built); total settings table links present out of those expected. *Placement after Instructor Resources (which is the last item before the modules in the Development tab) and before the modules is my reading; Greg did not say whether totals go above Home. Ask if it matters.*
6. Modules in order (Module 1, 2, 3 …): time estimate vs. target; ready count with stage breakdown; expandable activity list with each activity's stage and, for non-Page tools, its settings table link status.
7. Settings table tabs: how many tabs are marked finalized out of those counted, each tab listed (Course Settings shown as "no finalize box found" if it has none).
8. Media deliverables (Creative Brief tab), last: a colored alert callout for Completed items with a Final Link that are not ticked as added to the Dev tab; a smaller warning for ticked items with no Final Link; counts by media status (Cancelled ignored). Open question put to Greg: also show a one-line pointer to this alert at the very top of the report when there is something to act on.

Output: always shown in the sidebar. Ask (on both the setup and results screens) whether to also save the report as a new blueprint tab, a new Google Doc in the blueprint's folder, or neither. Wording for the "ready" count is still Greg's call ("Ready for dev team" vs. "Highlighted for QA or later").

The "Status Check" settings-table reading needs a Sheets permission. For this tool read-only would be enough; Draft needs write (it creates tabs); Deploy only needs to read tab names. **Also decide the Drive scope for "save to a new Google Doc in the blueprint's folder"** (used by the Status Check and the Version Check). **Decide the Sheets scope for all three tools together** and list it for Greg before editing `appsscript.json`.

**Built (2026-11-03, branch `development-status-check`, on top of the Deploy and Draft branches; untested in Apps Script).** `Code13.gs` / `Sidebar13.html`, menu item after the Specialty Tool. Read-only. Setup screen (credits, weeks and modules per week prefilled from the Dashboard but editable; six check boxes; settings-table tabs to count, "Template" tabs unticked; save option) and results in Greg's confirmed report order: header, Home, Syllabus, Instructor Resources, course totals, modules (time pill, ready bar, expandable activities with stage and settings-link status), settings-table tabs finalized, media deliverables last (red callout, smaller reverse warning, counts by status; Cancelled ignored). Optional save: new blueprint tab (`Document.addTab`) or new Google Doc moved into the blueprint's folder (existing `drive` scope). DEFAULTS and risks, all marked in the code: (1) stage colours are classified by hue (yellow, green, purple), not exact hex; Cyan and unknown colours count as "drafted"; (2) the stage comes from the activity's content text (heading and tool line only when the content has no text); (3) multiple stages in one activity: any yellow wins, else the lowest (the "lowest" half is unconfirmed); (4) "ready" = green, purple, yellow or struck through; wording is "Ready for the Dev Team" (Greg, 2026-11-03); (5) Home/Syllabus found by their single-cell header tables, "untouched" when only the `[Refer to the Template Blueprint Customization...]` text is there; (6) media "Link Added to Dev Tab" is read as a Docs checklist item whose ticked state is strikethrough on the closing newline. Unreadable boxes are reported as unreadable and never flagged. Run `spikeStatusSpike13` (Spikes.gs) in a real blueprint and paste the log; it prints the colours, regions, Dashboard values and raw media cell data these rely on. Not built yet: the one-line pointer to the media alert at the very top (a short version is there), and activity-level settings-finalized counting.


**Greg's Status Check additions (2026-11-07), built in `Code13.gs` / `Sidebar13.html`, not yet run:**
- Red text (about `#ff0000`, bold or not) is the builder instruction and is ignored when judging an activity.
- "Mostly <stage>": if 85% or more of the remaining text is one finished stage (green, purple, struck through) and the rest is only unhighlighted, the activity stays Drafted but is tagged "Mostly green" etc. with up to three leftover snippets. Shown only when something qualifies.
- Percent complete per activity = share of its text that is highlighted. Groups (modules, themes) average the activity percentages.
- Themes: Greg wants reporting by theme (Final Project, Quizzes, Exams, Readings, Videos, Readings & Multimedia, Reflections, Assignments...), NOT by tool. Each activity goes to its most specific matching theme. Ticked themes are remembered in document properties. One view at a time (By module / By theme), groups collapse, "show only not ready" is on by default.
- Export: full report (headings, shaded progress bars) or plain text (complete or short summary, for QuickBase, which takes no formatting) to a new blueprint tab, a new Google Doc, or both; the plain text can also be copied from the sidebar.


- **Tab picker and other sections (Greg, 2026-11-08):** Status Check has a "Tab to check" box (guess = a tab with "Development" in its name, skipping "Don't use", old, archive, backup; no guess means the user must pick). It also counts every other H2 section (a module can be named anything: Course Resources, Instructor Resources, Exam #1, Project 2...) as an "Other section", using its H4 activities or, when it has none, its H3 items (page titles), listed after the numbered modules and left out of the module time targets. Standard activity themes with no matches are collapsed under "Show unused standard themes". Known limit: an H2 such as "Module 1 and Module 2 Review" is read as Module 1 by the shared heading classifier in Code9.gs.


- **Wording and totals (Greg, 2026-11-09):** the headline is "X% of the course activities have been handed off to the Dev team" (green, yellow, purple or struck through). Struck through means the Dev team has COMPLETED it, so that stage is now labelled "Completed by the Dev team (struck through)". Course totals show a count and percent for: Not started (untouched + drafted), Approved but not yet reviewed (green or yellow), Handed off, Completed by the Dev team, and each stage. Cyan or blue highlights (designer notes, Canvas link reminders; hue 165 to 245) are ignored like red builder text; an activity with only red and cyan text counts as untouched. Instructor Guide and Course Suggestions Document count as linked when a web address is on the page under the heading (it does not have to be clickable). Home and Syllabus are also found as plain H2 sections ("Home Page", "Syllabus"). Instructor Resources items also count a typed address without https (www. or docs.google.com), and a smart chip or a hyperlink under the item's heading (read through the Docs API only when the simple checks find nothing).


- **Time estimate in the Status Check (Greg, 2026-11-09):** the check no longer calls `runTimeEstimator` (Code3.gs reads the first tab named "Development", which is the wrong tab when a blueprint has a "Development (Don't use)" tab). It reads the chosen tab itself, using Code3's parsing helpers (time in parentheses at the end of the heading, else an "Estimated time:" line right after it). An Advanced box under Course lets the user choose which sections count toward the per-module time target: numbered modules by default; named sections (projects, exams...) can be ticked in, numbered modules can be left out.


- **Tool names that are dropdown chips (found 2026-12-05):** blueprints made by the Canvas extractor (private repo `Extraction-tools-private`, branch `all-tools`) show the Canvas tool name on each tool line as a dropdown chip, which `DocumentApp` cannot read. In Greg's CS 321 copy, 46 of 112 tool lines were chips (24 Page, 9 Discussion, 13 Assignment); the template tab's tool lines are plain text. `readToolLine11_` and `readToolLine13_` now fall back to `chipToolAt11_` (Code11.gs), which reads the chip through the Docs API only when the text gave no tool name and downloads the document at most once. Deploy, Draft and the Status Check all use it. Known gap: Deploy and Draft still read the first tab named "Development" (no tab picker), which is the wrong tab in CS 321.


- **Tab picker and "Other Canvas Modules" in Deploy and Draft (Greg, 2026-12-06):** both sidebars now have a "Tab to use" box (same guess as the Status Check, which skips tabs marked "Don't use"; with no guess the user must pick) and an "Other Canvas Modules" list of tickboxes for the named, unnumbered H2 sections (projects, exams, Course Resources...). All are ticked by default; Select all / Clear all. Changing the tab or a tickbox reads the blueprint again (Deploy asks first if the user has already changed matches; Draft asks first if the user added tabs by hand). The scan is `scanActivities11_(doc, {devTabId, sections})`, which reuses `listTabs13_`, `guessDevTab13_`, `devBody13_` and `scanExtraSections13_` from Code13.gs. Items in these sections are ids like `x0.1`.

### 3.5 Blueprint Tools Version Check (`Code14.gs` / `Sidebar14.html`)

Added late. No mockup yet. Greg pastes code into Apps Script by hand, so this tells him which files to paste after an update.

**Format: a pop-up dialog (light box), not a sidebar** (Greg's choice). Nothing in it is editable. Use `showModalDialog` (or `showModelessDialog` if Greg wants to keep working in the document; ask) with a fixed width and height, and let the list scroll. Keep the `Sidebar14.html` file name so it follows Greg's `Code#.gs` / `Sidebar#.html` naming rule, even though it is a dialog.

**What the dialog shows (keep it this short; Greg said more detail is too much):**

1. **Out-of-date files:** file name, the version date in the document, and the date of the version on GitHub `master`.
2. **New files on GitHub that are missing from the document.**

Nothing else: no "what changed" notes, no per-file explanations. If everything is current, say so in one line.

**Export option (Greg asked for it):** a choice to save the results as **a new tab in the document** or **a new Google Doc in the same Drive folder as the document** (or neither). A new tab needs no new permission beyond `documents` (check that `Document.addTab` or the Docs API `addDocumentTab` request works; spike item 3). **Creating a Doc inside the document's folder very likely needs a broader Drive permission than this project has**: a new Doc is created in My Drive and moving it needs more than read-only metadata access. Not verified; test it, and if it needs a broader scope, list it for Greg before touching `appsscript.json`. This is the same question as the Status Check's identical export option (3.4).

**Design (proposed; confirm details with Greg):**

- Compare against the **`master`** branch only (Greg confirmed). The repo is public, so no token is needed, and never add one.
- The repo gets a manifest on `master` (for example `version-manifest.json`) listing every script file and its version date. Fetch it with `UrlFetchApp` from `https://raw.githubusercontent.com/extrasnow75-bit/blueprint-tools-script/master/version-manifest.json`. This uses the existing `script.external_request` scope; no new scope is needed. (Checked on 2026-11-02: the raw URL returns 200.)
- **A script cannot read its own `.gs` source.** So each `.gs` file carries a version stamp equal to its `Last updated on` header date, as a top-level `var` (not `const`; in the V8 runtime only `var` and function declarations become properties of the global object, so `globalThis[...]` lookups would miss a `const`; verify this in a spike). A `.gs` file is "missing" when its stamp is undefined.
- Sidebar `.html` files can be read with `HtmlService.createHtmlOutputFromFile(name).getContent()`. Put a version comment in each (for example `<!-- version: 2026-11-02 -->`) and read it. A file that cannot be opened is "missing."
- Comparison: document older than GitHub = out of date. Document **newer** than GitHub = show as "newer than GitHub" (probably a branch version), not an error.
- Whenever a commit changes a script file, update its stamp and the manifest in the same commit. Consider a small repo script that fails if a changed file's stamp and the manifest disagree, since a forgotten stamp makes the check wrongly say "current."
- Keep the manifest format backward compatible, so an old copy of this tool still lists new files as missing, as long as the tool itself was pasted.

**Known limits (do not hide them from Greg):**

- Files that exist in the document but not in the repo cannot be detected (listing a script's own files needs a broader permission; do not add it).
- A forgotten stamp bump is invisible.
- `appsscript.json` (permissions) cannot be read from inside the script, so a release that adds a scope cannot be flagged by this tool. Ask Greg whether to mention this in the sidebar.


**Built (2026-11-03, branch `version-check`; untested in Apps Script).** `Code14.gs` / `Sidebar14.html`, menu item second from the bottom. Pop-up is modeless (Greg agreed 2026-11-03), so the document stays usable while it is open. Compares against `master` only, using `version-manifest.json` on master, which `scripts/version_manifest.py --sync` generates from each file's `Last updated on` header (date and time, zone label ignored). Each `.gs` file now carries `var BP_VER_<FileName> = 'YYYY-MM-DD HH:MM';` right after its header (all existing Code files got one); sidebar files are read through `HtmlService` and their header comment is the stamp. The stamp lookup uses `new Function('return typeof BP_VER_X ...')`, which sees `var` and `const` alike, so it does not depend on `globalThis` (still to be confirmed in Apps Script). Dialog shows only: out-of-date files (yours vs master), files on master but missing here, and, per Greg, files that are newer than master or not on master, with the sentence "You are likely working with some test scripts that haven't been officially released yet." One line when all is current. Optional save as a new blueprint tab or Google Doc in the blueprint's folder (shared helper `saveLines13_` in `Code13.gs`). **Not-on-master detection** works by probing the usual names (`Code`, `Code1`..`Code40`, `Sidebar`, `Sidebar1`..`Sidebar40`); it cannot list a script's real file list, so unusually named files, or `.gs` files without a stamp, are not found. `CLAUDE.md` now says to run the sync script before every commit. **Until the manifest is on master the tool reports "GitHub master does not have a version list yet".** To test earlier, temporarily point `MANIFEST_URL_14` at a branch.

### 3.7 Create Video List (`Code15.gs` / `Sidebar15.html`)

Added to this repo 2026-12-06 (Greg asked); it was a prototype in the private repo `blueprint-tools-script-private`, branch `video-list-code15` (renumbered from Code10/Sidebar10 so the names do not clash). Scans the tabs the user picks for video links (hyperlinks and bare URLs), classifies each from its URL (video, needs review, skip), looks up Google Drive file types and YouTube and Vimeo titles and lengths, then copies the template Sheet (`VIDEO_LIST_TEMPLATE_ID_15`, in a personal Drive, anyone with the link can view) and writes the rows next to the blueprint.

- The original (pre-renumber) tool was run in Google at least three times on 2026-10-25 and 26 to make sample Video List sheets. The renumbered copy has not been run since.
- Needs the `youtube.readonly` scope and the YouTube Data API v3 advanced service (added to `appsscript.json` on 2026-12-06 with Greg's agreement). Both widen the authorization prompt for every user of the project.
- Only header and comment lines differ from the private prototype; a personal address was removed from a comment. Since 2026-12-06 it also lists links the Canvas Extractor highlighted light red (#f4cccc: broken, or a deleted video) as Needs review.
- Not yet reviewed for the public repo: the template Sheet ID, and the skip list of help-article hosts (includes an internal Confluence host name).

**Updated 2026-12-07 (branch `Experimental`): the Canvas Extractor's way.** Greg: where the two tools differ, follow the extractor. Two modes, remembered between runs: **Group similar activities (default)** and **One tab per activity** (the old "one per Canvas tool" mode is gone). Names follow the extractor's linked extraction: type letters added by the tool (`A - `, `D - `, `CQ - `, `NQ - `), a lone activity in a numbered module is "Module 1 Quiz" (letters A/B when a module has two), a group is named from the words its titles share with the last word plural ("Module Quizzes"), 60 characters not counting the letters. Tab colours from the template Sheet: assignments #3C78D8, discussions #93C47D, quizzes #E06666. Cells are still never edited, so Points and Assignment Group keep the template's "XX". With "Link each activity to its new tab" (ticked by default) the tool line's "Link to settings tab" becomes "Module 1 Quiz Settings Tab" linked to the new tab, blue #0000EE, underlined, not bold. Deploy, Status Check, Deploy Activity Directions and the Design Map read that wording too (`isSettingsTabLine_` / `settingsTabWords_` in Code16), and Add Activity Titles keeps the link blue (`styleSettingsLinks_`).

### 3.8 Smart chips (`Code16.gs`, shared; no menu item)

Added 2026-12-06, merged from the private repo's `claude/wizardly-cori-lmvcet` branch. Matches the Canvas Extractor (v1.2.0 and its all-tools build): on the Development tab the Canvas tool name is a dropdown chip from the tab's "Tool/Page" list (`{Assignment}; Link to settings tab`, `{Page}` alone, no black dot), each `[Name Icon]` is a chip from its "Icons" list, and each due-by header ends in two tabs and a chip from its "Text Header Display" list.

- DocumentApp cannot read, write or copy a chip (it reads as empty text). Every tool that EDITS the Development tab opens it with `prepareDevTabForEdit_()` (chips become text), and after `saveAndClose()` calls `applySmartChips_(docId, devTabTitle)` (text becomes chips again, from the tab's own lists; returns a note for the run summary). Add Activity Titles, Deploy Activity Directions, Create Model Module and Design Map → Dev Tab do this.
- Read-only code looks a chip up instead: `chipToolAtChild_(body, index)` (Code16) or `chipToolAt11_` (Code11). They overlap; fold into one when convenient.
- The old black dot is `LEGACY_TOOL_MARKER` (was `TOOL_MARKER` in Code.gs); still recognised, never written. `TOOL_SUFFIX` is gone: use `toolLineSuffix(tool)`.
- Function names predate the numbering rule and have no `16` suffix (`chip…`, `toolLine…`); they are unique across the project.
- Needs the Docs advanced service (already in `appsscript.json`).
- 2026-12-07: due-by headers also get the day as a chip from the tab's "Due Days" list (`Due by {Tuesday} at 11:59 p.m. Mountain Time\t\t{Display header as:}`). Add Activity Titles builds them that way, with the display chip set to "Display header as:" unless the sidebar picks one choice for the course; a choice already picked in a header is kept on re-runs.
- 2026-12-07: **text headers from the Course Pattern Table.** A row merged into one full-width cell (the template's "Module #.1: [Title]" rows) is not an activity: Add Activity Titles builds it as a blue bordered Heading 3 with a "Text Header Display" chip, above the activities below it and above their due header, in every module, with "#" replaced by the module number. Detected with DocumentApp's `getColSpan()` (`isTextHeaderRow_`). Greg rejected a "Text Header" value in the Canvas Tool column (not in its dropdown) and any extra red instruction line under the header. Rebuilt on each run (only Heading 3s with that exact name). Tied to the "Due by… markers and text headers" Customize box.
- 2026-12-07: Add Module Dates & Holiday Modules (Code8) builds a real text header under each new holiday module, "Nothing is due this week. Enjoy your time off!", as a blue bordered Heading 3 with the display chip set to "Display header as:". It replaces the old red "Add a text header that reads, …" instruction (Greg). Holiday modules added before this keep their old line; the tool never rewrites an existing holiday module's body.
- 2026-12-07: misspelled due days are read anyway ("By Frday" → Friday: same first letter, at most two letter edits) and listed in the run summary; unreadable ones ("By ??") are listed as a warning.

### 3.6 Permissions summary (decide these together, before editing `appsscript.json`)

Current scopes: `documents`, `drive` (added 2026-11-02 for Setup Assistant; Greg chose the full Drive scope, option b, over the Advanced Drive service with metadata-only), `script.container.ui`, `script.external_request`, plus the Docs v1 advanced service. A new scope changes the authorization prompt for every user of the script. Get Greg's OK on the exact list first. This table is from the design discussion, not from testing; confirm each row in a spike.

| Tool | Needs | New scope? |
|---|---|---|
| Setup Assistant | List the blueprint's parent folder (read-only Drive metadata). Edit the other project documents (the existing `documents` scope should cover documents Greg can edit). Catalog fetch (`script.external_request`, already present). | Drive read-only metadata |
| Draft Settings Tables | Copy template tabs inside the settings table spreadsheet, so write access to Sheets. | Sheets (read and write) |
| Deploy Settings Tables | Read the settings table's tab names. Writes only to the blueprint. | Sheets (read-only is enough) |
| Development Status Check | Read settings-table tabs and the "Check when settings are finalized:" checkboxes. Save the report to a new blueprint tab (no new scope). Save it to a new Google Doc in the blueprint's folder (**see below**). | Sheets (read-only); Drive for the new-Doc option |
| Blueprint Tools Version Check | Fetch the manifest from GitHub (`script.external_request`, already present). Same export options as the Status Check. | Drive for the new-Doc option only |
| Set Up Gemini Notebook (`Code17`) | Read events on the Course Design and Development Schedule calendar. | `calendar.readonly` (**approved by Greg 2026-11-20, added**) |

**Shared decision, "save to a new Google Doc in the same folder":** the Status Check and the Version Check both offer it, so one scope decision covers both. A new Doc is created in My Drive and moving it into the blueprint's folder very likely needs a broader Drive permission than read-only metadata. Not verified. Test it. If it needs a broad Drive scope, tell Greg plainly and offer to drop the option and keep only "new tab in the blueprint" (which needs no new scope).

**Sheets:** pick the narrowest scope that works for each tool, but remember all tools share one authorization prompt, so the effective scope is the widest one. Draft Settings Tables needs write access.

## 4. Spikes to run first (throwaway code in a separate file)

Put these in something like `Spikes.gs` and delete them afterward. Greg must run them; he was not at a computer.

1. **Read a dropdown chip with the Docs API** (the Credits chip or tool-name chip). Expected: `ParagraphElement.dropdown` with `dropdownDefinitionId` and `selectedOptionId`; the definitions are in `documentTab.dropdownDefinitions` with `displayValue`. `DocumentApp` returns empty text for chips.
2. **List the blueprint's parent folder** using only the read-only Drive metadata scope.
3. **Create a report tab** in the blueprint and write text into it.
4. **Catalog endpoint** (see 3.1 C).
5. **Read settings-table checkboxes** (`getValue()` returns true/false) with the narrowest Sheets scope that works.
6. **Global lookup of stamps:** confirm a top-level `var` in one `.gs` file is readable from another via `globalThis` (needed by 3.5).
7. **Fetch the manifest** from raw.githubusercontent.com with `UrlFetchApp` inside a blueprint-bound script.
8. **Read the Creative Brief media table:** with the Docs API, fetch the Creative Brief tab of a real blueprint, find the Media Deliverables table, and print for each row the Final Link text, the Media Status dropdown's display value, and whatever distinguishes a ticked "Link Added to Dev Tab (IDC)" box from an unticked one (compare two rows: one ticked, one not). This decides whether the media check is feasible as designed.

## 5. Test files (Google Drive)

All owned by Greg's work account and shared with his personal account. Claude Code needs a Google Drive connector, or Greg pastes content; if you cannot open them, say so.

**CS 321 folder** `1lMaGFtJJ9E2sVCIOVefBJjwmWTpZn0Km` ("Copy of CS 321 … (Blueprint Tools Test)"; the real folder name includes the faculty member's name). Undergraduate course. Greg planned to repair its Design tab because the faculty member's own scripts damaged the course pattern table and design map. Do not use it for Design-tab testing until he says so.

- Blueprint: `1VhLrk5t2l3IVX44bQ-6cxFbNjmTurp7SdChZv8O1Buw` ("Copy of partially completed CS 321 Blueprint")
- Settings Tables (Sheet): `1IPBT4z5An3Ki9AbiDqmPwn7tKi7mYlZY5CbSLgknYnM`
- Course Suggestions `1g-XLpDbpIfTKXPz20zH1bKIBMG4q7JyV3A4hA0jr5GM`
- Instructor Guide `1GiRD68MszmcEWo0e7Ljn_4_HE87KVMByVHvH1ZnFDgY`
- Syllabus `1J7eug1jcJIl1IxqMQPPMiv1klBfothLZzHcjH2hcL5w`
- Agenda & Schedule of Deliverables `1Zxoxn50HMZHQ3jL3nH3t_EEWuce9WfYx1EbPqhCywEA`
- A generated "Video List - Copy of partially completed CS 321 Blueprint …" sheet `1OnotcNztYCFU35bCm4be4rIrdtQ5_UzVJIW0vIjUkv4`. **Trap:** its name contains the blueprint's full title. A name match on "Blueprint" hits both files. Skip the bound blueprint by ID, filter by document type, and treat the Video List as unrecognized.
- No End-of-Project Report in this folder. All file names carry a "Copy of" prefix (ignore it when matching).

**APPAI 505 folder** `1pmJsy8Do--2tWuHPBDFTnqXb26oySoKV` ("Copy of APPAI 505 (for Blueprint Tools)"). Graduate course (505), well-filled Design tab. Finished before end-of-project reports existed.

- Blueprint `1h5YaRDE0MdR3AvgiOI8AvRdUKErPZ1yFs96lhtSFOAM`
- Course Suggestions `1HpQx4BWi5RQWKxsCs4O5cuilNWEGt5kr3yXNJGlbLSk`
- Agenda `1u898ECI_bNqNJRvOXzhKlPo-1idz4uhjknjsOCZhedE`
- Syllabus `1wNwrULr9YWnDZwfz5ypmCvzcHwYt_TgblGr0EOTwjLo`
- Instructor Guide `1iYVT8B21Bg-GoKSl-_OKVqGmN43Zk7Hay3aXyfvLVTc`
- **No settings table** and **no End-of-Project Report** in this folder (Greg was asked whether a settings table exists; unanswered). All five documents are already filled in, so this is the **replace-old-title** test case.

**Templates and examples** (Greg's staging folder "Blueprint Tools Stuff" is `1nUm-lWP5EdLnk-7ws3Qc0rEwDSAUpcxE`; not every file below lives in it)

- Template blueprint copy: `1-KtR2g67N4qBlo7wELkNaWnu1XKSSfEpezk2ChN3_Ho` ("Copy of Template Blueprint 6.0 for GAS Test")
- Settings table template: `1p5k4FUd2US257Om8FHywHFbdnYia6NfEMA6HjNVVqUI` (tabs: Assignment, Discussion, Classic Quiz, New Quiz templates, plus Course Settings)
- End-of-Project Report template copy: `1rtMwwAuLfLvtB7iKJYk-RGJVnd9mbg4qADzheELsRVQ` (still has `COURSE XXX`)
- Filled-in End-of-Project Report (APPAI 507, a different project): `1dTJt6Bb_qzUQOGAjy_Pom9riEPO4Jl0sVYd5g5NCAMI`
- Other blueprint for script tests: "Fourth Example Blueprint for Script Test" `1EzDtfO4tMSLEGDSzrCfso5VeUsfvqCjSuujCjlAQN1I`
- Blueprint Color Key `11b03xRjWkJ6MvQvtUhg6CaRGmwjNAE478HQkzLYNZ3s`

Greg said he would send **unfilled** copies of the Instructor Guide and Agenda (their titles are already filled in in these copies, so the real placeholder is not visible) and the Schedule of Deliverables template. Until then, do not guess their placeholders.

**Not accessible to the earlier session:** the "Template Activity Directions" document and the original (uncopied) CS 321 settings table.

## 6. Existing code to reuse

| Need | Where |
|---|---|
| Menu | `onOpen()` in `Code.gs` (add new items there; keep the separators) |
| Tabs list | `collectTabs(doc)` in `Code.gs` |
| Development tab body | `getDevelopmentTabBody(doc)` in `Code2.gs` |
| Tool name normalization | `normalizeToolName(raw)` in `Code.gs` |
| Doc ID from URL | `extractDocId` in `Code2.gs` |
| Directions placeholder | `findDirectionsPlaceholder` in `Code2.gs` |
| Time targets | `runTimeEstimator(credits, weeks, modulesPerWeek)` in `Code3.gs` |
| Docs API request pattern | `borderDueHeaders_` / `flattenDocsTabs_` in `Code.gs` |
| `UrlFetchApp` precedent | `fetchAcademicCalendar7` / `fetchPage7_` in `Code8.gs` |
| Title matching | `normTitle9_`, `keywordScore9_`, `matchActivities9_` in `Code9.gs` |
| Constants | `CANVAS_TOOL_OPTIONS` in `Code.gs`; `LEGACY_TOOL_MARKER`, `SETTINGS_TAB_PHRASE`, `toolLineSuffix()` in `Code16.gs` |
| Smart chips | `prepareDevTabForEdit_`, `applySmartChips_`, `chipToolAtChild_` in `Code16.gs` (section 3.8) |

Confirm each signature by reading the code before calling it; this list was made from a summary, not a fresh read.

## 7. Open questions for Greg

1. **Answered:** Greg pastes code into the Apps Script editor himself. Do not set up `clasp` or run any push on his behalf. When you change files, tell him exactly which files to paste.
2. **Accepted as default (2026-11-02):** replace only the identifier in a filled-in title and keep extras like "(Incomplete)" and "Syllabus".
3. **Answered:** APPAI 505's Dashboard links a Settings Tables sheet, but it points to the original, not to a copy in the test folder.
4. Which Deploy layout: flat (A) or by module (B)? (Needed before tool 2.)
5. "Ready for dev team" wording vs. "Highlighted for QA or later".
6. Whether to also prefill End-of-Project Report fields from the Dashboard. Offered, not requested; keep the first version to dept + number.
7. Which Sheets scope (see 3.4 and 3.6). Now needed by tools 2, 3, 4 and the setup-data tool (section 11). Greg must approve before `appsscript.json` changes.
8. Mixed-formatting rule below "yellow wins" (my proposal: count at the lowest stage).
9. Results of the Setup Assistant tests and spikes (see section 10).
10. Setup-data tool (section 11) and ownership tool (section 12): the questions listed there.

## 8. Mockups

`docs/dev-handoff/mockups/` holds each mockup as `.png` (view these) and `.dc.html` (source; they render standalone in a browser but are design-canvas files, not shipping code). The canvas also lives as a private claude.ai artifact: https://claude.ai/artifact/9VaZVq4C24jP8o1hEt9WKH (only Greg can open it). Sample numbers in the mockups are invented (49 activities, 7 modules).

Updated this session: `Main.png` and `StatusResultsB.png` now include the settings-finalized check, and `LinkDocs.png` now shows the full project setup (title fields, catalog description, document preview). No mockup exists yet for the Version Check dialog; Greg said none is needed.

## 9. Greg's last stated decisions (quick list)

- Draft Settings Tables: leave A1 alone; no content edits; no ticking of the finalize box.
- Counting unit: whole activities; any yellow means Revised.
- Menu order and tool names as in section 3.
- Credits via a Dashboard dropdown chip; Course Length gives weeks.
- Graduate catalog for course numbers 500 and up.
- Catalog name mismatch: warn, but still allow insertion.
- Quickbase: dropped.

## 10. Pending from Greg (updated 2026-11-02)

- **Run and report:** the Setup Assistant test checklist and the three spikes in `Spikes.gs` (labels with the `^` anchor, folder listing through `DriveApp`, catalog endpoint; for the catalog, the URL of the request in the browser's Network tab that returns a course description).
- **Sheets scope decision** (see 3.6). Needed before tools 2, 3, 4 and section 11.
- **Setup-data tool:** the original Google Sheet (not the .xlsx copy) or its ID, and the answers listed in section 11.
- **Ownership tool:** answers listed in section 12.
- Unfilled copies of the Instructor Guide, Agenda and Schedule of Deliverables, so their placeholders can be matched.

## 11. Setup-data tool: read the project's row from the Multi-Semester List (idea, not started)

**Built 2026-12-08 (untested in Apps Script):** `Code18.gs` + section 5 "Dashboard details" of the Project Setup Assistant (`Sidebar10.html`). Decisions (Greg): ignore "Next taught"; the list's "First taught" column fills the Dashboard's "First taught:" as written (e.g. `SU26 7W2`); "Cycle:" gets "<Season> Cycle N (<year>), <start> – <end>, <year>" with dates from the CDD calendar (no dates when the calendar doesn't show that cycle); Course Length and Project Type set the template dropdowns, and a value with no matching choice ("Custom", "14wk") is left on "--" and explained; Faculty Developer becomes a person chip when the name matches someone the blueprint or its folder is shared with, otherwise plain text; IDC is the person running the tool, ticked only when their name matches "Assigned IDC". Live list ID is `MSL_SHEET_ID_18`; anyone who can't open it can paste a copy's link (saved per user). Tested outside Apps Script: key parsing against every row of the copy, reading the template's Dashboard, the write requests, and the sidebar. Unknown until run for real: the Docs API `insertPerson` request (falls back to plain text names if refused) and `getEditors()` on Boise State files. Also fixed: the Gemini Notebook tool now reads the template's "Cycle:" line (it only looked for "Design Cycle:").

Greg shared an Excel copy of the list in his personal Drive (read-only for Claude; nothing from it is stored in this repo, and the file contains faculty names, so do not paste rows here). The real tool needs the original Google Sheet.

What the workbook looks like (columns and tabs only):
- One tab per semester (named like `Fall 2026`), plus history tabs, an IDC capacity tab and a small extra tab. About 900 rows by 35 columns each. The tab is the **development** semester, not the semester the course is taught. eCampus work runs on **cycles** (14-week development cycles; Greg: "Fall 2026 Cycle 1", "Fall 2026 Cycle 2"), and the cycle number is in the row's `Project Start Date` column. Use the word "cycle" in the UI. Cycle dates are NOT computed or written by this tool (Greg described the cycle timing two different ways, and the side table in the copy looked overlapping); copy the tab's season and year plus the cycle label exactly as written. **Update 2026-12-08:** Greg suggests taking the real project start and end dates from the Course Design & Development Schedule calendar. Code17 already reads that calendar (`CDD_CALENDAR_ID_17`, `buildCycleInstances17`, `pickInstance17`; events named like "Fall Cycle 1: Week 14 (Faculty Review)"), and the `calendar.readonly` scope is already granted, so reuse those functions rather than computing dates. Where the dates go on the Dashboard is still open (proposed: after the Cycle line's value).
- Row 1 headers include: Course Title, Project Type, OPDP, Crs Dev Shell Creator, Status, Project Start Date (holds values such as "Cycle 1"), First taught (values such as `SP27 15wk`, `FA26 7W1`, `SU27 10wks`, `n/a`), Copy Date Overlap, FD Meeting Pref., College, Assigned IDC, IDC / QA / Build / MM / CAS (flags, not names), Dev Team Priority, Notes.
- The project key is column C, shaped `DEPT NUM-Faculty name`. Some rows hold several codes or several faculty (for example `ENGL 101/102-...`).
- Checked against the APPAI 505 Dashboard: `Next taught` equals column J, and `Cycle: Summer Cycle 1 (2026)` equals the tab name plus column I.
- CS 321 is in the Fall 2026 tab and APPAI 505 is in the Summer 2026 tab.

Candidate mapping to the Dashboard: Next taught = First taught; Cycle = tab name plus Project Start Date; Course Length (weeks) from the `7W1` / `7W2` / `15wk` / `10wks` / `14wk` suffix; Course title feeds Setup Assistant' Course name; Project Type and the person fields are chips.

People chips: the Docs API can insert a person chip only from an email address, not a name (not yet tested). ~~Use the blueprint's owner~~ — superseded 2026-12-08: ownership often moves to a shared account (such as a CDD account), so use the person RUNNING the script instead. Read their email and name with `DriveApp.getRootFolder().getOwner()` (Drive scope already granted; `Session.getActiveUser().getEmail()` would need the extra `userinfo.email` scope). Compare their name with the row's `Assigned IDC` column (first name, sometimes plus a last initial, such as "John R"). Match → offer an IDC person chip with their email, ticked. No match → show both names and leave it unticked. Greg: if this does not work, the IDC filling the team chips by hand is fine. Faculty developer and other names stay manual unless a directory lookup is approved (new scope, would need Greg's OK).

Live sheet: Greg will send the link later; only his work account can open it, so the personal test account cannot. Needs Greg's answers: which fields to scrape; where they are written (Dashboard, a preview in the sidebar, or both); what values besides "Cycle 1" / "Cycle 2" appear in the cycle column; a course deferred and listed in two tabs should ask, showing each tab and cycle (proposed, unconfirmed); the original sheet's ID and who has view access; the Sheets scope (read-only is enough). Proposed file: `Code15.gs` / `Sidebar15.html`, or folded into Setup Assistant. Ask Greg.

## 12. Ownership transfer tool (idea, not started)

Today the IDC moves ownership of the project folder and documents to shared eCampus accounts by hand at the end of a CDD cycle. Rules depend on the course type (Master, Program, Faculty). They come from an internal eCampus document in Greg's Drive; **do not copy that document's text or the account addresses into this public repo.** Keep the rules and addresses in a local config block that Greg fills in when he pastes the script (blank placeholders in the repo).

Design points:
- Roles that appear in the rules: a central development account, a vetting account, a maintenance account, plus the Program Coordinator/Chair and the Faculty Developer. Greg says files for the last two can be handled manually, so the tool skips and lists them.
- Course type probably comes from the Project Type column in section 11.
- `File.setOwner` / `Folder.setOwner` exist in `DriveApp` (full Drive scope already added). Untested inside the Boise State domain. A transfer of a folder moves the folder only, not its contents. Non-Google files (PDF, mp4) cannot be transferred this way. Large transfers can take a day. Only the current owner (or an admin) can transfer. Possible admin policy limits are unknown.
- It is hard to undo (the old owner stays an editor; mistakes go through a request process). So: list every file with its current owner and its target, skip what cannot move, change nothing until the user confirms, and keep it separate from Setup Assistant.
- New project folders: the media folder (with an inner accessible-media folder) is being renamed `DEPT ### Student-Facing Content`. Match it by name, accepting `Student-Facing Content`, `Student Facing Content` and the older `Media` / `Accessible Media` names. The Instructor Guide and Course Suggestions in a new project folder are Drive shortcuts to documents that sit beside the project folder, and the syllabus may be a .docx; the ownership tool has to resolve shortcuts to their targets and skip files it cannot transfer.
- Order: fill the IDC chip from the blueprint's owner first, transfer the blueprint last (the sidebar runs inside it).
- A spike is needed first: transfer one throwaway doc inside the Boise State domain. Greg runs it.
- Proposed file: `Code16.gs` / `Sidebar16.html`.

## 13. Parked: project work station notebook (back burner)

Greg's plan document describes a Gemini Notebook "project work station" per project. Findings: consumer notebooks have no API; a separate Google Cloud NotebookLM Enterprise API has `notebooks.create`, but whether Boise State's Gemini Notebook is that product, and whether the licence and a Cloud project are available, is unverified; notebooks are not Drive files, so "create it in a chosen folder" does not apply. A no-new-scope fallback is a "Notebook Sources" subfolder of Drive shortcuts to the project and template documents (needs a test of whether the app imports a shortcut's target). Not planned for now.

## 14. Next steps (proposed order)

1. Greg runs the Setup Assistant tests and spikes and reports back.
2. Fix whatever the tests find in `Code10.gs` / `Sidebar10.html`.
3. Greg decides the Sheets scope and Deploy layout; then build tool 2 (Deploy Settings Tables, `Code11`).
4. Tool 3 (Draft Settings Tables, `Code12`), then tool 4 (Development Status Check, `Code13`), then tool 5 (Version Check, `Code14`).
5. Setup-data tool (section 11) can start once Greg supplies the sheet and answers; it shares the Sheets scope decision and may come earlier than tool 3.
6. Ownership tool (section 12) after its spike.

## 15. Set Up Gemini Notebook (`Code17.gs` / `Sidebar17.html`) — built 2026-11-20, not yet run in Apps Script

Renamed from "What Week Is This Project In?" at Greg's request (2026-11-20). Gemini Notebook has no API for Workspace accounts, so the tool builds a **checklist of sources** the IDC adds by hand (Add sources → Drive), with an "Open Gemini Notebook" button. Read-only; writes nothing. Sidebar, top to bottom:

1. **Steps + Open Gemini Notebook button.**
2. **Design-cycle week** (below). Fails on its own without hiding the lists.
3. **From the project folder:** the Blueprint's parent folder **and all subfolders** (Greg, 2026-11-20: use Drive, not Dashboard links, because the tool may run before the Dashboard is linked). Shortcuts are followed. Offered types (Greg's choice): Google Docs, Slides, Sheets, PDFs, Word. Everything else is under "Can't be added as sources". Cap: `MAX_PROJECT_FILES_17` (500). Grouped by subfolder; the Blueprint is first. **Added 2026-12-08 (Greg: yes):** a "Linked on the Dashboard" list under the project folder: any Drive file linked on the Dashboard tab (text link, pasted URL or link chip) that is not already in the project folder, the agreement, the specs or the Reference List (`scanDashboardLinks17_`). Folder links and non-Drive links are skipped; unopenable files and unsupported types go under "Can't be added". Covers project documents kept outside the folder, e.g. a Schedule of Deliverables in a team folder.
4. **Reference documents:** read live from Greg's "How To Set Up And Use a Project Work Station" doc (`WORKSTATION_DOC_ID_17`), per Greg's choice to keep the list there. Level-1 bullets = categories; linked bullets under an "Automate …" or "Add Google Drive shortcuts …" line = documents; "Manually add …" sections are skipped; unlinked items show "No link yet". Each linked file is checked for access and type. A reference doc that is also in the project folder is listed once. Non-Drive links (e.g. Confluence) show as "add as a website". **Every user needs view access to that doc.**
5. Checkboxes only cross items off on screen; nothing is saved.

As of 2026-11-20 the work station doc yields 6 linked references and 8 "no link yet" (responsibilities doc, example Gantt chart, kickoff email template, 3 QM items, assignment templates, program specs doc).

**Open question for Greg:** keep the checklist only in the sidebar (current), or also save it as a Google Doc in the user's own Drive so they can come back to it?

- **Spellings accepted:** "Fall Cycle 1", "F1", "Fall1", "Fall 1", "FA 01", "Sp2", "Su 1", "Fall 2026 Cycle 1", with or without dates ("August 31", "Aug 31", "08/31/26"). A lone "S" means Spring or Summer, so a date decides. Term + cycle that disagree with the date → the tool stops and explains instead of guessing.
- **Calendar event titles it relies on:** `<Term> Cycle <n>: Week <n> (<Phase>)`, all-day Mon–Fri. If the calendar's naming changes, update the regex in `buildCycleInstances17`.
- **Each user must have the calendar** under "Other calendars"; otherwise the sidebar shows the calendar ID to subscribe with.
- **Tested** only outside Apps Script (Node, mock calendar built from the Multi-Semester List cycle dates): 21 spellings, weekend "between weeks" case. Greg: run it on the CS 321 GAS-test Blueprint copy.
- **Same tool, earlier numbering:** also on the private repo branch `claude/pensive-heisenberg-4u7iu9` as `Code11.gs` (numbered before this branch's plan was known). This branch's `Code17` is the copy to keep.
- **To do: use the LIVE Multi-Semester List.** When Greg has the live Google Sheet, put its ID in `MULTI_SEMESTER_SHEET_ID_17`. Use it to cross-check a project's term/cycle by course code and to supply QA and Build start dates (they join mid-cycle) for a future Gantt chart tool. The copy reviewed 2026-11-20 was an .xlsx snapshot dated 11/02/2026: Apps Script can't read it directly and it goes stale.
- **Possible next tools built on this:** a per-project Gantt chart generated from the calendar weeks (+ role windows from the Multi-Semester List); reading the Dashboard's document links for the notebook "work station" idea (section 13).

### 15a. KB Copy Job (prototype, `kb-copy-job/`) — built 2026-11-20, not yet run

A **separate** Apps Script project (bound to a private control Sheet Greg owns), not part of the Blueprint Tools script and not numbered. It copies Knowledge Base (Confluence Cloud, `boisestateecampus.atlassian.net`) pages into Google Docs in `15_H0_97_6ZqU-Pi8nW79PSf2_ARNtxzz` ("Gemini Notebook Project Work Station Stuff"), nightly via a time trigger, so Set Up Gemini Notebook can offer them as sources. Setup steps: `kb-copy-job/README.md`.

- **Token:** one Atlassian API token (scoped, `read:page:confluence`), stored only in Greg's User Properties for that script. Never in code (this repo is public), the Sheet, or logs. IDCs never need it. Greg confirmed 2026-11-20 that he can create tokens (both classic and scoped buttons present).
- **Pages:** Confluence links in the work station doc + column A of the Sheet's "Pages to copy" tab. As of 2026-11-20 the work station doc has none; Greg will add them.
- **Copies:** one Doc per page, same file ID on every refresh (Drive v3 `Files.update` with an HTML upload), only rewritten when the page version changes. Description `confluence-page-id: <id>` is how `Code17` matches a Confluence link to its copy (`listKbCopies17_`). Images are replaced by a placeholder.
- **API:** Confluence REST v2 `GET /wiki/api/v2/pages/{id}?body-format=view` (falls back to `export_view`, then `storage`). Scoped tokens go through `https://api.atlassian.com/ex/confluence/{cloudId}`; cloud ID comes from the site's public `/_edge/tenant_info`. Classic tokens use the site address. The job tries both and remembers which worked. **Unverified in practice**, especially whether `read:page:confluence` alone allows `body-format=view`; the Test connection item reports the exact problem.
- **Scopes (that project only):** `spreadsheets.currentonly`, `script.container.ui`, `script.external_request`, `script.scriptapp`, `documents`, `drive`, plus the Drive v3 advanced service.
- **Blueprint Tools change:** none to scopes. `Code17` reads the copies folder with the existing `drive` scope; IDCs need view access to it.
- **2026-11-20 findings from Greg (phone):** the knowledge base is **private** (a private-browser tab gets Confluence's "can't find" sign-in page), so Gemini Notebook can't add KB pages as websites; the copy job is required. Gemini Notebook's Add sources menu (mobile app) offers PDF, Audio, Image, Website, YouTube, Copied text, Play Books and Drive, with **no Confluence/Atlassian connector**, and states **"Drive files are auto-synced after import."** Sidebar17's closing tip updated to match (manual sync only as a fallback). Recommended the copies folder's sharing be changed from "anyone with the link" to an eCampus group or Boise State only.

### 15b. Signed agreement (added to `Code17` 2026-11-21, not yet run)

Set Up Gemini Notebook now finds the project's **Online Course Design & Development Agreement** (signed by the faculty developer). Agreements are not in the project folder and their location varies (Greg: the example he shared was his own copy, so its folder means nothing), so the tool **searches all of Drive the user can open**: name containing the course code (from the Dashboard title via `findDashboardTitle10_`, else the Blueprint's name) and text containing "Development Agreement"; Google Docs and PDFs only; Blueprints excluded. Ranking: term in "Agreement for <Term> <Year>" matching the Blueprint's design cycle, then an original over a "Copy of", then a Google Doc, then most recently changed. Shown as its own "Signed agreement" section with a **short note** that it contains the faculty developer's Boise State ID and contact details (softened 2026-11-22: Greg says notebooks are normally seen only by the IDC and the faculty developer; the note now says that's fine and to remove the source before sharing the notebook more widely). If the term doesn't match the cycle, a note says so. Other candidates are listed collapsed. Not found → plain message (named differently or no access).

- Example name pattern (from Greg's copy): `CS 331-Shane Panter-Faculty Course Design …`. **Confirmed by Greg 2026-11-21: IDCs can open the originals.** Still unconfirmed: the originals' full names.
- Pure helpers tested in Node: `parseCourseCode17`, `nameMatchesCourse17`, `agreementTerm17`, `rankAgreements17`.
- **Privacy note for Greg:** his copy of the CS 331 agreement sits in the work station folder, which was link-shared ("anyone with the link") on 2026-11-20.
- Pickers (Drive / Confluence) were considered and **dropped by Greg** 2026-11-21.

### 15c. Program Canvas specifications (added to `Code17` 2026-11-22, not yet run)

Program courses follow a program's "Canvas Specifications" doc; faculty courses and some programs have none (Greg). Order:
1. **Dashboard link** on the "Program Canvas Specifications" line (`findDashLabel10_`) → used as-is ("linked on the Dashboard").
2. Otherwise **Drive search** `title contains 'Canvas Spec'` (Docs, Slides, Sheets, PDF, Word), skipping names starting Archive / Copy of / Old or containing template / example / sample / draft. `rankSpecs17` matches the course prefix as a whole word (`RESPCARE Canvas Specifications`, `Canvas Specifications - BUSMGT, …`, `BAS/IPS …`), words of the program title read from the signed agreement's "Program Title (if applicable)" row (`agreementProgram17`; "Canvas Specifications - Public Service"), or the program title's initials (`ODP`, `BAS`). Shown as "best match" with a prompt to check it and link it on the Dashboard; others collapsed.
3. If the Dashboard's **Project Type** contains "Faculty Course", no pick is made ("no program specifications are expected"); any matches are offered collapsed.

Greg's naming examples (screenshot 2026-11-22): RESPCARE / IMGSCI / ODP / BAS/IPS / GENCOUN Canvas Specifications, "Canvas Specifications - Public Ser…", "Canvas Specifications - BUSMGT,…", "BAS/IPS Canvas Specifications For…", "Archive - IMGSCI Canvas Specifica…". All tested in Node. The Drive connector used during development could not search Greg's spec docs, so matching is built from the screenshot only.

**Work station doc links (checked 2026-11-22 through the Claude Google connector, which turned out to be signed in as Greg's PERSONAL Gmail account, not his Boise State account, so these results say nothing about IDC access):** opens: quiz formatting, quiz-writing rules, CDD/Maintenance Teams Roles and Responsibilities (Sheet, owner ecampuscdd@), QM+ Review Compilation for Example Use (Sheet). "Not found" (not shared with Greg, or deleted): IDC Quickbase and Ownership Email Template, both Week 14-15 Course Complete emails, Template Activity Directions 2.0, Quality Matters + Standards and Annotations. Greg to check these in his browser. Still unlinked: Example Gantt Chart, QM Review Template, Various assignment templates, Appropriate program specs doc (now covered by 15c).

### 15d. Reference list moved to a Google Sheet (2026-11-22)

Greg: the "How To Set Up And Use a Project Work Station" doc is **planning-only** and will be rewritten, so the tools no longer read it. Both now read the **Gemini Notebook Reference List** Sheet (`REFERENCE_SHEET_ID_17` / `REFERENCE_SHEET_ID` = `1991TCf1UoWGRyl_3YdDR9cBMrdS4eouRhr8tnwpjGz4`, tab `References`, in the work station folder): one row per reference, columns **Category | Name | Notes**, found by header name. **The link is a hyperlink on the Name** (Greg's preference, 2026-11-22). An optional Link column (typed URL or linked text) is still accepted. Rows without a link show "No link yet". Seeded with the 14 entries from the planning doc ("Appropriate program specs doc" dropped; 15c finds specs).

- `Code17`: `readReferenceDocs17_` reads the Sheet (`parseReferenceRows17`, pure, tested); `parseWorkstationList17` and `firstLinkUrl17_` removed. Uses the existing `spreadsheets` scope.
- Copy job: copies every Knowledge Base link found in that Sheet (plus its own "Pages to copy" tab). Its scopes changed: `spreadsheets.currentonly` → `spreadsheets`; `documents` removed.
- **Open issue:** the Sheet was created by the Claude connector, which is signed in as Greg's personal Gmail account, so that account owns it. A Boise State–owned copy is better (IDC access, ownership if Greg's personal account changes). If Greg makes a copy under his Boise State account, update both constants to the copy's ID.

### 15e. Sidebar layout: project vs. standard documents (2026-11-22)

Greg asked for project-specific and always-added documents to be separate. `Sidebar17.html` now shows, after the steps and the cycle week: **This project's documents (N)** (project folder incl. the Blueprint, signed agreement, Canvas specifications) and **Standard documents (N)** (the Reference List Sheet, by category). The old wording "Add only the groups this notebook needs" was dropped: standard documents go in every project notebook.

## 16. Gemini Notebook API: findings and personal-account test (2026-11-22)

Read from Google's public discovery document (`https://notebook.googleapis.com/$discovery/rest?version=v1`, revision 20261120). Scopes: `https://www.googleapis.com/auth/notebook`, `.../notebook.readonly`. Methods: `notebooks.create | list | get | patch`, `notebooks.sources.create | get | list`, `media.upload` (`POST /upload/v1/{parent}/sources:upload`, multipart or resumable, max 200 MB). `Source` takes **`textContent` (text/plain or text/markdown) or `webContent` (url)**; uploads take a file. Source states: PROCESSING, ACTIVE, FAILED, DELETING.

**Not offered:** a Google Drive source type (so no auto-syncing Drive sources via the API) and any delete method. Implication for a future "Create my notebook" button: Drive documents would have to be exported (PDF or Markdown) and uploaded as snapshots; re-running would add duplicates, since nothing can be deleted. The manual checklist (Add sources → Drive) stays the better path for live, auto-syncing sources unless Google adds a Drive type. Access: preview, personal accounts only (per the docs found 2026-11-20); no date for Workspace/Education.

**Test script:** `notebook-api-test/` (standalone Apps Script, personal account, linked to a personal Google Cloud project with the API enabled). `runAllTests` lists notebooks, creates a test notebook, then adds: text, a public web page, the test Doc as a PDF upload, the test Doc as Markdown text, and, with the Doc set to "anyone with the link", the Doc as a web page three ways (`/edit` link, `/export?format=txt` link, optional Publish-to-web `/pub` link); then reports each source's state. Greg asked (2026-11-22) about making Drive files public so they work as websites: fine for personal test copies; not recommended for Boise State documents (internet-readable), and web sources are snapshots anyway. `checkSourcesAgain` re-checks later. README has setup steps. Not yet run.
- 2026-11-22: Greg shared a Gemini-written how-to. Taken from it: send `x-goog-user-project` (now `GCP_PROJECT_ID` in the test), and a 404 means the account has never signed in to Gemini Notebook. Workspace accounts get 403 PERMISSION_DENIED in the preview; organizations are pointed to the separate Gemini Notebook **Enterprise** API. Not taken: its scopes (`https://googleapis.com` is not a scope; `cloud-platform` is unnecessary) and its trigger suggestions.


## 17. Review fixes (2026-12-08, branch Experimental, not yet run in Apps Script)

Four review agents (code, accessibility, security, UX) read the branch on 2026-12-07. Greg asked for fixes 1–8 of the combined list:

1. **Old text-header slots (Code.gs `processModule`).** Blueprints built before 2026-12-07 have an H4 slot for each merged "Module #.1: [Title]" row. Such a slot is now taken out of the count before slots are filled by position: deleted when it holds only placeholders (`slotHasDesignerContent_`), otherwise kept and listed in the summary. Extra slots past the pattern table are also kept, not deleted, when someone has written in them.
2. **Module deletion (Sidebar.html, Code.gs `processBlueprint`).** The module count starts at the Development tab's current count (`scanCoursePatternTools` returns `existingModules`; `countDevModules` refreshes it). A lower number asks first and names the modules. The server refuses to delete without `confirmModulesNow` equal to the current count, before anything is changed.
3. **Links on old tool lines (Code16.gs `toolRestEdit_`).** Bringing " ⏺ Link to settings tab" to "; Link to settings tab" now replaces only the separator, so a link on the words is kept (Code.gs `setNearbyTool` and the chip pass).
4. **Filled-in text headers (Code.gs `writtenTextHeaders_`).** A Heading 3 that starts with the row's "Module 3.1:" words but no longer reads "[Title]" is left as the designer wrote it and no fresh "[Title]" header is added; a leftover "[Title]" copy beside it is removed.
5. **Draft Settings Tables linking (Code12.gs).** Uses `insertTextAt_` (insertText cannot add at the very end of a line) and runs `prepareDevTabForEdit_` / `applySmartChips_` around the edits. Code10.gs `swapRange10_` got the same `insertTextAt_` fix.
6. **Repeated calendar week (Code17.gs `buildCycleInstances17`).** A second copy of a week a cycle already has is skipped before the "count restarted" test.
7. **Gemini Notebook ticks (Sidebar17.html).** Kept by link across "Check again" and remembered in the browser per project folder; a running "N of M sources ticked" count.
8. **Draft Settings Tables keyboard and screen reader (Sidebar12.html).** Ticking, typing and picking a template update the row in place (no rebuild, focus stays). Problem messages are no longer `role="alert"`; the name box gets `aria-invalid` and `aria-describedby`. Each row's checkbox and Show button name the tab. The summary is not a live region.

**Styled full report (2026-12-08, Greg: yes).** The saved "Full graphical report" (tab or Doc) now follows Greg's early StatusResultsB-style mockup: blue-bordered headline box with a 40-cell stacked stage bar and a colour key, a 3x2 grid of stage tiles, one card per module (light-blue title row; TIME ESTIMATE with a coloured within/under/over label; HANDED OFF TO THE DEV TEAM with the module's stacked bar), activities as bullets with a stage swatch, red alert box for media. Struck-through segments and swatches are a small striped PNG stored in the code (`HATCH_PNG_13`), since Docs can't pattern-fill a cell. `writeStyledReport13_` / `styledReport13_`; `writeLines13_` accepts a writer function. If styling throws, the old heading version (`reportLines13_`) is written with an italic note. UNVERIFIED: image size inside table cells, tables inside table cells, `Body.getPageWidth()` on a tab body. Plain-text reports unchanged.

**Fixes from Greg's first real run (2026-12-11).** (1) "Save as a new tab" failed: DocumentApp has no `addTab`. Now two server calls: `createReportTab13` adds the tab with the Docs API (`addDocumentTab`), then `saveStatusReport13` / `saveLines13_` write into it by id (DocumentApp only sees the new tab in a later call). Sidebars 13 and 14 handle the `{needTab, title}` reply. Renaming a replaced tab also goes through the Docs API (`renameTab13_`). (2) "Out of memory" during the check: the Docs API copy of the blueprint was downloaded up to three times per run, with every style. `docsJson11_` (Code11) downloads once per server call and keeps only tab ids, titles and bodies (field mask, full copy as fallback). Run errors now show under the Run button with a plain-language hint. Code.gs and Code16.gs (editing tools) still download the full document; not changed.

**Fixes from Greg's second report (2026-12-17).** (1) Finalized boxes misread: activity tabs say "Check when settings **below** are finalized:" (only Course Settings and the Discussion Template's reply-reminder section say "settings are finalized"), so most tabs showed no box, and the Discussion Template read its lower reply-reminder box. `FINALIZE_RE_12` now matches both wordings; the shared `finalizeBoxes12_` (Code12) returns every finalize box on a tab, taking only the first filled cell to the right of the label in the same row. The Status Check counts a tab as finalized only when all its boxes are ticked and says "1 of 2 boxes ticked" otherwise. `FINALIZE_RE_13` was removed. (2) "Out of memory" on Create report (writing the styled report into the blueprint): stage bars are now one cell per stage (at most 6) instead of 40, with the striped picture drawn to the segment's exact size at run time (`hatchPng13`, a tiny PNG writer; `HATCH_PNG_13` removed); about a quarter of the document calls in the mock. Saving to a new Google Doc no longer opens the blueprint (the report carries `docId`). A memory error on save now says an empty tab may have been left and suggests "New Google Doc" or the plain report.

Not done (not chosen yet): the rest of the review list, including Drive-wide search for look-alike files (item 9; Greg tests in a personal account for now), the time-estimate summary wording, menu and terminology clean-up, red-text contrast.


**New full report layout and replace safeguards (2026-12-18).** The saved full report now opens with a SUMMARY box built by the pure `summary13(r)`: a verdict sentence, up to four key numbers (handed off, time target, settings links, finalized tabs; only for checks that ran), a NEEDS ATTENTION list (red = problem, amber = worth a look; each names the section with details) and an ON TRACK list. Then MODULES AT A GLANCE (one row per module: handed off, stage bar, time), COURSE PROGRESS BY STAGE, BY ACTIVITY THEME, MODULE DETAILS (one table row per activity: square, title, short stage), HOME AND SYLLABUS, SETTINGS TABLE TABS, MEDIA DELIVERABLES, NOTES. Headings are all capitals (Greg). Section and module headings use Heading 2/3, whose Docs default "keep with next" stops a heading being stranded at a page bottom. All stage squares are pictures with a grey frame (`solidPng13`, `swatchBlob13_`). The plain-text export starts with the same summary. Safeguards: "Replace my last report" is unticked by default; each saved report's text fingerprint (MD5, spaces collapsed) is kept in document property `BP_STATUS_FP_13` (40 most recent), and `previewStatusReplace13` reports `edited: true/false/null`. When a report was edited by hand, the sidebar says so and makes "Add new ones instead" the main button. Reports saved before this change have no fingerprint (null) and get the ordinary warning. Checked with a DocumentApp stand-in that renders to HTML (scratchpad); not yet run in a real blueprint.

**Fix-it step (2026-12-18).** A "Fix what the check got wrong" panel sits above "Export the report" in the Status Check results. The designer can dismiss a NEEDS ATTENTION item (optional reason), change an activity's stage, mark a settings tab finalized or not, and add a note. Corrections are kept in `REPORT.fixes` ({stages: {'mi.ai': stage}, tabs: {gid: state}, dismissed: {attentionId: reason}, note}) and sent with the report. `applyFixes13` (pure) applies them on the server for `saveStatusReport13` and `statusPlainText13`: it recounts stages, module totals and themes, and lists every change in the report's Notes ("Stage changed by the designer: ..."). Dismissed items move to a DISMISSED BY THE DESIGNER list in the summary. Changed stages show "· corrected" in Module details. `fixPreview13` returns the current attention list for the panel. Attention items have stable ids (e.g. `media`, `over:Module 3`, `res:Instructor Guide`). Nothing is written to the blueprint or the settings table, nobody is notified, and the next run starts fresh. The sidebar's own results lists still show what the check read.