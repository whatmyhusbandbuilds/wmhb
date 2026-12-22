"use strict";
/* wmhb app: the Event day screen, a checklist for the day: one card for every event coming up, with the details (contact
   details for emergencies), the checklist, and the packing list. Five checklist rows go green by themselves from what the
   app knows (the money, the bond, the designs, the start time); every row shows a short answer on its right and opens a
   sheet saying why it is green, or what is missing. A tick on that sheet is held until Confirm, as on the client sheet.
   The same checklist opens on its own as the Details sheet, from a swiped row or a calendar day (version 21). */

Object.assign(S, { eopen: {}, popen: {} });        /* which cards, and which packing lists, are open */
/* The packing list comes from the back end. This copy is only used if it sends none. */
const PACKING_SPARE = ["Top board", "Bottom board", "Base", "Laptop and charger", "Camera", "Monitor", "Light", "Vintage phone", "Speaker", "Cable box", "10 m extension cord"];      /* table message cards stopped on 9 Dec 2026 (version 48) */
const packingList = () => S.data.packing && S.data.packing.length ? S.data.packing : PACKING_SPARE;
const isYes = v => /^yes$/i.test(txt(v));
const packedOf = b => { const have = txt((b.eventDay || {}).packedItems).split(/\s*,\s*/).filter(Boolean); return packingList().filter(item => have.includes(item)); };

/* ---------- times: the tracker shows them its own way ("4:30 PM", "16:30"); the app shows "4:30 pm" ---------- */
/** A shown time as "16:30", for a time box. '' when it can't be read. */
function clockOf(shown) {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(a|p)?\.?m?\.?$/i.exec(txt(shown)); if (!m) return "";
  let h = +m[1]; const min = +(m[2] || 0), half = (m[3] || "").toLowerCase();
  if (half === "p" && h < 12) h += 12; if (half === "a" && h === 12) h = 0;
  return h > 23 || min > 59 ? "" : String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0");
}
/** "16:30" as "4:30pm", the New Zealand way (version 21). */
const sayClock = hhmm => { const p = hhmm.split(":").map(Number); return (p[0] % 12 || 12) + ":" + String(p[1]).padStart(2, "0") + (p[0] < 12 ? "am" : "pm"); };
/** "18:30" plus 3.5 hours as "22:00"; past midnight it goes round ("01:00"). */
const clockAfter = (hhmm, hours) => { const p = hhmm.split(":").map(Number), at = p[0] * 60 + p[1] + Math.round(hours * 60); return String(Math.floor(at / 60) % 24).padStart(2, "0") + ":" + String(at % 60).padStart(2, "0"); };
const timeShown = shown => { const c = clockOf(shown); return c ? sayClock(c) : txt(shown); };
/**
 * When a booking's event is: its start time, and its end, the start plus the Event day Hours (package hours plus extra
 * hours). {start, end} as "6:00pm" and "9:00pm"; no end when the hours aren't known; null with no start time.
 */
function timesOf(b) {
  const e = b.eventDay || {}, c = clockOf(e.startTime); if (!c) return null;
  const hours = num(e.hours);
  return { start: sayClock(c), end: hours > 0 ? sayClock(clockAfter(c, hours)) : "" };
}
/** "6:00pm to 9:00pm", or '' with no start time. */
const timesWords = t => t ? t.start + (t.end ? " to " + t.end : "") : "";

/* ---------- what a card shows ---------- */
const comingEvents = () => (S.data.bookings || []).filter(live).map(b => ({ b, f: moneyOf(b) })).filter(x => !x.f.past)       /* today and later, and no date yet */
  .sort(byDate);
function daysAway(iso) {
  if (!iso) return "No date yet";
  const n = Math.round((ms(iso) - ms(todayIso())) / DAY);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 0 ? fmt(iso) : "In " + n + " days";
}
/* The checklist rows, in order (Aadil, 29 Nov 2026). Each is [the tracker column a tick by hand is kept in, the tab's name in
   the app's data, the app's name for it in its data, the name the app shows]. The tracker's headings stay as they are; only
   the app's names changed. Deposit has no column: it only goes green by itself. Battery is only there for a booking that
   needs the power station, and its tick is kept in the old "Power sorted" column (version 22: Power is gone). A tick by hand
   keeps the day it was ticked ("2026-11-25"); an older "Yes" still counts. */
const TICKS = {
  deposit: ["", "", "", "Deposit"],
  fee: ["Fee paid in full", "eventDay", "feePaid", "Full payment"], bond: ["Bond paid", "eventDay", "bondPaid", "Bond"],
  venue: ["Venue confirmed", "eventDay", "venueConfirmed", "Venue"], start: ["Start time set", "eventDay", "startSet", "Start time"],
  battery: ["Power sorted", "eventDay", "powerSorted", "Battery"], design: ["Board design approved", "eventDay", "designApproved", "Design"],
  sticker: ["Sticker printed", "designs", "stickerPrinted", "Sticker"]
};
const noPowerPoint = b => isYes(b.noPowerPoint) || /^(true|✓|✔)$/i.test(txt(b.noPowerPoint));
/**
 * A booking that needs the power station (version 22): no power point at the venue (the tracker's No power point is Yes), or
 * a package whose Prices row ticks "No power point needed". Version 48: battery power isn't offered for now (9 Dec 2026), so no
 * package ticks it and Heirloom no longer counts by its name; a booking that already has No power point = Yes keeps the row.
 */
function needsBattery(b) {
  const pkg = (S.T && S.T.packages[txt(b.pkg)]) || {};
  return noPowerPoint(b) || !!pkg.noPower;
}
const handOf = v => /^\d{4}-\d{2}-\d{2}$/.test(txt(v)) ? txt(v) : isYes(v) ? "yes" : "";
/** Five of the rows go green by themselves: the app knows them from the money, the bond, Designs and the start time. */
function autoOf(key, x) {
  const f = x.f, d = x.b.designs || {}, e = x.b.eventDay || {};
  if (key === "deposit") return f.received > 0 && f.received >= (f.deposit || 0);      /* the booking's own deposit, as the status keys use */
  if (key === "fee") return f.total > 0 && f.received >= f.total;                       /* removed payments are not counted */
  if (key === "bond") return f.bond === "held" || f.bond === "back" || f.bond === "none";
  if (key === "design") return dsCount(x.b) === DS_KEYS.length || !!(txt(d.screen) && txt(d.board));      /* both pictures in (the screen and the sticker page, version 33), or both old styles chosen */
  if (key === "start") return !!txt(e.startTime);
  return false;
}
/* version 46: a free event has no money steps (deposit, full payment, bond); design, the event day and videos stay */
const FREE_SKIPS = ["deposit", "fee", "bond"];
/** The checklist rows, in order: green when the app knows it is done, or when it was ticked by hand, each with its short
    answer. Deposit and Bond have no tick by hand: the bond follows the bond tick on the Money sheet (version 20). Battery
    only shows for a booking that needs the power station. */
function readyOf(x) {
  return Object.keys(TICKS).filter(key => (key !== "battery" || needsBattery(x.b)) && !(x.f.free && FREE_SKIPS.includes(key))).map(key => {
    const t = TICKS[key], hand = key === "bond" || key === "deposit" ? "" : handOf((x.b[t[1]] || {})[t[2]]), auto = autoOf(key, x);
    const r = { key, label: t[3], auto, hand, done: auto || !!hand, optional: key === "bond" && x.f.bond === "due" };      /* version 69: a bond not in yet is optional */
    r.answer = answerOf(key, x, r);
    return r;
  });
}
/** The rows that count towards "N of M ready": all but an optional one (version 69). */
const counted = ready => ready.filter(r => !r.optional);
/** A style's short name: "Style 4: Arch" is "Arch", the wmhb default is "Default". */
const styleShort = name => /^wmhb default$/i.test(txt(name)) ? "Default" : txt(name).replace(/^Style \d+:\s*/i, "");
/** The quick answer on the right of a checklist row (version 21). */
function answerOf(key, x, r) {
  const f = x.f, b = x.b, d = b.designs || {};
  if (key === "deposit") return f.deposit == null ? (r.done ? "In" : "Due") : money(f.deposit) + (r.done ? " in" : " due");
  if (key === "fee") return f.total > 0 && f.received >= f.total ? "Paid" : f.total > 0 ? money(f.owing) + " to go" : "No total yet";
  if (key === "bond") return f.bond === "none" ? "Not needed" : f.bond === "held" ? "Paid" : f.bond === "back" ? "Given back" : "Optional, not in yet";
  if (key === "venue") return txt(b.venue) || "Venue?";
  if (key === "start") return timesWords(timesOf(b)) || "Not set";
  if (key === "battery") return "Bring the power station";
  if (key === "design") { const n = dsCount(b), all = DS_KEYS.length; if (n === all) return "Added"; if (n) return n + " of " + all + " added"; }
  if (key === "design") return [d.screen, d.board].map(styleShort).filter(Boolean).filter((n, i, a) => a.indexOf(n) === i).join(", ") || "Not chosen";
  if (key === "sticker") return r.hand ? (r.hand === "yes" ? "Printed" : "Printed " + fmt(r.hand)) : "Not yet";
  return "";
}
/** The details list. set = one of the three rows that can be set here. A value of '' shows as "Not set yet". */
function detailsOf(b) {
  const e = b.eventDay || {}, hours = num(e.hours);
  const power = noPowerPoint(b) ? ["No power point. Bring the power station.", true] : needsBattery(b) ? ["No power point needed with this package. Bring the power station.", true] : ["Needs a power point within 10 metres.", true];
  return [
    { label: "Where", value: [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", ") },
    { label: "Arrive", value: timeShown(e.setupTime), set: "arrive" },
    { label: "Start", value: timeShown(e.startTime), set: "start" },
    { label: "How long", value: hours ? hours + " hour" + (hours === 1 ? "" : "s") + (num(b.hostHours) > 0 ? ", with a host" : "") : txt(e.hours) },
    { label: "Power", value: power[0], dim: !power[1] },
    { label: "Running it", value: txt(e.runningIt), set: "who" },
    { label: "Contact", contact: true }
  ];
}
/** The event type as this screen says it. A corporate event reads "Corporate", as the calendar's four event types do, so the line stays short. */
const typeShown = b => { const kind = kindOfType(b.type); return kind && kind.names.includes("Corporate") ? "Corporate" : txt(b.type); };
/** "Birthday, Sat 12 Dec, INV-0003". Each part stays whole, so a line never breaks in the middle of a date or an invoice number. */
const eventLine = x => [typeShown(x.b), x.f.date ? dayOf(x.f.date) : "", txt(x.b.invoice)].filter(Boolean).map(part => "<span class=\"nw\">" + esc(part) + "</span>").join(", ");
/** "Guestbook A" (or B, or "No guestbook free"), only on a day with two bookings or more (version 37, clients.js). */
const gbLine = row => gbWords(itemOf("b" + row));
const leftToSort = n => n === 0 ? "All sorted" : n + " thing" + (n === 1 ? "" : "s") + " to sort";

/* ---------- the screen ---------- */
SCREENS.eventday = {
  head: "h8", narrow: true,
  html: () => "<p class=\"lede\" data-screen=\"eventday\">Every event coming up. Tap one to open its details.</p><div class=\"ecards\" id=\"e-cards\"></div>",
  fill() { drawEvents(); }
};
const box = done => "<span class=\"box\" aria-hidden=\"true\">" + (done ? "<span class=\"ck\">" + CHECK + "</span>" : "") + "</span>";
function detailRows(b) {
  return detailsOf(b).map(d => {
    /* contact details for emergencies: how they got in touch (tap to change it), and each way to reach them as a link */
    if (d.contact) { const rows = contactRows(b, false); return "<div class=\"drow dcontact\"><span class=\"l\">Contact</span><div class=\"v" + (rows.length ? "" : " unset") + "\">" + sourceTag(sourceOf(b, false), "b" + b.row) + (rows.length ? "<div class=\"crows\">" + contactHtml(rows) + "</div>" : "Not set yet") + "</div></div>"; }
    const inner = "<span class=\"l\">" + d.label + "</span><span class=\"v" + (!d.value || d.dim ? " unset" : "") + "\">" + esc(d.value || "Not set yet") + "</span>";
    return d.set ? "<button class=\"drow\" type=\"button\" data-do=\"ev-set\" data-what=\"" + d.set + "\" data-row=\"" + b.row + "\" data-fid=\"es-" + d.set + "-" + b.row + "\" aria-haspopup=\"dialog\">" + inner + "<span class=\"chg\">" + (d.value ? "Change" : "Set") + "</span></button>"
      : "<div class=\"drow\">" + inner + "</div>";
  }).join("");
}
function eventCard(x) {
  const b = x.b, row = b.row, open = !!S.eopen[row], packOpen = !!S.popen[row], ready = readyOf(x), need = counted(ready), done = need.filter(r => r.done).length, packed = packedOf(b);
  return "<div class=\"ecard wm-card\" data-ecard=\"" + row + "\"><button class=\"ehead\" type=\"button\" data-do=\"ev-open\" data-row=\"" + row + "\" data-fid=\"eh-" + row + "\" aria-expanded=\"" + open + "\">" +
    "<span class=\"top\"><span><span class=\"n\">" + esc(b.client) + "</span><span class=\"s\">" + eventLine(x) + "</span>" + (gbLine(row) ? "<span class=\"s egb\">" + gbLine(row) + "</span>" : "") + "</span><span class=\"in\">" + daysAway(x.f.date) + "</span>" + PLUS + "</span>" +
    "<span class=\"bars\" role=\"img\" aria-label=\"" + done + " of " + need.length + " ready\">" + need.map(r => "<i" + (r.done ? " class=\"on\"" : "") + "></i>").join("") + "</span><span class=\"cnt\">" + done + " of " + need.length + " ready</span></button>" +
    "<div class=\"coll" + (open ? " open" : "") + "\" id=\"ev-" + row + "\"><div><div class=\"ebody\">" +
    "<div class=\"shead\"><h3>The details</h3></div><div class=\"drows\">" + detailRows(b) + "</div>" +
    "<div class=\"shead\"><h3>Ready?</h3><span class=\"left\">" + leftToSort(need.length - done) + "</span></div><div class=\"rrows\">" + ready.map(r => readyRow(r, row)).join("") + "</div>" +
    "<button class=\"phead\" type=\"button\" data-do=\"ev-pack\" data-row=\"" + row + "\" data-fid=\"ep-" + row + "\" aria-expanded=\"" + packOpen + "\"><span><span>Packing list</span><span class=\"pcnt\">" + packed.length + " of " + packingList().length + " packed</span></span><span class=\"plus sm\" aria-hidden=\"true\"><i></i><i class=\"v\"></i></span></button>" +
    "<div class=\"coll" + (packOpen ? " open" : "") + "\" id=\"ep-" + row + "\"><div><div class=\"prows\">" + packingList().map((item, n) =>
      "<button class=\"rrow" + (packed.includes(item) ? " on" : "") + "\" type=\"button\" data-do=\"ev-item\" data-item=\"" + n + "\" data-row=\"" + row + "\" data-fid=\"ei-" + n + "-" + row + "\" aria-pressed=\"" + packed.includes(item) + "\">" + box(packed.includes(item)) + "<span class=\"lab\">" + esc(item) + "</span></button>").join("") + "</div></div></div>" +
    "</div></div></div></div>";
}
/** One checklist row: red until it is ready, then green, swept across from its box, with its answer on the right. A tap opens
    why (or what is missing). where = which list it is in ("et" on Event day, "dt" on the Details sheet), so ids stay apart. */
const readyLabel = r => r.label + ": " + r.answer + (r.optional ? "" : ", " + (r.done ? "ready" : "not yet")) + ". Why";
function readyRow(r, row, where) {
  return "<button class=\"rrow rbox" + (r.done ? " on" : "") + "\" type=\"button\" data-do=\"ev-why\" data-key=\"" + r.key + "\" data-row=\"" + row + "\" data-fid=\"" + (where || "et") + "-" + r.key + "-" + row + "\" aria-haspopup=\"dialog\" aria-label=\"" + esc(readyLabel(r)) + "\">" +
    "<span class=\"rsweep\" aria-hidden=\"true\"></span>" + box(r.done) + "<span class=\"lab\">" + r.label + "</span><span class=\"ans\">" + esc(r.answer) + "</span></button>";
}
/** A tick row that is already on screen: turns it on or off in place, so only a new tick pops in. */
function setRow(el, done) {
  if (el.classList.contains("on") === done) return;
  el.classList.toggle("on", done);
  const tick = el.hasAttribute("aria-pressed") ? el : $("[aria-pressed]", el); if (tick) tick.setAttribute("aria-pressed", done);
  $(".box", el).innerHTML = done ? "<span class=\"ck\">" + CHECK + "</span>" : "";
}
function drawEvents() {
  const host = $("#e-cards"); if (!host) return;
  const list = comingEvents(), key = list.map(x => x.b.row + gbLine(x.b.row) + ":" + readyOf(x).map(r => r.key + (r.optional ? "?" : "")).join(" ")).join(",") + "|" + packingList().length;      /* a guestbook changing, or a checklist gaining or losing a row (version 54: a battery row, a free event), draws the cards again */
  if (host.dataset.key !== key) {          /* the first time, or the events themselves have changed: draw the cards */
    host.dataset.key = key;
    host.innerHTML = list.map(eventCard).join("") || "<p class=\"empty\">No events coming up.</p>";
    return;
  }
  list.forEach(x => {                        /* otherwise bring each card up to date where it stands */
    const b = x.b, card = $("[data-ecard=\"" + b.row + "\"]", host), ready = readyOf(x), need = counted(ready), done = need.filter(r => r.done).length, packed = packedOf(b);
    $(".n", card).textContent = b.client; $(".s", card).innerHTML = eventLine(x); $(".in", card).textContent = daysAway(x.f.date);
    $$(".bars i", card).forEach((bar, n) => bar.classList.toggle("on", need[n].done));
    $(".bars", card).setAttribute("aria-label", done + " of " + need.length + " ready"); $(".cnt", card).textContent = done + " of " + need.length + " ready";
    $(".drows", card).innerHTML = detailRows(b);
    $(".left", card).textContent = leftToSort(need.length - done);
    ready.forEach(r => { const el = $(".rrows [data-key=" + r.key + "]", card); setRow(el, r.done); el.setAttribute("aria-label", readyLabel(r)); $(".ans", el).textContent = r.answer; });
    $(".pcnt", card).textContent = packed.length + " of " + packingList().length + " packed";
    $$(".prows .rrow", card).forEach((el, n) => setRow(el, packed.includes(packingList()[n])));
  });
}

/* ---------- saving ---------- */
const eventAt = row => (S.data.bookings || []).find(b => b.row === row);
/** Saves one Event day detail or tick. where = "eventDay" or "designs", name = the app's name for it, shown = how it reads on screen. */
function setEventField(row, field, where, name, value, shown) {
  const b = eventAt(row); if (!b) return Promise.resolve(false);
  return saveLatest("ev" + row + field, "setEventDay", { row, id: b.id, field, value }, shown,
    () => { const now = eventAt(row); return now ? txt((now[where] || {})[name]) : ""; },
    v => { const now = eventAt(row); if (now) { now[where] = now[where] || {}; now[where][name] = v; } });
}

/* ---------- why an item is green, or what is missing (not designed: plain, like the Money sheets) ---------- */
let whyFor = null;                         /* {row, key, hand: the tick held until Confirm (null: not touched), bond: the bond tick held, saving} */
const day_ = iso => iso && iso !== "yes" ? dParts(iso).d + " " + dParts(iso).mo : "";
/** The facts behind one of the seven, as sentences. */
function whyFacts(key, x, r) {
  const b = x.b, f = x.f, pays = S.payBy[b.invoice] || [], e = b.eventDay || {}, d = b.designs || {}, out = [];
  const last = (what) => pays.filter(p => p.what === what).slice().sort((p, q) => (p.date || "") < (q.date || "") ? 1 : -1)[0];
  if (key === "deposit") {
    out.push(f.deposit == null ? "The deposit for this package can’t be told." : "Deposit: " + money(f.deposit) + ".");
    out.push(money(f.received) + " of the hire paid.");
    if (!r.done && f.deposit != null && f.received > 0) out.push(money(f.deposit - f.received) + " still to come for the deposit.");
  } else if (key === "fee") {
    out.push(money(f.received) + " of " + money(f.total) + " paid.");
    const p = last("Hire"); if (p) out.push("Last payment " + money(num(p.amount)) + (p.date ? " on " + day_(p.date) : "") + ".");
    if (f.owing > 0) out.push(money(f.owing) + " still to pay.");
  } else if (key === "bond") {
    if (f.bond === "none") out.push("No bond needed for this package.");
    else if (f.bond === "back") { const p = last("Bond back"); out.push("Bond given back" + (p && p.date ? " on " + day_(p.date) : "") + "."); }
    else if (f.bond === "held") { const p = last("Bond in"); out.push("Bond: " + money(f.bondHeld) + " in" + (p && p.date ? " on " + day_(p.date) : "") + "."); }
    else out.push("Optional, not in yet" + (f.bondAmount ? " (" + money(f.bondAmount) + ")" : "") + ". It doesn’t count against ready.");      /* version 69 */
  } else if (key === "design") {
    const n = dsCount(b), lost = dsGoneParts(b).map(k => DS_PART_NAME[k].toLowerCase());
    out.push(n === DS_KEYS.length ? "All " + DS_KEYS.length + " design pictures added." : n ? n + " of the " + DS_KEYS.length + " design pictures added." : "No design pictures added yet.");
    if (lost.length) out.push("The " + listAnd(lost) + (lost.length > 1 ? " are" : " is") + " no longer in Drive.");
    out.push(txt(d.screen) ? "Screen style: " + txt(d.screen) + "." : "No screen style picked yet.");
    out.push(txt(d.board) ? "Board style: " + txt(d.board) + "." : "No board style picked yet.");
  } else if (key === "start") {
    out.push(txt(e.startTime) ? "Start time: " + timeShown(e.startTime) + "." : "No start time yet.");
    const t = timesOf(b); if (t && t.end) out.push("Ends " + t.end + ", after " + num(e.hours) + " hour" + (num(e.hours) === 1 ? "" : "s") + ".");
  } else if (key === "venue") {
    out.push(txt(b.venue) ? "Venue: " + [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", ") + "." : "No venue yet.");
  } else if (key === "battery") {
    out.push(noPowerPoint(b) ? "No power point at the venue: bring the power station." : "This package runs without a power point: bring the power station.");
    out.push("Tick it once the power station is charged and packed.");
  }
  if (r.hand) out.push(r.hand === "yes" ? "Ticked by hand." : "Ticked by hand on " + day_(r.hand) + ".");
  else if (!r.auto && key !== "bond" && key !== "deposit") out.push(r.key === "fee" || r.key === "design" || r.key === "start" ? "Not ticked by hand." : "Not ticked yet.");
  return out;
}
/* Where each one is changed: [words, tap, more] */
const WHY_LINK = { deposit: ["Open Money", "ev-money"], fee: ["Open Money", "ev-money"], bond: ["Open Money", "ev-money"], design: ["Open the design", "ds-open"], start: ["Set the start time", "ev-set", " data-what=\"start\""] };      /* the money is on the Money sheet (version 22) */
function openWhy(row, key, keep, said) {
  const b = eventAt(row); if (!b) { hide(); return; }
  if (!keep || !whyFor || whyFor.row !== row || whyFor.key !== key) whyFor = { row, key, hand: null, bond: null, saving: false };
  const x = { b, f: moneyOf(b) }, r = readyOf(x).find(y => y.key === key), link = WHY_LINK[key], knows = !!link, w = whyFor;
  const again = sheetKind === "why", slotSaid = again && $("#said", dlg) ? $("#said", dlg).textContent : "", slotErr = again && $("#err", dlg) ? $("#err", dlg).textContent : "";
  /* Bond paid: the client sheet's bond tick. The others: a tick by hand, always there for the three only Aadil knows, and for
     the four the app knows only while the app can't tell. Either is held until Confirm. */
  let tick = "";
  if (key === "bond") tick = x.f.bond === "none" ? "" : bondTick(b, w.bond == null ? !!(bondState_(b) || {}).was : w.bond, "ev-bond", "ev-bond");
  else if (key !== "deposit" && (r.hand || !r.auto)) { const on = w.hand == null ? !!r.hand : w.hand; tick = "<button class=\"tickf whytick" + (on ? " on" : "") + "\" type=\"button\" data-do=\"ev-hand\" data-fid=\"ev-hand\" aria-pressed=\"" + on + "\"><span class=\"box\" aria-hidden=\"true\">" + CHECK + "</span>" + (knows ? "Ticked by hand" : "Ticked") + "</button>"; }
  show("why", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(r.label.toLowerCase()) + "</h2><p class=\"sub\">" + esc([b.client, x.f.date ? dayOf(x.f.date) : ""].filter(Boolean).join(", ")) + "</p>" +
    "<p class=\"whyst " + (r.done ? "on" : "off") + "\"><span class=\"box\" aria-hidden=\"true\">" + (r.done ? "<span class=\"ck\">" + CHECK + "</span>" : "") + "</span>" + (r.done ? "Ready" : "Not ready yet") + "</p>" +
    "<ul class=\"whyfacts\">" + whyFacts(key, x, r).map(t => "<li>" + esc(t) + "</li>").join("") + "</ul>" +
    (key === "design" ? pickedHtml(b) : "") + (tick ? "<div class=\"whytk\">" + tick + "</div>" : "") +
    (link ? "<button class=\"k k-dark wide mt12\" type=\"button\" data-do=\"" + link[1] + "\" data-row=\"" + row + "\"" + (link[2] || "") + " data-fid=\"ev-link\">" + link[0] + "</button>" : "") +
    sheetFoot("<button class=\"btn big confirm\" type=\"button\" data-do=\"ev-confirm\" data-fid=\"ev-confirm\"" + (w.saving ? " disabled" : "") + ">" + (w.saving ? "Saving…" : "Confirm") + "</button>", said || slotSaid, said ? "" : slotErr));
  dlg.setAttribute("aria-label", r.label);
  if (key === "design") pickedPictures(b, "why");
}
/** What the why sheet holds that differs from the tracker: {hand: the new tick by hand, bond: bondChanges}, or null. */
function whyChanges() {
  const w = whyFor, b = w && eventAt(w.row); if (!b || w.saving) return null;
  const r = readyOf({ b, f: moneyOf(b) }).find(y => y.key === w.key), out = {};
  if (w.hand != null && w.hand !== !!r.hand) out.hand = w.hand;
  const bond = w.key === "bond" && w.bond != null ? bondChanges(b, w.bond) : null;
  if (bond) out.bond = bond;
  return "hand" in out || out.bond ? out : null;
}
SHEETS.why = {
  sync() { if (whyFor) keepFocus(() => openWhy(whyFor.row, whyFor.key, true)); },
  dirty: () => !!whyChanges(),
  reopen() { if (whyFor && eventAt(whyFor.row)) openWhy(whyFor.row, whyFor.key, true); }
};
/** Confirm on the why sheet: the tick by hand (the day it was ticked, or taken away), or the bond, in one save. */
async function confirmWhy() {
  const w = whyFor, b = w && eventAt(w.row); if (!b || w.saving) return;
  const ch = whyChanges(); if (!ch) { closeSheet(); return; }          /* nothing changed: closes, or goes back to the Details sheet it came from */
  const t = TICKS[w.key], row = w.row, key = w.key;
  w.saving = true; SHEETS.why.sync();
  let ok;
  if (ch.bond) {
    const arg = { kind: "booking", row, id: b.id, invoice: b.invoice };
    if (ch.bond.payments.length) { arg.payments = ch.bond.payments; arg.known = knownRows(b.invoice); arg.once = w.once || (w.once = onceId()); }      /* made once, however often it is sent (version 47) */
    if (ch.bond.remove.length) arg.remove = ch.bond.remove;
    ok = !!(await save("saveClient", arg, data => {
      ch.bond.payments.forEach((p, i) => data.payments.push({ row: -(Date.now() + i), date: todayIso(), invoice: b.invoice, client: b.client, amount: p.amount, what: p.what, note: "", removed: "" }));
      ch.bond.remove.forEach(e => { const r = data.payments.find(y => y.row === e.row); if (r) r.removed = todayIso(); });
      recount(data, b.invoice);
    }));
  } else {
    const value = ch.hand ? todayIso() : "";
    ok = await setEventField(row, t[0], t[1], t[2], value, value);
  }
  if (!whyFor || whyFor.row !== row || whyFor.key !== key) return;
  whyFor.saving = false;
  if (ok) { whyFor.hand = null; whyFor.bond = null; whyFor.once = ""; }
  if (sheetKind === "why") openWhy(row, key, true, ok ? "Saved: " + (ch.bond ? ch.bond.words : t[3].toLowerCase() + (ch.hand ? " ticked" : " unticked")) + "." : "");
}

/* ---------- the Details sheet: one client's checklist on its own, from a swiped row or a held calendar day (version 21) ----------
   Each row opens its why sheet; closing that (a swipe down, a tap outside, Escape) comes back here. */
let detailsFor = 0;
function openDetails(row) {
  const b = eventAt(row); if (!b) { hide(); return; }
  detailsFor = row;
  const x = { b, f: moneyOf(b) }, ready = readyOf(x), need = counted(ready), done = need.filter(r => r.done).length;
  const line = [typeShown(b), x.f.date ? dayOf(x.f.date) : "", timesWords(timesOf(b)), txt(b.invoice)].filter(Boolean).map(part => "<span class=\"nw\">" + esc(part) + "</span>").join(", ");
  show("details", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(b.client) + "</h2><p class=\"sub\">" + line + "</p>" +
    "<div class=\"shead dsh\"><h3>Ready?</h3><span class=\"left\">" + done + " of " + need.length + " ready</span></div><div class=\"rrows\">" + ready.map(r => readyRow(r, row, "dt")).join("") + "</div>" +
    "<button class=\"btn big done\" type=\"button\" data-do=\"close\" data-fid=\"dt-done\">Done</button>");
  dlg.setAttribute("aria-label", "Details");
}
SHEETS.details = { sync() { if (detailsFor && eventAt(detailsFor)) keepFocus(() => openDetails(detailsFor)); else hide(); } };

/* ---------- the small sheets: arrive time, start time, who is running it (not designed yet: plain, like the Money sheets) ---------- */
const SETS = {
  arrive: { title: "arrive time", ask: "When do you arrive to set up?", field: "Setup time", name: "setupTime", time: true },
  start: { title: "start time", ask: "When does the event start?", field: "Start time", name: "startTime", time: true },
  who: { title: "who is running it", ask: "Who is running it", field: "Who is running it", name: "runningIt" }
};
const RUNNERS = ["Aadil", "Sara", "Aadil and Sara"];
let setting = null;
function openEventSet(row, what) {
  const b = eventAt(row), s = SETS[what]; if (!b || !s) return;
  const now = txt((b.eventDay || {})[s.name]);
  setting = { row, what };
  show("evset", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + s.title + "</h2><p class=\"sub\">" + esc([b.client, moneyOf(b).date ? dayOf(moneyOf(b).date) : ""].filter(Boolean).join(", ")) + "</p>" +
    "<form id=\"evfrm\" novalidate>" + (s.time ? "" : "<h3 class=\"sh mid\">Usual ones</h3><div class=\"chips\">" + RUNNERS.map(r => "<button class=\"chip\" type=\"button\" data-do=\"ev-runner\" data-value=\"" + r + "\" aria-pressed=\"" + (now === r) + "\">" + r + "</button>").join("") + "</div>") +
    "<div class=\"fld\" style=\"margin-top:14px\"><label for=\"ev-value\">" + s.ask + "</label><input class=\"inp wm-card\" id=\"ev-value\" " + (s.time ? "type=\"time\" value=\"" + clockOf(now) + "\"" : "type=\"text\" autocomplete=\"off\" value=\"" + esc(now) + "\"") + "></div>" +
    "<p class=\"err\" id=\"err\" role=\"alert\"></p><button class=\"btn big save\" type=\"submit\">Save</button></form>" +
    (now ? "<button class=\"btn line cancel\" type=\"button\" data-do=\"ev-clear\">" + (s.time ? "Clear the time" : "Clear the name") + "</button>" : "") +
    "<button class=\"btn line cancel\" type=\"button\" data-do=\"close\">Cancel</button>");
  dlg.setAttribute("aria-label", s.ask);
}
function saveEventSet(value) {
  const s = SETS[setting.what], row = setting.row;
  hide();
  setEventField(row, s.field, "eventDay", s.name, value, s.time && value ? sayClock(value) : value);
}
dlg.addEventListener("submit", e => {
  if (sheetKind !== "evset") return;
  e.preventDefault();
  saveEventSet($("#ev-value").value.trim());
});

/* ---------- taps ---------- */
const openClose = (el, box, open) => { el.setAttribute("aria-expanded", open); box.classList.toggle("open", open); };
Object.assign(TAPS, {
  "ev-open": el => { const row = +el.dataset.row; openClose(el, $("#ev-" + row), S.eopen[row] = !S.eopen[row]); },
  "ev-pack": el => { const row = +el.dataset.row; openClose(el, $("#ep-" + row), S.popen[row] = !S.popen[row]); },
  "ev-why": el => { const from = sheetKind === "details" ? detailsFor : 0; openWhy(+el.dataset.row, el.dataset.key); if (from) sheetReturn = () => openDetails(from); },
  "ev-hand": el => {
    const b = whyFor && eventAt(whyFor.row); if (!b || whyFor.saving) return;
    const r = readyOf({ b, f: moneyOf(b) }).find(y => y.key === whyFor.key), on = el.getAttribute("aria-pressed") !== "true";
    whyFor.hand = on === !!r.hand ? null : on; SHEETS.why.sync();
  },
  "ev-bond": () => {
    const b = whyFor && eventAt(whyFor.row), st = b && bondState_(b); if (!st || st.none || whyFor.saving) return;
    const on = !(whyFor.bond == null ? !!st.was : whyFor.bond);
    whyFor.bond = on === !!st.was ? null : on; SHEETS.why.sync();
  },
  "ev-confirm": () => confirmWhy(),
  "ev-money": el => openMoney(+el.dataset.row),
  "ev-item": el => {
    const row = +el.dataset.row, b = eventAt(row); if (!b) return;
    const item = packingList()[+el.dataset.item], had = packedOf(b), items = packingList().filter(i => i === item ? !had.includes(i) : had.includes(i));
    saveLatest("pack" + row, "setPacking", { row, id: b.id, items }, items,
      () => { const now = eventAt(row); return now ? packedOf(now) : []; },
      list => { const now = eventAt(row); if (now) { now.eventDay = now.eventDay || {}; now.eventDay.packedItems = list.join(", "); now.eventDay.packed = list.length === packingList().length ? "Yes" : ""; } });
  },
  "ev-set": el => openEventSet(+el.dataset.row, el.dataset.what),
  "ev-runner": el => { $("#ev-value").value = el.dataset.value; $$(".chip", dlg).forEach(c => c.setAttribute("aria-pressed", c === el)); },
  "ev-clear": () => saveEventSet("")
});
