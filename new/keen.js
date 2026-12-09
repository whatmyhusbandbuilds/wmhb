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
  dueNow: "Due 48 hours after the invoice is sent",
  allDue: span => "The event is under " + span + " away, so it is all due with the deposit.",
  /* version 49: the deposit locks in the date, which is held for the tracker's days ("Date held for (days)", Prices) after the
     invoice is sent, or until the balance is due when that comes sooner */
  held: days => "Date held for " + kfPlural(days, "day") + " after the invoice is sent",
  heldToBalance: "Date held until the balance is due",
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
/** The line under the box: where the numbers come from. Version 48: the deposit is always said as its amount ($200, or $400 for
    corporate), never as a share of the total. */
function keenNote(p, type) {
  if (p.deposit == null) return KEEN_WORDS.noDeposit;
  const deposit = money(p.deposit);
  const who = p.kind ? KEEN_KIND_WORDS[EVENT_KINDS.indexOf(p.kind)][0] : "this package’s";
  if (p.dueDays == null) return "Worked out for you: " + who + " deposit is " + deposit + ".";
  const span = kfSpan(p.dueDays);
  return "Worked out for you: " + who + " deposit is " + deposit + ", and its balance" + (p.bond != null ? " and bond are" : " is") + " due " + span + " before." + (p.dueNow ? " " + KEEN_WORDS.allDue(span) : "");
}
/** Under the deposit (version 49): how long the date is held once the invoice goes, or the close-in rule. */
const keenHeld = p => p.dueNow ? KEEN_WORDS.dueNow : p.holdDays == null ? KEEN_WORDS.noHold : p.due && addDays(todayIso(), p.holdDays) > p.due ? KEEN_WORDS.heldToBalance : KEEN_WORDS.held(p.holdDays);
/** The What they pay box (form-bottom.png): one row for each thing charged, the total, then the deposit, balance and bond. */
function keenPayHtml(p, type) {
  if (!p.ready) return "<div class=\"wm-card kf-pay\"><p class=\"kf-quiet\">" + KEEN_WORDS.pick + "</p></div>";
  const row = (label, amount, sub, cls) => "<div class=\"kf-r" + (cls ? " " + cls : "") + "\"><span>" + esc(label) + "</span><b>" + (amount < 0 ? "−" + money(-amount) : money(amount)) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</div>";
  const due = p.dueNow ? KEEN_WORDS.dueNow : p.due ? "Due " + kfDay(p.due) : "";
  let html = p.rows.map(r => row(r.label, r.amount)).join("") + row("Total", p.total, "", "kf-tot");
  if (p.deposit == null) html += row("To pay", p.total, due);
  else html += row("Deposit, locks in the date", p.deposit, keenHeld(p)) + row("Balance", p.balance, due);
  if (p.bond != null) html += row("Bond, refundable", p.bond, due);
  return "<div class=\"wm-card kf-pay\">" + html + "</div><p class=\"dnote left kf-note\">" + esc(keenNote(p, type)) + "</p>";
}

/* ---------- the form ---------- */
/** A package as the list reads it: name, hours, price ("Celebration hire, 3 hours, $450"). */
function kfPackageWords(name) {
  if (sameWords(name, "Custom")) return name;
  const pkg = kfTerms().packages[name], listed = (S.data.packages || []).find(p => p.name === name), price = listed && listed.price != null ? listed.price : pkg ? pkg.price : null;
  return [name, pkg && pkg.hours ? kfPlural(pkg.hours, "hour") : "", price != null ? money(price) : ""].filter(Boolean).join(", ");
}
/** The package list: the packages for the event type's kind first, then the others in a second group, so any can be picked. */
function kfPackageOptions(v) {
  const T = kfTerms(), names = (S.data.packages || []).map(p => p.name), kind = kindOfType(v["Event type"]), now = txt(v["Package"]);
  const opt = n => "<option value=\"" + esc(n) + "\"" + (n === now ? " selected" : "") + ">" + esc(kfPackageWords(n)) + "</option>";
  const priceOf = n => { const listed = (S.data.packages || []).find(p => p.name === n), pkg = T.packages[n]; return listed && listed.price != null ? listed.price : pkg && pkg.price != null ? pkg.price : Infinity; };
  const mine = kind ? names.filter(n => T.packages[n] && kindOfPackage(T.packages[n]) === kind).sort((a, b) => priceOf(a) - priceOf(b)) : [];      /* by price (version 48), whatever their order on Prices */
  const blank = "<option value=\"\">Choose</option>";
  if (!mine.length) return blank + names.map(opt).join("");
  return blank + "<optgroup label=\"" + esc(KEEN_KIND_WORDS[EVENT_KINDS.indexOf(kind)][1]) + "\">" + mine.map(opt).join("") + "</optgroup><optgroup label=\"Other packages\">" + names.filter(n => !mine.includes(n)).map(opt).join("") + "</optgroup>";
}
const kfId = key => "kf-" + key.toLowerCase().replace(/\W+/g, "-");
/** A box: label, the control, and any lines under it. kind: text, email, date, time, num, pick. */
function kfBox(key, label, kind, more) {
  const v = form.values[key] == null ? "" : form.values[key], id = kfId(key), at = " id=\"" + id + "\" data-key=\"" + esc(key) + "\" data-fid=\"" + id + "\"";
  const c = kind === "pick" ? "<select class=\"inp\"" + at + ">" + more.options + "</select>"
    : kind === "num" ? "<input class=\"inp wm-card\"" + at + " type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" value=\"" + esc(v) + "\">"
    : "<input class=\"inp wm-card\"" + at + " type=\"" + kind + "\"" + (kind === "email" ? " inputmode=\"email\" autocapitalize=\"off\" spellcheck=\"false\"" : "") + (kind === "text" || kind === "email" ? " autocomplete=\"off\"" : "") + " value=\"" + esc(v) + "\">";
  return "<div class=\"fld" + (more && more.cls ? " " + more.cls : "") + "\"" + (more && more.hidden ? " hidden" : "") + "><label for=\"" + id + "\">" + esc(label) + "</label>" + c + ((more && more.under) || "") + "</div>";
}
/** One extra as a tick row. An extra the package includes is ticked, can't be unticked, and says so in place of its price. */
function kfTick(x, pkgName) {
  const v = form.values, pkg = kfTerms().packages[pkgName] || null, inc = kfIncluded(pkg, x.name), each = kfPriceOf(x.name);
  const on = inc || (x.hourly ? v["Host"] === "Yes" : v[x.key] === "Yes");
  const words = inc ? x.label + " (in " + pkgName + ")" : each == null ? x.label : x.hourly ? x.label + ", " + money(each) + " an hour" : x.label + ", + " + money(each);
  const id = kfId(x.key);
  const tick = "<button class=\"tickf\" type=\"button\" data-do=\"kf-tick\" data-key=\"" + esc(x.key) + "\" data-fid=\"" + id + "-tick\" aria-pressed=\"" + on + "\"" + (inc ? " aria-disabled=\"true\"" : "") + "><span class=\"box\" aria-hidden=\"true\">" + CHECK + "</span><span class=\"kf-tw\">" + esc(words) + "</span></button>";
  if (!x.hourly) return tick;
  /* ticking A host shows its Host hours box beside it */
  return "<div class=\"kf-host\">" + tick + (on && !inc ? "<div class=\"fld kf-hh\"><label for=\"" + id + "\">Host hours</label><input class=\"inp wm-card\" id=\"" + id + "\" data-key=\"" + esc(x.key) + "\" data-fid=\"" + id + "\" type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" value=\"" + esc(v[x.key] == null ? "" : v[x.key]) + "\"></div>" : "") + "</div>";
}
/** A More box's label: an extra hour or day the package includes says so, the way an included extra does. */
const kfMoreLabel = (m, pkgName) => m.name && kfIncluded(kfTerms().packages[pkgName] || null, m.name) ? m.label + " (in " + pkgName + ")" : m.label;
function kfTicksHtml() { const name = txt(form.values["Package"]); return KEEN_EXTRAS.filter(kfOffered).map(x => kfTick(x, name)).join(""); }      /* not offered: not shown (version 48) */
function kfSecondHtml() { return kfOffered(KEEN_SECOND) ? kfTick(KEEN_SECOND, txt(form.values["Package"])) : ""; }
/** The note about who is already on that day (newWarn in clients.js): {words, hard} or null. A new booking's invoice comes last. */
const kfWarn = () => newWarn(form.values["Event date"], form.enquiry ? "q" + form.enquiry.row : "");
/**
 * Opens the form. values: filled in (from an enquiry by keen(), the day from the add card, or after a save failed, so nothing
 * typed is lost). problem: why the last save failed. enquiry = {row, name} when it comes from an enquiry.
 */
function openNew(values, problem, enquiry, opts) {
  if (!S.data) return;
  form = { kind: "keen", values: Object.assign({}, values || {}), enquiry: enquiry || null, free: !!(opts && opts.free), once: (opts && opts.once) || onceId() };      /* free: a free event (version 46); once: this booking's save, made once however often it is sent (version 47) */
  if (form.free) { openFree(problem); return; }
  const v = form.values;
  if (kfNum(v["Host hours"])) v["Host"] = "Yes";
  form.more = KEEN_MORE.some(m => kfNum(v[m.key])) || v["Second event"] === "Yes";          /* More opens by itself when one of them holds a value */
  const L = S.data.lists || {}, warn = kfWarn(), q = form.enquiry, p = keenPay(v);
  const types = "<option value=\"\">Choose</option>" + (L["Event type"] || []).map(o => "<option" + (o === v["Event type"] ? " selected" : "") + ">" + esc(o) + "</option>").join("");
  form.total = p.ready ? p.total : null;
  show("new", kfHead(q ? "From " + esc(q.name) + "’s enquiry. Check what goes on the invoice." : "Fill in what goes on the invoice.") +
    "<form id=\"frm\" class=\"kf-form\" novalidate><div class=\"kf-main\">" +
      "<div class=\"fields kf-f\">" + kfBox("Client name", "Name on the invoice", "text") +
        kfBox("Email", "Email", "email", { under: "<small>" + KEEN_WORDS.emailHint + "</small><small class=\"kf-soft\" id=\"kf-noemail\"" + (txt(v["Email"]) ? " hidden" : "") + ">" + KEEN_WORDS.noEmail + "</small>" }) + "</div>" +
      "<div class=\"fields two kf-f\">" + kfBox("Event type", "Event type", "pick", { options: types }) + kfBox("Event date", "Event date", "date") +
        kfBox("Start time", "Start time", "time") + kfBox("Venue", "Venue", "text") + "</div>" +
      "<div class=\"fields kf-f\">" + kfBox("Package", "Package", "pick", { options: kfPackageOptions(v) }) +
        kfBox("Custom price", "Custom price ($)", "num", { hidden: !sameWords(v["Package"], "Custom") }) + "</div>" +
      "<h3 class=\"fh\" id=\"kf-exh\">Extras</h3><div class=\"ticks kf-ticks\" id=\"kf-ticks\" role=\"group\" aria-labelledby=\"kf-exh\">" + kfTicksHtml() + "</div>" +
      "<button class=\"kf-more\" type=\"button\" data-do=\"kf-more\" data-fid=\"kf-more\" aria-expanded=\"" + form.more + "\" aria-controls=\"kf-morebox\"><span>More</span>" + CHEV + "</button>" +
      "<div class=\"kf-morebox\" id=\"kf-morebox\"" + (form.more ? "" : " hidden") + "><div class=\"fields two kf-f\">" + KEEN_MORE.filter(kfOffered).map(m => kfBox(m.key, kfMoreLabel(m, txt(v["Package"])), "num")).join("") + "</div>" +
        "<div class=\"ticks kf-second\" id=\"kf-second\">" + kfSecondHtml() + "</div></div>" +
    "</div><div class=\"kf-side\">" +
      "<h3 class=\"fh\">What they pay</h3><div id=\"kf-paybox\">" + keenPayHtml(p, v["Event type"]) + "</div>" +
      "<p class=\"sr\" id=\"kf-said\" aria-live=\"polite\"></p>" +
      "<div class=\"warn" + (warn && warn.hard ? "" : " soft") + "\" id=\"newwarn\" role=\"status\"" + (warn ? "" : " hidden") + ">" + (warn ? warn.words : "") + "</div>" +
      "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(problem || "") + "</p>" +
      "<button class=\"btn big save\" type=\"submit\" data-fid=\"kf-save\">Save booking</button><p class=\"dnote center\">" + KEEN_WORDS.saveNote + "</p>" +
    "</div></form>", "wide kf");
  dlg.setAttribute("aria-label", q ? "Client is keen" : "New booking");
  focusQuietly($("#dlg-title", dlg));
}
/* ---------- Paid booking | Free event (version 46, Aadil's pick) ---------- */
/** The title, its line, and the two-way switch under them (Money's look, two columns). */
function kfHead(line) {
  const q = form.enquiry, on = form.free;
  return "<div class=\"ci-h\"><div class=\"t\"><h2 id=\"dlg-title\" tabindex=\"-1\" data-fid=\"kf-title\">" + (q ? "Client is keen" : "New booking") + "</h2><p class=\"ci-s\"><span>" + line + "</span></p></div></div>" +
    "<div class=\"segs wm-track kf-mode\" role=\"group\" aria-label=\"Paid booking or free event\">" + [["paid", "Paid booking", !on], ["free", "Free event", on]].map(m =>
      "<button type=\"button\" class=\"wm-seg\" data-do=\"kf-mode\" data-mode=\"" + m[0] + "\" data-fid=\"kf-" + m[0] + "\" aria-pressed=\"" + m[2] + "\">" + m[1] + "</button>").join("") + "</div>";
}
/** The form with Free event picked: a name, an optional email, the event's type, date, time and venue; no package or extras. */
function openFree(problem) {
  const v = form.values, L = S.data.lists || {}, warn = kfWarn();
  const types = "<option value=\"\">Choose</option>" + (L["Event type"] || []).map(o => "<option" + (o === v["Event type"] ? " selected" : "") + ">" + esc(o) + "</option>").join("");
  show("new", kfHead(KEEN_WORDS.freeSub) +
    "<form id=\"frm\" class=\"kf-form kf-isfree\" novalidate><div class=\"kf-main\">" +
      "<div class=\"fields kf-f\">" + kfBox("Client name", "Name", "text") + kfBox("Email", "Email (optional)", "email", { under: "<small>" + KEEN_WORDS.freeEmailHint + "</small>" }) + "</div>" +
      "<div class=\"fields two kf-f\">" + kfBox("Event type", "Event type", "pick", { options: types }) + kfBox("Event date", "Event date", "date") +
        kfBox("Start time", "Start time", "time") + kfBox("Venue", "Venue", "text") + "</div>" +
    "</div><div class=\"kf-side\">" +
      "<h3 class=\"fh\">What it costs</h3><div class=\"wm-card kf-pay kf-free\"><p class=\"kf-fz\">Free, $0</p>" + KEEN_WORDS.freeCost.map(w => "<p class=\"kf-fl\">" + w + "</p>").join("") + "</div>" +
      "<div class=\"warn" + (warn && warn.hard ? "" : " soft") + "\" id=\"newwarn\" role=\"status\"" + (warn ? "" : " hidden") + ">" + (warn ? warn.words : "") + "</div>" +
      "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(problem || "") + "</p>" +
      "<button class=\"btn big save\" type=\"submit\" data-fid=\"kf-save\">Save free event</button><p class=\"dnote center\">" + KEEN_WORDS.freeNote + "</p>" +
    "</div></form>", "wide kf");
  dlg.setAttribute("aria-label", (form.enquiry ? "Client is keen" : "New booking") + ", free event");
  focusQuietly($("#dlg-title", dlg));
}
/** After any change: the parts that follow it. key = the box that changed. */
function kfFollow(key) {
  if (!form || sheetKind !== "new") return;
  const v = form.values;
  if (key === "Event type") { const sel = $("#kf-package", dlg); if (sel) sel.innerHTML = kfPackageOptions(v); }
  if (key === "Package" || key === "tick") {
    const custom = $("#kf-custom-price", dlg); if (custom) custom.closest(".fld").hidden = !sameWords(v["Package"], "Custom");
    keepFocus(() => { $("#kf-ticks", dlg).innerHTML = kfTicksHtml(); $("#kf-second", dlg).innerHTML = kfSecondHtml(); });      /* what the package includes */
    KEEN_MORE.forEach(m => { const label = $("label[for=\"" + kfId(m.key) + "\"]", dlg); if (label) label.textContent = kfMoreLabel(m, txt(v["Package"])); });
  }
  if (key === "Event date") { const w = $("#newwarn", dlg), note = kfWarn(); if (w) { w.innerHTML = note ? note.words : ""; w.hidden = !note; w.classList.toggle("soft", !(note && note.hard)); } }
  if (key === "Email") { const soft = $("#kf-noemail", dlg); if (soft) soft.hidden = !!txt(v["Email"]); }
  if (form.free) return;                                          /* a free event has nothing to pay */
  const p = keenPay(v), box = $("#kf-paybox", dlg); if (box) box.innerHTML = keenPayHtml(p, v["Event type"]);
  /* screen readers hear the total when it changes, not every row (a moment after the typing stops) */
  const total = p.ready ? p.total : null;
  if (total !== form.total) {
    form.total = total; clearTimeout(form.sayTimer);
    form.sayTimer = setTimeout(() => { const said = $("#kf-said", dlg); if (said && form && sheetKind === "new") said.textContent = total == null ? "" : "Total " + money(total); }, 700);
  }
}
/** A box's value into the form's values (an empty box drops it). */
function kfRead(el) {
  const key = el.dataset.key, value = el.value.trim();
  if (value !== "") form.values[key] = value; else delete form.values[key];
  return key;
}
const kfChanged = e => { if (sheetKind !== "new" || !form || !e.target.dataset || !e.target.dataset.key || e.target.tagName === "BUTTON") return; kfFollow(kfRead(e.target)); };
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
  return out;
}
/** What a free event saves (version 46): no package, no price, no extras; what came from an enquiry goes across as before. */
function freeFields(v) {
  const out = {};
  ["Client name", "Email", "Event type", "Event date", "Venue"].forEach(k => { if (txt(v[k])) out[k] = txt(v[k]); });
  KEEN_CARRIED.forEach(k => { if (txt(v[k])) out[k] = v[k]; });
  return out;
}
dlg.addEventListener("submit", async e => {
  if (!form || sheetKind !== "new") return;
  e.preventDefault();
  $$("[data-key]", dlg).forEach(el => { if (el.tagName !== "BUTTON") kfRead(el); });
  const v = form.values, err = $("#err", dlg), free = form.free;
  const missing = (free ? ["Client name", "Event date"] : ["Client name", "Event date", "Package"]).find(k => !txt(v[k]));
  if (missing) { err.textContent = free ? KEEN_WORDS.freeNeeds : KEEN_WORDS.needs; focusQuietly($("#" + kfId(missing), dlg)); return; }
  if (txt(v["Email"]) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt(v["Email"]))) { err.textContent = KEEN_WORDS.badEmail; focusQuietly($("#kf-email", dlg)); return; }
  const out = free ? freeFields(v) : keenFields(v), p = free ? { total: 0 } : keenPay(v), from = form.enquiry, kept = Object.assign({}, v);
  const arg = Object.assign({ fields: out, once: form.once }, from ? { enquiry: from } : {}, txt(v["Start time"]) ? { times: { "Start time": txt(v["Start time"]) } } : {}, free ? { free: true } : {}), once = form.once;      /* the start time beside the fields: a script from before version 34 ignores it */
  hide();                                   /* closed before the save goes: a second tap can't make a second booking */
  const res = await save("addBooking", arg, data => {
    data.bookings.push({ row: -Date.now(), client: out["Client name"], date: out["Event date"], status: free ? "Booked" : "Waiting on deposit", type: out["Event type"] || "", venue: out["Venue"] || "", suburb: "", pkg: free ? FREE_EVENT : out["Package"], email: out["Email"] || "",
      cancelled: "", total: p.total, received: 0, owing: p.total, invoice: "", gotInTouch: out["Got in touch by"] || "", handle: out["Handle or number"] || "" });
    const q = from && data.enquiries.find(x => x.row === from.row); if (q) { q.status = "Waiting on deposit"; q.what = "Moved to bookings"; }
  });
  if (res) {
    /* the tracker works the total out itself: if it comes back different, he is told */
    const saved = res.invoice && res.data && (res.data.bookings || []).find(b => b.invoice === res.invoice), theirs = saved && txt(saved.total) !== "" ? num(saved.total) : null;
    if (free) { toast("Added " + out["Client name"] + " as a free event." + (from ? " The enquiry is closed." : "")); return; }
    toast("Added " + out["Client name"] + (res.invoice ? " as " + res.invoice : "") + "." + (from ? " The enquiry is closed." : "") +
      (theirs != null && Math.abs(theirs - p.total) >= 0.005 ? " The tracker’s total is " + money(theirs) + ", not " + money(p.total) + ". Check the extras." : ""));
  } else {
    /* back with everything typed and the reason. A save that fails at once (offline) answers before the dialog's own close event
       has run, and that event would empty a form opened again too soon: wait for it first */
    for (let i = 0; i < 50 && closing; i++) await new Promise(res => setTimeout(res, 10));
    if (!dlg.open) { const said = $("#toast").textContent; openNew(kept, said, from, { free, once }); }
  }
});
Object.assign(TAPS, {
  /* Paid booking | Free event: the form drawn again, with everything typed kept (the paid boxes' values stay, hidden, until it is paid again) */
  "kf-mode": el => {
    if (!form || sheetKind !== "new") return;
    const free = el.dataset.mode === "free"; if (free === form.free) return;
    $$("[data-key]", dlg).forEach(x => { if (x.tagName !== "BUTTON") kfRead(x); });
    openNew(form.values, "", form.enquiry, { free, once: form.once });
    focusQuietly($("[data-fid=kf-" + (free ? "free" : "paid") + "]", dlg));
  },
  "kf-tick": el => {
    if (!form || el.getAttribute("aria-disabled") === "true") return;          /* an extra the package includes stays ticked */
    const key = el.dataset.key, v = form.values, on = el.getAttribute("aria-pressed") !== "true";
    if (key === "Host hours") {
      if (on) { v["Host"] = "Yes"; const pkg = kfTerms().packages[txt(v["Package"])]; if (!kfNum(v["Host hours"]) && pkg && pkg.hours) v["Host hours"] = String(pkg.hours); }      /* the host for the package's hours, to start with */
      else { delete v["Host"]; delete v["Host hours"]; }
    } else if (on) v[key] = "Yes"; else delete v[key];
    kfFollow("tick");
  },
  "kf-more": el => {
    if (!form) return;
    form.more = !form.more; el.setAttribute("aria-expanded", form.more);
    const box = $("#kf-morebox", dlg); box.hidden = !form.more;
    if (form.more && !matchMedia("(prefers-reduced-motion: reduce)").matches) { box.classList.remove("kf-open"); void box.offsetWidth; box.classList.add("kf-open"); }
  }
});
