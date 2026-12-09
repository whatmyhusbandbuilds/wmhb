"use strict";
/* wmhb app: the Clients screen, the hub: every change for a client starts here. The calendar, the list (a booking's row
   swipes left for Board, Screen and Cancel on a phone; on a laptop they show beside it), the filter, and "Add a booking".
   A client opens their sheet (client.js) from anywhere. */

/* Enquiry dates are typed by clients: "5 December 2026", "January 2027", or nothing. */
function parseLoose(t) {
  t = txt(t).replace(/^[A-Za-z]{3,9},?\s+(?=\d)/, "");
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2] - 1; d = +m[3]; }
  else if ((m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})$/.exec(t))) { d = +m[1]; mo = MO.findIndex(x => x.toLowerCase() === m[2].toLowerCase()); y = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) { d = +m[1]; mo = +m[2] - 1; y = +m[3]; }
  else return null;
  if (mo < 0 || mo > 11 || d < 1) return null;
  const iso = isoOf(y, mo, d), back = new Date(ms(iso));
  return back.getUTCDate() === d && back.getUTCMonth() === mo ? iso : null;
}
function groupOf(type) {
  const t = txt(type).toLowerCase();
  if (/wedding/.test(t)) return "Weddings";
  if (/corporate|brand/.test(t)) return "Corporate";
  if (/market|expo|fair|\bshow\b/.test(t)) return "Markets";
  return "Celebrations";
}

/* ---------- the data ---------- */
/* The filter's three groups. Booked takes in every booking with its deposit in: Deposit received, Booked and Done. */
const STATUS_KEYS = [["booked", "Booked", "Deposit in. Paid, or balance to pay"], ["waiting", "Waiting on deposit", "Invoice sent, deposit not in yet"], ["enquiry", "Enquiry", "New, or waiting on their reply"]];
/* How urgent each stage is, for a day with more than one booking: red over yellow over green, then grey. */
const URGENT = { waiting: 0, deposit: 1, booked: 2, done: 3 };
const TYPE_KEYS = ["Celebrations", "Weddings", "Corporate", "Markets"];
Object.assign(S, { ym: null, yv: null, f: {}, acc: "status", items: [], refunds: [], gb: new Map(), toAnswer: 0, toFollow: 0, toChase: 0 });      /* toFollow: follow-ups due (version 44) */      /* yv: the year the year view shows; null in the month view */
STATUS_KEYS.forEach(k => S.f[k[0]] = true); TYPE_KEYS.forEach(k => S.f[k] = true);
{ const t = todayIso(); S.ym = [+t.slice(0, 4), +t.slice(5, 7) - 1]; }

/** Turns what the tracker sent into the items the calendar and the list show, and counts the menu badges. */
function build(data) {
  const items = [], refunds = [], today = todayIso(); let toChase = 0, toAnswer = 0, toFollow = 0;
  for (const b of data.bookings || []) {
    const name = txt(b.client); if (!name) continue;
    const f = moneyOf(b), date = f.date;
    /* a cancelled booking is off the calendar; it stays at the bottom of the list while its refund is still to send */
    if (f.cancelled) { if (num(b.refund) > 0 && !txt(b.refundSent)) refunds.push({ id: "b" + b.row, name, refund: num(b.refund), ref: b }); continue; }
    /* the stage follows the hire money (moneyOf): waiting (red), deposit received (yellow), booked (green), done (grey) */
    const kind = f.stage, owing = f.owing;
    if (kind === "waiting" || owing > 0) toChase++;
    items.push({ id: "b" + b.row, booking: true, kind, fkey: kind === "waiting" ? "waiting" : "booked", live: !date || date >= today, name, short: calendarName(name), date, dateText: "",
      type: txt(b.type), group: groupOf(b.type), venue: [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", "), contact: "", owing, ref: b });
  }
  for (const q of data.enquiries || []) {
    const name = txt(q.name), st = txt(q.status) || "New"; if (!name || txt(q.what)) continue;        /* anything in "What happened" is closed */
    if (st !== "New" && st !== "Waiting on response") continue;
    if (st === "New") toAnswer++;
    const fu = followOf(q), due = !!(fu && fu.due); if (due) toFollow++;          /* version 44: waiting 3 days or more since they were last reached out to */
    const venue = (/venue:\s*([^\n]+)/i.exec(txt(q.message)) || [])[1] || "";
    items.push({ id: "q" + q.row, booking: false, kind: "enquiry", fkey: "enquiry", live: true, status: st, name, short: calendarName(name), date: parseLoose(q.date), dateText: txt(q.date),
      type: txt(q.type), group: groupOf(q.type), venue: venue.trim(), contact: txt(q.contact), owing: 0, due, ref: q });
  }
  const rank = { booked: 0, done: 0, deposit: 1, waiting: 2, enquiry: 3 };
  items.sort((a, b) => (a.date || "9") < (b.date || "9") ? -1 : (a.date || "9") > (b.date || "9") ? 1 : rank[a.kind] - rank[b.kind]);
  S.gb = guestbooks(items, today);
  S.items = items; S.refunds = refunds; S.toAnswer = toAnswer; S.toFollow = toFollow; S.toChase = toChase;
}
/* ---------- two guestbooks (version 37, Aadil) ----------
   There are two guestbooks, so two bookings on a day are fine, whatever their times. On a day with more than one booking
   (cancelled ones are off the calendar; enquiries hold none), the lower invoice number has guestbook A and the other B.
   Worked out on every read, never stored. A third booking has none ("No guestbook free"). The warnings are for real clashes
   only: three or more bookings on a day, or an enquiry on a day whose guestbooks are both out. */
const GUESTBOOKS = 2, GB_LETTERS = ["A", "B"];
/** The number on an invoice ("INV-0012" is 12), for which guestbook is A; no number sorts last. */
const invNo = b => { const m = /(\d+)\D*$/.exec(txt(b && b.invoice)); return m ? +m[1] : Infinity; };
const byInvoice = (a, b) => (invNo(a.ref) - invNo(b.ref)) || (a.ref.row - b.ref.row);
/**
 * The days with more than one booking: iso -> {books (A first), enq, kind, live}. kind: "two" (both guestbooks out, calm),
 * "over" (more bookings than guestbooks) or "full" (both out and an enquiry on the day). Each booking on such a day gets
 * gb: its letter, or "" when none is free.
 */
function guestbooks(items, today) {
  const days = new Map(), out = new Map();
  items.forEach(i => { if (!i.date) return; const d = days.get(i.date) || { books: [], enq: [] }; (i.booking ? d.books : d.enq).push(i); days.set(i.date, d); });
  days.forEach((d, iso) => {
    if (d.books.length < 2) return;
    d.books.sort(byInvoice).forEach((i, k) => { i.gb = GB_LETTERS[k] || ""; });
    d.kind = d.books.length > GUESTBOOKS ? "over" : d.enq.length ? "full" : "two"; d.live = iso >= today;
    out.set(iso, d);
  });
  return out;
}
/** A day still to come whose guestbooks are short: "over" or "full", or "" (the calm "two" is no warning). */
const gbWarn = iso => { const d = S.gb.get(iso); return d && d.live && d.kind !== "two" ? d.kind : ""; };
/** A booking's guestbook in words, for its card and Event day: only on a day with more than one booking. */
const gbWords = i => !i || i.gb == null ? "" : i.gb ? "Guestbook " + i.gb : "No guestbook free";
const gbSaid = i => i.gb ? "guestbook " + i.gb : "no guestbook free";        /* the same, inside a sentence */
const gbRank = i => i.gb ? GB_LETTERS.indexOf(i.gb) - GB_LETTERS.length : 0;    /* A, then B, before the rest */
const COUNT_WORDS = ["", "One", "Two", "Three", "Four", "Five", "Six"];
const countWord = n => COUNT_WORDS[n] || String(n);
/** The banner for a day with more than one booking (version 37): calm for two, a warning for a real clash. */
const gbNote = (iso, d) => d.kind === "two" ? "Both guestbooks out on " + fmt(iso) + ": " + d.books.map(i => "<b>" + i.gb + "</b> " + esc(plain(i))).join(", ") + "."
  : d.kind === "over" ? "<b>" + countWord(d.books.length) + " on " + fmt(iso) + ",</b> and you have " + countWord(GUESTBOOKS).toLowerCase() + " guestbooks."
  : "<b>Both guestbooks are out on " + fmt(iso) + ".</b> Check before booking " + esc(listAnd(d.enq.map(plain))) + ".";
const match = i => S.f[i.fkey] && S.f[i.group];
const ymKey = () => isoOf(S.ym[0], S.ym[1], 1).slice(0, 7);
const inMonth = i => i.date && i.date.slice(0, 7) === ymKey();
/* on a day whose guestbooks are short, the booking without one and the enquiry are the ones to sort out */
const clashes = i => !!gbWarn(i.date) && (i.booking ? i.gb === "" : true);
const itemOf = id => S.items.find(i => i.id === id);
/** Where a booking or an enquiry is up to, in words. */
const statusWords = i => i.kind === "booked" ? "Booked (paid)" : i.kind === "deposit" ? "Deposit received (" + money(i.owing) + " to pay)" : i.kind === "done" ? "Done" + (i.owing > 0 ? " (" + money(i.owing) + " to pay)" : "")
  : i.kind === "waiting" ? "Waiting on deposit" : i.status === "New" ? "Enquiry: new" : "Enquiry: waiting on response";
function badges(i) {
  const t = statusWords(i);
  const hold = i.booking && i.kind === "waiting" && heldOf(i.ref);            /* version 49: the day the date is held until */
  return "<span class=\"badge " + i.kind + "\">" + esc(t) + "</span>" + (hold ? "<span class=\"badge " + (hold.ended ? "ended" : "held") + "\">" + esc(hold.words) + "</span>" : "") + (clashes(i) ? "<span class=\"badge clashb\">" + (i.booking ? "No guestbook free" : "Both guestbooks out") + "</span>" : "");
}
/* In a sentence a name loses any note in brackets: "Jess (example)" reads as "Jess". */
const plain = i => withoutBrackets(i.name);
const said = i => plain(i) + (i.kind === "booked" || i.kind === "done" ? " is booked" : i.kind === "deposit" ? " has paid the deposit" : i.kind === "waiting" ? " is waiting on deposit" : " has enquired");
const word = i => i.kind === "booked" ? "booked" : i.kind === "deposit" ? "deposit received" : i.kind === "done" ? "done" : i.kind === "waiting" ? "waiting on deposit" : "enquiry";

/* ---------- the screen ---------- */
SCREENS.clients = {
  /* no Add a booking button in the top bar (version 23): bookings are added from an empty day on the calendar (card.js) */
  html() {
    /* no Filters row above the calendar on the phone (version 26): a quiet Filter button in the calendar's header instead */
    return "<div class=\"cols\" data-screen=\"clients\"><div class=\"panel wm-card lp\" id=\"panel\" aria-label=\"Filter the calendar\"></div>" +
      "<div class=\"cal\"><div id=\"clashes\"></div>" +
      "<div class=\"caltile\"><div class=\"mbar\"><button type=\"button\" class=\"mlabel\" id=\"mlabel\" data-do=\"mlabel\" data-fid=\"mlabel\" aria-live=\"polite\"></button>" +
      "<div class=\"mpair\"><button type=\"button\" data-do=\"month\" data-by=\"-1\" data-fid=\"prev\" aria-label=\"Previous month\">" + TURN_L + "</button><button type=\"button\" data-do=\"month\" data-by=\"1\" data-fid=\"next\" aria-label=\"Next month\">" + TURN_R + "</button></div>" +
      "<button type=\"button\" class=\"mcounts\" id=\"mcounts\" data-do=\"mkey\" data-fid=\"mcounts\" aria-expanded=\"false\" aria-controls=\"mkey\"></button>" +
      "<button type=\"button\" class=\"mfilt ph\" id=\"mfilt\" data-do=\"filter-open\" data-fid=\"mfilt\" aria-haspopup=\"dialog\" aria-label=\"Filter the calendar\"><svg aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\"><path d=\"M4 6h16M7 12h10M10 18h4\"/></svg><span>Filter</span></button></div>" +
      "<div class=\"mkey\" id=\"mkey\" hidden><span><i class=\"dot\" aria-hidden=\"true\"></i>Booked</span><span><i class=\"dot deposit\" aria-hidden=\"true\"></i>Deposit received</span><span><i class=\"dot waiting\" aria-hidden=\"true\"></i>Waiting on deposit</span><span><i class=\"keyq\" aria-hidden=\"true\"></i>Enquiry</span><span><i class=\"dot done\" aria-hidden=\"true\"></i>Done</span><span><i class=\"bang\" aria-hidden=\"true\">!</i>Clash</span></div>" +
      /* when a filter is on (phone): what it shows, and Reset, between the header and the days */
      "<div class=\"fline ph\" id=\"fline\" hidden><span id=\"fsum\"></span><button type=\"button\" class=\"flreset\" data-do=\"fline-reset\" data-fid=\"fline-reset\">Reset</button></div>" +
      "<div class=\"calwrap\"><div class=\"grid dows\" aria-hidden=\"true\">" + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => "<div class=\"dow\">" + d + "</div>").join("") + "</div>" +
      "<div class=\"czoom\"><div class=\"ccube\"><div class=\"cface c0\"><div class=\"grid\" id=\"grid\"></div><i class=\"cshade\"></i></div><div class=\"cface c1\" aria-hidden=\"true\" inert><div class=\"grid\" id=\"gridnext\"></div><i class=\"cshade\"></i></div></div></div></div></div></div>" +
      "<div class=\"list\" id=\"list\"></div></div>";
  },
  fill(first) { drawFilter(); drawCal(); drawList(); if (first) swipeHint(); }
};

/* ---------- filter: a panel on a laptop, a sheet on the phone ---------- */
const offStatus = () => STATUS_KEYS.filter(k => !S.f[k[0]]), offType = () => TYPE_KEYS.filter(k => !S.f[k]);
function filterSummary() {
  const offS = offStatus(), offT = offType(), parts = [];
  if (offS.length) parts.push("Bookings: " + (STATUS_KEYS.filter(k => S.f[k[0]]).map(k => k[1]).join(", ") || "none"));
  if (offT.length) parts.push("Event type: " + (TYPE_KEYS.filter(k => S.f[k]).join(", ") || "none"));
  return parts.length ? parts.join("; ") : "Showing everything";
}
function tickHtml(k, label, desc, dot) {
  return "<button class=\"tick\" type=\"button\" data-do=\"tick\" data-tick=\"" + k + "\" data-fid=\"t-" + k + "\" aria-pressed=\"" + S.f[k] + "\"><span class=\"box\" aria-hidden=\"true\">" + CHECK + "</span>" + (dot ? "<i class=\"dot " + (k === "booked" ? "" : k) + "\" aria-hidden=\"true\"></i>" : "") +
    "<span class=\"tl\"><span>" + label + "</span>" + (desc ? "<span>" + desc + "</span>" : "") + "</span><span class=\"n\">" + S.items.filter(i => i.fkey === k || i.group === k).length + "</span></button>";
}
const ticksS = () => STATUS_KEYS.map(k => tickHtml(k[0], k[1], k[2], true)).join(""), ticksT = () => TYPE_KEYS.map(k => tickHtml(k, k, "", false)).join("");
const filterHead = "<div class=\"f-head\"><h2 id=\"dlg-title\">filter</h2><button class=\"linkbtn\" type=\"button\" data-do=\"filter-reset\" data-fid=\"reset\">Reset</button></div>";
function drawFilter() {
  const on = offStatus().length + offType().length > 0, sum = filterSummary();
  /* the phone's Filter button turns into a white "Filter on", and the line under the header says what is showing (version 26) */
  const fb = $("#mfilt"); if (fb) { fb.classList.toggle("on", on); $("span", fb).textContent = on ? "Filter on" : "Filter"; fb.setAttribute("aria-label", on ? "Filter the calendar, on: " + sum : "Filter the calendar"); if ($("#mlabel .mlt")) fitTitle(); }      /* "Filter on" is wider: the month's name fits again */
  const fl = $("#fline"); if (fl) { fl.hidden = !on; $("#fsum").textContent = sum; }
  const panel = $("#panel");
  if (!panel || phone()) return;
  if (!panel.firstChild) panel.innerHTML = filterHead.replace(" id=\"dlg-title\"", "") + "<h3 class=\"fh\">Bookings</h3>" + ticksS() + "<h3 class=\"fh\">Event type</h3>" + ticksT() + "<p class=\"fnote\"></p>";
  syncTicks(panel); $(".fnote", panel).textContent = sum;
}
/* Brings ticks that are already on screen up to date, so a tick can ease in and out. */
function syncTicks(root) {
  $$("[data-tick]", root).forEach(b => { b.setAttribute("aria-pressed", S.f[b.dataset.tick]); $(".n", b).textContent = S.items.filter(i => i.fkey === b.dataset.tick || i.group === b.dataset.tick).length; });
}
function showLabel() { const n = S.items.filter(match).length; return "Show " + n + " booking" + (n === 1 ? "" : "s") + " and enquiries"; }
const hiding = off => off.length ? "Hiding " + off.join(", ") : "All showing";
function openFilter() {
  const group = (id, title, off, mini, rows) => "<div class=\"acc\"><button class=\"acch\" type=\"button\" data-do=\"acc\" data-acc=\"" + id + "\" aria-expanded=\"" + (S.acc === id) + "\"><span class=\"t\"><span>" + title + "</span><span id=\"hid-" + id + "\">" + esc(hiding(off)) + "</span></span><span class=\"mini\">" + mini + "</span>" + PLUS + "</button>" +
    "<div class=\"coll" + (S.acc === id ? " open" : "") + "\" id=\"coll-" + id + "\"><div><div class=\"accb\">" + rows + "</div></div></div></div>";
  show("filter", filterHead + "<div class=\"accs\">" +
    group("status", "Bookings", offStatus().map(k => k[1]), "<i class=\"dot\" aria-hidden=\"true\"></i><i class=\"dot waiting\" aria-hidden=\"true\"></i><i class=\"dot enquiry\" aria-hidden=\"true\"></i>", ticksS()) +
    group("type", "Event type", offType(), "", ticksT()) + "</div>" +
    "<button class=\"btn big\" type=\"button\" data-do=\"close\" id=\"fshow\">" + showLabel() + "</button>", "filter");
  dlg.setAttribute("aria-label", "Filter the calendar");
}
/* While the filter sheet is open, a tick changes what is already there, so the tick and the opening sections can move. */
SHEETS.filter = {
  closed() { const b = $("#mfilt"); if (b && phone()) focusQuietly(b); },          /* back to the Filter button (version 26) */
  sync() {
    syncTicks(dlg);
    $$("[data-acc]", dlg).forEach(b => { const open = S.acc === b.dataset.acc; b.setAttribute("aria-expanded", open); $("#coll-" + b.dataset.acc).classList.toggle("open", open); });
    $("#hid-status").textContent = hiding(offStatus().map(k => k[1])); $("#hid-type").textContent = hiding(offType());
    $("#fshow").textContent = showLabel();
  }
};
function filterChanged() { keepFocus(() => { drawFilter(); drawCal(); drawList(); }); if (sheetKind === "filter") SHEETS.filter.sync(); }

/* ---------- calendar ---------- */
/* The marks on a booking's tile (version 22, Aadil's picks A and B).
   Deposit received: the tile stays dark and yellow fills it from the bottom: a third once the deposit is in, then the rest in
   proportion to what is paid between the deposit and the total; two small white notches at a third mark the deposit. When it
   is all paid the tile is green (Booked). Booked: a small white shield in the top corner, filled with a tick once the bond is
   held, an outline while it is still to pay; none for a package with no bond. Done (grey) has neither. */
const SHIELD = on => "<svg width=\"15\" height=\"17\" viewBox=\"0 0 24 26\" aria-hidden=\"true\"><path d=\"M12 2l8 3v7c0 5.5-3.6 9.6-8 11-4.4-1.4-8-5.5-8-11V5l8-3z\" fill=\"" + (on ? "#FFFFFF" : "none") + "\" stroke=\"#fff\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/>" +
  (on ? "<path d=\"M8 12.5l3 3 5-6\" fill=\"none\" stroke=\"#2B7B4F\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" : "") + "</svg>";
/** How full a Deposit received tile is: 1/3 + 2/3 x (received - deposit) / (total - deposit), from a third to all of it. */
function depositFill(f) { const dep = f.deposit || 0, part = f.total > dep ? (f.received - dep) / (f.total - dep) : 0; return Math.max(1 / 3, Math.min(1, 1 / 3 + 2 / 3 * part)); }
/* Late money (version 23, Aadil's D). A booking is late when its next payment is past the due date the Money tab shows for
   it ("Next: Deposit … due …", "Next: Balance … due …"), so the two always agree: the final payment by the date in the tracker's
   Next step or by the package's own due time before the event (Prices). Version 49: a deposit has no due day, only the day its
   date is held until, and a hold that has ended is never late (heldOf); only close in, when everything is due together 48 hours
   after the booking email went, can a deposit be late. Booked and Done owe
   nothing, so they are never late. An enquiry is urgent when its event is so close that its payment would already be due if
   it booked today: within the shortest due time of the packages for its kind of event (of all packages if its kind isn't
   known). */
/** {days, what} when a booking's money is late, or null. */
function lateOf(b) {
  const f = moneyOf(b), today = todayIso();
  if (f.cancelled || (f.stage !== "waiting" && f.stage !== "deposit") || !f.next || !f.next.due || f.next.due >= today) return null;
  return { days: Math.round((ms(today) - ms(f.next.due)) / DAY), what: f.stage === "waiting" ? "Deposit" : "Final payment" };
}
/**
 * Version 49 (Aadil, 10 Dec): a booking waiting on its deposit while its date is held ("Date held until Thu 17 Dec"), or once
 * the hold has ended ("Hold ended Thu 17 Dec. Check in with them.", amber, never late: it stays Waiting on deposit). Null when
 * there is no hold to tell (close in, the deposit is due on a day; or the tracker has no hold days).
 */
function heldOf(b) {
  const f = moneyOf(b), n = f.next;
  if (f.cancelled || f.stage !== "waiting" || !n || !n.held || n.due) return null;
  const day = heldDay(n.held);
  return n.ended ? { ended: true, day: n.held, short: "Hold ended " + day, words: "Hold ended " + day + ". Check in with them." } : { ended: false, day: n.held, short: "Date held until " + day, words: "Date held until " + day };
}
/** "Thu 17 Dec", with the year when it isn't this year. */
const heldDay = iso => fmt(iso) + (dParts(iso).y !== +todayIso().slice(0, 4) ? " " + dParts(iso).y : "");
/** The day an enquiry's full payment would be due if it booked: its event date less the shortest "Balance due (days before)"
    of the packages for its kind of event (all packages if its kind isn't known). Null with no date or no due time. */
function enquiryDue(q) {
  const date = parseLoose(q.date); if (!date) return null;
  const all = Object.values((S.T || readTerms(S.data)).packages).filter(p => p.dueDays != null), kind = kindOfType(q.type);
  const pool = kind && all.some(p => kindOfPackage(p) === kind) ? all.filter(p => kindOfPackage(p) === kind) : all;
  return pool.length ? addDays(date, -Math.min.apply(null, pool.map(p => p.dueDays))) : null;
}
function urgentEnquiry(q) {
  const date = parseLoose(q.date), today = todayIso(); if (!date || date < today) return false;
  const due = enquiryDue(q); return !!due && due <= today;
}
/** The day's late tag: the latest booking on it, or an urgent enquiry ("now"). */
function dayLate(its) {
  const late = its.filter(i => i.booking).map(i => lateOf(i.ref)).filter(Boolean).sort((a, b) => b.days - a.days)[0];
  return late || (its.some(i => !i.booking && urgentEnquiry(i.ref)) ? { now: true } : null);
}
/**
 * The marks on a tile: the deposit's fill (clipped to the tile), the bond's shield (always top right), the clash mark
 * (always top left, version 23: they no longer swap) and the late tag (top right, over the edge; booked days are never late,
 * so it never meets the shield).
 */
function tileDeco(its, bk, clash) {      /* clash: "over" or "full" (version 37: guestbooks short), or nothing */
  const P = phone(), f = bk ? moneyOf(bk.ref) : null, late = dayLate(its);
  let h = "";
  if (bk && bk.kind === "deposit") h += "<span class=\"dclip\" aria-hidden=\"true\"><span class=\"dfill\" style=\"height:" + (depositFill(f) * 100).toFixed(1) + "%\"></span><span class=\"dnotch l\"></span><span class=\"dnotch r\"></span></span>";
  if (bk && bk.kind === "booked" && f.bond !== "none") {
    const on = f.bond === "held" || f.bond === "back";
    h += "<span class=\"bshield" + (on ? " on" : "") + "\" role=\"img\" aria-label=\"" + (on ? "Bond paid" : "Bond still to pay") + "\">" + SHIELD(on) + "</span>";
  }
  /* version 44: a past event whose bond came in and hasn't gone back yet (not one never paid, not a package with no bond) */
  if (bk && f && f.past && !f.cancelled && f.bond === "held") h += "<span class=\"bret\" role=\"img\" aria-label=\"bond to return\">!</span>";
  if (late) h += "<span class=\"ltag\" role=\"img\" aria-label=\"" + (late.now ? "An enquiry so close its payment would already be due" : late.what + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late") + "\">" +
    (late.now ? (P ? "now" : "pay now") : late.days + "d" + (P ? "" : " late")) + "</span>";
  if (clash) h += "<span class=\"bang\" role=\"img\" aria-label=\"" + (clash === "over" ? "More bookings than guestbooks" : "Both guestbooks are out") + "\">!</span>";
  return h;
}
/* the month's name (or the year's) is a button: it switches between the month and the year view (version 22) */
/* the calendar's title (Aadil's layout A, version 23): the month large on the left with its year lighter beside it and a small
   chevron (turned up in the year view), the month's counts under it, and one metal button on the right split into ‹ and › */
const CHEV = "<svg class=\"mchev\" aria-hidden=\"true\" width=\"13\" height=\"13\" viewBox=\"0 0 24 24\"><path d=\"M6 9l6 6 6-6\"/></svg>";
const turnIcon = d => "<svg class=\"mtch\" aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\"><path d=\"" + d + "\"/></svg>";
const TURN_L = turnIcon("M15 5l-7 7 7 7"), TURN_R = turnIcon("M9 5l7 7-7 7");
/** A long month on a narrow phone ("September 2026" at 340 or 375 px) would run under the ‹ › button: the title gets just
    small enough to fit, 30 px otherwise. */
/**
 * The month's name fits beside what is right of it: the ‹ › on a laptop, Filter on a phone (version 27, where the arrows
 * were). It shrinks down to 24 px with its year in full; past that the year takes its short form ("’26") and it shrinks a
 * little more if it must, so September fits beside "Filter on" on a 320 px phone. Its spoken name keeps the full year.
 */
function fitTitle() {
  const lab = $("#mlabel"), bar = lab && lab.closest(".mbar"); if (!bar) return;
  const side = [$(".mpair", bar), $("#mfilt", bar)].find(e => e && e.offsetWidth > 0); if (!side) return;
  const yr = $(".mly", lab); lab.style.fontSize = ""; if (yr && yr.dataset.full) yr.textContent = yr.dataset.full;
  const room = bar.clientWidth - side.offsetWidth - 10 + 6, size = () => Math.floor(30 * room / lab.offsetWidth);
  if (lab.offsetWidth <= room) return;
  if (size() >= 24 || !yr) { lab.style.fontSize = Math.max(18, size()) + "px"; return; }
  yr.dataset.full = yr.dataset.full || yr.textContent; yr.textContent = "’" + yr.dataset.full.slice(-2);
  if (lab.offsetWidth > room) lab.style.fontSize = Math.max(18, size()) + "px";
}
addEventListener("resize", () => { if ($("#mlabel")) fitTitle(); });
/** big = "December" (or the year in the year view), small = its year beside it, lighter (none in the year view). */
function calHead(big, small, action, unit) {
  const words = big + (small ? " " + small : ""), lab = $("#mlabel");
  lab.innerHTML = "<span class=\"mlt\">" + esc(big) + (small ? "<i class=\"mly\">" + esc(small) + "</i>" : "") + "</span>" + CHEV; lab.setAttribute("aria-label", words + ". " + action);
  fitTitle();
  $$(".mbar [data-do=month]").forEach(b => b.setAttribute("aria-label", (+b.dataset.by < 0 ? "Previous " : "Next ") + unit));
  $(".caltile").classList.toggle("yv", unit === "year");
}
/** An empty day that flips into its small card (version 23): from today on, in the month shown, with nobody on it at all
    (a day whose clients are only hidden by the filters is not empty). */
const freeDay = (iso, out) => !out && iso >= todayIso() && !S.items.some(i => i.date === iso);
function drawCal() {
  if (!$("#grid")) return;
  if (cube) cubeClear();                         /* drawn again mid-turn (fresh data): the turn stops where the title is */
  if (S.yv != null) { drawYear(); return; }
  calHeadNow(); $("#grid").classList.remove("yv");
  $("#grid").innerHTML = monthGrid(S.ym[0], S.ym[1]);
  if (typeof fc !== "undefined" && fc) cardRedrawn();          /* a card is out: its day stays empty */
  /* a day still to come with more than one booking (version 37): calm for two, with a plain "2"; a warning for a real clash */
  $("#clashes").innerHTML = [...S.gb].filter(e => e[1].live && e[0].slice(0, 7) === ymKey()).sort().map(([iso, d]) => {
    const q = d.enq[0], calm = d.kind === "two";
    return "<div class=\"clash wm-card" + (calm ? " gbcalm" : "") + "\"><span class=\"bang\" aria-hidden=\"true\">" + (calm ? GUESTBOOKS : "!") + "</span><span class=\"t\">" + gbNote(iso, d) + "</span>" + (q ? "<button class=\"cardbtn wm-card\" type=\"button\" data-do=\"item\" data-item=\"" + q.id + "\" data-fid=\"x-" + iso + "\" aria-haspopup=\"dialog\">Open</button>" : "") + "</div>";
  }).join("");
}
const ADD_PLUS = "<svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 5v14M5 12h14\"/></svg>";
/** A guestbook day's label (version 37): "Sat 13 Mar: Stacey, guestbook A, booked; Mia, guestbook B, waiting on deposit." */
const gbLabel = (iso, its) => fmt(iso) + ": " + its.slice().sort((a, b) => gbRank(a) - gbRank(b) || (a.booking ? 0 : 1) - (b.booking ? 0 : 1))
  .map(i => plain(i) + ", " + (i.booking ? gbSaid(i) + ", " : "") + word(i)).join("; ") + ".";
/** One month's days on the calendar, as HTML: what drawCal shows, and the face a turn brings in. */
function monthGrid(y, m) {
  const P = phone(), today = todayIso(), first = new Date(Date.UTC(y, m, 1)), lead = (first.getUTCDay() + 6) % 7, key = isoOf(y, m, 1).slice(0, 7);
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), cells = Math.ceil((lead + days) / 7) * 7, start = addDays(isoOf(y, m, 1), -lead);
  const byDay = new Map();                       /* one pass over the items, instead of one per day cell */
  S.items.forEach(i => { if (i.date && i.date.slice(0, 7) === key && match(i)) byDay.set(i.date, (byDay.get(i.date) || []).concat(i)); });
  let h = "";
  for (let c = 0; c < cells; c++) {
    const iso = addDays(start, c), p = dParts(iso), out = p.m !== m;
    const its = (!out && byDay.get(iso)) || [], clash = !out && gbWarn(iso);
    /* the whole tile takes the colour of its booking, the most urgent one if there are more; a day with only enquiries keeps the dashed look */
    const bk = its.filter(i => i.booking).sort((a, b) => URGENT[a.kind] - URGENT[b.kind])[0], tone = bk ? " st-" + bk.kind : its.length ? " st-enquiry" + (its.some(i => i.due) ? " fu" : "") : "";      /* fu: a follow-up is due (version 44), its circle red */
    /* two bookings or more (version 37): the plain day, the date, and a chip for each guestbook in its booking's colour */
    const gbs = its.filter(i => i.booking && i.gb).sort((a, b) => a.gb < b.gb ? -1 : 1), gbDay = gbs.length > 1;
    const cls = (out ? " out" : "") + (iso === today ? " today" : "") + (!out && iso < today ? " past" : "") + (gbDay ? " gbday" : tone);      /* days already gone are dulled, with whatever is on them */
    const deco = out ? "" : tileDeco(its, gbDay ? null : bk, clash);
    if (P) {
      const first = bk || its[0];
      const inner = "<span class=\"num\">" + p.d + "</span>" + (gbDay ? "<span class=\"gbs\" aria-hidden=\"true\">" + gbs.map(i => "<i class=\"gbc " + i.kind + "\">" + i.gb + "</i>").join("") + "</span>"
        : "<span class=\"nm\">" + (its.length ? esc(first.short) + (its.length > 1 ? " +" + (its.length - 1) : "") : "") + "</span>");
      const bang = "";                                     /* the clash mark is one of the tile's marks now (tileDeco) */
      /* more than one thing on a day: a tap asks which client first (version 22) */
      if (its.length > 1) h += "<div class=\"pc wm-cell" + cls + "\" data-iso=\"" + iso + "\">" + deco + "<button type=\"button\" class=\"pcb\" data-do=\"day\" data-day=\"" + iso + "\" data-fid=\"c-" + iso + "\" aria-haspopup=\"true\" aria-label=\"" + (gbDay ? esc(gbLabel(iso, its)) : its.length + " things on " + fmt(iso) + ": " + esc(its.map(i => i.name + ", " + word(i)).join("; "))) + "\">" + inner + "</button>" + bang + "</div>";
      else h += "<div class=\"pc wm-cell" + cls + "\"" + (out ? "" : " data-iso=\"" + iso + "\"") + ">" + deco + (its.length ? "<button type=\"button\" class=\"pcb\" data-do=\"item\" data-item=\"" + its[0].id + "\" data-fid=\"c-" + iso + "\" aria-haspopup=\"dialog\" aria-label=\"Open " + esc(its[0].name) + ", " + word(its[0]) + ", " + fmt(iso) + "\">" + inner + "</button>"
        : freeDay(iso, out) ? "<button type=\"button\" class=\"pcb\" data-do=\"empty\" data-fid=\"c-" + iso + "\" aria-haspopup=\"dialog\" aria-label=\"" + fmt(iso) + ", nothing booked. Add a booking\">" + inner + "</button>" : inner) + bang + "</div>";      /* anyone on the day opens their sheet: booked, waiting or an enquiry */
    } else {
      /* a day with someone on it takes another (version 28): a small + in its corner, on hover and on keyboard focus */
      const plus = its.length && !out && iso >= today ? "<button type=\"button\" class=\"lcadd\" data-do=\"add-day\" data-fid=\"add-" + iso + "\" aria-haspopup=\"dialog\" aria-label=\"Add another booking or enquiry on " + fmt(iso) + "\">" + ADD_PLUS + "</button>" : "";
      h += "<div class=\"lc" + cls + (its.length ? " has" : "") + "\"" + (out ? "" : " data-iso=\"" + iso + "\"") + ">" + deco + "<div class=\"dn\">" + p.d + "</div>" +
        (!its.length && freeDay(iso, out) ? "<button type=\"button\" class=\"lce\" data-do=\"empty\" data-fid=\"c-" + iso + "\" aria-haspopup=\"dialog\" aria-label=\"" + fmt(iso) + ", nothing booked. Add a booking\"></button>" : "") + its.slice().sort((a, b) => (a.booking ? URGENT[a.kind] : 9) - (b.booking ? URGENT[b.kind] : 9)).map(i =>
        "<button type=\"button\" class=\"pill " + i.kind + (i.due ? " fu" : "") + (i.booking && its.filter(o => o.booking).length > 1 ? " multi" : "") + "\" data-do=\"item\" data-item=\"" + i.id + "\" data-fid=\"c-" + i.id + "\" aria-haspopup=\"dialog\" aria-label=\"Open " + esc(i.name) + (gbDay && i.booking ? ", " + gbSaid(i) : "") + ", " + word(i) + ", " + fmt(iso) + "\">" + (gbDay && i.gb ? "<b class=\"gbl\" aria-hidden=\"true\">" + i.gb + "</b>" : "") + esc(i.short) + "</button>").join("") + plus + "</div>";      /* the + after the names, so Tab reaches it after them */
    }
  }
  return h;
}
/** The title and the counts of what the calendar shows now: a month, or in the year view a year. */
function calHeadNow() {
  if (S.yv != null) { calHead(String(S.yv), "", "Back to " + MONTHS[S.ym[1]] + " " + S.ym[0], "year"); $("#mcounts").hidden = true; showKey(false); return; }
  calHead(MONTHS[S.ym[1]], String(S.ym[0]), "Show the year", "month"); $("#mcounts").hidden = false; drawCounts();
}

/* ---------- the year view: twelve month tiles (version 22; Aadil's layout 2 since version 23) ----------
   Tapping the month's name shows its year. Each month shows its short name, its counts in small squares of their status
   colours, and its income large at the bottom. A month that is over shows only how many events were done; this month and
   the months ahead show enquiries, waiting on deposit, deposit in, booked and done, where there are any. Income is the hire
   money on the tracker's Payments tab dated in that month, not removed: no bonds, nothing still owed or expected, no costs
   taken off. It counts by the day the money came in, like a bank statement (a deposit paid on 4 Nov for a December event
   counts in November), so this month shows its income so far and months ahead have none yet. A month with nothing is dim.
   Tapping a month opens it; tapping the year goes back to the month that was showing. < and > change the year. */
/** The hire money that came in during one month ("2026-11"). */
const incomeIn = key => sum(kept(S.data.payments).filter(p => p.what === "Hire" && txt(p.date).slice(0, 7) === key));
/** The year tile's squares, in Aadil's order: [kind, one, many]. */
const YEAR_SQ = [["enquiry", "enquiry", "enquiries"], ["waiting", "waiting on deposit", "waiting on deposit"], ["deposit", "deposit in", "deposit in"], ["booked", "booked", "booked"], ["done", "done", "done"]];
function yearTile(Y, m, today) {
  const key = isoOf(Y, m, 1).slice(0, 7), income = incomeIn(key), over = key < today.slice(0, 7);
  const on = S.items.filter(i => i.date && i.date.slice(0, 7) === key && match(i));
  const sq = YEAR_SQ.filter(k => !over || k[0] === "done").map(k => [k, on.filter(i => i.kind === k[0]).length]).filter(x => x[1] > 0);
  const said = sq.map(x => x[1] + " " + (x[1] === 1 ? x[0][1] : x[0][2])).concat(income > 0 ? [money(income) + " income"] : []);
  return "<button type=\"button\" class=\"ymt" + (sq.length || income > 0 ? "" : " dim") + (key === today.slice(0, 7) ? " now" : "") + "\" data-do=\"ymonth\" data-m=\"" + m + "\" data-fid=\"ym-" + m + "\" aria-label=\"" +
    esc(MONTHS[m] + " " + Y + ": " + (said.length ? said.join(", ") : "nothing") + ". Open " + MONTHS[m]) + "\">" +
    "<span class=\"ymn\">" + MONTHS[m].slice(0, 3) + "</span>" +
    (sq.length ? "<span class=\"ysq\" aria-hidden=\"true\">" + sq.map(x => "<b class=\"ys-" + x[0][0] + "\">" + x[1] + "</b>").join("") + "</span>" : "") +
    (income > 0 ? "<span class=\"yinc\" aria-hidden=\"true\">" + esc(money(income)) + "</span>" : "") + "</button>";
}
function drawYear() {
  calHeadNow();
  const g = $("#grid"); g.classList.add("yv"); g.innerHTML = yearGrid(S.yv);
}
const yearGrid = Y => { const today = todayIso(); return MONTHS.map((x, m) => yearTile(Y, m, today)).join(""); };
/** One month (or in the year view one year) on: < and >, and a swipe across. */
function shiftCal(by) {
  if (S.yv != null) S.yv += by;
  else { const n = S.ym[0] * 12 + S.ym[1] + by; S.ym = [Math.floor(n / 12), n % 12]; }
  closeHold(true);
  keepFocus(() => { drawCal(); if (S.yv == null) drawList(); });
}

/* ---------- turning the months like a cube (Aadil's "Step back", version 23; a sideways slide in version 22) ----------
   Only the days turn, as the side of a box: the month showing, and the next one at 90° to it on the outside. As it turns, the
   box steps back and comes forward again (scale 1 − 0.16 × sin(π × progress)), the face turning away darkens and the one
   coming in lightens, and the month's name and counts change once it passes halfway. The title and the weekdays stay put.
   It follows the finger (the grid's width is 110°): let go past 45°, or with a flick, and it finishes; otherwise it springs
   back. Only a clearly sideways drag counts (10 px, and more sideways than up or down), so the page still scrolls and a tap
   still opens a day. A new touch while it turns takes it where it is. < and > turn it in 620 ms. The box is as tall as the
   taller of the two months. The year view turns its years the same way. With Reduce Motion it crossfades instead. */
let cube = null, cubeSw = null, calDragged = -1e9, cubeEases = null;
const cubeEase = () => cubeEases || (cubeEases = { eio: cardEase(.65, 0, .35, 1), eo: cardEase(.22, .9, .24, 1) });
function cubeBox() {
  const w = $(".caltile .calwrap"); if (!w || !$(".czoom", w)) return null;
  return { w, zoom: $(".czoom", w), box: $(".ccube", w), f0: $(".c0", w), f1: $(".c1", w), s0: $(".c0 .cshade", w), s1: $(".c1 .cshade", w), next: $("#gridnext") };
}
/** Shows the title and counts of a place on the calendar: { ym: [year, month] } or { yv: year }. */
function calGoTo(t) { if (t.yv != null) S.yv = t.yv; else S.ym = t.ym.slice(); calHeadNow(); }
/** Sets up the box for a turn by d (1 = on, −1 = back), the face coming in drawn on its side. */
function cubeStart(d) {
  const b = cubeBox(); if (!b) return false;
  if (cube && cube.past) calGoTo(cube.from);                 /* it was turning the other way, past halfway: its title goes back */
  const from = cube ? cube.from : S.yv != null ? { yv: S.yv } : { ym: S.ym.slice() };
  const n = from.ym ? from.ym[0] * 12 + from.ym[1] + d : 0, to = from.yv != null ? { yv: from.yv + d } : { ym: [Math.floor(n / 12), n % 12] };
  if (cube) cancelAnimationFrame(cube.raf);
  b.next.className = "grid" + (to.yv != null ? " yv" : "");
  b.next.innerHTML = to.yv != null ? yearGrid(to.yv) : monthGrid(to.ym[0], to.ym[1]);
  b.w.classList.add("turning");
  const W = b.w.clientWidth, h0 = $("#grid").offsetHeight, h1 = b.next.offsetHeight, H = Math.max(h0, h1);
  b.zoom.style.height = H + "px"; b.s0.style.height = h0 + "px"; b.s1.style.height = h1 + "px";
  b.w.style.perspective = Math.round(W * 3) + "px"; b.w.style.perspectiveOrigin = "50% " + Math.round(b.zoom.offsetTop + H / 2) + "px";
  cube = { d, from, to, W, ang: 0, past: false, raf: 0, goal: null, b, fade: reduced() };
  cubePlace();
  return true;
}
/** Puts the box where cube.ang says (0 to 90°, a little past while a finger pulls it). */
function cubePlace() {
  const c = cube, b = c.b, half = c.W / 2, p = Math.min(1.2, c.ang / 90), q = Math.min(1, p);
  if (c.fade) { b.f0.style.opacity = (1 - q).toFixed(3); b.f1.style.opacity = q.toFixed(3); }
  else {
    b.f0.style.transform = "translateZ(" + half + "px)";
    b.f1.style.transform = "rotateY(" + 90 * c.d + "deg) translateZ(" + half + "px)";
    b.box.style.transform = "translateZ(" + -half + "px) rotateY(" + (-c.ang * c.d).toFixed(2) + "deg)";
    b.zoom.style.transform = "scale(" + (1 - .16 * Math.sin(q * Math.PI)).toFixed(4) + ")";
    b.s0.style.opacity = (q * .55).toFixed(3); b.s1.style.opacity = (Math.max(0, 1 - p) * .55).toFixed(3);
  }
  const past = c.ang >= 45;
  if (past !== c.past) { c.past = past; calGoTo(past ? c.to : c.from); }       /* the name and counts change halfway round */
}
function cubeTween(to, msecs, ease, done) {
  const c = cube; cancelAnimationFrame(c.raf); c.goal = to;
  const from = c.ang, t0 = performance.now();
  const step = now => {
    if (cube !== c) return;
    const t = Math.min(1, (now - t0) / msecs); c.ang = from + (to - from) * ease(t); cubePlace();
    if (t < 1) c.raf = requestAnimationFrame(step); else { c.raf = 0; done(); }
  };
  c.raf = requestAnimationFrame(step);
}
/** Takes the box away: the grid is flat again, the side face empty. */
function cubeClear() {
  const c = cube; if (!c) return;
  cube = null; cancelAnimationFrame(c.raf);
  const b = c.b; b.w.classList.remove("turning"); b.w.style.perspective = ""; b.w.style.perspectiveOrigin = "";
  [b.zoom, b.box, b.f0, b.f1].forEach(e => { e.style.transform = ""; e.style.opacity = ""; });
  b.zoom.style.height = ""; b.next.innerHTML = "";
}
/** The turn is done: the calendar is the new month (or year). */
function cubeFinish() {
  const to = cube.to; cubeClear();
  if (to.yv != null) S.yv = to.yv; else S.ym = to.ym.slice();
  closeHold(true);
  keepFocus(() => { drawCal(); if (S.yv == null) drawList(); });
}
/** < and >: a whole turn, 620 ms, or a quick crossfade with Reduce Motion. A tap while one turns finishes it first. */
function calTurn(d) {
  if (cubeSw && cubeSw.on) return;
  if (cube) { if (cube.goal === 90) cubeFinish(); else cubeClear(); }
  if (!cubeStart(d)) { shiftCal(d); return; }
  cubeTween(90, cube.fade ? 200 : 620, cube.fade ? (t => t) : cubeEase().eio, cubeFinish);
}
document.addEventListener("touchstart", e => {
  cubeSw = null;
  const wrap = e.target.closest && e.target.closest(".caltile .calwrap");
  if (!wrap || e.touches.length !== 1 || dlg.open || (cube && cube.fade)) return;
  const t = e.touches[0], caught = !!cube;
  if (caught) { cancelAnimationFrame(cube.raf); cube.raf = 0; cube.goal = null; }      /* a new touch takes a turn where it is */
  cubeSw = { x: t.clientX, y: t.clientY, dx: 0, a0: caught ? cube.ang : 0, d0: caught ? cube.d : 0, on: caught, off: false, hist: [[t.clientX, e.timeStamp]] };
}, { passive: true });
document.addEventListener("touchmove", e => {
  const d = cubeSw; if (!d || d.off || e.touches.length !== 1) return;
  const t = e.touches[0], dx = t.clientX - d.x, dy = t.clientY - d.y;
  if (!d.on) {
    if (Math.abs(dy) >= 10 && Math.abs(dy) >= Math.abs(dx)) { d.off = true; return; }      /* up or down: the page scrolls */
    if (Math.abs(dx) < 10) return;
    d.on = true;
  }
  if (e.cancelable) e.preventDefault();
  if ($("#holdm")) closeHold(true);
  d.hist.push([t.clientX, e.timeStamp]); while (d.hist.length > 2 && e.timeStamp - d.hist[0][1] > 100) d.hist.shift();
  d.dx = dx;
  if (!reduced()) cubeDrag(d);                                /* with Reduce Motion nothing follows the finger */
}, { passive: false });
/** The box follows the finger: the grid's width is 110°. Nothing is drawn again while it's down (the day under the finger
    stays on the page, or its touchend would never arrive). */
function cubeDrag(d) {
  const W = cube ? cube.W : $(".caltile .calwrap").clientWidth, signed = (d.d0 ? d.a0 * d.d0 : 0) - d.dx / W * 110, want = Math.sign(signed);
  if (want && (!cube || cube.d !== want) && !cubeStart(want)) return;
  if (!cube) return;
  cube.goal = null; cube.ang = want ? Math.min(100, Math.abs(signed)) : 0; cubePlace();
}
const cubeLetGo = e => {
  const d = cubeSw; cubeSw = null;
  if (!d || !d.on) return;
  calDragged = performance.now();
  const a = d.hist[0], z = d.hist[d.hist.length - 1], v = e.timeStamp - z[1] > 100 ? 0 : (z[0] - a[0]) / Math.max(1, z[1] - a[1]);
  if (reduced()) {                                             /* let go far enough, or a flick: it crossfades to the next */
    const signed = -d.dx / $(".caltile .calwrap").clientWidth * 110, by = Math.abs(v) > .45 ? -Math.sign(v) : Math.abs(signed) > 45 ? Math.sign(signed) : 0;
    if (by) calTurn(by);
    return;
  }
  if (!cube) return;
  const flick = Math.abs(v) > .45 && -Math.sign(v) === cube.d;
  if (cube.ang > 45 || flick) cubeTween(90, Math.max(180, Math.min(620, (90 - cube.ang) / 90 * 620 * (Math.abs(v) > .6 ? .6 : 1))), cubeEase().eo, cubeFinish);
  else cubeTween(0, 300, cubeEase().eo, cubeClear);              /* not far enough: it springs back */
};
document.addEventListener("touchend", cubeLetGo); document.addEventListener("touchcancel", cubeLetGo);
/* the tap that ends a swipe opens no day */
document.addEventListener("click", e => { if (performance.now() - calDragged < 400 && e.target.closest && e.target.closest("#grid")) { e.preventDefault(); e.stopPropagation(); } }, true);

/* ---------- the month's counts, under its name: a quiet row of dots and numbers, no words (version 21) ----------
   Booked, deposit received, waiting on deposit, enquiries and done (version 22) in the month on screen, as the filter shows
   them; a count of none is left out. Tapping the row shows the key in words. */
const COUNTS = [["booked", "booked", "<i class=\"dot\" aria-hidden=\"true\"></i>"], ["deposit", "deposit received", "<i class=\"dot deposit\" aria-hidden=\"true\"></i>"],
  ["waiting", "waiting on deposit", "<i class=\"dot waiting\" aria-hidden=\"true\"></i>"], ["enquiry", "enquiries", "<i class=\"keyq\" aria-hidden=\"true\"></i>"],
  ["done", "done", "<i class=\"dot done\" aria-hidden=\"true\"></i>"]];
function drawCounts() {
  const el = $("#mcounts"); if (!el) return;
  const month = S.items.filter(i => inMonth(i) && match(i)), n = k => month.filter(i => i.kind === k).length;
  const shown = COUNTS.filter(c => n(c[0]) > 0);
  el.innerHTML = shown.map(c => "<span class=\"mc\">" + c[2] + "<b>" + n(c[0]) + "</b></span>").join("") || "<span class=\"mc none\">·</span>";
  el.setAttribute("aria-label", (shown.length ? MONTHS[S.ym[1]] + ": " + shown.map(c => n(c[0]) + " " + (c[0] === "enquiry" && n(c[0]) === 1 ? "enquiry" : c[1])).join(", ") : "Nothing in " + MONTHS[S.ym[1]]) + ". Show the key");
}
function showKey(open) {
  const key = $("#mkey"), btn = $("#mcounts"); if (!key || !btn) return;
  key.hidden = !open; btn.setAttribute("aria-expanded", open);
}
document.addEventListener("click", e => {                     /* a tap anywhere else puts the key away */
  const key = $("#mkey"); if (!key || key.hidden) return;
  if (!e.target.closest || !e.target.closest("#mkey, #mcounts")) showKey(false);
});

/* ---------- the list ---------- */
/* The round buttons behind a booking's row swiped left (look B): Board, Screen, Money, Details and Cancel (version 22). [tap, words, icon] */
const QUICK_ICON = {
  board: '<rect x="6" y="2.5" width="12" height="19" rx="2"/><rect x="8.6" y="8.2" width="6.8" height="5.2" rx=".9"/><path d="M9.2 5.3h5.6M9.2 16.4h5.6M10.4 18.7h3.2"/>',
  screen: '<rect x="2.5" y="4.5" width="19" height="12.5" rx="2"/><path d="M9 20.5h6M12 17v3.5"/>',      /* a plain screen and stand since version 27: the card, the swipe and the toolbar */
  cancel: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 9.5h17M8 3v4M16 3v4M9.6 12.6l4.8 4.8M14.4 12.6l-4.8 4.8"/>',
  details: '<path d="M3.8 6.6l1.7 1.7 3-3M3.8 12.6l1.7 1.7 3-3M3.8 18.6l1.7 1.7 3-3M11.5 7.2h8.7M11.5 13.2h8.7M11.5 19.2h8.7"/>',
  money: DOLLAR                                             /* a dollar sign since version 27 (app.js), on the card, the swipe and the day chooser */
};
const QUICK = [["q-board", "Board", "board"], ["q-screen", "Screen", "screen"], ["q-money", "Money", "money"], ["q-details", "Details", "details"], ["q-cancel", "Cancel", "cancel"]];
/** The five round buttons for one booking. hidden = behind a row that isn't open yet, so not in the tab order. */
const quickHtml = (i, hidden) => QUICK.map(a => "<button type=\"button\" class=\"qbtn\" data-do=\"" + a[0] + "\" data-who=\"" + i.id + "\" data-fid=\"" + a[0] + "-" + i.id + "\"" + (hidden ? " tabindex=\"-1\"" : "") +
  " aria-label=\"" + a[1] + ", " + esc(i.name) + "\"><span class=\"qc wm-qc" + (a[2] === "cancel" ? " red" : "") + "\" aria-hidden=\"true\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\">" + QUICK_ICON[a[2]] + "</svg></span><span class=\"ql\" aria-hidden=\"true\">" + a[1] + "</span></button>").join("");
function rowHtml(i) {
  const p = i.date ? dParts(i.date) : null, mon = /^([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(i.dateText);
  const when = (p ? "<span class=\"wd\">" + p.wd + "</span><span class=\"dt\">" + p.d + " " + p.mo + "</span>" : "<span class=\"wd\">No date</span><span class=\"dt\">" + esc(mon ? mon[1] + " " + mon[2] : i.dateText || "yet") + "</span>") + (i.booking ? timesHtml(i.ref) : "");
  /* how they got in touch shows only on the client sheet, not in the list */
  const body = "<span class=\"when\">" + when + "</span><span class=\"who\"><span class=\"n\">" + esc(i.name) + "</span><span class=\"s\">" + esc([i.type, i.venue].filter(Boolean).join(", ")) + "</span><span class=\"bs\">" + badges(i) + "</span></span>";
  /* a booking shows its invoice number, the reference used everywhere. Tapping a row opens the client. */
  const row = "<button type=\"button\" class=\"row\" data-do=\"item\" data-item=\"" + i.id + "\" data-fid=\"r-" + i.id + "\" aria-haspopup=\"dialog\">" + body + (i.booking && txt(i.ref.invoice) ? "<span class=\"inv\">" + esc(i.ref.invoice) + "</span>" : "") + "</button>";
  if (!i.booking) return row;                                         /* an enquiry's row doesn't swipe: its sheet has Keen and the status */
  if (!phone()) return "<div class=\"lrow\">" + row + "<div class=\"lacts\" role=\"group\" aria-label=\"" + esc(i.name) + "\">" + quickHtml(i, false) + "</div></div>";      /* a laptop: the same buttons beside the row, when the pointer is on it */
  return "<div class=\"srow\" data-sid=\"" + i.id + "\"><div class=\"sacts\" aria-hidden=\"true\">" + quickHtml(i, true) + "</div>" + row + "</div>";
}
/** Under a booking's date: its start time, then its end time muted; a muted "Time?" when it has no start time yet (version 21). */
const timesHtml = b => { const t = timesOf(b); return t ? "<span class=\"tm\">" + t.start + "</span>" + (t.end ? "<span class=\"te\">" + t.end + "</span>" : "") : "<span class=\"te\">Time?</span>"; };
/** A cancelled booking whose refund is still to send: at the bottom of the list until Refund sent is ticked on its sheet. */
const refundRow = r => { const p = /^\d{4}-\d{2}-\d{2}$/.test(txt(r.ref.date)) ? dParts(r.ref.date) : null; return "<button type=\"button\" class=\"row\" data-do=\"item\" data-item=\"" + r.id + "\" data-fid=\"r-" + r.id + "\" aria-haspopup=\"dialog\"><span class=\"when\">" + (p ? "<span class=\"wd\">" + p.wd + "</span><span class=\"dt\">" + p.d + " " + p.mo + "</span>" : "<span class=\"wd\">No date</span>") + "</span><span class=\"who\"><span class=\"n\">" + esc(r.name) + "</span>" +
  "<span class=\"s\">" + esc(txt(r.ref.cancelReason)) + "</span><span class=\"bs\"><span class=\"badge refund\">Refund " + money(r.refund) + " to send</span></span></span>" + (txt(r.ref.invoice) ? "<span class=\"inv\">" + esc(r.ref.invoice) + "</span>" : "") + "</button>"; };
function drawList() {
  if (!$("#list")) return;
  const shown = S.items.filter(match), mName = MONTHS[S.ym[1]], sec = (title, rows) => "<h3 class=\"sec\">" + title + "</h3><div class=\"rows\">" + rows + "</div>";
  const refunds = S.refunds.length ? sec("Refunds to send", S.refunds.map(refundRow).join("")) : "";
  if (!phone()) { $("#list").innerHTML = sec("Everything that matches", shown.map(rowHtml).join("") || "<p class=\"empty\">Nothing matches these filters.</p>") + refunds; return; }
  /* the phone (version 26): no month's list, since a tap on a day opens its card; only what the calendar can't show, each
     section only when it has rows. Version 42: every enquiry in its own section (enquiries.js); bookings with no date yet; refunds to send */
  const undated = shown.filter(i => !i.date && i.booking);
  $("#list").innerHTML = (undated.length ? sec("Not on the calendar yet", undated.map(rowHtml).join("")) : "") + refunds;
}

/* ---------- the date step when an enquiry becomes a booking ---------- */
let picked = "";                         /* the enquiry the date step is for */
/** Confirm on an enquiry moved to Waiting on deposit, with no event date yet: the date first, then it saves (client.js). */
function askDate(q) {
  picked = "q" + q.row;
  show("date", enquiryHeadOf(q) + "<div class=\"datestep\"><div class=\"fld\"><label for=\"edate\">When is the event?</label><input class=\"inp wm-card\" id=\"edate\" type=\"date\" min=\"" + todayIso() + "\"></div>" +
    "<button class=\"btn big\" type=\"button\" id=\"mk\" data-do=\"make\" disabled>Create the booking</button><button class=\"btn line\" type=\"button\" data-do=\"make\" data-skip>Don’t know yet</button></div>" +
    "<p class=\"err\" id=\"err\" role=\"alert\"></p><button class=\"linkbtn center\" type=\"button\" data-do=\"date-back\">Back</button>");
  $("#edate").addEventListener("input", e => { $("#mk").disabled = !e.target.value; });
}
SHEETS.date = { dirty: () => !!held && held.id === picked && changesOf(whoOf(picked)).any, reopen() { const q = whoOf(picked); if (q) askDate(q); } };

/* ---------- forms: the add-a-booking form is the "Client is keen" form since version 34 (keen.js); control() and form serve
   add an enquiry, and newWarn the keen form ---------- */
let form = null;
function control(f) {
  const id = "f-" + f.key.replace(/\W+/g, "-"), v = form.values[f.key] || "";
  if (f.kind === "yes") return "<button class=\"tickf\" type=\"button\" data-do=\"yes\" data-key=\"" + esc(f.key) + "\" aria-pressed=\"" + (v === "Yes") + "\"><span class=\"box\" aria-hidden=\"true\">" + CHECK + "</span>" + esc(f.label) + "</button>";
  const lab = "<label for=\"" + id + "\">" + esc(f.label) + "</label>", hint = f.hint ? "<small>" + esc(f.hint) + "</small>" : "", at = " class=\"inp" + (f.kind === "pick" ? "" : " wm-card") + "\" id=\"" + id + "\" data-key=\"" + esc(f.key) + "\"";
  const c = f.kind === "pick" ? "<select" + at + "><option value=\"\">" + esc(f.blank) + "</option>" + f.options.map(o => "<option" + (o === v ? " selected" : "") + ">" + esc(o) + "</option>").join("") + "</select>"
    : f.kind === "date" ? "<input" + at + " type=\"date\" value=\"" + esc(v) + "\">"
    : f.kind === "num" ? "<input" + at + " type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" value=\"" + esc(v) + "\">"
    : f.kind === "long" ? "<textarea" + at.replace("class=\"inp", "class=\"inp long") + " rows=\"3\" maxlength=\"1000\">" + esc(v) + "</textarea>"
    : "<input" + at + " type=\"" + (f.type || "text") + "\" autocomplete=\"off\" value=\"" + esc(v) + "\">";
  /* only = a box that is only for one package (Custom price): it shows once that package is picked */
  return "<div class=\"fld" + (f.wide ? " wide" : "") + "\"" + (f.only ? " data-only=\"" + esc(f.only) + "\"" + (sameWords(form.values["Package"], f.only) ? "" : " hidden") : "") + ">" + lab + c + hint + "</div>";
}
const ORDINALS = ["", "first", "second", "third", "fourth", "fifth", "sixth"];
/**
 * The note about who is already on a day, for a booking being put on it (version 37: the Client is keen form, and a new date):
 * {words, hard} or null. One booking there: which guestbook this one takes. Both out: the warning that saving makes a third.
 * Enquiries hold no guestbook. except = the item being placed; inv = its invoice number (a new booking's comes last).
 */
function newWarn(iso, except, inv) {
  const on = /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? S.items.filter(i => i.booking && i.date === iso && i.id !== except).sort(byInvoice) : [];
  if (!on.length) return null;
  if (on.length >= GUESTBOOKS) return { hard: true, words: "Both guestbooks are out on " + esc(fmt(iso)) + " (" + esc(listAnd(on.map(plain))) + "). Saving makes a " + (ORDINALS[on.length + 1] || (on.length + 1) + "th") + "." };
  const mine = inv == null ? Infinity : inv;
  return { hard: false, words: esc(listAnd(on.map(plain))) + " is on " + esc(fmt(iso)) + ". This booking takes guestbook " + GB_LETTERS[on.filter(i => invNo(i.ref) < mine).length] + "." };
}
/* ---------- add an enquiry (version 28): a new row on the tracker's Enquiries tab, from a day's add card ----------
   The fields are the Enquiries tab's, as the enquiry sheet shows them. Only the name is needed. It saves as New, received today. */
function enquiryFields() {
  const L = S.data.lists || {}, f = (key, kind, label, o) => Object.assign({ key, kind, label }, o || {});
  return [
    f("Name", "text", "Name", { wide: true }),
    f("Got in touch by", "pick", "How they got in touch", { options: L["Got in touch by"] && L["Got in touch by"].length ? L["Got in touch by"] : SOURCES, blank: "Choose" }),
    f("Handle or number", "text", "Handle or number"),
    f("Event type", "pick", "Event type", { options: L["Event type"] || [], blank: "Choose" }),
    f("Event date", "date", "Event date"),
    f("Message", "long", "Message or notes", { wide: true })
  ];
}
/** values: filled in (the day, or after a save failed, so nothing typed is lost). */
function openAddEnquiry(values, problem, once) {
  if (!S.data) return;
  const fields = enquiryFields(); form = { fields, values: values || {}, enquiry: null, once: once || onceId() };      /* once: made once however often it is sent (version 47) */
  show("newq", "<h2 id=\"dlg-title\" tabindex=\"-1\">add an enquiry</h2><p class=\"sub\">Goes on the tracker’s Enquiries tab as a new enquiry.</p>" +
    "<form id=\"frmq\" novalidate><div class=\"fields lp2\" style=\"margin-top:16px\">" + fields.map(control).join("") + "</div>" +
    "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(problem || "") + "</p><button class=\"btn big save\" type=\"submit\">Save enquiry</button></form><button class=\"btn line cancel\" type=\"button\" data-do=\"close\">Cancel</button>", "wide");
  dlg.setAttribute("aria-label", "Add an enquiry");
}
dlg.addEventListener("submit", async e => {
  if (!form || sheetKind !== "newq") return;
  e.preventDefault();
  const out = {};
  $$("[data-key]", dlg).forEach(el => { const v = el.value.trim(); if (v !== "") out[el.dataset.key] = v; });
  if (!out["Name"]) { $("#err").textContent = "A new enquiry needs a name."; focusQuietly($("[data-key=Name]", dlg)); return; }
  const once = form.once;
  hide();
  const res = await save("addEnquiry", { fields: out, once }, data => {
    data.enquiries.push({ row: -Date.now(), received: todayIso(), name: out["Name"], contact: "", type: out["Event type"] || "", date: out["Event date"] || "", message: out["Message"] || "",
      status: "New", what: "", bookingId: "", gotInTouch: out["Got in touch by"] || "", handle: out["Handle or number"] || "" });
  });
  if (res) toast("Added " + out["Name"] + " as an enquiry.");
  else if (!dlg.open) { const said_ = $("#toast").textContent; openAddEnquiry(out, said_, once); }
});

/* ---------- taps ---------- */
Object.assign(TAPS, {
  "filter-open": () => openFilter(),
  "filter-reset": () => { Object.keys(S.f).forEach(k => S.f[k] = true); filterChanged(); },
  "fline-reset": () => { Object.keys(S.f).forEach(k => S.f[k] = true); filterChanged(); focusQuietly($("#mfilt")); },
  "acc": el => { S.acc = S.acc === el.dataset.acc ? "" : el.dataset.acc; SHEETS.filter.sync(); },
  "tick": el => { S.f[el.dataset.tick] = !S.f[el.dataset.tick]; filterChanged(); },
  "month": el => calTurn(+el.dataset.by),
  "mlabel": () => { S.yv = S.yv == null ? S.ym[0] : null; keepFocus(() => drawCal()); },                    /* the month view and the year view */
  "ymonth": el => { S.ym = [S.yv, +el.dataset.m]; S.yv = null; drawCal(); drawList(); focusForKeys($("#mlabel")); },
  "mkey": () => { const key = $("#mkey"); if (key) showKey(key.hidden); },
  "item": (el, e) => {
    if (el.closest("#grid")) { calTap(el, keyed); return; }             /* a day or a name on the calendar: the menu (version 22) */
    const sr = el.closest(".srow");
    if (sr && (sr.dataset.dragged || sr.classList.contains("open"))) { if (!sr.dataset.dragged) setOpen(sr, false); return; }      /* a tap on an open row closes it */
    const x = whoOf(el.dataset.item);
    openSheet(el.dataset.item, false, "", x && el.dataset.item[0] === "b" && moneyOf(x).cancelled ? "money" : "");      /* a row under Refunds to send: the Money sheet, with its refund tick */
  },
  "day": (el, e) => calTap(el, keyed),
  "empty": el => { const cell = el.closest("[data-iso]"); if (cell) openDayCard(cell, { empty: true, iso: cell.dataset.iso }, keyed); },
  "make": el => { if (!held || held.id !== picked) return; held.eventDate = el.dataset.skip != null ? "" : $("#edate").value; sheetFor = picked; confirmClient(); },
  "date-back": () => openSheet(picked, true),
  "new": () => openNew()                       /* the "Client is keen" form, as New booking (keen.js, version 34) */
});

/* ---------- a row swiped left: quick buttons (phone) ----------
   It follows the finger 1:1, once the drag is clearly sideways (10 px), so scrolling up and down still works. Let go past
   half the buttons, or with a quick flick, and it stays open; otherwise it slides back. One row is open at a time: a touch
   anywhere else, or scrolling, closes it. With reduced motion it opens and closes without sliding. */
let swOpen = null, sw = null;
/**
 * Where a swiped row is: p from 0 (closed) to -1 (open), a little past either end as it resists; null lets the CSS place it.
 * The buttons follow the finger in from the right, over the end of the row; the row only moves far enough to tuck its date
 * away, so the client's name stays in sight beside the buttons (version 21: four buttons left too little room for the name
 * when the whole row slid by their width).
 */
function slide(row, p) {
  const r = $(".row", row), acts = $(".sacts", row);
  if (p == null) { r.style.transform = ""; acts.style.transform = ""; return; }
  const shift = parseFloat(getComputedStyle(row).getPropertyValue("--shift")) || 0;
  r.style.transform = "translateX(" + (p * shift).toFixed(1) + "px)"; acts.style.transform = "translateX(" + ((1 + p) * 100).toFixed(2) + "%)";
}
const reduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
function setOpen(row, open) {
  if (open && swOpen && swOpen !== row) setOpen(swOpen, false);
  row.classList.toggle("open", open); row.scrollLeft = 0;
  const acts = $(".sacts", row); acts.setAttribute("aria-hidden", !open); $$(".qbtn", row).forEach(b => { b.tabIndex = open ? 0 : -1; });
  swOpen = open ? row : swOpen === row ? null : swOpen;
}
/**
 * Closes whatever row is swiped open (version 22: one stayed open after Details on Aadil's iPhone). Every row on screen is
 * checked, not only the one remembered, since the list may have been drawn again since it opened.
 */
function closeSwiped() {
  $$("#list .srow.open").forEach(r => setOpen(r, false));
  if (swOpen && !swOpen.isConnected) swOpen = null;
}
/* A tap on one of a row's buttons closes the row first, then its sheet opens (this runs before the tap itself, app.js). */
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest(".srow .qbtn"); if (b) { closeSwiped(); return; }
  if (swOpen && !(e.target.closest && e.target.closest(".srow.open"))) closeSwiped();        /* a click anywhere else (a mouse, or a keyboard) closes it too */
}, true);
/* The row's box clips what slides out of it and must never scroll sideways: focus put on a hidden button scrolled it in
   WebKit, which left the row shifted with its buttons out while it was closed (Aadil's screenshot, 29 Nov 2026). */
document.addEventListener("scroll", e => { const r = e.target; if (r && r.classList && r.classList.contains("srow") && r.scrollLeft) r.scrollLeft = 0; }, true);
document.addEventListener("touchstart", e => {
  const row = e.target.closest && e.target.closest(".srow");
  if (swOpen && swOpen !== row) setOpen(swOpen, false);                 /* a touch anywhere else closes the open row */
  sw = null;
  if (!row || !phone() || e.touches.length !== 1 || e.target.closest(".sacts")) return;
  const t = e.touches[0], w = $(".sacts", row).offsetWidth;          /* the three round buttons and their gaps (app.css) */
  sw = { row, x: t.clientX, y: t.clientY, last: t.clientX, at: e.timeStamp, v: 0, w, base: row.classList.contains("open") ? -w : 0, now: 0, on: false, off: false };
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!sw || sw.off || e.touches.length !== 1) return;
  const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) >= 10 && Math.abs(dy) >= Math.abs(dx)) { sw.off = true; return; }      /* up or down: a scroll */
    if (Math.abs(dx) < 10) return;
    sw.on = true; sw.row.classList.add("drag");
  }
  if (e.cancelable) e.preventDefault();
  if (e.timeStamp > sw.at) sw.v = (t.clientX - sw.last) / (e.timeStamp - sw.at);
  sw.last = t.clientX; sw.at = e.timeStamp;
  let x = sw.base + dx;
  if (x > 0) x = x / 4; else if (x < -sw.w) x = -sw.w + (x + sw.w) / 4;      /* past either end it resists */
  sw.now = x; slide(sw.row, x / sw.w);
}, { passive: false });
const swipeEnd = e => {
  const d = sw; sw = null;
  if (!d || !d.on) return;
  const v = e.timeStamp - d.at > 100 ? 0 : d.v, open = v < -0.5 ? true : v > 0.5 ? false : d.now < -d.w / 2;
  d.row.classList.remove("drag"); slide(d.row, null);
  setOpen(d.row, open);
  d.row.dataset.dragged = "1"; setTimeout(() => { delete d.row.dataset.dragged; }, 350);       /* the tap that ends a drag doesn't open the client */
};
document.addEventListener("touchend", swipeEnd); document.addEventListener("touchcancel", swipeEnd);
addEventListener("scroll", () => { if (swOpen && !sw) setOpen(swOpen, false); }, { passive: true });
/** The first time Clients opens on a device, one row shows its buttons briefly and slides back, so Sara knows rows swipe. */
function swipeHint() {
  if (!phone() || !$("#list .srow")) return;                 /* only when a row that swipes is on screen (version 26) */
  let seen = true; try { seen = localStorage.getItem("wmhb2.swipeHint") === "1"; if (!seen) localStorage.setItem("wmhb2.swipeHint", "1"); } catch (e) { seen = true; }
  if (seen) return;
  setTimeout(() => {
    const row = $("#list .srow"); if (!row || swOpen || dlg.open) return;
    row.classList.add("hint"); setTimeout(() => row.classList.remove("hint"), 1700);
  }, 700);
}

/* ---------- a tap on a day on the calendar: its card (version 23; four round buttons in version 22) ----------
   A tap flips the day over into its card (card.js): a booking's, an enquiry's, or for an empty day from today on, a small
   card to add a booking on it. A day with more than one client (two bookings, or a booking and an enquiry) asks which
   client first, and the card flips out of that day. On a laptop a click on a name opens that client's card. */
let holdFrom = null;
const HOLD_ACTS = [["board", "Board"], ["screen", "Screen"], ["money", "Money"], ["details", "Details"]];
/** Who a tapped day (or a clicked name on a laptop) stands for: bookings first, the most urgent first, then enquiries. */
function dayClients(cell, pill) {
  const iso = cell && cell.dataset.iso; if (!iso) return [];
  /* on a day with two bookings or more, A and B first (version 37), the order of their chips on the tile */
  const on = S.items.filter(i => i.date === iso && match(i)).sort((a, b) => gbRank(a) - gbRank(b) || (a.booking ? URGENT[a.kind] : 9) - (b.booking ? URGENT[b.kind] : 9));
  const one = pill && on.find(i => i.id === pill.dataset.item);
  return one ? [one] : on;
}
/** A tap on a day or a name: its client's card, or which client first. byKey = Enter or Space. */
function calTap(el, byKey) {
  const cell = el.closest("[data-iso]"), list = dayClients(cell, el.classList.contains("pill") ? el : null);
  if (!list.length) return;
  if (list.length === 1) { openDayCard(cell, list[0], byKey); return; }
  openHold(cell, list, byKey);
}
addEventListener("scroll", () => { if ($("#holdm")) closeHold(); }, { passive: true });

/** "Which client?" for a tapped day with more than one client on it. */
function openHold(cell, list, byKey) {
  if (list.length < 2) return;
  closeHold(true); holdFrom = cell;
  const wrap = document.createElement("div"); wrap.className = "holdwrap"; wrap.id = "holdm";
  wrap.innerHTML = "<button class=\"holdscrim\" type=\"button\" data-do=\"hold-close\" tabindex=\"-1\" aria-label=\"Close the menu\"></button>" +
    "<div class=\"holdm\" role=\"group\" aria-label=\"Which client?\">" + "<p class=\"holdn\">Which client?</p><div class=\"holdpick\">" + list.map(i => "<button type=\"button\" class=\"holdc\" data-do=\"hold-pick\" data-who=\"" + i.id + "\" data-fid=\"hold-pick-" + i.id + "\"" + (i.booking ? "" : " aria-haspopup=\"dialog\"") + ">" + (i.gb ? "<i class=\"gbc " + i.kind + "\" aria-hidden=\"true\">" + i.gb + "</i>" : i.booking ? "<i class=\"dot " + i.kind + "\" aria-hidden=\"true\"></i>" : "<i class=\"keyq\" aria-hidden=\"true\"></i>") + esc(i.name) + (i.booking ? (i.gb ? "<span class=\"sr\">, guestbook " + i.gb + "</span>" : "") : "<span class=\"sr\">, enquiry</span>") + "</button>").join("") +
      (cell.dataset.iso >= todayIso() ? "<button type=\"button\" class=\"holdc holdadd\" data-do=\"hold-add\" data-fid=\"hold-add\" aria-haspopup=\"dialog\"><i class=\"hplus\" aria-hidden=\"true\"></i>Add another on this day</button>" : "") +      /* version 28 */
      "</div>" + "</div>";
  $("#app").appendChild(wrap);
  /* beside the day: above it, or below it when there is no room above (the phone's top bar covers the top) */
  const m = $(".holdm", wrap), r = cell.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, topMin = phone() ? $(".bar.ph").getBoundingClientRect().bottom + 6 : 8;
  const left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), above = r.top - h - 8;
  m.style.left = left + "px"; m.style.top = (above >= topMin ? above : Math.min(innerHeight - h - 8, r.bottom + 8)) + "px";
  if (byKey) { const first = $("button.qbtn, button.holdc", m); if (first) first.focus({ preventScroll: true }); }      /* not after a touch or a click: no ring round Board (version 22) */
}
function closeHold(quiet) {
  const wrap = $("#holdm"); if (!wrap) return;
  wrap.remove();
  if (!quiet && holdFrom) { const back = $(".pcb, .pill", holdFrom); if (back && !dlg.open) focusForKeys(back); }
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#holdm")) { e.preventDefault(); closeHold(); } });

/* ---------- press and hold a day to add another booking or enquiry on it (version 28) ----------
   A tap on a day with someone on it still opens their card (or "Which client?"). A hold, about 450 ms without moving more
   than 8 px, buzzes once where the phone can and flips the day into its add card, as an empty day's tap does. Letting go
   after it is not a tap. Moving first cancels it, so a month swipe and the pull down are left alone, and a hold starts
   neither. An empty day held does what its tap does. Today and later only, the days a new booking can go on. */
const HOLD_MS = 450, HOLD_SLOP = 8;
let dayHold = null, holdSwallow = 0;
/** The phone's day under a finger that can be held: today or later, in the month shown. */
function holdTile(t) {
  const b = t && t.closest && t.closest("#grid .pcb"), cell = b && b.closest(".pc[data-iso]");
  return cell && cell.dataset.iso >= todayIso() ? cell : null;
}
document.addEventListener("touchstart", e => {
  holdCancel();
  if (e.touches.length !== 1 || dlg.open || (typeof fc !== "undefined" && fc) || cube || S.yv != null) return;
  const cell = holdTile(e.target); if (!cell) return;
  const t = e.touches[0];
  dayHold = { cell, x: t.clientX, y: t.clientY, fired: false, timer: setTimeout(holdFire, HOLD_MS) };
  holdQuiet(true);
}, { passive: true });
/* No words picked up by a hold on an iPhone (version 37): from the touch that starts a hold until the finger lifts, nothing but a
   text box can be selected and iOS shows no callout or magnifier (body.hq-on in app.css), and any selection is cleared when the
   hold opens the card and again as the finger lifts. */
const holdQuiet = on => document.body.classList.toggle("hq-on", on);
const unselect = () => { try { const s = getSelection(); if (s && s.rangeCount) s.removeAllRanges(); } catch (x) { /* nothing to clear */ } };
function holdFire() {
  const h = dayHold; if (!h || h.fired) return;
  if ((cubeSw && cubeSw.on) || (typeof PULL !== "undefined" && PULL.lock === "pull") || !h.cell.isConnected) { holdCancel(); return; }
  h.fired = true; h.timer = 0;
  cubeSw = null; if (typeof PULL !== "undefined") PULL.down = false;          /* the finger stays down: neither the swipe nor the pull follows it now */
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (x) { /* no buzz on this phone */ }
  closeHold(true); closeSwiped();
  openDayCard(h.cell, { empty: true, iso: h.cell.dataset.iso }, false);
  unselect();
}
function holdCancel() { if (dayHold && dayHold.timer) clearTimeout(dayHold.timer); dayHold = null; }
document.addEventListener("touchmove", e => {
  const h = dayHold; if (!h) return;
  if (h.fired) { if (e.cancelable) e.preventDefault(); return; }              /* after the hold, the page under the card doesn't scroll */
  const t = e.touches[0]; if (Math.hypot(t.clientX - h.x, t.clientY - h.y) > HOLD_SLOP) holdCancel();
}, { passive: false });
const holdEnd = e => {
  const h = dayHold;
  if (h && h.fired) { if (e.type === "touchend" && e.cancelable) e.preventDefault(); holdSwallow = performance.now(); unselect(); }      /* letting go is not a tap */
  if (h) holdCancel();
  if (!e.touches || !e.touches.length) holdQuiet(false);                     /* the finger has lifted */
};
document.addEventListener("touchend", holdEnd); document.addEventListener("touchcancel", holdEnd);
document.addEventListener("click", e => { if (holdSwallow && performance.now() - holdSwallow < 700) { holdSwallow = 0; e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("contextmenu", e => { if (holdTile(e.target) || (dayHold && dayHold.fired) || document.body.classList.contains("hq-on")) e.preventDefault(); });      /* no menu on a held day */

/* the first time a client's card opens on this version, a tip about the hold (phone only, once per device) */
function holdTip() {
  if (!phone()) return;
  let seen = true; try { seen = localStorage.getItem("wmhb2.holdTip") === "1"; if (!seen) localStorage.setItem("wmhb2.holdTip", "1"); } catch (e) { seen = true; }
  if (!seen) toast("Tip: hold a day to add another booking or enquiry on it.");
}
Object.assign(TAPS, {
  "hold-close": () => closeHold(),
  "hold-add": () => { const cell = holdFrom; if (!cell) return; closeHold(true); openDayCard(cell, { empty: true, iso: cell.dataset.iso }, keyed); },      /* the day's add card (version 28) */
  "add-day": el => { const cell = el.closest("[data-iso]"); if (cell) openDayCard(cell, { empty: true, iso: cell.dataset.iso }, keyed); },      /* the laptop's + */
  "hold-pick": (el, e) => {
    const i = itemOf(el.dataset.who), cell = holdFrom; if (!i || !cell) return;
    closeHold(true);
    openDayCard(cell, i, keyed);                                            /* the client's card flips out of the day */
  }
});
