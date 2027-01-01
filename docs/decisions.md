# Decisions

Decisions taken on Twake Drive (web), oldest first. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Entry format: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines/blob/main/skills/twake-decisions/SKILL.md).

Categories: UX, UI, Product, Architecture, Infra, Tech.

## 2026-11-23, [UX] The scribe writes nothing in the document without a click

- Decision: what the scribe puts in the document, an answer or a call of a capability (a slide, a chart), waits for a click of the user: Insert, Replace or Apply under an answer, the button of the card of a call (`confirm: true`).
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-23
- Why: the user sees what goes in the document, and chooses to put it there.
- Scope: desktop and mobile, the scribe of OnlyOffice in text documents, presentations and spreadsheets; the cards of twake-assistant.

## 2026-11-23, [Product] A table comes in an answer, not through a capability

- Decision: a text document gives the assistant no `insert_table` capability; the "Make a table" chip asks for an answer, whose table the assistant shows as a table, under Insert and Replace.
- Decided by: Paul Tran-Van, in a session with an agent (Claude Code), 2026-11-23
- Why: a call showed no table before it was written, the production LLM seldom called it, and once in the history it made the LLM write its next tables as text rows.
- Scope: desktop and mobile, the scribe of OnlyOffice in text documents.

## 2026-11-23, [UX] Open move destinations with one click

- Decision: clicking or tapping an eligible folder row opens it; confirmation moves into the currently open folder, not a selected row.
- Decided by: Bobpodvalnyi (product owner), [#4637](https://github.com/linagora/twake-drive/issues/4637).
- Why: use the same gesture on desktop and mobile while keeping the open destination explicit before confirmation.
- Scope: new MoveTo dialog and MOVE intent on desktop and mobile; legacy, public, and PICK flows are unchanged.

## 2026-11-23, [Architecture] Grant Drive read-only access to public link events

- Decision: The Drive webapp manifest grants whole-type `GET` access to `io.cozy.public_links.events` independently of `drive.public_link_events.enabled`, with no write access granted by this rule.
- Decided by: doubleface, [#4635](https://github.com/linagora/twake-drive/pull/4635).
- Why: The Stack statistics endpoint requires this permission to export public link reports. Disabling collection does not withdraw the permission or erase past events.
- Scope: Drive webapp manifest and public link CSV export on a compatible Stack.

## 2026-11-23, [Product] Gate expiration reports on the public link statistics flag

- Decision: Drive opts into the sharing modal's expiration report setting only when the flag `drive.public_link_events.enabled` read by Drive is strictly `true`.
- Decided by: doubleface, [#4635](https://github.com/linagora/twake-drive/pull/4635).
- Why: The report relies on public link activity collection in Stack.
- Scope: Drive web file and folder sharing, including the editor toolbar, using the sharing library's existing access rules. When `drive.new-file-viewer-ui.enabled` is off, the modal opened by cozy-viewer's toolbar, footer or sharing panel does not show the setting because cozy-viewer does not forward `enableActivityReport`.

## 2026-11-24, [Tech] Loaders use the CircularProgress of cozy-ui, with props twake-mui shares

- Decision: a loader is a `CircularProgress` from `cozy-ui/transpiled/react/CircularProgress`, never the cozy-ui `Spinner`; it only takes `size`, `color` (`primary` or `inherit`), `className`, and utility classes that twake-css also ships, so the switch to twake-mui only rewrites the import.
- Decided by: Julien Ficheux, in a session with an agent (Claude Code), 2026-11-24, [linagora/twake-drive#4449](https://github.com/linagora/twake-drive/issues/4449)
- Why: twake-mui leaves the `Spinner` out, and `sx`, inline styles or `classes` would not survive the move from MUI v4 to v9.
- Scope: desktop and mobile, every loader of Drive.

## 2026-11-24, [UI] Full-screen loaders stay at 80px

- Decision: a full-screen or full-view loader is an 80px `CircularProgress`, the size of the former `xxlarge` Spinner.
- Decided by: Julien Ficheux, in a session with an agent (Claude Code), 2026-11-24, to be confirmed by Swann Maillard (design)
- Why: keeps the layout of the loading states unchanged while the spinner icon becomes the MUI ring.
- Scope: desktop and mobile, the loaders of the viewer, OnlyOffice, Excalidraw, file history, folder customizer, icon picker, upload and public notes.

## 2026-11-25, [Product] Unreadable personal recents stay listed and open a no-access page

- Decision: a personal recent whose item the user can no longer read stays in Recents with the same look as the others, cannot be selected or acted on, and opens Drive's empty page titled "You no longer have access to this file" (or "this folder"); the stack keeps returning these recents unchanged.
- Decided by: Bobpodvalnyi (product owner) with shepilov (lead dev), [comment](https://github.com/linagora/twake-drive/issues/4598#issuecomment-7164698093) and [comment](https://github.com/linagora/twake-drive/issues/4598#issuecomment-7164966089), summed up in [#4598](https://github.com/linagora/twake-drive/issues/4598#issuecomment-7165610564).
- Why: the user once saw or edited the item, and a later "request access" page will build on this placeholder.
- Scope: desktop and mobile web, Recent view with `drive.recents.enabled`; the mobile app follows in linagora/twake-drive-mobile#655.

## 2026-11-26, [Architecture] The UPLOAD intent records where a file comes from

- Decision: the UPLOAD intent takes an optional `reference` (from a URL) or `references` (one per local file) that Drive adds to the `referenced_by` of the stored file. Only `io.cozy.mails.attachments` is accepted, with an id `<accountId>:<emailId>:<blobId>`; a reference that fails is logged and the upload still succeeds.
- Decided by: Crash-- (CTO), 2026-11-26, [Crash--/twake-mail-frontend#1203](https://github.com/Crash--/twake-mail-frontend/pull/1203)
- Why: Twake Mail shows "See in Drive" on an attachment already saved, reading the references of the attachment with a permission on that doctype only, not on the whole of `io.cozy.files`.
- Scope: the UPLOAD intent (`docs/upload-intent.md`).

## 2026-11-26, [UI] The MOVE intent takes the label of its confirmation button

- Decision: the MOVE intent takes an optional `confirmLabel`, the label of its confirmation button, translated by the caller; without it the button says "Move".
- Decided by: Crash-- (CTO), 2026-11-26
- Why: Twake Mail and Twake Calendar open the MOVE intent to organize a file they just saved, where the mockups say "Save to".
- Scope: the MOVE intent (`docs/move-intent.md`).

## 2026-11-26, [Tech] Reserve code comments for contracts and non-obvious constraints

- Decision: code comments document public APIs with JSDoc or explain constraints that good naming cannot convey; commit messages record what changed and why.
- Decided by: doubleface, in an agent session on 2026-11-26, accepting [JF-Cozy's review suggestion](https://github.com/linagora/twake-drive/pull/4505#discussion_r4677738385).
- Why: preserve context that the code cannot express without repeating the code or its history.
- Scope: Twake Drive web application code and its reviews.

## 2026-11-27, [Tech] Apply Drive-specific code review rules

- Decision: code reviews apply `REVIEW.md` alongside the applicable `twake-guidelines` skills; ordinary implementation, debugging and explanation tasks do not load `REVIEW.md`.
- Decided by: doubleface, in an agent session on 2026-11-27, accepting [JF-Cozy's review suggestion](https://github.com/linagora/twake-drive/pull/4505#discussion_r4677630993).
- Why: make Drive-specific review criteria available without duplicating shared guidelines or loading review-only rules for unrelated tasks.
- Scope: Twake Drive web code reviews.

## 2026-11-27, [Tech] Define module exports and direct imports

- Decision: Drive uses default exports for components, separate default-exported files for styled sub-components, named arrow exports for helpers and hooks, and direct imports instead of sibling-only barrels.
- Decided by: doubleface, in an agent session on 2026-11-27, accepting [JF-Cozy's review suggestion](https://github.com/linagora/twake-drive/pull/4505#pullrequestreview-6036439527).
- Why: make the Drive convention explicit so reviews do not request the opposite based on the shared guidelines.
- Scope: changed Twake Drive web code and its code reviews, not a repository-wide rewrite.

## 2026-11-27, [UX] Open PDFs for reading before editing

- Decision: opening a PDF shows the Drive viewer. Its Edit button opens OnlyOffice if PDF editing and Office writing are enabled on this device, otherwise the Drive PDF editor if enabled. Neither action is offered without write access. In a received drive this includes an accepted writable share of a subfolder containing the PDF, even when the enclosing drive is read-only; opening an editor is never used to probe for that permission.
- Decided by: project owner, 2026-11-27.
- Why: reading is the usual reason to open a PDF; an editor session should start only on request.
- Scope: desktop, phone and tablet web, including shared and public files. Touch keeps its thumbnail and download; other Office documents and the native app are unchanged.

## 2026-11-30, [Tech] Keep review-only rules in REVIEW.md

- Decision: `REVIEW.md` is the sole record of rules that only govern how reviewers assess changes or write remarks; repository decisions still go in `docs/decisions.md` even when they leave `AGENTS.md` unchanged.
- Decided by: doubleface, in an agent session on 2026-11-30, accepting the intent of [JF-Cozy's review comment](https://github.com/linagora/twake-drive/pull/4505#discussion_r4737064340).
- Why: avoid duplicating review rules without losing decisions that apply beyond the review itself.
- Scope: Twake Drive web code reviews and the repository decision log.

## 2026-11-27, [Architecture] The LOOKUP intent tells an app which files it stored

- Decision: Drive serves a `LOOKUP` intent on `io.cozy.files`, with no interface: it takes 1 to 100 references with the rules of the UPLOAD intent and answers, for each id, `{ fileId }` of a file out of the trash that references it, or `null`. Nothing else about the file is given: no name, no folder, no path, so that a caller cannot walk up the folders of a file by asking again.
- Decided by: Crash-- (CTO), 2026-11-27; reduced to the file id on 2026-11-30
- Why: Twake Mail (web and Flutter) shows "See in Drive" on an attachment already saved without calling the Stack itself nor holding a permission on its references; Drive, which reads the files anyway, leaves out a file in the trash.
- Scope: the LOOKUP intent (`docs/lookup-intent.md`); it replaces the reading of the references by the app in the UPLOAD decision of 2026-11-26.

## 2026-11-27, [Security] The LOOKUP intent is open to every app

- Decision: as every intent of Drive, `LOOKUP` answers any app, with no list of allowed origins.
- Decided by: Crash-- (CTO), 2026-11-27
- Why: an app learns about a file only if it knows the id of the item it comes from, and the answer goes to its own origin only; a list of origins would have to be kept per environment.
- Scope: the LOOKUP intent.

## 2026-12-01, [Architecture] A stale response may list a deleted version again

- Decision: deleting a version of a drive file removes it from the `old_versions` relationship in the store and nothing more; a response read before the deletion and received after it may list the version again until the file is fetched anew, and deleting a version that no longer exists is a success.
- Decided by: Erwan Guyader, in a session with an agent (Claude Code), 2026-12-01, on the reviews of [doubleface](https://github.com/linagora/twake-drive/pull/4648#discussion_r4695170299) and [OpenCode](https://github.com/linagora/twake-drive/pull/4648#issuecomment-7289103188)
- Why: it takes a request on the same file in flight through the whole deletion, guarding against it means keeping deleted versions outside the store, and a second deletion clears the row.
- Scope: desktop and mobile, the history of a file; the deletion of a version that no longer exists covers personal files too.

## 2026-12-01, [Product] List the shortcuts of received sharings only in Sharings

- Decision: My Drive, Recent, the viewers opened from them, the Move and Duplicate dialogs and the file picker do not list the `.url` shortcuts the stack creates for received sharings (`isSharingShortcut`); Sharings and its invitations keep them. Shortcuts created by the user stay listed.
- Decided by: Anton Shepilov, in an agent session on 2026-12-01, [#4674](https://github.com/linagora/twake-drive/issues/4674).
- Why: they are internal files that showed for a moment then disappeared; the document alone tells them apart, before the sharings are loaded.
- Scope: Twake Drive web; search and the trash are unchanged.

## 2026-12-01, [Tech] Test the helper that decides, not each view that calls it

- Decision: sharing and shared-drive logic is covered by tests of the helper that decides (ownership, filtering, permissions), including the recipient side; a view that only calls it has no test for that call. The "Before opening a PR" list of `AGENTS.md` says so.
- Decided by: JF-Cozy, [review comment](https://github.com/linagora/twake-drive/pull/4675#discussion_r4755832915)
- Why: the previous wording read as one test per touched file, and led to tests that only checked that a view called the filter.
- Scope: Twake Drive web code and its tests.

## 2026-12-01, [Architecture] The search asks the stack behind a flag, and falls back on the local index

- Decision: with `cozy.search.stack.enabled`, off by default, the search page asks the stack (`POST /files/search`); when the stack cannot answer, it searches the local index: a 404 stops asking the stack until the page is reloaded, any other error falls back for that search only.
- Decided by: Anton Shepilov, in an agent session on 2026-12-01, [PR](https://github.com/linagora/twake-drive/pull/4609)
- Why: an instance whose files are not indexed yet answers an empty list and not an error, so the flag stays off until its files are indexed; a 503 or a 500 can come from one failed request.
- Scope: `useSearch`, `searchFilesOnStack`; cozy-search makes the same choice with DataProxy ([cozy-libs#3253](https://github.com/linagora/cozy-libs/pull/3253)); twake-drive-mobile keeps its own local index.

## 2026-12-01, [Tech] A stack hit opens from the fields of the hit only

- Decision: Drive builds the link of a stack hit only from its fields (`type`, `name`, `mime`, `dir_id`, `driveId`, `path`): a file named `.cozy-note` opens as a note, a note of a shared drive opens without the link back to its folder, and a Nextcloud entry opens as a shortcut.
- Decided by: Anton Shepilov, in an agent session on 2026-12-01, [review](https://github.com/linagora/twake-drive/pull/4609#issuecomment-7306597375)
- Why: the hits have no `metadata`, and reading each file would cost one request per hit; only a file named `.cozy-note` that is not a note opens in the wrong app.
- Scope: `makeNormalizedStackHit`; the exact routes need new fields in the hits of cozy-stack.

## 2026-12-01, [UX] Local move destinations list folders before files

- Decision: the local destination list uses Drive’s separate folder and file queries and shows folders before disabled files in either sort direction, keeping the chosen sort within each group.
- Decided by: Bobpodvalnyi (product owner), [#4485](https://github.com/linagora/twake-drive/pull/4485).
- Why: only folders are destinations; reversing a mixed query’s sort by type would put files first.
- Scope: desktop and mobile web, browsing local folders in the Move dialog and MOVE intent.

## 2026-12-01, [UX] Shared-drive move destinations appear as pages load

- Decision: the picker sorts the shared-drive items loaded so far with folders first and continues past fully filtered pages rather than treating them as an empty folder.
- Decided by: doubleface, [#4485](https://github.com/linagora/twake-drive/pull/4485).
- Why: users can browse without waiting for every page, even though a folder from a later page can appear above files already on screen.
- Scope: desktop and mobile web, browsing shared drives in the Move dialog and MOVE intent.

## 2026-12-02, [Tech] The search view input is the SearchBar of cozy-ui, with props twake-mui shares

- Decision: the search view renders `SearchBar` from `cozy-ui/transpiled/react/SearchBar` instead of `InputGroup` and `legacy/Input`, with its own render; it only takes props twake-mui's `SearchBar` also has (`icon`, `value`, `placeholder`, `elevation`, `disabledFocus`, `componentsProps.inputBase`, `onChange`, `onSubmit`).
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-02, [PR](https://github.com/linagora/twake-drive/pull/4683)
- Why: twake-mui leaves `InputGroup` and `legacy/Input` out; `SearchBar` exists in both libraries and already draws the search input, which `TextField` does not.
- Scope: desktop and mobile, the search view of Drive.

## 2026-12-02, [Tech] Drive does not work around a cozy-ui gap that twake-mui already fixed

- Decision: when twake-mui fixes a behaviour that cozy-ui still has (the 14px text of fields on touch screens, where iOS Safari zooms into the focused field: [twake-ui `1ced110`](https://github.com/linagora/twake-ui/commit/1ced110), [twake-ui#258](https://github.com/linagora/twake-ui/pull/258)), Drive adds no override of its own; the authors of the twake-mui fix backport it to cozy-ui.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-02, [PR](https://github.com/linagora/twake-drive/pull/4683)
- Why: an override in Drive hides the gap from cozy-ui and has to be removed at the switch to twake-mui.
- Scope: desktop and mobile, every Drive screen rendered with cozy-ui.

## 2026-12-01, [Product] The OPEN intent shows a file in the Drive viewer

- Decision: Drive serves the `OPEN` intent on `io.cozy.files` again: it takes `{ id }` and shows the file in the Drive viewer, full frame, in the calling app; closing the viewer ends the intent.
- Decided by: Crash-- (CTO), 2026-12-01
- Why: Twake Mail opens an attachment saved to Drive in place, instead of a new tab of Drive.
- Scope: the OPEN intent (`docs/open-intent.md`).

## 2026-12-01, [UX] The OPEN intent keeps the user in the calling app

- Decision: in the `OPEN` intent, the viewer and the OnlyOffice editor offer "Open in a new tab", which opens the file in Drive; the editor shows no link to the rest of Drive, and leaving the sharing of the file, giving up a deleted file or destroying a file in the trash ends the intent. The editor offers no AI summary, whose paywall is a page of Drive, and a document shared from another instance opens in the viewer. The viewer keeps its share and download actions.
- Decided by: Crash-- (CTO), 2026-12-01
- Why: no link in the frame leads out of the calling app, and the user can still go to Drive on purpose. Loading the new version of a document changed elsewhere reloads the frame, which cancels the intent.
- Scope: the OPEN intent (`docs/open-intent.md`).

## 2026-12-03, [Tech] Components read the breakpoints with the useBreakpoints hook of cozy-ui

- Decision: a component reads the breakpoints with the `useBreakpoints` hook from `cozy-ui/transpiled/react/providers/Breakpoints`, never through the `withBreakpoints` HOC, so the switch to twake-mui only rewrites the import.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-03, [PR](https://github.com/linagora/twake-drive/pull/4685)
- Why: twake-mui leaves the `withBreakpoints` HOC out; `useBreakpoints` exists in both libraries.
- Scope: desktop and mobile, every Drive component that reads the breakpoints.

## 2026-12-03, [Tech] One inline style property is allowed as a last resort

- Decision: a component may set one inline `style` property when no component prop, utility class or theme value gives it (`style={{ height: '2.25rem' }}`); two properties or more go to `makeStyles` or `styled`, and raw `sx` and raw MUI stay forbidden.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-03, [PR](https://github.com/linagora/twake-drive/pull/4687), to be confirmed by doubleface
- Why: a single value missing from the design system does not justify a `makeStyles` or `styled` block.
- Scope: desktop and mobile, every Drive component.

## 2026-12-03, [Product] A move into or inside an owned shared drive never replaces a file

- Decision: every move that starts or ends in a shared drive the user owns goes through the drive route of the stack, also from one folder of the drive to another; when a name is taken, the stack renames the moved file and both stay, in the root of the drive as in its subfolders. The move dialog, drag and drop and cut and paste follow the same rule.
- Decided by: agent (session 9192153), to be confirmed by Crash-- (CTO), [#4669](https://github.com/linagora/twake-drive/pull/4669).
- Why: replacing puts in the trash a file the other members of the drive work on; drag and drop replaced it in a subfolder and failed in the root.
- Scope: Twake Drive web, the shared drives the user owns; moves between personal folders and into plain shares are unchanged.

## 2026-12-03, [UI] The removed colour utilities give way to the Grey palette

- Decision: the selected icon of the folder customizer takes `grey.300` instead of `u-bg-silver`; the external file opener takes `grey.A400` from 1024px and the paper background below, like the viewer it hosts, instead of `u-bg-charcoalGrey`.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-03, [PR](https://github.com/linagora/twake-drive/pull/4689), to be confirmed by Swann Maillard (design)
- Why: twake-css drops the non-semantic colour utilities; the Grey palette is identical in cozy-ui and twake-css, so the switch to twake-mui keeps these colours.
- Scope: desktop and mobile, the icon picker of the folder customizer and the external file opener.

## 2026-12-07, [Tech] Components read the network state with useOnline from rooks

- Decision: a component knows the browser is offline with `useOnline() === false`, `useOnline` coming from `rooks`, never with the `useBrowserOffline` hook of cozy-ui; `rooks` is a direct dependency pinned to `8.4.0`, the version cozy-ui and twake-mui depend on.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-07, [PR](https://github.com/linagora/twake-drive/pull/4694)
- Why: twake-mui leaves `useBrowserOffline` out; rooks is already a dependency of cozy-ui and of twake-mui, so no hook has to be moved into Drive.
- Scope: desktop and mobile, every Drive component that reads the network state.

## 2026-12-07, [Tech] Stylesheets keep their breakpoint mixins and read z-index from CSS variables

- Decision: Drive's `.styl` files take `small-screen`, `medium-screen` and `extra-large-screen` from `src/styles/breakpoints.styl`, owned by Drive with the same values as cozy-ui; a z-index of cozy-ui's scale is read from its CSS variable (`var(--zIndex-popover)`), never from the stylus partials of cozy-ui.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-07, [PR](https://github.com/linagora/twake-drive/pull/4696)
- Why: the switch to twake-mui removes the cozy-ui stylus path; the mixins keep the media queries readable in one place, and the CSS variables can be mapped to the twake-mui scale at the switch.
- Scope: desktop and mobile, every Drive stylesheet.

## 2026-11-30, [Architecture] Use the same PDF write check in the viewer and editors for received drives

- Decision: The viewer and both PDF editors use the same write check in a received drive. An accepted writable subfolder share can grant write access to its PDFs even when the drive is read-only. Recheck that access when sharing or the file’s location changes. For a classic shared folder, checking the shared root can only hide Edit in the viewer; it cannot grant access or change what the editor routes allow.
- Decided by: doubleface, 2026-11-30.
- Why: The viewer must not offer an edit that the editor will reject, or use a stale permission after a file moves out of a writable folder.
- Scope: the web PDF viewer and editors. The native mobile client uses a separate sharing write-access policy and PDF preview; its behavior is unchanged.

## 2026-12-04, [UX] Keep the Drive PDF editor outside the OPEN intent frame

- Decision: the embedded PDF preview offers Edit only when OnlyOffice PDF editing is available and the user can write. To use the Drive PDF editor, open the file in Drive with the existing new-tab action.
- Decided by: doubleface, 2026-12-04 ([#4667](https://github.com/linagora/twake-drive/pull/4667#discussion_r4798626370)).
- Why: the intent router supports OnlyOffice, not the Drive PDF editor. An edit action must not take the user to an empty frame.
- Scope: the web OPEN intent. The main Drive app, public shares and native mobile preview are unchanged.

## 2026-12-04, [UX] Check the target PDF for write access on a public link

- Decision: the PDF preview and both editors check the write grant on the target PDF rather than using the public page’s first rule. The viewer’s Edit action uses this check, including the Stack’s `tags` and `referenced_by` selectors on the PDF or a readable ancestor. The first rule still controls the non-PDF routes that already use it.
- Decided by: agent, pending review ([#4667](https://github.com/linagora/twake-drive/pull/4667#discussion_r4798508753)).
- Why: a public link can allow reading a folder and editing only some of its files. The same link should open the editor for those PDFs, including when resuming an edit, without treating other files as writable.
- Scope: the web PDF viewer and editors for public links. Stack authorization and native mobile behavior are unchanged.

## 2026-12-04, [UX] Open single-file shared drive PDFs from search without a parent folder

- Decision: when a Stack search hit for a shared drive PDF has no visible parent path, open the drive’s root-file viewer and omit the parent link. PDFs in folder-based drives keep their folder route.
- Decided by: agent, pending review ([#4667](https://github.com/linagora/twake-drive/pull/4667#discussion_r4798508764)).
- Why: the Stack exposes the owner’s `dir_id` even for a single-file drive, but the recipient cannot browse that folder. The visible path includes the root folder’s name for files in folder-based drives.
- Scope: web results from Stack search. The local search index and native mobile search are unchanged.

## 2026-12-07, [Tech] Resolve public PDF write access before starting OnlyOffice

- Decision: reuse a public PDF permission check for equivalent file metadata on the same public client. A rename triggers another check without interrupting editing if all other permission inputs are unchanged and the current grant does not depend on the PDF's name. Before starting OnlyOffice for a public PDF, wait for the initial check. An Edit request opens a writable session only if both the PDF grant and the Stack's editor configuration allow it.
- Decided by: agent, pending review ([#4667](https://github.com/linagora/twake-drive/pull/4667)).
- Why: the same query can deliver new copies of unchanged metadata. Treating each copy as a new file kept the permission check running and could start the editor in a temporary read-only mode. A rename should not discard the editor session when it cannot invalidate the checked grant.
- Scope: public PDF routes in web Drive. Write grants and native mobile behavior are unchanged.

## 2026-12-08, [UI] Colours twake-css does not carry give way to theme roles

- Decision: Drive reads no cozy-ui colour variable that twake-css does not carry. The dropzone teaser and the counter avatar of the folder picker take the primary colour and its contrast text (`#297EF2` becomes `#0A84FF` in light); the sharing shortcut badge, on its fixed white background, takes `grey600` and `grey300`; the hover border of the file name field takes the disabled text colour; a failed row of the upload queue takes 12% of the error colour in both themes (unchanged in light, half the former 24% in dark).
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-08, [PR](https://github.com/linagora/twake-drive/pull/4699)
- Why: the switch to twake-mui only renames the variables both libraries share; `--dodgerBlue`, `--coolGrey`, `--silver`, `--hintTextColor` and `--errorBackground` have no twake-css counterpart, and `--errorColorLight` is unreadable under white text in dark.
- Scope: desktop and mobile, the dropzone teaser, the folder picker header, the file thumbnails, the file name field and the upload queue.

## 2026-12-09, [Tech] cozy-ui shadow variables stay until the switch to twake-mui

- Decision: Drive keeps reading the cozy-ui shadow variables (`--shadowN`) until the switch to twake-mui, which renames them to `--twake-shadows-N`; they are not rewritten before with `Paper elevation` or the `u-elevation-*` classes.
- Decided by: JF-Cozy, in a session with an agent (Claude Code), 2026-12-09, [PR](https://github.com/linagora/twake-drive/pull/4704)
- Why: both libraries build the same ramp (in dark, only the 0.5px hairline differs: white 8% in twake-css, black 12% in cozy-ui), while `.u-elevation-1` renders differently in each (a fixed `0 4px 12px` shadow with a 1px border in cozy-ui, `--twake-shadows-1` in twake-css).
- Scope: desktop and mobile, every shadow Drive styles by hand.

## 2026-12-03, [Product] A deployment can replace texts of Drive

- Decision: the app, public and intents pages load `drive/i18n-overrides.js` with the `{{.I18nOverrides}}` variable of the stack, which looks for the `/<slug>/i18n-overrides.js` of the app it serves: it renders a deferred script tag whose URL carries the checksum of the file, or nothing for a context without it, and a context gives the file as a dynamic asset (`cozy-stack assets add --name /drive/i18n-overrides.js`) that sets `var I18N_OVERRIDES = { <lang>: { '<dotted key>': '<text>' } }`; Drive hands it to the `overrides` option of twake-i18n's `I18n`, or to `applyOverrides` where it builds the Polyglot instance itself, so each text replaces the text at that key of `src/locales/<lang>.json` for that language. Without it, the product texts show; `defer` keeps it from blocking the parsing of the page, and the app reads it on `DOMContentLoaded`, after it ran. Drive needs a stack that has this variable (linagora/cozy-stack#5596): an older one fails to render its pages. The name is under `/drive/`, the slug of the app, because its keys are those of Drive: the variable gives each app of the instance its own file. The product keeps one wording (« Drives d'équipe »); a customer's own wording (« Drives d'unité ») is an asset of its context, not a key of the product.
- Decided by: Benoit Tellier, 2026-12-03, for a customer that calls its teams after its units, as in Twake Calendar; the variable of the stack by Théo Poizat, in a session with an agent (Claude Code), 2026-12-10.
- Why: a customer wording changes no behaviour, and an asset of the context needs no build, no fork of the locales and no new setting per text. A stack asset is the runtime file a cozy app can load: Drive has no server of its own, the stack resolves the context of the instance and falls back on the `default` context, and the CSP already allows scripts of the instance domain. A URL written in the pages answered 404 for a context without the asset, and was asked again on every load; the variable of the stack removes both (review of #4688). A flag would carry the same data, but the stack inlines the flags in the HTML of every app (review of #4688).
- Scope: `src/targets/*/index.ejs`, `src/lib/i18nOverrides.js`, `src/lib/DriveProvider.jsx`, `src/lib/IntentProvider.jsx`, `src/targets/browser/setupAppContext.js`, `src/targets/public/index.jsx`, `src/locales/index.js`, `docs/i18n-overrides.example.js`, README; twake-i18n (linagora/cozy-libs); cozy-stack (linagora/cozy-stack#5596). Texts of the embedded libraries with their own locales (cozy-sharing, cozy-viewer, cozy-ui, the bar) are out of it.

## 2026-12-11, [UX] Inline filename editing uses native text selection

- Decision: while a file or folder name is being edited, the browser handles caret placement and text selection. The item is draggable again when editing ends.
- Decided by: Anton Shepilov, [PR #4712](https://github.com/linagora/twake-drive/pull/4712#issuecomment-7615056766).
- Why: a draggable row prevents Firefox from positioning the caret, and manually placing the caret on mouseup collapses text the user selected.
- Scope: Drive web, inline filename editing in list and grid views.

## 2026-12-11, [Tech] Load custom wording on older Stack versions

- Decision: Replaces the decision of 2026-12-03, "A deployment can replace texts of Drive", for asset loading. Drive loads the optional deferred script through `/assets/drive/i18n-overrides.js` on the instance domain.
- Decided by: agent in the Codex session of 2026-12-11, pending Drive maintainer review.
- Why: The existing asset endpoint uses the instance context and falls back to the `default` context. It lets Drive render on Stack versions that predate `I18nOverrides`. The browser revalidates the asset on each load and Drive uses its default wording when the asset returns 404.
- Scope: Drive web app, public share and intent pages. [E2E failure on Stack #5594](https://github.com/linagora/cozy-stack/actions/runs/48586166682).

## 2026-12-16, [UX] Notification preferences open under their button, full screen on mobile

- Decision: on desktop, the notification preferences open from a gear button in the toolbar of every view that renders it, also during a selection, in a surface anchored under the button, right edges aligned, with a shadow and no backdrop. On mobile, they open from the "More" menu and are full screen, without the "Done" button, as the back arrow closes them. Each change applies at once, "Done" only closes.
- Decided by: Julien Ficheux, in a session with an agent (Claude Code), 2026-12-16, [PR](https://github.com/linagora/twake-drive/pull/4732); by Bobpodvalnyi (product owner), full screen on mobile in a Figma comment on the [mockup](https://www.figma.com/design/NYgsH6s0LKkpo0aQRG9fAI/New-UI?node-id=39509-2194), and the role of "Done" in a [comment](https://github.com/linagora/twake-drive/issues/4706#issuecomment-7694122617).
- Why: the mockup draws the panel under the button with no backdrop, changes are saved automatically, and a gear in the mobile bar truncates the name of the folder.
- Scope: desktop and mobile, `src/modules/notificationPreferences`, behind `drive.sharing-activity.enabled`.

## 2026-12-17, [UX] No selection checkbox on mobile

- Decision: on mobile, the file list and the grid show no selection checkbox; a long press selects an item, then a tap adds or removes others, and a selected item keeps its selected background.
- Decided by: Julien Ficheux, in a session with an agent (Claude Code), 2026-12-17, [PR](https://github.com/linagora/twake-drive/pull/4738).
- Why: the virtualized grid already has none, and the long press covers selection on a touch screen.
- Scope: mobile, the file list and grid of `src/modules/filelist`.

## 2026-12-17, [Product] Desktop always uses the virtualized file list

- Decision: Drive has no `drive.virtualization.enabled` flag any more: desktop always renders the virtualized file list, mobile keeps the legacy one. No action a view offered on desktop disappears in the switch.
- Decided by: Zoé (product owner) and Julien Ficheux, in a session with an agent (Claude Code), 2026-12-17, [PR #4739](https://github.com/linagora/twake-drive/pull/4739).
- Why: twake-mui does not port cozy-ui's `deprecated/Table`, on which the legacy list is built, and the legacy desktop list only served the instances without the flag.
- Scope: desktop, the views of `src/modules/views` that read the flag; mobile is unchanged.

## 2026-12-10, [Product] The UPLOAD and LOOKUP intents take references of Twake Chat

- Decision: besides `io.cozy.mails.attachments`, the references of the UPLOAD and LOOKUP intents may be `io.cozy.chat.attachments`, whose id is the Matrix event id of the message that holds the attachment: `$` then URL-safe base64 (room versions 4 and later), 256 characters at most. An id with `:` or `/` (older room versions) is refused, as every id of another shape. Completes the reference decision of 2026-11-26.
- Decided by: Clément Guyon, 2026-12-10, [#4708](https://github.com/linagora/twake-drive/pull/4708)
- Why: Twake Chat saves attachments through the UPLOAD intent and shows "See in Drive" on those already saved through LOOKUP, as Twake Mail does, without calling the Stack itself. As for mail ids, the id is the capability: whoever knows an event id may add a file to its references, and LOOKUP answers the first one stored; an event id is hard to know before Chat saves the attachment, so it adds no exposure the mail type does not have.
- Scope: the UPLOAD and LOOKUP intents (`docs/upload-intent.md`, `docs/lookup-intent.md`).

## 2026-12-16, [Tech] Drive declares the props of the cozy-ui components whose declarations are unusable

- Decision: when the declarations cozy-ui ships for a component cannot be used from TypeScript, Drive declares the module in `src/declarations.d.ts`, with the props cozy-ui lists in its `propTypes` and reads in its code, limited to what the TypeScript files of Drive import. A call site gets no cast and no `@ts-expect-error` to pass a prop the component accepts.
- Decided by: agent in the Claude Code session of 2026-12-16, pending Drive maintainer review.
- Why: cozy-ui generates its declarations from JavaScript: a `forwardRef` component comes out as taking no props (`Buttons`, `ListItem`, `ActionsMenuItem`), a destructured one as requiring every prop (`Badge`, `Avatar`, `Empty`), and the MUI v4 typings behind `IconButton` do not match `@types/react` 18. A declaration in one file is removed with the import at the switch to twake-mui, which ships its own.
- Scope: Drive web, the TypeScript files that import a cozy-ui component.

## 2026-12-16, [Tech] A JavaScript component rendered from TypeScript describes its props in JSDoc

- Decision: when a TypeScript file renders a component written in JavaScript and TypeScript infers its props wrongly, the component file describes them in JSDoc: `@param` on a function component, `@typedef` and `@type` on a `forwardRef`. A prop that a caller leaves out is marked optional. The component code does not change.
- Decided by: agent in the Claude Code session of 2026-12-16, pending Drive maintainer review.
- Why: TypeScript infers every destructured prop of a JavaScript component as required, and no prop at all for a `forwardRef`. JSDoc sits next to the code it describes, becomes the prop types when the file moves to TypeScript, and leaves the built files unchanged.
- Scope: Drive web, the JavaScript components that TypeScript files import (`Filter`, `FolderViewHeader`, `AddMenuProvider`, `MoveModal` to begin with).

## 2026-12-16, [Tech] The type check is part of `yarn lint`

- Decision: `lint:js` runs `rs lint --type-check`, so `yarn lint` fails on a TypeScript error anywhere in the project of `tsconfig.json`, the E2E helpers included. `yarn typecheck` stays as the types-only run. A type error is fixed at its cause, in the type that is wrong, not silenced with `@ts-expect-error` or `any`.
- Decided by: the requester of the Claude Code session of 2026-12-16, who asked for the type check in `yarn lint`; wording by the agent, pending Drive maintainer review.
- Why: the type check was a separate script, outside `yarn lint`, and the project had 140 type errors that nothing reported. Once at zero, only a check that fails with the lint keeps it there. Measured on the same machine, `rs lint` takes about 1.8 s without the type check and 3.3 s with it.
- Scope: Drive web, `package.json` scripts and every TypeScript file under `src`, `test`, `plugins` and `e2e`.

## 2026-12-23, [UX] Open editable PDFs directly from a Drive list on opt-in

- Decision: with `drive.onlyoffice.pdf-open-directly.enabled` explicitly true, opening a PDF from a Drive list in the same tab takes the existing OnlyOffice Edit route when available. Back returns to the list. Otherwise the viewer-first rule of 2026-11-27 still applies.
- Decided by: the requester of the 2026-12-23 Drive session, pending maintainer review.
- Why: skip the manual Edit step without changing the existing editor or granting access.
- Scope: Drive web file lists, excluding public, embedded and trash views. Preview links and manual Edit are unchanged.

## 2026-12-01, [Product] Put the pointer files behind drive.docs-v2.enabled

- Decision: Drive reads the pointer files that apps declare in their manifest only with the flag `drive.docs-v2.enabled`. Without it, Drive reads no app catalog and treats a pointer as a plain file: no app link, no share through the app, no hand-over from the viewer, no creation entry.
- Decided by: Crash-- (CTO), 2026-12-01.
- Why: the Docs work ships in steps; with the flag off, Drive behaves as it did before.
- Scope: desktop and mobile web, every entry point that reads the pointers of the apps.
- Drive ignores malformed pointer declarations independently. A valid MIME still identifies the owning app for sharing when its open or create path is unusable. Navigation must stay under the configured HTTP(S) client URL, including its path prefix.
- Pointer consumers observe the same app catalogue query. A mount during a catalogue load or refresh subscribes to its result instead of starting another load; a failure is reported through the shared query state.
- Viewer arrows skip pointers even across page boundaries. Prefetch counts navigable files, while the folder query keeps its original pagination cursor.
- Creating an app document targets the displayed folder, or the Drive root when mobile Recents or Sharings has no displayed folder.
- Pointer sharing targets only the `SHARE` service of the app whose manifest declared the pointer. If that service is unavailable, Drive does not substitute another app handling the same MIME type.
- Authenticated Drive links that open a pointer hand it over to its app, including `/file/:fileId`. A viewer displaying a nested action such as sharing stays in Drive, as does the embedded OPEN intent, which must be able to answer its caller.

## 2026-12-08, [Architecture] Resolve pointer opening routes within the owning app

- Decision: for a given MIME type, keep the sharing owner selected by the 2026-12-01 pointer decision. For opening, use the first usable route declared for that MIME by that owner. If none works, keep the Drive fallback.
- Decided by: the project owner in the review of Drive #4676, 2026-12-08.
- Why: a manifest can declare creation and opening separately. A declaration without a usable opening URL must not hide a later one or transfer the document to another app.
- Scope: pointer opening from Drive links and viewers.

## 2026-12-10, [UI] A Docs document shows the Twake Docs icon

- Decision: with `drive.docs-v2.enabled`, a `.docs-note` file shows the Twake Docs icon (the icon of the `docsng` app, `public/twake-theme/docs-icon.svg` of linagora/twake-docs) instead of the La Suite Docs one, wherever Drive draws a file icon. Without the flag the icon stays the La Suite one.
- Decided by: Crash-- (CTO), 2026-12-10.
- Why: these files are documents of Twake Docs; `@linagora/twake-icons` has no Docs icon yet.
- Scope: `getMimeTypeIcon`, so the file list and grid, the action menu, the folder picker and the sharing shortcuts. The create menu already shows the icon of the app from its manifest.

## 2026-12-10, [Product] A Docs document Drive cannot open says where it opens

- Decision: with `drive.docs-v2.enabled`, a `.docs-note` file that no installed app opens never links to the `docs` app of the instance. Its link stays on the page, and opening it shows "This document opens in Twake Docs, with a Twake Workplace account." A shared link to the file alone shows the same message instead of the viewer and its download. The viewer arrows skip it.
- Decided by: agent, to be confirmed by Crash-- (CTO).
- Why: a shared link cannot read the app catalog, so Drive does not know the route of the Docs app there, and the old fallback opened `<instance>-docs`, which serves nothing, or offered the empty pointer file. Building the Docs URL without the catalog would copy the flag name and the route of the `docsng` manifest into Drive.
- Scope: `useFileLink`, `FileOpener`, `LightFileViewer`, `useBrowsableFiles`. The explicit download of a selected file is unchanged.

## 2026-12-21, [Architecture] Open protected Docs pointers by their protected identity

- Decision: with `drive.docs-v2.enabled`, an `io.cozy.files` entry with the Docs MIME type and a `pointer` field in a non-public `/folder/…` view uses the UUID in `pointer.externalId` to resolve the owning app's manifest route. If that ID is missing or invalid, or the manifest cannot supply a usable opening URL, Drive keeps the user on the current page and reports the document as unavailable. It never falls back to `metadata.externalId` or `/bridge/docs` for this entry.
- Decided by: the project owner in the local follow-up to Drive #4676, 2026-12-21.
- Why: the protected field is the source of identity for these Docs entries; reading the ordinary metadata instead could open a different document. The already-listed file and installed app catalog suffice, with no second read or copy of the value.
- Scope: opening in the personal folder UI only; files with `driveId`, public and shared views, other MIME types and entries without a protected pointer retain their existing handling. These UI conditions do not grant access or replace authorization checks.

## 2026-12-22, [Architecture] Keep protected Docs opening on the personal folder row

- Decision: superseding the scope of 2026-12-21, with `drive.docs-v2.enabled` Drive resolves a protected Docs ID only from its personal folder row. Other links and viewers report the entry as unavailable rather than opening ordinary metadata or the old bridge. Viewer hand-over still leaves nested actions and embedded OPEN in Drive.
- Decided by: the project owner in the local follow-up to Drive #4676.
- Why: a Drive route can be reached from search or a direct link as well as a folder. That route does not authorize using an ordinary ID that may identify a different document.
- Scope: no additional query or projection. With the flag off, or for entries without the protected field, the historic logic is unchanged.

## 2026-12-22, [Architecture] Disable sharing for protected Docs pointers

- Decision: with `drive.docs-v2.enabled`, Drive hides the Share action for protected Docs pointers and the direct share dialog reports unavailability instead of sharing the file or sending a legacy document ID.
- Decided by: the project owner in the local follow-up to Drive #4676.
- Why: neither the Drive file nor the ordinary metadata ID proves which Docs document can be shared or by whom.
- Scope: this does not add a SHARE contract for protected Docs. Existing file and legacy pointer sharing remain unchanged.

## 2026-12-22, [Product] Hide app document creation in shared drive folders

- Decision: do not show manifest-based pointer creation entries in shared drive folders, even when the folder is writable. Personal folder creation and existing non-pointer menu entries are unchanged.
- Decided by: the project owner in the local follow-up to Drive #4676.
- Why: the manifest creation URL does not establish that the new document and its pointer will be created on the authorized owner destination in a shared drive.

## 2026-12-22, [Architecture] Check existing sharing state before opening protected Docs

- Decision: the personal-folder row opens a protected Docs pointer only after sharing data has loaded and the existing folder cache confirms an unbroken path to the personal root. A received or unknown share in that path, a missing ancestor, or a file known as received prevents hand-over.
- Decided by: the project owner in the local follow-up to Drive #4676.
- Why: the folder URL alone does not distinguish an owned folder from a locally stored received share. No additional read or decision about access to the Docs document is introduced.

## 2026-12-22, [Architecture] Suppress the viewer sharing panel for protected Docs

- Decision: hide the sharing block of the desktop viewer information panel for protected Docs without disabling nested actions or embedded OPEN. The mobile viewer sheet does not consume the panel settings; its sharing block is deferred rather than disabling the sheet or OPEN.
- Decided by: the project owner in the local follow-up to Drive #4676.
- Why: the panel is a separate file-sharing entry point and must not bypass the protected Docs sharing decision.

## 2026-12-22, [Architecture] Keep protected Docs out of PICK link actions

- Decision: in PICK, reject public links and temporary download links for protected Docs pointers, including when a fresh selection is validated before saving link permissions or generating a link.
- Decided by: the project owner in the local follow-up to Drive #4676.
- Why: neither action acts on the protected Docs identity. The PICK document action and its read behavior are unchanged.

## 2026-12-22, [Architecture] Refuse ambiguous pointer app claims

- Decision: when multiple app slugs declare a MIME, Drive offers no manifest-based creation for that MIME and marks pointers of that MIME unavailable for open and share, with no ordinary-file or legacy route fallback. A claim still counts when its paths are unusable. Multiple routes in one app do not create ambiguity.
- Decided by: the project owner in the follow-up to Drive #4752.
- Why: the MIME alone does not establish which app owns the document. Rather than guessing from catalogue order or route availability, Drive can refuse without introducing an identity or authorization contract.
- Scope: authenticated pointer paths with `drive.docs-v2.enabled`. Direct and nested share routes do not open a share surface for ambiguous pointers. Embedded OPEN keeps the preview without Office editing for ambiguous claims or failed catalogue discovery, and replaces the desktop viewer toolbar with a close button. Desktop waits for the initial catalogue result before mounting the preview, with Close available while loading. The deferred mobile viewer sheet remains a separate limitation.

## 2026-12-23, [Architecture] Apply personal-folder protections to every Stack pointer

- Decision: with `drive.docs-v2.enabled`, any `io.cozy.files` entry with a top-level `pointer` property is protected, even if its MIME has no known app or its ID is malformed. Only an already verified personal folder row can open it, using the unique owning app's manifest and `pointer.externalId`. Docs still requires a UUID; other MIME types use Stack's nonempty, trimmed opaque ID, except `.` and `..`, which URL parsing would discard as path segments. An unusable protected entry stays unavailable and never falls back to ordinary metadata.
- Decided by: the project owner in the local adaptation of Drive #4752 to Stack #5747.
- Why: Stack selects the pointer writer by manifest MIME, including Grist, and serializes the protected identity separately from writable metadata. The unprojected folder listing and locked SDK already carry it; a cached row can retain a field omitted from a later response, so a cache hit is not proof of what that response serialized. No additional read or authorization is introduced.
- Scope: Drive's existing SHARE, PICK link, viewer and public restrictions now apply to all protected pointers. A public entry for a protected file shows unavailability before legacy Notes or OnlyOffice routing. Creation, nested actions, embedded OPEN and cozy-viewer's built-in desktop Share are unchanged, and the mobile viewer sheet remains deferred. With the flag off, or for entries without the protected property, the historic routes still apply; ordinary metadata is not a trusted identity.

## 2026-12-24, [UX] Hide inapplicable file actions for protected pointers

- Decision: with `drive.docs-v2.enabled`, hide Download, History, Details, Categorize and Duplicate to… from Drive action menus for protected pointers. A mixed selection is not downloadable, and the public folder download controls also account for protected pointers among their loaded entries.
- Decided by: the project owner in the follow-up to Drive #4752 (E7–E9).
- Why: these actions describe an ordinary Drive file, not the external document; Duplicate to… would produce an empty copy, not a duplicate document.
- Scope: UI action eligibility only. The existing select-all folder archive checks known direct entries, not unloaded pages or descendants. Ordinary file actions, existing permission checks, API behavior and viewer pagination are unchanged.

## 2026-12-24, [UX] Warn before changing shared-drive pointers

- Decision: with `drive.docs-v2.enabled`, entering rename for a protected pointer in a shared drive requires confirmation that the displayed name changes for everyone, without promising that the original application's document title changes. The existing trash confirmation warns that removing shared-drive pointers removes them for everyone, without promising deletion of the linked documents. This warning also applies to mixed selections containing a shared-drive pointer.
- Decided by: the project owner in the follow-up to Drive #4752 (E11).
- Why: a Drive pointer and its source document are distinct; changing the pointer does not establish a source-document operation or its result.
- Scope: the common rename input, including keyboard entry, and the existing trash dialog. Cancellation sends no mutation. Existing permissions, personal pointers, ordinary files and flag-off behavior are unchanged. No source-app request or permission is added.

## 2026-12-24, [UX] A click made before the app catalogue loads waits for it

- Decision: with `drive.docs-v2.enabled`, a Docs file or protected pointer clicked while the installed apps are still loading is neither opened nor reported as unavailable. It opens, or tells why it cannot, once the catalogue answers. The click is dropped if the user has moved elsewhere. Every link that goes through `openLink`, favourites included, then shows the same unavailability message as a row of the file list.
- Decided by: doubleface, [#4752](https://github.com/linagora/twake-drive/pull/4752)
- Why: before the catalogue answers, "no app opens this document" cannot be told from "not known yet", and reporting it as unavailable was wrong.
- Scope: `useFileLink`, `FileOpener`, `FileLink`, `FavoriteListItem`. A catalogue that failed to load is treated as before. A protected pointer clicked on a folder row before the sharing data has loaded waits the same way, and nothing is handed over before that data is there; if it fails to load, the click reports the entry as unavailable.

## 2026-12-11, [Tech] The tests run on jsdom 31

- Decision: the tests run on jsdom 31 through the project environment `jestHelpers/jsdomEnvironment.js`, built on `@jest/environment-jsdom-abstract`, instead of `jest-environment-jsdom`, which carries jsdom 26. The `jsdom` devDependency follows the 31 line.
- Decided by: Crash-- (CTO), 2026-12-11.
- Why: the selector engine of jsdom 26 dominated the CPU of the Testing Library queries, and jsdom 31 drops it.
- Scope: test environment, devDependencies, and the specs that relied on jsdom 26 behaviours.

## 2026-12-24, [Product] Offer Docs creation inside a shared drive

- Decision: Replaces the decision of 2026-12-22, "Hide app document creation in shared drive folders". With `drive.docs-v2.enabled`, a writable folder of a shared drive offers the creation entry of an app. Drive opens the creation URL with the host of the instance that owns the drive as `instance` and the displayed folder as `dirId`. The entry waits for the owner of the drive to be known and for a displayed folder.
- Decided by: Crash-- (CTO), in the step 5 scoping of the pointer files (linagora/cozy-stack#5750), including a drive owned by another instance than the person's.
- Why: the app writes the pointer in that folder for the person's own instance, with a fallback to its own folder when the person cannot write there. Drive only says where the document is wanted.
- Scope: flag off, Drive offers no pointer creation entries in shared drives. The other Add actions are unchanged.

## 2026-12-24, [Product] Grist pointers get their own icon, flag and app folder, and one creation entry

- Decision: Grist pointers behave as the pointers of Docs, with four changes. (1) With `drive.grist-v2.enabled`, a `.grist` file shows the Grist icon (the icon of the `gristng` manifest, already in Drive as `icon-grist.svg`; `@linagora/twake-icons` 3.5.0 has none). (2) Drive no longer offers the creation entry `CreateGristItem` behind `drive.grist.enabled`: the entry of the manifest (`CreatePointerItems`) is the only one, so `drive.grist.enabled` alone offers no creation entry. (3) Drive recognizes a folder referenced by `io.cozy.apps/<slug>` as the folder of an installed app whose manifest declares `magic_folder`, and draws it with the icon of that app; the four folders written in `magicFolders.ts` stay. (4) The pointers of the Grist MIME type are read only with `drive.grist-v2.enabled`, and every other kind of pointer stays on `drive.docs-v2.enabled`.
- Decided by: Crash-- (CTO), 2026-12-24.
- Why: the creation entry of the manifest made the legacy one a duplicate. `drive.docs-v2.enabled` covered every app, so Docs could not ship without Grist. `drive.grist-v2.enabled` follows `drive.docs-v2.enabled`. The legacy creation entry is removed, not kept behind its flag.
- Scope: with only `drive.docs-v2.enabled`, a Grist pointer with the protected `pointer` field stays unavailable and Drive reads no Grist route (no open, no creation, no icon); it never falls back to the legacy Grist opening. With both flags off, the rest of Drive behaves as before. The folder recognition needs the stack to reference the folder: [linagora/cozy-stack#5747](https://github.com/linagora/cozy-stack/commit/378fad746bdec65dcefaa8c7504b8aff603a52c0) writes `io.cozy.apps/<slug>` when it creates a pointer folder, and adds it to an existing bound folder on the next successful ensure. The reference is for display, not placement, and older folders may still lack it.

## 2026-12-25, [Product] A creation URL names the shared drive it is made in

- Decision: the creation URL of an app also gets `driveId`, the id of the shared drive of the displayed folder, and an empty value outside a shared drive.
- Decided by: Crash-- (CTO), 2026-12-25.
- Why: Grist creates a document made from a folder of a shared drive directly in the workspace of that drive, from a subfolder too; without the drive, it creates it in the person's site and its address changes when the document is moved.
- Scope: a manifest that does not use `{driveId}` sees no change.

## 2026-12-28, [UI] The badge of an app folder depends on the installed apps

- Decision: Replaces the "no icon" part of the decision of 2026-12-24, "Grist pointers get their own icon, flag and app folder, and one creation entry", for the badge of the folder. With `drive.docs-v2.enabled` or `drive.grist-v2.enabled`, the folder of an installed app gets its badge, a Grist folder with only Docs on included. With both flags off, no folder gets one. A `.grist` file and its pointer still follow `drive.grist-v2.enabled`.
- Decided by: an agent session (Claude Code), 2026-12-28, to be confirmed by Crash-- (CTO).
- Why: the badge says which app a folder belongs to and opens nothing, so it does not depend on the routes Drive is allowed to use.
- Scope: `usePointerApps` (`isUnfiltered`), `FileIconMime`.

## 2026-12-30, [UX] Offer organization drives as move destinations

- Decision: the Sharings tab of the MoveTo dialog and of the MOVE intent lists the organization drives the user is a member of, next to what is shared with them. A drive the user can only read stays listed and disabled, like a read-only received sharing. Drives the user owns stay out, as they are reachable from My Drive. The PICK picker is unchanged.
- Decided by: Crash-- (CTO), 2026-12-30, [#4792](https://github.com/linagora/twake-drive/issues/4792).
- Why: with no organization drive among the destinations, a member cannot put a file into a drive of the organization from Drive, nor move a folder of such a drive to its root (QA cases MOV-01, MOV-05, MOV-08 and INH-03).
- Scope: desktop and mobile, the MoveTo dialog and the MOVE intent; it replaces the exclusion of organization drives from the move destinations.

## 2026-12-30, [UX] Move to opens in the folder of the shared drive the files come from

- Decision: from a folder of a shared drive, the MoveTo dialog opens in that folder, under Sharings, with the breadcrumb back to the root of the drive. From My Drive it still opens in the current folder; with files from several folders, at the root of My Drive.
- Decided by: agent (session 9192153), to be confirmed by Crash-- (CTO), [#4792](https://github.com/linagora/twake-drive/issues/4792).
- Why: the folder picker before MoveTo opened in the current folder of a shared drive too; MoveTo opened at the root of My Drive, away from the drive the user works in.
- Scope: desktop and mobile, the MoveTo dialog; the MOVE intent keeps the location its caller gives.

## 2027-01-01, [Product] Offer no app document creation in a shared folder

- Decision: with `drive.docs-v2.enabled` or `drive.grist-v2.enabled`, outside a drive, Drive offers the creation entry of an app only in a folder that no sharing, link, Shared with me or No longer shared exposes, itself or through a parent, and only once the sharings are loaded. A folder received, a folder left in No longer shared, a folder the person shares, a subfolder of any of them and a folder shared by link get no entry. A folder of a drive, a drive the person owns shown in My Drive included, keeps it, as decided on 2026-12-24.
- Decided by: doubleface, 2027-01-01, [#4752](https://github.com/linagora/twake-drive/pull/4752#issuecomment-8280934272).
- Why: the stack files the pointer of such a folder in the folder of the app ([`privateFolder`](https://github.com/linagora/cozy-stack/blob/a7bd45d63547f202474ad946eb5a708883477de3/model/pointer/folder.go#L160-L201)), so the document would not be where the person asked for it.
- Scope: `CreatePointerItems`. A parent that is not in Drive's cache yet counts as unknown, and the entry shows once it is. If the sharings never load, no entry shows outside a drive. The other Add actions are unchanged.
