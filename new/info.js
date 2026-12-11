"use strict";
/* wmhb app: a booking's info sheet (version 30, Aadil's layout 1, "List"). It is the client sheet that isn't Money (client.js
   opens both), and it opens from the day card's details, the list, search and Event day.
   - What opens is for looking: the name, then the event type, the invoice number and the status; every way to reach them,
     small; when and where; the package and how they found us; and the notes, one per line. Nothing changes there, so it has no
     Confirm bar.
   - Edit swaps it, in place, for a form. What is typed is held until Confirm, which saves it all in one call (saveClient with
     details, notes and times), then shows the sheet again with the new details. Cancel, Escape, a tap on the dark layer and a
     swipe down go back to what opens, asking "Discard changes?" first if anything was changed.
   Not in the form, on purpose: the package and add-ons (they change the price, so they stay on Money), the status (it follows
   the money) and cancelling. */

const NOTE_MAX = 300, NOTES_MOST = 12;        /* a note box stops typing at 300 characters (a longer note already there is kept whole); 12 boxes at most */
const ciIcon = (path, size) => "<svg class=\"ci-i\" width=\"" + size + "\" height=\"" + size + "\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">" + path + "</svg>";
const CI_ICON = {
  edit: '<path d="M4 20l1-4.2L16.2 4.6a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.2 19z"/><path d="M14.5 6.3l3.2 3.2"/>',
  date: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  box: '<path d="M3.5 8L12 3.5 20.5 8v8L12 20.5 3.5 16z"/><path d="M3.5 8l8.5 4.5L20.5 8M12 12.5v8"/>',
  found: '<path d="M3.5 12h11M10.5 8l4 4-4 4"/><path d="M14 4h6v16h-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cross: '<path d="M7 7l10 10M17 7L7 17"/>'
};
/* a contact line's icon: the app's own set for how a client got in touch (a phone is "Text or call") */
const CI_SRC = { Phone: "Text or call", Email: "Email", Instagram: "Instagram", Messenger: "Messenger", TikTok: "TikTok", WhatsApp: "WhatsApp" };
/** "Fri 25 Dec 2026": the weekday, and always the year. */
const fullDay = iso => fmt(iso) + " " + dParts(iso).y;
/** The notes as lines: one note per line, trimmed, empty lines dropped. An older note that is one paragraph stays one line. */
const noteLines = v => txt(v).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
/** A small pill link (Call, Text, Email, Open, Map): 26 px to look at, 44 px to tap. A web address opens in a new tab. */
const miniLink = (words, href, label) => "<a class=\"ci-mini\" href=\"" + esc(href) + "\"" + (/^https:/.test(href) ? " target=\"_blank\" rel=\"noopener\"" : "") + " aria-label=\"" + esc(label) + "\">" + esc(words) + "</a>";

/* ---------- what opens ---------- */
/** The status pill: as the sheet has shown it (it follows the money), Date needed with no date yet, or Cancelled. [class, words] */
function infoStatus(f) {
  if (f.cancelled) return ["over", "Cancelled"];
  const k = BOOKING_KEYS.find(k => k[0] === f.stage) || BOOKING_KEYS[0];
  return [{ waiting: "waiting", deposit: "deposit", booked: "", done: "over" }[k[0]], f.date ? k[1] : "Date needed"];
}
function infoHead(b, f) {
  const st = infoStatus(f), what = [esc(txt(b.type)), txt(b.invoice) ? "<b>" + esc(b.invoice) + "</b>" : ""].filter(Boolean).join(", ");
  return "<div class=\"ci-h\"><div class=\"t\"><h2 id=\"dlg-title\" tabindex=\"-1\">" + esc(b.client) + "</h2><p class=\"ci-s\">" + (what ? "<span>" + what + "</span>" : "") +
    "<span class=\"pill2" + (st[0] ? " " + st[0] : "") + "\">" + st[1] + "</span></p></div>" +
    "<button class=\"ci-pill ci-top\" type=\"button\" data-do=\"ci-edit\" data-fid=\"ci-edit\" aria-label=\"Edit details\">" + ciIcon(CI_ICON.edit, 15) + "Edit</button></div>" +
    (f.cancelled && txt(b.cancelReason) ? "<p class=\"ci-why\">" + esc(b.cancelReason) + "</p>" : "");
}
/** Every way to reach them, first and small: one slim line each, in the order contactRows gives (how they got in touch first). */
function infoContact(b) {
  const rows = contactRows(b, false);
  return "<div class=\"ci-c wm-track\">" + (rows.length ? rows.map(r => "<div class=\"r\">" + sourceIcon(CI_SRC[r[0]] || "Website form", 16) + "<span class=\"v\"><span class=\"sr\">" + esc(r[0]) + " </span>" + esc(r[1]) + "</span>" +
    "<span class=\"a\">" + r[2].map(l => miniLink(l[0], l[1], l[0] + " " + r[1])).join("") + "</span></div>").join("") : "<p class=\"ci-none\">No contact details yet.</p>") + "</div>";
}
/** One row of the lists below: an icon, what it says (and a small second line), and maybe a pill on the right. main and small are HTML. */
const ciRow = (icon, main, small, end) => "<div class=\"r\">" + ciIcon(icon, 18) + "<span class=\"v\">" + main + (small ? "<small>" + small + "</small>" : "") + "</span>" + (end || "") + "</div>";
const nilWords = words => "<span class=\"ci-nil\">" + words + "</span>";
function whenRows(b, f) {
  const e = b.eventDay || {}, t = timesOf(b), venue = txt(b.venue), where = [txt(b.suburb), txt(b.region)].filter(Boolean).join(", ");
  const map = venue && !/^(to be confirmed|tbc)$/i.test(venue)
    ? miniLink("Map", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([venue, txt(b.suburb), txt(b.region)].filter(Boolean).join(", ")), "Map of " + venue) : "";
  return "<h3 class=\"ci-sh\">When and where</h3><div class=\"ci-l\">" +
    ciRow(CI_ICON.date, f.date ? esc(fullDay(f.date)) : nilWords("No date yet")) +
    ciRow(CI_ICON.time, t ? esc(timesWords(t)) : "<span class=\"fnotime\">Time not set yet</span>", txt(e.setupTime) ? "Set up " + esc(timeShown(e.setupTime)) : "") +
    ciRow(CI_ICON.pin, venue ? esc(venue) : nilWords("No venue yet"), esc(where), map) + "</div>";
}
/* "Found us on Instagram"; a way that isn't a place to be found on reads "Found us: Referral" */
const ON_WHERE = ["Instagram", "Facebook", "TikTok", "Google", "Messenger", "WhatsApp", "Pinterest", "YouTube"];
/* Version 48: what the booking's package includes, from its ticks on the Prices tab (H to N), in words: Milestone gives
   "With a custom board, a highlight reel and a host". Custom ticks everything (its price is typed), so it says nothing, and
   battery power is never promised (not offered for now). */
const PKG_WORDS = [[/^highlight reel/i, "a highlight reel"], [/^custom board/i, "a custom board"], [/^host\b/i, "a host"], [/^second event/i, "a second event"]];
function includedWords(b) {
  const pkg = (S.T || readTerms(S.data)).packages[txt(b.pkg)];
  if (!pkg || sameWords(b.pkg, "Custom")) return "";
  const got = PKG_WORDS.filter(w => (pkg.includes || []).some(h => w[0].test(h))).map(w => w[1]);
  return got.length ? "With " + listAnd(got) : "";
}
function bookingRows(b) {
  const adds = addOnsOf(b), found = txt(b.source), more = [txt(b.referredBy) ? "Referred by " + txt(b.referredBy) : "", sourceOf(b, false).source ? "Got in touch by " + sourceOf(b, false).source : ""].filter(Boolean);
  const main = found ? (ON_WHERE.includes(found) ? "Found us on " : "Found us: ") + found : more.shift();
  return "<h3 class=\"ci-sh\">Booking</h3><div class=\"ci-l\">" + ciRow(CI_ICON.box, txt(b.pkg) ? esc(b.pkg) : nilWords("No package yet"), esc([includedWords(b)].concat(adds).filter(Boolean).join(", "))) +
    (main ? ciRow(CI_ICON.found, esc(main), esc(more.join(", "))) : "") + "</div>";
}
const addNoteBtn = (tap, fid) => "<button class=\"ci-add\" type=\"button\" data-do=\"" + tap + "\" data-fid=\"" + fid + "\">" + ciIcon(CI_ICON.plus, 16) + "Add a note</button>";
function notesView(b) {
  const lines = noteLines(b.notes);
  return "<h3 class=\"ci-sh\">Notes</h3>" + (lines.length ? "<ul class=\"ci-n\">" + lines.map(l => "<li>" + esc(l) + "</li>").join("") + "</ul>" : "") +
    (lines.length < NOTES_MOST ? addNoteBtn("ci-add-note", "ci-add-note") : "");
}
/* Version 55: "Did a review come in?" While the tracker's Next step says Ask for review, the tracker's Review list as chips; a
   tap saves it on the Videos tab at once (saveClient review), and the Dashboard's Review row and review idea follow it. Once
   asked, it stays on the open sheet (held.rv) when Next step moves on, so a wrong tap can be changed and focus stays put. */
const askingReview = b => /ask\s+for\s+(a\s+)?reviews?/i.test(txt(b.nextStep));
let rvSaving = false;
function reviewAsk(b) {
  const list = settingsList("Review"); if (!(askingReview(b) || held.rv) || !list.length || moneyOf(b).cancelled) return "";
  held.rv = true;
  const now = txt(b.videos && b.videos.review), all = now && !list.includes(now) ? [now].concat(list) : list;
  return "<h3 class=\"ci-sh\" id=\"ci-rv-h\">Did a review come in?</h3><div class=\"ci-review\">" + pickChips("ci-review", all, now, "Did a review come in?", "ci-rv") + "</div>";
}
async function saveReview(el) {
  const id = sheetFor, b = whoOf(id); if (!b || id[0] !== "b" || rvSaving) return;
  const v = el.dataset.v, row = b.row; if (v === txt(b.videos && b.videos.review)) return;
  pickedChip(el); rvSaving = true;
  const res = await save("saveClient", { kind: "booking", row, id: b.id, invoice: b.invoice, review: v }, data => { const m = data.bookings.find(x => x.row === row); if (m) m.videos = Object.assign({}, m.videos || {}, { review: v }); });
  rvSaving = false;
  if (!dlg.open || sheetKind !== "client" || sheetFor !== id) return;
  const said = res ? "Saved: " + v + "." : heldToast; if (!res) heldToast = "";          /* the view has no line for a failure until one is said: it goes in the same line */
  keepFocus(() => openSheet(id, true, said));
}
/** What opens, top to bottom. */
function infoView(b) {
  const f = moneyOf(b);
  return infoHead(b, f) + emailBlock(b) + reviewAsk(b) + infoContact(b) + whenRows(b, f) + bookingRows(b) + notesView(b) + (f.cancelled ? "" : linksPart(b));
}
/** The bottom of what opens: nothing to confirm, only what was saved (or went wrong), and only when there is something to say. */
const infoFoot = (said, wrong) => said || wrong ? "<div class=\"sfoot ci-vfoot\" id=\"sfoot\"><p class=\"said\" id=\"said\" role=\"status\">" + esc(said || "") + "</p><p class=\"err\" id=\"err\" role=\"alert\">" + esc(wrong || "") + "</p></div>" : "";

/* ---------- Edit ---------- */
/* The boxes, by the tracker's headings, and the words a save says for each. Times and notes are held as well. */
const CI_WORDS = { "Client name": "the name", "Phone": "the phone number", "Instagram": "the Instagram", "Email": "the email", "Venue": "the venue", "Suburb": "the suburb",
  "Region": "the region", "Event type": "the event type", "How they found us": "how they found us", "Referred by": "who referred them" };
/** What the boxes start with: the booking as the tracker has it. Times as "16:30" ("" when none, or when the tracker's can't be read). */
function editValues(b) {
  const e = b.eventDay || {};
  return { "Client name": txt(b.client), "Phone": txt(b.phone), "Instagram": txt(b.insta), "Email": txt(b.email), "Venue": txt(b.venue), "Suburb": txt(b.suburb), "Region": txt(b.region),
    "Event type": txt(b.type), "How they found us": txt(b.source), "Referred by": txt(b.referredBy), start: clockOf(e.startTime), setup: clockOf(e.setupTime), notes: noteLines(b.notes) };
}
/** "Ends 10:00pm. The 6 hours come from the package." when the start and the hours are both known; '' otherwise. */
function endsWords(b, start) {
  const hours = num((b.eventDay || {}).hours), extra = Math.abs(num(b.extraHours)), c = /^\d{2}:\d{2}$/.test(start || "") ? start : "";
  if (!c || !(hours > 0)) return "";
  const p = c.split(":").map(Number), at = p[0] * 60 + p[1] + Math.round(hours * 60), two = n => String(n).padStart(2, "0");
  const h = n => n + " hour" + (n === 1 ? "" : "s");
  return "Ends " + sayClock(two(Math.floor(at / 60) % 24) + ":" + two(at % 60)) + ". The " + h(hours) + (hours === 1 ? " comes" : " come") + " from the package" + (extra > 0 ? " and " + extra + " extra hour" + (extra === 1 ? "" : "s") : "") + ".";
}
const ciOff = () => held && held.saving ? " disabled" : "";
/* Version 52 (Aadil, 11 Dec 2026): Edit details as rows in cards, built from the booking docket's parts (keen.js), not loose
   boxes. A row is its label, its value (or the docket's "Add" tag) and a chevron; tapping it opens its control under it in a
   sunk panel with the docket's fold, one at a time, focus straight into it. The phone's own time boxes are gone: on an iPhone
   an empty one shows the time it is now, so Starts and Set up take the docket's time picker, and a time is only ever one he
   tapped. What it saves is version 30's: the same held.edit, infoChanges and saveClient. */
const CI_ROWS = [
  ["Who", [["name", "Name", "text", "Client name", " maxlength=\"80\""], ["phone", "Phone", "tel", "Phone", " maxlength=\"40\""],
    ["insta", "Instagram", "text", "Instagram", " maxlength=\"60\" autocapitalize=\"off\" autocorrect=\"off\" spellcheck=\"false\""],
    ["email", "Email", "email", "Email", " maxlength=\"120\" autocapitalize=\"off\" autocorrect=\"off\" spellcheck=\"false\""], ["src", "Got in touch by", "src"]]],
  ["When", [["date", "Date", "date"], ["start", "Starts", "time", "start"], ["setup", "Set up", "time", "setup"]]],
  ["Where", [["venue", "Venue", "text", "Venue", " maxlength=\"120\""], ["suburb", "Suburb", "text", "Suburb", " maxlength=\"60\""], ["region", "Region", "chips", "Region"]]],
  ["About", [["type", "Event type", "chips", "Event type"], ["found", "Found us", "chips", "How they found us"], ["ref", "Referred by", "text", "Referred by", " maxlength=\"80\""]]]
];
const ciRowOf = k => { for (const c of CI_ROWS) { const r = c[1].find(x => x[0] === k); if (r) return r; } return null; };
const CI_CHEV = "<svg class=\"ci-chev\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 5l7 7-7 7\"/></svg>";
/** What a row shows: the value as it stands in held.edit (as he types or picks), or the "Add" tag. Never a time he didn't set. */
function ciValue(r, b) {
  const h = held.edit, k = r[0];
  if (k === "src") { const src = held.source || sourceOf(b, false); return src.source ? "<span class=\"ci-srcv\">" + sourceIcon(src.source, 16) + esc(src.source) + "</span>" : dkAdd("Add"); }
  if (k === "date") { const f = moneyOf(b); return f.date ? esc(fullDay(f.date)) : dkAdd("Add"); }
  if (r[2] === "time") return isClock(h[r[3]]) ? esc(dkClockWords(h[r[3]])) : dkAdd("Add");
  return txt(h[r[3]]) ? ciPieces(k, txt(h[r[3]])) : dkAdd("Add");
}
/* A long email breaks only after its @, a handle only after a dot: each piece is kept whole (it never breaks inside a word),
   and a piece that still won't fit beside the label stacks its row, label above and the value below at full width (ciFit). */
const ciNb = s => "<span class=\"ci-nb\">" + esc(s) + "</span>";
function ciPieces(k, v) {
  if (k === "email" && v.indexOf("@") > 0) { const at = v.indexOf("@") + 1; return ciNb(v.slice(0, at)) + "<wbr>" + ciNb(v.slice(at)); }
  if (k === "insta" && v.indexOf(".") >= 0) return v.split(".").map((p, i, a) => p + (i < a.length - 1 ? "." : "")).filter(Boolean).map(ciNb).join("<wbr>");
  return esc(v);
}
/** Stack each row whose value has a piece too wide to sit beside its label; it goes back beside the label when it fits. */
function ciFit() {
  if (!dlg.open || sheetKind !== "client") return;
  $$(".ci-r", dlg).forEach(row => {
    const v = $(".ci-rv", row);
    row.classList.toggle("stack", false);
    if (v && $(".ci-nb", v) && v.scrollWidth > v.clientWidth + 1) row.classList.toggle("stack", true);
  });
}
addEventListener("resize", ciFit);
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", ciFit);
/** The control under a text row: one box, 16 px, the right keyboard; the keyboard's Done (Enter) closes the row. */
const ciText = r => "<input class=\"inp wm-card\" id=\"ci-" + r[0] + "\" data-ci=\"" + r[3] + "\" data-fid=\"ci-" + r[0] + "\" type=\"" + r[2] + "\" value=\"" + esc(held.edit[r[3]]) + "\" autocomplete=\"off\" enterkeyhint=\"done\" aria-label=\"" + r[1] + "\"" + (r[4] || "") + ciOff() + ">";
/** The chips from the tracker's list, as the docket's Event row. A value the list no longer has stays as a chip of its own, so it
    isn't lost; whatever is picked can be cleared. */
function ciChips(r) {
  const L = S.data.lists || {}, list = L[r[3]] || [], v = txt(held.edit[r[3]]), all = v && !list.includes(v) ? [v].concat(list) : list;
  return "<div class=\"dk-chips\" role=\"radiogroup\" aria-label=\"" + r[1] + "\">" + all.map(t => "<button type=\"button\" class=\"dk-chip\" role=\"radio\" aria-checked=\"" + (t === v) + "\" data-do=\"ci-chip\" data-k=\"" + r[0] + "\" data-v=\"" + esc(t) + "\" data-fid=\"ci-" + r[0] + "-" + esc(t.replace(/\W+/g, "-")) + "\"" + ciOff() + ">" + esc(t) + "</button>").join("") + "</div>" +
    (v ? "<button type=\"button\" class=\"linkbtn dk-link\" data-do=\"ci-clear\" data-k=\"" + r[0] + "\" data-fid=\"ci-" + r[0] + "-clear\" aria-label=\"Clear " + r[1].toLowerCase() + "\"" + ciOff() + ">Clear</button>" : "");
}
/** The docket's time picker for Starts or Set up: the hour (8 am to 11 pm), then :00 :15 :30 :45; "Another time" for any other;
    "Not sure of the time yet" clears it. Empty, it asks for the hour: nothing is filled in for him. */
function ciTime(r) {
  const key = r[3], t = held.edit[key], c = isClock(t) ? dkClock(t) : null, other = (held.ciOther || {})[key] || (c && (c.h < 8 || [0, 15, 30, 45].indexOf(c.m) < 0));
  let hours = "";
  for (let hr = 8; hr <= 23; hr++) hours += "<button type=\"button\" class=\"dk-hr\" data-do=\"ci-hour\" data-k=\"" + r[0] + "\" data-v=\"" + hr + "\" data-fid=\"ci-" + r[0] + "-hr-" + hr + "\" aria-pressed=\"" + (!!c && c.h === hr) + "\" aria-label=\"" + (hr % 12 || 12) + " " + (hr < 12 ? "am" : "pm") + "\"" + ciOff() + "><span>" + (hr % 12 || 12) + "<small>" + (hr < 12 ? "am" : "pm") + "</small></span></button>";
  return "<div class=\"dk-tg\"><div class=\"dk-now\">" + (c ? "<b class=\"dk-big\">" + c.n + "<small>" + c.ap + "</small></b><span>Tap the minutes to change them</span>" : "<b class=\"dk-ask\">Tap the hour</b><span>Then the minutes</span>") + "</div>" +
    "<div class=\"dk-hrs\" role=\"group\" aria-label=\"Hour\">" + hours + "</div>" +
    "<div class=\"dk-mins\" role=\"group\" aria-label=\"Minutes\">" + [0, 15, 30, 45].map(x => "<button type=\"button\" data-do=\"ci-min\" data-k=\"" + r[0] + "\" data-v=\"" + x + "\" data-fid=\"ci-" + r[0] + "-min-" + x + "\" aria-pressed=\"" + (!!c && c.m === x) + "\" aria-label=\"" + dkPad(x) + " minutes\"" + (c && !ciOff() ? "" : " disabled") + ">:" + dkPad(x) + "</button>").join("") + "</div>" +
    "<div class=\"dk-tlinks\">" + (c ? "<button type=\"button\" class=\"linkbtn dk-link\" data-do=\"ci-notime\" data-k=\"" + r[0] + "\" data-fid=\"ci-" + r[0] + "-notime\"" + ciOff() + ">Not sure of the time yet</button>" : "") +
      (other ? "" : "<button type=\"button\" class=\"linkbtn dk-link\" data-do=\"ci-other\" data-k=\"" + r[0] + "\" data-fid=\"ci-" + r[0] + "-other\"" + ciOff() + ">Another time</button>") + "</div>" +
    (other ? "<div class=\"fld dk-otime\"><label for=\"ci-" + r[0] + "\">Another time</label><input class=\"inp wm-card\" id=\"ci-" + r[0] + "\" data-ci=\"" + key + "\" data-fid=\"ci-" + r[0] + "\" type=\"time\" value=\"" + esc(isClock(t) ? t : "") + "\"" + ciOff() + "></div>" : "") + "</div>";
}
/** One row: a button with aria-expanded over its sunk panel (inert while closed). Got in touch by and Date open their own sheets. */
function ciRowHtml(r, b) {
  const k = r[0], open = held.ciOpen === k, f = moneyOf(b), val = "<span class=\"ci-rv\" data-civ=\"" + k + "\">" + ciValue(r, b) + "</span>";
  if (k === "src") { const src = held.source || sourceOf(b, false);
    return "<div class=\"ci-r\" data-k=\"src\"><button type=\"button\" class=\"ci-rb\" data-do=\"src-open\" data-who=\"b" + b.row + "\" data-fid=\"src-b" + b.row + "\" aria-haspopup=\"dialog\" aria-label=\"Got in touch by: " + esc(src.source || "not set") + ". Change it\"" + ciOff() + "><span class=\"ci-rl\">" + r[1] + "</span>" + val + CI_CHEV + "</button></div>"; }
  if (k === "date") return "<div class=\"ci-r\" data-k=\"date\">" + (f.cancelled ? "<div class=\"ci-rb ci-still\"><span class=\"ci-rl\">" + r[1] + "</span>" + val + "</div>"
    : "<button type=\"button\" class=\"ci-rb\" data-do=\"ci-date\" data-fid=\"ci-date\" aria-haspopup=\"dialog\" aria-label=\"Date: " + esc(f.date ? fullDay(f.date) : "no date yet") + ". Change the date\"" + ciOff() + "><span class=\"ci-rl\">" + r[1] + "</span>" + val + CI_CHEV + "</button>") + "</div>";
  const panel = r[2] === "time" ? ciTime(r) : r[2] === "chips" ? ciChips(r) : ciText(r);
  return "<div class=\"ci-r\" data-k=\"" + k + "\" data-open=\"" + open + "\"><button type=\"button\" class=\"ci-rb\" data-do=\"ci-row\" data-k=\"" + k + "\" data-fid=\"ci-row-" + k + "\" aria-expanded=\"" + open + "\" aria-controls=\"ci-p-" + k + "\"" + ciOff() + ">" +
    "<span class=\"ci-rl\">" + r[1] + "</span>" + val + CI_CHEV + "</button>" +
    "<div class=\"dk-fold\" id=\"ci-p-" + k + "\"" + (open ? "" : " inert") + "><div><div class=\"dk-in\" role=\"group\" aria-label=\"" + r[1] + "\" data-p=\"" + k + "\">" + panel + "</div></div></div></div>";
}
/* A note box grows with what is in it. A longer note already in the tracker is kept whole: its box takes its length. */
const noteBox = (n, i) => "<div class=\"ci-nt\"><textarea class=\"inp wm-card\" id=\"ci-note-" + i + "\" data-note=\"" + i + "\" data-fid=\"ci-note-" + i + "\" rows=\"1\" maxlength=\"" + Math.max(NOTE_MAX, n.length) + "\" aria-label=\"Note " + (i + 1) + "\"" + ciOff() + ">" + esc(n) + "</textarea>" +
  "<button class=\"ci-x\" type=\"button\" data-do=\"ci-note-x\" data-note=\"" + i + "\" data-fid=\"ci-note-x-" + i + "\" aria-label=\"Remove this note\"" + ciOff() + ">" + ciIcon(CI_ICON.cross, 14) + "</button></div>";
function infoEdit(b) {
  const h = held.edit;
  return "<div class=\"ci-e\"><div class=\"ci-h\"><div class=\"t\"><h2 id=\"dlg-title\" tabindex=\"-1\">Edit details</h2><p class=\"ci-s\"><span>" + esc(b.client) + (txt(b.invoice) ? ", <b>" + esc(b.invoice) + "</b>" : "") + "</span></p></div>" +
    "<button class=\"ci-pill ci-top\" type=\"button\" data-do=\"close\" data-fid=\"ci-cancel\">Cancel</button></div>" +
    CI_ROWS.map(c => "<h3 class=\"ci-sh ci-ch\">" + c[0] + "</h3><div class=\"ci-card\">" + c[1].map(r => ciRowHtml(r, b)).join("") + "</div>" +
      (c[0] === "When" ? "<p class=\"ci-hint\" id=\"ci-ends\" aria-live=\"polite\">" + esc(endsWords(b, h.start)) + "</p>" : "")).join("") +
    "<h3 class=\"ci-sh ci-ch\">Notes</h3><div class=\"ci-card ci-ncard\"><div class=\"ci-nts\">" + h.notes.map(noteBox).join("") + "</div>" +
    (h.notes.length < NOTES_MOST ? addNoteBtn("ci-note-add", "ci-note-add") : "<p class=\"ci-hint\">That’s the most: " + NOTES_MOST + " notes.</p>") + "</div></div>";
}
/** Opens one row's panel (closing any other), or closes it (the same row again, or ""). focus: into the control, in the same
    tap, so the keyboard comes up at once on a text row. */
function ciOpen(k, focus) {
  if (!held || !held.edit) return;
  held.ciOpen = held.ciOpen === k ? "" : k;
  $$(".ci-r[data-open]", dlg).forEach(r => { const on = r.dataset.k === held.ciOpen; r.dataset.open = on; $(".ci-rb", r).setAttribute("aria-expanded", on); $(".dk-fold", r).inert = !on; });
  if (!held.ciOpen) return;
  const row = $(".ci-r[data-k=\"" + held.ciOpen + "\"]", dlg), box = row && $(".dk-in", row), input = box && $("input", box);
  if (input) { input.focus({ preventScroll: true }); try { const n = input.value.length; if (input.type !== "email" && input.type !== "time") input.setSelectionRange(n, n); } catch (e) {} }
  else if (box && focus) { const el = $("[aria-pressed=true], [aria-checked=true], button:not([disabled])", box); if (el) focusQuietly(el); }
  if (row) setTimeout(() => { const r = row.getBoundingClientRect(), d = dlg.getBoundingClientRect(), foot = $("#sfoot", dlg), bottom = foot ? foot.getBoundingClientRect().top : d.bottom;
    const panelEnd = r.top + row.scrollHeight; if (r.top < d.top + 8 || panelEnd > bottom - 8) dlg.scrollTo({ top: dlg.scrollTop + Math.min(r.top - d.top - 12, panelEnd - bottom + 16), behavior: lessMotion() ? "auto" : "smooth" }); }, 320);
}
/** After a pick: the row's value and its panel follow (the end time under When follows Starts). */
function ciFollow(k, redrawPanel) {
  const r = ciRowOf(k), b = whoOf(sheetFor); if (!r || !b) return;
  const v = $("[data-civ=\"" + k + "\"]", dlg); if (v) { v.innerHTML = ciValue(r, b); ciFit(); }
  if (redrawPanel) { const box = $(".dk-in[data-p=\"" + k + "\"]", dlg); if (box) keepFocus(() => { box.innerHTML = r[2] === "time" ? ciTime(r) : ciChips(r); }); }
  if (k === "start") { const el = $("#ci-ends", dlg); if (el) el.textContent = endsWords(b, held.edit.start); }
  const err = $("#err", dlg); if (err && err.textContent) err.textContent = "";
}
/** Every note box as tall as what is in it. */
function growNotes(only) { (only ? [only] : $$(".ci-nt textarea", dlg)).forEach(t => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }); }

/**
 * What Edit holds that differs from the tracker, added to out (changesOf in client.js): details, notes and times for
 * saveClient, the words a save says, and why it can't be saved yet. edits = the same changes for the app's own copy.
 */
function infoChanges(b, out, edits) {
  const h = held && held.edit; if (!h) return;
  const was = editValues(b), details = {}, times = {};
  const words = [];
  ["Client name", "Phone", "Instagram", "Email"].forEach(k => { const v = txt(h[k]); if (v !== was[k]) { details[k] = v; words.push(CI_WORDS[k]); } });
  [["start", "Start time", "the start time"], ["setup", "Setup time", "the set-up time"]].forEach(t => { const v = txt(h[t[0]]); if (v !== was[t[0]]) { times[t[1]] = v; words.push(t[2]); } });
  ["Venue", "Suburb", "Region", "Event type", "How they found us", "Referred by"].forEach(k => { const v = txt(h[k]); if (v !== was[k]) { details[k] = v; words.push(CI_WORDS[k]); } });
  const notes = h.notes.join("\n").split(/\r?\n/).map(s => s.trim()).filter(Boolean);       /* a line break typed in a box makes two notes */
  const notesNew = notes.join("\n") !== was.notes.join("\n"); if (notesNew) words.push("the notes");
  if ("Client name" in details && !details["Client name"]) out.problem = out.problem || "Type their name.";
  else if (details["Email"] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details["Email"])) out.problem = out.problem || "That email doesn’t look right. Check it, or clear the box.";
  else if (Object.keys(times).some(k => times[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(times[k]))) out.problem = out.problem || "Check the times.";
  if (Object.keys(details).length) out.arg.details = details;
  if (notesNew) out.arg.notes = notes;
  if (Object.keys(times).length) out.arg.times = times;
  out.words.push.apply(out.words, words);
  const KEYS = { "Client name": "client", "Phone": "phone", "Instagram": "insta", "Email": "email", "Venue": "venue", "Suburb": "suburb", "Region": "region", "Event type": "type", "How they found us": "source", "Referred by": "referredBy" };
  edits.push((m, data) => {
    Object.keys(details).forEach(k => { m[KEYS[k]] = details[k]; });
    if ("Client name" in details && data) (data.payments || []).concat(data.expenses || []).forEach(p => { if (p.invoice && p.invoice === m.invoice) p.client = details["Client name"]; });      /* the tracker's own formulas follow the name */
    if (notesNew) m.notes = notes.join("\n");
    if (Object.keys(times).length) { m.eventDay = Object.assign({}, m.eventDay); if ("Start time" in times) m.eventDay.startTime = times["Start time"] ? sayClock(times["Start time"]) : ""; if ("Setup time" in times) m.eventDay.setupTime = times["Setup time"] ? sayClock(times["Setup time"]) : ""; }
  });
}

/** Edit: the form takes the sheet's place, at its top. addNote = with a new empty note box at the end, in view and focused. */
function infoEditOpen(addNote) {
  const id = sheetFor, b = whoOf(id); if (!b || id[0] !== "b" || !held || held.saving) return;
  held.edit = editValues(b); held.source = null; held.ciOpen = ""; held.ciOther = {};
  if (addNote && held.edit.notes.length < NOTES_MOST) held.edit.notes.push("");
  const said = $("#said", dlg); if (said) said.textContent = "";
  openSheet(id, true); dlg.scrollTop = 0;
  if (addNote) { const box = $$(".ci-nt textarea", dlg).pop(); if (box) { box.scrollIntoView({ block: "center" }); box.focus({ preventScroll: true }); } }
  else focusQuietly($("#dlg-title", dlg));
}
/** Back to what opens (Cancel with nothing changed, Discard, Escape, the dark layer, a swipe down), focus on Edit. */
function infoBack() {
  discarding = false;
  if (held) { held.edit = null; held.source = null; held.ciOpen = ""; held.ciOther = {}; }
  if (!whoOf(sheetFor)) { hide(); return; }
  openSheet(sheetFor, true); dlg.scrollTop = 0;
  focusQuietly($("[data-fid=ci-edit]", dlg));
}
/** Draws Edit again (a note added or removed), keeping what is typed, then focuses el (a selector) if it is there. */
function infoRedraw(focusSel) {
  openSheet(sheetFor, true);
  const el = focusSel && $(focusSel, dlg); if (el) { el.scrollIntoView({ block: "nearest" }); el.focus({ preventScroll: true }); }
}

let ciBlurred = null;                     /* the text row a blur just closed, and when (an iPhone doesn't focus a tapped button) */
/** A time picked on Starts or Set up: "16:30", or "" (not sure yet). */
const ciSetTime = (k, v) => { const r = ciRowOf(k); if (!r || !held || !held.edit || held.saving) return; held.edit[r[3]] = v; ciFollow(k, true); };
Object.assign(TAPS, {
  "ci-row": el => {
    if (!held || !held.edit || held.saving) return;
    if (ciBlurred && ciBlurred.k === el.dataset.k && Date.now() - ciBlurred.at < 600) { ciBlurred = null; return; }      /* its own row tapped to close it: the box's blur closed it already */
    ciOpen(el.dataset.k, keyed);
  },
  "ci-chip": el => { const r = ciRowOf(el.dataset.k); if (!r || !held || !held.edit || held.saving) return; held.edit[r[3]] = el.dataset.v; ciFollow(r[0], true); },
  "ci-clear": el => {
    const r = ciRowOf(el.dataset.k); if (!r || !held || !held.edit || held.saving) return; held.edit[r[3]] = ""; ciFollow(r[0], true);
    focusQuietly($(".dk-in[data-p=\"" + r[0] + "\"] .dk-chip", dlg));
  },
  "ci-hour": el => ciSetTime(el.dataset.k, dkPad(+el.dataset.v) + ":00"),
  "ci-min": el => { const r = ciRowOf(el.dataset.k); if (!r || !held || !held.edit || !isClock(held.edit[r[3]])) return; ciSetTime(el.dataset.k, held.edit[r[3]].slice(0, 3) + dkPad(+el.dataset.v)); },
  "ci-notime": el => { const r = ciRowOf(el.dataset.k); if (!r || !held) return; held.ciOther = Object.assign({}, held.ciOther, { [r[3]]: false }); ciSetTime(el.dataset.k, ""); },
  "ci-other": el => {
    const r = ciRowOf(el.dataset.k); if (!r || !held || !held.edit || held.saving) return;
    held.ciOther = Object.assign({}, held.ciOther, { [r[3]]: true }); ciFollow(r[0], true);
    const box = $("#ci-" + r[0], dlg); if (box) focusQuietly(box);      /* the phone's own time box, only now, on his tap; the row shows what it holds as it changes */
  },
  "ci-edit": () => infoEditOpen(false),
  "ci-review": el => saveReview(el),
  "ci-add-note": () => infoEditOpen(true),
  "ci-note-add": () => {
    if (!held || !held.edit || held.saving || held.edit.notes.length >= NOTES_MOST) return;
    held.edit.notes.push(""); infoRedraw("#ci-note-" + (held.edit.notes.length - 1));
  },
  "ci-note-x": el => {
    if (!held || !held.edit || held.saving) return;
    const i = +el.dataset.note; held.edit.notes.splice(i, 1);
    const n = held.edit.notes.length;
    infoRedraw(n ? "#ci-note-" + Math.min(i, n - 1) : "[data-fid=ci-note-add]");
  },
  "ci-date": () => {
    const id = sheetFor, b = whoOf(id); if (!b || !held || held.saving) return;
    if (changesOf(b).any) { say("Confirm or discard these changes first, then change the date."); return; }
    openCancel(b.row); cx.mode = "date"; SHEETS.cancel.sync();
    sheetReturn = () => { discarding = false; openSheet(id, true); };          /* closing it goes back to Edit */
  }
});
/* what is typed is held as it is typed; the end time follows the start */
dlg.addEventListener("input", e => {
  if (sheetKind !== "client" || !held || !held.edit || held.saving) return;
  const t = e.target;
  if (t.dataset && t.dataset.ci) {
    held.edit[t.dataset.ci] = t.value;
    const row = t.closest(".ci-r"); if (row) { const v = $("[data-civ]", row), r = ciRowOf(row.dataset.k), b = whoOf(sheetFor); if (v && r && b) { v.innerHTML = ciValue(r, b); ciFit(); } }      /* the row's value follows what is typed */
    if (t.dataset.ci === "start") { const el = $("#ci-ends", dlg), b = whoOf(sheetFor); if (el && b) el.textContent = endsWords(b, t.value); }
  } else if (t.dataset && t.dataset.note != null && t.tagName === "TEXTAREA") { held.edit.notes[+t.dataset.note] = t.value; growNotes(t); }
  else return;
  const err = $("#err", dlg); if (err && err.textContent) err.textContent = "";
});
/* The keyboard's Done (Enter) closes the row, focus back on it; Escape closes an open row before it closes the sheet */
dlg.addEventListener("keydown", e => {
  if (sheetKind !== "client" || !held || !held.edit || !held.ciOpen) return;
  const k = held.ciOpen, inBox = e.target.closest && e.target.closest(".ci-r[data-k=\"" + k + "\"] input");
  if (e.key === "Escape" || (e.key === "Enter" && inBox)) {
    e.preventDefault(); e.stopPropagation();
    ciOpen(k, false); focusQuietly($("[data-fid=ci-row-" + k + "]", dlg));
  }
}, true);
/* Done on an iPhone's keyboard bar only takes the keyboard away: a text row whose box loses focus to nothing in its row closes */
dlg.addEventListener("focusout", e => {
  if (sheetKind !== "client" || !held || !held.edit || !held.ciOpen) return;
  const row = e.target.closest && e.target.closest(".ci-r"), r = row && ciRowOf(row.dataset.k);
  if (!r || r[2] === "time" || r[2] === "chips" || row.dataset.k !== held.ciOpen || (e.relatedTarget && row.contains(e.relatedTarget))) return;
  if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".ci-rb")) return;      /* another row's tap opens that one */
  setTimeout(() => { if (held && held.edit && held.ciOpen === row.dataset.k && !row.contains(document.activeElement)) { ciOpen(row.dataset.k, false); ciBlurred = { k: row.dataset.k, at: Date.now() }; } }, 0);
});
