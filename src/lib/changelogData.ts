/** In-app release notes. Keep in sync with root CHANGELOG.md when shipping. */

export type ChangelogKind = 'feature' | 'fix' | 'improvement'

type ChangelogItem = {
  kind: ChangelogKind
  text: string
}

export type ChangelogEntry = {
  /** Semver without leading v */
  version: string
  /** ISO date (YYYY-MM-DD) when the release shipped */
  date: string
  /** Short English summary line */
  summary: string
  items: ChangelogItem[]
}

/**
 * Newest first. Entries for versions the user already saw are filtered out
 * at display time (see `notesSince`).
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '3.3.0',
    date: '2026-12-29',
    summary: 'Books with chapters and links, and tidier project pages.',
    items: [
      {
        kind: 'feature',
        text: 'Books: a Book has its own page with a description, chapters and its pages in order, moved by dragging.',
      },
      {
        kind: 'feature',
        text: 'Books: a page can be linked to projects and Topics and can hold documents. Project and Topic pages list their pages in a menu, grouped by Book.',
      },
      {
        kind: 'improvement',
        text: 'Vaults are converted to the names used in the app when they are opened. Version 3.2.0 and older must not open a converted vault.',
      },
      {
        kind: 'improvement',
        text: 'A vault saved by a newer version is refused with a message.',
      },
      {
        kind: 'improvement',
        text: 'Project page laid out like a Topic: properties together, notes at the end, buttons for URLs, Local paths and Documents.',
      },
      {
        kind: 'improvement',
        text: 'Sidebar: Quick Items open and close; a project without any shows only the button to add one.',
      },
      {
        kind: 'improvement',
        text: 'Documents: a warning appears only when a file is over 1 MB or too large to be imported.',
      },
      {
        kind: 'improvement',
        text: 'Settings: the time before the automatic lock is chosen from a list.',
      },
      {
        kind: 'improvement',
        text: 'Lower people and custom label fields, and tidier spacing.',
      },
    ],
  },
  {
    version: '3.2.0',
    date: '2026-12-29',
    summary: 'Safer vaults, and the whole app tidied up inside.',
    items: [
      {
        kind: 'improvement',
        text: 'Encrypted vaults use a stronger key. Your password stays the same: the vault is updated when you unlock it.',
      },
      {
        kind: 'improvement',
        text: 'Safer saving: the vault has one place on disk, readable copies left there by older versions are removed, and Twice waits for the last save before it quits, locks or updates.',
      },
      {
        kind: 'improvement',
        text: 'A vault from an older version is set aside with the dated backups before it is upgraded.',
      },
      {
        kind: 'improvement',
        text: 'Deleting an account keeps its projects and the links of their notes, and the message says so.',
      },
      {
        kind: 'improvement',
        text: 'Calendar: an empty day says so instead of listing the whole month, and office hours also show on the days of the neighbouring months.',
      },
      {
        kind: 'improvement',
        text: 'Shortcuts are off while a dialog is open.',
      },
      {
        kind: 'fix',
        text: 'A Topic whose stage was cleared no longer takes it back from its Items when the app starts again.',
      },
      {
        kind: 'fix',
        text: 'Notes: Back names the page it goes to.',
      },
      {
        kind: 'fix',
        text: 'Some messages that stayed in English are now in Italian.',
      },
    ],
  },
  {
    version: '3.1.1',
    date: '2026-12-29',
    summary: 'Safer links and documents.',
    items: [
      {
        kind: 'improvement',
        text: 'Links and documents open more safely. A document that can run programs is shown in its folder instead of being opened.',
      },
      {
        kind: 'improvement',
        text: 'Images linked from a website no longer load in notes, so opening a note does not contact any site.',
      },
      {
        kind: 'improvement',
        text: 'Item page: the related Items follow the grid of the Properties, with their menu and bin on the row you point at.',
      },
      {
        kind: 'fix',
        text: 'A vault made before 2.0 has its Books and people from the first time it is opened, without a restart.',
      },
    ],
  },
  {
    version: '3.1.0',
    date: '2026-12-29',
    summary: 'Related Items you can drag from one kind to another, and tidier Topic and Item pages.',
    items: [
      {
        kind: 'feature',
        text: 'Item page: drag a related Item onto another group to change the relation.',
      },
      {
        kind: 'improvement',
        text: 'Item page: the relation of a related Item is an icon with a menu, and the box has a header with its title and buttons.',
      },
      {
        kind: 'improvement',
        text: 'Topic and Item pages: the tracked total and the start and end dates sit together at the top, and URLs, Local paths and Documents are buttons under the notes.',
      },
      {
        kind: 'improvement',
        text: 'Item page: the status is chosen with one click.',
      },
      {
        kind: 'fix',
        text: 'Time tracker in the sidebar: the title is in line with the time and the buttons.',
      },
      {
        kind: 'fix',
        text: 'The small icon shows the full logo, as the large one does.',
      },
    ],
  },
  {
    version: '3.0.0',
    date: '2026-12-28',
    summary: 'Topic and Item pages rearranged, and new shortcuts.',
    items: [
      {
        kind: 'feature',
        text: 'New shortcuts: Alt+W Home, Alt+A Documents, Alt+F Portfolio, Alt+K Knowledge. New Topic is now Alt+T and Time is Alt+H. New account has no shortcut: set one in Settings. Shortcuts you changed yourself stay.',
      },
      {
        kind: 'improvement',
        text: 'Topic and Item pages: the time tracker sits beside the Properties and its log opens in a panel on the right.',
      },
      {
        kind: 'improvement',
        text: 'Topic page: the Items come right after the Properties, in a box that shows six and then scrolls, with the notes below them.',
      },
      {
        kind: 'improvement',
        text: 'Item page: related Items and notes come first; the artifact and Release artifact have a box of their own.',
      },
      {
        kind: 'feature',
        text: 'URLs and Local paths can be turned off on a single Topic or Item, from Additional features at the top of the page.',
      },
      {
        kind: 'improvement',
        text: 'In a page of Books, the Item it comes from is a button beside the Book.',
      },
      {
        kind: 'improvement',
        text: 'Press Enter to flag a component to release, without reaching for the button.',
      },
    ],
  },
  {
    version: '2.9.1',
    date: '2026-12-28',
    summary: 'From the Knowledge, back to the project in one click.',
    items: [
      {
        kind: 'feature',
        text: 'Click the project name at the top of its Knowledge to open the project.',
      },
    ],
  },
  {
    version: '2.9.0',
    date: '2026-12-28',
    summary: 'A Knowledge for every project: what the software does today.',
    items: [
      {
        kind: 'feature',
        text: 'New Knowledge page for each project, one area under the other, each with its text and the Topics behind it. Open it from the project page or from Portfolio; all of them are also in Books.',
      },
      {
        kind: 'feature',
        text: 'When a Topic closes, Twice asks for a few lines to add to the Knowledge. You can also add them earlier, from the Topic page.',
      },
      {
        kind: 'feature',
        text: 'Name your own properties for a project, such as environments or contacts.',
      },
      {
        kind: 'feature',
        text: 'Resources gathers the URLs, local paths and documents of a project, its Topics and its Items. An address already there is pointed out, and the same file is not imported twice in a project.',
      },
      {
        kind: 'feature',
        text: 'Save the property names and areas of a Knowledge as a template, and start another from it. Manage templates in the vault settings.',
      },
      {
        kind: 'feature',
        text: 'Export the Knowledge as an OpenDocument file (.odt) for Word, LibreOffice or Google Docs, with a clickable index; resources are included only if you ask.',
      },
    ],
  },
  {
    version: '2.8.2',
    date: '2026-12-28',
    summary: 'Projects and Accounts are two views of one Portfolio page.',
    items: [
      {
        kind: 'feature',
        text: 'New Portfolio page with a briefcase icon: switch between Projects and Accounts at the top. It reopens on the view you used last.',
      },
      {
        kind: 'improvement',
        text: '“+ Account” sits above the list of accounts, like “+ Project”.',
      },
      {
        kind: 'improvement',
        text: 'Pointing at Books no longer shows a count.',
      },
    ],
  },
  {
    version: '2.8.1',
    date: '2026-12-28',
    summary: 'A tidier Project page.',
    items: [
      {
        kind: 'improvement',
        text: 'Archive is an icon button on the Project page.',
      },
      {
        kind: 'improvement',
        text: 'Export Markdown is gone from the Project page.',
      },
      {
        kind: 'improvement',
        text: 'The text above a list of documents is shorter and on two lines.',
      },
    ],
  },
  {
    version: '2.8.0',
    date: '2026-12-28',
    summary: 'A Documents page for every file of the vault, and simpler Notes.',
    items: [
      {
        kind: 'feature',
        text: 'New Documents page: every imported file in one place, with search by file or project. Open, go to where it came from, or delete.',
      },
      {
        kind: 'feature',
        text: 'Import files straight into Documents, with the button or by dropping them, and link them later to a project, Topic, Item or note.',
      },
      {
        kind: 'feature',
        text: 'Topics and Items can hold documents too. A new one starts with the choice of its Project.',
      },
      {
        kind: 'improvement',
        text: 'Notes are simply notes: today’s quick note and one searchable list. The kinds, filters and “Save as Quick Note” are gone; no note is changed or deleted.',
      },
      {
        kind: 'improvement',
        text: 'Any note can be copied to Books, and stays in Notes.',
      },
      {
        kind: 'improvement',
        text: 'Documents takes the place of Accounts in the sidebar. Accounts is a button on the Projects page.',
      },
      {
        kind: 'improvement',
        text: 'Buttons that add or create something have no border, and “+ Project” sits above the list.',
      },
      {
        kind: 'improvement',
        text: 'The team dashboard page has no caption at the bottom.',
      },
      {
        kind: 'fix',
        text: 'On screens at 100% scaling the taskbar showed a simpler logo than the current one.',
      },
    ],
  },
  {
    version: '2.7.4',
    date: '2026-12-24',
    summary: 'One “Back to” button everywhere, and a warning before hiding saved data.',
    items: [
      {
        kind: 'improvement',
        text: 'Every page now has the same “Back to” button, which names the page you came from.',
      },
      {
        kind: 'improvement',
        text: 'Turning off URLs, Local paths, Documents, due dates or priority now warns you when saved data would be hidden. Nothing is deleted.',
      },
      {
        kind: 'fix',
        text: 'The team dashboard page now shows the new logo.',
      },
    ],
  },
  {
    version: '2.7.3',
    date: '2026-12-24',
    summary: 'A new logo that no longer looks like a euro sign.',
    items: [
      {
        kind: 'improvement',
        text: 'The logo now opens to the top right, in the app, its icons and the installer.',
      },
      {
        kind: 'improvement',
        text: 'After an update Windows reads the app icon again, so a pinned Twice should not keep the old one.',
      },
    ],
  },
  {
    version: '2.7.2',
    date: '2026-12-24',
    summary: 'A failed update now says so and lets you try again.',
    items: [
      {
        kind: 'fix',
        text: 'A failed download during an update is retried once on its own.',
      },
      {
        kind: 'fix',
        text: 'If the update still fails, its window stays open with the error and a Try again button.',
      },
    ],
  },
  {
    version: '2.7.1',
    date: '2026-12-24',
    summary: 'New icons with more contrast, and a timer you cannot mistake for Pickup.',
    items: [
      {
        kind: 'improvement',
        text: 'New icons for the sidebar pages, its commands and the tree arrows, drawn with more contrast.',
      },
      {
        kind: 'improvement',
        text: 'The timer starts with a red record button, so the play sign now means Pickup only.',
      },
      {
        kind: 'improvement',
        text: 'The taskbar shows a red ring while the timer runs and an amber pause sign while it is paused.',
      },
      {
        kind: 'improvement',
        text: 'The button that reopens the sidebar is quieter.',
      },
      {
        kind: 'improvement',
        text: 'The time without a timer before the taskbar flashes is chosen from a list.',
      },
    ],
  },
  {
    version: '2.7.0',
    date: '2026-12-24',
    summary: 'Every page always on, one automatic lock for the app, and you choose your working day.',
    items: [
      {
        kind: 'feature',
        text: 'Choose how long your working day lasts, in hours and minutes: in Settings, and for a single day when Twice asks when you arrived.',
      },
      {
        kind: 'feature',
        text: 'Choose after how long without a timer the taskbar flashes, from 1 to 60 minutes. It was 23 minutes; now it is 30 unless you change it.',
      },
      {
        kind: 'improvement',
        text: 'Every page is always on. The feature switches of each vault are gone, and pages you had turned off are back with their data.',
      },
      {
        kind: 'improvement',
        text: 'Automatic lock is set once, in Settings under Security, for every encrypted vault. It starts from the strictest of your vaults.',
      },
      {
        kind: 'improvement',
        text: 'The logo in the sidebar looks like the button it is.',
      },
    ],
  },
  {
    version: '2.6.2',
    date: '2026-12-24',
    summary: 'The logo follows the theme, and the installer has the new look.',
    items: [
      {
        kind: 'fix',
        text: 'The logo inside the app has no dark tile any more: its colours follow the light or dark theme.',
      },
      {
        kind: 'fix',
        text: 'Installing or updating puts TWICE back in the Start menu if its shortcut is missing.',
      },
      {
        kind: 'improvement',
        text: 'The Windows setup wizard shows the new logo.',
      },
    ],
  },
  {
    version: '2.6.1',
    date: '2026-12-24',
    summary: 'A new logo and app icon.',
    items: [
      {
        kind: 'improvement',
        text: 'TWICE has a new logo: two open arcs around a dot, in the sidebar, on the welcome page and on the app icon.',
      },
    ],
  },
  {
    version: '2.6.0',
    date: '2026-12-24',
    summary: 'Drag and drop, a Production column on the Pipeline, a new welcome page and help on every page.',
    items: [
      {
        kind: 'feature',
        text: 'Drag an Item onto a Topic or onto Quick Items, on the project page and in the sidebar, or onto another status on the Topic page. It stays inside its project. Inside a status, dragging sets your own order.',
      },
      {
        kind: 'feature',
        text: 'Pipeline has a Production column: drag a component to the next stage. Each Topic there shows how many Items are still to go, and leaves when all are done and released.',
      },
      {
        kind: 'fix',
        text: 'Drag and drop now works in the desktop app.',
      },
      {
        kind: 'improvement',
        text: 'On the project page, URLs, local paths and documents are chosen from one list, Additional features.',
      },
      {
        kind: 'improvement',
        text: 'Custom stage and custom type are off by default; turn them on in the vault settings.',
      },
      {
        kind: 'feature',
        text: 'A welcome page on the first launch: choose English or Italian, then create your first project, look around with sample data, or import a vault.',
      },
      {
        kind: 'feature',
        text: 'A “?” next to the title of each page says what the page is for and how to start. A green dot marks the ones you have not opened yet.',
      },
      {
        kind: 'improvement',
        text: 'The guided tour is gone: you explore the pages in the order you like, and Home lists what each one is for.',
      },
      {
        kind: 'improvement',
        text: 'When you close the last “?” you had not opened yet, Twice offers to turn them all off. You can change this at any time in Settings.',
      },
      {
        kind: 'improvement',
        text: 'A new vault starts empty. The sample data is there only if you ask for it.',
      },
      {
        kind: 'improvement',
        text: 'With no projects yet, Pickup offers to create the first one.',
      },
    ],
  },
  {
    version: '2.5.0',
    date: '2026-12-23',
    summary: 'A new Time page, Books, a clearer light theme, and a fix for encrypted vaults.',
    items: [
      {
        kind: 'feature',
        text: 'Time page rebuilt around a donut chart by account, project or topic: click a slice to go down to the Items. Copy the report as text, or export it as CSV or PDF.',
      },
      {
        kind: 'feature',
        text: 'Learn is now Books: pages in square cards, two to a row, each Book with its own colour, sortable.',
      },
      {
        kind: 'feature',
        text: 'Alt+. makes a bullet list in a note.',
      },
      {
        kind: 'improvement',
        text: 'Clearer light theme in sage tints, with visible borders; stronger icons and Item dots, thin scrollbars, a new topic icon.',
      },
      {
        kind: 'improvement',
        text: 'HOT projects glow in two corners on Pickup and Progress.',
      },
      {
        kind: 'improvement',
        text: 'A day of Progress is named after its date. Fewer captions and labels, a click on the month name picks a date, and the timer panel left the Time page: the timer stays in the sidebar.',
      },
      {
        kind: 'fix',
        text: 'An encrypted vault no longer opens on a blank window.',
      },
      {
        kind: 'fix',
        text: 'A pressed button no longer fades when the pointer is over it.',
      },
    ],
  },
  {
    version: '2.4.0',
    date: '2026-12-23',
    summary: 'A new note editor, links between your elements, Italian, and new shortcuts.',
    items: [
      {
        kind: 'feature',
        text: 'New note editor: Markdown formats as you type, nested lists, checkboxes, bold, italic, code and web links, a / menu, and brackets or quotes around a selection. Ctrl+D deletes a line, Ctrl+Shift+D clears its formatting.',
      },
      {
        kind: 'feature',
        text: 'Code blocks with language colouring and a copy button: type three backticks. A backslash writes a Markdown sign as it is.',
      },
      {
        kind: 'feature',
        text: 'Type [[ in a note to link an account, project, topic, Item, note, lesson or day of Progress. The link follows renames and is struck through when its target is deleted.',
      },
      {
        kind: 'feature',
        text: 'Italian: choose it in Settings and press Save.',
      },
      {
        kind: 'feature',
        text: 'Relate Items to each other (related, depends on, blocks), resume the last Item when a vault opens, and copy the settings of another vault into a new one.',
      },
      {
        kind: 'improvement',
        text: 'New shortcuts: Alt+B goes to the timer, Alt+R renames the page, Alt+D opens Calendar, Alt+U Pickup, Alt+P Pipeline; in a note Alt+C adds, ticks and removes a checkbox. The bullet list shortcut is gone: type - and a space. Shortcuts you changed yourself stay.',
      },
      {
        kind: 'improvement',
        text: 'Archive is laid out like Projects. Item, topic and project pages glow in two opposite corners.',
      },
      {
        kind: 'improvement',
        text: 'Export PDF moved from the settings to the team dashboard page itself.',
      },
    ],
  },
  {
    version: '2.3.2',
    date: '2026-12-22',
    summary: 'Aligned columns on the Projects and Accounts pages.',
    items: [
      {
        kind: 'fix',
        text: 'Project count, tracked time and HOT now line up from row to row on the Projects and Accounts pages.',
      },
    ],
  },
  {
    version: '2.3.1',
    date: '2026-12-22',
    summary: 'Clearer Projects and Accounts pages.',
    items: [
      {
        kind: 'improvement',
        text: 'Projects are now grouped under their client’s name and indented, one bordered row each, with HOT and the tracked time on the right.',
      },
      {
        kind: 'improvement',
        text: 'The Accounts page lists only the accounts, with the number of projects, the tracked time and the colour picker.',
      },
      {
        kind: 'improvement',
        text: 'HOT now has a border around it.',
      },
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-22',
    summary: 'Vault lock and password change, configurable shortcuts, a narrow-window sidebar, and Tema renamed to Topic.',
    items: [
      {
        kind: 'feature',
        text: 'Lock an encrypted vault with the round button at the bottom right. In Vault settings → Security it can also lock when Windows locks, or after 1 to 60 minutes of inactivity.',
      },
      {
        kind: 'feature',
        text: 'Change the password of an encrypted vault from Vault settings → Security. After encrypting or changing password, TWICE offers to delete the older backups, which still open without the new password.',
      },
      {
        kind: 'feature',
        text: 'Keyboard shortcuts can be changed in Settings → Shortcuts. They moved there from Home; a combination already in use can be swapped.',
      },
      {
        kind: 'feature',
        text: 'In a narrow window the sidebar shrinks to a column of buttons, with the timer floating next to it.',
      },
      {
        kind: 'improvement',
        text: 'Tema is now called Topic throughout the app. Your data does not change.',
      },
      {
        kind: 'improvement',
        text: 'Vault settings are organised in Security (encryption and lock) and Data (backup, import and export). The “live copy” is now called “live backup”.',
      },
      {
        kind: 'improvement',
        text: 'If the backup folder you chose does not exist, TWICE asks whether to create it.',
      },
      {
        kind: 'improvement',
        text: 'Projects and Accounts are now simple lists: each client is a label on its project’s row, and each account shows its projects on one row.',
      },
      {
        kind: 'improvement',
        text: 'HOT, ONLINE and OFFLINE are written out instead of drawn as icons. Priority has new, clearer marks.',
      },
      {
        kind: 'improvement',
        text: 'Turning URLs or Local Paths off on a project now also hides them on its Topics and Items. Nothing is deleted.',
      },
      {
        kind: 'improvement',
        text: 'Project, Topic and Item pages share the same boxed layout. People are picked from a list, and a due time is added with a clock button.',
      },
      {
        kind: 'fix',
        text: 'Two backups made within the same minute no longer overwrite each other.',
      },
      {
        kind: 'fix',
        text: 'Temporary copies of documents opened from the vault are removed when the vault locks or is deleted, and when TWICE starts or closes.',
      },
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-22',
    summary: 'PDF export of the team dashboard, Items shown there by default, and Items that inherit their Tema’s due date.',
    items: [
      {
        kind: 'feature',
        text: 'Export the team dashboard as a PDF from Vault settings → Team: it opens the print dialog, where you choose “Save as PDF”.',
      },
      {
        kind: 'improvement',
        text: 'The team dashboard now shows every To do, In progress and Suspended Item by default, plus those finished in the last 7 days. Press “Hide from dashboard” on an Item or a Tema to keep it off. Existing vaults now show all their Items.',
      },
      {
        kind: 'improvement',
        text: 'A new Item takes the due date of its Tema, unless you give it its own.',
      },
      {
        kind: 'improvement',
        text: '“Release” and “Hide from dashboard” are now on/off buttons without captions, instead of checkboxes.',
      },
      {
        kind: 'improvement',
        text: 'Item is now written with a capital letter everywhere, like Tema.',
      },
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-22',
    summary: 'Safer vault files, a live copy in your backup folder, and a read-only dashboard for your team.',
    items: [
      {
        kind: 'fix',
        text: 'A vault file that is locked, empty or damaged is no longer replaced by an older copy or the demo data. TWICE stops at start-up, leaves the file untouched and explains what to do.',
      },
      {
        kind: 'fix',
        text: 'When a save fails, a banner stays on screen until your changes are saved, with Try again and Export a copy. Switching vaults is blocked meanwhile, so unsaved changes are not dropped.',
      },
      {
        kind: 'fix',
        text: 'Importing a damaged file no longer replaces the open vault, and exporting all vaults names those it could not read.',
      },
      {
        kind: 'feature',
        text: 'Vault settings → Backup: “Keep a live copy” mirrors the vault file to your backup folder about 30 seconds after a change (a few minutes for large vaults). The sidebar shows the time of the last copy, and a banner tells you if it fails. Off by default.',
      },
      {
        kind: 'feature',
        text: 'Vault settings → Team: a small address book of colleagues. Temi and items can be assigned to one or more people.',
      },
      {
        kind: 'feature',
        text: 'Vault settings → Team: an optional read-only page for colleagues, written to a shared folder such as OneDrive. It lists only the items you tick as “on dashboard”, never notes, documents or hours. It is not encrypted, even if the vault is. Off by default.',
      },
      {
        kind: 'improvement',
        text: 'The Inter font is now included in the app, so TWICE no longer contacts Google at start-up.',
      },
      {
        kind: 'improvement',
        text: 'TWICE is now open source under the MIT license. The license and the third-party notices are installed next to the program.',
      },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-21',
    summary: 'New icons, grouped Accounts and Projects, a restyled Project page, “Last page” on start and a core-only vault mode.',
    items: [
      {
        kind: 'improvement',
        text: 'New look for icons: one outline style on a shared grid, same concepts (hammer, box, clock…). The Hot flame is larger.',
      },
      {
        kind: 'improvement',
        text: 'Accounts and Projects lists are grouped by account: account cards with project chips, and projects listed under their account with Temi count and tracked time.',
      },
      {
        kind: 'improvement',
        text: 'Project page restyled: Temi / open / tracked numbers on top, a soft settings strip and section titles in the account colour.',
      },
      {
        kind: 'feature',
        text: 'Settings → Open at start: new “Last page” option reopens the Tema, item, project or account you left (per vault); falls back to Pickup if it no longer exists.',
      },
      {
        kind: 'improvement',
        text: 'Home “Features” is now “How it works”: a numbered list built from the tutorial steps, hiding disabled features. “Replay tutorial” is removed from Settings.',
      },
      {
        kind: 'feature',
        text: 'Vault settings → Features: “Keep core features only” removes Time, Pipeline, Calendar, Learn and Accounts from the console; SAL, Notes, Projects and Pickup fill a 2×2 grid. The individual toggles are shown blocked.',
      },
      {
        kind: 'improvement',
        text: 'Custom stage and Custom type are now four toggles: Tema stage, Tema type, Item stage and Item type.',
      },
      {
        kind: 'improvement',
        text: 'Vault settings sections are now Features, Project, Tema & item, Data (import/export and encryption) and Backup. Short captions added to Settings and Vault settings.',
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-21',
    summary: 'Always-visible time tracker, cleaner sidebar, restyled settings and the TWICE rename.',
    items: [
      {
        kind: 'feature',
        text: 'Time tracker always visible: a row under the logo (a pill at the top when the sidebar is collapsed) starts a free timer without choosing an item. Pause and resume; save it on any item from the row itself or when you stop. Timers started from an item or Tema show up there too.',
      },
      {
        kind: 'improvement',
        text: 'The sidebar hides finished work: a Tema whose items are all Done and Done Quick Items leave it (still reachable from the Project page, Pickup, Pipeline, Calendar and search). The Tema or item you are viewing stays until you move away.',
      },
      {
        kind: 'improvement',
        text: 'A Tema with no items is shown grey, like a finished one, and stays in the sidebar.',
      },
      {
        kind: 'feature',
        text: 'Vault settings: Custom stage and Custom type can be switched off, hiding the free-text option on Temi and items. Values already set stay visible.',
      },
      {
        kind: 'improvement',
        text: 'Settings, Vault settings and Properties are reorganised: an index on the left shows one section at a time, descriptions and captions are gone, and each page has a single Cancel / Save pair.',
      },
      {
        kind: 'improvement',
        text: 'The collapse-sidebar button gets a soft glow when the sidebar is closed, and the logo button is round.',
      },
      {
        kind: 'improvement',
        text: 'The app is now called TWICE everywhere: new application identifier (it.dogs.twice), file names and storage keys. Your data and preferences are migrated automatically on first start; the previous folder is left untouched as a copy. Old exports and backups can still be imported.',
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-21',
    summary: 'Item relations, grouped time log, release component, Pickup cleanup and backups.',
    items: [
      {
        kind: 'feature',
        text: 'Relations between items: link two items of the same project as related, or as a dependency (depends on / blocks). “New related item” creates the item already linked.',
      },
      {
        kind: 'improvement',
        text: 'On a Tema, the time log is grouped by item (Tema-only entries get their own group). Groups start closed, show a total, and are ordered by latest activity.',
      },
      {
        kind: 'improvement',
        text: 'Flagging an item “to release” asks for the component name, stored as the item’s artifact. Pipeline shows it as a chip in place of the title. The artifact field is now always available.',
      },
      {
        kind: 'improvement',
        text: 'Done items are ordered by completion time (newest first), unaffected by later changes such as a stage move. Other items are ordered by last modification.',
      },
      {
        kind: 'improvement',
        text: 'Lists show a DEV / UAT badge on Done items waiting to be released. It disappears once the item is in production.',
      },
      {
        kind: 'improvement',
        text: 'Pickup lists each project once: any to do or in progress item keeps it at the top (suspended-only Temi stay inside it); projects with only suspended items sit in an untitled section below.',
      },
      {
        kind: 'improvement',
        text: '“Mark as lesson” is now just the book icon (tooltip “Learnt something”), on the item page and in Notes.',
      },
      {
        kind: 'improvement',
        text: 'Removed “Make it a Tema” from the item page.',
      },
      {
        kind: 'improvement',
        text: 'Item lists no longer show the priority badge; priority stays a property on the item page. The badge remains on Temi (when high).',
      },
      {
        kind: 'feature',
        text: 'Vault settings backup: export and restore navigation toggles, stages, types, statuses, artifacts, priorities, project types and templates from Workspace settings.',
      },
      {
        kind: 'feature',
        text: 'Automatic backup (desktop): daily or weekly copy of the active vault at start-up and while the app is open, keeping the newest N copies in a folder you choose. Encrypted vaults stay encrypted.',
      },
    ],
  },
  {
    version: '1.4.9',
    date: '2026-12-21',
    summary: 'Compact promote button in Pipeline.',
    items: [
      {
        kind: 'improvement',
        text: 'In Pipeline the promote button is now just an arrow, leaving more room for item titles. Hover it to see the next stage.',
      },
    ],
  },
  {
    version: '1.4.8',
    date: '2026-12-21',
    summary: 'Timer dot visible on the pinned taskbar icon.',
    items: [
      {
        kind: 'fix',
        text: 'The timer dot (red when recording, orange when paused) now also shows when TWICE is pinned to the taskbar. Windows places it at the bottom right.',
      },
    ],
  },
  {
    version: '1.4.7',
    date: '2026-12-21',
    summary: 'Logo with a sphere and fading rings, sharper taskbar icon.',
    items: [
      {
        kind: 'improvement',
        text: 'Logo and app icon: a sphere at the center, with rings that fade to light green and stay visible on white.',
      },
      {
        kind: 'fix',
        text: 'The window now sets its large icon too, so the taskbar can show the current logo and the timer dot.',
      },
    ],
  },
  {
    version: '1.4.6',
    date: '2026-12-21',
    summary: 'New lessons directly in Learn, new logo, neon outline on Tema and Item, timer dot on the taskbar icon.',
    items: [
      {
        kind: 'feature',
        text: 'Learn: create a lesson with New lesson, or with + inside a Book.',
      },
      {
        kind: 'improvement',
        text: 'New logo and app icon: a dot inside two concentric rings, on a transparent background.',
      },
      {
        kind: 'improvement',
        text: 'Tema and Item pages have a thin neon outline instead of the solid colored bar.',
      },
      {
        kind: 'improvement',
        text: 'While tracking time the taskbar icon shows a simple dot at the top right: red when recording, orange when paused.',
      },
    ],
  },
  {
    version: '1.4.5',
    date: '2026-12-21',
    summary: 'Window title bar in app colors, thin neon accents on the dark theme.',
    items: [
      {
        kind: 'feature',
        text: 'The window title bar now matches the app theme, with its own minimize, maximize and close buttons.',
      },
      {
        kind: 'improvement',
        text: 'Dark theme keeps its neutral background and gains thin neon accents on the active tile, Hot projects and focused fields.',
      },
    ],
  },
  {
    version: '1.4.4',
    date: '2026-12-21',
    summary: 'Books in Learn, new logo, sidebar toggle next to the logo.',
    items: [
      {
        kind: 'improvement',
        text: 'New logo and app icon: dots that slow down until one stays still.',
      },
      {
        kind: 'feature',
        text: 'Learn has Books: thematic groups of lessons. Create a Book, then pick it from a lesson.',
      },
      {
        kind: 'improvement',
        text: 'The sidebar collapse button now sits next to the logo; when collapsed, the same button reopens it.',
      },
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-21',
    summary: 'Collapsible sidebar and time log, SAL Think label from vault stages, leaner code.',
    items: [
      {
        kind: 'feature',
        text: 'The sidebar can be collapsed and reopened with the tab on its edge.',
      },
      {
        kind: 'feature',
        text: 'The time log on Tema and Item pages can be collapsed (closed by default).',
      },
      {
        kind: 'fix',
        text: 'The SAL Think phase is no longer hard-coded: it appears only when the vault defines a think stage and uses its label.',
      },
      {
        kind: 'improvement',
        text: 'Internal cleanup: unused code removed and duplicate preference handling unified.',
      },
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-21',
    summary: 'Item status colors fixed, release-pending icon, no type chips in lists.',
    items: [
      {
        kind: 'fix',
        text: 'Items under a Tema keep their own status color (red to do, blue in progress, orange suspended, grey done) instead of the Tema color.',
      },
      {
        kind: 'feature',
        text: 'Done items marked To release show a white icon until they reach production, then grey.',
      },
      {
        kind: 'improvement',
        text: 'Item type chips are gone from lists; the type is shown and edited on the Item page.',
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-20',
    summary:
      'Guided tour, Pipeline for components to release, new soft look.',
    items: [
      {
        kind: 'feature',
        text: 'Guided tour on first launch: a short walk through Pickup, Pipeline, SAL, Time, Calendar, Notes and Learn on the demo vault. Replay it anytime from Settings.',
      },
      {
        kind: 'feature',
        text: 'Items have a To release flag. Done items marked To release show up in Pipeline, grouped by Tema, until they reach production.',
      },
      {
        kind: 'improvement',
        text: 'Pipeline now lists components, not Temi: Sviluppo and Collaudo columns (plus Custom) with a one-click promote to the next stage.',
      },
      {
        kind: 'improvement',
        text: 'New look: Inter font, floating sidebar with rounded tiles, soft cards and refreshed light and dark themes.',
      },
      {
        kind: 'fix',
        text: 'Version number is consistent across the app, installer and updater.',
      },
    ],
  },
  {
    version: '1.2.3',
    date: '2026-12-18',
    summary:
      'Link names, markdown lists on Enter, Tema status colors, in-progress first, datetime due, product name TWICE, fixed Properties columns, shared Tema/Item time log.',
    items: [
      {
        kind: 'feature',
        text: 'URLs and local paths accept a custom Name; Open still uses the URL/path.',
      },
      {
        kind: 'improvement',
        text: 'Properties Editor only edits labels for the fixed stage, type, status, and priority columns. Tema and Item can use a Custom free-text stage or type; new items inherit both from the Tema. Pipeline is Sviluppo / Collaudo / Produzione plus Custom. Artifacts are vault-wide tags with autocomplete.',
      },
      {
        kind: 'improvement',
        text: 'Typing - or 1. then Enter in notes creates a real list.',
      },
      {
        kind: 'improvement',
        text: 'Tema icons use item status color: todo red, in progress blue, suspended orange, all done gray.',
      },
      {
        kind: 'improvement',
        text: 'Item lists order in progress above to do.',
      },
      {
        kind: 'improvement',
        text: 'Start and end are datetimes. Due is a date with an optional time (stored as datetime; midnight when time is off).',
      },
      {
        kind: 'improvement',
        text: 'Product name is TWICE.',
      },
      {
        kind: 'improvement',
        text: 'Time tracked on an Item is also on the parent Tema log, labeled with the Item title. Start on the Tema is unallocated Tema time.',
      },
      {
        kind: 'improvement',
        text: 'Properties Editor can add, rename, and remove artifact tags.',
      },
    ],
  },
  {
    version: '1.2.2',
    date: '2026-12-18',
    summary:
      'Tema and item start/end auto, due manual, Tema Properties grid.',
    items: [
      {
        kind: 'improvement',
        text: 'Tema and item start are read-only (first time track, set once). End is read-only (item: marked Done; Tema: every child item Done). Due is a manual date; item due cannot be later than the parent Tema due.',
      },
      {
        kind: 'improvement',
        text: 'Tema Properties uses the same grid as Item Properties (stage, type, priority, start / end / due).',
      },
    ],
  },
  {
    version: '1.2.1',
    date: '2026-12-15',
    summary:
      'Project start from first time track, Tema two-date rollback, item start/end auto, type badges.',
    items: [
      {
        kind: 'improvement',
        text: 'Project start date is the local day of the first time track on any Tema or Item in that project (set once).',
      },
      {
        kind: 'improvement',
        text: 'Tema keeps the v1.1.2 editable start + due pair. Item start is read-only (first time track); end is set when marked Done.',
      },
      {
        kind: 'improvement',
        text: 'Pickup and sidebar show type badges only on Temi. Item type stays in Properties. Type badges use ink, not accent green.',
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-15',
    summary:
      'Item status radios, item calendar dates, create from Calendar, type inherit on create only.',
    items: [
      {
        kind: 'improvement',
        text: 'Item status in Properties is mutually exclusive radios (To do / In progress / Suspended / Done). Lists and Pickup keep status circles.',
      },
      {
        kind: 'feature',
        text: 'Items have the same start + due calendar dates as Tema, in Properties under end. Calendar shows items and Temi on those days.',
      },
      {
        kind: 'feature',
        text: 'After selecting a day on Calendar, add a Tema or an Item with dates prefilled from that day.',
      },
      {
        kind: 'improvement',
        text: 'A typed Tema still defaults type on new items only. Changing Tema type does not rewrite existing items.',
      },
    ],
  },
  {
    version: '1.1.2',
    date: '2026-12-15',
    summary:
      'Project expanded-Tema item order, Tema/Account extract, Pickup todo+in progress and Suspended footer.',
    items: [
      {
        kind: 'fix',
        text: 'Project page expanded Tema items order by status: to do → in progress → suspended → done.',
      },
      {
        kind: 'improvement',
        text: 'Extracted Tema and Account pages from App (same pattern as Project).',
      },
      {
        kind: 'improvement',
        text: 'Pickup lists to-do and in-progress items; Suspended items in their own section at the bottom. Done stays off Pickup.',
      },
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-14',
    summary: 'Item list status order and Tema priority lists.',
    items: [
      {
        kind: 'improvement',
        text: 'Item lists (Pickup, project, Tema page, sidebar, and others) order by status: to do → in progress → suspended → done.',
      },
      {
        kind: 'improvement',
        text: 'Tema lists use the same priority ranking as items (1 before 3). Lists show the priority badge only when priority is 1; levels 2 and 3 stay on the Tema page. The top-priority section hides when the Tema has only done/suspended items and returns on to do.',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-14',
    summary:
      'Vault settings entity tables, idle-flash toggle, per-project sections, and export encryption.',
    items: [
      {
        kind: 'feature',
        text: 'App Settings toggle for the 23-minute idle taskbar flash (no toast).',
      },
      {
        kind: 'improvement',
        text: 'Vault settings entity tables: logical name (read-only) + label for type, stage, status, artifact, and priority.',
      },
      {
        kind: 'improvement',
        text: 'Item statuses are exactly four (To do, In progress, Done, Suspended) — labels only, no add/delete.',
      },
      {
        kind: 'improvement',
        text: 'Types are exactly four (Analysis, Bug fix, CR, Evo), shared by Tema and Item; new items inherit Tema type.',
      },
      {
        kind: 'improvement',
        text: 'Priority labels (3 min → 2 → 1 max) are editable and shared by Tema and Item. Artifacts remain add/remove tags.',
      },
      {
        kind: 'improvement',
        text: 'Stage label edits apply on Tema, Pipeline, and SAL radios.',
      },
      {
        kind: 'improvement',
        text: 'Single-vault mode hides Manage vaults… in Vault settings. Sections have borders.',
      },
      {
        kind: 'feature',
        text: 'Encrypt data restored on Vault settings (per vault). App Settings Encrypt data wraps Export all vaults.',
      },
      {
        kind: 'feature',
        text: 'Project page toggles URLs / Local paths / Documents per project (defaults from Vault settings).',
      },
      {
        kind: 'improvement',
        text: 'Vault settings: Save and Cancel per section; headings Project / Tema / Item Editor.',
      },
      {
        kind: 'improvement',
        text: 'App Settings uses the same section card background as Vault settings.',
      },
      {
        kind: 'improvement',
        text: 'Project page: URLs / Local paths / Documents chips on the Account/Start row.',
      },
      {
        kind: 'improvement',
        text: 'Tema page priority uses the same colored badges as items.',
      },
      {
        kind: 'improvement',
        text: 'Type on Tema and Item is a radio (circles, single select).',
      },
      {
        kind: 'improvement',
        text: 'Vault settings: Project Settings and Tema Settings are toggles only. Label tables live on Properties Editor.',
      },
      {
        kind: 'improvement',
        text: 'Properties Editor is an icon in the sidebar chrome (next to Vault settings), not a button on the Vault settings page.',
      },
      {
        kind: 'feature',
        text: 'App Settings toggle to open Measure Twice at Windows login (this user). Off by default.',
      },
    ],
  },
  {
    version: '1.0.6',
    date: '2026-12-12',
    summary:
      'Batch Dec 12-h: Vault settings polish, artifact categories, project section toggles.',
    items: [
      {
        kind: 'improvement',
        text: 'Vault settings button has a new vault icon (currentColor).',
      },
      {
        kind: 'improvement',
        text: 'Tema due-dates and priority toggles show labels beside the chips.',
      },
      {
        kind: 'feature',
        text: 'Vault settings Project section: toggles for URLs, Local paths, and Documents.',
      },
      {
        kind: 'improvement',
        text: 'Feature toggle order: Time tracking → Pipeline → Learn → Accounts → Calendar.',
      },
      {
        kind: 'feature',
        text: 'Artifact categories CRUD (Frontend/Backend etc.) with editable labels; artifacts assignable to a category.',
      },
      {
        kind: 'improvement',
        text: 'Sidebar + Project is icon-only Plus (no Project label).',
      },
      {
        kind: 'improvement',
        text: 'Project page URL Open control matches Local paths Open.',
      },
    ],
  },
  {
    version: '1.0.5',
    date: '2026-12-12',
    summary:
      'Batch Dec 12-g: Vault rename, 3×3 core/additional Home grid, Vault settings polish.',
    items: [
      {
        kind: 'improvement',
        text: 'Rename Workspace → Vault in UI (Vaults, Create new vault, Vault settings).',
      },
      {
        kind: 'improvement',
        text: 'Home 3×3: additional Time | Pipeline | Calendar / Learn | … / Account | …; core bottom-right SAL | Notes / Projects | Pickup. No Workspace tile.',
      },
      {
        kind: 'improvement',
        text: 'Vault settings: manage vaults at top; labeled feature toggles; Tema vs Item sections; labels-only config (including Item artifacts); remove empty Project section.',
      },
      {
        kind: 'improvement',
        text: 'New vault dialog EN descriptions for Pipeline / Time / Learn / Account / Calendar.',
      },
      {
        kind: 'improvement',
        text: 'SAL phase label THINK (all caps).',
      },
    ],
  },
  {
    version: '1.0.4',
    date: '2026-12-12',
    summary:
      'Batch Dec 12-f: 3×3 Home grid, workspace entity config, no Templates / Mixed.',
    items: [
      {
        kind: 'feature',
        text: 'Workspace settings Project / Tema / Item entity config (stages, types, statuses, due dates, Tema priority).',
      },
      {
        kind: 'improvement',
        text: 'Restore 3×3 Home shortcuts grid; disabled tiles stay visible (grey); icon size pre-2×.',
      },
      {
        kind: 'improvement',
        text: 'Logo → Home; brand chrome: workspace picklist | workspace settings | app Settings.',
      },
      {
        kind: 'improvement',
        text: 'Projects list Hot badge red; project tiles transparent like Account.',
      },
      {
        kind: 'fix',
        text: 'Removed Templates page and project Type model; no Mixed Tema type.',
      },
    ],
  },
  {
    version: '1.0.3',
    date: '2026-12-12',
    summary:
      'Batch Dec 12-e: Templates page, vertical nav rail, SAL Think, English-only UI.',
    items: [
      {
        kind: 'feature',
        text: 'Dedicated Templates page (brand button) — edit / add / delete standard and custom templates; project page picks type only.',
      },
      {
        kind: 'feature',
        text: 'Vertical collapsible primary-nav rail in the sidebar (real column, default open).',
      },
      {
        kind: 'feature',
        text: 'SAL stage Think (with DEV / UAT / in production).',
      },
      {
        kind: 'improvement',
        text: 'Nav icons at 2×; Hot flame replaces project icon; box icon instead of folder.',
      },
      {
        kind: 'improvement',
        text: 'English-only UI; Settings one column; Time/Account one toggle for feature + nav.',
      },
      {
        kind: 'improvement',
        text: 'New-workspace dialog toggle descriptions; URL Open via desktop shell; per-vault encryption badges.',
      },
    ],
  },
  {
    version: '1.0.2',
    date: '2026-12-12',
    summary:
      'Notes multi-filters + import, path/Tema/template polish, and Home / workspace / Settings layout.',
    items: [
      {
        kind: 'feature',
        text: 'Notes list multi-kind filters (Knowledge, Question, Quick, Daily) and local file import on notes.',
      },
      {
        kind: 'improvement',
        text: 'Path Open control visibility; Tema URL spacing; discoverable New template in project and workspace settings.',
      },
      {
        kind: 'improvement',
        text: 'Home core nav row; workspace create/import in settings; app Settings two-column layout; encrypt remains workspace-only.',
      },
    ],
  },
  {
    version: '1.0.1',
    date: '2026-12-12',
    summary:
      'Post-1.0.0 UX and updater polish. Repo is public.',
    items: [
      {
        kind: 'feature',
        text: 'Projects list page as always-on core nav (IconProjects), analogous to Accounts.',
      },
      {
        kind: 'feature',
        text: 'Workspace settings button left of app Settings; multi-mode workspace picklist next to the logo (includes + New workspace).',
      },
      {
        kind: 'improvement',
        text: 'Check for updates works on the public repo without a GitHub token.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-12',
    summary:
      'First stable release of Measure Twice (daily-use milestone). Ships the Dec 12-c batch on the 0.1.x trail.',
    items: [
      {
        kind: 'feature',
        text: 'First stable 1.0.0 signed Windows build.',
      },
      {
        kind: 'feature',
        text: 'Quick notes stored as kind quick (distinct from daily).',
      },
      {
        kind: 'feature',
        text: 'Office arrival prompt defaults to off (unset prefs treated as off).',
      },
      {
        kind: 'feature',
        text: 'Startup / default open page is a Settings picklist.',
      },
      {
        kind: 'feature',
        text: 'Dedicated New project page with a clear + Project entry point.',
      },
      {
        kind: 'feature',
        text: 'Per-workspace settings: default templates, time track on/off, accounts on/off; workspaces may have no Accounts.',
      },
      {
        kind: 'feature',
        text: 'Core vs additional nav (core: SAL, Pickup, Notes); additional toggles per workspace; multi-workspace picklist next to the logo.',
      },
      {
        kind: 'feature',
        text: 'Project template editor is discoverable in workspace settings.',
      },
      {
        kind: 'improvement',
        text: 'Uploaded project documents and local paths open from the app (OS default / Explorer).',
      },
      {
        kind: 'fix',
        text: 'Markdown export on desktop.',
      },
      {
        kind: 'improvement',
        text: 'Pipeline drag-to-change-stage removed (change stage on the Tema page).',
      },
    ],
  },
  {
    version: '0.1.15',
    date: '2026-12-12',
    summary:
      'Quick notes kind, workspace settings/nav, add-project page, open docs/paths, and Pipeline drag removed.',
    items: [
      {
        kind: 'feature',
        text: 'Quick notes stored as kind quick (distinct from daily).',
      },
      {
        kind: 'feature',
        text: 'Office arrival prompt defaults to off (unset prefs treated as off).',
      },
      {
        kind: 'feature',
        text: 'Startup / default open page is a Settings picklist.',
      },
      {
        kind: 'feature',
        text: 'Dedicated New project page with a clear + Project entry point.',
      },
      {
        kind: 'feature',
        text: 'Per-workspace settings: default templates, time track on/off, accounts on/off; workspaces may have no Accounts.',
      },
      {
        kind: 'feature',
        text: 'Core vs additional nav (core: SAL, Pickup, Notes); additional toggles per workspace; multi-workspace picklist next to the logo.',
      },
      {
        kind: 'feature',
        text: 'Project template editor is discoverable in workspace settings.',
      },
      {
        kind: 'improvement',
        text: 'Uploaded project documents and local paths open from the app (OS default / Explorer).',
      },
      {
        kind: 'fix',
        text: 'Markdown export on desktop.',
      },
      {
        kind: 'improvement',
        text: 'Pipeline drag-to-change-stage removed (change stage on the Tema page).',
      },
    ],
  },
  {
    version: '0.1.14',
    date: '2026-12-12',
    summary:
      'Settings i18n (IT default), workspace mode, project types/templates, Notes filters, and project links/import.',
    items: [
      {
        kind: 'feature',
        text: 'Settings language English | Italian (default Italian).',
      },
      {
        kind: 'feature',
        text: 'Workspace mode: mono (default) | multi.',
      },
      {
        kind: 'feature',
        text: 'Settings: disable office arrival prompt entirely; choose default open page on launch.',
      },
      {
        kind: 'feature',
        text: 'Settings: show/hide time-tracking UI.',
      },
      {
        kind: 'feature',
        text: 'Projects: optional Account; multiple URLs (+ Add) and local paths (open in Explorer); import documents into a project.',
      },
      {
        kind: 'feature',
        text: 'Notes filters: Knowledge, Questions, both, or neither (daily + generic only); Daily → Quick note early save.',
      },
      {
        kind: 'feature',
        text: 'Project types (ex CRM flag) with customizable labels + editable templates (status/type/artifact/priority).',
      },
      {
        kind: 'fix',
        text: 'Pipeline drag of Temi between stage columns.',
      },
      {
        kind: 'improvement',
        text: 'README cleanup for the current product.',
      },
    ],
  },
  {
    version: '0.1.13',
    date: '2026-12-12',
    summary:
      'Notes question / knowledge→lesson, Think stage + Pipeline drag, tray close, idle nudge, and UX polish.',
    items: [
      {
        kind: 'feature',
        text: 'Notes can be marked as question (list filter); knowledge and question are mutually exclusive.',
      },
      {
        kind: 'feature',
        text: 'Knowledge notes: Mark as lesson copies into Learn and leaves Notes.',
      },
      {
        kind: 'feature',
        text: 'Tema stage Think (default for new Temi); Pipeline shows Think | DEV | UAT and drag between columns updates stage.',
      },
      {
        kind: 'feature',
        text: 'Close to system tray / background (first close asks; preference in Settings).',
      },
      {
        kind: 'feature',
        text: 'Idle tracking nudge: after 23 minutes with no timer, taskbar icon flashes 5 times (no toast).',
      },
      {
        kind: 'feature',
        text: 'Dedicated Updates page from Home; SAL history entries can be deleted.',
      },
      {
        kind: 'improvement',
        text: 'Settings preference toggles are compact chips (not tiles).',
      },
      {
        kind: 'improvement',
        text: 'Office arrival prompt only on weekdays (Mon–Fri); Calendar can still set weekends.',
      },
      {
        kind: 'improvement',
        text: 'Sidebar Hot group: projects with open todos stay on top; Hot with zero todos sinks to the bottom.',
      },
      {
        kind: 'improvement',
        text: 'Timer pause and tracking icons (orange paused / red recording).',
      },
    ],
  },
  {
    version: '0.1.12',
    date: '2026-12-11',
    summary:
      'GitHub repo rename to measure-twice; updater endpoints and release URLs follow.',
    items: [
      {
        kind: 'improvement',
        text: 'Auto-updater and docs point at the renamed GitHub repository (ex mtco).',
      },
      {
        kind: 'improvement',
        text: 'In-app release page / updater asset URLs use the new repository.',
      },
    ],
  },
  {
    version: '0.1.11',
    date: '2026-12-11',
    summary:
      'Workspaces page, note editor polish, timer UX, and local-time fixes.',
    items: [
      {
        kind: 'feature',
        text: 'Dedicated Workspaces page for vault create/switch/rename/delete (sidebar opens the page, not a modal).',
      },
      {
        kind: 'feature',
        text: 'Home shows a chronological Updates log from the in-app changelog (same source as What’s new).',
      },
      {
        kind: 'feature',
        text: 'Collapsible H1–H3 headers in all note editors (fold gutter).',
      },
      {
        kind: 'feature',
        text: 'Note task checkboxes render as interactive UI ([ ] / [x]); Alt+B inserts a real checkbox.',
      },
      {
        kind: 'feature',
        text: 'Export confirmation pill includes an Open link to the download path/folder.',
      },
      {
        kind: 'feature',
        text: 'Active timer strip on the Time page (pause/resume/stop + link to item/Tema).',
      },
      {
        kind: 'improvement',
        text: 'CRM Artifact BACKEND / FRONTEND picklist groups are clearer.',
      },
      {
        kind: 'improvement',
        text: 'Timer Windows taskbar overlay colors (red recording / orange paused); Alt+T opens Time.',
      },
      {
        kind: 'improvement',
        text: 'Learn list is an ordered (numbered) list.',
      },
      {
        kind: 'improvement',
        text: 'Pickup + New Tema aligns with Tema title indent.',
      },
      {
        kind: 'fix',
        text: 'Workspace delete confirmation matches the name case-insensitively.',
      },
      {
        kind: 'fix',
        text: 'Office arrival / Calendar in–out times stay on local wall-clock (not UTC).',
      },
    ],
  },
  {
    version: '0.1.10',
    date: '2026-12-11',
    summary:
      'Measure Twice rename, Home from logo, timer pause, Pickup HOT reorder, and a large UX polish batch.',
    items: [
      {
        kind: 'feature',
        text: 'Product UI renamed to Measure Twice; logo opens Home with shortcuts and a short feature overview.',
      },
      {
        kind: 'feature',
        text: 'Settings Open on create (on/off) — new records open their page only when enabled.',
      },
      {
        kind: 'feature',
        text: 'Delete workspace requires typing the name (and password if encrypted).',
      },
      {
        kind: 'feature',
        text: 'CRM Artifact picklist grouped Backend/Frontend, plus App (Visual Studio).',
      },
      {
        kind: 'improvement',
        text: 'UI timestamps use the local timezone in `2026 may 05` (+ time) format.',
      },
      {
        kind: 'feature',
        text: 'Pickup: clickable Temi, + New Tema, Alt+P opens Pickup; Hot blocks reorder ↑/↓ and sync to the sidebar.',
      },
      {
        kind: 'feature',
        text: 'Nav stack Alt+←/→; quick switcher Alt+E; editor Alt+B checkbox, Alt+U/O lists, Alt+↑/↓ move line.',
      },
      {
        kind: 'feature',
        text: 'Optional Tema type including Mixed; item/Tema Analysis type.',
      },
      {
        kind: 'improvement',
        text: 'Empty Daily Notes are not persisted; Notes list Daily badge and Knowledge filter chip.',
      },
      {
        kind: 'feature',
        text: 'Office arrival prompt on first open of the day; Calendar in/out markers (+9h expected leave) — markers only, no auto time track.',
      },
      {
        kind: 'feature',
        text: 'Timer pause/resume with seconds; track on Tema; distinct Windows taskbar overlay when running vs paused.',
      },
      {
        kind: 'improvement',
        text: 'Account detail project tiles transparent; Tema Suspended above Done; list priority badge only when priority=1.',
      },
      {
        kind: 'feature',
        text: 'Item list sort (priority/type/status/created/modified/name, asc/desc) on Tema and Project pages.',
      },
      {
        kind: 'improvement',
        text: 'SAL project title hover is a subtle underline (no dark pill).',
      },
    ],
  },
  {
    version: '0.1.9',
    date: '2026-12-05',
    summary:
      'Workspaces, Calendar, priority diamonds, What’s new, and optional vault encryption.',
    items: [
      {
        kind: 'feature',
        text: 'Post-update What’s new screen from the in-repo changelog.',
      },
      {
        kind: 'feature',
        text: 'Tema due dates and Calendar view (SVG Repo calendar icon).',
      },
      {
        kind: 'feature',
        text: 'Workspace rename/delete; sidebar Workspace as a 9th 3×3 grid button (Calendar in the grid).',
      },
      {
        kind: 'feature',
        text: 'Item priority levels 1|2|3 with diamond SVG icons (default 2); lists sort priority → stage → time → name.',
      },
      {
        kind: 'feature',
        text: 'Settings Encrypt data — local vault PBKDF2 + AES-GCM (password for unlock/export/import).',
      },
      {
        kind: 'improvement',
        text: 'Item CRM Artifact is a picklist (not radio) on CRM projects.',
      },
      {
        kind: 'fix',
        text: 'Time Month grid weekday header column alignment.',
      },
      {
        kind: 'improvement',
        text: 'Top-left brand logo is decorative only (no longer navigates to Workspace).',
      },
    ],
  },
  {
    version: '0.1.8',
    date: '2026-12-04',
    summary: 'CRM Artifact on items; Temi with open work float to the top.',
    items: [
      {
        kind: 'feature',
        text: 'Item CRM Artifact radio (Plugin, Form, View, and related Dynamics kinds) on CRM projects.',
      },
      {
        kind: 'improvement',
        text: 'Sidebar Temi under a project list those with open todos first.',
      },
      {
        kind: 'improvement',
        text: 'Removed automatic lifecycle follow-up tasks when marking an item Done.',
      },
    ],
  },
  {
    version: '0.1.7',
    date: '2026-12-04',
    summary: 'In-app updater download fix for private GitHub Releases.',
    items: [
      {
        kind: 'fix',
        text: 'Updater sends Authorization only (no Accept override) so signed installers download correctly with a PAT.',
      },
    ],
  },
  {
    version: '0.1.6',
    date: '2026-12-04',
    summary: 'Discreet update badge in the sidebar.',
    items: [
      {
        kind: 'feature',
        text: 'When an update is available, a download badge appears next to Settings.',
      },
      {
        kind: 'improvement',
        text: 'Quiet re-check on window focus when “Check on startup” is enabled.',
      },
    ],
  },
  {
    version: '0.1.5',
    date: '2026-12-04',
    summary: 'Signed in-app updates from GitHub Releases.',
    items: [
      {
        kind: 'feature',
        text: 'Settings → Updates: check, download & install, optional startup check and GitHub token.',
      },
      {
        kind: 'improvement',
        text: 'Archive project tiles align with Accounts / project list layout.',
      },
    ],
  },
]
