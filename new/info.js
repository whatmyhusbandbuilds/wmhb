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
/** What opens, top to bottom. */
function infoView(b) {
  const f = moneyOf(b);
  return infoHead(b, f) + emailBlock(b) + infoContact(b) + whenRows(b, f) + bookingRows(b) + notesView(b) + (f.cancelled ? "" : linksPart(b));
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
const ciFld = (id, label, control) => "<div class=\"fld\"><label for=\"" + id + "\">" + label + "</label>" + control + "</div>";
const ciOff = () => held && held.saving ? " disabled" : "";
const ciInp = (key, id, type, more) => "<input class=\"inp wm-card\" id=\"" + id + "\" data-ci=\"" + key + "\" data-fid=\"" + id + "\" type=\"" + type + "\" value=\"" + esc(held.edit[key]) + "\"" + (more || "") + ciOff() + ">";
/** A box with its tracker list. A value the list no longer has stays as it is, so it isn't lost. */
function ciSel(key, id, options, blank) {
  const v = held.edit[key], opts = v && !options.includes(v) ? [v].concat(options) : options;
  return "<select class=\"inp ci-sel\" id=\"" + id + "\" data-ci=\"" + key + "\" data-fid=\"" + id + "\"" + ciOff() + "><option value=\"\">" + esc(blank) + "</option>" + opts.map(o => "<option" + (o === v ? " selected" : "") + ">" + esc(o) + "</option>").join("") + "</select>";
}
/* A note box grows with what is in it. A longer note already in the tracker is kept whole: its box takes its length. */
const noteBox = (n, i) => "<div class=\"ci-nt\"><textarea class=\"inp wm-card\" id=\"ci-note-" + i + "\" data-note=\"" + i + "\" data-fid=\"ci-note-" + i + "\" rows=\"1\" maxlength=\"" + Math.max(NOTE_MAX, n.length) + "\" aria-label=\"Note " + (i + 1) + "\"" + ciOff() + ">" + esc(n) + "</textarea>" +
  "<button class=\"ci-x\" type=\"button\" data-do=\"ci-note-x\" data-note=\"" + i + "\" data-fid=\"ci-note-x-" + i + "\" aria-label=\"Remove this note\"" + ciOff() + ">" + ciIcon(CI_ICON.cross, 14) + "</button></div>";
function infoEdit(b) {
  const h = held.edit, L = S.data.lists || {}, f = moneyOf(b), src = held.source || sourceOf(b, false), pair = (a, c) => "<div class=\"ci-g2\">" + a + c + "</div>";
  return "<div class=\"ci-e\"><div class=\"ci-h\"><div class=\"t\"><h2 id=\"dlg-title\" tabindex=\"-1\">Edit details</h2><p class=\"ci-s\"><span>" + esc(b.client) + (txt(b.invoice) ? ", <b>" + esc(b.invoice) + "</b>" : "") + "</span></p></div>" +
    "<button class=\"ci-pill ci-top\" type=\"button\" data-do=\"close\" data-fid=\"ci-cancel\">Cancel</button></div>" +
    ciFld("ci-name", "Name", ciInp("Client name", "ci-name", "text", " autocomplete=\"off\" maxlength=\"80\"")) +
    pair(ciFld("ci-phone", "Phone", ciInp("Phone", "ci-phone", "tel", " autocomplete=\"off\" maxlength=\"40\"")), ciFld("ci-insta", "Instagram", ciInp("Instagram", "ci-insta", "text", " autocomplete=\"off\" autocapitalize=\"off\" maxlength=\"60\""))) +
    ciFld("ci-email", "Email", ciInp("Email", "ci-email", "email", " autocomplete=\"off\" autocapitalize=\"off\" maxlength=\"120\"")) +
    "<div class=\"fld ci-src\"><span class=\"ci-lab\">Got in touch by</span>" + sourceTag(src, "b" + b.row) + "</div>" +
    "<div class=\"ci-dt\"><span>" + (f.date ? esc(fullDay(f.date)) : "No date yet") + "</span>" + (f.cancelled ? "" : "<button class=\"ci-mini\" type=\"button\" data-do=\"ci-date\" data-fid=\"ci-date\"" + ciOff() + ">Change the date</button>") + "</div>" +
    pair(ciFld("ci-start", "Start", ciInp("start", "ci-start", "time", "")), ciFld("ci-setup", "Set up", ciInp("setup", "ci-setup", "time", ""))) +
    "<p class=\"ci-hint\" id=\"ci-ends\" aria-live=\"polite\">" + esc(endsWords(b, h.start)) + "</p>" +
    ciFld("ci-venue", "Venue", ciInp("Venue", "ci-venue", "text", " autocomplete=\"off\" maxlength=\"120\"")) +
    pair(ciFld("ci-suburb", "Suburb", ciInp("Suburb", "ci-suburb", "text", " autocomplete=\"off\" maxlength=\"60\"")), ciFld("ci-region", "Region", ciSel("Region", "ci-region", L["Region"] || [], "Choose"))) +
    pair(ciFld("ci-type", "Event type", ciSel("Event type", "ci-type", L["Event type"] || [], "Choose")), ciFld("ci-found", "Found us", ciSel("How they found us", "ci-found", L["How they found us"] || [], "Not sure"))) +
    ciFld("ci-ref", "Referred by", ciInp("Referred by", "ci-ref", "text", " autocomplete=\"off\" maxlength=\"80\" placeholder=\"Nobody\"")) +
    "<h3 class=\"ci-sh ci-nh\">Notes</h3><div class=\"ci-nts\">" + h.notes.map(noteBox).join("") + "</div>" +
    (h.notes.length < NOTES_MOST ? addNoteBtn("ci-note-add", "ci-note-add") : "<p class=\"ci-hint\">That’s the most: " + NOTES_MOST + " notes.</p>") + "</div>";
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
  held.edit = editValues(b); held.source = null;
  if (addNote && held.edit.notes.length < NOTES_MOST) held.edit.notes.push("");
  const said = $("#said", dlg); if (said) said.textContent = "";
  openSheet(id, true); dlg.scrollTop = 0;
  if (addNote) { const box = $$(".ci-nt textarea", dlg).pop(); if (box) { box.scrollIntoView({ block: "center" }); box.focus({ preventScroll: true }); } }
  else focusQuietly($("#dlg-title", dlg));
}
/** Back to what opens (Cancel with nothing changed, Discard, Escape, the dark layer, a swipe down), focus on Edit. */
function infoBack() {
  discarding = false;
  if (held) { held.edit = null; held.source = null; }
  if (!whoOf(sheetFor)) { hide(); return; }
  openSheet(sheetFor, true); dlg.scrollTop = 0;
  focusQuietly($("[data-fid=ci-edit]", dlg));
}
/** Draws Edit again (a note added or removed), keeping what is typed, then focuses el (a selector) if it is there. */
function infoRedraw(focusSel) {
  openSheet(sheetFor, true);
  const el = focusSel && $(focusSel, dlg); if (el) { el.scrollIntoView({ block: "nearest" }); el.focus({ preventScroll: true }); }
}

Object.assign(TAPS, {
  "ci-edit": () => infoEditOpen(false),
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
    if (t.dataset.ci === "start") { const el = $("#ci-ends", dlg), b = whoOf(sheetFor); if (el && b) el.textContent = endsWords(b, t.value); }
  } else if (t.dataset && t.dataset.note != null && t.tagName === "TEXTAREA") { held.edit.notes[+t.dataset.note] = t.value; growNotes(t); }
  else return;
  const err = $("#err", dlg); if (err && err.textContent) err.textContent = "";
});
