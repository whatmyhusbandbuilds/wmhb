/**
 * wmhb app 2: the back end for the new wmhb app (the /new/ page).
 *
 * It reads the new tracker, "wmhb tracker (new layout) v3", and nothing else.
 *
 * What it may write
 *   - Clients, Money, Event day and Designs tabs: only the typed columns named in the
 *     lists below (CLIENT_FIELDS, CANCEL_FIELDS, MONEY_FIELDS, EVENT_FIELDS, BRIEF_FIELDS and so on).
 *   - Payments and Expenses tabs: a new row in the next empty row, and the "Removed" cell of a row
 *     (a date marks the row removed; every total skips it; no row is ever deleted).
 *   - Enquiries tab: a new row from the public form or from the app's add-an-enquiry sheet (addEnquiry,
 *     version 28), and the Status, What happened, Booking ID, Got in touch by, Handle or number and
 *     Last reached out cells (version 44: the day a reply, call, text or email went out), and Lost reason and
 *     Closed on (version 55: why a cancelled enquiry didn't go ahead, and the day it was cancelled), and Notes
 *     (version 59: the call notes typed in the app, as plain text).
 *   - Google Drive: a brief photo, into the client's own folder inside the designs folder
 *     ("07 Client Designs", script property DESIGNS_FOLDER). The client's folder is named like the
 *     invoice folders, "005, Ruby", and is made the first time a photo is added.
 *   - Expenses tab, version 47: the "Receipt" (the receipt's Drive link) and "Items" cells of the row it adds or edits;
 *     version 55: its "Product" cell.
 *   - Videos tab, version 55: the "Review" cell of a booking's row (did a review come in).
 *   - Google Drive, version 47: a receipt photo, in "08 Receipts" > "2026-27 tax year" (found by name in My Drive, and
 *     made when missing), renamed and moved when its expense changes. Reading a receipt makes a temporary Google Doc
 *     (Drive's text reading), which is deleted straight away.
 *   - Enquiries tab, version 68: the "Gmail thread" cell of a new enquiry (the thread of its alert email).
 *   - Gmail, version 68: drafts (the booking email, the locked in email), and the labels of a client's threads, with archiving
 *     when a stage ends and back to the inbox when one is set back (see "Gmail follows the app").
 *
 * What it never does
 *   - write to a cell that holds a formula (the grey "auto" columns),
 *   - write to Received or Bond on the Money tab (a payment is a row on Payments),
 *   - sort, insert or delete rows on Clients, Money, Event day, Videos, Designs,
 *     Payments or Expenses,
 *   - open any other spreadsheet,
 *   - write anything to Google Drive outside the designs folder, 02 Client Invoices (version 40) and 08 Receipts. The
 *     client videos folders ("06 Client Videos") are Aadil's alone: the app only links to them.
 *   - leave a change half made (version 47): every change is checked first, against the app's rules and each cell's own
 *     data validation, and if a write still fails part way, every cell it changed is put back (see inSave_).
 *   - send an email, other than the new-enquiry alert to ourselves; delete or bin anything in Gmail other than a draft it made
 *     that is replaced, and testEnquiryReply's own test email; mark anything as read; or archive a thread with an unread message
 *     (version 68).
 *
 * The key is NOT in this file. Run setUp once from the editor. It makes a key and
 * keeps it in Project Settings > Script properties, under KEY.
 */

const SHEET_ID = '1uH_ZXGwWNP-M9AYiWtVUs9VqZyJ4NB7fu_d--PQtoDo';
const TAB = {
  clients: 'Clients', enquiries: 'Enquiries', money: 'Money', payments: 'Payments', expenses: 'Expenses',
  eventDay: 'Event day', videos: 'Videos', designs: 'Designs', prices: 'Prices', settings: 'Settings'
};
const LAST_BOOKING_ROW = 504;                 // bookings live in rows 5 to 504
const NEXT_INVOICE_CELL = 'C28';              // on the Settings tab
const NEXT_BOOKING_ID_CELL = 'C29';           // on the Settings tab
const REPORTS_RANGE = 'AC5:AH5';              // on the Money tab, used if the report headings can't be found
const ENQUIRY_LIMIT_PER_HOUR = 15;
const LOCK_WAIT_MS = 20000;
const PHOTO_MAX_CHARS = 4000000;              // about 3 MB once decoded
const PHOTOS_SHOWN = 12;
const NOTE_LINE_MAX = 1000;                   // Notes, one note a line (version 30): the app's boxes stop at 300, but a longer note
const NOTES_MAX = 5000;                       // already in the tracker (an enquiry's message can be 600) is kept whole
/* A client's design: its pictures, each in the client's own folder in 07 Client Designs, with the Drive link of the current one
   in its own column on the Designs tab. The columns are read only if they are there (no uploads otherwise); saving needs them.
   Version 33 uses two: the screen and the sticker (one page with the top and bottom sticker on it). Version 32's top and
   bottom stickers (old: true) keep working for a phone still on version 32, but the tracker isn't checked for their headings. */
/* The client's sticker width (version 35): whole millimetres, at most 650, at least 50. Empty means 650. The heading is only
   read and written when it is there, so a tracker without it still reads (and saving says the heading is needed). */
const STICKER_WIDTH = { heading: 'Sticker width (mm)', most: 650, least: 50 };
const DESIGN_PARTS = {
  screen: { heading: 'Screen file', name: 'Screen' },
  sticker: { heading: 'Sticker file', name: 'Sticker' },
  top: { heading: 'Top sticker file', name: 'Top sticker', old: true },
  bottom: { heading: 'Bottom sticker file', name: 'Bottom sticker', old: true }
};
const DESIGN_VIEWS = { front: 'Board front', angle: 'Board angle' };     // the finished board, saved by the app for other phones
const DESIGN_MAX_CHARS = 14000000;            // a design picture: about 10 MB once decoded (the app shrinks anything bigger first)
const DESIGN_NOTE = 'wmhb design';            // starts the Drive description of every file the Design sheet saves: the brief photos skip them

/* Version 72 (Aadil, 22 Dec 2026): Open and Closed took the place of New and Waiting on response, which still read as Open, as an empty
   Status does. Closed is a client who'll decide later: from its Closed until day (NZ) it reads as Open again. */
const ENQUIRY_STATUSES = ['Open', 'Closed', 'Waiting on deposit', 'Cancelled'];
const OPEN_BEFORE = ['New', 'Waiting on response'];
/* How a client got in touch. The Settings tab may hold its own list, called "Got in touch by". */
const SOURCES = ['Instagram', 'Messenger', 'WhatsApp', 'TikTok', 'Text or call', 'Email', 'Website form'];
const PACKING = ['Top board', 'Bottom board', 'Base', 'Laptop and charger', 'Camera', 'Monitor', 'Light',
  'Vintage phone', 'Speaker', 'Cable box', '10 m extension cord'];      // table message cards stopped on 9 Dec 2026 (version 48)

/* Used only if the list is missing from the Settings tab. */
const SPARE_LISTS = {
  'Yes': ['Yes'],
  'Payment type': ['Hire', 'Bond in', 'Bond back'],
  'Got in touch by': SOURCES,
  'Expense type': ['Equipment', 'Running costs', 'Marketing', 'Software', 'Contractor']
};

/* Every heading the app looks for, tab by tab. checkTracker lists any that are missing. */
const HEADINGS = {
  'Clients': ['Booking ID', 'Client name', 'Event date', 'Status', 'Next step', 'Phone', 'Email', 'Instagram', 'How they found us',
    'Referred by', 'Event type', 'Venue', 'Suburb', 'Region', 'Package', 'Cancelled', 'Notes', 'Got in touch by', 'Handle or number',
    'Cancel reason', 'Refund', 'Refund sent'],
  'Enquiries': ['Received', 'Name', 'Instagram or phone', 'Event type', 'Event date', 'Message', 'Status', 'What happened', 'Booking ID',
    'Got in touch by', 'Handle or number', 'Last reached out'],
  'Money': ['Booking ID', 'Custom price', 'Highlight reel', 'Custom board and screen', 'No power point', 'Second event', 'Host hours',
    'Extra hours', 'Extra days', 'Travel fee', 'Discount', 'Package price', 'Extras', 'Total', 'Deposit', 'Received', 'Owing', 'Invoice no.',
    'Bond', 'Costs logged', 'Other costs', 'Profit'],
  'Payments': ['Date', 'Invoice no.', 'Client', 'Amount', 'What', 'Paid by or a note', 'Removed'],
  'Expenses': ['Date', 'What', 'Type', 'Amount', 'Invoice no.', 'Client', 'Notes', 'Removed'],
  'Event day': ['Booking ID', 'Hours', 'Power point', 'Setup time', 'Start time', 'Who is running it', 'Venue confirmed', 'Power sorted',
    'Packed', 'Packed items', 'Day notes', 'Fee paid in full', 'Bond paid', 'Board design approved', 'Start time set'],
  'Videos': ['Booking ID', 'Guest messages', 'Videos sent', 'Drive folder link', 'Link ends', 'Clips OK to share', 'OK to send offers', 'Review'],
  'Designs': ['Booking ID', 'Custom board?', 'Board design', 'Screen design', 'Canva link', 'Sticker printed', 'Names or title', 'Second line',
    'Default screen wording', 'Thank you wording', 'Theme colours', 'Brief notes', 'Photos link', 'Styles made on']
};
const REPORTS = { income: 'Income', expenses: 'Expenses', profit: 'Profit', expected: 'Expected income', bondsHeld: 'Bonds held', bank: 'Should be in the bank' };

/* The only columns this app may write to, and what each one accepts. */
const CLIENT_FIELDS = {
  'Client name': 'text', 'Event date': 'date', 'Phone': 'text', 'Email': 'text', 'Instagram': 'text',
  'How they found us': 'list:How they found us', 'Referred by': 'text', 'Event type': 'list:Event type',
  'Venue': 'text', 'Suburb': 'text', 'Region': 'list:Region', 'Package': 'package', 'Notes': 'lines',
  'Got in touch by': 'list:Got in touch by', 'Handle or number': 'text'
};
/* The details the client sheet's Edit may change (version 30). The package, the status and cancelling are not among them. */
const DETAIL_FIELDS = ['Client name', 'Phone', 'Email', 'Instagram', 'Event type', 'Venue', 'Suburb', 'Region', 'How they found us', 'Referred by'];
/* The two Event day times Edit may change, written as setEventDay writes them. */
const TIME_FIELDS = ['Setup time', 'Start time'];
/* Columns added on 27 Nov 2026. A booking still saves on a tracker that doesn't have them yet; it just leaves them out. */
const NEWER_CLIENT_FIELDS = ['Got in touch by', 'Handle or number'];
/* Version 44: the day an enquiry was last replied to, texted, called or emailed. The app reads and saves without it; the 3-day
   follow-up then counts from the day the enquiry came in, and only marking a follow-up asks for the heading. */
const REACHED = 'Last reached out';
const NEWER_ENQUIRY_FIELDS = NEWER_CLIENT_FIELDS.concat([REACHED]);
/* Version 55 (Plan stage 1), what the app now asks: why an enquiry didn't go ahead and the day it was cancelled (Enquiries "Lost
   reason", from the Settings list of that name, and "Closed on"), which product an expense is for (Expenses "Product", from the
   Settings list "Product") and whether a review came in (Videos "Review", from the Settings list "Review"). The tracker's
   dropdowns on these columns refuse anything else, so the script only ever writes a value on its Settings list, or empties the
   cell; with the list missing, nothing but empty is accepted. Each cell is written only when its heading is on the tracker: without it, a save leaves that cell out, does the rest, and says so in its answer
   (skipped: the headings). checkTracker lists the missing ones. A page from before version 55 sends none of them and saves as
   it always did; Closed on is still written when it cancels an enquiry. Version 66: note = the words typed when the reason
   is Other, in a column of their own (Lost reason is a dropdown of the Settings list). */
const LOST = { reason: 'Lost reason', closed: 'Closed on', note: 'Lost reason note' };
/* Version 59: an enquiry's call notes (Enquiries "Notes"), typed in the app during a call. Read and saved only when the heading
   is on the tracker; without it the read sends no notes and the app shows no notes. The text is never logged. */
const CALL_NOTES = 'Notes';
/* Version 72: the one line that says where an enquiry is up to, the day a closed one opens again, and the lines it had before. Read and
   saved only when all three headings are on the tracker (setUpActions adds them); without them the app has no action line and no Closed.
   The words are never logged. */
const ACTION = { action: 'Action', until: 'Closed until', earlier: 'Earlier actions', most: 140, lines: 20 };
const hasActions_ = tab => !!(tab.col[ACTION.action] && tab.col[ACTION.until] && tab.col[ACTION.earlier]);
const PRODUCT = 'Product';
const REVIEW = 'Review';
/* Version 46: a free event. On the calendar like any booking, with its Booking ID and its rows on every booking tab, but no
   invoice number and nothing typed on the Money tab. The Clients tab's Package cell says "Free event": that is how the app,
   and the tracker's own formulas, tell it apart. */
const FREE_EVENT = 'Free event';
const isFree_ = value => String(value == null ? '' : value).trim().toLowerCase() === FREE_EVENT.toLowerCase();
/* Cancelling a booking from the app (version 20): the Cancelled tick, why, the refund the app worked out, and the day it was sent. */
const CANCEL_FIELDS = { 'Cancelled': 'yes', 'Cancel reason': 'text', 'Refund': 'num', 'Refund sent': 'tick' };
/* Version 67: the day a booking was cancelled (a date). A cancel writes today; without the heading it saves the rest and says so
   (skipped). The read gives it as cancelledOn, '' without the heading. */
const CANCELLED_ON = 'Cancelled on';
/* Adding an enquiry from the app (version 28): the Enquiries columns its sheet may fill on a new row, and what each accepts.
   Received and Status are set by addEnquiry itself. */
const ENQUIRY_FIELDS = {
  'Name': 'text', 'Got in touch by': 'list:Got in touch by', 'Handle or number': 'text', 'Event type': 'list:Event type',
  'Event date': 'date', 'Message': 'text'
};
const MONEY_FIELDS = {
  'Custom price': 'num', 'Highlight reel': 'yes', 'Custom board and screen': 'yes', 'No power point': 'yes',
  'Second event': 'yes', 'Host hours': 'num', 'Extra hours': 'num', 'Extra days': 'num', 'Travel fee': 'num',
  'Discount': 'num'
};
const PAYMENT_FIELDS = { 'Date': 'date', 'Invoice no.': 'text', 'Amount': 'num', 'What': 'list:Payment type', 'Paid by or a note': 'text' };
const EXPENSE_FIELDS = { 'Date': 'date', 'What': 'text', 'Type': 'list:Expense type', 'Amount': 'num', 'Invoice no.': 'text', 'Notes': 'text' };
/* A tick by hand on Event day keeps the date it was ticked (27 Nov 2026); an older "Yes" still counts as ticked.
   Four of the seven also go green by themselves in the app, from the money, the designs and the start time. */
const EVENT_FIELDS = {
  'Setup time': 'time', 'Start time': 'time', 'Who is running it': 'text', 'Venue confirmed': 'tick', 'Power sorted': 'tick',
  'Fee paid in full': 'tick', 'Bond paid': 'tick', 'Board design approved': 'tick', 'Start time set': 'tick'
};
const DESIGN_TICKS = { 'Sticker printed': 'tick' };     // ticked on the Event day screen, kept on the Designs tab
/* Version 47: a receipt with an expense. The photo is kept in Drive, in "08 Receipts" > "2026-27 tax year" (the NZ tax year, 1 April
   to 31 March), named "2026-12-09 Bunnings (T-nuts, drill bit) $28.28.jpg"; the Expenses tab keeps its Drive link under "Receipt"
   and the receipt's lines under "Items", one a line ("M6 T-nuts, pack of 20, $14.98"). Both headings are read only when they are
   there; saving a receipt or items needs them. An older expense whose Notes hold "Receipt: <Drive link>" counts as having that
   receipt, and the link moves to the Receipt column the next time the expense is saved. */
const RECEIPTS = { folder: '08 Receipts', link: 'Receipt', items: 'Items', note: 'wmhb receipt', reading: 'wmhb receipt reading (temporary)',
  maxChars: 4000000, nameMost: 80, itemsMost: 30 };
const NOTES_RECEIPT = /(?:^|\s)Receipt:\s*(https?:\/\/\S+)/i;
/* The brief, as the app names each part, and the Designs column it is kept in. */
const BRIEF_FIELDS = {
  names: 'Names or title', line2: 'Second line', defaultWording: 'Default screen wording', thanksWording: 'Thank you wording',
  colours: 'Theme colours', notes: 'Brief notes'
};

/* The public form's event types, as the Settings tab spells them. */
const FORM_TYPES = {
  'Engagement': 'Engagement party', 'Corporate': 'Brand / corporate',
  'Market': 'Market / fair', 'Something else': 'Other celebration'
};

/* ---------- one-off setup, run from the editor ---------- */

/** Run once. Makes the key if there isn't one and shows it in the Execution log. Run again to see it. */
function setUp() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('KEY');
  if (!key) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40);
    props.setProperty('KEY', key);
  }
  if (!props.getProperty('ALERT_TO')) {
    try { props.setProperty('ALERT_TO', Session.getEffectiveUser().getEmail()); } catch (err) { /* set it by hand */ }
  }
  MailApp.getRemainingDailyQuota();           // asks for permission to send the new-enquiry email
  book_().getName();                          // asks for permission to open the tracker
  DriveApp.getRootFolder().getName();         // asks for permission to save brief photos to Drive
  console.log('Your key (treat it like a password): ' + key);
  console.log('New-enquiry emails go to: ' + (props.getProperty('ALERT_TO') || 'nobody yet. Add a script property called ALERT_TO.'));
  console.log('Main client videos folder: ' + (props.getProperty('VIDEOS_FOLDER') ? 'set.' : 'not set yet. Add a script property called VIDEOS_FOLDER holding the folder link.'));
  console.log('Client designs folder: ' + (props.getProperty('DESIGNS_FOLDER') ? 'set.' : 'not set yet. Add a script property called DESIGNS_FOLDER holding the link to 07 Client Designs.'));
  checkTracker();
}

/*
 * Version 43: a weekly copy of the tracker (SHEET_ID, never the old "wmhb business tracker"), in "01 Client Base" > "Backups"
 * (made if missing), named "wmhb tracker backup YYYY-MM-DD". The newest 8 are kept; older ones go to the bin.
 */
const BACKUPS = { base: '01 Client Base', folder: 'Backups', name: 'wmhb tracker backup ', keep: 8 };
function backupTracker() {
  const bases = DriveApp.getFoldersByName(BACKUPS.base);
  if (!bases.hasNext()) throw new Error('Couldn’t find the "' + BACKUPS.base + '" folder in Drive, so no backup was made.');
  const base = bases.next(), found = base.getFoldersByName(BACKUPS.folder), folder = found.hasNext() ? found.next() : base.createFolder(BACKUPS.folder);
  const name = BACKUPS.name + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  DriveApp.getFileById(SHEET_ID).makeCopy(name, folder);
  const files = folder.getFiles(), backups = [];
  while (files.hasNext()) { const f = files.next(); if (!f.isTrashed() && f.getName().indexOf(BACKUPS.name) === 0) backups.push(f); }
  backups.sort((a, b) => b.getDateCreated().getTime() - a.getDateCreated().getTime());
  backups.slice(BACKUPS.keep).forEach(f => f.setTrashed(true));
  console.log('Backed up the tracker as "' + name + '". Backups kept: ' + Math.min(backups.length, BACKUPS.keep) + '.');
  return name;
}
/** Run once from the editor after deploying version 43: a weekly timer for backupTracker. Running it again makes no second one. */
function setUpBackups() {
  const there = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'backupTracker');
  if (!there) ScriptApp.newTrigger('backupTracker').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  const said = there ? 'The weekly tracker backup was already set up.' : 'The weekly tracker backup is set up: every Sunday, about 3am.';
  console.log(said);
  return said;
}
/** Version 68: run once from the editor after the deploy: an hourly timer for labelGmail. Running it again makes no second one. */
function setUpLabels() {
  const there = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'labelGmail');
  if (!there) ScriptApp.newTrigger('labelGmail').timeBased().everyHours(1).create();
  const said = there ? 'The hourly Gmail labels were already set up.' : 'The hourly Gmail labels are set up: once an hour, from now.';
  console.log(said);
  return said;
}
/**
 * Version 71: run once from the editor after the deploy: an edit made by hand on the tracker then moves the stamp on
 * (trackerChanged), so both phones follow it. Until it has been run, opening the app reads the whole tracker, as before (ready_).
 * Running it again makes no second one.
 */
function setUpWatch() {
  const there = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'trackerChanged');
  if (!there) ScriptApp.newTrigger('trackerChanged').forSpreadsheet(SHEET_ID).onChange().create();
  PropertiesService.getScriptProperties().setProperty(READY.watched, 'yes');
  moveStamp_();
  const said = there ? 'The tracker was already watched.' : 'The tracker is watched: an edit made by hand shows in the app.';
  console.log(said);
  return said;
}
/* Version 72: has the version the app talks to answered it yet? Only then may setUpActions take the two old words away, as version 71
   writes New for every public enquiry. One property read each time the app opens. */
const LIVE = { key: 'LIVE_VERSION', version: '72' };
function live_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(LIVE.key) !== LIVE.version) props.setProperty(LIVE.key, LIVE.version);
}
/** The Settings "Enquiry status" list: its sheet, first row, column and words, and the rows it may take (up to anything under it). */
function statusList_() {
  const sheet = tab_(TAB.settings), cells = sheet.getDataRange().getValues(), head = cells.findIndex(row => String(row[1]).trim() === 'Event type');
  const at = head < 0 ? -1 : cells[head].findIndex(heading => String(heading).trim() === 'Enquiry status');
  if (at < 0) throw new Error('The Settings tab has no "Enquiry status" list. Nothing was changed.');
  const under = cells.slice(head + 1, head + 14).map(row => String(row[at]).trim()), end = under.concat('').indexOf(''), next = under.findIndex((word, i) => i > end && word);
  return { sheet: sheet, row: head + 2, column: at + 1, words: under.slice(0, end), room: next < 0 ? 13 : next };
}
/**
 * Version 72: the tracker's side of the action line, Open and Closed. Run from the editor twice; running it again does no harm.
 * 1. Before the deploy, with version 71 live: adds Action, Closed until and Earlier actions at the right edge of Enquiries, and puts Open
 *    and Closed at the top of the Settings "Enquiry status" list, above the words version 71 saves.
 * 2. After the deploy and the merge, once the app has been opened: New and Waiting on response become Open on the rows with nothing in What
 *    happened, both words leave the list, and the Status sentence on How it works and the yellow rule for New follow.
 * It checks first and changes nothing if the Status dropdown wouldn't take the new words. Logs counts, never names.
 */
function setUpActions() {
  const said = withLock_(() => inSave_(() => {
    const tab = enquiryTab_(), sheet = tab.sheet, first = tab.headRow + 1, count = sheet.getMaxRows() - tab.headRow, status = tab.col['Status'];
    const list = statusList_(), second = list.words.includes('Open') && PropertiesService.getScriptProperties().getProperty(LIVE.key) === LIVE.version;
    const words = ['Open', 'Closed'].concat(list.words.filter(word => !['Open', 'Closed'].concat(second ? OPEN_BEFORE : []).includes(word))), out = [];
    const C = SpreadsheetApp.DataValidationCriteria, most = Math.max(words.length, list.words.length), last = list.row + words.length - 1;
    if (words.length > list.room) throw new Error('There is no room for Open and Closed on the Settings "Enquiry status" list. Nothing was changed.');
    const short = sheet.getRange(first, status, count, 1).getDataValidations().filter(line => {
      const rule = line[0], range = rule && rule.getCriteriaType() === C.VALUE_IN_RANGE && rule.getCriteriaValues()[0];
      if (!range) return !!dropdown_(rule) && !['Open', 'Closed'].every(word => dropdown_(rule).includes(word));
      return !rule.getAllowInvalid() && !(range.getSheet().getName() === TAB.settings && range.getColumn() <= list.column && range.getLastColumn() >= list.column && range.getRow() <= list.row && range.getLastRow() >= last);
    }).length;
    if (short) throw new Error('The Status dropdown on Enquiries doesn’t read rows ' + list.row + ' to ' + last + ' of the Settings list (' + short + ' cells). Nothing was changed.');

    const missing = [ACTION.action, ACTION.until, ACTION.earlier].filter(heading => !tab.col[heading]), edge = sheet.getLastColumn(), more = edge + missing.length - sheet.getMaxColumns();
    if (more > 0) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), more);
      onUndo_(() => sheet.deleteColumns(sheet.getMaxColumns() - more + 1, more));
    }
    missing.forEach((heading, i) => {                     // a new column takes after the one beside it, so its look and its cells are set here
      const cells = sheet.getRange(first, edge + 1 + i, count, 1);
      sheet.getRange(tab.headRow, tab.col[GMAIL.thread] || edge).copyTo(sheet.getRange(tab.headRow, edge + 1 + i), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      sheet.getRange(tab.headRow, edge + 1 + i, count + 1, 1).clearDataValidations();
      cells.setNumberFormat(heading === ACTION.until ? 'ddd d mmm yyyy' : '@').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);      // cut, not wrapped: 20 lines would make the row tall
    });
    writeAll_(missing.map((heading, i) => ({ sheet: sheet, row: tab.headRow, column: edge + 1 + i, type: 'value', text: heading })));
    delete headRows[TAB.enquiries];
    out.push(missing.length ? 'Headings added: ' + missing.length + '.' : 'The three headings were already there.');

    if (second) {                                         // the rows first, while the list still has every word
      const rows = sheet.getRange(first, 1, count, tab.width).getValues(), formulas = sheet.getRange(first, status, count, 1).getFormulas(), letter = sheet.getRange(1, status).getA1Notation().replace(/\d+/, '');
      const old = rows.map((line, i) => i).filter(i => OPEN_BEFORE.includes(String(rows[i][status - 1]).trim()) && !String(rows[i][tab.col['What happened'] - 1]).trim() && !formulas[i][0]);
      if (old.length) sheet.getRangeList(old.map(i => letter + (first + i))).setValue('Open');
      out.push('Enquiries set to Open: ' + old.length + '.');
    }
    if (words.join('|') !== list.words.join('|')) {
      writeAll_(Array.from({ length: most }, (_, i) => ({ sheet: list.sheet, row: list.row + i, column: list.column, type: 'value', text: words[i] || '' })));
      out.push('Settings list: ' + words.length + ' statuses now.');
    } else out.push('The Settings list is as it should be.');
    moveStamp_();
    if (second) out.push(statusSentence_(), yellowRule_(sheet, enquiryTab_()));
    else if (list.words.includes('Open')) out.push('The rest waits until version 72 is deployed and the app has been opened once. Then run setUpActions again.');
    return out;
  })).join('\n');
  console.log(said);
  return said;
}
/** The Status sentence on How it works: the one that names Waiting on response. Changed only when there is just one. Says what it did. */
function statusSentence_() {
  const now = 'Status is Open, Closed (they’ll decide later, and Closed until is the day it opens again), Waiting on deposit or Cancelled.', by = ' Change it by hand to: ' + now;
  try {
    const sheet = book_().getSheetByName('How it works'), found = [];
    if (!sheet) return 'There is no How it works tab.' + by;
    const range = sheet.getDataRange(), formulas = range.getFormulas();
    range.getValues().forEach((line, r) => line.forEach((cell, c) => {
      if (typeof cell === 'string' && !formulas[r][c]) cell.split(/(?<=[.!?])\s+|\n/).filter(part => /waiting on response/i.test(part)).forEach(part => found.push({ row: r + 1, column: c + 1, cell: cell, part: part }));
    }));
    if (found.length !== 1) return 'How it works: ' + found.length + ' sentences name Waiting on response, so none was changed.' + (found.length ? by : '');
    sheet.getRange(found[0].row, found[0].column).setValue(found[0].cell.replace(found[0].part, () => now));
    moveStamp_();
    return 'How it works: the Status sentence is changed.';
  } catch (err) { return 'How it works couldn’t be changed.' + by; }
}
/** The yellow rule for a New enquiry: now for an Open one with no action. Says what it did; the rest stands if it can't be changed. */
function yellowRule_(sheet, tab) {
  const letter = heading => '$' + sheet.getRange(1, tab.col[heading]).getA1Notation().replace(/\d+/, ''), status = letter('Status');
  try {
    let changed = 0;
    const rules = sheet.getConditionalFormatRules().map(rule => {
      const when = rule.getBooleanCondition(), custom = when && when.getCriteriaType() === SpreadsheetApp.BooleanCriteria.CUSTOM_FORMULA, was = custom ? String(when.getCriteriaValues()[0]) : '';
      const next = was.replace(/(\$[A-Z]+)(\d+)\s*=\s*"New"/g, (all, column, row) => column === status ? 'AND(' + status + row + '="Open",' + letter(ACTION.action) + row + '="")' : all);
      if (next === was) return rule;
      changed++;
      return rule.copy().whenFormulaSatisfied(next).build();
    });
    if (changed) { sheet.setConditionalFormatRules(rules); moveStamp_(); }
    return 'Yellow rules changed: ' + changed + '.';
  } catch (err) { return 'The yellow rule couldn’t be changed. Set it by hand to: =AND(' + status + '2="Open",' + letter(ACTION.action) + '2="")'; }
}
/** The tracker was edited by hand (Google doesn't run this for the script's own writes). */
function trackerChanged() {
  moveStamp_();
}

/** Run this to lock out an old link. It makes a new key and shows it in the Execution log. */
function newKey() {
  PropertiesService.getScriptProperties().deleteProperty('KEY');
  setUp();
}

/** Run this to see whether the tracker has every tab and heading the app needs. It changes nothing. */
function checkTracker() {
  const found = [];
  try { read_(null, found); } catch (err) { found.push(String((err && err.message) || err)); }
  try {                                       // the design's columns (version 33: Screen file and Sticker file): the app reads without them, but can't save a design
    const designs = bookingTab_(TAB.designs);
    Object.keys(DESIGN_PARTS).filter(key => !DESIGN_PARTS[key].old).forEach(key => { if (!designs.col[DESIGN_PARTS[key].heading]) found.push('The Designs tab is missing its "' + DESIGN_PARTS[key].heading + '" heading.'); });
  } catch (err) { /* the Designs tab itself is reported above */ }
  try {                                       // version 47: the receipt's columns; expenses still read and save without them
    const expenses = listTab_(TAB.expenses);
    [RECEIPTS.link, RECEIPTS.items].forEach(heading => { if (!expenses.col[heading]) found.push('The Expenses tab is missing its "' + heading + '" heading (needed to save receipts).'); });
  } catch (err) { /* the Expenses tab itself is reported above */ }
  try {                                       // version 55: what the app asks; it reads and saves without them, leaving that part out
    const enquiries = enquiryTab_(), expenses = listTab_(TAB.expenses), lists = lists_();
    [LOST.reason, LOST.closed].forEach(heading => { if (!enquiries.col[heading]) found.push('The Enquiries tab is missing its "' + heading + '" heading (needed to keep why an enquiry was cancelled, and when).'); });
    if (!expenses.col[PRODUCT]) found.push('The Expenses tab is missing its "' + PRODUCT + '" heading (needed to keep which product an expense is for).');
    ['Lost reason', 'Product', 'How they found us', 'Review'].forEach(name => { if (!(lists[name] && lists[name].length)) found.push('The Settings tab has no "' + name + '" list, so the app doesn’t ask for it.'); });
  } catch (err) { /* those tabs are reported above */ }
  try {                                       // version 67: the day a booking was cancelled; a cancel saves without it
    if (!bookingTab_(TAB.clients).col[CANCELLED_ON]) found.push('The Clients tab is missing its "' + CANCELLED_ON + '" heading (needed to keep the day a booking was cancelled).');
  } catch (err) { /* the Clients tab itself is reported above */ }
  try {                                       // version 68: an enquiry's alert thread; enquiries save without it
    if (!enquiryTab_().col[GMAIL.thread]) found.push('The Enquiries tab is missing its "' + GMAIL.thread + '" heading (needed to keep each enquiry’s email chain).');
  } catch (err) { /* the Enquiries tab itself is reported above */ }
  try {                                       // version 72: the action line, Open and Closed; without them the app shows neither
    if (!hasActions_(enquiryTab_()) || !(lists_()['Enquiry status'] || []).includes('Open')) found.push('The action line, Open and Closed aren’t on the tracker yet. Run setUpActions.');
  } catch (err) { /* those tabs are reported above */ }
  if (!found.length) console.log('The tracker has every tab and heading the app needs.');
  found.forEach(line => console.log('Check: ' + line));
  return found;
}

/* ---------- the web app ---------- */

function doGet() {
  return ContentService.createTextOutput('wmhb app 2 is running.');
}

/** Reads need the key. Changes need the key and are done one at a time. */
const READS = {
  changed: () => ({ stamp: stamp_() }),                      // version 71: asked every 20 seconds by an open page; opens nothing
  getData: arg => ({ data: (!arg.fresh && ready_()) || read_() }),      // version 71: the ready copy, unless Refresh was tapped (fresh); only ever the tracker, never Drive or Gmail
  listDesignPictures: arg => listDesignPictures_(arg),
  getBriefPhotos: arg => getBriefPhotos_(arg),
  getDesignFiles: arg => getDesignFiles_(arg),
  getDesignBoard: arg => getDesignBoard_(arg),
  readReceipt: arg => readReceipt_(arg),                     // version 47: changes nothing on the tracker
  receiptThumb: arg => receiptThumb_(arg)                    // version 70: changes nothing
};
const CHANGES = {
  setEnquiryStatus: arg => setEnquiryStatus_(arg),
  reachedOut: arg => reachedOut_(arg),                      // version 44
  saveEnquiryNotes: arg => saveEnquiryNotes_(arg),          // version 59
  saveAction: arg => saveAction_(arg),                      // version 72
  addBooking: arg => addBooking_(arg),
  addEnquiry: arg => addEnquiry_(arg),
  addPayment: arg => addPayment_(arg),
  addExpense: arg => addExpense_(arg),
  saveExpense: arg => saveExpense_(arg),                    // version 47
  removeEntries: arg => removeEntries_(arg),
  setContact: arg => setContact_(arg),
  saveClient: arg => saveClient_(arg),
  setEventDay: arg => setEventDay_(arg),
  setPacking: arg => setPacking_(arg),
  saveBrief: arg => saveBrief_(arg),
  addBriefPhoto: arg => addBriefPhoto_(arg),
  setDesignPick: arg => setDesignPick_(arg),
  saveDesignFile: arg => saveDesignFile_(arg),
  saveDesignBoard: arg => saveDesignBoard_(arg),
  setStickerWidth: arg => setStickerWidth_(arg),
  linkDesignFile: arg => linkDesignFile_(arg),
  createBookingDraft: arg => createBookingDraft_(arg),
  createBookedDraft: arg => createBookedDraft_(arg)
};
const has_ = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** The page on GitHub talks to the tracker through here. Body: {k, fn, arg} as JSON text. */
function doPost(e) {
  try {
    const request = JSON.parse(e.postData.contents);
    const arg = request.arg || {}, fn = String(request.fn);
    if (fn === 'enquire') return json_({ ok: true, result: enquire_(arg) });

    requireKey_(request.k);
    if (fn === 'followGmail') return json_({ ok: true, result: followGmail_(arg) });      // version 68: Gmail labels only, no lock
    if (fn === 'lookSent') { checkSentEmails_(0, [].concat(arg.rows || [])); return json_({ ok: true, result: {} }); }      // version 71: no lock while Gmail is asked
    if (fn === 'getData') live_();                               // version 72
    if (has_(READS, fn)) return json_({ ok: true, result: READS[fn](arg) });
    if (has_(CHANGES, fn)) return json_({ ok: true, result: withLock_(() => once_(arg, () => inSave_(() => CHANGES[fn](arg)))) });
    throw new Error('Unknown request.');
  } catch (err) {
    const out = { ok: false, error: String((err && err.message) || err) };
    if (err && err.taken) { out.ask = err.ask; try { out.data = ready_() || read_(); } catch (e) { /* the page's next check brings it */ } }      // version 71: the other phone was first
    return json_(out);
  }
}

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function requireKey_(given) {
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key) throw new Error('The back end has no key yet. Run setUp in the Apps Script editor.');
  if (typeof given !== 'string' || given !== key) { noteWrongKey_(); throw new Error('This link has been replaced. Ask for the current wmhb link.'); }
}

/*
 * Version 43: wrong keys are counted for each hour. From the 20th in an hour, the business account is emailed, at most once a
 * day. There is no lockout: Apps Script can't tell who is calling, so a lockout would let a stranger lock Aadil out, and the key
 * is far too long to guess. The key that was tried is never kept, logged or emailed.
 */
const WRONG_KEYS = { alertAt: 20 };
function noteWrongKey_() {
  try {
    const cache = CacheService.getScriptCache(), now = new Date(), zone = Session.getScriptTimeZone();
    const slot = 'wrongKeys ' + Utilities.formatDate(now, zone, 'yyyy-MM-dd HH'), count = Number(cache.get(slot) || 0) + 1;
    cache.put(slot, String(count), 3900);
    if (count < WRONG_KEYS.alertAt) return;
    const props = PropertiesService.getScriptProperties(), today = Utilities.formatDate(now, zone, 'yyyy-MM-dd');
    if (props.getProperty('WRONG_KEY_ALERTED') === today) return;
    props.setProperty('WRONG_KEY_ALERTED', today);
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'wmhb app: the wrong key was tried',
      'Someone has tried the wmhb app link with the wrong key ' + count + ' times this hour. If that wasn’t you or an old phone, ask Claude for a new key.',
      { name: 'wmhb app' });
  } catch (err) { /* the refusal stands, whatever happens here */ }
}

/** One writer at a time, so two taps can't land in the same row or take the same booking ID. */
function withLock_(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(LOCK_WAIT_MS);
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

/* ---------- version 47: saves that never half-happen ----------
   Every change is one save. Each value is checked before anything is written: the app's own rules (checked_), then the
   target cell's own data validation (checkRules_). Each row's cells then go in together (writeAll_). If a write still fails
   part way, every cell this save changed is put back as it was, on every tab, and what it made or renamed in Drive is undone,
   before the error is answered. A save the app sends again (its answer was lost, or the first try failed) carries the same
   once id, and a save that already went in isn't made a second time. */
let tx_ = null;                               // the save being made in this request: the cells as they were, and what to undo in Drive
function inSave_(work) {
  tx_ = { cells: [], undo: [] };
  try {
    const result = work();
    tx_ = null;
    return result;
  } catch (err) {
    const stuck = undoSave_();
    if (!stuck) throw err;
    throw new Error(String((err && err.message) || err) + ' ' + stuck);
  }
}
/** Puts back every cell the save changed, newest first, then undoes what it did in Drive. Says what it couldn't put back. */
function undoSave_() {
  const t = tx_; tx_ = null;
  if (!t) return '';
  const stuck = [];
  t.cells.reverse().forEach(one => {
    try { one.range.setNumberFormats(one.formats).setValues(one.values); } catch (err) { stuck.push(one.where); }
  });
  t.undo.reverse().forEach(work => { try { work(); } catch (err) { /* the rest is still undone */ } });
  try { if (t.cells.length) moveStamp_(); } catch (err) { /* nothing more to do */ }
  return stuck.length ? 'Some of it couldn’t be put back (' + stuck.join(', ') + '). Tell Aadil.' : '';
}
/** Something a save did in Drive (a new file or folder, a new name, a move), and how to undo it if the save fails. */
function onUndo_(work) {
  if (tx_) tx_.undo.push(work);
}

/* A save the app may send again carries arg.once, made when its sheet opened. Its answer, without the data, is kept for 6 hours. */
const ONCE = { prefix: 'once ', seconds: 21600 };
function once_(arg, work) {
  const id = arg && typeof arg.once === 'string' && /^[\w-]{8,64}$/.test(arg.once) ? arg.once : '';
  if (!id) return work();
  let cache = null, kept = null;
  try { cache = CacheService.getScriptCache(); kept = cache.get(ONCE.prefix + id); } catch (err) { return work(); }      // no cache to hand: the save still goes ahead
  if (kept) {
    const result = JSON.parse(kept);
    result.again = true;                      // already saved: nothing was written this time
    result.data = ready_() || read_();
    return result;
  }
  const result = work(), small = Object.assign({}, result);
  delete small.data;
  try { cache.put(ONCE.prefix + id, JSON.stringify(small), ONCE.seconds); } catch (err) { /* the save stands */ }
  return result;
}

/** Where a write goes: its sheet, row and column, and the heading and tab for messages. */
function spot_(write) {
  if (!write.sheet) write.sheet = write.cell.getSheet();
  if (!write.row) write.row = write.cell.getRow();
  if (!write.column) write.column = write.cell.getColumn();
  if (!write.tab) write.tab = write.sheet.getName();
  return write;
}
/**
 * The writes, one row of one tab at a time, each split into runs of side-by-side cells (a formula column between two typed
 * columns is never written, so it splits the run). whole = one span per row, gaps and all, for reading the rules. A later write
 * to the same cell wins.
 */
function runsOf_(writes, whole) {
  const rows = [], byKey = {};
  writes.forEach(write => {
    spot_(write);
    const key = write.tab + '|' + write.row;
    if (!byKey[key]) { byKey[key] = { sheet: write.sheet, row: write.row, cells: {} }; rows.push(byKey[key]); }
    byKey[key].cells[write.column] = write;
  });
  const runs = [];
  rows.forEach(line => {
    const columns = Object.keys(line.cells).map(Number).sort((a, b) => a - b);
    columns.forEach(column => {
      const last = runs.length && runs[runs.length - 1];
      if (last && last.sheet === line.sheet && last.row === line.row && (whole || column === last.first + last.width)) {
        last.width = column - last.first + 1; last.writes.push(line.cells[column]);
      } else runs.push({ sheet: line.sheet, row: line.row, first: column, width: 1, writes: [line.cells[column]] });
    });
  });
  return runs;
}

/** The words a cell's dropdown takes (a list, or a range of cells), or null when it has none, or one that only warns. */
function dropdown_(rule) {
  if (!rule || rule.getAllowInvalid()) return null;
  const C = SpreadsheetApp.DataValidationCriteria, kind = rule.getCriteriaType(), args = rule.getCriteriaValues() || [];
  if (kind === C.VALUE_IN_LIST) return (args[0] || []).map(String);
  if (kind === C.VALUE_IN_RANGE && args[0] && args[0].getDisplayValues) return [].concat.apply([], args[0].getDisplayValues()).map(String).filter(Boolean);
  return null;
}
/**
 * Checks every write against its cell's own data validation, before anything is written. A rule that only warns lets anything
 * in. A dropdown (a list, or a range of cells) and a tick box are checked here, and a number rule for a number; any other rule
 * (a custom formula, say) is left to the sheet, and if it refuses the value the save is put back.
 */
function checkRules_(writes) {
  const C = SpreadsheetApp.DataValidationCriteria;
  runsOf_(writes.filter(write => write.text !== '' && write.type !== 'now'), true).forEach(span => {
    const rules = span.sheet.getRange(span.row, span.first, 1, span.width).getDataValidations()[0];
    span.writes.forEach(write => {
      const rule = rules[write.column - span.first];
      if (!rule || rule.getAllowInvalid()) return;
      const kind = rule.getCriteriaType(), args = rule.getCriteriaValues() || [], text = String(write.text).trim();
      const where = (write.heading || 'That cell') + ' (row ' + write.row + ' of the ' + write.tab + ' tab)';
      const allowed = dropdown_(rule);
      if (kind === C.CHECKBOX) throw new Error(where + ' is a tick box, so "' + text + '" can’t go in it. Nothing was changed. Tell Aadil.');
      if (allowed && !allowed.some(option => option.trim().toLowerCase() === text.toLowerCase())) {
        throw new Error('"' + text + '" isn’t an option for ' + where + '. Nothing was changed. Tell Aadil.');
      }
      if (write.type === 'num') {
        const n = Number(text), a = Number(args[0]), b = Number(args[1]);
        const fails = (kind === C.NUMBER_BETWEEN && (n < a || n > b)) || (kind === C.NUMBER_NOT_BETWEEN && n >= a && n <= b) ||
          (kind === C.NUMBER_GREATER_THAN && !(n > a)) || (kind === C.NUMBER_GREATER_THAN_OR_EQUAL_TO && !(n >= a)) ||
          (kind === C.NUMBER_LESS_THAN && !(n < a)) || (kind === C.NUMBER_LESS_THAN_OR_EQUAL_TO && !(n <= a)) ||
          (kind === C.NUMBER_EQUAL_TO && n !== a) || (kind === C.NUMBER_NOT_EQUAL_TO && n === a);
        if (fails) throw new Error(text + ' is outside what ' + where + ' takes. Nothing was changed. Tell Aadil.');
      }
    });
  });
}

/**
 * Writes a save's cells: every value checked against its cell's rule first, then each run of side-by-side cells on a row in one
 * go. What each cell held before is kept, so a failure part way puts it all back (inSave_). Version 71: then the stamp moves on.
 */
function writeAll_(writes) {
  const list = (writes || []).filter(Boolean);
  if (!list.length) return;
  checkRules_(list);
  runsOf_(list).forEach(run => {
    const range = run.sheet.getRange(run.row, run.first, 1, run.width);
    const values = range.getValues()[0], formats = range.getNumberFormats()[0];
    if (tx_) tx_.cells.push({ range: range, values: [values.slice()], formats: [formats.slice()], where: run.sheet.getName() + ' row ' + run.row });
    const nextValues = values.slice(), nextFormats = formats.slice();
    run.writes.forEach(write => {
      const i = write.column - run.first, put = prepared_(write, formats[i]);
      nextValues[i] = put.value; nextFormats[i] = put.format;
    });
    range.setNumberFormats([nextFormats]).setValues([nextValues]);   // the format first, so a plain-text cell keeps a phone number's leading 0
  });
  moveStamp_();
}

/** One write as the value and number format its cell gets. format = the cell's format now. */
function prepared_(write, format) {
  const text = write.text, plain = /^(general|0\.?#*)$/i.test(String(format || 'General'));
  if (write.type === 'now') return { value: new Date(), format: 'd mmm yyyy h:mm' };
  if (text === '') return { value: '', format: format };                       // cleared: the cell keeps its dropdown and its look
  if (write.type === 'num') return { value: Math.round(Number(text) * 100) / 100, format: format };
  if (write.type === 'date' || (write.type === 'tick' && /^\d{4}-\d{2}-\d{2}$/.test(text))) {
    const parts = text.split('-').map(Number);
    return { value: serial_(parts[0], parts[1], parts[2]), format: plain ? 'ddd d mmm yyyy' : format };
  }
  if (write.type === 'time') {
    const parts = text.split(':').map(Number);
    if (format === '@') return { value: (parts[0] % 12 || 12) + ':' + ('0' + parts[1]).slice(-2) + (parts[0] < 12 ? ' am' : ' pm'), format: format };
    return { value: (parts[0] * 60 + parts[1]) / 1440, format: plain ? 'h:mm am/pm' : format };      // a sheet keeps a time as a part of a day
  }
  if (write.type === 'text' || write.type === 'lines') return { value: text, format: '@' };   // plain text, so a phone number keeps its leading 0 (and notes their lines)
  return { value: text, format: format };
}

/* ---------- the tracker ---------- */

let book;                                     // opened once per request
const tabs = {};
const headRows = {};                          // each tab's heading row, looked up once per request

function book_() {
  if (!book) book = SpreadsheetApp.openById(SHEET_ID);
  return book;
}

function tab_(name) {
  if (!tabs[name]) {
    tabs[name] = book_().getSheetByName(name);
    if (!tabs[name]) throw new Error('The "' + name + '" tab is missing from the tracker. Tell Aadil.');
  }
  return tabs[name];
}

/** A heading as the app reads it: tidy spaces, and no "(auto)" note on the end. */
function heading_(cell) {
  return String(cell).replace(/\s+/g, ' ').replace(/\s*\(auto[^)]*\)\s*$/i, '').trim();
}

/** Maps each heading in a row of cells to its column number (1 = column A). */
function columnsOf_(headings) {
  const col = {};
  headings.forEach((heading, i) => {
    const text = heading_(heading);
    if (text && !(text in col)) col[text] = i + 1;
  });
  return col;
}

/** A tab with a heading row: its sheet, where the headings are, and its columns. marks = headings that row must hold. */
function headed_(name, marks) {
  if (headRows[name]) return headRows[name];
  const sheet = tab_(name), width = sheet.getLastColumn();
  if (!width) throw new Error('The ' + name + ' tab is empty. Tell Aadil.');
  const top = sheet.getRange(1, 1, Math.min(10, sheet.getMaxRows()), width).getValues();
  const at = top.findIndex(row => { const row_ = row.map(heading_); return marks.every(mark => row_.includes(mark)); });
  if (at < 0) throw new Error('Could not find the "' + marks[0] + '" heading on the ' + name + ' tab. Tell Aadil.');
  headRows[name] = { sheet: sheet, name: name, headRow: at + 1, col: columnsOf_(top[at]), width: width, headings: top[at].map(heading_) };
  return headRows[name];
}

/** Clients, Money, Event day, Videos or Designs: the same row is the same booking on each. */
function bookingTab_(name) {
  return headed_(name, ['Booking ID']);
}

/** Payments or Expenses: a plain list. */
function listTab_(name) {
  return headed_(name, ['Date', 'Amount']);
}

function enquiryTab_() {
  const tab = headed_(TAB.enquiries, ['Received', 'Name']);
  HEADINGS['Enquiries'].filter(heading => !NEWER_ENQUIRY_FIELDS.includes(heading)).forEach(heading => {
    if (!tab.col[heading]) throw new Error('The Enquiries tab is missing its "' + heading + '" heading. Tell Aadil.');
  });
  return tab;
}

/** Throws unless the tab has that heading. */
function need_(tab, heading) {
  if (!tab.col[heading]) throw new Error('The ' + tab.name + ' tab is missing its "' + heading + '" heading. Nothing was changed. Tell Aadil.');
  return tab.col[heading];
}

/** The dropdown lists from Settings, and the packages from Prices. */
function lists_() {
  const lists = { packages: [] };

  const settings = tab_(TAB.settings).getDataRange().getValues();
  const head = settings.findIndex(row => String(row[1]).trim() === 'Event type');
  if (head >= 0) {
    const options = settings.slice(head + 1, head + 14);
    settings[head].forEach((heading, c) => {
      const name = String(heading).trim();
      if (name) lists[name] = options.map(row => String(row[c]).trim()).filter(Boolean);
    });
  }

  const prices = tab_(TAB.prices).getDataRange().getValues();
  const top = prices.findIndex(row => String(row[1]).trim() === 'Package');
  if (top >= 0) {
    const priceAt = prices[top].findIndex(heading => String(heading).trim() === 'Price');
    /* a package row has Yes or No under Bond?: the list stops at the first row that doesn't (a note follows the last package,
       then the Extras table, with no empty row between). Without a Bond? heading, it stops at the first empty row as before. */
    const bondAt = prices[top].findIndex(heading => /bond/i.test(String(heading)));
    for (let r = top + 1; r < prices.length && String(prices[r][1]).trim() && (bondAt < 0 || /^(yes|no)$/i.test(String(prices[r][bondAt]).trim())); r++) {
      const price = priceAt < 0 ? '' : prices[r][priceAt];
      lists.packages.push({ name: String(prices[r][1]).trim(), price: price !== '' && isFinite(Number(price)) ? Number(price) : null });
    }
  }
  return lists;
}

/** The options for one dropdown: from Settings, or the spare list if Settings has none. */
function options_(lists, name) {
  return lists[name] && lists[name].length ? lists[name] : (SPARE_LISTS[name] || []);
}

function today_() {
  return Utilities.formatDate(new Date(), book_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
}

/* ---------- two phones in step, and a ready copy (version 71) ----------
   The stamp says which state of the tracker an answer is from. It is new after every write (writeAll_, once the cells are in), a
   save that was put back, the public form and an edit made by hand (setUpWatch), and it ends with the day where the tracker is,
   as the Status formulas change at midnight. An open page asks for it every 20 seconds (changed) and reads again when it isn't
   the one it has. A new id each time, not a count: two changes at the same moment can never end up as one.
   Every whole read leaves its answer in the script's cache, squeezed, with the stamp taken before it began, so a change made
   while it was reading makes it old. getData gives that copy while its stamp is still the newest; if not, or when Google has
   emptied the cache, the tracker is read. The copy is only ever given to a request with the key, as read_'s answer is. */
const READY = { stamp: 'STAMP', watched: 'WATCHED', copy: 'ready copy', seconds: 21600 };
/** The stamp as it is now: '' before the first one. Opens nothing but the script's own properties. */
function stamp_() {
  const kept = String(PropertiesService.getScriptProperties().getProperty(READY.stamp) || '').split(' ');      // the id and the tracker's time zone
  return kept[1] ? kept[0] + ' ' + Utilities.formatDate(new Date(), kept[1], 'yyyy-MM-dd') : '';
}
/** What was written goes in first, so nobody can read the old cells under the new stamp. Gives back the new stamp. */
function moveStamp_() {
  SpreadsheetApp.flush();
  PropertiesService.getScriptProperties().setProperty(READY.stamp, Utilities.getUuid() + ' ' + book_().getSpreadsheetTimeZone());
  return stamp_();
}
/** The ready copy, if it is still the newest; null when it isn't, there is none, or edits by hand aren't watched yet (setUpWatch). */
function ready_() {
  try {
    const kept = PropertiesService.getScriptProperties().getProperty(READY.watched) && CacheService.getScriptCache().get(READY.copy);
    if (!kept) return null;
    const data = JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(kept), 'application/x-gzip')).getDataAsString());
    if (data.stamp !== stamp_()) return null;
    data.readAt = Date.now();
    return data;
  } catch (err) { return null; }               // the tracker is read instead
}
/** Keeps a whole read as the ready copy, unless something changed meanwhile or a part of the tracker couldn't be read. */
function keepReady_(data) {
  try {
    if (data.problems.length || data.stamp !== stamp_()) return;
    CacheService.getScriptCache().put(READY.copy, Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(data))).getBytes()), READY.seconds);
  } catch (err) { /* no ready copy this time */ }
}
/**
 * Every hour (labelGmail): a new ready copy, so the first open of the morning is quick too. If the tracker isn't as the copy had
 * it (an edit Google didn't tell us of, such as one made by another program), the stamp moves on, so open pages follow.
 */
function freshCopy_() {
  try {
    const kept = ready_(), now = read_(), text = data => JSON.stringify(Object.assign({}, data, { readAt: 0 }));
    if (kept && kept.stamp === now.stamp && text(kept) !== text(now)) { moveStamp_(); read_(); }
  } catch (err) { /* the next open reads the tracker */ }
}
/** Why nothing was written when the other phone was first: the answer brings the tracker as it is now (doPost). ask = the page asks
    whether to do it all the same. */
const taken_ = (words, ask) => Object.assign(new Error(words), { taken: true, ask: !!ask });
const dayWords_ = iso => iso === today_() ? ' today' : /^\d{4}-\d{2}-\d{2}$/.test(iso) ? ' on ' + Number(iso.slice(8)) + ' ' + MONTH_NAMES[Number(iso.slice(5, 7)) - 1] : '';
const dayOf_ = value => isDate_(value) ? Utilities.formatDate(value, book_().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '';

/* ---------- reading ---------- */

/**
 * Everything every screen shows, in one read. Pass the lists in if they have already been read.
 * Anything the tracker is missing is listed in problems, and the rest is still read.
 */
function read_(lists, problems) {
  const stamp = stamp_() || moveStamp_(), timeZone = book_().getSpreadsheetTimeZone();
  const day = value => isDate_(value) ? Utilities.formatDate(value, timeZone, 'yyyy-MM-dd') : '';
  const wrong = problems || [];
  const tryTo = (work, otherwise) => {
    try { return work(); } catch (err) { wrong.push(String((err && err.message) || err)); return otherwise; }
  };

  const all = lists || lists_();
  const dropdowns = Object.assign({}, all);
  delete dropdowns.packages;
  if (!dropdowns['Event type']) wrong.push('Could not find the dropdown lists on the Settings tab.');
  if (!all.packages.length) wrong.push('Could not find the packages on the Prices tab.');

  const data = {
    readAt: Date.now(),
    stamp: stamp,                                          // version 71
    today: Utilities.formatDate(new Date(), timeZone, 'yyyy-MM-dd'),
    bookings: readBookings_(day, wrong),
    enquiries: tryTo(() => readEnquiries_(day, wrong), []),
    payments: tryTo(() => readPayments_(day, wrong), []),
    expenses: tryTo(() => readExpenses_(day, wrong), []),
    reports: tryTo(() => readReports_(), null),
    lists: dropdowns,
    packages: all.packages,
    prices: tryTo(() => tab_(TAB.prices).getDataRange().getDisplayValues(), []),   // the Prices tab as it reads, from A1
    packing: PACKING,
    videosFolder: String(PropertiesService.getScriptProperties().getProperty('VIDEOS_FOLDER') || ''),
    pay: tryTo(() => payDetails_(), payDetails_.none()),   // version 39: for the invoice; read_ only ever answers a request with the key
    gmail: gmailReady_(),                                  // version 40: false until Aadil runs approveGmail
    problems: wrong
  };
  keepReady_(data);
  return data;
}

/*
 * Version 39: how a client pays, for the invoice and the agreement. The Settings tab's "How to pay" block holds a label in column
 * B and its value in C: Bank, Account name, Account number, Signed by. They are found by their labels (under "How to pay" when
 * that heading is there), not by row. Only read_ gives them out, and read_ answers only requests that carry the key: never the
 * public enquiry form. Nothing about them is in this file.
 */
const PAY_LABELS = { bank: 'Bank', accountName: 'Account name', accountNumber: 'Account number', signedBy: 'Signed by', phone: 'Phone',      // Phone: version 40's email signature
  signer2: 'Second signer', signer2Phone: 'Second signer phone' };      // version 69: who else can sign the emails (the invoice and agreement keep Signed by)
function payDetails_() {
  const rows = tab_(TAB.settings).getDataRange().getDisplayValues(), label = row => String(row[1] == null ? '' : row[1]).trim().toLowerCase();
  const from = Math.max(0, rows.findIndex(row => label(row) === 'how to pay')), out = payDetails_.none();
  Object.keys(PAY_LABELS).forEach(key => {
    const at = rows.findIndex((row, r) => r >= from && label(row) === PAY_LABELS[key].toLowerCase());
    if (at >= 0) out[key] = String(rows[at][2] == null ? '' : rows[at][2]).trim();
  });
  return out;
}
payDetails_.none = () => ({ bank: '', accountName: '', accountNumber: '', signedBy: '', phone: '', signer2: '', signer2Phone: '' });

/* Version 49: the day the date is held until for the deposit, typed on the Money tab when it differs from the worked-out day
   (the day the booking email went plus the Prices tab's "Date held for (days)"). Read when the heading is there; saving needs it. */
const HOLD_UNTIL = 'Hold until';

/*
 * Version 40: the booking email, made as a draft in the business account's Gmail (the script runs as it). It is never sent from
 * here: Aadil checks it in Gmail and presses send. The app makes the words and the two PDFs; the email goes to the booking's
 * Email on the tracker. Money "Booking email" keeps the draft's id and its thread's id; once that thread has a sent message,
 * its date goes under Money "Invoice sent" and the two PDFs are filed in 02 Client Invoices, in a folder "NNN, Name".
 */
const EMAIL = { heading: 'Booking email', sent: 'Invoice sent', from: 'What My Husband Builds', invoices: '02 Client Invoices',
  notApproved: 'Gmail isn’t approved yet. Ask Claude chat for the two-minute steps.' };
const gmailRefused_ = err => /permission|authori[sz]/i.test(String((err && err.message) || err));
/* The Money "Booking email" cell: "draft:… thread:…" (version 40), then the You're booked draft (version 41): "booked:… bookedThread:…
   bookedAt:… bookedSent:…". Version 68: "enquiry:…", the enquiry's email chain, put there when the booking is made from it, and
   "draftAt:…", when the booking email's draft was made. Version 69: "by:1" or "by:2", who signed the booking email (Signed by, or
   Second signer), so the locked in email starts on them. No other heading is needed. */
const EMAIL_PARTS = ['draft', 'thread', 'booked', 'bookedThread', 'bookedAt', 'bookedSent', 'enquiry', 'draftAt', 'by'];
const emailIds_ = text => EMAIL_PARTS.reduce((out, k) => { const m = new RegExp('(?:^|\\s)' + k + ':(\\S+)').exec(String(text == null ? '' : text)); out[k] = m ? m[1] : ''; return out; }, {});
const emailCell_ = ids => EMAIL_PARTS.filter(k => ids[k]).map(k => k + ':' + ids[k]).join(' ');

/** Run this once from the editor to approve Gmail (the booking email's drafts). It only reads the account's aliases. */
function approveGmail() {
  GmailApp.getAliases();
  return 'Gmail is approved.';
}
/** Whether Gmail can be used yet: asked again on each read until it can, then remembered, so a read never waits on Gmail (version
    71), until the hourly run finds it refused. */
function gmailReady_() {
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('GMAIL_OK')) return true;
    GmailApp.getAliases(); props.setProperty('GMAIL_OK', 'yes'); return true;
  } catch (err) { return false; }
}
/**
 * arg = {row, id, subject, plain, html, files: [{name, data (base64)}], replace}. Makes the draft to the booking's email, with
 * the two PDFs as its only attachments. A draft already made for the booking: {exists: true}, unless replace, which deletes it
 * first, so there is one draft per client. Never sends.
 * Version 68: a reply in the client's own chain when there is one (chainOf_), addressed to the booking's Email and nobody else,
 * with no quoted history; otherwise a new email with the page's subject, as before. Version 69: arg.by = 1 or 2, who signed it.
 */
function createBookingDraft_(arg) {
  const row = bookingRow_(arg), clients = bookingTab_(TAB.clients), money = sideTab_(TAB.money);
  const to = String(clients.sheet.getRange(row, need_(clients, 'Email')).getDisplayValue()).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('This booking has no email on the tracker. Add it in Details first.');
  const cell = checked_(money, row, [{ heading: EMAIL.heading, type: 'text', text: '' }], lists_())[0];
  const files = Array.isArray(arg.files) ? arg.files : [], subject = tidy_(arg.subject, 200);
  const plain = String(arg.plain == null ? '' : arg.plain).slice(0, 20000), html = String(arg.html == null ? '' : arg.html).slice(0, 60000);
  if (!subject || !plain.trim() || !html.trim() || files.length !== 2 || files.some(f => !/\.pdf$/i.test(String(f && f.name)) || !f.data)) throw new Error('The booking email needs its words and the two PDFs.');
  const attachments = files.map(f => Utilities.newBlob(Utilities.base64Decode(String(f.data)), 'application/pdf', tidy_(f.name, 150)));
  const was = emailIds_(cell.cell.getDisplayValue());
  try {
    if (was.draft) {
      if (!arg.replace) return { exists: true, draft: was.draft };
      try { GmailApp.getDraft(was.draft).deleteDraft(); } catch (err) { if (gmailRefused_(err)) throw err; /* already sent or deleted */ }
    }
    const made = draftTo_(to, subject, plain, { htmlBody: html, attachments: attachments, name: EMAIL.from }, chainOf_(row, was, to));
    const by = arg.by === 2 || arg.by === 1 ? String(arg.by) : was.by;      // version 69: a page from before it sends none
    cell.text = emailCell_(Object.assign(was, { draft: made.id, thread: made.thread, draftAt: String(Date.now()), by: by })); writeValue_(cell);      /* a locked in draft's parts are kept */
    return { draft: made.id, thread: made.thread, reply: made.reply, data: read_() };
  } catch (err) {
    if (gmailRefused_(err)) throw new Error(EMAIL.notApproved);
    throw err;
  }
}
/**
 * Version 41: the You're booked email, once the deposit is in. arg = {row, id, plain, html, files: [the updated invoice], replace}.
 * A draft reply in the booking email's thread, to its last sent message, so its subject stays the thread's; with no sent thread
 * (no booking email, never sent, or gone), a new draft to the booking's email. Only the invoice is attached. A You're booked draft
 * already made: {exists: true}, unless replace, which deletes it first. Never sends.
 * Version 68: the reply is addressed to the booking's Email and nobody else, as the booking email is; with no booking email
 * thread, the enquiry's chain or the client's own address (chainOf_). Version 69, the locked in email: with no chain at all, a new
 * email with the page's subject (arg.subject) when it sends one.
 */
const BOOKED_SUBJECT = 'You’re booked: your wmhb video guestbook';
function createBookedDraft_(arg) {
  const row = bookingRow_(arg), clients = bookingTab_(TAB.clients), money = sideTab_(TAB.money);
  const to = String(clients.sheet.getRange(row, need_(clients, 'Email')).getDisplayValue()).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('This booking has no email on the tracker. Add it in Details first.');
  const cell = checked_(money, row, [{ heading: EMAIL.heading, type: 'text', text: '' }], lists_())[0];
  const files = Array.isArray(arg.files) ? arg.files : [];
  const plain = String(arg.plain == null ? '' : arg.plain).slice(0, 20000), html = String(arg.html == null ? '' : arg.html).slice(0, 60000);
  if (!plain.trim() || !html.trim() || files.length !== 1 || !/\.pdf$/i.test(String(files[0] && files[0].name)) || !files[0].data) throw new Error('The locked in email needs its words and the updated invoice.');
  const options = { htmlBody: html, attachments: [Utilities.newBlob(Utilities.base64Decode(String(files[0].data)), 'application/pdf', tidy_(files[0].name, 150))], name: EMAIL.from };
  const ids = emailIds_(cell.cell.getDisplayValue());
  try {
    if (ids.booked) {
      if (!arg.replace) return { exists: true, draft: ids.booked };
      try { GmailApp.getDraft(ids.booked).deleteDraft(); } catch (err) { if (gmailRefused_(err)) throw err; /* already sent or deleted */ }
    }
    const made = draftTo_(to, tidy_(arg.subject, 200) || BOOKED_SUBJECT, plain, options, ids.thread || chainOf_(row, ids, to));
    Object.assign(ids, { booked: made.id, bookedThread: made.thread, bookedAt: String(Date.now()), bookedSent: '' });
    cell.text = emailCell_(ids); writeValue_(cell);
    return { draft: ids.booked, thread: made.thread, reply: made.reply, data: read_() };
  } catch (err) {
    if (gmailRefused_(err)) throw new Error(EMAIL.notApproved);
    throw err;
  }
}
/** The day a You're booked draft went: '' while it is still a draft (or nothing from us to the client has gone in its thread since
    it was made). Version 68: to = the booking's Email, us = our own addresses (us_). */
function bookedSentDay_(ids, zone, to, us) {
  try { if (GmailApp.getDraft(ids.booked)) return ''; } catch (err) { if (gmailRefused_(err)) throw err; /* the draft is gone: sent, or deleted */ }
  const since = Number(ids.bookedAt) || 0;
  const thread = GmailApp.getThreadById(ids.bookedThread || ids.thread); if (!thread) return '';
  const mine = thread.getMessages().filter(m => !m.isDraft() && m.getDate().getTime() >= since - 60000 && fromUs_(m, us) && addresses_(m.getTo()).includes(to));
  return mine.length ? Utilities.formatDate(mine[mine.length - 1].getDate(), zone, 'yyyy-MM-dd') : '';
}
/**
 * Every hour by labelGmail (stop = when to stop, version 71), after a save that moves a client on (followGmail_), at most every 5
 * minutes, and when the app opens or comes back with a draft waiting (lookSent, version 71: only = those bookings' rows); never on a
 * read, as it can wait on Gmail and Drive (version 71). Each booking with a draft's thread and no "Invoice sent" date gets the date
 * its email went, once that thread has it, and its two PDFs are filed. Quiet when it can't. Gives back true when it stopped before
 * the end.
 * Version 68: the booking email can be a reply in the enquiry's chain, whose first message is the alert itself, so the sent email
 * is the one from us, to the booking's Email, sent after the draft was made (draftAt, when kept), with a PDF attached.
 * Version 69, in the hourly run only: when the kept thread has no sent invoice (the email went from another chain, finished by
 * hand), the first email from us to the booking's Email with a PDF named with its invoice number (sentByInvoice_).
 */
function checkSentEmails_(stop, only) {
  try {
    const cache = CacheService.getScriptCache();
    if (!stop && !only) {
      if (cache.get('sentChecked')) return;
      cache.put('sentChecked', '1', 300);
    }
    const clients = bookingTab_(TAB.clients), money = sideTab_(TAB.money);
    if (!money.col[EMAIL.heading] || !money.col[EMAIL.sent]) return;
    const first = clients.headRow + 1, count = LAST_BOOKING_ROW - clients.headRow, zone = book_().getSpreadsheetTimeZone();
    const ids = money.sheet.getRange(first, money.col[EMAIL.heading], count, 1).getDisplayValues();
    const sent = money.sheet.getRange(first, money.col[EMAIL.sent], count, 1).getDisplayValues();
    const emails = clients.sheet.getRange(first, need_(clients, 'Email'), count, 1).getDisplayValues();
    const invoices = money.sheet.getRange(first, need_(money, 'Invoice no.'), count, 1).getDisplayValues().map(v => String(v[0]).trim());
    const address = i => String(emails[i][0]).trim().toLowerCase();
    let us = null;
    for (let i = 0; i < count; i++) {
      const part = emailIds_(ids[i][0]), to = address(i);
      if ((!part.thread && !part.booked) || (only && !only.includes(first + i))) continue;
      if (stop && Date.now() > stop) return true;
      try { us = us || us_(); } catch (err) { return; }
      if (part.booked && !part.bookedSent) {                 /* version 41: the You're booked draft, once it has gone */
        let day = '';
        try { day = bookedSentDay_(part, zone, to, us); } catch (err) { if (gmailRefused_(err)) return; }
        if (day) noteSent_(first + i, 'booked', part.booked, day);
      }
      const thread = part.thread;
      if (!thread || String(sent[i][0]).trim()) continue;
      let message = null;
      try { const found = GmailApp.getThreadById(thread); message = found ? sentInvoice_(found, to, Number(part.draftAt) || 0, us) : null; }
      catch (err) { if (gmailRefused_(err)) return; /* the thread is gone */ }
      if (!message && stop) {
        const others = invoices.filter((n, j) => j !== i && n && address(j) === to);      // another booking's on the same address
        try { message = sentByInvoice_(to, invoices[i], others, us); } catch (err) { if (gmailRefused_(err)) return; }
      }
      if (!message) continue;
      if (noteSent_(first + i, 'draft', part.draft, Utilities.formatDate(message.getDate(), zone, 'yyyy-MM-dd'))) fileInvoices_(first + i, message);      // the date first, so two at once never file them twice
    }
  } catch (err) { /* the next hour tries again */ }
}
/**
 * Version 71: writes the day an email went, under the lock, which is never held while Gmail is asked. The cells are read again first:
 * the other phone may have written the day, or made the draft again, meanwhile. which = 'draft' or 'booked', id = that draft's. True
 * when it wrote.
 */
function noteSent_(row, which, id, day) {
  return withLock_(() => {
    const booked = which === 'booked', items = [{ heading: EMAIL.heading, type: 'text', text: '' }, { heading: EMAIL.sent, type: 'date', text: day }];
    const cells = checked_(sideTab_(TAB.money), row, items, lists_()), ids = emailIds_(cells[0].cell.getDisplayValue());
    if (ids[which] !== id || (booked ? ids.bookedSent : String(cells[1].cell.getDisplayValue()).trim())) return false;
    if (booked) cells[0].text = emailCell_(Object.assign(ids, { bookedSent: day }));
    writeValue_(cells[booked ? 0 : 1]);
    return true;
  });
}
/** Version 68: the booking email as it went: from us, to the client, not before its draft was made (since, when kept), with a PDF. */
function sentInvoice_(thread, to, since, us) {
  return thread.getMessages().find(m => !m.isDraft() && (!since || m.getDate().getTime() >= since - 60000) && fromUs_(m, us) &&
    addresses_(m.getTo()).includes(to) && m.getAttachments().some(a => /\.pdf$/i.test(a.getName()))) || null;
}
/**
 * Version 69: the booking email that went from another chain: the first email from us (not a draft) to the client's address, with
 * a PDF whose name has this booking's invoice number (INV-0031, never INV-00310) and none with another booking's at that address,
 * so an address two bookings share is settled by the file name alone. null without an invoice number, or when there is none.
 */
function sentByInvoice_(to, invoice, others, us) {
  if (!/^INV-\d+$/i.test(invoice) || !/^[\w.+'-]+@[\w.-]+\.\w+$/.test(to)) return null;
  const named = n => new RegExp('(?:^|[^a-z0-9])' + n + '(?![0-9])', 'i'), mine = named(invoice), theirs = others.map(named);
  const found = [];
  GmailApp.search('to:' + to + ' has:attachment filename:pdf', 0, 20).forEach(t => t.getMessages().forEach(m => {
    if (m.isDraft() || !fromUs_(m, us) || !addresses_(m.getTo()).includes(to)) return;
    const pdfs = m.getAttachments().map(a => a.getName()).filter(n => /\.pdf$/i.test(n));
    if (pdfs.some(n => mine.test(n)) && !pdfs.some(n => theirs.some(r => r.test(n)))) found.push(m);
  }));
  return found.sort((a, b) => a.getDate().getTime() - b.getDate().getTime())[0] || null;
}
/** 02 Client Invoices: the script property INVOICES_FOLDER (a link or an id) if set, otherwise found by its name. */
function invoicesFolder_() {
  const said = String(PropertiesService.getScriptProperties().getProperty('INVOICES_FOLDER') || '').trim(), id = folderId_(said) || (/^[-\w]{20,}$/.test(said) ? said : '');
  if (id) return DriveApp.getFolderById(id);
  const found = DriveApp.getFoldersByName(EMAIL.invoices);
  return found.hasNext() ? found.next() : null;
}
/** The sent email's PDFs, in 02 Client Invoices > "NNN, Name" (made if missing); one already there by that name isn't added again. */
function fileInvoices_(row, message) {
  try {
    const top = invoicesFolder_(); if (!top) return;
    const name = clientFolderName_(row), same = top.getFoldersByName(name), folder = same.hasNext() ? same.next() : top.createFolder(name);
    message.getAttachments().filter(a => /\.pdf$/i.test(a.getName())).forEach(a => { if (!folder.getFilesByName(a.getName()).hasNext()) folder.createFile(a.copyBlob()); });
  } catch (err) { /* the PDFs stay in the sent email */ }
}

/* ---------- Gmail follows the app (version 68) ---------- */

/*
 * Each client's threads carry one stage label, as the app has them (Clients/1 Enquiries to Clients/6 Enquiries that booked).
 * Moving a thread takes the other five off; it is archived once, when it moves to 4, 5 or 6 (or, while it has an unread
 * message, at the first hourly run after it has been read), and comes back to the inbox when it is set back to 1, 2 or 3. Every
 * booking's thread also gets the plain "Clients" label, which stays. Open clients (1 to 3) get two flags while they apply:
 * Needs a reply, and Says they've paid. No other label is touched, and nothing is sent, deleted or marked as read. Which thread
 * is whose, in order: (1) the tracker's ids, (2) for a booking, threads to or from its Email, not older than its enquiry, never
 * one labelled Outreach, (3) for an enquiry from before version 68 with no id, its alert, by subject, name and time. One thread
 * is one client's: an id the tracker gives two clients, or an address two bookings share, leaves the thread alone. labelGmail
 * runs every hour (setUpLabels), followGmail after a save that changes a stage, for that client, and previewLabels shows what
 * labelGmail would change, as counts. Script properties keep, for each client, the stage last labelled, the threads found and
 * those waiting to be read before they are archived ("gm " and its key), and when the last whole run began ("gm last").
 */
const GMAIL = {
  thread: 'Gmail thread',                       // the Enquiries heading: the alert's thread
  stages: { enquiry: 'Clients/1 Enquiries', waiting: 'Clients/2 Waiting on deposit', booked: 'Clients/3 Booked', done: 'Clients/4 Done',
    cancelled: 'Clients/5 Cancelled enquiries', separate: 'Clients/6 Enquiries that booked' },
  open: ['enquiry', 'waiting', 'booked'], archived: ['done', 'cancelled', 'separate'],
  client: 'Clients', reply: 'Clients/Needs a reply', paid: 'Clients/Says they\'ve paid', outreach: 'Outreach',
  paidWords: /\b(?:paid|payment|transferred|deposited|deposit sent|screenshot|receipt)\b/i,
  picture: 30 * 1024,                           // an attachment smaller than this is a signature's logo, not a screenshot
  minutes: 4, overlap: 10 * 60000, alertGap: 10 * 60000, most: 100,
  alertWords: ['New enquiry from the wmhb page', 'Reply from the wmhb app', 'the tracker'],
  testTo: 'team+test@wmhb.co.nz'                // testEnquiryReply's draft: not the account itself, so "right address" is a real answer
};
const ALERT_EVENT = { 'Wedding': 'wedding', 'Engagement party': 'engagement party', 'Birthday': 'birthday', 'Anniversary': 'anniversary', 'Baby shower': 'baby shower',
  'Other celebration': 'celebration', 'Brand / corporate': 'event', 'Expo / show': 'show', 'Market / fair': 'market' };      // the page's EMAIL_EVENT
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The alert's subject, which the client sees once we reply in its thread: "Ella Smith: video guestbook for your wedding, 10 April 2027". */
function alertSubject_(name, type, date) {
  const typed = String(type || '').trim(), word = typed === 'Something else' ? 'event' : ALERT_EVENT[FORM_TYPES[typed] || typed] || 'event';
  const day = looseDate_(date);
  return name + ': video guestbook for your ' + word + (day ? ', ' + Number(day.slice(8)) + ' ' + MONTH_NAMES[Number(day.slice(5, 7)) - 1] + ' ' + day.slice(0, 4) : '');
}
/** The alert's thread, under the enquiry's "Gmail thread". Quiet without the heading, or when anything fails: the enquiry is saved. */
function keepAlertThread_(row, name, thread) {
  try {
    withLock_(() => {
      const tab = enquiryTab_();
      if (!tab.col[GMAIL.thread] || String(tab.sheet.getRange(row, tab.col['Name']).getValue()).trim() !== name) return;
      tab.sheet.getRange(row, tab.col[GMAIL.thread]).setNumberFormat('@').setValue(thread);
    });
  } catch (err) { /* the thread isn't kept: the booking email is then a new email, or finds the client's address */ }
}

/** The account's own addresses, lower case: its own, and its aliases. */
function us_() {
  return [String(Session.getEffectiveUser().getEmail())].concat(GmailApp.getAliases()).map(a => String(a).trim().toLowerCase()).filter(Boolean);
}
const addresses_ = text => String(text || '').toLowerCase().match(/[^\s<>,;:"'()[\]]+@[^\s<>,;:"'()[\]]+\.[^\s<>,;:"'()[\]]+/g) || [];
const fromUs_ = (message, us) => addresses_(message.getFrom()).some(a => us.includes(a));
const seconds_ = ms => Math.floor(ms / 1000);

/**
 * A draft to the client and nobody else: a reply in the thread when it has a message that isn't a draft (no quoted history, the
 * thread's own subject with "Re: "), else a new email with this subject. A reply addressed to anyone else, or holding the alert's
 * words, is deleted and a new email made instead; one that left the chain is kept, with its own thread. Gives back {id, thread, reply}.
 */
function draftTo_(to, subject, plain, options, threadId) {
  let thread = null;
  if (threadId) try { thread = GmailApp.getThreadById(threadId); } catch (err) { if (gmailRefused_(err)) throw err; }
  if (thread && thread.getMessages().some(m => !m.isDraft())) {
    const made = replyIn_(thread, to, plain, options);
    if (made.checks.to && made.checks.clean) return { id: made.draft.getId(), thread: made.message.getThread().getId(), reply: made.checks.chain };
    made.draft.deleteDraft();
  }
  const draft = GmailApp.createDraft(to, subject, plain, options);
  return { id: draft.getId(), thread: draft.getMessage().getThread().getId(), reply: false };
}
/** A draft reply to the thread's last message, readdressed to the client alone, and what came out: {draft, message, checks}. */
function replyIn_(thread, to, plain, options) {
  const sent = thread.getMessages().filter(m => !m.isDraft()), subject = String(thread.getFirstMessageSubject());
  const draft = sent[sent.length - 1].createDraftReply(plain, options).update(to, /^re:/i.test(subject) ? subject : 'Re: ' + subject, plain, options);
  const message = draft.getMessage(), words = message.getPlainBody() + '\n' + message.getBody();
  return { draft: draft, message: message, checks: {
    chain: message.getThread().getId() === thread.getId(),
    to: addresses_(message.getTo()).join(' ') === to.trim().toLowerCase() && !String(message.getCc()).trim() && !String(message.getBcc()).trim(),
    clean: !GMAIL.alertWords.some(w => words.indexOf(w) >= 0),
    files: message.getAttachments().filter(a => /\.pdf$/i.test(a.getName())).length === (options.attachments || []).length } };
}

/** The Enquiries rows, as the labels need them. */
function gmailEnquiries_() {
  const tab = enquiryTab_(), last = tab.sheet.getLastRow();
  if (last < 2) return [];
  const at = (line, heading) => tab.col[heading] ? line[tab.col[heading] - 1] : '';
  return tab.sheet.getRange(2, 1, last - 1, tab.width).getValues().map((line, i) => ({ row: i + 2, name: String(at(line, 'Name')).trim(),
    received: isDate_(at(line, 'Received')) ? at(line, 'Received') : null, status: String(at(line, 'Status')).trim() || (String(at(line, 'What happened')).trim() ? '' : 'Open'),
    bookingId: String(at(line, 'Booking ID')).trim(), thread: String(at(line, GMAIL.thread)).trim() })).filter(q => q.name);
}
/** Rule 3: an enquiry's alert from before version 68: subject "New enquiry: " and its name, sent within 10 minutes of its Received.
    One that another enquiry could match too is left alone. */
function oldAlerts_(q, every) {
  if (!q.received) return [];
  const at = q.received.getTime(), fits = (e, m) => {
    const subject = String(m.getSubject()), head = 'New enquiry: ' + e.name;
    return !!e.received && Math.abs(m.getDate().getTime() - e.received.getTime()) <= GMAIL.alertGap && subject.indexOf(head) === 0 && /^(,|$)/.test(subject.slice(head.length));
  };
  return GmailApp.search('subject:"New enquiry" after:' + seconds_(at - GMAIL.alertGap) + ' before:' + seconds_(at + GMAIL.alertGap), 0, 20)
    .filter(t => { const m = t.getMessages()[0]; return fits(q, m) && every.filter(e => fits(e, m)).length === 1; }).map(t => t.getId());
}
/** Rule 2: threads to or from an address, newest first, from a day before since (a Date, or null), never one labelled Outreach. */
function addressThreads_(email, since, most) {
  if (!/^[\w.+'-]+@[\w.-]+\.\w+$/.test(email)) return [];
  const query = '{from:' + email + ' to:' + email + ' cc:' + email + '} -label:' + GMAIL.outreach + (since ? ' after:' + seconds_(since.getTime() - 864e5) : '');
  return GmailApp.search(query, 0, most || GMAIL.most);
}

/** A booking's stage, as the tracker's Status has it (the page's stageOf), with Cancelled first. */
function bookingStage_(status, cancelled, deposit, received, free, past) {
  const said = String(status).trim().toLowerCase();
  if (/^yes$/i.test(String(cancelled).trim()) || said === 'cancelled') return 'cancelled';
  if (free) return past ? 'done' : 'booked';
  if (said === 'done') return 'done';
  if (said === 'booked' || said === 'deposit received') return 'booked';
  if (said === 'waiting on deposit') return 'waiting';
  return Number(received) > 0 && Number(received) >= Number(deposit || 0) ? 'booked' : 'waiting';
}
/** Everyone the labels follow: each booking (with the enquiries it came from) and each enquiry not booked. */
function gmailClients_() {
  const clients = bookingTab_(TAB.clients), money = sideTab_(TAB.money), first = clients.headRow + 1, count = LAST_BOOKING_ROW - clients.headRow;
  const rows = clients.sheet.getRange(first, 1, count, clients.width).getValues(), cash = money.sheet.getRange(first, 1, count, money.width).getValues();
  const at = (tab, line, heading) => tab.col[heading] ? line[tab.col[heading] - 1] : '';
  const zone = book_().getSpreadsheetTimeZone(), today = today_(), asks = gmailEnquiries_(), list = [], ids = {};
  rows.forEach((line, i) => {
    if (!String(at(clients, line, 'Client name')).trim()) return;
    const id = String(at(clients, line, 'Booking ID')).trim(), parts = emailIds_(at(money, cash[i], EMAIL.heading)), date = at(clients, line, 'Event date');
    const day = isDate_(date) ? Utilities.formatDate(date, zone, 'yyyy-MM-dd') : '', mine = asks.filter(q => id && q.bookingId === id);
    if (id) ids[id] = true;
    list.push({ key: 'b' + (id || first + i), row: first + i, id: id, booking: true, email: String(at(clients, line, 'Email')).trim().toLowerCase(),
      stage: bookingStage_(at(clients, line, 'Status'), at(clients, line, 'Cancelled'), at(money, cash[i], 'Deposit'), at(money, cash[i], 'Received'), isFree_(at(clients, line, 'Package')), !!day && day < today),
      own: [parts.thread, parts.bookedThread].filter(Boolean), asked: [parts.enquiry].concat(mine.map(q => q.thread)).filter(Boolean), enquiries: mine });
  });
  asks.forEach(q => {
    if (q.bookingId && ids[q.bookingId]) return;                          // it is its booking's
    const stage = ['Open', 'Closed'].concat(OPEN_BEFORE).includes(q.status) ? 'enquiry' : q.status === 'Cancelled' ? 'cancelled' : '';      // version 72: a closed one is still an enquiry
    if (stage) list.push({ key: 'q' + q.row, row: q.row, booking: false, email: '', stage: stage, own: [], asked: [q.thread].filter(Boolean), enquiries: [q] });
  });
  return { list: list, asks: asks };
}

/** The two flags of an open client's thread: Needs a reply (its last message that isn't a draft is not ours) and, while the booking
    waits on its deposit, Says they've paid (that message has an attachment that isn't a small picture, or says so in its own words). */
function flagsOf_(thread, stage, us) {
  const sent = thread.getMessages().filter(m => !m.isDraft()), last = sent[sent.length - 1];
  if (!last || fromUs_(last, us)) return { reply: false, paid: false };
  return { reply: true, paid: stage === 'waiting' && (last.getAttachments().some(a => a.getSize() >= GMAIL.picture) || GMAIL.paidWords.test(ownWords_(last.getPlainBody()))) };
}
/** A message's own words: what is above the quoted history ("On ... wrote:", "> ", an Original Message or From: line). */
const ownWords_ = text => String(text || '').split(/\r?\n(?=On [\s\S]{1,250}?wrote:|>|-{2,} ?Original Message|From: |_{10,})/)[0];

/** The labels, by name (any case, either apostrophe), made when missing unless make is false (the preview). */
function gmailLabels_(make) {
  const have = {}, plain = name => name.toLowerCase().replace(/’/g, '\'');
  GmailApp.getUserLabels().forEach(label => { have[plain(label.getName())] = label; });
  return [GMAIL.client].concat(Object.keys(GMAIL.stages).map(k => GMAIL.stages[k]), [GMAIL.reply, GMAIL.paid])
    .reduce((out, name) => { out[name] = have[plain(name)] || (make ? GmailApp.createLabel(name) : null); return out; }, {});
}
/** Every thread a label is on, by id: one search a label, 100 at a time. */
function labelMembers_(label) {
  const found = new Map();
  for (let start = 0; label; start += 100) {
    const page = label.getThreads(start, 100);
    page.forEach(t => found.set(t.getId(), t));
    if (page.length < 100) break;
  }
  return found;
}

/**
 * The work of labelGmail, followGmail and previewLabels. how = {only: a client's key (that client alone, everything looked at), dry:
 * true (change nothing, count)}. Otherwise: the clients whose stage or Email changed since the last run are looked at whole, and
 * for the open ones, only threads with mail since then. Stops at 4 minutes; whoever is left waits for the next hour.
 * A thread with an unread message is never archived: it gets its label and stays in the inbox, kept under its client ("w"), and
 * a later run archives it once it has been read, once only (a thread moved back to the inbox by hand stays there).
 * Gives back the counts: {label: {add, off}}, archive, inbox, unread (left in the inbox until read), cut.
 */
function labelRun_(how) {
  const dry = !!how.dry, only = how.only || '', started = Date.now(), stop = how.stop || started + GMAIL.minutes * 60000;
  const store = PropertiesService.getScriptProperties(), saved = store.getProperties(), last = Number(saved['gm last']) || 0;
  const us = us_(), labels = gmailLabels_(!dry), every = gmailClients_(), list = every.list;
  const names = Object.keys(labels), members = {}, threads = new Map();
  if (!only) names.forEach(name => { members[name] = labelMembers_(labels[name]); members[name].forEach((t, id) => threads.set(id, t)); });

  /* who owns which thread: the tracker's ids first (one given to two clients is left), then what earlier runs found */
  const owner = new Map(), left = new Set(), shared = new Set(), emails = {};
  list.forEach(c => {
    try { c.state = JSON.parse(saved['gm ' + c.key] || 'null'); } catch (err) { c.state = null; }
    if (c.state && c.state.q) c.asked = c.asked.concat(c.state.q);
    c.own.concat(c.asked).forEach(id => { if (owner.has(id) && owner.get(id) !== c) left.add(id); owner.set(id, c); });
    if (c.email) { if (emails[c.email]) shared.add(c.email); emails[c.email] = true; }
  });
  left.forEach(id => owner.delete(id));
  const claim = (id, c) => { if (!left.has(id) && !owner.has(id)) owner.set(id, c); return owner.get(id) === c; };
  list.forEach(c => (c.state && c.state.t || []).forEach(id => claim(id, c)));

  const plan = new Map(), found = {}, looked = [];
  const stageOf = (c, id) => c.booking && c.own.length && !c.own.some(t => c.asked.includes(t)) && c.asked.includes(id) ? 'separate' : c.stage;
  const planThread = (c, id, thread) => {
    if (plan.has(id)) return;
    let t = thread || threads.get(id);
    if (!t) try { t = GmailApp.getThreadById(id); } catch (err) { if (gmailRefused_(err)) throw err; }      // a thread since deleted
    if (!t) return;
    const stage = stageOf(c, id);
    plan.set(id, { thread: t, stage: stage, booking: c.booking, key: c.key, flags: GMAIL.open.includes(stage) ? flagsOf_(t, stage, us) : { reply: false, paid: false } });
  };
  const whole = c => {                                       // everything of one client: its ids, then rules 2 and 3
    const add = found[c.key] = { t: (c.state && c.state.t || []).slice(), q: c.state && c.state.q ? c.state.q.slice() : null };
    if (c.booking && c.email && !shared.has(c.email)) {
      const since = c.enquiries.map(q => q.received).filter(Boolean).sort((a, b) => a - b)[0] || null;
      addressThreads_(c.email, since).forEach(t => { const id = t.getId(); threads.set(id, t); if (claim(id, c) && !add.t.includes(id)) add.t.push(id); });
    }
    if (!add.q) {
      add.q = [];
      c.enquiries.filter(q => !q.thread).forEach(q => oldAlerts_(q, every.asks).forEach(id => { if (claim(id, c)) { add.q.push(id); if (!c.asked.includes(id)) c.asked.push(id); } }));
    }
    c.own.concat(c.asked, add.t).forEach(id => { if (owner.get(id) === c) planThread(c, id); });
  };

  let cut = false;
  const changed = list.filter(c => only ? c.key === only : !c.state || c.state.s !== c.stage || c.state.a !== c.email);
  for (const c of changed) {
    if (Date.now() > stop) { cut = true; break; }
    whole(c); looked.push(c);
  }
  /* the open bookings that didn't change: only threads to or from their Email with mail since the last run, 15 addresses a search */
  const watch = only || !last ? [] : list.filter(c => changed.indexOf(c) < 0 && c.booking && GMAIL.open.includes(c.stage) && c.email && !shared.has(c.email));
  for (let i = 0; i < watch.length && !cut; i += 15) {
    if (Date.now() > stop) { cut = true; break; }
    const group = watch.slice(i, i + 15), by = {};
    group.forEach(c => { if (/^[\w.+'-]+@[\w.-]+\.\w+$/.test(c.email)) by[c.email] = c; });
    const said = Object.keys(by).map(e => 'from:' + e + ' to:' + e + ' cc:' + e).join(' ');
    if (!said) continue;
    GmailApp.search('after:' + seconds_(last - GMAIL.overlap) + ' -label:' + GMAIL.outreach + ' {' + said + '}', 0, GMAIL.most).forEach(t => {
      const id = t.getId();
      let c = owner.get(id);
      if (!c) {                                              // a new thread: whose address is in it
        const seen = {};
        t.getMessages().forEach(m => addresses_([m.getFrom(), m.getTo(), m.getCc()].join(',')).forEach(a => { if (by[a]) seen[a] = by[a]; }));
        const whose = Object.keys(seen);
        if (whose.length !== 1 || !claim(id, seen[whose[0]])) return;
        c = seen[whose[0]];
        found[c.key] = found[c.key] || { t: (c.state && c.state.t || []).slice(), q: c.state && c.state.q };
        if (!found[c.key].t.includes(id)) found[c.key].t.push(id);
      }
      if (group.indexOf(c) >= 0) planThread(c, id, t);
    });
  }

  /* what changes: each looked at thread gets its stage, and loses the other five; flags on or off; Clients on a booking's */
  const counts = {}, adds = {}, offs = {}, archive = [], inbox = [], wait = {}, decided = new Set();
  const archiveOnceRead = (key, id, t) => { decided.add(id); if (t.isUnread()) (wait[key] = wait[key] || []).push(id); else archive.push(t); };
  names.forEach(name => { counts[name] = { add: 0, off: 0 }; adds[name] = []; offs[name] = []; });
  plan.forEach((p, id) => {
    const now = only ? new Set(p.thread.getLabels().map(l => l.getName().toLowerCase().replace(/’/g, '\''))) : null;
    const has = name => only ? now.has(name.toLowerCase().replace(/’/g, '\'')) : members[name].has(id);
    const want = (name, on) => {
      if (on && !has(name)) { counts[name].add++; adds[name].push(p.thread); }
      if (!on && has(name)) { counts[name].off++; offs[name].push(p.thread); }
    };
    const was = Object.keys(GMAIL.stages).filter(k => has(GMAIL.stages[k]));
    Object.keys(GMAIL.stages).forEach(k => want(GMAIL.stages[k], k === p.stage));
    if (p.booking) want(GMAIL.client, true);
    want(GMAIL.reply, p.flags.reply); want(GMAIL.paid, p.flags.paid);
    if (GMAIL.archived.includes(p.stage) && !was.includes(p.stage)) archiveOnceRead(p.key, id, p.thread);
    else if (GMAIL.open.includes(p.stage) && was.length && was.every(k => GMAIL.archived.includes(k))) inbox.push(p.thread);
  });
  /* threads an earlier run left in the inbox while unread: archived now if read, still waiting if not; let go once the stage opens again */
  list.forEach(c => (only && c.key !== only ? [] : c.state && c.state.w || []).forEach(id => {
    if (decided.has(id) || owner.get(id) !== c || !GMAIL.archived.includes(stageOf(c, id))) return;
    let t = threads.get(id);
    if (!t) try { t = GmailApp.getThreadById(id); } catch (err) { if (gmailRefused_(err)) throw err; }
    if (t) archiveOnceRead(c.key, id, t);
  }));
  if (!dry) {
    const batches = (items, work) => { for (let i = 0; i < items.length; i += 100) work(items.slice(i, i + 100)); };
    names.forEach(name => { batches(offs[name], b => labels[name].removeFromThreads(b)); batches(adds[name], b => labels[name].addToThreads(b)); });
    batches(archive, b => GmailApp.moveThreadsToArchive(b));
    batches(inbox, b => GmailApp.moveThreadsToInbox(b));
    const keep = {}, waiting = (state, key) => { delete state.w; if (wait[key]) state.w = wait[key]; return JSON.stringify(state); };
    looked.forEach(c => { keep['gm ' + c.key] = waiting({ s: c.stage, a: c.email, t: found[c.key].t.slice(-GMAIL.most), q: found[c.key].q || [] }, c.key); });
    Object.keys(found).forEach(key => {
      if (keep['gm ' + key]) return;
      const c = list.find(x => x.key === key);
      keep['gm ' + key] = waiting(Object.assign({}, c.state, { t: found[key].t.slice(-GMAIL.most) }), key);
    });
    list.forEach(c => { if (!keep['gm ' + c.key] && c.state && (c.state.w || wait[c.key]) && (!only || c.key === only)) keep['gm ' + c.key] = waiting(Object.assign({}, c.state), c.key); });
    if (!only && !cut) keep['gm last'] = String(started);
    store.setProperties(keep);
    if (!only && !cut) {                                     // clients no longer there (an enquiry now its booking's) are forgotten
      const keys = {};
      list.forEach(c => { keys['gm ' + c.key] = true; });
      Object.keys(saved).forEach(k => { if (/^gm /.test(k) && k !== 'gm last' && !keys[k]) store.deleteProperty(k); });
    }
  }
  return { counts: counts, archive: archive.length, inbox: inbox.length, unread: Object.keys(wait).reduce((n, key) => n + wait[key].length, 0), cut: cut };
}

/**
 * The hourly run (setUpLabels): a new ready copy (version 71), every client's labels, "Invoice sent" for booking emails that have
 * gone, and missing designs folders. All of it stops at 4 minutes, and the rest carries on the next hour. Logs counts only.
 */
function labelGmail() {
  const stop = Date.now() + GMAIL.minutes * 60000;
  tidyClosed_();
  freshCopy_();
  try {
    const done = labelRun_({ stop: stop });
    const changes = Object.keys(done.counts).reduce((n, name) => n + done.counts[name].add + done.counts[name].off, 0);
    console.log('Gmail labels: ' + changes + ' label changes, ' + done.archive + ' archived, ' + done.unread + ' left in the inbox until read, ' + done.inbox + ' back to the inbox.' + (done.cut ? ' Stopped at 4 minutes; the rest carries on next hour.' : ''));
    if (!done.cut && checkSentEmails_(stop)) console.log('Sent emails: stopped at 4 minutes; the rest carries on next hour.');
  } catch (err) {
    if (gmailRefused_(err)) PropertiesService.getScriptProperties().deleteProperty('GMAIL_OK');
    console.error('Gmail labels stopped: ' + (gmailRefused_(err) ? 'Gmail isn’t approved.' : 'something went wrong (' + String((err && err.name) || 'error') + ').'));
  }
  makeMissingFolders_(stop);
}
/** Version 72: an enquiry whose Closed until day has come says Open on the tracker too. The app reads it as open without this, and the
    date stays, for its "Opened again". Logs a count. */
function tidyClosed_() {
  try {
    const done = withLock_(() => inSave_(() => {
      const tab = enquiryTab_(), last = tab.sheet.getLastRow();
      if (!hasActions_(tab) || last < 2) return 0;
      const rows = tab.sheet.getRange(2, 1, last - 1, tab.width).getValues().map((line, i) => ({ row: i + 2, at: heading => line[tab.col[heading] - 1] }))
        .filter(q => String(q.at('Status')).trim() === 'Closed' && !String(q.at('What happened')).trim() && !isShut_('Closed', dayOf_(q.at(ACTION.until))));
      writeAll_([].concat.apply([], rows.map(q => checked_(tab, q.row, [{ heading: 'Status', type: 'value', text: 'Open' }], {}))));
      return rows.length;
    }));
    if (done) console.log('Enquiries opened again: ' + done + '.');
  } catch (err) { /* the next hour tries again */ }
}
/** Run from the editor before the first real run: what labelGmail would change, as counts by label. Changes nothing. */
function previewLabels() {
  const done = labelRun_({ dry: true }), lines = Object.keys(done.counts).map(name => {
    const n = done.counts[name];
    return name.replace(/^Clients\//, '') + ': ' + n.add + ' to add, ' + n.off + ' to take off';
  });
  lines.push('To archive: ' + done.archive, 'Left in the inbox until read: ' + done.unread, 'Back to the inbox: ' + done.inbox);
  if (done.cut) lines.push('It would stop at 4 minutes and carry on the next hour.');
  console.log(lines.join('\n'));
  return lines.join('\n');
}
/**
 * After a save that changes a stage, the page asks for that client's labels: arg = {row, id} for a booking, or {enquiry: {row, name}}.
 * Its own request, sent once the save is answered, so Gmail never fails or slows the save. Says nothing either way. Version 71: a new
 * booking's designs folder is made here too, and sent emails looked for, so Drive can't hold up a save either.
 */
function followGmail_(arg) {
  try {
    let key = '';
    if (arg && arg.enquiry) {
      const asks = gmailEnquiries_(), q = asks.find(e => e.row === Number(arg.enquiry.row) && e.name === String(arg.enquiry.name).trim());
      key = !q ? '' : q.bookingId ? 'b' + q.bookingId : 'q' + q.row;
    } else if (arg && arg.id) {
      bookingRow_(arg);
      key = 'b' + String(arg.id).trim();
    }
    if (key) labelRun_({ only: key });
  } catch (err) { /* the hourly run catches up */ }
  makeMissingFolders_();
  checkSentEmails_();
  return { ok: true };
}

/** The booking email's chain: the enquiry's thread (kept at booking, under its "Gmail thread", or its alert from before version 68),
    else the newest thread to or from the client's own address. '' when there is none (a new email). */
function chainOf_(row, was, to) {
  if (was.enquiry) return was.enquiry;
  try {
    const clients = bookingTab_(TAB.clients), id = String(clients.sheet.getRange(row, need_(clients, 'Booking ID')).getDisplayValue()).trim();
    const asks = gmailEnquiries_(), mine = asks.filter(q => id && q.bookingId === id);
    const kept = mine.map(q => q.thread).filter(Boolean)[0] || mine.reduce((out, q) => out.concat(oldAlerts_(q, asks)), [])[0];
    if (kept) return kept;
    const email = to.trim().toLowerCase(), first = clients.headRow + 1;
    const same = clients.sheet.getRange(first, need_(clients, 'Email'), LAST_BOOKING_ROW - clients.headRow, 1).getDisplayValues().filter(line => String(line[0]).trim().toLowerCase() === email).length;
    if (same > 1) return '';                                 // an address two bookings share: only the ids say whose a thread is
    const since = mine.map(q => q.received).filter(Boolean).sort((a, b) => a - b)[0] || null, newest = addressThreads_(email, since, 1)[0];
    return newest ? newest.getId() : '';
  } catch (err) {
    if (gmailRefused_(err)) throw err;
    return '';
  }
}
/** The enquiry's chain, on the new booking's "Booking email" cell ("enquiry:..."), so its booking email can reply in it. */
function chainWrites_(row, thread, lists) {
  const money = bookingTab_(TAB.money);
  return thread && money.col[EMAIL.heading] ? checked_(money, row, [{ heading: EMAIL.heading, type: 'text', text: emailCell_({ enquiry: thread }) }], lists) : [];
}

/**
 * Run from the editor: does a reply in an alert's thread come out as the booking email needs? Makes an alert-shaped email to
 * ourselves, drafts a reply in it to GMAIL.testTo with two small PDFs, logs four yes or no answers, then deletes the draft and bins
 * the test email. Logs no address.
 */
function testEnquiryReply() {
  const me = Session.getEffectiveUser().getEmail(), yes = ok => ok ? 'yes' : 'no', pdf = name => Utilities.newBlob('%PDF-1.4\n%wmhb test\n', 'application/pdf', name);
  const body = ['New enquiry from the wmhb page.', '', 'Name: Test Client', 'Event: Wedding', '', 'Reply from the wmhb app: tap Enquiries. It is also on the Enquiries tab of the tracker.'].join('\n');
  const thread = GmailApp.createDraft(me, alertSubject_('Test Client', 'Wedding', ''), body, { name: 'wmhb enquiries' }).send().getThread();
  let made = null;
  try {
    made = replyIn_(thread, GMAIL.testTo, 'Hi! This is a test of the booking email.', { htmlBody: '<p>Hi! This is a test of the booking email.</p>',
      attachments: [pdf('Test invoice.pdf'), pdf('Test hire agreement.pdf')], name: EMAIL.from });
    const said = ['Stayed in the chain: ' + yes(made.checks.chain), 'Right address: ' + yes(made.checks.to), 'No quoted text: ' + yes(made.checks.clean), 'Both files attached: ' + yes(made.checks.files)];
    console.log(said.join('\n'));
    return said.join('\n');
  } finally {
    if (made) made.draft.deleteDraft();
    thread.moveToTrash();
  }
}

/** Lists the headings a tab should have and hasn't. */
function missing_(tab, problems) {
  (HEADINGS[tab.name] || []).forEach(heading => {
    if (!tab.col[heading]) problems.push('The ' + tab.name + ' tab is missing its "' + heading + '" heading.');
  });
}

function readBookings_(day, problems) {
  const clients = bookingTab_(TAB.clients);
  missing_(clients, problems);
  need_(clients, 'Client name');
  const first = clients.headRow + 1;
  const every = clients.sheet.getRange(first, 1, Math.min(LAST_BOOKING_ROW, clients.sheet.getMaxRows()) - clients.headRow, clients.width).getValues();
  let count = 0;                              // rows to read on the other tabs: down to the last client
  every.forEach((row, i) => { if (String(row[clients.col['Client name'] - 1]).trim()) count = i + 1; });
  if (!count) return [];

  /* One of the other booking tabs, read once. display = as the cells show, which suits times. raw(i, heading) = the value
     itself, for a tick that holds the date it was ticked. */
  const side = (name, display) => {
    try {
      const tab = bookingTab_(name);
      missing_(tab, problems);
      if (tab.headRow !== clients.headRow) throw new Error('The ' + name + ' tab no longer lines up with the Clients tab, so it was not read.');
      const range = tab.sheet.getRange(first, 1, count, tab.width);
      const rows = display ? range.getDisplayValues() : range.getValues(), values = display ? range.getValues() : rows;
      return { tab: tab, cell: (i, heading) => tab.col[heading] ? rows[i][tab.col[heading] - 1] : '', raw: (i, heading) => tab.col[heading] ? values[i][tab.col[heading] - 1] : '' };
    } catch (err) {
      problems.push(String((err && err.message) || err));
      return { tab: null, cell: () => '', raw: () => '' };
    }
  };
  const money = side(TAB.money, false), eventDay = side(TAB.eventDay, true), videos = side(TAB.videos, true), designs = side(TAB.designs, false);
  const folders = links_(videos.tab, 'Drive folder link', first, count);
  const photos = links_(designs.tab, 'Photos link', first, count);
  const designFiles = {};                     // the design's current files (versions 32 and 33), as Drive file ids: '' for none, or no column
  Object.keys(DESIGN_PARTS).forEach(key => { designFiles[key] = links_(designs.tab, DESIGN_PARTS[key].heading, first, count).map(fileId_); });
  const canva = links_(designs.tab, 'Canva link', first, count);

  const text = value => String(value == null ? '' : value).trim();
  const number = value => Number(value) || 0;
  const tick = value => isDate_(value) ? day(value) : text(value);          // "2026-11-25" when ticked by hand on a day, or an older "Yes"
  const bookings = [];
  every.slice(0, count).forEach((row, i) => {
    const cell = heading => clients.col[heading] ? row[clients.col[heading] - 1] : '';
    const client = text(cell('Client name'));
    if (!client) return;
    const made = designs.cell(i, 'Styles made on');
    bookings.push({
      row: first + i,
      id: text(cell('Booking ID')),
      client: client,
      date: day(cell('Event date')),
      status: text(cell('Status')),
      nextStep: text(cell('Next step')),
      phone: text(cell('Phone')),
      email: text(cell('Email')),
      insta: text(cell('Instagram')),
      source: text(cell('How they found us')),
      referredBy: text(cell('Referred by')),
      type: text(cell('Event type')),
      venue: text(cell('Venue')),
      suburb: text(cell('Suburb')),
      region: text(cell('Region')),
      pkg: text(cell('Package')),
      cancelled: text(cell('Cancelled')),
      notes: text(cell('Notes')),
      gotInTouch: text(cell('Got in touch by')),
      handle: text(cell('Handle or number')),
      cancelReason: text(cell('Cancel reason')),
      refund: cell('Refund') === '' ? '' : number(cell('Refund')),
      refundSent: tick(cell('Refund sent')),
      cancelledOn: day(cell(CANCELLED_ON)),

      invoice: text(money.cell(i, 'Invoice no.')),
      total: number(money.cell(i, 'Total')),
      deposit: !money.tab || !money.tab.col['Deposit'] ? null : money.cell(i, 'Deposit') === '' ? '' : number(money.cell(i, 'Deposit')),   // null: the tracker has no Deposit column yet
      received: number(money.cell(i, 'Received')),
      owing: number(money.cell(i, 'Owing')),
      bond: text(money.cell(i, 'Bond')),
      packagePrice: number(money.cell(i, 'Package price')),
      extras: number(money.cell(i, 'Extras')),
      costs: number(money.cell(i, 'Costs logged')),
      otherCosts: number(money.cell(i, 'Other costs')),
      profit: number(money.cell(i, 'Profit')),
      customPrice: number(money.cell(i, 'Custom price')),
      highlightReel: text(money.cell(i, 'Highlight reel')),
      customDesign: text(money.cell(i, 'Custom board and screen')),
      noPowerPoint: text(money.cell(i, 'No power point')),
      secondEvent: text(money.cell(i, 'Second event')),
      hostHours: number(money.cell(i, 'Host hours')),
      extraHours: number(money.cell(i, 'Extra hours')),
      extraDays: number(money.cell(i, 'Extra days')),
      travelFee: number(money.cell(i, 'Travel fee')),
      discount: number(money.cell(i, 'Discount')),
      emailDraft: emailIds_(money.cell(i, EMAIL.heading)).draft,           // version 40: the booking email's draft and thread, and when it went
      emailThread: emailIds_(money.cell(i, EMAIL.heading)).thread,
      invoiceSent: day(money.cell(i, EMAIL.sent)),
      holdUntil: day(money.cell(i, HOLD_UNTIL)),          // version 49: a typed "Hold until", or '' (also when the heading isn't there)
      bookedDraft: emailIds_(money.cell(i, EMAIL.heading)).booked,          // version 41: the You're booked draft, and when it went
      bookedSent: emailIds_(money.cell(i, EMAIL.heading)).bookedSent,
      emailBy: emailIds_(money.cell(i, EMAIL.heading)).by,          // version 69: who signed the booking email, 1 or 2 ('' before)

      eventDay: {
        hours: text(eventDay.cell(i, 'Hours')),
        powerPoint: text(eventDay.cell(i, 'Power point')),
        setupTime: text(eventDay.cell(i, 'Setup time')),
        startTime: text(eventDay.cell(i, 'Start time')),
        runningIt: text(eventDay.cell(i, 'Who is running it')),
        venueConfirmed: tick(eventDay.raw(i, 'Venue confirmed')),
        powerSorted: tick(eventDay.raw(i, 'Power sorted')),
        feePaid: tick(eventDay.raw(i, 'Fee paid in full')),
        bondPaid: tick(eventDay.raw(i, 'Bond paid')),
        designApproved: tick(eventDay.raw(i, 'Board design approved')),
        startSet: tick(eventDay.raw(i, 'Start time set')),
        packed: text(eventDay.cell(i, 'Packed')),
        packedItems: text(eventDay.cell(i, 'Packed items')),
        notes: text(eventDay.cell(i, 'Day notes'))
      },
      videos: {
        folder: folders[i] || '',
        guestMessages: text(videos.cell(i, 'Guest messages')),
        sent: text(videos.cell(i, 'Videos sent')),
        linkEnds: text(videos.cell(i, 'Link ends')),
        clipsOk: text(videos.cell(i, 'Clips OK to share')),
        offersOk: text(videos.cell(i, 'OK to send offers')),
        review: text(videos.cell(i, 'Review'))
      },
      designs: {
        customBoard: text(designs.cell(i, 'Custom board?')),
        board: text(designs.cell(i, 'Board design')),
        screen: text(designs.cell(i, 'Screen design')),
        canva: canva[i] || '',
        stickerPrinted: tick(designs.raw(i, 'Sticker printed')),
        names: text(designs.cell(i, 'Names or title')),
        line2: text(designs.cell(i, 'Second line')),
        defaultWording: text(designs.cell(i, 'Default screen wording')),
        thanksWording: text(designs.cell(i, 'Thank you wording')),
        colours: text(designs.cell(i, 'Theme colours')),
        notes: text(designs.cell(i, 'Brief notes')),
        photos: photos[i] || '',
        madeOn: isDate_(made) ? day(made) : text(made),
        stickerWidth: (w => /^\d+$/.test(w) ? Number(w) : '')(text(designs.cell(i, STICKER_WIDTH.heading))),      // version 35: '' = 650
        files: Object.keys(DESIGN_PARTS).reduce((out, key) => { out[key] = designFiles[key][i] || ''; return out; }, {})      // screen, sticker, and version 32's top and bottom
      }
    });
  });
  return bookings;
}

/** One column of links. A cell may show the address itself, or words with the link behind them. */
function links_(tab, heading, firstRow, count) {
  if (!tab || !tab.col[heading] || !count) return [];
  const range = tab.sheet.getRange(firstRow, tab.col[heading], count, 1);
  const shown = range.getDisplayValues().map(line => String(line[0]).trim());
  if (shown.every(words => !words || /^https?:\/\//i.test(words))) return shown;
  const rich = range.getRichTextValues();
  return shown.map((words, i) => {
    if (!words || /^https?:\/\//i.test(words)) return words;
    return (rich[i][0] && rich[i][0].getLinkUrl()) || '';
  });
}

function readEnquiries_(day, problems) {
  const tab = enquiryTab_(), last = tab.sheet.getLastRow();
  NEWER_ENQUIRY_FIELDS.forEach(heading => { if (!tab.col[heading] && problems) problems.push('The Enquiries tab is missing its "' + heading + '" heading.'); });
  if (last < 2) return [];
  const enquiries = [];
  tab.sheet.getRange(2, 1, last - 1, tab.width).getValues().forEach((row, i) => {
    const cell = heading => tab.col[heading] ? row[tab.col[heading] - 1] : '';
    const name = String(cell('Name')).trim();
    if (!name) return;
    const eventDate = cell('Event date');
    enquiries.push(Object.assign({
      row: i + 2,
      received: day(cell('Received')),
      name: name,
      contact: String(cell('Instagram or phone')),
      type: String(cell('Event type')),
      date: isDate_(eventDate) ? day(eventDate) : String(eventDate),
      message: String(cell('Message')),
      status: String(cell('Status')),
      what: String(cell('What happened')),
      bookingId: String(cell('Booking ID')),
      gotInTouch: String(cell('Got in touch by')).trim(),
      handle: String(cell('Handle or number')).trim(),
      lastReached: day(cell(REACHED)),                      // version 44: '' when empty, or not a date
      lostReason: String(cell(LOST.reason)).trim(),         // version 55: '' when empty, or the heading isn't there yet
      closedOn: day(cell(LOST.closed)),
      lostNote: String(cell(LOST.note)).trim()              // version 66: '' when empty, or the heading isn't there
    }, tab.col[CALL_NOTES] ? { notes: String(cell(CALL_NOTES)) } : {},        // version 59: only with the heading, line breaks kept
    hasActions_(tab) ? { action: String(cell(ACTION.action)), closedUntil: day(cell(ACTION.until)), earlier: String(cell(ACTION.earlier)) } : {}));      // version 72
  });
  return enquiries;
}

/** The rows of Payments or Expenses that have something typed in them. */
function listRows_(tab) {
  const first = tab.headRow + 1, last = tab.sheet.getLastRow();
  return last < first ? [] : tab.sheet.getRange(first, 1, last - first + 1, tab.width).getValues();
}

function readPayments_(day, problems) {
  const tab = listTab_(TAB.payments);
  missing_(tab, problems);
  const payments = [];
  listRows_(tab).forEach((row, i) => {
    const cell = heading => tab.col[heading] ? row[tab.col[heading] - 1] : '';
    const amount = Number(cell('Amount')) || 0, what = String(cell('What')).trim();
    if (!amount && !what) return;
    payments.push({
      row: tab.headRow + 1 + i,
      date: day(cell('Date')),
      invoice: String(cell('Invoice no.')).trim(),
      client: String(cell('Client')).trim(),
      amount: amount,
      what: what,
      note: String(cell('Paid by or a note')).trim(),
      removed: day(cell('Removed'))
    });
  });
  return payments;
}

function readExpenses_(day, problems) {
  const tab = listTab_(TAB.expenses);
  missing_(tab, problems);
  const expenses = [], rows = listRows_(tab), links = links_(tab, RECEIPTS.link, tab.headRow + 1, rows.length);
  rows.forEach((row, i) => {
    const cell = heading => tab.col[heading] ? row[tab.col[heading] - 1] : '';
    const amount = Number(cell('Amount')) || 0, what = String(cell('What')).trim();
    if (!amount && !what) return;
    const receipt = receiptOf_(links[i], cell('Notes'));     // version 47: its Receipt link, or one in its Notes ("Receipt: <link>")
    expenses.push({
      row: tab.headRow + 1 + i,
      date: day(cell('Date')),
      what: what,
      type: String(cell('Type')).trim(),
      amount: amount,
      invoice: String(cell('Invoice no.')).trim(),
      client: String(cell('Client')).trim(),
      notes: receipt.notes,
      removed: day(cell('Removed')),
      product: String(cell(PRODUCT)).trim(),               // version 55: '' when empty, or the heading isn't there yet
      receipt: receipt.link,
      items: itemsFrom_(cell(RECEIPTS.items))
    });
  });
  return expenses;
}

/** The six report numbers on the Money tab: income, expenses, profit, expected income, bonds held, should be in the bank. */
function readReports_() {
  const money = bookingTab_(TAB.money), keys = Object.keys(REPORTS), reports = {};
  const from = money.headings.indexOf(REPORTS.income);
  const at = keys.map(key => from < 0 ? -1 : money.headings.indexOf(REPORTS[key], from));
  if (at.every(index => index >= 0)) {
    const line = money.sheet.getRange(money.headRow + 1, 1, 1, money.width).getValues()[0];
    keys.forEach((key, k) => { reports[key] = Number(line[at[k]]) || 0; });
  } else {
    const line = money.sheet.getRange(REPORTS_RANGE).getValues()[0];
    keys.forEach((key, k) => { reports[key] = Number(line[k]) || 0; });
  }
  return reports;
}

/* ---------- the public enquiry form: no key, can only add one row to Enquiries ---------- */

function enquire_(arg) {
  if (arg.website) return 'ok';               // spam trap: people never see this field
  const enquiry = {
    'Name': tidy_(arg.name, 80), 'Instagram or phone': tidy_(arg.contact, 80), 'Event type': tidy_(arg.type, 40),
    'Event date': tidy_(arg.date, 60), 'Message': messageLines_(arg.message)
  };
  if (!enquiry['Name'] || !enquiry['Instagram or phone']) throw new Error('Please add your name and a way to reach you.');

  let row = 0;
  withLock_(() => {
    const tab = enquiryTab_(), sheet = tab.sheet, last = sheet.getLastRow(), now = new Date();
    if (last > 1) {
      const recent = sheet.getRange(Math.max(2, last - 29), tab.col['Received'], Math.min(30, last - 1), 1).getValues();
      const lastHour = recent.filter(r => isDate_(r[0]) && now - r[0] < 3600000).length;
      if (lastHour >= ENQUIRY_LIMIT_PER_HOUR) throw new Error('We are getting a lot of enquiries right now. Please message us on Instagram instead.');
    }
    row = last + 1;
    // Enquiries only: this tab does not line up with the booking tabs, so adding rows at the bottom is safe.
    if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 50);

    // The row is new and empty, so its cells go in as one block: one write instead of seven.
    const headings = ['Received'].concat(Object.keys(enquiry), ['Status'], tab.col['Got in touch by'] ? ['Got in touch by'] : []);
    const firstCol = Math.min.apply(null, headings.map(h => tab.col[h]));
    const width = Math.max.apply(null, headings.map(h => tab.col[h])) - firstCol + 1;
    const values = new Array(width).fill(''), formats = new Array(width).fill('General');
    const place = (heading, value, format) => { values[tab.col[heading] - firstCol] = value; formats[tab.col[heading] - firstCol] = format; };
    place('Received', now, 'd mmm yyyy h:mm');
    Object.keys(enquiry).forEach(heading => place(heading, enquiry[heading], '@'));
    place('Status', openWord_(tab, row), 'General');
    if (tab.col['Got in touch by']) place('Got in touch by', 'Website form', 'General');
    sheet.getRange(row, firstCol, 1, width).setNumberFormats([formats]).setValues([values]);
    try { moveStamp_(); } catch (err) { /* the enquiry is in; the hourly run moves it on */ }      // version 71: no ready copy is made here, as the visitor would wait for it
  });

  if (String(arg.copy) !== 'true') {                   // copy: true = the page's second send, a copy of an enquiry the current back end has already saved and alerted (version 33)
    const thread = emailAlert_(enquiry);
    if (thread) keepAlertThread_(row, enquiry['Name'], thread);     // version 68
  }
  return 'ok';
}

/** An enquiry's message as the tracker keeps it (version 33): its lines kept, as Notes keeps them ("Venue: Rooftop Bar" on
    the first line, the person's note on the next, so the app reads the venue up to the end of its line). Each line tidied,
    empty lines dropped, joined with a line break, 600 characters at most. */
function messageLines_(value) {
  return String(value == null ? '' : value).split(/\r?\n/).map(line => tidy_(line, 600)).filter(Boolean).join('\n').slice(0, 600).trim();
}

/** Trims what someone typed: no control characters, nothing a sheet could read as a formula. */
function tidy_(value, maxLength) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f]+/g, ' ').replace(/^[=+@\s-]+/, '').trim().slice(0, maxLength);
}

/** Version 55 (audit finding 3): what is typed in the app's own boxes, kept as the Phone box keeps it: no control characters,
    trimmed, cut to length, and nothing else taken off, so "+64 21 555 0100", "@sample.handle" and "- a note" stay as typed.
    A leading "=" is refused when the value is checked (checkValue_), and text cells are written as plain text, so nothing
    typed becomes a formula. Only pages with the key use it: the public form keeps tidy_. */
function typed_(value, maxLength) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, maxLength);
}

/**
 * Notes as the tracker keeps them since version 30: one note a line. value = the lines (an array), or text with line breaks.
 * Each line is kept as typed (typed_, version 55), empty lines are dropped, and they are joined with a line break.
 */
function noteLines_(value) {
  const lines = Array.isArray(value) ? value.map(String) : String(value == null ? '' : value).split(/\r?\n/);
  return lines.map(line => typed_(line, NOTE_LINE_MAX)).filter(Boolean).join('\n').slice(0, NOTES_MAX).trim();
}

/** Emails the business inbox about a new enquiry. If the email fails, the enquiry is still saved. Version 68: the subject is the one
    the client sees once we reply in this thread (alertSubject_), and it goes through Gmail so its thread comes back, kept under the
    enquiry's "Gmail thread"; MailApp as before if Gmail fails. Gives back the thread's id, or ''. */
function emailAlert_(enquiry) {
  try {
    const to = PropertiesService.getScriptProperties().getProperty('ALERT_TO');
    if (!to) return '';
    const name = enquiry['Name'], type = enquiry['Event type'], date = enquiry['Event date'];
    const lines = [
      'New enquiry from the wmhb page.', '',
      'Name: ' + name,
      'Reply to: ' + enquiry['Instagram or phone'],
      'Event: ' + (type || 'not given'),
      'Date: ' + (date || 'not given')
    ];
    if (enquiry['Message']) lines.push('Message: ' + enquiry['Message']);
    lines.push('', 'Reply from the wmhb app: tap Enquiries. It is also on the Enquiries tab of the tracker.');   // version 45: enquiries have their own tab since version 44
    const subject = alertSubject_(name, type, date), options = { name: 'wmhb enquiries' };
    try { return GmailApp.createDraft(to, subject, lines.join('\n'), options).send().getThread().getId(); }
    catch (err) { MailApp.sendEmail(to, subject, lines.join('\n'), options); return ''; }
  } catch (err) {
    console.error('Enquiry alert not sent: ' + err);
    return '';
  }
}

/* ---------- enquiries: the one-tap status picker ---------- */

/** The tracker's word for an open enquiry in this row's Status cell: Open once its dropdown takes it (setUpActions), New before that.
    The app reads either as Open. Asked of the cell, as a word it refuses would lose a public enquiry without a sound. */
function openWord_(tab, row) {
  const takes = dropdown_(tab.sheet.getRange(row, tab.col['Status']).getDataValidation());
  return !takes ? 'Open' : ['Open', 'New'].find(word => takes.includes(word)) || '';
}
/** The status a page asked for: New and Waiting on response, from a page still on version 71, are Open. Throws for one that isn't. */
function askedStatus_(value, lists) {
  const asked = String(value || '').trim(), status = OPEN_BEFORE.includes(asked) ? 'Open' : asked;
  const onSettings = lists['Enquiry status'] && lists['Enquiry status'].length ? lists['Enquiry status'] : ENQUIRY_STATUSES;
  if (!ENQUIRY_STATUSES.includes(status) || !(status === 'Open' || onSettings.includes(status))) throw new Error('"' + asked + '" is not an enquiry status on the Settings tab.');
  return status;
}
/** Is it closed today? Its Status says Closed and its Closed until day, if it has one, is still to come. */
const isShut_ = (status, until) => String(status == null ? '' : status).trim() === 'Closed' && !(until && until <= today_());
/** "Already closed until Mon 22 Mar.", with the year when it is 330 days or more away, as the page says it. */
function shutWords_(until) {
  const day = until && new Date(until + 'T00:00:00Z');
  return 'Already closed' + (!until ? ', no date' : ' until ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.getUTCDay()] + ' ' + day.getUTCDate() + ' ' + MONTH_NAMES[day.getUTCMonth()].slice(0, 3) +
    (day - new Date(today_() + 'T00:00:00Z') >= 330 * 864e5 ? ' ' + day.getUTCFullYear() : '')) + '.';
}
/** The day of an enquiry's event: a month with no day ("February 2027") is its last day, '' when there is none. */
function eventDay_(value) {
  const month = isDate_(value) ? null : /^([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})$/.exec(String(value).trim());
  const at = month ? MONTH_NAMES.findIndex(name => name.slice(0, 3).toLowerCase() === month[1].toLowerCase()) : -1;
  return isDate_(value) ? dayOf_(value) : at < 0 ? looseDate_(value) : new Date(Date.UTC(Number(month[2]), at + 1, 0)).toISOString().slice(0, 10);
}
/** The Closed until day to write: '' for Not sure yet, and for any status but Closed. It has to be a real day after today, and before
    their event when there is one. An Undo (keep) puts back the day there was, on one opened again too. */
function untilDay_(arg, status, cell) {
  const day = String(arg.until || '').trim(), back = arg.keep === true, event = eventDay_(cell('Event date'));
  if (!day || !(status === 'Closed' || (status === 'Open' && back))) return '';
  if (!realDay_(day)) throw new Error('Closed until needs a real day.');
  if (!back && day <= today_()) throw new Error('Closed until has to be after today.');
  if (!back && event && day >= event) throw new Error('Closed until has to be before their event.');
  return day;
}

/** arg = {row, name, status, eventDate, keep, reason, closedOn, note, until, was, wasUntil}. Waiting on deposit also creates the booking. keep = true (version 46:
    an Undo putting a status back) leaves Last reached out as it was. reason (version 55): why a cancelled enquiry didn't go ahead,
    one of the Settings "Lost reason" list; closedOn: with keep, the Closed on day an Undo puts back. note (version 66): the words
    typed with Other. until (version 72): with Closed, the day it opens again, '' for none; was and wasUntil: the label and the day as the
    page had them (openEnquiry_). Call with the lock held. */
function setEnquiryStatus_(arg) {
  const lists = lists_(), status = askedStatus_(arg.status, lists);
  const open = openEnquiry_(arg, status), tab = open.tab, cell = open.cell, row = open.row;
  const booking = status === 'Waiting on deposit' ? planBooking_(bookingFromEnquiry_(cell, arg.eventDate, lists), lists) : { id: '', row: 0, invoice: '', writes: [] };
  const skipped = [], chain = booking.row && tab.col[GMAIL.thread] ? String(cell(GMAIL.thread)).trim() : '';      // version 68: the enquiry's chain goes with it
  writeAll_(booking.writes.concat(closeWrites_(tab, row, status, booking.id, { keep: arg.keep === true, reason: arg.reason, closedOn: arg.closedOn, note: arg.note, until: untilDay_(arg, status, cell), reached: arg.status === 'Waiting on response', lists: lists, skipped: skipped }),
    booking.row ? chainWrites_(booking.row, chain, lists) : []));      // version 47: the booking and the enquiry, all or nothing
  return { id: booking.id, row: booking.row, invoice: booking.invoice, skipped: skipped, data: read_(lists) };
}

/**
 * Version 44: an open enquiry was reached out to today (Call, Text or Email tapped in the app, or "I've followed up"):
 * arg = {row, name}. Undo puts back what was there before: arg = {row, name, restore: 'yyyy-mm-dd' or ''}. Gives back
 * {lastReached, was, data}. Call with the lock held.
 */
function reachedOut_(arg) {
  const tab = enquiryTab_(), sheet = tab.sheet, row = Number(arg.row), column = need_(tab, REACHED);
  if (!(row > 1 && row <= sheet.getLastRow())) throw new Error('That enquiry is no longer there. Press Refresh.');
  const line = sheet.getRange(row, 1, 1, tab.width), values = line.getValues()[0], formulas = line.getFormulas()[0];
  const cell = heading => values[tab.col[heading] - 1];
  if (String(cell('Name')).trim() !== String(arg.name).trim()) throw new Error('The enquiries have moved. Press Refresh and try again.');
  if (formulas[column - 1]) throw new Error(REACHED + ' on the Enquiries tab holds a formula, so nothing was changed.');
  const restoring = has_(arg, 'restore'), text = restoring ? String(arg.restore == null ? '' : arg.restore).trim() : today_();
  if (!restoring && (String(cell('What happened')).trim() || String(cell('Booking ID')).trim())) throw new Error('This enquiry is closed, so there is no one to follow up.');
  if (text !== '') checkValue_(REACHED, 'date', text, {});
  const before = cell(REACHED), was = isDate_(before) ? Utilities.formatDate(before, book_().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '';
  writeValue_({ cell: sheet.getRange(row, column), type: 'date', text: text, heading: REACHED });
  return { lastReached: text, was: was, data: read_() };
}

/**
 * Version 59: an enquiry's call notes: arg = {row, name, notes, was}, was = the notes as the page last read or saved them. When
 * the cell no longer holds that (another phone saved since), nothing is written and the answer is {conflict: true, notes: the
 * cell's text}, so the page can keep both. Otherwise only the Notes cell is written, as plain text: {notes}. A save sent again
 * after its answer was lost finds its own text there and is not a conflict. The notes are never logged. Call with the lock held.
 */
function saveEnquiryNotes_(arg) {
  const tab = enquiryTab_(), sheet = tab.sheet, row = Number(arg.row), column = need_(tab, CALL_NOTES);
  if (!(row > 1 && row <= sheet.getLastRow())) throw new Error('That enquiry is no longer there. Press Refresh.');
  const line = sheet.getRange(row, 1, 1, tab.width), values = line.getValues()[0];
  if (String(values[tab.col['Name'] - 1]).trim() !== String(arg.name).trim()) throw new Error('The enquiries have moved. Press Refresh and try again.');
  if (line.getFormulas()[0][column - 1]) throw new Error(CALL_NOTES + ' on the Enquiries tab holds a formula, so nothing was changed.');
  const text = callNotes_(arg.notes), now = String(values[column - 1]);
  if (text.length > NOTES_MAX) throw new Error('Notes can hold 5,000 characters at most, and these have ' + text.length.toLocaleString('en-NZ') + '. Nothing was saved.');
  if (text !== '') checkValue_(CALL_NOTES, 'lines', text, {});
  if (now === text) return { notes: text };
  if (now !== String(arg.was == null ? '' : arg.was)) return { conflict: true, notes: now };
  writeValue_({ cell: sheet.getRange(row, column), type: 'lines', text: text, heading: CALL_NOTES });
  return { notes: text };
}
/**
 * Version 72: an enquiry's action line: arg = {row, name, action, was, start, mine}. start = the line when this visit to its box began,
 * was = as the page last had it from the tracker, mine = what it has sent since without an answer. The words typed last are the ones
 * kept; what they took the place of goes on top of Earlier actions, "22 Dec: Call again", 20 lines at most: the visit's start, once a
 * visit (not once a pause), and anything the page hadn't seen (the other phone's, or typed by hand), which the answer gives back as other.
 * Typed back to how it was, the visit leaves no line. A save sent again after its answer was lost finds its own words, and adds nothing.
 * One that had opened again is dealt with: its Closed until is emptied. Gives back {action, earlier, status, closedUntil, other}.
 * The words are never logged. Call with the lock held.
 */
function saveAction_(arg) {
  const tab = enquiryTab_(), sheet = tab.sheet, row = Number(arg.row);
  [ACTION.action, ACTION.until, ACTION.earlier].forEach(heading => need_(tab, heading));
  if (!(row > 1 && row <= sheet.getLastRow())) throw new Error('That enquiry is no longer there. Press Refresh.');
  const values = sheet.getRange(row, 1, 1, tab.width).getValues()[0], cell = heading => values[tab.col[heading] - 1], words = value => typed_(value, 500);
  if (String(cell('Name')).trim() !== String(arg.name).trim()) throw new Error('The enquiries have moved. Press Refresh and try again.');

  const text = typed_(arg.action, ACTION.most), start = words(arg.start), now = words(cell(ACTION.action));
  const other = [text, words(arg.was)].concat([].concat(arg.mine || []).map(words)).includes(now) ? '' : now;
  const today = today_(), line = said => Number(today.slice(8)) + ' ' + MONTH_NAMES[Number(today.slice(5, 7)) - 1].slice(0, 3) + ': ' + said;
  const lines = String(cell(ACTION.earlier)).split('\n').map(one => one.trim()).filter(Boolean), had = lines.join('\n');
  if (text === start && lines[0] === line(start)) lines.shift();
  [start, other].forEach(said => { if (said && said !== text && !lines.includes(line(said))) lines.unshift(line(said)); });
  const earlier = lines.slice(0, ACTION.lines).join('\n'), until = dayOf_(cell(ACTION.until)), status = String(cell('Status')).trim();
  const again = !!until && until <= today && !isShut_(status, until) && !String(cell('What happened')).trim(), open = again ? openWord_(tab, row) : status;
  writeAll_(checked_(tab, row, [].concat(text === now ? [] : { heading: ACTION.action, type: 'text', text: text },
    earlier === had ? [] : { heading: ACTION.earlier, type: 'lines', text: earlier },
    again ? [{ heading: 'Status', type: 'value', text: open }, { heading: ACTION.until, type: 'date', text: '' }] : []), {}));
  return { action: text, earlier: earlier, status: open, closedUntil: again ? '' : until, other: other };
}
/** Version 59: call notes as the cell keeps them: line endings made "\n", no control characters but new lines and tabs, nothing
    blank at the end. Everything else stays as typed (a leading "+", "@" or "-" too). */
function callNotes_(value) {
  return String(value == null ? '' : value).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\s+$/, '');
}

/**
 * From the app's add-an-enquiry sheet (version 28): arg = {fields: {heading: value}}, headings from ENQUIRY_FIELDS. A new row
 * at the bottom of the Enquiries tab, as the public form adds one: Received = now, Status = Open, the rest as typed. Only the
 * name is needed. Every value is checked first, with the same checks as a new booking's, and nothing is written unless they
 * all pass. No email goes out: Aadil is the one adding it. Call with the lock held.
 */
function addEnquiry_(arg) {
  const lists = lists_(), fields = Object.assign({}, arg && arg.fields ? arg.fields : arg);
  Object.keys(fields).forEach(heading => {
    if (!has_(ENQUIRY_FIELDS, heading)) throw new Error('"' + heading + '" is not a column this app may change.');
  });
  if (!String(fields['Name'] || '').trim()) throw new Error('An enquiry needs a name.');
  if (has_(fields, 'Handle or number')) fields['Handle or number'] = typed_(fields['Handle or number'], 80);     // as setContact keeps it (version 55: a "+" stays)

  const tab = enquiryTab_(), sheet = tab.sheet, row = sheet.getLastRow() + 1;
  // Enquiries only: this tab does not line up with the booking tabs, so adding rows at the bottom is safe.
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 50);
  // A tracker without the two newer columns yet: how they got in touch goes in "Instagram or phone", in the words the
  // public form's rows use there, so it isn't lost.
  const contact = [];
  if (NEWER_CLIENT_FIELDS.some(heading => !tab.col[heading])) {
    const source = String(fields['Got in touch by'] || '').trim(), handle = String(fields['Handle or number'] || '').trim();
    if (handle) contact.push({ heading: 'Instagram or phone', type: 'text',
      text: source === 'Instagram' ? 'Instagram @' + handle.replace(/^@/, '') : source === 'Text or call' ? 'Phone ' + handle : source === 'Email' || !source ? handle : source + ' ' + handle });
    if (source) checkValue_('Got in touch by', ENQUIRY_FIELDS['Got in touch by'], source, lists);
    NEWER_CLIENT_FIELDS.forEach(heading => { if (!tab.col[heading]) delete fields[heading]; });
  }

  // Check everything first, then write.
  const typed = Object.keys(ENQUIRY_FIELDS).filter(heading => String(fields[heading] == null ? '' : fields[heading]).trim() !== '')
    .map(heading => ({ heading: heading, type: ENQUIRY_FIELDS[heading], text: String(fields[heading]).trim() }));
  /* Received = now, in the same format as the public form's rows; the whole row goes in as one save (version 47) */
  const writes = checked_(tab, row, typed.concat(contact, [{ heading: 'Status', type: 'text', text: openWord_(tab, row) }, { heading: 'Received', type: 'now', text: 'now' }]), lists);
  writeAll_(writes);
  return { row: row, data: read_(lists) };
}

/**
 * The writes that set an enquiry's Status, What happened and Booking ID cells (version 47: for writeAll_, with the rest of the
 * save). more = {keep, reason, closedOn, note, until, reached, lists, skipped}: keep = an Undo (Last reached out stays as it was).
 */
function closeWrites_(tab, row, status, bookingId, more) {
  const given = more || {}, lists = given.lists || {};
  const what = status === 'Waiting on deposit' ? 'Moved to bookings' : status === 'Cancelled' ? 'Cancelled' : '';
  const items = [{ heading: 'Status', type: 'value', text: status === 'Open' ? openWord_(tab, row) : status }, { heading: 'What happened', type: 'value', text: what }, { heading: 'Booking ID', type: 'text', text: bookingId }];
  /* a page still on version 71: its Waiting on response means a reply went out, so today is the day they were last reached out to */
  if (given.reached && tab.col[REACHED] && !given.keep) items.push({ heading: REACHED, type: 'date', text: today_() });
  /* version 55: a cancel keeps why (when the app says) and the day: today, or with an Undo the day it had before ('' for one
     cancelled before there was a Closed on). Any other status empties both, so an enquiry set back to Open isn't counted as lost.
     Version 66: the Lost reason note the same way (a cancel without one empties it). Version 72: Closed until is only ever kept by Closed
     (or an Undo), so a booking, a cancel and Open empty it. */
  const cancelled = status === 'Cancelled', back = given.keep && typeof given.closedOn === 'string' && (given.closedOn === '' || realDay_(given.closedOn));
  return checked_(tab, row, items.concat(newerItems_(tab, [
    { heading: LOST.reason, type: 'list:Lost reason', text: cancelled ? typed_(given.reason, 120) : '' },
    { heading: LOST.closed, type: 'date', text: cancelled ? (back ? given.closedOn : today_()) : '' },
    { heading: LOST.note, type: 'text', text: cancelled ? typed_(given.note, 200) : '' },
    { heading: ACTION.until, type: 'date', text: given.until || '' }], given.skipped)), lists);
}

/** Version 55: of these items, the ones whose heading is on the tab. A missing one with something to write goes in skipped (the
    save's answer says so); one that would only be emptied is left out quietly. */
function newerItems_(tab, items, skipped) {
  return items.filter(item => {
    if (tab.col[item.heading]) return true;
    if (item.text !== '' && skipped && skipped.indexOf(item.heading) < 0) skipped.push(item.heading);
    return false;
  });
}

/**
 * The enquiry row that a booking is being made from (Keen on the client sheet) or whose status changes, checked: still there, the same
 * name, no formulas in the cells that close it, not booked already, and not cancelled since the page read it (version 71: given.was =
 * the status it had there). Version 72: Open or Closed isn't written over a label the other phone has changed since (given.was and
 * given.wasUntil, its Closed until day). Gives back {tab, row, cell}.
 */
function openEnquiry_(given, status) {
  const tab = enquiryTab_(), row = Number(given && given.row);
  if (!(row > 1 && row <= tab.sheet.getLastRow())) throw new Error('That enquiry is no longer there. Press Refresh.');
  const line = tab.sheet.getRange(row, 1, 1, tab.width), values = line.getValues()[0], formulas = line.getFormulas()[0];
  const cell = heading => tab.col[heading] ? values[tab.col[heading] - 1] : '';
  if (String(cell('Name')).trim() !== String(given.name).trim()) throw new Error('The enquiries have moved. Press Refresh and try again.');
  ['Status', 'What happened', 'Booking ID'].forEach(heading => {
    if (formulas[tab.col[heading] - 1]) throw new Error(heading + ' on the Enquiries tab holds a formula, so nothing was changed.');
  });
  if (String(cell('What happened')).trim() === 'Moved to bookings' || String(cell('Booking ID')).trim()) {
    throw taken_('This enquiry is already booking ' + (String(cell('Booking ID')).trim() || 'on the Clients tab') + '.');
  }
  if (String(cell('Status')).trim() === 'Cancelled' && (status === 'Cancelled' || (status && has_(given, 'was') && given.was !== 'Cancelled'))) {
    throw taken_('Already cancelled' + dayWords_(dayOf_(cell(LOST.closed))) + '.');
  }
  if (['Open', 'Closed'].includes(status) && has_(given, 'was')) {
    const until = dayOf_(cell(ACTION.until)), shut = isShut_(cell('Status'), until), had = String(given.wasUntil || '');
    if (shut ? !isShut_(given.was, had) || until !== had : isShut_(given.was, had)) throw taken_(shut ? shutWords_(until) : 'Already open again.');
  }
  return { tab: tab, row: row, cell: cell };
}

/** How an enquiry got in touch: its own column, or worked out from its contact text where that is clear. */
function sourceOf_(cell) {
  const said = String(cell('Got in touch by') || '').trim(), handle = String(cell('Handle or number') || '').trim();
  if (said) return { source: said, handle: handle };
  const contact = String(cell('Instagram or phone') || '').trim();
  const insta = /^instagram\s+(@\S+)/i.exec(contact), phone = /^phone\s+([\d\s()+-]{7,})$/i.exec(contact);
  if (insta) return { source: 'Instagram', handle: insta[1] };
  if (phone) return { source: 'Text or call', handle: phone[1].trim() };
  if (/^[\d\s()+-]{7,}$/.test(contact)) return { source: 'Text or call', handle: contact };
  if (/^\S+@\S+\.\S+$/.test(contact)) return { source: 'Email', handle: contact };
  return { source: '', handle: '' };
}

/* Version 59: a venue the client doesn't know yet, as the page's venueUnknown (clients.js) reads it: books as "To be confirmed". */
const VENUE_UNKNOWN = ['', 'notsure', 'notsureyet', 'unsure', 'tobeconfirmed', 'tbc', 'tba', 'tbd', 'unknown', 'n/a', 'na', 'none', 'noneyet', 'noidea', "don'tknow", 'dontknow', '-', '?'];
/** Turns an enquiry row into the fields of a new booking. cell(heading) gives the enquiry's values. */
function bookingFromEnquiry_(cell, askedDate, lists) {
  const timeZone = book_().getSpreadsheetTimeZone();
  const fields = { 'Client name': String(cell('Name')).trim() };

  const contact = String(cell('Instagram or phone')).trim();
  const phone = /^phone\s+(.+)$/i.exec(contact), insta = /^instagram\s+(.+)$/i.exec(contact);
  if (phone) fields['Phone'] = phone[1];
  else if (insta) fields['Instagram'] = insta[1];
  else if (/^[\d\s()+-]{7,}$/.test(contact)) fields['Phone'] = contact;
  else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) fields['Email'] = contact;      // version 59: an email is not an Instagram
  else fields['Instagram'] = contact;

  const typed = String(cell('Event type')).trim(), type = FORM_TYPES[typed] || typed;
  if ((lists['Event type'] || []).includes(type)) fields['Event type'] = type;

  const asked = String(askedDate || '').trim(), wanted = cell('Event date');
  if (asked && !/^\d{4}-\d{2}-\d{2}$/.test(asked)) throw new Error('The event date needs to be a date.');
  const date = asked || (isDate_(wanted) ? Utilities.formatDate(wanted, timeZone, 'yyyy-MM-dd') : looseDate_(wanted));
  if (date) fields['Event date'] = date;

  const message = String(cell('Message')).trim(), venue = /venue:\s*([^\n]+)/i.exec(message), named = venue ? venue[1].trim() : '';
  fields['Venue'] = VENUE_UNKNOWN.includes(named.toLowerCase().replace(/\s+/g, '').replace(/’/g, "'").replace(/\.$/, '')) ? 'To be confirmed' : named;      // version 59: as the page books

  const from = sourceOf_(cell);                               // how they got in touch carries over to the booking
  if (from.source) fields['Got in touch by'] = from.source;
  if (from.handle) fields['Handle or number'] = from.handle;

  const received = cell('Received');                          // one note a line (version 30)
  const note = ['From the enquiry' + (isDate_(received) ? ' of ' + Utilities.formatDate(received, timeZone, 'd MMM yyyy') : '')];
  if (!fields['Event type'] && type) note.push('Event type: ' + type);
  if (!date && String(wanted).trim()) note.push('Wants: ' + String(wanted).trim());
  if (message) note.push(message);
  fields['Notes'] = note.join('\n');
  return fields;
}

/* ---------- bookings ---------- */

/**
 * From the app's add-a-booking form: arg = {heading: value}, or {fields: {heading: value}, enquiry: {row, name}} for a booking
 * made from an enquiry (Keen). That enquiry is then closed as "Moved to bookings", with the new booking ID, and how they
 * got in touch carries over if the form didn't say. Call with the lock held.
 * Since version 34 arg may also hold times: {'Start time': '18:00'}, written on the Event day tab as Edit writes it (saveClient);
 * an empty time is left out. It sits beside fields, not in them, so a script from before version 34 simply ignores it.
 * Version 46: arg.free = true makes a free event (see FREE_EVENT): no invoice number, the Package "Free event", no money fields.
 * Version 68: the enquiry's chain (its "Gmail thread") goes on the booking's "Booking email" cell, so the booking email replies in it.
 * Version 69: arg.fields.holdUntil ('yyyy-mm-dd', beside the headings) is the deposit's due day picked on the form, written on Money
 * "Hold until" as Change due day writes it; one after the event is refused. None: the worked-out day, as before.
 */
function addBooking_(arg) {
  const lists = lists_(), fields = Object.assign({}, arg && arg.fields ? arg.fields : arg);
  const from = arg && arg.fields && arg.enquiry ? openEnquiry_(arg.enquiry) : null;
  if (from) {
    const source = sourceOf_(from.cell);
    if (!String(fields['Got in touch by'] || '').trim() && source.source) fields['Got in touch by'] = source.source;
    if (!String(fields['Handle or number'] || '').trim() && source.handle) fields['Handle or number'] = source.handle;
  }
  const free = !!(arg && arg.fields && arg.free), hold = String(fields.holdUntil || '').trim();
  delete fields.holdUntil;
  if (hold && (!realDay_(hold) || free)) throw new Error(free ? 'A free event has no deposit to be due.' : 'Pick the day the deposit is due.');
  if (hold && /^\d{4}-\d{2}-\d{2}$/.test(String(fields['Event date'] || '').trim()) && hold > String(fields['Event date']).trim()) throw new Error('The deposit can’t be due after the event.');
  const booking = planBooking_(fields, lists, arg && arg.fields && arg.times, free);
  const more = chainWrites_(booking.row, from ? String(from.cell(GMAIL.thread)).trim() : '', lists)
    .concat(hold ? checked_(bookingTab_(TAB.money), booking.row, [{ heading: HOLD_UNTIL, type: 'date', text: hold }], lists) : []);
  writeAll_(booking.writes.concat(from ? closeWrites_(from.tab, from.row, 'Waiting on deposit', booking.id, { lists: lists }) : [], more));      // version 47: all or nothing
  return { id: booking.id, row: booking.row, invoice: booking.invoice, data: read_(lists) };
}

/** The next number in a run such as B-0007 or INV-0007: the one Settings shows, unless that is behind the ones in use. */
function nextNumber_(prefix, used, shown) {
  const pattern = new RegExp('^' + prefix + '-(\\d{4,})$');
  let highest = 0;
  used.forEach(value => { const m = pattern.exec(String(value).trim()); if (m) highest = Math.max(highest, Number(m[1])); });
  const onSettings = pattern.exec(String(shown).trim());
  return onSettings && Number(onSettings[1]) > highest ? String(shown).trim() : prefix + '-' + ('0000' + (highest + 1)).slice(-Math.max(4, String(highest + 1).length));
}

/**
 * One booking for the first empty row, with the next booking ID and invoice number: every value checked, and the writes for
 * the Clients, Money and Event day tabs, ready for writeAll_. Nothing is written here (version 47: so the booking and anything
 * else the save changes go in together). times = {'Start time': 'HH:MM'} for the Event day tab (version 34), or nothing.
 */
function planBooking_(fields, lists, times, free) {
  if (!String(fields['Client name'] || '').trim()) throw new Error('A booking needs a client name.');
  if (free) {                                                 // version 46: no price, no extras, no package to pick
    if (Object.keys(fields).some(heading => has_(MONEY_FIELDS, heading) && String(fields[heading] == null ? '' : fields[heading]).trim() !== '')) throw new Error('A free event has no price or extras.');
    if (String(fields['Package'] || '').trim() && !isFree_(fields['Package'])) throw new Error('A free event has no package.');
    if (!String(fields['Event date'] || '').trim()) throw new Error('A free event needs its date.');
    fields = Object.assign({}, fields); delete fields['Package']; Object.keys(MONEY_FIELDS).forEach(heading => delete fields[heading]);
  }
  if (String(fields['Custom price'] == null ? '' : fields['Custom price']).trim() !== '' && !/^custom$/i.test(String(fields['Package'] || '').trim())) {
    throw new Error('A custom price is only for the Custom package.');
  }
  Object.keys(fields).forEach(heading => {
    if (!has_(CLIENT_FIELDS, heading) && !has_(MONEY_FIELDS, heading)) throw new Error('"' + heading + '" is not a column this app may change.');
  });
  if (has_(fields, 'Notes')) fields['Notes'] = noteLines_(fields['Notes']);     // one note a line, kept (version 30)

  const clients = bookingTab_(TAB.clients), money = bookingTab_(TAB.money);
  if (clients.headRow !== money.headRow) throw new Error('The Clients and Money tabs no longer line up. Nothing was changed.');
  NEWER_CLIENT_FIELDS.forEach(heading => { if (!clients.col[heading]) delete fields[heading]; });
  need_(clients, 'Booking ID'); need_(clients, 'Client name'); need_(money, 'Invoice no.');

  // Find the first row with no client name, and the booking IDs and invoice numbers in use.
  const firstRow = clients.headRow + 1, count = LAST_BOOKING_ROW - clients.headRow;
  const width = Math.max(clients.col['Booking ID'], clients.col['Client name']);
  const existing = clients.sheet.getRange(firstRow, 1, count, width).getValues();
  const at = existing.findIndex(line => !String(line[clients.col['Client name'] - 1]).trim());
  if (at < 0) throw new Error('The Clients tab has no empty rows left.');
  const row = firstRow + at;
  if (String(existing[at][clients.col['Booking ID'] - 1]).trim()) {
    throw new Error('Row ' + row + ' on the Clients tab has a booking ID but no name. Fix that row in the tracker first.');
  }
  const invoices = money.sheet.getRange(firstRow, money.col['Invoice no.'], count, 1).getDisplayValues().map(line => line[0]);
  if (String(invoices[at]).trim()) {
    throw new Error('Row ' + row + ' on the Money tab has an invoice number but no client. Fix that row in the tracker first.');
  }

  const settings = tab_(TAB.settings);
  const id = nextNumber_('B', existing.map(line => line[clients.col['Booking ID'] - 1]), settings.getRange(NEXT_BOOKING_ID_CELL).getDisplayValue());
  const invoice = free ? '' : nextNumber_('INV', invoices, settings.getRange(NEXT_INVOICE_CELL).getDisplayValue());      // a free event uses no number

  // Check everything first, then write.
  const typed = (rules, more) => Object.keys(rules).filter(heading => String(fields[heading] == null ? '' : fields[heading]).trim() !== '')
    .map(heading => ({ heading: heading, type: rules[heading], text: String(fields[heading]).trim() })).concat(more);
  const onClients = checked_(clients, row, typed(CLIENT_FIELDS, [{ heading: 'Booking ID', type: 'text', text: id }].concat(free ? [{ heading: 'Package', type: 'text', text: FREE_EVENT }] : [])), lists);
  const onMoney = free ? [] : checked_(money, row, typed(MONEY_FIELDS, [{ heading: 'Invoice no.', type: 'text', text: invoice }]), lists);
  const timed = times ? Object.keys(times).map(heading => {
    if (!TIME_FIELDS.includes(heading)) throw new Error('"' + heading + '" is not a time this app may change.');
    return { heading: heading, type: EVENT_FIELDS[heading], text: String(times[heading] == null ? '' : times[heading]).trim() };
  }).filter(item => item.text !== '') : [];
  const onEventDay = timed.length ? checked_(sideTab_(TAB.eventDay), row, timed, lists) : [];
  return { id: id, row: row, invoice: invoice, writes: onClients.concat(onMoney, onEventDay) };
}

/**
 * Checks a set of cells on one row of one tab: the heading is there, the cell holds no formula and the value is allowed.
 * items = [{heading, type, text}]. An empty text means "clear the cell". Gives back the writes, ready for writeAll_.
 */
function checked_(tab, row, items, lists) {
  const formulas = tab.sheet.getRange(row, 1, 1, tab.width).getFormulas()[0];
  return items.map(item => {
    const column = need_(tab, item.heading);
    if (formulas[column - 1]) throw new Error(item.heading + ' in row ' + row + ' of the ' + tab.name + ' tab holds a formula, so nothing was changed.');
    if (item.text !== '') checkValue_(item.heading, item.type, item.text, lists);
    return { cell: tab.sheet.getRange(row, column), type: item.type, text: item.text, sheet: tab.sheet, row: row, column: column, heading: item.heading, tab: tab.name };
  });
}

/** Throws if the value is not allowed in that kind of column. */
function checkValue_(heading, type, text, lists) {
  if (text.charAt(0) === '=') throw new Error(heading + ' cannot start with an equals sign.');
  if (type === 'num') {
    const number = Number(text);
    if (!isFinite(number) || number < 0) throw new Error(heading + ' needs a number, zero or more.');
  } else if (type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(heading + ' needs a date.');
  } else if (type === 'time') {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) throw new Error(heading + ' needs a time.');
  } else if (type === 'yes') {
    if (!options_(lists, 'Yes').includes(text)) throw new Error(heading + ' can only be Yes or empty.');
  } else if (type === 'tick') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) && !options_(lists, 'Yes').includes(text)) throw new Error(heading + ' can only be the day it was ticked, Yes or empty.');
  } else if (type === 'package') {
    if (!lists.packages.some(p => p.name === text)) throw new Error('"' + text + '" is not a package on the Prices tab.');
  } else if (type.indexOf('list:') === 0) {
    if (!options_(lists, type.slice(5)).includes(text)) throw new Error('"' + text + '" is not an option for ' + heading + ' on the Settings tab.');
  }
}

/** One cell, written as writeAll_ writes (checked against its rule, put back if the save fails). */
function writeValue_(write) {
  writeAll_([write]);
}

/** arg = {row, id}. Checks that row still holds that booking, and gives back the row number. */
function bookingRow_(arg) {
  const clients = bookingTab_(TAB.clients), row = Number(arg.row);
  if (!(row > clients.headRow && row <= LAST_BOOKING_ROW && row === Math.floor(row))) throw new Error('That booking is no longer there. Press Refresh.');
  const id = String(clients.sheet.getRange(row, need_(clients, 'Booking ID')).getDisplayValue()).trim();
  if (!id || id !== String(arg.id == null ? '' : arg.id).trim()) throw new Error('The bookings have moved. Press Refresh and try again.');
  return row;
}

/** One of the other booking tabs, checked to line up with Clients. */
function sideTab_(name) {
  const tab = bookingTab_(name);
  if (tab.headRow !== bookingTab_(TAB.clients).headRow) throw new Error('The ' + name + ' and Clients tabs no longer line up. Nothing was changed.');
  return tab;
}

/* ---------- money: payments and expenses ---------- */

/** Adds rows to Payments or Expenses, straight after the last row that has anything typed in it. lines = [{heading: text}]. */
function addRows_(tab, rules, lines, lists) {
  const plan = planRows_(tab, rules, lines, lists);
  writeAll_(plan.writes);
  return plan.first;
}

/** The writes for new rows on Payments or Expenses, all checked, and the first row they go in. Nothing is written here. */
function planRows_(tab, rules, lines, lists) {
  const typed = Object.keys(rules);
  typed.forEach(heading => need_(tab, heading));
  const first = tab.headRow + 1, most = tab.sheet.getMaxRows();
  let last = tab.headRow;
  if (most >= first) {
    tab.sheet.getRange(first, 1, most - tab.headRow, tab.width).getValues().forEach((line, i) => {
      if (typed.some(heading => String(line[tab.col[heading] - 1]).trim() !== '')) last = first + i;
    });
  }
  if (last + lines.length > most) throw new Error('The ' + tab.name + ' tab has no empty rows left. Add more rows at the bottom of it in the tracker, then try again.');

  let writes = [];
  lines.forEach((line, i) => {
    const items = typed.filter(heading => String(line[heading] == null ? '' : line[heading]).trim() !== '')
      .map(heading => ({ heading: heading, type: rules[heading], text: String(line[heading]).trim() }));
    writes = writes.concat(checked_(tab, last + 1 + i, items, lists));
  });
  return { first: last + 1, writes: writes };
}

/** Throws unless that invoice number belongs to a booking. */
function needInvoice_(invoice) {
  if (!/^INV-\d{4,}$/.test(invoice)) throw new Error('"' + invoice + '" is not an invoice number.');
  const money = bookingTab_(TAB.money), first = money.headRow + 1;
  const inUse = money.sheet.getRange(first, need_(money, 'Invoice no.'), LAST_BOOKING_ROW - money.headRow, 1).getDisplayValues();
  if (!inUse.some(line => String(line[0]).trim() === invoice)) throw new Error('No booking has the invoice number ' + invoice + '. Press Refresh and try again.');
}

function amount_(value, label) {
  const amount = Number(value);
  if (!isFinite(amount) || amount <= 0) throw new Error(label + ' needs an amount above zero.');
  return String(Math.round(amount * 100) / 100);
}

/**
 * arg = {invoice, payments: [{what, amount, note}]}. What is Hire, Bond in or Bond back.
 * A transfer that covers the hire and the bond comes as two payments, so it goes in as two rows. Dated today.
 */
function addPayment_(arg) {
  const lists = lists_(), lines = paymentLines_(arg);
  const row = addRows_(listTab_(TAB.payments), PAYMENT_FIELDS, lines, lists);
  return { row: row, rows: lines.map((line, i) => row + i), data: read_(lists) };
}

/** arg = {invoice, payments: [{what, amount, note}]}, checked, as the lines of new Payments rows dated today. */
function paymentLines_(arg) {
  const invoice = String(arg.invoice || '').trim(), today = today_();
  const payments = Array.isArray(arg.payments) ? arg.payments : [];
  if (!payments.length || payments.length > 3) throw new Error('There is no payment to save.');
  needInvoice_(invoice);
  const lines = payments.map(payment => ({
    'Date': today, 'Invoice no.': invoice, 'Amount': amount_(payment.amount, 'A payment'),
    'What': String(payment.what || '').trim(), 'Paid by or a note': tidy_(payment.note, 200)
  }));
  lines.forEach(line => { if (!line['What']) throw new Error('A payment needs to be Hire, Bond in or Bond back.'); });
  return lines;
}

/**
 * arg = {what, amount, type, invoice, notes, and since version 47: date ('yyyy-mm-dd', the date on the receipt; today if not
 * given), items: [{what, amount}], receipt: {mime, data}, the photo as base64}. The invoice number is only for a cost that was
 * for one client. Every value is checked first; then the receipt goes to Drive (08 Receipts > its tax year) and the row is
 * written with its link. If the row then fails, the photo goes back out of Drive (see inSave_).
 */
function addExpense_(arg) {
  const lists = lists_(), tab = listTab_(TAB.expenses), got = expenseLine_(arg, tab), line = got.line;
  const plan = planRows_(tab, expenseRules_(tab), [line], lists);
  checkRules_(plan.writes);                  // each cell's own rules, before anything goes to Drive
  if (got.photo) plan.writes.find(write => write.heading === RECEIPTS.link).text = saveReceipt_(got.photo, line['Date'], line['What'], line['Amount']).getUrl();
  writeAll_(plan.writes);
  return { row: plan.first, rows: [plan.first], skipped: got.skipped, data: read_(lists) };
}

/**
 * Version 47: Edit on an expense's details. arg = {row, was: {what, amount, invoice}, and what addExpense takes}. Every cell of
 * the row the app may write is written again, so an emptied box empties its cell. A new photo replaces the receipt (the one
 * before goes in the Drive bin, if it is in 08 Receipts); otherwise a change of date, what or amount renames the receipt to
 * match, and a date in another tax year moves it to that year's folder. A receipt link in the Notes moves to the Receipt column.
 */
function saveExpense_(arg) {
  const lists = lists_(), tab = listTab_(TAB.expenses), sheet = tab.sheet, row = Number(arg.row);
  if (!(row > tab.headRow && row <= sheet.getLastRow() && row === Math.floor(row))) throw new Error('That expense is no longer there. Press Refresh.');
  const values = sheet.getRange(row, 1, 1, tab.width).getValues()[0], cell = heading => tab.col[heading] ? values[tab.col[heading] - 1] : '';
  const was = arg.was || {}, zone = book_().getSpreadsheetTimeZone();
  const same = Math.abs((Number(cell('Amount')) || 0) - (Number(was.amount) || 0)) < 0.005 &&
    String(cell('Invoice no.')).trim() === String(was.invoice || '').trim() && String(cell('What')).trim() === String(was.what || '').trim();
  if (!same) throw new Error('The Expenses tab has changed since the app read it. Press Refresh and try again.');
  if (isDate_(cell('Removed'))) throw new Error('This expense has been removed, so it can’t be changed.');

  const got = expenseLine_(arg, tab), line = got.line;
  const before = receiptOf_(links_(tab, RECEIPTS.link, row, 1)[0] || '', cell('Notes'));
  if (before.inNotes && !tab.col[RECEIPTS.link]) line['Notes'] = (line['Notes'] ? line['Notes'] + ' ' : '') + 'Receipt: ' + before.link;      // no Receipt column yet: the link stays in Notes
  else if (before.inNotes && !got.photo) line[RECEIPTS.link] = before.link;                                                                    // the drop saw's link moves to its own column
  const rules = expenseRules_(tab), items = Object.keys(rules).filter(heading => (heading !== RECEIPTS.link && heading !== PRODUCT) || has_(line, heading))
    .map(heading => ({ heading: heading, type: rules[heading], text: String(line[heading] == null ? '' : line[heading]).trim() }));
  const writes = checked_(tab, row, items, lists);
  checkRules_(writes);
  if (got.photo) writes.find(write => write.heading === RECEIPTS.link).text = saveReceipt_(got.photo, line['Date'], line['What'], line['Amount']).getUrl();
  writeAll_(writes);

  /* Then the receipt in Drive follows the date, what and amount. It never stops the save: if it can't, the app says so. */
  let note = '';
  const day = isDate_(cell('Date')) ? Utilities.formatDate(cell('Date'), zone, 'yyyy-MM-dd') : '';
  try {
    if (got.photo && before.link) binReceipt_(before.link);
    else if (before.link && (day !== line['Date'] || String(cell('What')).trim() !== line['What'] || Math.abs((Number(cell('Amount')) || 0) - Number(line['Amount'])) >= 0.005)) keepReceiptInStep_(before.link, line['Date'], line['What'], line['Amount']);
  } catch (err) { note = 'The receipt in Drive couldn’t be renamed to match.'; }
  return { row: row, note: note, skipped: got.skipped, data: read_(lists) };
}

/** The Expenses columns the app writes: the six it always had, and Receipt, Items and Product (version 55) where the tab has them. */
function expenseRules_(tab) {
  const rules = Object.assign({}, EXPENSE_FIELDS);
  if (tab.col[RECEIPTS.link]) rules[RECEIPTS.link] = 'text';
  if (tab.col[RECEIPTS.items]) rules[RECEIPTS.items] = 'lines';
  if (tab.col[PRODUCT]) rules[PRODUCT] = 'list:Product';
  return rules;
}

/** An expense from the app, checked, as the cells of its row: {line: {heading: text}, photo, skipped}. Writes nothing. Product
    (version 55) goes in the line only when the app sends one: an edit from an older page leaves the Product cell as it is. */
function expenseLine_(arg, tab) {
  const invoice = String(arg.invoice || '').trim(), what = tidy_(arg.what, 120), given = String(arg.date == null ? '' : arg.date).trim();
  if (!what) throw new Error('An expense needs a few words on what it was.');
  const date = given || today_();
  if (!realDay_(date)) throw new Error('The date on the receipt needs to be a date.');
  if (invoice) needInvoice_(invoice);
  const line = {
    'Date': date, 'What': what, 'Type': String(arg.type || '').trim(), 'Amount': amount_(arg.amount, 'An expense'),
    'Invoice no.': invoice, 'Notes': tidy_(arg.notes, 300)
  };
  if (!line['Type']) throw new Error('An expense needs a type.');
  const items = itemLines_(arg.items);
  if (items) { need_(tab, RECEIPTS.items); line[RECEIPTS.items] = items; }
  else if (tab.col[RECEIPTS.items]) line[RECEIPTS.items] = '';
  const photo = arg.receipt ? receiptPhoto_(arg.receipt) : null;
  if (photo) { need_(tab, RECEIPTS.link); line[RECEIPTS.link] = 'https://drive.google.com'; }      // checked as a link; the file's own link goes in once it is made
  const skipped = [];
  if (has_(arg, 'product') && newerItems_(tab, [{ heading: PRODUCT, text: typed_(arg.product, 60) }], skipped).length) line[PRODUCT] = typed_(arg.product, 60);
  return { line: line, photo: photo, skipped: skipped };
}

/** True for a real day written yyyy-mm-dd. */
function realDay_(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 2000 && +m[1] <= 2100;
}

/** The receipt's lines as the Items cell keeps them: one a line, "M6 T-nuts, pack of 20, $14.98". '' when there are none. */
function itemLines_(given) {
  const list = Array.isArray(given) ? given : [];
  if (list.length > RECEIPTS.itemsMost) throw new Error('A receipt can have up to ' + RECEIPTS.itemsMost + ' items here.');
  return list.map(item => {
    const what = tidy_(item && item.what, 120).replace(/,?\s*\$\s*[\d,]+(\.\d+)?$/, '').trim(), money = String(item && item.amount != null ? item.amount : '').trim();
    if (money !== '' && !(isFinite(Number(money)) && Number(money) >= 0)) throw new Error('An item’s price needs to be a number, zero or more.');
    if (!what && money === '') return '';
    return (what || 'Item') + (money !== '' ? ', $' + (Math.round(Number(money) * 100) / 100).toFixed(2) : '');
  }).filter(Boolean).join('\n');
}

/** The Items cell read back: [{what, amount}], amount null when a line has no price. */
function itemsFrom_(value) {
  return String(value == null ? '' : value).split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 60).map(line => {
    const m = /^(.*?),?\s*\$\s*([\d,]+(?:\.\d{1,2})?)$/.exec(line);
    return m ? { what: m[1].trim() || 'Item', amount: Number(m[2].replace(/,/g, '')) } : { what: line, amount: null };
  });
}

/** An expense's receipt: its Receipt link, or else a "Receipt: <link>" in its Notes (then the Notes are given back without it). */
function receiptOf_(link, notes) {
  const text = String(notes == null ? '' : notes).trim(), own = String(link || '').trim();
  if (own) return { link: own, notes: text, inNotes: false };
  const m = NOTES_RECEIPT.exec(text);
  if (!m) return { link: '', notes: text, inNotes: false };
  return { link: m[1].replace(/[.,;)]+$/, ''), notes: text.replace(m[0], ' ').replace(/\s+/g, ' ').replace(/^[\s.,;:-]+|[\s,;:-]+$/g, '').trim(), inNotes: true };
}

/** The photo the app sent, checked: {mime, data}. The app makes it a JPEG about 1600 px on its long side first. */
function receiptPhoto_(given) {
  const mime = String(given && given.mime || ''), data = String(given && given.data || '');
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) throw new Error('That file is not a picture the app can use. Try a JPG or a PNG.');
  if (!data) throw new Error('The receipt photo arrived empty. Try again.');
  if (data.length > RECEIPTS.maxChars) throw new Error('That photo is too big. Try a smaller one.');
  return { mime: mime, data: data };
}

/** The NZ tax year a day falls in, 1 April to 31 March: "2026-27 tax year". */
function taxYear_(day) {
  const year = Number(String(day).slice(0, 4)), month = Number(String(day).slice(5, 7)), from = month >= 4 ? year : year - 1;
  return from + '-' + String(from + 1).slice(-2) + ' tax year';
}

/**
 * A receipt's file name: "2026-12-09 Bunnings (T-nuts, drill bit) $28.28.jpg". "Shop: items" becomes "Shop (items)"; What is
 * shortened at a word so the name stays within 80 characters; no slashes or other characters a computer can't keep in a
 * file name; the amount always has cents. The app shows the same name before it saves (receipts.js receiptName).
 */
function receiptName_(day, what, amount, ending) {
  const price = '$' + (Math.round(Number(amount) * 100) / 100).toFixed(2), end = ending || '.jpg';
  const room = RECEIPTS.nameMost - String(day).length - price.length - end.length - 2;
  const clean = text => String(text || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/[\\/|]+/g, ' ').replace(/[*?"<>]+/g, '').replace(/\s+/g, ' ').trim();
  const fit = (text, most) => {
    if (text.length <= most) return text;
    const cut = text.slice(0, most + 1), at = cut.lastIndexOf(' ');
    return (at >= most / 2 ? cut.slice(0, at) : text.slice(0, most)).replace(/[\s,;:(&+-]+$/, '');
  };
  const words = clean(what), shop = /^([^:]{1,40}):\s*(.+)$/.exec(words);
  let name;
  if (shop) {
    const head = fit(shop[1].trim(), room), left = room - head.length - 3;
    const rest = left >= 6 ? fit(shop[2].replace(/:/g, ' ').replace(/\s+/g, ' ').trim(), left) : '';
    name = rest ? head + ' (' + rest + ')' : head;
  } else name = fit(words.replace(/:/g, ' ').replace(/\s+/g, ' '), room);
  return day + ' ' + (name || 'Expense') + ' ' + price + end;
}

/** The first folder of that name that isn't in the bin, or null. */
function liveFolder_(found) {
  while (found.hasNext()) { const folder = found.next(); if (!folder.isTrashed()) return folder; }
  return null;
}
/** 08 Receipts, found by its name in My Drive (or anywhere in Drive). make: make it in My Drive when it is missing. */
function receiptsFolder_(make) {
  const root = DriveApp.getRootFolder();
  const found = liveFolder_(root.getFoldersByName(RECEIPTS.folder)) || liveFolder_(DriveApp.getFoldersByName(RECEIPTS.folder));
  if (found || !make) return found;
  const made = root.createFolder(RECEIPTS.folder);
  onUndo_(() => made.setTrashed(true));
  return made;
}
/** The tax year's folder in 08 Receipts, made when the first receipt of that year arrives. */
function yearFolder_(top, day) {
  const name = taxYear_(day), found = liveFolder_(top.getFoldersByName(name));
  if (found) return found;
  const made = top.createFolder(name);
  onUndo_(() => made.setTrashed(true));
  return made;
}

/** Puts the photo in 08 Receipts > its tax year, named for the expense. If the save then fails, it goes back out (to the bin). */
function saveReceipt_(photo, day, what, amount) {
  const ending = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[photo.mime];
  const folder = yearFolder_(receiptsFolder_(true), day);
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(photo.data), photo.mime, receiptName_(day, what, amount, ending)));
  onUndo_(() => file.setTrashed(true));
  try { file.setDescription(RECEIPTS.note); } catch (err) { /* only a label */ }
  return file;
}

/** The receipt's file and the 08 Receipts folder it sits in (directly, or in one of its year folders); null for any other file. */
function receiptFile_(link) {
  const id = fileId_(link);
  if (!id) return null;
  let file;
  try { file = DriveApp.getFileById(id); if (file.isTrashed()) return null; } catch (err) { return null; }      // gone, or not shared
  const top = receiptsFolder_(false);
  if (!top) return null;
  const parents = file.getParents();
  while (parents.hasNext()) {
    const parent = parents.next();
    if (parent.getId() === top.getId()) return { file: file, top: top, parent: parent };
    const above = parent.getParents();
    while (above.hasNext()) if (above.next().getId() === top.getId()) return { file: file, top: top, parent: parent };
  }
  return null;                                // a file kept somewhere else is Aadil's to name
}
/** A receipt renamed for its expense, and moved to the tax year its date is in. A file outside 08 Receipts is left alone. */
function keepReceiptInStep_(link, day, what, amount) {
  const found = receiptFile_(link);
  if (!found) return;
  const ending = (/\.[A-Za-z0-9]{2,5}$/.exec(found.file.getName()) || ['.jpg'])[0];
  const name = receiptName_(day, what, amount, ending);
  if (found.file.getName() !== name) found.file.setName(name);
  if (found.parent.getName() !== taxYear_(day)) found.file.moveTo(yearFolder_(found.top, day));
}
/** A receipt replaced by a new photo goes in the Drive bin, if it is in 08 Receipts. Nothing is deleted for good. */
function binReceipt_(link) {
  const found = receiptFile_(link);
  if (found) found.file.setTrashed(true);
}

/**
 * Version 47: reads a receipt photo (arg = {mime, data}) with Drive's own text reading, and gives back its text for the app
 * to sort out: {text}. Drive turns the photo into a temporary Google Doc, which is deleted straight away. Uses the Drive
 * access the script already has, through the Drive API service, which must be added in the editor once (Services > Drive API).
 * Changes nothing on the tracker. {text: '', off: true} when the service hasn't been added.
 */
function readReceipt_(arg) {
  const photo = receiptPhoto_(arg);
  if (typeof Drive === 'undefined' || !Drive.Files || !Drive.Files.create) return { text: '', off: true };
  return { text: readText_(Utilities.newBlob(Utilities.base64Decode(photo.data), photo.mime, RECEIPTS.reading)) };
}

/**
 * Version 70: a small picture of an expense's receipt for the Money tab: {mime, data} (base64), or null. Only the file whose link
 * is in that row's cell of the Expenses tab's Receipt column (arg = {row, link}), and only Drive's own thumbnail of it (null when
 * Drive has none). Changes nothing.
 */
function receiptThumb_(arg) {
  const tab = listTab_(TAB.expenses), row = Number(arg && arg.row), id = fileId_(arg && arg.link);
  if (!id || !(row > tab.headRow) || row > tab.sheet.getLastRow()) return null;
  if (fileId_(links_(tab, RECEIPTS.link, row, 1)[0] || '') !== id) return null;
  let blob;
  try { const file = DriveApp.getFileById(id); if (file.isTrashed()) return null; blob = file.getThumbnail(); } catch (err) { return null; }      // gone, or not shared
  if (!blob) return null;
  const mime = blob.getContentType() || 'image/png';
  return /^image\/(png|jpeg|gif|webp)$/.test(mime) ? { mime: mime, data: Utilities.base64Encode(blob.getBytes()) } : null;
}
/*
 * Version 48.1: Apps Script's Drive service (v3) fetches the exported text, then treats a body that isn't JSON as a failure:
 * Drive.Files.export throws "Response code: 200. Message: " followed by the whole text. A 200 is the export working, so
 * that text is taken. Any other failure becomes the one fixed message below, so what a photo says (a bank screenshot's
 * account numbers, say) never reaches an error, a log or the app's error line. The temporary Doc is always removed.
 */
const READ_FAILED = 'Couldn’t read that photo, so type the details in.';
const EXPORT_200 = /^(?:[A-Za-z.]*Exception:\s*)?Response code: 200\. Message: ([\s\S]*)$/;
function readText_(blob) {
  let made = null;
  try {
    made = Drive.Files.create({ name: RECEIPTS.reading, mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'en', fields: 'id' });
    let out;
    try {
      out = Drive.Files.export(made.id, 'text/plain', { alt: 'media' });
    } catch (err) {
      const said = EXPORT_200.exec(String((err && err.message) || '')) || EXPORT_200.exec(String(err || ''));
      if (!said) throw err;
      return said[1];
    }
    if (typeof out === 'string') return out;
    if (out && typeof out.getDataAsString === 'function') return out.getDataAsString('UTF-8');
    if (Array.isArray(out)) return Utilities.newBlob(out).getDataAsString('UTF-8');
    return '';
  } catch (err) {
    throw new Error(READ_FAILED);            // never the error's own words: they may hold the photo's text
  } finally {
    if (made && made.id) {
      try { Drive.Files.remove(made.id); } catch (err) { try { DriveApp.getFileById(made.id).setTrashed(true); } catch (err2) { /* nothing more to do */ } }
    }
  }
}
/**
 * What a reading found, as yes or no only, for testReceiptReading's log: a shop's name near the top, an amount on a total
 * or payment line, and a date (day first, as NZ receipts write it). Nothing of the text itself is given back.
 */
function readFound_(text) {
  const lines = String(text || '').split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const money = /\$?\s?\d{1,3}(?:,\d{3})*[.,]\d{2}(?!\d)/, paid = /\b(total|amount due|balance due|to pay|eftpos|visa|master\s*card|card|cash|paid)\b/i;
  const amount = lines.some((line, i) => paid.test(line) && !/sub\s*-?\s*total/i.test(line) && (money.test(line) || (i + 1 < lines.length && money.test(lines[i + 1]))));
  const header = /\b(tax\s+invoice|invoice|receipt|gst|welcome|thank|phone|ph\b|tel\b|www\.|http|date|time)\b/i;
  const shop = lines.slice(0, 6).some(line => (line.match(/[A-Za-z]/g) || []).length >= 3 && !header.test(line) && !money.test(line) && !/\d{3,}/.test(line));
  const date = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b|\b\d{1,2}(?:st|nd|rd|th)?[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,-]+(\d{4}|\d{2})\b/i.test(lines.join('\n'));
  return { shop: shop, amount: amount, date: date };
}
/**
 * Run from the editor after adding the Drive API service: reads the newest photo in 08 Receipts and logs only its file name,
 * how many characters were read, and whether a shop, an amount and a date were found. Never any of the text (version 48.1).
 */
function testReceiptReading() {
  if (typeof Drive === 'undefined' || !Drive.Files || !Drive.Files.create) { console.log('Add the Drive API service first: Services, +, Drive API, Add.'); return 'off'; }
  const top = receiptsFolder_(false);
  if (!top) { console.log('There is no "' + RECEIPTS.folder + '" folder in Drive yet.'); return 'none'; }
  let newest = null;
  const look = folder => { const files = folder.getFiles(); while (files.hasNext()) { const f = files.next(); if (/^image\//.test(String(f.getMimeType())) && (!newest || f.getDateCreated() > newest.getDateCreated())) newest = f; } };
  look(top);
  const years = top.getFolders();
  while (years.hasNext()) look(years.next());
  if (!newest) { console.log('There is no photo in "' + RECEIPTS.folder + '" to read yet.'); return 'none'; }
  let text;
  try { text = readText_(newest.getBlob()); } catch (err) { console.log('Read "' + newest.getName() + '": ' + READ_FAILED); return 'failed'; }
  const found = readFound_(text), yes = flag => flag ? 'yes' : 'no';
  console.log('Read "' + newest.getName() + '": ' + text.length + ' characters. Shop: ' + yes(found.shop) + '. Amount: ' + yes(found.amount) + '. Date: ' + yes(found.date) + '.');
  return text.length ? 'read' : 'empty';
}

/**
 * Marks rows of Payments or Expenses removed, with today's date in their "Removed" cell, or (restore) clears it again.
 * Nothing is deleted. arg = {entries: [{tab: 'Payments' or 'Expenses', row, amount, invoice, what}], restore}.
 * Each entry says what the row holds, so a row that has changed since the app read it is never touched.
 */
function removeEntries_(arg) {
  const lists = lists_();
  writeAll_(removeWrites_(arg.entries, arg.restore, lists, 3));
  return { data: read_(lists) };
}

/** The checked writes that mark rows removed (or, restore, back again), as removeEntries_ describes. Nothing is written here. */
function removeWrites_(given, restore, lists, most) {
  const entries = Array.isArray(given) ? given : [];
  if (!entries.length || entries.length > most) throw new Error('There is nothing to remove.');
  const stamp = restore ? '' : today_();
  let writes = [];
  entries.forEach(entry => {
    const name = entry.tab === 'Payments' ? TAB.payments : entry.tab === 'Expenses' ? TAB.expenses : '';
    if (!name) throw new Error('Only payments and expenses can be removed.');
    const tab = listTab_(name), row = Number(entry.row);
    need_(tab, 'Removed');
    if (!(row > tab.headRow && row <= tab.sheet.getLastRow() && row === Math.floor(row))) throw new Error('That entry is no longer there. Press Refresh.');
    const line = tab.sheet.getRange(row, 1, 1, tab.width).getValues()[0], cell = heading => tab.col[heading] ? line[tab.col[heading] - 1] : '';
    const same = Math.abs((Number(cell('Amount')) || 0) - (Number(entry.amount) || 0)) < 0.005 &&
      String(cell('Invoice no.')).trim() === String(entry.invoice || '').trim() && String(cell('What')).trim() === String(entry.what || '').trim();
    if (!same) throw new Error('The ' + name + ' tab has changed since the app read it. Press Refresh and try again.');
    writes = writes.concat(checked_(tab, row, [{ heading: 'Removed', type: 'date', text: stamp }], lists));
  });
  return writes;
}

/* ---------- how a client got in touch ---------- */

/**
 * arg = {kind: 'booking', row, id, source, handle} or {kind: 'enquiry', row, name, source, handle}.
 * source is one of the "Got in touch by" options (or empty); handle is a handle or number, and may be empty.
 */
function setContact_(arg) {
  const lists = lists_(), items = contactItems_(arg);
  if (arg.kind === 'enquiry') writeAll_(checked_(enquiryTab_(), enquiryRow_(arg), items, lists));
  else writeAll_(checked_(bookingTab_(TAB.clients), bookingRow_(arg), items, lists));
  return { saved: true };
}

/** The two cells for how a client got in touch: {source, handle}. */
function contactItems_(given) {
  return [{ heading: 'Got in touch by', type: 'list:Got in touch by', text: String(given.source || '').trim() }, { heading: 'Handle or number', type: 'text', text: typed_(given.handle, 80) }];
}

/** arg = {row, name}. Checks that row of Enquiries still holds that enquiry, and gives back the row number. */
function enquiryRow_(arg) {
  const tab = enquiryTab_(), row = Number(arg.row);
  if (!(row > 1 && row <= tab.sheet.getLastRow() && row === Math.floor(row))) throw new Error('That enquiry is no longer there. Press Refresh.');
  if (String(tab.sheet.getRange(row, tab.col['Name']).getValue()).trim() !== String(arg.name).trim()) throw new Error('The enquiries have moved. Press Refresh and try again.');
  return row;
}

/* ---------- the client sheet: everything changed on it, saved in one go (version 20) ---------- */

/**
 * Confirm on the client sheet. Every part is checked first, with the same checks as the single changes; nothing is written
 * unless they all pass. Then it all goes in at once.
 * A booking: arg = {kind: 'booking', row, id, invoice, and any of
 *   payments: [{what, amount}]   new rows on Payments dated today (Hire, Bond in or Bond back), as addPayment
 *   remove: [{tab, row, amount, invoice, what}]   rows of Payments to mark removed, as removeEntries
 *   source: {source, handle}     how they got in touch, as setContact
 *   date: 'yyyy-mm-dd'           a new event date (Change the date); the due dates follow it in the tracker
 *   cancel: {reason, refund}     ticks Cancelled, and keeps the reason and the refund to send; version 67: and Cancelled on,
 *                                today. With keep: {refundSent, cancelledOn} (the Undo of a set back) both days go in as given
 *                                ('' for none), and the reason and refund as given, empty allowed
 *   restore: true                version 67: sets a cancelled booking back, emptying Cancelled, Cancel reason, Refund, Refund
 *                                sent and Cancelled on. Not with cancel; a booking that isn't cancelled is refused
 *   refundSent: true or false    the day the refund was sent, or empty
 *   details: {heading: value}    from the info sheet's Edit (version 30): any of DETAIL_FIELDS, only the ones that changed; an
 *                                empty value clears the cell, but the name can't be emptied
 *   notes: ['a note', ...]       the notes, one a line (all of them: the cell is replaced; none clears it)
 *   times: {'Setup time': '14:30', 'Start time': '16:00'}   on the Event day tab, as setEventDay writes them; '' clears one
 *   holdUntil: 'yyyy-mm-dd'      version 49: the day the date is held until, on the Money tab ("Hold until"); '' clears it}
 * An enquiry: arg = {kind: 'enquiry', row, name, and any of source, status, eventDate, reason}. Waiting on deposit makes the
 *   booking, as setEnquiryStatus does, with the new source if one is given; Cancelled keeps the reason, as setEnquiryStatus does.
 * Version 55, a booking also takes review: one of the Settings "Review" list, for the Videos tab's Review cell.
 * Version 71, never over the other phone's save: known = the rows of the payments on the page's screen, was = {heading: what the page
 * had} for the cells being changed. Nothing is written when the booking is cancelled already, its bond is back already, the same payment
 * went in within 3 days and isn't in known (the page asks; another: true logs it all the same), or a cell no longer holds what the page
 * had. The reason comes with the tracker as it is now (taken_).
 */
function saveClient_(arg) {
  const lists = lists_();
  if (arg.kind === 'enquiry') return saveEnquiry_(arg, lists);
  const row = bookingRow_(arg), clients = bookingTab_(TAB.clients), money = sideTab_(TAB.money);
  const invoice = String(money.sheet.getRange(row, need_(money, 'Invoice no.')).getDisplayValue()).trim();
  if (invoice !== String(arg.invoice == null ? '' : arg.invoice).trim()) throw new Error('The bookings have moved. Press Refresh and try again.');

  const onClients = [], skipped = [];
  if (arg.source) onClients.push.apply(onClients, contactItems_(arg.source));
  if (has_(arg, 'date')) {
    const date = String(arg.date == null ? '' : arg.date).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Pick the new event date.');
    onClients.push({ heading: 'Event date', type: 'date', text: date });
  }
  if (arg.cancel && arg.restore) throw new Error('A booking can be cancelled or set back, not both at once.');
  const cancelled = (arg.cancel || arg.restore) && /^yes$/i.test(String(clients.sheet.getRange(row, need_(clients, 'Cancelled')).getDisplayValue()).trim());
  if (arg.cancel && cancelled) throw taken_('Already cancelled' + dayWords_(clients.col[CANCELLED_ON] ? dayOf_(clients.sheet.getRange(row, clients.col[CANCELLED_ON]).getValue()) : '') + '.');
  if (arg.cancel) {
    const keep = arg.cancel.keep && typeof arg.cancel.keep === 'object' ? arg.cancel.keep : null, given = v => String(v == null ? '' : v).trim();
    const reason = tidy_(arg.cancel.reason, 330), none = !!keep && given(arg.cancel.refund) === '', refund = Number(arg.cancel.refund);      /* version 55: room for a picked Lost reason and the box's 300 */
    if (!reason && !keep) throw new Error('Say why the booking is cancelled.');
    if (!none && (!isFinite(refund) || refund < 0)) throw new Error('The refund needs to be an amount, zero or more.');
    const sent = keep ? given(keep.refundSent) : '', on = keep ? given(keep.cancelledOn) : today_();
    if ((sent && !realDay_(sent) && !options_(lists, 'Yes').includes(sent)) || (on && !realDay_(on))) throw new Error('The days to put back aren’t real days.');
    onClients.push({ heading: 'Cancelled', type: 'yes', text: options_(lists, 'Yes')[0] }, { heading: 'Cancel reason', type: 'text', text: reason },
      { heading: 'Refund', type: 'num', text: none ? '' : String(Math.round(refund * 100) / 100) }, { heading: 'Refund sent', type: 'tick', text: sent });
    onClients.push.apply(onClients, newerItems_(clients, [{ heading: CANCELLED_ON, type: 'date', text: on }], skipped));
  }
  if (arg.restore) {
    if (!cancelled) throw taken_('It isn’t cancelled.');
    Object.keys(CANCEL_FIELDS).forEach(heading => onClients.push({ heading: heading, type: CANCEL_FIELDS[heading], text: '' }));
    onClients.push.apply(onClients, newerItems_(clients, [{ heading: CANCELLED_ON, type: 'date', text: '' }], skipped));
  }
  if (has_(arg, 'refundSent')) onClients.push({ heading: 'Refund sent', type: 'tick', text: arg.refundSent ? today_() : '' });
  if (arg.details) {
    Object.keys(arg.details).forEach(heading => {
      if (!DETAIL_FIELDS.includes(heading)) throw new Error('"' + heading + '" is not a detail this app may change.');
      const text = typed_(arg.details[heading], heading === 'Client name' ? 80 : 120);
      if (heading === 'Client name' && !text) throw new Error('A booking needs a client name.');
      if (heading === 'Email' && text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) throw new Error('That email doesn’t look right.');
      onClients.push({ heading: heading, type: CLIENT_FIELDS[heading], text: text });
    });
  }
  if (has_(arg, 'notes')) onClients.push({ heading: 'Notes', type: 'lines', text: noteLines_(arg.notes || []) });
  let writes = onClients.length ? checked_(clients, row, onClients, lists) : [];
  if (arg.times) {
    const items = Object.keys(arg.times).map(heading => {
      if (!TIME_FIELDS.includes(heading)) throw new Error('"' + heading + '" is not a time this app may change.');
      return { heading: heading, type: EVENT_FIELDS[heading], text: String(arg.times[heading] == null ? '' : arg.times[heading]).trim() };
    });
    if (items.length) writes = writes.concat(checked_(sideTab_(TAB.eventDay), row, items, lists));
  }
  if (has_(arg, 'review')) {                     // version 55: did a review come in, on the Videos tab
    const videos = sideTab_(TAB.videos), items = newerItems_(videos, [{ heading: REVIEW, type: 'list:Review', text: typed_(arg.review, 120) }], skipped);
    if (items.length) writes = writes.concat(checked_(videos, row, items, lists));
  }

  if (has_(arg, 'holdUntil')) {                  // version 49: on the Money tab, beside Invoice sent
    const hold = String(arg.holdUntil == null ? '' : arg.holdUntil).trim();
    if (hold && !/^\d{4}-\d{2}-\d{2}$/.test(hold)) throw new Error('Pick the day to hold the date until.');
    need_(money, HOLD_UNTIL);
    writes = writes.concat(checked_(money, row, [{ heading: HOLD_UNTIL, type: 'date', text: hold }], lists));
  }

  const removing = Array.isArray(arg.remove) ? arg.remove : [];
  removing.forEach(entry => {
    if (entry.tab !== 'Payments' || String(entry.invoice || '').trim() !== invoice) throw new Error('Only this booking’s own payments can be removed here.');
  });
  if (removing.length) writes = writes.concat(removeWrites_(removing, false, lists, 20));

  let lines = [], first = 0;
  if (Array.isArray(arg.payments) && arg.payments.length) {
    lines = paymentLines_({ invoice: invoice, payments: arg.payments });
    notPaidYet_(invoice, lines, arg.another ? null : arg.known);
    const plan = planRows_(listTab_(TAB.payments), PAYMENT_FIELDS, lines, lists);
    writes = writes.concat(plan.writes); first = plan.first;
  }
  if (!writes.length && !skipped.length) throw new Error('There is nothing to save.');
  if (arg.was) unchanged_(writes, arg.was);
  writeAll_(writes);
  return { rows: lines.map((line, i) => first + i), skipped: skipped, data: read_(lists) };
}

/** Throws when the other phone logged one of these payments first, or gave the bond back (see saveClient_). */
function notPaidYet_(invoice, lines, known) {
  const since = dayOf_(new Date(Date.now() - 3 * 86400000)), paid = readPayments_(dayOf_, []).filter(p => p.invoice === invoice && !p.removed);
  const held = paid.reduce((sum, p) => sum + (p.what === 'Bond in' ? p.amount : p.what === 'Bond back' ? -p.amount : 0), 0);
  lines.forEach(line => {
    const what = line['What'], amount = Number(line['Amount']), same = paid.filter(p => p.what === what), last = same[same.length - 1];
    if (what === 'Bond back' && last && held < amount - 0.005) throw taken_('This bond was already given back' + dayWords_(last.date) + '.');
    const twin = Array.isArray(known) && same.find(p => Math.abs(p.amount - amount) < 0.005 && p.date >= since && !known.includes(p.row));
    if (twin) throw taken_('A $' + String(amount % 1 ? amount.toFixed(2) : amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' ' + (what === 'Hire' ? (same.length > 1 ? 'payment' : 'deposit') : what === 'Bond in' ? 'bond' : 'bond back') + ' was already logged' + dayWords_(twin.date) + '.', true);
  });
}
/** Throws when a cell about to be written no longer holds what the page had (was, as read_ gave it), nor already what is to go in it. */
function unchanged_(writes, was) {
  const plain = value => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  const now = write => write.type === 'date' ? dayOf_(write.cell.getValue()) : plain(write.type === 'time' ? write.cell.getDisplayValue() : write.cell.getValue());
  const changed = writes.filter(w => has_(was, w.heading) && now(w) !== plain(was[w.heading]) && now(w) !== plain(w.text));
  if (!changed.length) return;
  throw taken_('Not saved, as the tracker has changed since you opened this. ' + changed.map(w => {
    const shown = plain(w.cell.getDisplayValue().trim().replace(/\n+/g, ', '));
    return (w.heading === HOLD_UNTIL ? 'Deposit due is' : w.heading === 'Notes' ? 'The notes are' : w.heading + ' is') + ' now ' + (shown ? '“' + (shown.length > 300 ? shown.slice(0, 300) + '…' : shown) + '”' : 'empty');
  }).join(', ') + '. Yours is still here: tap again to save it.');
}

/** Confirm on an enquiry's sheet: how they got in touch, and its status. Call with the lock held. */
function saveEnquiry_(arg, lists) {
  const status = arg.status ? askedStatus_(arg.status, lists) : '', tab = enquiryTab_();
  let row, cell = null;
  if (status) {
    const open = openEnquiry_(arg, status);
    row = open.row; cell = open.cell;
  } else {
    row = enquiryRow_(arg);
  }
  const writes = arg.source ? checked_(tab, row, contactItems_(arg.source), lists) : [];
  if (!status && !writes.length) throw new Error('There is nothing to save.');
  let booking = { id: '', row: 0, invoice: '' };
  if (status === 'Waiting on deposit') {
    const fields = bookingFromEnquiry_(cell, arg.eventDate, lists);
    if (arg.source) {
      const given = contactItems_(arg.source);
      ['Got in touch by', 'Handle or number'].forEach((heading, i) => { if (given[i].text) fields[heading] = given[i].text; else delete fields[heading]; });
    }
    booking = planBooking_(fields, lists);         // checks every value; nothing is written yet
  }
  const skipped = [];
  writeAll_(writes.concat(booking.writes || [], status ? closeWrites_(tab, row, status, booking.id, { reason: arg.reason, until: untilDay_(arg, status, cell), reached: arg.status === 'Waiting on response', lists: lists, skipped: skipped }) : []));      // version 47: all or nothing
  return { id: booking.id, row: booking.row, invoice: booking.invoice, skipped: skipped, data: read_(lists) };
}

/* ---------- event day ---------- */

/**
 * arg = {row, id, field, value}. Saves one detail or tick for a booking.
 * field is Setup time, Start time (value "16:30"), Who is running it, or one of the ticks (value: the day it was
 * ticked, "2026-11-25", or "Yes"):
 * Fee paid in full, Bond paid, Board design approved, Venue confirmed, Start time set, Power sorted, and
 * Sticker printed (kept on the Designs tab). An empty value clears it.
 */
function setEventDay_(arg) {
  const row = bookingRow_(arg), field = String(arg.field || '');
  const onDesigns = has_(DESIGN_TICKS, field);
  if (!onDesigns && !has_(EVENT_FIELDS, field)) throw new Error('"' + field + '" is not a column this app may change.');
  const type = onDesigns ? DESIGN_TICKS[field] : EVENT_FIELDS[field];
  const value = type === 'text' ? tidy_(arg.value, 80) : String(arg.value == null ? '' : arg.value).trim();
  writeAll_(checked_(sideTab_(onDesigns ? TAB.designs : TAB.eventDay), row, [{ heading: field, type: type, text: value }], lists_()));
  return { saved: true };
}

/** arg = {row, id, items: [the ticked packing items]}. Packed turns to Yes once every item is ticked. */
function setPacking_(arg) {
  const row = bookingRow_(arg), given = Array.isArray(arg.items) ? arg.items.map(String) : [];
  given.forEach(item => { if (!PACKING.includes(item)) throw new Error('"' + item + '" is not on the packing list.'); });
  const ticked = PACKING.filter(item => given.includes(item));
  const lists = lists_();
  writeAll_(checked_(sideTab_(TAB.eventDay), row, [
    { heading: 'Packed items', type: 'text', text: ticked.join(', ') },
    { heading: 'Packed', type: 'yes', text: ticked.length === PACKING.length ? options_(lists, 'Yes')[0] : '' }
  ], lists));
  return { saved: true };
}

/* ---------- designs ---------- */

/**
 * arg = {row, id, brief: {names, line2, defaultWording, thanksWording, colours, notes}, generated}.
 * Only the parts of the brief that are sent are saved. generated = true also stamps today in "Styles made on".
 */
function saveBrief_(arg) {
  const row = bookingRow_(arg), brief = arg.brief || {};
  const items = Object.keys(BRIEF_FIELDS).filter(key => has_(brief, key)).map(key => {
    const value = Array.isArray(brief[key]) ? brief[key].join(', ') : brief[key];
    // the notes keep their line breaks; everything else is one line
    const text = key === 'notes' ? String(value == null ? '' : value).split(/\r?\n/).map(line => tidy_(line, 500)).join('\n').trim().slice(0, 2000) : tidy_(value, 200);
    return { heading: BRIEF_FIELDS[key], type: 'text', text: text };
  });
  if (arg.generated) items.push({ heading: 'Styles made on', type: 'date', text: today_() });
  if (!items.length) throw new Error('There is nothing in the brief to save.');
  writeAll_(checked_(sideTab_(TAB.designs), row, items, lists_()));
  return { saved: true };
}

/** A ticked style is kept as its name: "wmhb default", "Style 4: Arch", or empty when nothing is ticked. */
function styleName_(value) {
  const name = tidy_(value, 60);
  if (name && name !== 'wmhb default' && !/^Style \d{1,2}: \S.*$/.test(name)) throw new Error('"' + name + '" is not a style name.');
  return name;
}

/** arg = {row, id, screen, board}. Saves the ticked screen style, the ticked board style, or both. */
function setDesignPick_(arg) {
  const row = bookingRow_(arg), items = [];
  if (has_(arg, 'screen')) items.push({ heading: 'Screen design', type: 'text', text: styleName_(arg.screen) });
  if (has_(arg, 'board')) items.push({ heading: 'Board design', type: 'text', text: styleName_(arg.board) });
  if (!items.length) throw new Error('There is no style to save.');
  writeAll_(checked_(sideTab_(TAB.designs), row, items, lists_()));
  return { saved: true };
}

/**
 * The client's sticker width (version 35): arg = {row, id, width}. A whole number of millimetres from 50 to 650, written in
 * the Designs tab's "Sticker width (mm)". Anything else is refused in words, and nothing is written.
 */
function setStickerWidth_(arg) {
  const row = bookingRow_(arg), designs = sideTab_(TAB.designs), width = String(arg.width == null ? '' : arg.width).trim();
  if (!designs.col[STICKER_WIDTH.heading]) throw new Error('The Designs tab is missing its "' + STICKER_WIDTH.heading + '" heading. Nothing was changed. Tell Aadil.');
  if (!/^\d+$/.test(width) || Number(width) < STICKER_WIDTH.least || Number(width) > STICKER_WIDTH.most) {
    throw new Error('The sticker width needs to be a whole number of millimetres, from ' + STICKER_WIDTH.least + ' to ' + STICKER_WIDTH.most + '.');
  }
  writeAll_(checked_(designs, row, [{ heading: STICKER_WIDTH.heading, type: 'num', text: width }], lists_()));
  return { saved: true, width: Number(width) };
}

/** The ID inside a Drive folder link, or '' if it isn't one. */
function folderId_(link) {
  const match = /\/folders\/([-\w]{20,})/.exec(String(link)) || /[?&]id=([-\w]{20,})/.exec(String(link));
  return match ? match[1] : '';
}

/** The designs folder, "07 Client Designs", from the script property DESIGNS_FOLDER. */
function designsFolder_() {
  const id = folderId_(PropertiesService.getScriptProperties().getProperty('DESIGNS_FOLDER') || '');
  if (!id) throw new Error('The designs folder isn’t set up yet. Tell Aadil: add a script property called DESIGNS_FOLDER holding the link to 07 Client Designs.');
  try { return DriveApp.getFolderById(id); } catch (err) { throw new Error('Couldn’t open the designs folder. Tell Aadil to check DESIGNS_FOLDER in the script properties.'); }
}

/** True when the folder sits directly inside the designs folder. */
function inDesigns_(folder, designs) {
  const parents = folder.getParents();
  while (parents.hasNext()) if (parents.next().getId() === designs.getId()) return true;
  return false;
}

/**
 * arg = {row, id, name, mime, data}. data is the picture as base64 text.
 * Saves it in the client's own folder inside the designs folder, named like the invoice folders: "005, Ruby"
 * (the last three digits of the invoice number, a comma, the client's name). The folder is made the first time,
 * and its link is kept in Designs > Photos link. A link there to a folder anywhere else is never written to.
 */
function addBriefPhoto_(arg) {
  const row = bookingRow_(arg), mime = String(arg.mime || ''), data = String(arg.data || '');
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) throw new Error('That file is not a picture the app can use. Try a JPG or a PNG.');
  if (!data) throw new Error('The picture arrived empty. Try again.');
  if (data.length > PHOTO_MAX_CHARS) throw new Error('That picture is too big. Try a smaller one.');

  const designs = sideTab_(TAB.designs), place = clientFolder_(row, designs), folder = place.folder;
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(data), mime, tidy_(arg.name, 80).replace(/[\\/]/g, ' ') || 'Brief photo'));
  onUndo_(() => file.setTrashed(true));      // version 47: if the save then fails, the photo goes back out
  place.keepLink();
  return { photo: { id: file.getId(), name: file.getName() }, folder: folder.getUrl() };
}

/**
 * The client's own folder inside the designs folder, named like the invoice folders: "005, Ruby". The one Designs > Photos
 * link points to if it sits directly inside the designs folder; otherwise one of that name there, or a new one. A folder
 * anywhere else is never written to. Gives back {folder, keepLink()}: keepLink() points Photos link at it, after a save.
 * Call before writing anything else: it checks the Photos link cell first.
 */
/** A client's folder name, "005, Ruby", in 07 Client Designs and (version 40) 02 Client Invoices. */
function clientFolderName_(row) {
  const clients = bookingTab_(TAB.clients), money = sideTab_(TAB.money);
  const client = tidy_(clients.sheet.getRange(row, need_(clients, 'Client name')).getDisplayValue(), 80).replace(/[\\/]/g, ' ');
  const invoice = String(money.sheet.getRange(row, need_(money, 'Invoice no.')).getDisplayValue()).trim();
  const number = /^INV-(\d+)$/.exec(invoice);
  if (!number && clients.col['Package'] && isFree_(clients.sheet.getRange(row, clients.col['Package']).getDisplayValue())) {
    /* version 46: a free event has no invoice number, so its folder takes its booking ID's: "Free 012, Hope Trust" */
    const id = /^B-(\d+)$/.exec(String(clients.sheet.getRange(row, need_(clients, 'Booking ID')).getDisplayValue()).trim());
    if (id) return 'Free ' + id[1].slice(-3) + ', ' + client;
  }
  if (!number) throw new Error('This booking has no invoice number yet, so its designs folder can’t be named. Add it on the Money tab, then try again.');
  return number[1].slice(-3) + ', ' + client;
}
function clientFolder_(row, designs) {
  const name = clientFolderName_(row);
  const linkCell = checked_(designs, row, [{ heading: 'Photos link', type: 'text', text: 'https://drive.google.com' }], lists_())[0];

  const top = designsFolder_();
  let folder = linkedFolder_(row, designs, top);
  if (!folder) { const same = top.getFoldersByName(name); folder = same.hasNext() ? same.next() : top.createFolder(name); }
  return {
    folder: folder,
    keepLink: () => { if (folderId_(links_(designs, 'Photos link', row, 1)[0] || '') !== folder.getId()) { linkCell.text = folder.getUrl(); writeValue_(linkCell); } }
  };
}

/**
 * Version 36: each live booking whose Photos link is empty gets its designs folder, a few at a time (Aadil: it should already be
 * there when the client goes from enquiry to Waiting on deposit). Quiet when it can't. Version 71: made just after the save that
 * makes the booking (followGmail_) and every hour (stop = when to stop), never in a read or a save, as Drive can be slow to answer.
 */
function makeMissingFolders_(stop) {
  try {
    if (!PropertiesService.getScriptProperties().getProperty('DESIGNS_FOLDER')) return;
    const clients = bookingTab_(TAB.clients), designs = sideTab_(TAB.designs);
    if (!designs.col['Photos link']) return;
    const first = clients.headRow + 1, count = LAST_BOOKING_ROW - clients.headRow;
    const names = clients.sheet.getRange(first, need_(clients, 'Client name'), count, 1).getDisplayValues();
    const cancelled = clients.col['Cancelled'] ? clients.sheet.getRange(first, clients.col['Cancelled'], count, 1).getDisplayValues() : [];
    const links = designs.sheet.getRange(first, designs.col['Photos link'], count, 1).getDisplayValues();
    let made = 0;
    for (let i = 0; i < count && made < 8; i++) {
      if (stop && Date.now() > stop) break;
      if (!String(names[i][0]).trim() || String(links[i][0]).trim() || /^yes$/i.test(String((cancelled[i] || [''])[0]).trim())) continue;
      try { const place = clientFolder_(first + i, designs); place.keepLink(); made++; } catch (err) { /* no invoice number yet, and so on */ }
    }
  } catch (err) { /* the next hour tries again */ }
}

/** The folder Designs > Photos link points to, if it sits directly inside the designs folder; null otherwise. Makes nothing. */
function linkedFolder_(row, designs, top) {
  const linked = folderId_(links_(designs, 'Photos link', row, 1)[0] || '');
  if (!linked) return null;
  try { const f = DriveApp.getFolderById(linked); return inDesigns_(f, top || designsFolder_()) ? f : null; } catch (err) { return null; }      // gone, or not shared
}

/** arg = {row, id}. The client's brief photos, newest first, for the app to show and to use in the styles. */
function getBriefPhotos_(arg) {
  const row = bookingRow_(arg), designs = sideTab_(TAB.designs);
  const id = folderId_(links_(designs, 'Photos link', row, 1)[0] || '');
  if (!id) return { photos: [] };
  const files = DriveApp.getFolderById(id).getFiles(), pictures = [];
  while (files.hasNext()) {
    const file = files.next();
    if (designFile_(file)) continue;          // the Design sheet's own pictures (version 32) aren't brief photos
    if (/^image\/(jpeg|png|webp)$/.test(String(file.getMimeType()))) pictures.push({ file: file, made: file.getDateCreated().getTime() });
  }
  pictures.sort((a, b) => b.made - a.made);
  return {
    photos: pictures.slice(0, PHOTOS_SHOWN).map(one => {
      const blob = one.file.getBlob();
      return { id: one.file.getId(), name: one.file.getName(), mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
    })
  };
}

/* ---------- the design: its pictures and the board they make (versions 32 and 33) ---------- */

/** A Drive file id from its link ("…/file/d/ID/view", "…?id=ID", or a bare id); '' if there is none. */
function fileId_(link) {
  const text = String(link || '').trim();
  const match = /\/d\/([-\w]{20,})/.exec(text) || /[?&]id=([-\w]{20,})/.exec(text) || /^([-\w]{20,})$/.exec(text);
  return match ? match[1] : '';
}
/** True for a file the Design sheet saved (its description starts with the note). */
const designFile_ = file => String(file.getDescription() || '').indexOf(DESIGN_NOTE) === 0;
/** True when the file sits directly in that folder. */
function inFolder_(file, folder) {
  const parents = file.getParents();
  while (parents.hasNext()) if (parents.next().getId() === folder.getId()) return true;
  return false;
}
const designDay_ = file => Utilities.formatDate(file.getDateCreated(), book_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');

/**
 * arg = {row, id, part: 'screen' | 'sticker' (or version 32's 'top' | 'bottom'), mime, data}. data is the picture as base64 text.
 * Saves it in the client's folder as "Screen.png" (its own ending), points the part's column at it, then puts the picture it
 * replaces in the Drive bin, but only if it is the file that column pointed to and it sits in that client's folder. Nothing
 * is ever deleted for good. Gives back the new file's id and the day it was added.
 */
function saveDesignFile_(arg) {
  const row = bookingRow_(arg), key = String(arg.part || ''), part = has_(DESIGN_PARTS, key) ? DESIGN_PARTS[key] : null;
  if (!part) throw new Error('"' + key + '" is not a part of the design.');
  const mime = String(arg.mime || ''), data = String(arg.data || '');
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) throw new Error('That file is not a picture the app can use. Try a PNG or a JPG.');
  if (!data) throw new Error('The picture arrived empty. Try again.');
  if (data.length > DESIGN_MAX_CHARS) throw new Error('That picture is too big. Try a smaller one.');

  const designs = sideTab_(TAB.designs);
  const cell = checked_(designs, row, [{ heading: part.heading, type: 'text', text: 'https://drive.google.com' }], lists_())[0];     // the column is there and holds no formula
  const was = fileId_(links_(designs, part.heading, row, 1)[0] || '');
  const place = clientFolder_(row, designs);
  const ending = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' }[mime];
  const file = place.folder.createFile(Utilities.newBlob(Utilities.base64Decode(data), mime, part.name + ending));
  onUndo_(() => file.setTrashed(true));      // version 47: if the save then fails, the picture goes back out
  file.setDescription(DESIGN_NOTE + ': ' + part.name);
  cell.text = file.getUrl(); writeValue_(cell);
  place.keepLink();
  if (was && was !== file.getId()) {
    try { const old = DriveApp.getFileById(was); if (inFolder_(old, place.folder)) old.setTrashed(true); } catch (err) { /* already gone: nothing to bin */ }
  }
  return { id: file.getId(), added: designDay_(file) };
}

/**
 * A part's current file: {id: '', file: null} when its column is empty; {id, file: null, gone: true} when the file was
 * deleted for good, sits in the Drive bin or is no longer shared with the script; otherwise {id, file}. Never throws for
 * one missing picture, so the other two still come back.
 */
function designFileOf_(designs, row, key) {
  const id = fileId_(links_(designs, DESIGN_PARTS[key].heading, row, 1)[0] || '');
  if (!id) return { id: '', file: null };
  try {
    const file = DriveApp.getFileById(id);
    return file.isTrashed() ? { id: id, file: null, gone: true } : { id: id, file: file };
  } catch (err) { return { id: id, file: null, gone: true }; }
}

/**
 * arg = {row, id, parts: ['screen', …]}. The current files of those parts, as {id, added, mime, data}; null for a part with
 * none; {id, gone: true} for a part whose file is no longer in Drive (see designFileOf_).
 */
function getDesignFiles_(arg) {
  const row = bookingRow_(arg), designs = sideTab_(TAB.designs), out = {};
  const keys = Array.isArray(arg.parts) && arg.parts.length ? arg.parts.map(String) : Object.keys(DESIGN_PARTS);
  keys.forEach(key => {
    if (!has_(DESIGN_PARTS, key)) throw new Error('"' + key + '" is not a part of the design.');
    const one = designFileOf_(designs, row, key);
    if (!one.id) { out[key] = null; return; }
    if (one.gone) { out[key] = { id: one.id, gone: true }; return; }
    const blob = one.file.getBlob();
    out[key] = { id: one.id, added: designDay_(one.file), mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
  });
  return { files: out };
}

/**
 * arg = {row, id, view: 'front' | 'angle', data, mark}. The finished board as the app drew it (a JPEG, base64), saved in the
 * client's folder as "Board front.jpg" or "Board angle.jpg", marked with the file ids it was made from (mark, in its
 * description). Older copies of that picture the app saved there go to the Drive bin.
 */
function saveDesignBoard_(arg) {
  const row = bookingRow_(arg), key = String(arg.view || ''), view = has_(DESIGN_VIEWS, key) ? DESIGN_VIEWS[key] : '';
  if (!view) throw new Error('"' + key + '" is not a view of the board.');
  const data = String(arg.data || ''), mark = String(arg.mark || '');
  if (!data) throw new Error('The picture arrived empty. Try again.');
  if (data.length > PHOTO_MAX_CHARS) throw new Error('That picture is too big.');
  if (!/^[-\w,]{0,200}$/.test(mark)) throw new Error('The board’s mark can only hold file ids.');
  const place = clientFolder_(row, sideTab_(TAB.designs));
  const file = place.folder.createFile(Utilities.newBlob(Utilities.base64Decode(data), 'image/jpeg', view + '.jpg'));
  file.setDescription(DESIGN_NOTE + ' board: ' + mark);
  place.keepLink();
  const same = place.folder.getFilesByName(view + '.jpg');
  while (same.hasNext()) { const f = same.next(); if (f.getId() !== file.getId() && designFile_(f)) f.setTrashed(true); }
  return { id: file.getId(), folder: place.folder.getName() };          // version 36: Upload to Drive says where it went
}
const boardFile_ = file => String(file.getDescription() || '').indexOf(DESIGN_NOTE + ' board') === 0;

/**
 * Version 36: arg = {row, id}. The pictures in the client's designs folder (PNG, JPG), newest first, for the Design sheet to
 * pick the screen and sticker from: {folder, name, pictures: [{id, name, added, thumb}]}. The board pictures the app saves there
 * are left out. thumb is a small preview (PNG, base64) or ''. Makes the folder if the booking has none yet.
 */
function listDesignPictures_(arg) {
  const row = bookingRow_(arg), designs = sideTab_(TAB.designs);
  let folder = linkedFolder_(row, designs);
  if (!folder) { const place = clientFolder_(row, designs); place.keepLink(); folder = place.folder; }
  const files = folder.getFiles(), found = [];
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed() || boardFile_(file) || !/^image\/(jpeg|png)$/.test(String(file.getMimeType()))) continue;
    found.push({ file: file, made: file.getDateCreated().getTime() });
  }
  found.sort((a, b) => b.made - a.made);
  return {
    folder: folder.getUrl(), name: folder.getName(),
    pictures: found.slice(0, 40).map(one => {
      let thumb = ''; try { const t = one.file.getThumbnail(); if (t) thumb = Utilities.base64Encode(t.getBytes()); } catch (err) { /* no preview */ }
      return { id: one.file.getId(), name: one.file.getName(), added: designDay_(one.file), thumb: thumb };
    })
  };
}

/**
 * Version 36: arg = {row, id, part: 'screen' | 'sticker', file}. Links a picture already in the client's designs folder to
 * that part (its link under "Screen file" or "Sticker file"). Nothing is uploaded, copied or renamed. A file outside the
 * folder, a board picture, or one that isn't a PNG or JPG is refused.
 */
function linkDesignFile_(arg) {
  const row = bookingRow_(arg), key = String(arg.part || ''), part = has_(DESIGN_PARTS, key) && !DESIGN_PARTS[key].old ? DESIGN_PARTS[key] : null;
  if (!part) throw new Error('"' + key + '" is not a part of the design.');
  const designs = sideTab_(TAB.designs), folder = linkedFolder_(row, designs);
  if (!folder) throw new Error('This client has no designs folder yet. Press Refresh and try again.');
  let file = null;
  try { file = DriveApp.getFileById(String(arg.file || '')); } catch (err) { file = null; }
  if (!file || file.isTrashed() || !inFolder_(file, folder)) throw new Error('That picture is no longer in the client’s folder. Press Refresh and try again.');
  if (boardFile_(file) || !/^image\/(jpeg|png)$/.test(String(file.getMimeType()))) throw new Error('That file is not a picture the app can use. Pick a PNG or a JPG.');
  const cell = checked_(designs, row, [{ heading: part.heading, type: 'text', text: file.getUrl() }], lists_())[0];
  writeValue_(cell);
  return { id: file.getId(), added: designDay_(file) };
}

/**
 * arg = {row, id, views: ['front', 'angle']}. The finished board pictures the app saved, as {data, mark}, or null for none
 * (an empty list of views gives none: only the check below). gone = the parts whose file is no longer in Drive, so the app
 * draws the board without them even when a picture's mark still matches.
 */
function getDesignBoard_(arg) {
  const row = bookingRow_(arg), designs = sideTab_(TAB.designs), folder = linkedFolder_(row, designs), out = {};
  const keys = Array.isArray(arg.views) ? arg.views.map(String) : Object.keys(DESIGN_VIEWS);
  keys.forEach(key => {
    if (!has_(DESIGN_VIEWS, key)) throw new Error('"' + key + '" is not a view of the board.');
    out[key] = null;
    if (!folder) return;
    let best = null;
    const same = folder.getFilesByName(DESIGN_VIEWS[key] + '.jpg');
    while (same.hasNext()) { const f = same.next(); if (designFile_(f) && !f.isTrashed() && (!best || f.getDateCreated() > best.getDateCreated())) best = f; }
    if (best) out[key] = { mark: String(best.getDescription()).replace(DESIGN_NOTE + ' board: ', ''), data: Utilities.base64Encode(best.getBlob().getBytes()) };
  });
  return { boards: out, gone: Object.keys(DESIGN_PARTS).filter(key => designFileOf_(designs, row, key).gone) };
}

/* ---------- dates ---------- */

function isDate_(value) {
  return Object.prototype.toString.call(value) === '[object Date]';
}

/** The number a sheet stores for a date. */
function serial_(year, month, day) {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 864e5);
}

/** Reads a typed date such as "5 December 2026". A month on its own ("January 2027") is not a full date, so it gives ''. */
function looseDate_(typed) {
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const text = String(typed == null ? '' : typed).trim().replace(/^[A-Za-z]{3,9},?\s+(?=\d)/, '');   // drops a leading "Sat "
  let year, month, day, m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text))) { year = +m[1]; month = +m[2] - 1; day = +m[3]; }
  else if ((m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})$/.exec(text))) { day = +m[1]; month = MONTHS.indexOf(m[2].toLowerCase()); year = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text))) { day = +m[1]; month = +m[2] - 1; year = +m[3]; }
  else return '';
  const check = new Date(Date.UTC(year, month, day));
  if (month < 0 || month > 11 || check.getUTCDate() !== day || check.getUTCMonth() !== month) return '';
  return year + '-' + ('0' + (month + 1)).slice(-2) + '-' + ('0' + day).slice(-2);
}
