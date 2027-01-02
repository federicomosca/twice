# Changelog

All notable changes to TWICE, newest first. Made from `src/changelog.json` with
`npm run changelog`: change them there.

## 4.8.0 — 2027-01-02

A clearer team dashboard, with due dates and HOT projects.

- **New** Team dashboard: a menu on the left switches between Current status, HOT and Due dates. View and filters stay when the page reloads.
- **New** HOT shows the work of the HOT projects of the whole team, project by project, and you can filter it by status. Colleagues see which of the projects you share work from are HOT. Those with an older TWICE do not appear there until they update.
- **New** Due dates lists what is late, due today, in the next 7 days and later, with the name of each person. Suspended work is there too, and is never late.
- **Improved** Current status shows each Item below its Topic, and you can choose to see everyone or one person.
- **Improved** The dashboard has the same colours, priority mark and “!” for what is late as TWICE.
- **New** Office arrival prompt: in Settings you choose the days it asks, Monday to Friday at first.

## 4.7.1 — 2027-01-01

The office arrival prompt can be skipped for the day.

- **New** Office arrival prompt: Skip for today, and TWICE does not ask again until tomorrow, even if you restart it. Not now still asks at the next start.

## 4.7.0 — 2027-01-01

Topics on the team dashboard, and a report with only what you choose.

- **New** Team dashboard: each person’s section lists their Topics too. Click one to see its properties, Items and web links, and its notes if you show them with the new button on the Topic.
- **Improved** If you already use the dashboard, the Topics you share appear there with their web links. Their notes start hidden.
- **New** Export PDF on the dashboard asks which people, Topics and Items go in the report. What you leave out is not named in it.
- **Fixed** Team dashboard: the links in the panel of an Item open when you click them.
- **New** Vault settings: when you change what new records start with, on the team dashboard or for URLs, Local paths and Documents, TWICE asks whether to update those you already have too.
- **Improved** On Topics and Items, the two dashboard buttons are in one frame.
- **Improved** Once opened with this version, a vault no longer opens with an older one: update TWICE on every PC that uses it.

## 4.6.0 — 2027-01-01

One dashboard for the whole team, and an import that asks first.

- **New** Team dashboard: one page for everyone, twice-dashboard.html, with a section for each person who shares the same folder. Everyone writes only their own data and reads that of the others.
- **New** Click an Item on the dashboard to see its properties, related Items and web links. Its notes are there only if you show them, with the new button on the Item.
- **Improved** If you already use the dashboard, the web links of your shared Items now appear there too. User names, passwords and the tokens TWICE recognises are removed from the addresses.
- **New** Vault settings → Team: choose whether new Topics and Items start shared or hidden, and whether the notes of new Items are shown.
- **Improved** Export PDF on the dashboard is now a full report, with the details of every Item and the notes you show.
- **Improved** The dashboard follows your changes within 10 seconds instead of 30, and the open page reloads by itself every 30 seconds.
- **Improved** The page each person had before is removed from the shared folder: send colleagues the new one.
- **Improved** Topics and Items are no longer assigned to colleagues, and the address book is gone: everyone shares their own work.
- **New** Import: if the open vault already has data, TWICE asks whether to import into a new vault, add to this one or replace it. In the last two cases it saves a backup first.
- **Improved** Once opened with this version, a vault no longer opens with an older one: update TWICE on every PC that uses it.

## 4.5.0 — 2026-12-30

Better protection for your data.

- **Improved** Encrypted vaults: the password is now much harder to guess for whoever gets a copy of the file (Argon2id). The password stays the same: the vault is updated the first time you unlock it.
- **Improved** Once unlocked with this version, an encrypted vault no longer opens with an older one: update TWICE on every PC that uses it.
- **Improved** Backups already made keep the old protection. To replace them, change the password in Vault settings → Security and accept to delete them.
- **New** When you choose a password, a bar shows how strong it is.
- **Improved** Documents: Office files with macros, web pages, SVG drawings and other files that can contain scripts are shown in their folder instead of being opened.
- **Improved** The temporary copy of a document you open is removed after 30 minutes without changes. Save elsewhere what you want to keep.
- **Improved** Import: a vault over 256 MB is refused with a message.

## 4.4.2 — 2026-12-30

Copy and cut a whole line in the notes.

- **Improved** Notes: with nothing selected, Ctrl+C copies the line you are on and Ctrl+X cuts it. Pasted on an empty line, it keeps its checkbox, bullet or heading.

## 4.4.1 — 2026-12-30

Only one copy from before an update.

- **Improved** Vault settings → Data: the “Before the update” section is gone. When an update changes the format of the vault, TWICE still keeps a copy from before it, but only the latest one, in the app’s backups folder.

## 4.4.0 — 2026-12-30

Appointments on the Calendar.

- **New** Calendar: add an appointment with the + on a day or with “New appointment”. It has a title and a day and, if you like, times, a project, a link and notes.
- **New** An appointment can repeat: every day, Monday to Friday, every week or two, every month or year. You can change or delete one day or the whole series.
- **New** “Turn into an Item”: the appointment becomes an Item due on the same day, in the project and Topic you choose.
- **New** Today: the appointments of the next seven days, with their link to open.
- **Improved** Topics and Items are no longer created from the Calendar, only inside their project.
- **Improved** A vault opened with this version no longer opens with an older one: update TWICE on every PC that uses it. A copy of the vault is kept before the change.

## 4.3.0 — 2026-12-30

Only the essential code.

- **Improved** The code that only converted data from old versions is gone. A vault, a backup or an export saved before 4.0 no longer opens; its file is not changed.

## 4.2.2 — 2026-12-30

Clearer titles on the Today page.

- **Improved** Today: the boxes are now called “Tracked time”, “Due soon” and “HOT projects”.

## 4.2.1 — 2026-12-30

Names of your own in the Properties Editor, and a shorter Progress history.

- **Fixed** Properties Editor: a label stays as you type it. In Italian it could turn into another word, such as “Entrata”, and an emptied field filled itself again.
- **Improved** Progress history: only the days when a note or a phase changed, also in the quick search. Past days without changes are deleted when you open the Progress of a new day, also those you already have. The days a text links to stay.
- **Fixed** Moving a note to a Book also updates the links to it in the notes of Progress and in the templates of the Knowledge.

## 4.2.0 — 2026-12-30

Books in a list, every page in a Book, and calmer pages.

- **New** Books: a list, one row per Book with the number of its pages. “New book” asks for the title and the colour.
- **New** Books: the Knowledge of the projects is no longer among the Books. It has a page of its own, opened from the first row.
- **Improved** Books: there are no loose pages any more. At the first start, those you have go into a Book named “Other pages”. When you delete a Book you choose whether its pages move to another one or are deleted too.
- **Improved** A Book: each chapter is in a box of its own, with “New page” at its end.
- **Improved** Home is now called Today.
- **Improved** Portfolio: a new project or account is added from a wide button at the top of the list.
- **Improved** Time: the total is shown once, and how to group it is chosen from a menu.
- **Improved** Items, Topics and projects: dates, status, stage, timer and sorting are in lower rows, all of the same height.
- **Improved** Dark theme: a softer red for what is to do, so that what is late stands out.

## 4.1.0 — 2026-12-30

Keep what you learnt from an Item or a Topic, and search in the text of your notes.

- **New** Items and Topics: the Book button is now “Keep what you learnt”. It shows the notes, to change or leave as they are, and puts a copy in a Book or in the Knowledge. The copy and the Item or Topic link to each other.
- **New** Quick search: it also looks in the text of notes, pages of Books, Items, Topics, projects and accounts, with the words in any order. Names come first, then what you kept in Books and in the Knowledge.
- **Improved** Books: a new page is always created in a Book, and you can create the Book while you move a note or keep a text. Loose pages you already have stay where they are.
- **Improved** Topics: “Keep what you learnt” takes the place of “Add to Knowledge”. The question when you close a Topic stays.
- **Fixed** Every page opens from its top, even when the one before was scrolled down.

## 4.0.0 — 2026-12-29

Documents in files of their own, and simpler pages for Items, Topics and projects.

- **New** Documents: each one has a file of its own, encrypted, beside the vault. Saving stays quick however many you have, and one can be up to 50 MB instead of 5.
- **Improved** At the first start your vault is converted. The copy from before stays in Vault settings → Data until you delete it. Older versions cannot open a converted vault: update all your PCs.
- **Improved** Backups have the documents in a “twice-attachments” folder beside them, and copy only the new ones. Export makes one .twice file with everything.
- **New** Calendar: under the month, a bar for each Topic and Item goes from the start of the work to the due date and says how many days are left. The first due is on top.
- **New** Notes: “Move to…” makes a note a page of a Book or a piece of the Knowledge of a project, with its documents. Links to it still work when it goes into a Book.
- **New** Items: the Book button creates a reference in a Book or in the Knowledge, with a link to go back to the Item.
- **Improved** Pages of Items and Topics: type, status, stage, due date and timer on two lines, the priority beside the title, Team and Topic behind an icon.
- **Improved** Project page: URLs, Local paths and Documents come before the Topics, the notes after them.
- **Improved** “Back to” goes to the page you opened this one from. Alt+← and Alt+→ still go through the pages in the order you saw them.
- **Improved** Colours of the statuses: red to do, blue in progress, ochre suspended, white done but still to release, grey done. A small red “!” marks what is late.
- **Improved** The Topics of a project are by status, like the Items. The sidebar shows only those with something to do or to release.
- **Improved** One stage and one type of your own, named in the Properties Editor: Topics and Items follow when you rename them.
- **Improved** Italian names for what was still in English.
- **Fixed** Due date: the year no longer takes six digits.

## 3.4.0 — 2026-12-29

Home shows what to do now, the sidebar has names, and the app is much faster.

- **New** Home shows what to do now: the Item to go on from, the hours of today, what is late or due in the next seven days, and the HOT projects.
- **New** Sidebar: every page has its name under the icon.
- **Improved** Red is for what is urgent: “To do” is now neutral, and the circle of an open Item turns red when it is late.
- **Improved** Home, Calendar and Pipeline show the status of each Item with its colour, like the other lists.
- **Improved** Faster start and faster typing, above all in vaults with many Items.
- **Improved** Vault settings: URLs, Local paths and Documents are for new projects only. Those you already have stay as they are.
- **Improved** Add to Knowledge: Enter is a new line in the text.
- **Improved** The passage from MTCO, the name of the app before Twice, is gone: update to 3.3.0 first if you still use it.
- **Fixed** An encrypted vault is never saved unencrypted, not even if the data of the window is lost.
- **Fixed** Notes with an image alone on a line open and can be written in without errors.
- **Fixed** Progress: opening today’s again no longer brings back the notes and phases you removed.
- **Fixed** Calendar: the dates of Topics are hidden when the vault turns them off.
- **Fixed** Accounts: a name already in use is refused with a message.
- **Fixed** Artifact tags: renaming one to a name that exists joins the two, instead of removing it from its Items.
- **Fixed** Texts that were still in English in the Italian app.

## 3.3.0 — 2026-12-29

Books with chapters and links, and tidier project pages.

- **New** Books: a Book has its own page with a description, chapters and its pages in order, moved by dragging.
- **New** Books: a page can be linked to projects and Topics and can hold documents. Project and Topic pages list their pages in a menu, grouped by Book.
- **Improved** Vaults are converted to the names used in the app when they are opened. Version 3.2.0 and older must not open a converted vault.
- **Improved** A vault saved by a newer version is refused with a message.
- **Improved** Project page laid out like a Topic: properties together, notes at the end, buttons for URLs, Local paths and Documents.
- **Improved** Sidebar: Quick Items open and close; a project without any shows only the button to add one.
- **Improved** Documents: a warning appears only when a file is over 1 MB or too large to be imported.
- **Improved** Settings: the time before the automatic lock is chosen from a list.
- **Improved** Lower people and custom label fields, and tidier spacing.

## 3.2.0 — 2026-12-29

Safer vaults, and the whole app tidied up inside.

- **Improved** Encrypted vaults use a stronger key. Your password stays the same: the vault is updated when you unlock it.
- **Improved** Safer saving: the vault has one place on disk, readable copies left there by older versions are removed, and Twice waits for the last save before it quits, locks or updates.
- **Improved** A vault from an older version is set aside with the dated backups before it is upgraded.
- **Improved** Deleting an account keeps its projects and the links of their notes, and the message says so.
- **Improved** Calendar: an empty day says so instead of listing the whole month, and office hours also show on the days of the neighbouring months.
- **Improved** Shortcuts are off while a dialog is open.
- **Fixed** A Topic whose stage was cleared no longer takes it back from its Items when the app starts again.
- **Fixed** Notes: Back names the page it goes to.
- **Fixed** Some messages that stayed in English are now in Italian.

## 3.1.1 — 2026-12-29

Safer links and documents.

- **Improved** Links and documents open more safely. A document that can run programs is shown in its folder instead of being opened.
- **Improved** Images linked from a website no longer load in notes, so opening a note does not contact any site.
- **Improved** Item page: the related Items follow the grid of the Properties, with their menu and bin on the row you point at.
- **Fixed** A vault made before 2.0 has its Books and people from the first time it is opened, without a restart.

## 3.1.0 — 2026-12-29

Related Items you can drag from one kind to another, and tidier Topic and Item pages.

- **New** Item page: drag a related Item onto another group to change the relation.
- **Improved** Item page: the relation of a related Item is an icon with a menu, and the box has a header with its title and buttons.
- **Improved** Topic and Item pages: the tracked total and the start and end dates sit together at the top, and URLs, Local paths and Documents are buttons under the notes.
- **Improved** Item page: the status is chosen with one click.
- **Fixed** Time tracker in the sidebar: the title is in line with the time and the buttons.
- **Fixed** The small icon shows the full logo, as the large one does.

## 3.0.0 — 2026-12-28

Topic and Item pages rearranged, and new shortcuts.

- **New** New shortcuts: Alt+W Home, Alt+A Documents, Alt+F Portfolio, Alt+K Knowledge. New Topic is now Alt+T and Time is Alt+H. New account has no shortcut: set one in Settings. Shortcuts you changed yourself stay.
- **Improved** Topic and Item pages: the time tracker sits beside the Properties and its log opens in a panel on the right.
- **Improved** Topic page: the Items come right after the Properties, in a box that shows six and then scrolls, with the notes below them.
- **Improved** Item page: related Items and notes come first; the artifact and Release artifact have a box of their own.
- **New** URLs and Local paths can be turned off on a single Topic or Item, from Additional features at the top of the page.
- **Improved** In a page of Books, the Item it comes from is a button beside the Book.
- **Improved** Press Enter to flag a component to release, without reaching for the button.

## 2.9.1 — 2026-12-28

From the Knowledge, back to the project in one click.

- **New** Click the project name at the top of its Knowledge to open the project.

## 2.9.0 — 2026-12-28

A Knowledge for every project: what the software does today.

- **New** New Knowledge page for each project, one area under the other, each with its text and the Topics behind it. Open it from the project page or from Portfolio; all of them are also in Books.
- **New** When a Topic closes, Twice asks for a few lines to add to the Knowledge. You can also add them earlier, from the Topic page.
- **New** Name your own properties for a project, such as environments or contacts.
- **New** Resources gathers the URLs, local paths and documents of a project, its Topics and its Items. An address already there is pointed out, and the same file is not imported twice in a project.
- **New** Save the property names and areas of a Knowledge as a template, and start another from it. Manage templates in the vault settings.
- **New** Export the Knowledge as an OpenDocument file (.odt) for Word, LibreOffice or Google Docs, with a clickable index; resources are included only if you ask.

## 2.8.2 — 2026-12-28

Projects and Accounts are two views of one Portfolio page.

- **New** New Portfolio page with a briefcase icon: switch between Projects and Accounts at the top. It reopens on the view you used last.
- **Improved** “+ Account” sits above the list of accounts, like “+ Project”.
- **Improved** Pointing at Books no longer shows a count.

## 2.8.1 — 2026-12-28

A tidier Project page.

- **Improved** Archive is an icon button on the Project page.
- **Improved** Export Markdown is gone from the Project page.
- **Improved** The text above a list of documents is shorter and on two lines.

## 2.8.0 — 2026-12-28

A Documents page for every file of the vault, and simpler Notes.

- **New** New Documents page: every imported file in one place, with search by file or project. Open, go to where it came from, or delete.
- **New** Import files straight into Documents, with the button or by dropping them, and link them later to a project, Topic, Item or note.
- **New** Topics and Items can hold documents too. A new one starts with the choice of its Project.
- **Improved** Notes are simply notes: today’s quick note and one searchable list. The kinds, filters and “Save as Quick Note” are gone; no note is changed or deleted.
- **Improved** Any note can be copied to Books, and stays in Notes.
- **Improved** Documents takes the place of Accounts in the sidebar. Accounts is a button on the Projects page.
- **Improved** Buttons that add or create something have no border, and “+ Project” sits above the list.
- **Improved** The team dashboard page has no caption at the bottom.
- **Fixed** On screens at 100% scaling the taskbar showed a simpler logo than the current one.

## 2.7.4 — 2026-12-24

One “Back to” button everywhere, and a warning before hiding saved data.

- **Improved** Every page now has the same “Back to” button, which names the page you came from.
- **Improved** Turning off URLs, Local paths, Documents, due dates or priority now warns you when saved data would be hidden. Nothing is deleted.
- **Fixed** The team dashboard page now shows the new logo.

## 2.7.3 — 2026-12-24

A new logo that no longer looks like a euro sign.

- **Improved** The logo now opens to the top right, in the app, its icons and the installer.
- **Improved** After an update Windows reads the app icon again, so a pinned Twice should not keep the old one.

## 2.7.2 — 2026-12-24

A failed update now says so and lets you try again.

- **Fixed** A failed download during an update is retried once on its own.
- **Fixed** If the update still fails, its window stays open with the error and a Try again button.

## 2.7.1 — 2026-12-24

New icons with more contrast, and a timer you cannot mistake for Pickup.

- **Improved** New icons for the sidebar pages, its commands and the tree arrows, drawn with more contrast.
- **Improved** The timer starts with a red record button, so the play sign now means Pickup only.
- **Improved** The taskbar shows a red ring while the timer runs and an amber pause sign while it is paused.
- **Improved** The button that reopens the sidebar is quieter.
- **Improved** The time without a timer before the taskbar flashes is chosen from a list.

## 2.7.0 — 2026-12-24

Every page always on, one automatic lock for the app, and you choose your working day.

- **New** Choose how long your working day lasts, in hours and minutes: in Settings, and for a single day when Twice asks when you arrived.
- **New** Choose after how long without a timer the taskbar flashes, from 1 to 60 minutes. It was 23 minutes; now it is 30 unless you change it.
- **Improved** Every page is always on. The feature switches of each vault are gone, and pages you had turned off are back with their data.
- **Improved** Automatic lock is set once, in Settings under Security, for every encrypted vault. It starts from the strictest of your vaults.
- **Improved** The logo in the sidebar looks like the button it is.

## 2.6.2 — 2026-12-24

The logo follows the theme, and the installer has the new look.

- **Fixed** The logo inside the app has no dark tile any more: its colours follow the light or dark theme.
- **Fixed** Installing or updating puts TWICE back in the Start menu if its shortcut is missing.
- **Improved** The Windows setup wizard shows the new logo.

## 2.6.1 — 2026-12-24

A new logo and app icon.

- **Improved** TWICE has a new logo: two open arcs around a dot, in the sidebar, on the welcome page and on the app icon.

## 2.6.0 — 2026-12-24

Drag and drop, a Production column on the Pipeline, a new welcome page and help on every page.

- **New** Drag an Item onto a Topic or onto Quick Items, on the project page and in the sidebar, or onto another status on the Topic page. It stays inside its project. Inside a status, dragging sets your own order.
- **New** Pipeline has a Production column: drag a component to the next stage. Each Topic there shows how many Items are still to go, and leaves when all are done and released.
- **Fixed** Drag and drop now works in the desktop app.
- **Improved** On the project page, URLs, local paths and documents are chosen from one list, Additional features.
- **Improved** Custom stage and custom type are off by default; turn them on in the vault settings.
- **New** A welcome page on the first launch: choose English or Italian, then create your first project, look around with sample data, or import a vault.
- **New** A “?” next to the title of each page says what the page is for and how to start. A green dot marks the ones you have not opened yet.
- **Improved** The guided tour is gone: you explore the pages in the order you like, and Home lists what each one is for.
- **Improved** When you close the last “?” you had not opened yet, Twice offers to turn them all off. You can change this at any time in Settings.
- **Improved** A new vault starts empty. The sample data is there only if you ask for it.
- **Improved** With no projects yet, Pickup offers to create the first one.

## 2.5.0 — 2026-12-23

A new Time page, Books, a clearer light theme, and a fix for encrypted vaults.

- **New** Time page rebuilt around a donut chart by account, project or topic: click a slice to go down to the Items. Copy the report as text, or export it as CSV or PDF.
- **New** Learn is now Books: pages in square cards, two to a row, each Book with its own colour, sortable.
- **New** Alt+. makes a bullet list in a note.
- **Improved** Clearer light theme in sage tints, with visible borders; stronger icons and Item dots, thin scrollbars, a new topic icon.
- **Improved** HOT projects glow in two corners on Pickup and Progress.
- **Improved** A day of Progress is named after its date. Fewer captions and labels, a click on the month name picks a date, and the timer panel left the Time page: the timer stays in the sidebar.
- **Fixed** An encrypted vault no longer opens on a blank window.
- **Fixed** A pressed button no longer fades when the pointer is over it.

## 2.4.0 — 2026-12-23

A new note editor, links between your elements, Italian, and new shortcuts.

- **New** New note editor: Markdown formats as you type, nested lists, checkboxes, bold, italic, code and web links, a / menu, and brackets or quotes around a selection. Ctrl+D deletes a line, Ctrl+Shift+D clears its formatting.
- **New** Code blocks with language colouring and a copy button: type three backticks. A backslash writes a Markdown sign as it is.
- **New** Type [[ in a note to link an account, project, topic, Item, note, lesson or day of Progress. The link follows renames and is struck through when its target is deleted.
- **New** Italian: choose it in Settings and press Save.
- **New** Relate Items to each other (related, depends on, blocks), resume the last Item when a vault opens, and copy the settings of another vault into a new one.
- **Improved** New shortcuts: Alt+B goes to the timer, Alt+R renames the page, Alt+D opens Calendar, Alt+U Pickup, Alt+P Pipeline; in a note Alt+C adds, ticks and removes a checkbox. The bullet list shortcut is gone: type - and a space. Shortcuts you changed yourself stay.
- **Improved** Archive is laid out like Projects. Item, topic and project pages glow in two opposite corners.
- **Improved** Export PDF moved from the settings to the team dashboard page itself.

## 2.3.2 — 2026-12-22

Aligned columns on the Projects and Accounts pages.

- **Fixed** Project count, tracked time and HOT now line up from row to row on the Projects and Accounts pages.

## 2.3.1 — 2026-12-22

Clearer Projects and Accounts pages.

- **Improved** Projects are now grouped under their client’s name and indented, one bordered row each, with HOT and the tracked time on the right.
- **Improved** The Accounts page lists only the accounts, with the number of projects, the tracked time and the colour picker.
- **Improved** HOT now has a border around it.

## 2.3.0 — 2026-12-22

Vault lock and password change, configurable shortcuts, a narrow-window sidebar, and Tema renamed to Topic.

- **New** Lock an encrypted vault with the round button at the bottom right. In Vault settings → Security it can also lock when Windows locks, or after 1 to 60 minutes of inactivity.
- **New** Change the password of an encrypted vault from Vault settings → Security. After encrypting or changing password, TWICE offers to delete the older backups, which still open without the new password.
- **New** Keyboard shortcuts can be changed in Settings → Shortcuts. They moved there from Home; a combination already in use can be swapped.
- **New** In a narrow window the sidebar shrinks to a column of buttons, with the timer floating next to it.
- **Improved** Tema is now called Topic throughout the app. Your data does not change.
- **Improved** Vault settings are organised in Security (encryption and lock) and Data (backup, import and export). The “live copy” is now called “live backup”.
- **Improved** If the backup folder you chose does not exist, TWICE asks whether to create it.
- **Improved** Projects and Accounts are now simple lists: each client is a label on its project’s row, and each account shows its projects on one row.
- **Improved** HOT, ONLINE and OFFLINE are written out instead of drawn as icons. Priority has new, clearer marks.
- **Improved** Turning URLs or Local Paths off on a project now also hides them on its Topics and Items. Nothing is deleted.
- **Improved** Project, Topic and Item pages share the same boxed layout. People are picked from a list, and a due time is added with a clock button.
- **Fixed** Two backups made within the same minute no longer overwrite each other.
- **Fixed** Temporary copies of documents opened from the vault are removed when the vault locks or is deleted, and when TWICE starts or closes.

## 2.2.0 — 2026-12-22

PDF export of the team dashboard, Items shown there by default, and Items that inherit their Tema’s due date.

- **New** Export the team dashboard as a PDF from Vault settings → Team: it opens the print dialog, where you choose “Save as PDF”.
- **Improved** The team dashboard now shows every To do, In progress and Suspended Item by default, plus those finished in the last 7 days. Press “Hide from dashboard” on an Item or a Tema to keep it off. Existing vaults now show all their Items.
- **Improved** A new Item takes the due date of its Tema, unless you give it its own.
- **Improved** “Release” and “Hide from dashboard” are now on/off buttons without captions, instead of checkboxes.
- **Improved** Item is now written with a capital letter everywhere, like Tema.

## 2.1.0 — 2026-12-22

Safer vault files, a live copy in your backup folder, and a read-only dashboard for your team.

- **Fixed** A vault file that is locked, empty or damaged is no longer replaced by an older copy or the demo data. TWICE stops at start-up, leaves the file untouched and explains what to do.
- **Fixed** When a save fails, a banner stays on screen until your changes are saved, with Try again and Export a copy. Switching vaults is blocked meanwhile, so unsaved changes are not dropped.
- **Fixed** Importing a damaged file no longer replaces the open vault, and exporting all vaults names those it could not read.
- **New** Vault settings → Backup: “Keep a live copy” mirrors the vault file to your backup folder about 30 seconds after a change (a few minutes for large vaults). The sidebar shows the time of the last copy, and a banner tells you if it fails. Off by default.
- **New** Vault settings → Team: a small address book of colleagues. Temi and items can be assigned to one or more people.
- **New** Vault settings → Team: an optional read-only page for colleagues, written to a shared folder such as OneDrive. It lists only the items you tick as “on dashboard”, never notes, documents or hours. It is not encrypted, even if the vault is. Off by default.
- **Improved** The Inter font is now included in the app, so TWICE no longer contacts Google at start-up.
- **Improved** TWICE is now open source under the MIT license. The license and the third-party notices are installed next to the program.

## 2.0.0 — 2026-12-21

New icons, grouped Accounts and Projects, a restyled Project page, “Last page” on start and a core-only vault mode.

- **Improved** New look for icons: one outline style on a shared grid, same concepts (hammer, box, clock…). The Hot flame is larger.
- **Improved** Accounts and Projects lists are grouped by account: account cards with project chips, and projects listed under their account with Temi count and tracked time.
- **Improved** Project page restyled: Temi / open / tracked numbers on top, a soft settings strip and section titles in the account colour.
- **New** Settings → Open at start: new “Last page” option reopens the Tema, item, project or account you left (per vault); falls back to Pickup if it no longer exists.
- **Improved** Home “Features” is now “How it works”: a numbered list built from the tutorial steps, hiding disabled features. “Replay tutorial” is removed from Settings.
- **New** Vault settings → Features: “Keep core features only” removes Time, Pipeline, Calendar, Learn and Accounts from the console; SAL, Notes, Projects and Pickup fill a 2×2 grid. The individual toggles are shown blocked.
- **Improved** Custom stage and Custom type are now four toggles: Tema stage, Tema type, Item stage and Item type.
- **Improved** Vault settings sections are now Features, Project, Tema & item, Data (import/export and encryption) and Backup. Short captions added to Settings and Vault settings.

## 1.6.0 — 2026-12-21

Always-visible time tracker, cleaner sidebar, restyled settings and the TWICE rename.

- **New** Time tracker always visible: a row under the logo (a pill at the top when the sidebar is collapsed) starts a free timer without choosing an item. Pause and resume; save it on any item from the row itself or when you stop. Timers started from an item or Tema show up there too.
- **Improved** The sidebar hides finished work: a Tema whose items are all Done and Done Quick Items leave it (still reachable from the Project page, Pickup, Pipeline, Calendar and search). The Tema or item you are viewing stays until you move away.
- **Improved** A Tema with no items is shown grey, like a finished one, and stays in the sidebar.
- **New** Vault settings: Custom stage and Custom type can be switched off, hiding the free-text option on Temi and items. Values already set stay visible.
- **Improved** Settings, Vault settings and Properties are reorganised: an index on the left shows one section at a time, descriptions and captions are gone, and each page has a single Cancel / Save pair.
- **Improved** The collapse-sidebar button gets a soft glow when the sidebar is closed, and the logo button is round.
- **Improved** The app is now called TWICE everywhere: new application identifier (it.dogs.twice), file names and storage keys. Your data and preferences are migrated automatically on first start; the previous folder is left untouched as a copy. Old exports and backups can still be imported.

## 1.5.0 — 2026-12-21

Item relations, grouped time log, release component, Pickup cleanup and backups.

- **New** Relations between items: link two items of the same project as related, or as a dependency (depends on / blocks). “New related item” creates the item already linked.
- **Improved** On a Tema, the time log is grouped by item (Tema-only entries get their own group). Groups start closed, show a total, and are ordered by latest activity.
- **Improved** Flagging an item “to release” asks for the component name, stored as the item’s artifact. Pipeline shows it as a chip in place of the title. The artifact field is now always available.
- **Improved** Done items are ordered by completion time (newest first), unaffected by later changes such as a stage move. Other items are ordered by last modification.
- **Improved** Lists show a DEV / UAT badge on Done items waiting to be released. It disappears once the item is in production.
- **Improved** Pickup lists each project once: any to do or in progress item keeps it at the top (suspended-only Temi stay inside it); projects with only suspended items sit in an untitled section below.
- **Improved** “Mark as lesson” is now just the book icon (tooltip “Learnt something”), on the item page and in Notes.
- **Improved** Removed “Make it a Tema” from the item page.
- **Improved** Item lists no longer show the priority badge; priority stays a property on the item page. The badge remains on Temi (when high).
- **New** Vault settings backup: export and restore navigation toggles, stages, types, statuses, artifacts, priorities, project types and templates from Workspace settings.
- **New** Automatic backup (desktop): daily or weekly copy of the active vault at start-up and while the app is open, keeping the newest N copies in a folder you choose. Encrypted vaults stay encrypted.

## 1.4.9 — 2026-12-21

Compact promote button in Pipeline.

- **Improved** In Pipeline the promote button is now just an arrow, leaving more room for item titles. Hover it to see the next stage.

## 1.4.8 — 2026-12-21

Timer dot visible on the pinned taskbar icon.

- **Fixed** The timer dot (red when recording, orange when paused) now also shows when TWICE is pinned to the taskbar. Windows places it at the bottom right.

## 1.4.7 — 2026-12-21

Logo with a sphere and fading rings, sharper taskbar icon.

- **Improved** Logo and app icon: a sphere at the center, with rings that fade to light green and stay visible on white.
- **Fixed** The window now sets its large icon too, so the taskbar can show the current logo and the timer dot.

## 1.4.6 — 2026-12-21

New lessons directly in Learn, new logo, neon outline on Tema and Item, timer dot on the taskbar icon.

- **New** Learn: create a lesson with New lesson, or with + inside a Book.
- **Improved** New logo and app icon: a dot inside two concentric rings, on a transparent background.
- **Improved** Tema and Item pages have a thin neon outline instead of the solid colored bar.
- **Improved** While tracking time the taskbar icon shows a simple dot at the top right: red when recording, orange when paused.

## 1.4.5 — 2026-12-21

Window title bar in app colors, thin neon accents on the dark theme.

- **New** The window title bar now matches the app theme, with its own minimize, maximize and close buttons.
- **Improved** Dark theme keeps its neutral background and gains thin neon accents on the active tile, Hot projects and focused fields.

## 1.4.4 — 2026-12-21

Books in Learn, new logo, sidebar toggle next to the logo.

- **Improved** New logo and app icon: dots that slow down until one stays still.
- **New** Learn has Books: thematic groups of lessons. Create a Book, then pick it from a lesson.
- **Improved** The sidebar collapse button now sits next to the logo; when collapsed, the same button reopens it.

## 1.4.2 — 2026-12-21

Collapsible sidebar and time log, SAL Think label from vault stages, leaner code.

- **New** The sidebar can be collapsed and reopened with the tab on its edge.
- **New** The time log on Tema and Item pages can be collapsed (closed by default).
- **Fixed** The SAL Think phase is no longer hard-coded: it appears only when the vault defines a think stage and uses its label.
- **Improved** Internal cleanup: unused code removed and duplicate preference handling unified.

## 1.4.1 — 2026-12-21

Item status colors fixed, release-pending icon, no type chips in lists.

- **Fixed** Items under a Tema keep their own status color (red to do, blue in progress, orange suspended, grey done) instead of the Tema color.
- **New** Done items marked To release show a white icon until they reach production, then grey.
- **Improved** Item type chips are gone from lists; the type is shown and edited on the Item page.

## 1.4.0 — 2026-12-20

Guided tour, Pipeline for components to release, new soft look.

- **New** Guided tour on first launch: a short walk through Pickup, Pipeline, SAL, Time, Calendar, Notes and Learn on the demo vault. Replay it anytime from Settings.
- **New** Items have a To release flag. Done items marked To release show up in Pipeline, grouped by Tema, until they reach production.
- **Improved** Pipeline now lists components, not Temi: Sviluppo and Collaudo columns (plus Custom) with a one-click promote to the next stage.
- **Improved** New look: Inter font, floating sidebar with rounded tiles, soft cards and refreshed light and dark themes.
- **Fixed** Version number is consistent across the app, installer and updater.

## 1.2.3 — 2026-12-18

Link names, markdown lists on Enter, Tema status colors, in-progress first, datetime due, product name TWICE, fixed Properties columns, shared Tema/Item time log.

- **New** URLs and local paths accept a custom Name; Open still uses the URL/path.
- **Improved** Properties Editor only edits labels for the fixed stage, type, status, and priority columns. Tema and Item can use a Custom free-text stage or type; new items inherit both from the Tema. Pipeline is Sviluppo / Collaudo / Produzione plus Custom. Artifacts are vault-wide tags with autocomplete.
- **Improved** Typing - or 1. then Enter in notes creates a real list.
- **Improved** Tema icons use item status color: todo red, in progress blue, suspended orange, all done gray.
- **Improved** Item lists order in progress above to do.
- **Improved** Start and end are datetimes. Due is a date with an optional time (stored as datetime; midnight when time is off).
- **Improved** Product name is TWICE.
- **Improved** Time tracked on an Item is also on the parent Tema log, labeled with the Item title. Start on the Tema is unallocated Tema time.
- **Improved** Properties Editor can add, rename, and remove artifact tags.

## 1.2.2 — 2026-12-18

Tema and item start/end auto, due manual, Tema Properties grid.

- **Improved** Tema and item start are read-only (first time track, set once). End is read-only (item: marked Done; Tema: every child item Done). Due is a manual date; item due cannot be later than the parent Tema due.
- **Improved** Tema Properties uses the same grid as Item Properties (stage, type, priority, start / end / due).

## 1.2.1 — 2026-12-15

Project start from first time track, Tema two-date rollback, item start/end auto, type badges.

- **Improved** Project start date is the local day of the first time track on any Tema or Item in that project (set once).
- **Improved** Tema keeps the v1.1.2 editable start + due pair. Item start is read-only (first time track); end is set when marked Done.
- **Improved** Pickup and sidebar show type badges only on Temi. Item type stays in Properties. Type badges use ink, not accent green.

## 1.2.0 — 2026-12-15

Item status radios, item calendar dates, create from Calendar, type inherit on create only.

- **Improved** Item status in Properties is mutually exclusive radios (To do / In progress / Suspended / Done). Lists and Pickup keep status circles.
- **New** Items have the same start + due calendar dates as Tema, in Properties under end. Calendar shows items and Temi on those days.
- **New** After selecting a day on Calendar, add a Tema or an Item with dates prefilled from that day.
- **Improved** A typed Tema still defaults type on new items only. Changing Tema type does not rewrite existing items.

## 1.1.2 — 2026-12-15

Project expanded-Tema item order, Tema/Account extract, Pickup todo+in progress and Suspended footer.

- **Fixed** Project page expanded Tema items order by status: to do → in progress → suspended → done.
- **Improved** Extracted Tema and Account pages from App (same pattern as Project).
- **Improved** Pickup lists to-do and in-progress items; Suspended items in their own section at the bottom. Done stays off Pickup.

## 1.1.1 — 2026-12-14

Item list status order and Tema priority lists.

- **Improved** Item lists (Pickup, project, Tema page, sidebar, and others) order by status: to do → in progress → suspended → done.
- **Improved** Tema lists use the same priority ranking as items (1 before 3). Lists show the priority badge only when priority is 1; levels 2 and 3 stay on the Tema page. The top-priority section hides when the Tema has only done/suspended items and returns on to do.

## 1.1.0 — 2026-12-14

Vault settings entity tables, idle-flash toggle, per-project sections, and export encryption.

- **New** App Settings toggle for the 23-minute idle taskbar flash (no toast).
- **Improved** Vault settings entity tables: logical name (read-only) + label for type, stage, status, artifact, and priority.
- **Improved** Item statuses are exactly four (To do, In progress, Done, Suspended) — labels only, no add/delete.
- **Improved** Types are exactly four (Analysis, Bug fix, CR, Evo), shared by Tema and Item; new items inherit Tema type.
- **Improved** Priority labels (3 min → 2 → 1 max) are editable and shared by Tema and Item. Artifacts remain add/remove tags.
- **Improved** Stage label edits apply on Tema, Pipeline, and SAL radios.
- **Improved** Single-vault mode hides Manage vaults… in Vault settings. Sections have borders.
- **New** Encrypt data restored on Vault settings (per vault). App Settings Encrypt data wraps Export all vaults.
- **New** Project page toggles URLs / Local paths / Documents per project (defaults from Vault settings).
- **Improved** Vault settings: Save and Cancel per section; headings Project / Tema / Item Editor.
- **Improved** App Settings uses the same section card background as Vault settings.
- **Improved** Project page: URLs / Local paths / Documents chips on the Account/Start row.
- **Improved** Tema page priority uses the same colored badges as items.
- **Improved** Type on Tema and Item is a radio (circles, single select).
- **Improved** Vault settings: Project Settings and Tema Settings are toggles only. Label tables live on Properties Editor.
- **Improved** Properties Editor is an icon in the sidebar chrome (next to Vault settings), not a button on the Vault settings page.
- **New** App Settings toggle to open Measure Twice at Windows login (this user). Off by default.

## 1.0.6 — 2026-12-12

Batch Dec 12-h: Vault settings polish, artifact categories, project section toggles.

- **Improved** Vault settings button has a new vault icon (currentColor).
- **Improved** Tema due-dates and priority toggles show labels beside the chips.
- **New** Vault settings Project section: toggles for URLs, Local paths, and Documents.
- **Improved** Feature toggle order: Time tracking → Pipeline → Learn → Accounts → Calendar.
- **New** Artifact categories CRUD (Frontend/Backend etc.) with editable labels; artifacts assignable to a category.
- **Improved** Sidebar + Project is icon-only Plus (no Project label).
- **Improved** Project page URL Open control matches Local paths Open.

## 1.0.5 — 2026-12-12

Batch Dec 12-g: Vault rename, 3×3 core/additional Home grid, Vault settings polish.

- **Improved** Rename Workspace → Vault in UI (Vaults, Create new vault, Vault settings).
- **Improved** Home 3×3: additional Time | Pipeline | Calendar / Learn | … / Account | …; core bottom-right SAL | Notes / Projects | Pickup. No Workspace tile.
- **Improved** Vault settings: manage vaults at top; labeled feature toggles; Tema vs Item sections; labels-only config (including Item artifacts); remove empty Project section.
- **Improved** New vault dialog EN descriptions for Pipeline / Time / Learn / Account / Calendar.
- **Improved** SAL phase label THINK (all caps).

## 1.0.4 — 2026-12-12

Batch Dec 12-f: 3×3 Home grid, workspace entity config, no Templates / Mixed.

- **New** Workspace settings Project / Tema / Item entity config (stages, types, statuses, due dates, Tema priority).
- **Improved** Restore 3×3 Home shortcuts grid; disabled tiles stay visible (grey); icon size pre-2×.
- **Improved** Logo → Home; brand chrome: workspace picklist | workspace settings | app Settings.
- **Improved** Projects list Hot badge red; project tiles transparent like Account.
- **Fixed** Removed Templates page and project Type model; no Mixed Tema type.

## 1.0.3 — 2026-12-12

Batch Dec 12-e: Templates page, vertical nav rail, SAL Think, English-only UI.

- **New** Dedicated Templates page (brand button) — edit / add / delete standard and custom templates; project page picks type only.
- **New** Vertical collapsible primary-nav rail in the sidebar (real column, default open).
- **New** SAL stage Think (with DEV / UAT / in production).
- **Improved** Nav icons at 2×; Hot flame replaces project icon; box icon instead of folder.
- **Improved** English-only UI; Settings one column; Time/Account one toggle for feature + nav.
- **Improved** New-workspace dialog toggle descriptions; URL Open via desktop shell; per-vault encryption badges.

## 1.0.2 — 2026-12-12

Notes multi-filters + import, path/Tema/template polish, and Home / workspace / Settings layout.

- **New** Notes list multi-kind filters (Knowledge, Question, Quick, Daily) and local file import on notes.
- **Improved** Path Open control visibility; Tema URL spacing; discoverable New template in project and workspace settings.
- **Improved** Home core nav row; workspace create/import in settings; app Settings two-column layout; encrypt remains workspace-only.

## 1.0.1 — 2026-12-12

Post-1.0.0 UX and updater polish. Repo is public.

- **New** Projects list page as always-on core nav (IconProjects), analogous to Accounts.
- **New** Workspace settings button left of app Settings; multi-mode workspace picklist next to the logo (includes + New workspace).
- **Improved** Check for updates works on the public repo without a GitHub token.

## 1.0.0 — 2026-12-12

First stable release of Measure Twice (daily-use milestone). Ships the Dec 12-c batch on the 0.1.x trail.

- **New** First stable 1.0.0 signed Windows build.
- **New** Quick notes stored as kind quick (distinct from daily).
- **New** Office arrival prompt defaults to off (unset prefs treated as off).
- **New** Startup / default open page is a Settings picklist.
- **New** Dedicated New project page with a clear + Project entry point.
- **New** Per-workspace settings: default templates, time track on/off, accounts on/off; workspaces may have no Accounts.
- **New** Core vs additional nav (core: SAL, Pickup, Notes); additional toggles per workspace; multi-workspace picklist next to the logo.
- **New** Project template editor is discoverable in workspace settings.
- **Improved** Uploaded project documents and local paths open from the app (OS default / Explorer).
- **Fixed** Markdown export on desktop.
- **Improved** Pipeline drag-to-change-stage removed (change stage on the Tema page).

## 0.1.15 — 2026-12-12

Quick notes kind, workspace settings/nav, add-project page, open docs/paths, and Pipeline drag removed.

- **New** Quick notes stored as kind quick (distinct from daily).
- **New** Office arrival prompt defaults to off (unset prefs treated as off).
- **New** Startup / default open page is a Settings picklist.
- **New** Dedicated New project page with a clear + Project entry point.
- **New** Per-workspace settings: default templates, time track on/off, accounts on/off; workspaces may have no Accounts.
- **New** Core vs additional nav (core: SAL, Pickup, Notes); additional toggles per workspace; multi-workspace picklist next to the logo.
- **New** Project template editor is discoverable in workspace settings.
- **Improved** Uploaded project documents and local paths open from the app (OS default / Explorer).
- **Fixed** Markdown export on desktop.
- **Improved** Pipeline drag-to-change-stage removed (change stage on the Tema page).

## 0.1.14 — 2026-12-12

Settings i18n (IT default), workspace mode, project types/templates, Notes filters, and project links/import.

- **New** Settings language English | Italian (default Italian).
- **New** Workspace mode: mono (default) | multi.
- **New** Settings: disable office arrival prompt entirely; choose default open page on launch.
- **New** Settings: show/hide time-tracking UI.
- **New** Projects: optional Account; multiple URLs (+ Add) and local paths (open in Explorer); import documents into a project.
- **New** Notes filters: Knowledge, Questions, both, or neither (daily + generic only); Daily → Quick note early save.
- **New** Project types (ex CRM flag) with customizable labels + editable templates (status/type/artifact/priority).
- **Fixed** Pipeline drag of Temi between stage columns.
- **Improved** README cleanup for the current product.

## 0.1.13 — 2026-12-12

Notes question / knowledge→lesson, Think stage + Pipeline drag, tray close, idle nudge, and UX polish.

- **New** Notes can be marked as question (list filter); knowledge and question are mutually exclusive.
- **New** Knowledge notes: Mark as lesson copies into Learn and leaves Notes.
- **New** Tema stage Think (default for new Temi); Pipeline shows Think | DEV | UAT and drag between columns updates stage.
- **New** Close to system tray / background (first close asks; preference in Settings).
- **New** Idle tracking nudge: after 23 minutes with no timer, taskbar icon flashes 5 times (no toast).
- **New** Dedicated Updates page from Home; SAL history entries can be deleted.
- **Improved** Settings preference toggles are compact chips (not tiles).
- **Improved** Office arrival prompt only on weekdays (Mon–Fri); Calendar can still set weekends.
- **Improved** Sidebar Hot group: projects with open todos stay on top; Hot with zero todos sinks to the bottom.
- **Improved** Timer pause and tracking icons (orange paused / red recording).

## 0.1.12 — 2026-12-11

GitHub repo rename to measure-twice; updater endpoints and release URLs follow.

- **Improved** Auto-updater and docs point at the renamed GitHub repository (ex mtco).
- **Improved** In-app release page / updater asset URLs use the new repository.

## 0.1.11 — 2026-12-11

Workspaces page, note editor polish, timer UX, and local-time fixes.

- **New** Dedicated Workspaces page for vault create/switch/rename/delete (sidebar opens the page, not a modal).
- **New** Home shows a chronological Updates log from the in-app changelog (same source as What’s new).
- **New** Collapsible H1–H3 headers in all note editors (fold gutter).
- **New** Note task checkboxes render as interactive UI ([ ] / [x]); Alt+B inserts a real checkbox.
- **New** Export confirmation pill includes an Open link to the download path/folder.
- **New** Active timer strip on the Time page (pause/resume/stop + link to item/Tema).
- **Improved** CRM Artifact BACKEND / FRONTEND picklist groups are clearer.
- **Improved** Timer Windows taskbar overlay colors (red recording / orange paused); Alt+T opens Time.
- **Improved** Learn list is an ordered (numbered) list.
- **Improved** Pickup + New Tema aligns with Tema title indent.
- **Fixed** Workspace delete confirmation matches the name case-insensitively.
- **Fixed** Office arrival / Calendar in–out times stay on local wall-clock (not UTC).

## 0.1.10 — 2026-12-11

Measure Twice rename, Home from logo, timer pause, Pickup HOT reorder, and a large UX polish batch.

- **New** Product UI renamed to Measure Twice; logo opens Home with shortcuts and a short feature overview.
- **New** Settings Open on create (on/off) — new records open their page only when enabled.
- **New** Delete workspace requires typing the name (and password if encrypted).
- **New** CRM Artifact picklist grouped Backend/Frontend, plus App (Visual Studio).
- **Improved** UI timestamps use the local timezone in `2026 may 05` (+ time) format.
- **New** Pickup: clickable Temi, + New Tema, Alt+P opens Pickup; Hot blocks reorder ↑/↓ and sync to the sidebar.
- **New** Nav stack Alt+←/→; quick switcher Alt+E; editor Alt+B checkbox, Alt+U/O lists, Alt+↑/↓ move line.
- **New** Optional Tema type including Mixed; item/Tema Analysis type.
- **Improved** Empty Daily Notes are not persisted; Notes list Daily badge and Knowledge filter chip.
- **New** Office arrival prompt on first open of the day; Calendar in/out markers (+9h expected leave) — markers only, no auto time track.
- **New** Timer pause/resume with seconds; track on Tema; distinct Windows taskbar overlay when running vs paused.
- **Improved** Account detail project tiles transparent; Tema Suspended above Done; list priority badge only when priority=1.
- **New** Item list sort (priority/type/status/created/modified/name, asc/desc) on Tema and Project pages.
- **Improved** SAL project title hover is a subtle underline (no dark pill).

## 0.1.9 — 2026-12-05

Workspaces, Calendar, priority diamonds, What’s new, and optional vault encryption.

- **New** Post-update What’s new screen from the in-repo changelog.
- **New** Tema due dates and Calendar view (SVG Repo calendar icon).
- **New** Workspace rename/delete; sidebar Workspace as a 9th 3×3 grid button (Calendar in the grid).
- **New** Item priority levels 1|2|3 with diamond SVG icons (default 2); lists sort priority → stage → time → name.
- **New** Settings Encrypt data — local vault PBKDF2 + AES-GCM (password for unlock/export/import).
- **Improved** Item CRM Artifact is a picklist (not radio) on CRM projects.
- **Fixed** Time Month grid weekday header column alignment.
- **Improved** Top-left brand logo is decorative only (no longer navigates to Workspace).

## 0.1.8 — 2026-12-04

CRM Artifact on items; Temi with open work float to the top.

- **New** Item CRM Artifact radio (Plugin, Form, View, and related Dynamics kinds) on CRM projects.
- **Improved** Sidebar Temi under a project list those with open todos first.
- **Improved** Removed automatic lifecycle follow-up tasks when marking an item Done.

## 0.1.7 — 2026-12-04

In-app updater download fix for private GitHub Releases.

- **Fixed** Updater sends Authorization only (no Accept override) so signed installers download correctly with a PAT.

## 0.1.6 — 2026-12-04

Discreet update badge in the sidebar.

- **New** When an update is available, a download badge appears next to Settings.
- **Improved** Quiet re-check on window focus when “Check on startup” is enabled.

## 0.1.5 — 2026-12-04

Signed in-app updates from GitHub Releases.

- **New** Settings → Updates: check, download & install, optional startup check and GitHub token.
- **Improved** Archive project tiles align with Accounts / project list layout.
