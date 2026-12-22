"use strict";
/* wmhb app: the "Client is keen" form (version 34, stage 7 part 1 of 4). Every new booking is made here: from an enquiry
   ("Client is keen": Book them on its card, Keen on its sheet) or from nothing ("New booking": the add card's booking button).
   What they pay is worked out as he types, from the Prices tab and the app's own money rules (readTerms, depositOf in app.js).
   Nothing in this file is a price, a percentage or a number of weeks. keenPay is meant for stage 7's invoice and email too. */

/* The extras on the form: the Money tab's column (what is saved), the words on the form, and how the Prices tab names it, in
   its Extras table (B18:D25) and in a package's included ticks (H to N). A name is matched by how it starts, since the tracker
   writes "Second event (weddings)", "Extra hour (default)", "Extra day (corporate)". hourly = charged by the hour, with its own
   hours box. What is charged follows the tracker's own Extras formula (Money!P): see keenPay. */
const KEEN_EXTRAS = [
  { key: "Custom board and screen", label: "Custom board and screen", name: /custom board/i },
  { key: "Highlight reel", label: "Highlight reel", name: /highlight reel/i },
  { key: "No power point", label: "Battery power", name: /no power point/i },
  { key: "Host hours", label: "A host", name: /^host\b/i, hourly: true }
];
/* More: closed until tapped, or while one of them holds a value. Second event is a tick, with its price. */
const KEEN_MORE = [
  { key: "Extra hours", label: "Extra hours", name: /^extra hours?\b/i },
  { key: "Extra days", label: "Extra days", name: /^extra days?\b/i },
  { key: "Travel fee", label: "Travel fee ($)" },
  { key: "Discount", label: "Discount ($)" }
];
const KEEN_SECOND = { key: "Second event", label: "Second event", name: /^second event/i };
/* What the client gave on the enquiry that has no box here: it goes across unseen, as before (keen() in client.js). */
const KEEN_CARRIED = ["Phone", "Instagram", "Got in touch by", "Handle or number", "Notes"];
/* The form's fixed lines, in one place. An event closer than its terms allow (brief v34, section 2): Aadil's rule of 2 Dec is that
   everything is due with the deposit; the card, Money and the checklist follow it once the invoice-sent date arrives (stage 7). */
const KEEN_WORDS = {
  /* an event closer than its terms allow (Aadil, 2 Dec): everything is due with the deposit, within 48 hours of the invoice */
  dueNow: "Due the day after the invoice is sent",      /* version 62 */
  allDue: span => "The event is under " + span + " away, so it is all due with the deposit.",
  /* version 49: the deposit locks in the date, which is held for the tracker's days ("Date held for (days)", Prices) after the
     invoice is sent, or until the balance is due when that comes sooner */
  held: days => "Deposit due " + (days === 1 ? "the day after the booking email" : kfPlural(days, "day") + " after the booking email"),      /* version 62: never "held" */
  heldToBalance: "Deposit due with the balance",
  noHold: "No “Date held for (days)” row in the Prices tab’s Booking terms",
  noDeposit: "No deposit is set for this package on the Prices tab.",
  pick: "Pick a package to see what they pay.",
  noEmail: "No email yet. Add it in Details before the booking email.",
  emailHint: "The invoice and agreement go here.",
  needs: "A new booking needs a name on the invoice, an event date and a package.",
  badEmail: "That email doesn’t look right.",
  saveNote: "Saved with the next invoice number. Nothing is sent to the client.",
  /* version 46: a free event (Paid booking | Free event at the top) */
  freeSub: "An event you do for free. It goes on the calendar as Booked.",
  freeEmailHint: "Only for sending the videos afterwards.",
  freeCost: ["No invoice and no invoice number", "No hire agreement or booking email", "No deposit, balance or bond"],
  freeNeeds: "A free event needs a name and an event date.",
  freeNote: "Goes on the calendar as Booked. Nothing is sent to anyone."
};
/* For "Worked out for you: a celebration's deposit is $200 ...": each kind of event (EVENT_KINDS, in its order) as the line
   names it, and as the package list's first group is headed. */
const KEEN_KIND_WORDS = [["a wedding’s", "Weddings"], ["a celebration’s", "Birthdays and celebrations"], ["a corporate event’s", "Corporate"], ["a market’s", "Markets and fairs"]];

const kfNum = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
const kfPlural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
const kfTerms = () => S.T || readTerms(S.data);
/** A row of the Prices tab's Extras table, by name, or null. */
const kfExtra = re => kfTerms().extras.find(x => re.test(x.name)) || null;
const kfPriceOf = re => { const x = kfExtra(re); return x ? x.price : null; };
/** Is this extra offered on a new booking? The Prices tab's Extras table has an Offered? column (version 48): No hides it from the
    form and the price (battery power, 9 Dec 2026); an empty cell, or an extra the table doesn't list, is offered. */
const kfOffered = x => { const row = x.name ? kfExtra(x.name) : null; return !row || row.offered !== false; };
/** Does the package already include this extra (a tick under its heading, H to N)? */
const kfIncluded = (pkg, re) => !!pkg && (pkg.includes || []).some(h => re.test(h));
const kfKind = (pkg, type) => (pkg && kindOfPackage(pkg)) || kindOfType(type);
/** "Sat 5 Dec 2026" */
const kfDay = iso => { const p = dParts(iso); return p.wd + " " + p.d + " " + p.mo + " " + p.y; };
/** "2 weeks", or "10 days" when it isn't a whole number of weeks. */
const kfSpan = days => days % 7 === 0 ? kfPlural(days / 7, "week") : kfPlural(days, "day");

/**
 * What a booking pays, as the tracker works it out (Money!O Package price, P Extras, Q Total):
 *   Package price = the custom price if there is one, otherwise the package's Price (0 if not found);
 *   Extras = each of the highlight reel, the custom board, no power point and a second event, ticked and not included in the
 *     package, at its Extras price; host hours, extra days and extra hours, each only when the package doesn't include it, at
 *     the Extras price (extra hours: the package's own Extra hour price, or the Extras "Extra hour" row when that is empty);
 *   Total = Package price + Extras + Travel fee - Discount.
 * From the form's values (the tracker's headings: Package, Custom price, the extras' ticks, Host hours and
 * so on), the Prices tab and the app's money rules. ready = a package is picked. rows = each thing charged, with its amount.
 * deposit = null when none can be told for the package; due = the balance's due date (null without an event date);
 * dueNow = that day is today or earlier; bond = its amount when the package takes one, else null.
 */
function keenPay(v, made) {           /* made: a booking already made (the invoice, version 39): its custom price counts whatever its package, as the tracker's formula has it */
  const T = kfTerms(), name = txt(v["Package"]);
  if (!name) return { ready: false };
  const pkg = T.packages[name] || null, custom = sameWords(name, "Custom"), rows = [];
  const listed = (S.data.packages || []).find(p => p.name === name), price = custom || (made && kfNum(v["Custom price"])) ? kfNum(v["Custom price"]) : listed && listed.price != null ? listed.price : pkg && pkg.price != null ? pkg.price : 0;
  rows.push({ key: "package", label: custom ? "Custom" : name + (pkg && pkg.hours ? ", " + kfPlural(pkg.hours, "hour") : ""), amount: price });      /* key: what the invoice's line is (version 39) */
  const off = x => !made && !kfOffered(x);          /* an extra not offered isn't charged on a new booking; a booking already made keeps what it has */
  KEEN_EXTRAS.forEach(x => {
    if (kfIncluded(pkg, x.name) || off(x)) return;
    const each = kfPriceOf(x.name);
    if (each == null) return;
    if (x.hourly) { const h = v["Host"] === "Yes" ? kfNum(v[x.key]) : 0; if (h) rows.push({ key: x.key, label: x.label + ", " + kfPlural(h, "hour"), amount: h * each }); }
    else if (v[x.key] === "Yes") rows.push({ key: x.key, label: x.label, amount: each });
  });
  const hours = kfIncluded(pkg, KEEN_MORE[0].name) || off(KEEN_MORE[0]) ? 0 : kfNum(v["Extra hours"]), hourly = pkg && pkg.extraHour != null ? pkg.extraHour : kfPriceOf(KEEN_MORE[0].name);
  if (hours && hourly != null) rows.push({ key: "Extra hours", label: kfPlural(hours, "extra hour"), amount: hours * hourly });
  const days = kfIncluded(pkg, KEEN_MORE[1].name) || off(KEEN_MORE[1]) ? 0 : kfNum(v["Extra days"]), daily = kfPriceOf(KEEN_MORE[1].name);
  if (days && daily != null) rows.push({ key: "Extra days", label: kfPlural(days, "extra day"), amount: days * daily });
  const second = kfPriceOf(KEEN_SECOND.name);
  if (v["Second event"] === "Yes" && !kfIncluded(pkg, KEEN_SECOND.name) && !off(KEEN_SECOND) && second != null) rows.push({ key: "Second event", label: "Second event", amount: second });
  if (kfNum(v["Travel fee"])) rows.push({ key: "Travel fee", label: "Travel fee", amount: kfNum(v["Travel fee"]) });
  if (kfNum(v["Discount"])) rows.push({ key: "Discount", label: "Discount", amount: -kfNum(v["Discount"]) });
  const total = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const deposit = depositOf({ pkg: name, type: v["Event type"], invoice: "" }, T, total);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(txt(v["Event date"])) ? v["Event date"] : null, dueDays = pkg ? pkg.dueDays : null;
  const due = date && dueDays != null ? addDays(date, -dueDays) : null;
  return { ready: true, name, pkg, rows, total, deposit, balance: deposit == null ? null : Math.max(0, total - deposit), due, dueNow: !!due && due <= todayIso(), dueDays, holdDays: T.holdDays,
    bond: pkg && pkg.bond && T.bond != null ? T.bond : null, kind: kfKind(pkg, v["Event type"]) };
}
/** Under the deposit (version 49): how long the date is held once the invoice goes, or the close-in rule. */
const keenHeld = p => p.dueNow ? KEEN_WORDS.dueNow : p.holdDays == null ? KEEN_WORDS.noHold : p.due && addDays(todayIso(), p.holdDays) > p.due ? KEEN_WORDS.heldToBalance : KEEN_WORDS.held(p.holdDays);

/* ---------- the form ---------- */
const kfId = key => "kf-" + key.toLowerCase().replace(/\W+/g, "-");
/** A box: label, the control, and any lines under it. kind: text, email, date, time, num, pick. */
function kfBox(key, label, kind, more) {
  const v = form.values[key] == null ? "" : form.values[key], id = kfId(key), at = " id=\"" + id + "\" data-key=\"" + esc(key) + "\" data-fid=\"" + id + "\"";
  const c = kind === "pick" ? "<select class=\"inp\"" + at + ">" + more.options + "</select>"
    : kind === "num" ? "<input class=\"inp wm-card\"" + at + " type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" value=\"" + esc(v) + "\">"
    : "<input class=\"inp wm-card\"" + at + " type=\"" + kind + "\"" + (kind === "email" ? " inputmode=\"email\" autocapitalize=\"off\" spellcheck=\"false\"" : "") + (kind === "text" || kind === "email" ? " autocomplete=\"off\"" : "") + " value=\"" + esc(v) + "\">";
  return "<div class=\"fld" + (more && more.cls ? " " + more.cls : "") + "\"" + (more && more.hidden ? " hidden" : "") + "><label for=\"" + id + "\">" + esc(label) + "</label>" + c + ((more && more.under) || "") + "</div>";
}
/** A More box's label: an extra hour or day the package includes says so, the way an included extra does. */
const kfMoreLabel = (m, pkgName) => m.name && kfIncluded(kfTerms().packages[pkgName] || null, m.name) ? m.label + " (in " + pkgName + ")" : m.label;
/** The note about who is already on that day (newWarn in clients.js): {words, hard} or null. A new booking's invoice comes last. */
const kfWarn = () => newWarn(form.values["Event date"], form.enquiry ? "q" + form.enquiry.row : "");
/* ---------- version 50: booking details as a docket (Aadil's pick 1) ----------
   An ivory paper invoice on the dark sheet: a row for each thing on the invoice (To, Event, Date, Starts, Venue, Package,
   Extras). Tapping a row opens its control under it, inside the paper, as a dark inset panel; one is open at a time. It walks
   him forward: a date opens Starts if it is empty, a time opens Package, a package closes it and shows the money. Under the rows,
   the lines charged and the Total, a perforated tear, and the stub: the deposit (version 49's words under it), the balance and
   the bond with their due days. What is saved is version 34's to 49's, field for field (keenFields); keenPay works out the money. */
const DK_ROWS = [["who", "To"], ["found", "Found us"], ["type", "Event"], ["date", "Date"], ["time", "Starts"], ["venue", "Venue"], ["pkg", "Package"], ["extras", "Extras"]];
/* version 55: "How did they find you?" from the tracker's How they found us list, needed to book; without the list it isn't asked */
const dkFoundList = () => settingsList("How they found us");
const dkRows = () => DK_ROWS.filter(r => r[0] !== "found" || dkFoundList().length);
const DK_I = {
  plus: '<path d="M12 5.5v13M5.5 12h13"/>', chev: '<path d="M9 5.5l6.5 6.5L9 18.5"/>', left: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', right: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  minus: '<path d="M5.5 12h13"/>', warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.1"/>'
};
const dkSvg = (k, cls, n) => "<svg class=\"" + (cls || "") + "\" width=\"" + (n || 18) + "\" height=\"" + (n || 18) + "\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">" + DK_I[k] + "</svg>";
const dkPad = n => String(n).padStart(2, "0");
const isClock = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(txt(v));
/** "18:30" as {n: "6:30", ap: "pm"}, and as words "6:30 pm". */
const dkClock = v => { const p = txt(v).split(":").map(Number); return { h: p[0], m: p[1], n: (p[0] % 12 || 12) + ":" + dkPad(p[1]), ap: p[0] < 12 ? "am" : "pm" }; };
const dkClockWords = v => isClock(v) ? (c => c.n + " " + c.ap)(dkClock(v)) : "";
const dkAdd = words => "<span class=\"dk-add\">" + dkSvg("plus", "", 15) + words + "</span>";
const dkEmailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt(v));
/** A day that already has a booking that is going ahead (a free event counts). */
const dkBusy = iso => (S.data.bookings || []).some(b => txt(b.date) === iso && live(b));
/** What a package's Prices ticks include, in words: "highlight reel, custom board and screen, a host". */
function dkIncludes(pkg) {
  const words = [[/custom board/i, "custom board and screen"], [/highlight/i, "highlight reel"], [/^host/i, "a host"], [/no power/i, "battery power"], [/second event/i, "a second event"], [/extra hour/i, "extra hours"], [/extra day/i, "extra days"]];
  return (pkg && pkg.includes || []).map(h => (words.find(w => w[0].test(h)) || [0, h.toLowerCase()])[1]);
}
const dkPriceOf = n => { const listed = (S.data.packages || []).find(p => p.name === n), pkg = kfTerms().packages[n]; return listed && listed.price != null ? listed.price : pkg && pkg.price != null ? pkg.price : null; };
/** The extras chosen, in words: "A host for 2 hours, a highlight reel", or "". */
function dkExtrasWords(v) {
  const pkg = kfTerms().packages[txt(v["Package"])] || null, out = [], has = x => !kfIncluded(pkg, x.name) && kfOffered(x);
  if (v["Custom board and screen"] === "Yes" && has(KEEN_EXTRAS[0])) out.push("a custom board and screen");
  if (v["Highlight reel"] === "Yes" && has(KEEN_EXTRAS[1])) out.push("a highlight reel");
  if (v["No power point"] === "Yes" && has(KEEN_EXTRAS[2])) out.push("battery power");
  if (v["Host"] === "Yes" && kfNum(v["Host hours"]) && has(KEEN_EXTRAS[3])) out.push("a host for " + kfPlural(kfNum(v["Host hours"]), "hour"));
  if (kfNum(v["Extra hours"]) && has(KEEN_MORE[0])) out.push(kfPlural(kfNum(v["Extra hours"]), "extra hour"));
  if (kfNum(v["Extra days"]) && has(KEEN_MORE[1])) out.push(kfPlural(kfNum(v["Extra days"]), "extra day"));
  if (v["Second event"] === "Yes" && has(KEEN_SECOND)) out.push("a second event");
  if (kfNum(v["Travel fee"])) out.push("a " + money(kfNum(v["Travel fee"])) + " travel fee");
  if (kfNum(v["Discount"])) out.push(money(kfNum(v["Discount"])) + " off");
  return out.join(", ");
}
/** What still stops a booking: the row to open, and the words under the key. Null when it can be booked. */
function dkMissing(v, free) {
  if (!txt(v["Client name"])) return { k: "who", words: free ? "Add a name to save it." : "Add a name to book." };
  if (!txt(v["Event date"])) return { k: "date", words: free ? "Pick a date to save it." : "Pick a date to book." };
  if (!free && !txt(v["Package"])) return { k: "pkg", words: "Pick a package to book." };
  if (dkFoundList().length && !dkFoundList().includes(txt(v["How they found us"]))) return { k: "found", words: free ? "Pick how they found you to save it." : "Pick how they found you to book." };
  return null;
}
/** "Book Mele in" from an enquiry (the name as it is typed), "Save booking" for a New booking. */
const dkGoWords = () => form.enquiry ? "Book " + bookWho({ name: txt(form.values["Client name"]) || form.enquiry.name, type: form.values["Event type"] }) + " in" : "Save booking";
/** The value a row shows, as HTML. */
function dkValue(k) {
  const v = form.values, pkg = kfTerms().packages[txt(v["Package"])] || null;
  if (k === "who") return (txt(v["Client name"]) ? esc(v["Client name"]) : dkAdd("Add a name")) + (dkEmailOk(v["Email"]) ? "<small>" + esc(v["Email"]) + "</small>" : txt(v["Email"]) ? "<small class=\"dk-amber\">Check the email</small>" : "<small class=\"dk-amber\">No email yet</small>");
  if (k === "type") return txt(v["Event type"]) ? esc(v["Event type"]) : dkAdd("Choose");
  if (k === "found") return txt(v["How they found us"]) ? esc(v["How they found us"]) : dkAdd("Choose");
  if (k === "date") { const w = txt(v["Event date"]) && kfWarn(); return txt(v["Event date"]) ? esc(kfDay(v["Event date"])) + (w ? "<small class=\"dk-amber\">Already a booking that day</small>" : "") : dkAdd("Add"); }
  if (k === "time") return isClock(v["Start time"]) ? esc(dkClockWords(v["Start time"])) : dkAdd("Add");
  if (k === "venue") return txt(v["Venue"]) ? esc(v["Venue"]) : dkAdd("Add");
  if (k === "pkg") { const n = txt(v["Package"]); if (!n) return dkAdd("Choose"); if (sameWords(n, "Custom")) return "Custom<small>" + (kfNum(v["Custom price"]) ? money(kfNum(v["Custom price"])) : "Type the price") + "</small>"; const price = dkPriceOf(n); return esc(n) + "<small>" + [pkg && pkg.hours ? kfPlural(pkg.hours, "hour") : "", price != null ? money(price) : ""].filter(Boolean).join(", ") + "</small>"; }
  if (k === "extras") { const w = dkExtrasWords(v); return w ? esc(w.charAt(0).toUpperCase() + w.slice(1)) : "None"; }
  return "";
}
/* ---------- the controls, one under each row ---------- */
function dkTypePanel() {
  const L = S.data.lists || {}, now = txt(form.values["Event type"]);
  return "<div class=\"dk-chips\" role=\"radiogroup\" aria-label=\"Event type\">" + (L["Event type"] || []).map(t => "<button type=\"button\" class=\"dk-chip\" role=\"radio\" aria-checked=\"" + (t === now) + "\" data-do=\"dk-type\" data-v=\"" + esc(t) + "\" data-fid=\"dk-type-" + esc(t.replace(/\W+/g, "-")) + "\">" + esc(t) + "</button>").join("") + "</div>";
}
function dkCalendar() {
  const v = form.values, picked = txt(v["Event date"]), today = todayIso(), ym = form.dk.calM, y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  let days = "";
  for (let i = 0; i < lead; i++) days += "<span></span>";
  for (let d = 1; d <= n; d++) {
    const iso = y + "-" + dkPad(m + 1) + "-" + dkPad(d), busy = dkBusy(iso);
    days += "<button type=\"button\" class=\"dk-d" + (iso < today ? " past" : "") + (iso === today ? " today" : "") + (busy ? " busy" : "") + "\" data-do=\"dk-day\" data-v=\"" + iso + "\" data-fid=\"dk-d-" + iso + "\" aria-pressed=\"" + (iso === picked) + "\" aria-label=\"" + kfDay(iso) + (busy ? ", already a booking" : "") + (iso === today ? ", today" : "") + "\">" + d + "</button>";
  }
  const w = picked && kfWarn();
  return "<div class=\"dk-cal\"><div class=\"dk-calh\"><button type=\"button\" class=\"dk-mo\" data-do=\"dk-month\" data-by=\"-1\" data-fid=\"dk-mo-prev\" aria-label=\"Month before\">" + dkSvg("left") + "</button><b aria-live=\"polite\">" + MONTHS[m] + " " + y + "</b>" +
    "<button type=\"button\" class=\"dk-mo\" data-do=\"dk-month\" data-by=\"1\" data-fid=\"dk-mo-next\" aria-label=\"Month after\">" + dkSvg("right") + "</button></div>" +
    "<div class=\"dk-calg " + (form.dk.calDir || "") + "\">" + ["M", "T", "W", "T", "F", "S", "S"].map((x, i) => "<span aria-hidden=\"true\">" + x + "</span>").join("") + days + "</div>" +
    "<p class=\"dk-calk\"><i aria-hidden=\"true\"></i>Already a booking that day</p>" + (w ? "<div class=\"dk-calw" + (w.hard ? " hard" : "") + "\" role=\"status\">" + w.words + "</div>" : "") + "</div>";
}
function dkTimePanel() {
  const t = form.values["Start time"];
  return timePicker(t, form.dk.otherTime, x => " data-do=\"dk-" + x + "\"", x => "dk-" + x, "", "kf-start-time", " data-key=\"Start time\"");
}
/** The time picker, the docket's Start time here and Edit details' Starts and Set up (ciTime, info.js): the hour (8 am to 11 pm),
    then :00 :15 :30 :45; "Another time" for any other; "Not sure of the time yet" clears it. Empty, it asks for the hour:
    nothing is filled in for him. t: the time ("16:30" or ''); other: the time box is asked for; tap(x): a button's data-do (and
    data-k); fid(x): its data-fid; off: " disabled" while saving; id and data: the time box's id and its data attribute. */
function timePicker(t, other, tap, fid, off, id, data) {
  const c = isClock(t) ? dkClock(t) : null; other = other || (c && (c.h < 8 || [0, 15, 30, 45].indexOf(c.m) < 0));
  let hours = "";
  for (let h = 8; h <= 23; h++) hours += "<button type=\"button\" class=\"dk-hr\"" + tap("hour") + " data-v=\"" + h + "\" data-fid=\"" + fid("hr-" + h) + "\" aria-pressed=\"" + (!!c && c.h === h) + "\" aria-label=\"" + (h % 12 || 12) + " " + (h < 12 ? "am" : "pm") + "\"" + off + "><span>" + (h % 12 || 12) + "<small>" + (h < 12 ? "am" : "pm") + "</small></span></button>";
  return "<div class=\"dk-tg\"><div class=\"dk-now\">" + (c ? "<b class=\"dk-big\">" + c.n + "<small>" + c.ap + "</small></b><span>Tap the minutes to change them</span>" : "<b class=\"dk-ask\">Tap the hour</b><span>Then the minutes</span>") + "</div>" +
    "<div class=\"dk-hrs\" role=\"group\" aria-label=\"Hour\">" + hours + "</div>" +
    "<div class=\"dk-mins\" role=\"group\" aria-label=\"Minutes\">" + [0, 15, 30, 45].map(x => "<button type=\"button\"" + tap("min") + " data-v=\"" + x + "\" data-fid=\"" + fid("min-" + x) + "\" aria-pressed=\"" + (!!c && c.m === x) + "\" aria-label=\"" + dkPad(x) + " minutes\"" + (c && !off ? "" : " disabled") + ">:" + dkPad(x) + "</button>").join("") + "</div>" +
    "<div class=\"dk-tlinks\">" + (c ? "<button type=\"button\" class=\"linkbtn dk-link\"" + tap("notime") + " data-fid=\"" + fid("notime") + "\"" + off + ">Not sure of the time yet</button>" : "") +
      (other ? "" : "<button type=\"button\" class=\"linkbtn dk-link\"" + tap("other") + " data-fid=\"" + fid("other") + "\"" + off + ">Another time</button>") + "</div>" +
    (other ? "<div class=\"fld dk-otime\"><label for=\"" + id + "\">Another time</label><input class=\"inp wm-card\" id=\"" + id + "\"" + data + " data-fid=\"" + id + "\" type=\"time\" value=\"" + esc(isClock(t) ? t : "") + "\"" + off + "></div>" : "") + "</div>";
}
function dkPkgPanel() {
  const T = kfTerms(), v = form.values, now = txt(v["Package"]), kind = kindOfType(v["Event type"]), names = (S.data.packages || []).map(p => p.name);
  const byPrice = (a, b) => (dkPriceOf(a) == null ? Infinity : dkPriceOf(a)) - (dkPriceOf(b) == null ? Infinity : dkPriceOf(b));
  const mine = kind ? names.filter(n => T.packages[n] && kindOfPackage(T.packages[n]) === kind).sort(byPrice) : [];
  const rest = names.filter(n => !mine.includes(n));
  const card = n => { const pkg = T.packages[n], price = dkPriceOf(n), custom = sameWords(n, "Custom");
    return "<button type=\"button\" class=\"dk-pk\" role=\"radio\" aria-checked=\"" + (n === now) + "\" data-do=\"dk-pkg\" data-v=\"" + esc(n) + "\" data-fid=\"dk-pk-" + esc(n.replace(/\W+/g, "-")) + "\"><b>" + esc(n) + "</b><em>" + (custom ? "Your price" : price != null ? money(price) : "") + "</em>" +
      "<span>" + esc(custom ? "Type the price on the booking" : [pkg && pkg.hours ? kfPlural(pkg.hours, "hour") : ""].concat(dkIncludes(pkg)).filter(Boolean).join(", ")) + "</span></button>"; };
  const showRest = form.dk.allPk || !mine.length || (now && !mine.includes(now));
  return "<div class=\"dk-pks\" role=\"radiogroup\" aria-label=\"Package\">" + (mine.length ? "<p class=\"dk-pkh\">" + esc(KEEN_KIND_WORDS[EVENT_KINDS.indexOf(kind)][1]) + "</p>" + mine.map(card).join("") : "") +
    (showRest ? (mine.length ? "<p class=\"dk-pkh\">Other packages</p>" : "") + rest.map(card).join("") : "<button type=\"button\" class=\"linkbtn dk-link\" data-do=\"dk-allpk\" data-fid=\"dk-allpk\">Show the other packages</button>") + "</div>" +
    (sameWords(now, "Custom") ? kfBox("Custom price", "Custom price ($)", "num", { cls: "dk-custom" }) : "");
}
function dkExtrasPanel() {
  const v = form.values, name = txt(v["Package"]), pkg = kfTerms().packages[name] || null;
  const lock = (label, fid) => "<div class=\"dk-x\"><div>" + esc(label) + "<small>In " + esc(name) + "</small></div><button type=\"button\" class=\"dk-sw\" role=\"switch\" aria-checked=\"true\" aria-disabled=\"true\" data-fid=\"" + fid + "\" aria-label=\"" + esc(label) + ", in " + esc(name) + "\"></button></div>";
  const sw = x => { if (!kfOffered(x)) return ""; const id = "dk-sw-" + x.key.replace(/\W+/g, "-").toLowerCase(); if (kfIncluded(pkg, x.name)) return lock(x.label, id); const each = kfPriceOf(x.name);
    return "<div class=\"dk-x\"><div>" + esc(x.label) + "<small>" + (each != null ? "+ " + money(each) : "") + "</small></div><button type=\"button\" class=\"dk-sw\" role=\"switch\" aria-checked=\"" + (v[x.key] === "Yes") + "\" data-do=\"dk-sw\" data-key=\"" + esc(x.key) + "\" data-fid=\"" + id + "\" aria-label=\"" + esc(x.label) + "\"></button></div>"; };
  const step = (x, n, per) => { if (!kfOffered(x)) return ""; const id = "dk-st-" + x.key.replace(/\W+/g, "-").toLowerCase(); if (kfIncluded(pkg, x.name)) return lock(x.label, id);
    return "<div class=\"dk-x\"><div>" + esc(x.label) + "<small>" + (per != null ? money(per) + " an hour" : "") + "</small></div><div class=\"dk-stp\" role=\"group\" aria-label=\"" + esc(x.label) + "\"><button type=\"button\" data-do=\"dk-step\" data-key=\"" + esc(x.key) + "\" data-by=\"-1\" data-fid=\"" + id + "-less\" aria-label=\"Fewer hours\"" + (n > 0 ? "" : " disabled") + ">" + dkSvg("minus") + "</button>" +
      "<output aria-live=\"polite\">" + (n > 0 ? kfPlural(n, "hour") : "None") + "</output><button type=\"button\" data-do=\"dk-step\" data-key=\"" + esc(x.key) + "\" data-by=\"1\" data-fid=\"" + id + "-more\" aria-label=\"More hours\">" + dkSvg("plus") + "</button></div></div>"; };
  const hourly = pkg && pkg.extraHour != null ? pkg.extraHour : kfPriceOf(KEEN_MORE[0].name);
  const more = form.dk.more ? "<div class=\"dk-more\"><div class=\"fields two kf-f\">" + kfBox("Travel fee", "Travel fee ($)", "num") + kfBox("Discount", "Discount ($)", "num") +
      (kfOffered(KEEN_MORE[1]) ? kfBox("Extra days", kfMoreLabel(KEEN_MORE[1], name), "num") : "") + "</div>" + (kfOffered(KEEN_SECOND) ? "<div class=\"dk-xs\">" + sw(KEEN_SECOND) + "</div>" : "") + "</div>"
    : "<button type=\"button\" class=\"linkbtn dk-link\" data-do=\"dk-more\" data-fid=\"dk-more\">Travel fee or discount</button>";
  return "<div class=\"dk-xs\">" + sw(KEEN_EXTRAS[0]) + sw(KEEN_EXTRAS[1]) + sw(KEEN_EXTRAS[2]) +
    step(KEEN_EXTRAS[3], v["Host"] === "Yes" ? kfNum(v["Host hours"]) : 0, kfPriceOf(KEEN_EXTRAS[3].name)) + step(KEEN_MORE[0], kfNum(v["Extra hours"]), hourly) + "</div>" + more;
}
function dkPanel(k) {
  if (k === "who") return "<div class=\"dk-stack\">" + kfBox("Client name", "Name on the invoice", "text") + kfBox("Email", "Email", "email", { under: "<small>" + KEEN_WORDS.emailHint + "</small>" }) + (form.free ? "" : dkDueHtml()) + "</div>";
  if (k === "type") return dkTypePanel();
  if (k === "found") return pickChips("dk-found", dkFoundList(), txt(form.values["How they found us"]), "How did they find you?", "dk-found");
  if (k === "date") return dkCalendar();
  if (k === "time") return dkTimePanel();
  if (k === "venue") return kfBox("Venue", "Venue", "text");
  if (k === "pkg") return dkPkgPanel();
  if (k === "extras") return dkExtrasPanel();
  return "";
}
/** Version 69: Deposit due, under the email box: Tomorrow (the worked-out day), 3 days, 1 week or a day picked. */
function dkDueHtml() {
  const v = form.dk.due || "1";
  return "<div class=\"dk-due\" role=\"group\" aria-labelledby=\"dk-due-l\"><span class=\"dk-due-l\" id=\"dk-due-l\">Deposit due</span>" + emDueChips("dk-due", v, "dk-due", false) +
    "<div class=\"fld dk-due-d\"" + (v === "day" ? "" : " hidden") + "><label class=\"sr\" for=\"dk-due-day\">The day the deposit is due</label><input class=\"inp wm-card\" id=\"dk-due-day\" data-fid=\"dk-due-day\" type=\"date\" min=\"" + todayIso() + "\" value=\"" + esc(form.dk.dueDay || "") + "\"></div></div>";
}
/** The day Book saves as Money "Hold until": "" for Tomorrow, null when Pick a day has no day yet. */
const dkDueAt = () => { const v = form.dk.due || "1"; return v === "1" ? "" : v === "day" ? (/^\d{4}-\d{2}-\d{2}$/.test(txt(form.dk.dueDay)) ? form.dk.dueDay : null) : addDays(todayIso(), +v); };
/* ---------- the money, the tear and the stub ---------- */
const dkRow = (label, amount, sub, cls) => "<div class=\"dk-pr" + (cls ? " " + cls : "") + "\"><span>" + esc(label) + "</span><b>" + (amount < 0 ? "−" + money(-amount) : money(amount)) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</div>";
function dkMoney(p) { return p.ready ? p.rows.map(r => dkRow(r.label, r.amount)).join("") + dkRow("Total", p.total, "", "tot") : "<p class=\"dk-quiet\">" + KEEN_WORDS.pick + "</p>"; }
function dkStub(p) {
  if (!p.ready) return "<p class=\"dk-quiet\">The deposit, balance and bond show here.</p>";
  const due = p.dueNow ? KEEN_WORDS.dueNow : p.due ? "Due " + kfDay(p.due) : "";
  return (p.deposit == null ? dkRow("To pay", p.total, due, "first") : dkRow("Deposit, locks in the date", p.deposit, keenHeld(p), "first") + dkRow("Balance", p.balance, due)) + (p.bond != null ? dkRow("Bond, refundable", p.bond, due) : "");
}
const dkReady = v => isClock(v["Start time"]) && !dkMissing(v, false);      /* version 55: Found us too, once the tracker has its list */
function dkFoot() {
  const v = form.values, miss = dkMissing(v, form.free), saving = form.saving;
  const note = saving ? form.saving : miss ? miss.words : form.free ? KEEN_WORDS.freeNote : dkEmailOk(v["Email"]) ? "Saves the booking, then shows the booking email to check before it goes in Gmail drafts. Nothing is sent." : "No email yet, so no booking email will be made. You can add it afterwards.";
  return "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(form.problem || "") + "</p>" +
    "<button class=\"k " + (miss ? "k-dark" : "k-gold") + " wide dk-go" + (saving ? " busy" : "") + "\" type=\"submit\" data-fid=\"kf-save\" aria-disabled=\"" + (!!miss || !!saving) + "\"><span class=\"dk-fill\" aria-hidden=\"true\"></span><span class=\"dk-lbl\">" + esc(saving ? form.saving : form.free ? "Save free event" : dkGoWords()) + "</span></button>" +
    "<p class=\"dnote center dk-note\" id=\"dk-note\">" + esc(saving ? "" : note) + "</p>";
}
/* ---------- drawing it ---------- */
function dkRowHtml(k, label) {
  const open = form.dk.open === k;
  return "<div class=\"dk-r\" data-k=\"" + k + "\" data-open=\"" + open + "\"><button type=\"button\" class=\"dk-rb\" data-do=\"dk-row\" data-k=\"" + k + "\" data-fid=\"dk-row-" + k + "\" aria-expanded=\"" + open + "\" aria-controls=\"dk-p-" + k + "\">" +
    "<span class=\"dk-l\">" + label + "</span><b data-v=\"" + k + "\">" + dkValue(k) + "</b>" + dkSvg("chev", "dk-chev", 16) + "</button>" +
    "<div class=\"dk-fold\" id=\"dk-p-" + k + "\"" + (open ? "" : " inert") + "><div><div class=\"dk-in\" role=\"group\" aria-label=\"" + label + "\" data-p=\"" + k + "\">" + dkPanel(k) + "</div></div></div></div>";
}
function dkHtml() {
  const v = form.values, p = keenPay(v);
  return "<div class=\"dk\" id=\"dk\"><div class=\"dk-top\"><b>wmhb</b><span>Invoice</span></div><span class=\"dk-stamp" + (dkReady(v) ? " on" : "") + "\" id=\"dk-stamp\" aria-hidden=\"true\">Ready to book</span>" +
    dkRows().map(r => dkRowHtml(r[0], r[1])).join("") +
    "<div class=\"dk-money\" id=\"dk-money\">" + dkMoney(p) + "</div><div class=\"dk-perf\" aria-hidden=\"true\"></div><div class=\"dk-stub\" id=\"dk-stub\">" + dkStub(p) + "</div></div>" +
    "<p class=\"sr\" id=\"kf-said\" aria-live=\"polite\"></p>";
}
/** The free event's short form: the name, an email, the event type, Date and Starts as two tiles over the same calendar and time picker, the venue. */
function dkTile(k) {
  const v = form.values, open = form.dk.open === k;
  const inner = k === "date" ? (txt(v["Event date"]) ? (d => "<small>" + FULL_DAYS[new Date(ms(v["Event date"])).getUTCDay()] + "</small><b>" + d.d + "</b><small>" + MONTHS[d.m] + " " + d.y + "</small>")(dParts(v["Event date"])) : "<small>Event date</small><b>+</b><small>Add</small>")
    : isClock(v["Start time"]) ? (c => "<small>Starts</small><b>" + c.n + "</b><small>" + c.ap + "</small>")(dkClock(v["Start time"])) : "<small>Start time</small><b>+</b><small>Add</small>";
  return "<button type=\"button\" class=\"dk-tile" + ((k === "date" ? txt(v["Event date"]) : isClock(v["Start time"])) ? "" : " empty") + "\" data-do=\"dk-row\" data-k=\"" + k + "\" data-fid=\"dk-row-" + k + "\" aria-expanded=\"" + open + "\" aria-controls=\"dk-fp\" aria-label=\"" + (k === "date" ? "Event date" : "Start time") + "\">" + inner + "</button>";
}
function dkFreeHtml() {
  const open = form.dk.open === "date" || form.dk.open === "time";
  return "<div class=\"dk-free\"><div class=\"fields kf-f\">" + kfBox("Client name", "Name", "text") + kfBox("Email", "Email (optional)", "email", { under: "<small>" + KEEN_WORDS.freeEmailHint + "</small>" }) + "</div>" +
    "<h3 class=\"fh\" id=\"dk-fth\">Event type</h3><div data-p=\"type\">" + dkTypePanel() + "</div>" +
    (dkFoundList().length ? "<h3 class=\"fh\" id=\"dk-ffh\">How did they find you?</h3><div data-p=\"found\">" + dkPanel("found") + "</div>" : "") +
    "<div class=\"dk-tiles\" data-tiles>" + dkTile("date") + dkTile("time") + "</div>" +
    "<div class=\"dk-fold dk-ffold\" id=\"dk-fp\" data-open=\"" + open + "\"" + (open ? "" : " inert") + "><div><div class=\"dk-in\" data-p=\"" + (form.dk.open === "time" ? "time" : "date") + "\">" + (form.dk.open === "time" ? dkTimePanel() : dkCalendar()) + "</div></div></div>" +
    kfBox("Venue", "Venue", "text") +
    "<ul class=\"dk-freel\">" + KEEN_WORDS.freeCost.map(w => "<li>" + w + "</li>").join("") + "</ul></div>";
}
/**
 * Opens booking details. values: filled in (from an enquiry by keen(), the day from the add card, or after a save failed, so
 * nothing typed is lost). problem: why the last save failed. enquiry = {row, name} when it comes from an enquiry.
 */
function openNew(values, problem, enquiry, opts) {
  if (!S.data) return;
  form = { kind: "keen", values: Object.assign({}, values || {}), enquiry: enquiry || null, free: !!(opts && opts.free), once: (opts && opts.once) || onceId(), problem: problem || "", saving: "" };      /* once: this booking's save, made once however often it is sent (version 47) */
  const v = form.values;
  if (kfNum(v["Host hours"])) v["Host"] = "Yes";
  if (v["Start time"] && !isClock(v["Start time"])) { const c = clockOf(v["Start time"]); if (c) v["Start time"] = c; else delete v["Start time"]; }      /* a time typed as "6:30 PM" */
  const first = !txt(v["Client name"]) ? "who" : form.enquiry && !isClock(v["Start time"]) ? "time" : !txt(v["Event date"]) ? "date" : !isClock(v["Start time"]) ? "time" : "";
  const start = txt(v["Event date"]) || todayIso();
  form.dk = Object.assign({ open: form.free ? (first === "date" || first === "time" ? first : "") : first, calM: start.slice(0, 7) + "-01", calDir: "", allPk: false, otherTime: false,
    more: kfNum(v["Travel fee"]) > 0 || kfNum(v["Discount"]) > 0 || kfNum(v["Extra days"]) > 0 || v["Second event"] === "Yes" }, (opts && opts.dk) || {});
  form.total = form.free ? null : (p => p.ready ? p.total : null)(keenPay(v));
  const q = form.enquiry, eq = q && enquiryAt(q.row), notes = eq && txt(eq.name) === txt(q.name) ? cnText(eq) : "";
  show("new", kfHead(q ? "From their enquiry. Check what goes on the invoice." : form.free ? KEEN_WORDS.freeSub : "Fill in what goes on the invoice.") +
    (notes ? "<details class=\"cn-dk\"><summary>" + CN_ICON + "<span>Call notes</span></summary><p class=\"cn-dkt\">" + esc(notes) + "</p></details>" : "") +      /* version 59: to read, nothing copied into the form */
    "<form id=\"frm\" class=\"kf-form dk-form" + (form.free ? " kf-isfree" : "") + "\" novalidate>" + (form.free ? dkFreeHtml() : dkHtml()) +
    "<div class=\"sfoot dk-foot\" id=\"sfoot\">" + dkFoot() + "</div></form>", "kf dkw");
  dlg.setAttribute("aria-label", (q ? "Book " + bookWho(q) + " in" : "New booking") + (form.free ? ", free event" : ""));
  focusQuietly($("#dlg-title", dlg));
}
/** The title, its line, and Paid booking | Free event under them (version 46). */
function kfHead(line) {
  const q = form.enquiry, on = form.free;
  return "<div class=\"ci-h\"><div class=\"t\"><h2 id=\"dlg-title\" tabindex=\"-1\" data-fid=\"kf-title\">" + (q ? "Book " + esc(bookWho(q)) + " in" : "New booking") + "</h2><p class=\"ci-s\"><span>" + line + "</span></p></div></div>" +
    "<div class=\"segs wm-track kf-mode\" role=\"group\" aria-label=\"Paid booking or free event\">" + [["paid", "Paid booking", !on], ["free", "Free event", on]].map(m =>
      "<button type=\"button\" class=\"wm-seg\" data-do=\"kf-mode\" data-mode=\"" + m[0] + "\" data-fid=\"kf-" + m[0] + "\" aria-pressed=\"" + m[2] + "\">" + m[1] + "</button>").join("") + "</div>";
}
/** A value that changes on the docket comes in with a short blur, so it never just swaps. */
function dkSwap(el, html) { if (!el || el.innerHTML === html) return; el.innerHTML = html; if (!lessMotion()) { el.classList.remove("dk-chg"); void el.offsetWidth; el.classList.add("dk-chg"); } }
/** After any change: the rows' values, every panel but the one being typed in, the money, the stamp and the key. */
function kfFollow(key) {
  if (!form || sheetKind !== "new") return;
  const v = form.values, typing = document.activeElement && document.activeElement.tagName === "INPUT" ? document.activeElement : null;
  keepFocus(() => {
    $$("[data-p]", dlg).forEach(box => { if (typing && box.contains(typing)) return; const k = box.dataset.p, html = dkPanel(k); if (box.innerHTML !== html) box.innerHTML = html; });
    if (form.free) { const tiles = $("[data-tiles]", dlg); if (tiles) tiles.innerHTML = dkTile("date") + dkTile("time"); }
  });
  $$("[data-v]", dlg).forEach(b => { if (b.tagName === "B") dkSwap(b, dkValue(b.dataset.v)); });
  const stamp = $("#dk-stamp", dlg); if (stamp) stamp.classList.toggle("on", dkReady(v));
  if (key && key !== "Email" && form.problem) form.problem = "";      /* a change clears the last save's reason; a redraw after a failed save keeps it */
  const foot = $("#sfoot", dlg); if (foot && !form.saving) keepFocus(() => { foot.innerHTML = dkFoot(); });
  if (form.free) return;                                          /* a free event has nothing to pay */
  const p = keenPay(v);
  dkSwap($("#dk-money", dlg), dkMoney(p)); dkSwap($("#dk-stub", dlg), dkStub(p));
  /* screen readers hear the total when it changes, not every row (a moment after the typing stops) */
  const total = p.ready ? p.total : null;
  if (total !== form.total) {
    form.total = total; clearTimeout(form.sayTimer);
    form.sayTimer = setTimeout(() => { const said = $("#kf-said", dlg); if (said && form && sheetKind === "new") said.textContent = total == null ? "" : "Total " + money(total); }, 700);
  }
}
/** Opens one row's panel (closing any other), or closes it ("" or the same row again). focus: move focus into it. */
function dkOpen(k, focus) {
  if (!form || !form.dk) return;
  form.dk.open = form.dk.open === k ? "" : k;
  if (form.free) {
    const fold = $("#dk-fp", dlg), open = !!form.dk.open;
    if (fold) { const box = $(".dk-in", fold); if (open) { box.dataset.p = form.dk.open; box.innerHTML = dkPanel(form.dk.open); } fold.dataset.open = open; fold.inert = !open; }
    $$(".dk-tile", dlg).forEach(t => t.setAttribute("aria-expanded", t.dataset.k === form.dk.open));
  } else $$(".dk-r", dlg).forEach(r => {
    const on = r.dataset.k === form.dk.open; r.dataset.open = on; $(".dk-rb", r).setAttribute("aria-expanded", on); $(".dk-fold", r).inert = !on;
  });
  if (!form.dk.open) return;
  const row = form.free ? $("#dk-fp", dlg) : $(".dk-r[data-k=\"" + form.dk.open + "\"]", dlg);
  if (row && !form.free) { const top = row.getBoundingClientRect().top - dlg.getBoundingClientRect().top; if (top < 60 || top > dlg.clientHeight * .45) setTimeout(() => { const r2 = row.getBoundingClientRect().top - dlg.getBoundingClientRect().top; dlg.scrollTo({ top: dlg.scrollTop + r2 - 70, behavior: !lessMotion() ? "smooth" : "auto" }); }, 30); }
  const box = row && $(".dk-in", row), input = box && $("input", box);
  if (input && (focus || ["who", "venue"].includes(form.dk.open))) focusQuietly(input);
  else if (box && focus) { const el = $("[aria-pressed=true], [aria-checked=true], button:not([disabled])", box); if (el) focusQuietly(el); }
}
/** What comes next once something is filled in (it walks him forward). */
function dkAfter(k) {
  const v = form.values;
  if (k === "date") return dkOpen(isClock(v["Start time"]) ? "" : "time", keyed);
  if (k === "time") return dkOpen(form.free || txt(v["Package"]) ? "" : "pkg", keyed);
  if (k === "pkg") { dkOpen("", false); const m = $("#dk-money", dlg); if (m) setTimeout(() => m.scrollIntoView({ block: "center", behavior: !lessMotion() ? "smooth" : "auto" }), 40); }
}
const dkSet = (key, value) => { if (value == null || value === "") delete form.values[key]; else form.values[key] = value; kfFollow(key); };

/** Opens the row that still needs filling in (Book tapped too soon), with focus in it. */
function dkOpenTo(k) {
  if (form.free && k === "who") { focusQuietly($("#kf-client-name", dlg)); return; }
  if (form.free && k === "found") { const c = $("[data-p=found] .dk-chip", dlg); if (c) { c.scrollIntoView({ block: "center", behavior: !lessMotion() ? "smooth" : "auto" }); focusQuietly(c); } return; }
  if (form.dk.open !== k) dkOpen(k, true); else { const box = $(".dk-r[data-k=\"" + k + "\"] .dk-in", dlg); const el = box && $("input, button:not([disabled])", box); if (el) focusQuietly(el); }
}
/** The key's fill and words while it works ("Saving the booking", "Making the invoice and agreement", ...). */
function dkBusy_(words) { if (!form) return; form.saving = words; const foot = $("#sfoot", dlg); if (foot && sheetKind === "new") foot.innerHTML = dkFoot(); }

/** A box's value into the form's values (an empty box drops it). */
function kfRead(el) {
  const key = el.dataset.key, value = el.value.trim();
  if (value !== "") form.values[key] = value; else delete form.values[key];
  return key;
}
const kfChanged = e => {
  if (sheetKind !== "new" || !form || !e.target.dataset) return;
  if (e.target.id === "dk-due-day") { form.dk.dueDay = e.target.value; return; }      /* version 69: Deposit due, a day picked */
  if (!e.target.dataset.key || e.target.tagName === "BUTTON") return;
  kfFollow(kfRead(e.target));
};
dlg.addEventListener("input", kfChanged);
dlg.addEventListener("change", kfChanged);

/** What is saved: the tracker's headings. An extra the package includes isn't ticked on Money: the package covers it. */
function keenFields(v) {
  const out = {}, pkg = kfTerms().packages[txt(v["Package"])] || null;
  ["Client name", "Email", "Event type", "Event date", "Venue", "Package"].forEach(k => { if (txt(v[k])) out[k] = txt(v[k]); });
  if (sameWords(v["Package"], "Custom") && txt(v["Custom price"])) out["Custom price"] = txt(v["Custom price"]);
  KEEN_EXTRAS.forEach(x => {
    if (kfIncluded(pkg, x.name) || !kfOffered(x)) return;
    if (x.hourly) { if (v["Host"] === "Yes" && kfNum(v[x.key])) out[x.key] = txt(v[x.key]); }
    else if (v[x.key] === "Yes") out[x.key] = "Yes";
  });
  KEEN_MORE.forEach(m => { if (kfNum(v[m.key]) && kfOffered(m)) out[m.key] = txt(v[m.key]); });
  if (v["Second event"] === "Yes" && !kfIncluded(pkg, KEEN_SECOND.name) && kfOffered(KEEN_SECOND)) out["Second event"] = "Yes";
  KEEN_CARRIED.forEach(k => { if (txt(v[k])) out[k] = v[k]; });
  if (txt(v["How they found us"])) out["How they found us"] = txt(v["How they found us"]);      /* version 55 */
  return out;
}
/** What a free event saves (version 46): no package, no price, no extras; what came from an enquiry goes across as before. */
function freeFields(v) {
  const out = {};
  ["Client name", "Email", "Event type", "Event date", "Venue", "How they found us"].forEach(k => { if (txt(v[k])) out[k] = txt(v[k]); });
  KEEN_CARRIED.forEach(k => { if (txt(v[k])) out[k] = v[k]; });
  return out;
}
dlg.addEventListener("submit", async e => {
  if (!form || sheetKind !== "new") return;
  e.preventDefault();
  if (form.saving) return;                                   /* a second tap while it saves does nothing: one booking, one draft */
  $$("input[data-key]", dlg).forEach(el => kfRead(el));
  const v = form.values, free = form.free, miss = dkMissing(v, free), err = () => $("#err", dlg);
  if (miss) { dkOpenTo(miss.k); const box = err(); if (box) box.textContent = ""; return; }      /* the line under the key already says what is missing */
  if (txt(v["Email"]) && !dkEmailOk(v["Email"])) { form.problem = KEEN_WORDS.badEmail; kfFollow("Email"); if (!free) dkOpenTo("who"); else focusQuietly($("#kf-email", dlg)); return; }
  const dueAt = free ? "" : dkDueAt(), late = dueAt === null ? "Pick the day the deposit is due." : dueAt && txt(v["Event date"]) && dueAt > txt(v["Event date"]) ? "The deposit can’t be due after the event." : "";
  if (late) { form.problem = late; kfFollow(""); dkOpenTo("who"); return; }      /* version 69: a day past the event is refused */
  const out = free ? freeFields(v) : keenFields(v), p = free ? { total: 0 } : keenPay(v), from = form.enquiry, once = form.once;
  if (dueAt) out.holdUntil = dueAt;                          /* beside the headings: the script writes it on Money "Hold until" */
  const arg = Object.assign({ fields: out, once }, from ? { enquiry: from } : {}, isClock(v["Start time"]) ? { times: { "Start time": txt(v["Start time"]) } } : {}, free ? { free: true } : {});      /* the start time beside the fields: a script from before version 34 ignores it */
  form.problem = ""; dkBusy_(free ? "Saving the free event" : "Saving the booking");
  const res = await save("addBooking", arg, data => {
    data.bookings.push({ row: -Date.now(), client: out["Client name"], date: out["Event date"], status: free ? "Booked" : "Waiting on deposit", type: out["Event type"] || "", venue: out["Venue"] || "", suburb: "", pkg: free ? FREE_EVENT : out["Package"], email: out["Email"] || "",
      cancelled: "", total: p.total, received: 0, owing: p.total, invoice: "", gotInTouch: out["Got in touch by"] || "", handle: out["Handle or number"] || "", source: out["How they found us"] || "" });
    const q = from && data.enquiries.find(x => x.row === from.row); if (q) { q.status = "Waiting on deposit"; q.what = "Moved to bookings"; q.closedUntil = ""; }
  });
  if (!form || sheetKind !== "new") return;
  if (!res) {                                               /* not saved: everything typed stays, with the reason, and Book can be tapped again (the same save, made once) */
    const said = (err() && err().textContent) || $("#toast").textContent || "That didn’t save.", taken = refused && from && (enquiryAt(from.row) || {}).bookingId, there = taken && (S.data.bookings || []).find(b => b.id === taken);
    if (there) { form = null; openSheet("b" + there.row, false, refused, "steps"); return; }      /* booked on the other phone meanwhile: that booking's page (version 71) */
    form.saving = ""; form.problem = said; kfFollow(""); return;
  }
  if (free) { form = null; hide(); toast("Added " + out["Client name"] + " as a free event." + (from ? " The enquiry is closed." : "")); return; }
  /* version 69: saved, then the booking email's sheet to check it (no draft by itself); closing it goes to the booking's page */
  const row = res.row || ((S.data.bookings || []).find(b => b.invoice === res.invoice) || {}).row;
  form = null;
  if (row && bookingAt(row)) {
    const page = made => { openSheet("b" + row, false, made || "", "steps"); dlg.scrollTop = 0; focusQuietly($("#dlg-title", dlg)); };
    if (dkEmailOk(out["Email"])) openEmailSheet(row, "booking", page); else page("");
  } else { hide(); toast("Added " + out["Client name"] + (res.invoice ? " as " + res.invoice : "") + "." + (from ? " The enquiry is closed." : "")); }
});
Object.assign(TAPS, {
  /* Paid booking | Free event: drawn again, with everything typed kept (the paid parts stay, hidden, until it is paid again) */
  "kf-mode": el => {
    if (!form || sheetKind !== "new" || form.saving) return;
    const free = el.dataset.mode === "free"; if (free === form.free) return;
    $$("input[data-key]", dlg).forEach(x => kfRead(x));
    openNew(form.values, "", form.enquiry, { free, once: form.once, dk: { due: form.dk.due, dueDay: form.dk.dueDay } });
    focusQuietly($("[data-fid=kf-" + (free ? "free" : "paid") + "]", dlg));
  },
  "dk-row": el => { if (form && !form.saving) dkOpen(el.dataset.k, keyed); },
  /* version 69: Deposit due; Pick a day shows its date box */
  "dk-due": el => {
    if (!form || form.saving) return;
    form.dk.due = el.dataset.v; pickedChip(el);
    const box = $(".dk-due-d", dlg); if (box) box.hidden = el.dataset.v !== "day";
    if (el.dataset.v === "day") focusQuietly($("#dk-due-day", dlg));
    if (form.problem) { form.problem = ""; kfFollow(""); }
  },
  /* version 55: how they found you, picked; on the docket its row closes and the next empty one opens */
  "dk-found": el => {
    if (!form || form.saving) return;
    form.values["How they found us"] = el.dataset.v; kfFollow("How they found us");
    if (!form.free && form.dk.open === "found") { const v = form.values; dkOpen(!txt(v["Event date"]) ? "date" : !isClock(v["Start time"]) ? "time" : "", keyed); if (!form.dk.open) focusForKeys($("[data-fid=dk-row-found]", dlg)); }
  },
  "dk-type": el => {
    if (!form) return;
    const v = form.values, to = el.dataset.v, was = kindOfType(v["Event type"]), now = kindOfType(to), pkg = kfTerms().packages[txt(v["Package"])];
    v["Event type"] = to;
    if (pkg && was !== now && kindOfPackage(pkg) && kindOfPackage(pkg) !== now) { delete v["Package"]; form.dk.allPk = false; }      /* a birthday that became a wedding: Package asks again */
    kfFollow("Event type");
  },
  "dk-day": el => { if (!form) return; form.values["Event date"] = el.dataset.v; kfFollow("Event date"); dkAfter("date"); },
  "dk-month": el => {
    if (!form) return;
    const by = +el.dataset.by, d = new Date(Date.UTC(+form.dk.calM.slice(0, 4), +form.dk.calM.slice(5, 7) - 1 + by, 1));
    form.dk.calM = d.toISOString().slice(0, 10); form.dk.calDir = !lessMotion() ? (by < 0 ? "mo-l" : "mo-r") : "";
    kfFollow("month"); form.dk.calDir = "";
  },
  "dk-hour": el => { if (!form) return; dkSet("Start time", dkPad(+el.dataset.v) + ":00"); },
  "dk-min": el => {
    if (!form || !isClock(form.values["Start time"])) return;
    dkSet("Start time", form.values["Start time"].slice(0, 3) + dkPad(+el.dataset.v)); dkAfter("time");
  },
  "dk-notime": () => { if (!form) return; form.dk.otherTime = false; dkSet("Start time", ""); },
  "dk-other": () => { if (!form) return; form.dk.otherTime = true; kfFollow("other"); const box = $("#kf-start-time", dlg); if (box) focusQuietly(box); },
  "dk-pkg": el => {
    if (!form) return;
    form.values["Package"] = el.dataset.v; kfFollow("Package");
    if (sameWords(el.dataset.v, "Custom")) { const box = $("#kf-custom-price", dlg); if (box) focusQuietly(box); return; }      /* Custom waits for its price */
    dkAfter("pkg");
  },
  "dk-allpk": () => { if (!form) return; form.dk.allPk = true; kfFollow("allpk"); },
  "dk-sw": el => {
    if (!form || el.getAttribute("aria-disabled") === "true") return;
    const key = el.dataset.key; if (form.values[key] === "Yes") delete form.values[key]; else form.values[key] = "Yes";
    kfFollow("tick");
  },
  "dk-step": el => {
    if (!form) return;
    const key = el.dataset.key, v = form.values, by = +el.dataset.by;
    if (key === "Host hours") { const n = Math.max(0, (v["Host"] === "Yes" ? kfNum(v["Host hours"]) : 0) + by); if (n) { v["Host"] = "Yes"; v["Host hours"] = String(n); } else { delete v["Host"]; delete v["Host hours"]; } }
    else { const n = Math.max(0, kfNum(v[key]) + by); if (n) v[key] = String(n); else delete v[key]; }
    kfFollow("tick");
  },
  "dk-more": () => { if (!form) return; form.dk.more = true; kfFollow("more"); const box = $("#kf-travel-fee", dlg); if (box) focusQuietly(box); }
});
/* Escape closes the open panel first (focus back on its row), not the sheet */
dlg.addEventListener("keydown", e => {
  if (e.key !== "Escape" || sheetKind !== "new" || !form || !form.dk || !form.dk.open) return;
  e.preventDefault(); e.stopPropagation();
  const k = form.dk.open; dkOpen(k, false); const b = $("[data-fid=dk-row-" + k + "]", dlg); if (b) focusQuietly(b);
}, true);
