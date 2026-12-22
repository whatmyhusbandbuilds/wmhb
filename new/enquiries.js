"use strict";
/* wmhb app: the Enquiries tab (version 44, Aadil's picks). It replaces version 42's section under the calendar.
   - The Timeline (layout 3, both dates labelled): a line from today down, month headings by the event's month, soonest first,
     a line for the months with nothing in them, a card for each open enquiry (New and Waiting on response), and "No date yet"
     at the end. Cancelled and booked ones are one row at the bottom that opens a plain list of them.
   - The 3-day follow-up: an enquiry waiting on a response turns red 3 whole days (NZ time) after it was last reached out to, or
     after it came in when it never was. The tracker keeps that day in the Enquiries tab's "Last reached out" (Code.gs).
   - Look A, the tidy sheet an enquiry opens in: its two dates, how they got in touch, the red box when a follow-up is due, Call,
     Text and Email built from the contact, the status (saved as it is tapped) and Client is keen.
   Everything comes from the read's enquiries. */

const FOLLOW_DAYS = 3;
const EQ_PILL = { new: "New", waiting: "Waiting", cancelled: "Cancelled", booked: "Booked" };
const isoDay = v => /^\d{4}-\d{2}-\d{2}/.test(txt(v)) ? txt(v).slice(0, 10) : "";

/** "February 2027" (a month with no day) as the first of that month; null otherwise. */
function eqMonth(t) {
  const m = /^([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})$/.exec(txt(t)); if (!m) return null;
  const mo = MO.findIndex(x => x.toLowerCase() === m[1].toLowerCase());
  return mo < 0 ? null : isoOf(+m[2], mo, 1);
}
const eqDays = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
const eqPlural = (n, w) => n === 1 ? w : w + "s";
/** How an enquiry stands: new, waiting, cancelled or booked. */
const eqKind = q => { const st = txt(q.status), what = txt(q.what);
  return what === "Moved to bookings" || txt(q.bookingId) || st === "Waiting on deposit" ? "booked" : st === "Cancelled" || what === "Cancelled" ? "cancelled" : st === "Waiting on response" ? "waiting" : "new"; };
/** Every enquiry on the tracker, with what the tab needs: its kind, its dates and the booking it became. */
function eqAll() {
  return (S.data.enquiries || []).filter(q => txt(q.name)).map(q => {
    const kind = eqKind(q), day = parseLoose(q.date), month = day ? null : eqMonth(q.date);
    const booking = kind === "booked" && txt(q.bookingId) ? (S.data.bookings || []).find(b => txt(b.id) === txt(q.bookingId)) : null;
    return { q, kind, day, month, key: day || month, asked: isoDay(q.received) || parseLoose(q.received), name: txt(q.name), booking,
      venue: venueIn(q.message).trim(), follow: followOf(q) };
  });
}

/* ---------- the 3-day follow-up ---------- */
/**
 * For an enquiry waiting on a response: days = whole days (NZ time) since it was last reached out to, or since it came in
 * when it never was; due from 3. null for any other enquiry.
 */
function followOf(q) {
  if (eqKind(q) !== "waiting") return null;
  const last = isoDay(q.lastReached), base = last || isoDay(q.received) || parseLoose(q.received);
  if (!base) return null;
  const days = Math.max(0, eqDays(base, todayIso()));
  return { days, due: days >= FOLLOW_DAYS, last, base };
}
const agoWords = n => n === 0 ? "today" : n === 1 ? "yesterday" : n + " days ago";
/** The quiet green line on a waiting card that isn't due: "✓ Reached out yesterday. Follow up in 2 days if no reply". */
function followOkWords(f) {
  if (!f || f.due || !f.last) return "";
  const left = FOLLOW_DAYS - f.days;
  return "Reached out " + agoWords(f.days) + ". Follow up " + (left === 1 ? "tomorrow" : "in " + left + " days") + " if no reply";
}

/* ---------- the words on a card ---------- */
/** "in 4 days", "in 2 weeks", "in 4 months", "today", "6 days ago". */
function eqWhen(day) {
  const n = eqDays(todayIso(), day);
  if (n < 0) { const a = -n, w = Math.round(a / 7); return a < 14 ? a + " " + eqPlural(a, "day") + " ago" : w + " " + eqPlural(w, "week") + " ago"; }
  if (n === 0) return "today";
  if (n < 14) return "in " + n + " " + eqPlural(n, "day");
  if (n < 56) { const w = Math.round(n / 7); return "in " + w + " " + eqPlural(w, "week"); }
  const m = Math.round(n / 30.44); return "in " + m + " " + eqPlural(m, "month");
}
/** The gold event line: "Sun 6 Dec, in 4 days"; "Month only, Feb"; "No date yet". */
const eqEventWords = e => e.day ? fmt(e.day) + ", " + eqWhen(e.day) : e.month ? "Month only, " + dParts(e.month).mo : "No date yet";
/** The grey line: "Came in 28 Nov, 4 days ago". */
const eqCameWords = e => { if (!e.asked) return ""; const p = dParts(e.asked), n = Math.max(0, eqDays(e.asked, todayIso())); return "Came in " + p.d + " " + p.mo + ", " + agoWords(n); };
const EQ_CAL = "<svg class=\"tl-i ev\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15\" rx=\"2\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/></svg>";
const EQ_INBOX = "<svg class=\"tl-i in\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><path d=\"M3.5 13.5l2.6-7.2a1.5 1.5 0 0 1 1.4-1h9a1.5 1.5 0 0 1 1.4 1l2.6 7.2V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3.5 18zM3.5 13.5h4.6l1.4 2.2h5l1.4-2.2h4.6\"/></svg>";
const eqDateLines = (e, cls) => "<span class=\"" + cls + " ev\">" + EQ_CAL + "<span>" + esc(eqEventWords(e)) + "</span></span>" +
  (eqCameWords(e) ? " <span class=\"" + cls + " in\">" + EQ_INBOX + "<span>" + esc(eqCameWords(e)) + "</span></span>" : "");

/* ---------- the Timeline ---------- */
const monthNo = iso => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;
const gapWords = (n, noun) => n + " " + eqPlural(n, "month") + " " + (noun || "with no enquiries");
function eqCard(e) {
  const f = e.follow, due = !!(f && f.due), ok = followOkWords(f), what = [txt(e.q.type), e.venue].filter(Boolean).join(", ");
  /* spaces between the parts: a flex layout ignores them, and the card is read as words ("Event 6 Dec"), not "Event6Dec" */
  const box = e.day ? "<b>" + dParts(e.day).d + "</b> <span>" + dParts(e.day).mo + "</span>" : e.month ? "<b>?</b> <span>no day</span>" : "<b>?</b> <span>no date</span>";
  return "<li class=\"tl-it\"><button type=\"button\" class=\"tl-card" + (due ? " due" : "") + "\" data-do=\"tl-open\" data-row=\"" + e.q.row + "\" data-fid=\"tl-" + e.q.row + "\" aria-haspopup=\"dialog\">" +
    "<span class=\"tl-box\"><small>Event</small> " + box + "</span> " +
    "<span class=\"tl-mid\"><span class=\"tl-n\">" + esc(e.name) + "</span> " + (what ? "<span class=\"tl-s\">" + esc(what) + "</span> " : "") +
    eqDateLines(e, "tl-d") + (e.kind === "cancelled" ? cxLine(cxWords(isoDay(e.q.closedOn), eqWhy(e.q)), "tl-d") : "") + (txt(e.q.notes) ? " <span class=\"tl-d tl-cn\">" + CN_ICON + "<span>Call notes</span></span>" : "") +      /* version 59 */
    (due ? " <span class=\"tl-due\">⚠ Follow up: no reply for " + f.days + " " + eqPlural(f.days, "day") + "</span>" : ok ? " <span class=\"tl-ok\">✓ " + esc(ok) + "</span>" : "") + "</span> " +
    "<span class=\"tl-st tl-" + e.kind + "\">" + EQ_PILL[e.kind] + "</span></button></li>";
}
function timelineHtml() {
  const s = listSort(), what = eqList === "enq" ? "enquiries" : eqList === "waiting" ? "bookings waiting on a deposit" : "bookings";
  return (phone() ? "<div class=\"tl-head ph\">" + pickHtml(false) + "<span class=\"tl-open\">" + esc(listCount(eqList)) + "</span></div>" : "") +
    (eqList === "past" || eqList === "cancelled" ? "" : "<div class=\"wm-track seg2 tl-sort\" role=\"group\" aria-label=\"Sort the " + what + " by\"><span aria-hidden=\"true\" class=\"thumb\" id=\"tl-thumb\"" + (s ? " data-at=\"right\"" : "") + "></span>" +
      [["", "Event date"], ["new", eqList === "enq" ? "Newest in" : "Newest"]].map(([k, w]) => "<button type=\"button\" data-do=\"tl-sort\" data-sort=\"" + k + "\" data-fid=\"tl-sort-" + (k || "event") + "\" aria-pressed=\"" + (s === k) + "\">" + w + "</button>").join("") + "</div>") +
    "<div id=\"tl-body\">" + tlBody() + "</div>";
}
/** Under the switch (version 59): the key, the open enquiries by event date or newest in, and the row for the closed ones. */
function tlBody() {
  if (eqList === "cancelled") return cxBody();
  if (eqList !== "enq") return bkBody(eqList);
  const all = eqAll(), open = all.filter(e => e.kind === "new" || e.kind === "waiting");
  const n = k => all.filter(e => e.kind === k).length, closed = [["cancelled", "Cancelled"], ["booked", "Booked"]].filter(([k]) => n(k)).map(([k, w]) => w + " " + n(k));
  return (eqSort ? "" : "<p class=\"tl-key\"><span class=\"ev\">" + EQ_CAL + "Event</span> <span class=\"in\">" + EQ_INBOX + "Enquiry came in</span></p>") +      /* Newest in has no key (the picture) */
    "<ol class=\"tl\" aria-label=\"Open enquiries, " + (eqSort ? "newest first\">" + newestHtml(open) : "soonest event first\">" + eventHtml(open)) + "</ol>" +
    (closed.length ? "<button type=\"button\" class=\"tl-closed\" data-do=\"tl-closed\" data-fid=\"tl-closed\" aria-haspopup=\"dialog\">" + closed.join(" · ") + " <span aria-hidden=\"true\">›</span></button>" : "");
}
/** Event date: soonest first, from today down, by the event's month. */
function eventHtml(open, card, noun, empty) {
  card = card || eqCard;
  const today = todayIso(), thisMonth = monthNo(today);
  const byKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : a.name.localeCompare(b.name, "en-NZ", { sensitivity: "base" });
  const passed = open.filter(e => e.key && (e.day ? e.day < today : monthNo(e.month) < thisMonth)).sort(byKey);
  const coming = open.filter(e => e.key && !passed.includes(e)).sort(byKey), none = open.filter(e => !e.key).sort(byKey);
  const months = [];
  coming.forEach(e => { const k = monthNo(e.key); let g = months[months.length - 1]; if (!g || g.k !== k) months.push(g = { k, iso: e.key.slice(0, 7) + "-01", items: [] }); g.items.push(e); });
  const tp = dParts(today), mark = cls => "<i class=\"tl-mk " + cls + "\" aria-hidden=\"true\"></i>";
  let h = "<li class=\"tl-today\">" + mark("ring") + "<span>Today, " + tp.d + " " + tp.mo + "</span></li>";
  if (passed.length) h += "<li class=\"tl-month past\">" + mark("dot") + "<h3>Date passed</h3></li>" + passed.map(card).join("");
  let at = thisMonth - 1;
  months.forEach(g => {
    const gap = g.k - at - 1; if (gap > 0) h += "<li class=\"tl-gap\">" + gapWords(at < thisMonth ? g.k - thisMonth : gap, noun) + "</li>";
    h += "<li class=\"tl-month\">" + mark("dot") + "<h3>" + MONTHS[+g.iso.slice(5, 7) - 1] + " " + g.iso.slice(0, 4) + "</h3></li>" + g.items.map(card).join(""); at = g.k;
  });
  if (none.length) h += "<li class=\"tl-month\">" + mark("dot") + "<h3>No date yet</h3></li>" + none.map(card).join("");
  if (!open.length) h += "<li class=\"tl-gap\">" + (empty === undefined ? "No open enquiries." : esc(empty)) + "</li>";
  return h;
}
/* ---------- version 59: Newest in ----------
   The same cards by the day they came in, newest first (on one day the later tracker row first: the read gives the day only),
   under a heading for each day with how many came in. Which way is picked is kept on this device. */
let eqSort = (() => { try { return localStorage.getItem("wmhb2.eqSort") === "new" ? "new" : ""; } catch (e) { return ""; } })();
function newestHtml(open) {
  const today = todayIso(), groups = [];
  open.slice().sort((a, b) => (a.asked || "") < (b.asked || "") ? 1 : (a.asked || "") > (b.asked || "") ? -1 : b.q.row - a.q.row).forEach(e => {
    const g = groups[groups.length - 1]; if (g && g.day === (e.asked || "")) g.items.push(e); else groups.push({ day: e.asked || "", items: [e] });
  });
  return groups.map(g => {
    const d = g.day, now = d === today, words = !d ? "No date it came in" : (now ? "Today, " : d === addDays(today, -1) ? "Yesterday, " : "") + fmt(d) + (d.slice(0, 4) === today.slice(0, 4) ? "" : " " + d.slice(0, 4));
    return "<li class=\"tl-month tl-day" + (now ? " now" : "") + "\"><i class=\"tl-mk " + (now ? "ring" : "dot") + "\" aria-hidden=\"true\"></i><h3>" + words + "</h3><span class=\"tl-cnt\">" + g.items.length + " came in</span></li>" + g.items.map(eqCard).join("");
  }).join("") || "<li class=\"tl-gap\">No open enquiries.</li>";
}
SCREENS.enquiries = {
  narrow: true,
  side: () => "<span class=\"tl-open lp\">" + esc(listCount(eqList)) + "</span>",
  /* version 64: on a laptop the picker takes the title's place; on a phone the title stays for screen readers and the picker is under the bar */
  top: () => phone() ? null : headHtml("enquiries", null, SCREENS.enquiries.side()).replace("<h1>enquiries</h1>", pickHtml(true)),
  html: () => { pickOpen = false; return "<div class=\"tlw\" data-screen=\"enquiries\" id=\"tlw\"></div>"; },
  fill() {
    const host = $("#tlw"); if (host) host.innerHTML = timelineHtml();
    const side = $(".titlerow .tl-open"); if (side) side.outerHTML = this.side();
    const lap = $(".titlerow .tl-pickw"); if (lap) lap.outerHTML = pickHtml(true);
  }
};

/* ---------- version 64 (Aadil, 18 Dec 2026): Enquiries, Waiting on deposit, Booked ----------
   "Enquiries" at the top is a dropdown: Enquiries, then the next stage, Waiting on deposit, then Booked. The two new lists use
   the enquiries' layout: Event date | Newest, the line from today down, a card for each, a tap opens the client. They took the
   place of the Money tab's To chase and Clients, so Money is about the business. The tab's count stays enquiries only.
   - Waiting on deposit: every booking whose deposit isn't in. Newest is by the day the booking email went (not sent yet first).
     The card says when the email went and where the deposit is up to: due, overdue (amber), or late (red card).
   - Booked: the deposit is in. Events still to come, and past ones still open (a balance owing or a bond to give back). The pill
     says Paid or Part paid; the card says how much is paid, what is left and when, what is still to do. Newest is by the day
     the first payment came in.
   Which list is picked, and each list's Event date | Newest, are kept on this device. Version 67: Cancelled, the fifth (cxBody). */
const EQ_LISTS = [["enq", "Enquiries"], ["waiting", "Waiting on deposit"], ["booked", "Booked"], ["past", "Past events"], ["cancelled", "Cancelled"]];
const keptVal = (k, ok, d) => { try { const v = localStorage.getItem(k); return v != null && ok(v) ? v : d; } catch (e) { return d; } };
const keepVal = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let eqList = keptVal("wmhb2.eqList", v => EQ_LISTS.some(x => x[0] === v), "enq");
const bkSorts = { waiting: keptVal("wmhb2.eqSort.waiting", () => true, "new") === "new" ? "new" : "", booked: keptVal("wmhb2.eqSort.booked", () => true, "") === "new" ? "new" : "" };
const listSort = () => eqList === "enq" ? eqSort : bkSorts[eqList];
let pickOpen = false;

/** The bookings for a list, each with what its card and the timeline need. Version 65: an event that has been is on Past events
    only. Version 67: the cancelled ones are on Cancelled only. */
function bkAll(which) {
  return (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) }))
    .filter(x => which === "cancelled" ? x.f.cancelled : !x.f.cancelled && (which === "past" ? x.f.past : !x.f.past && (which === "waiting") === (x.f.stage === "waiting")))
    .map(x => {
      const day = x.f.date || null, inv = txt(x.b.invoice), sent = /^\d{4}-\d{2}-\d{2}$/.test(txt(x.b.invoiceSent)) ? x.b.invoiceSent : "";
      const paid = ((S.payBy || {})[inv] || []).filter(p => p.what === "Hire" && isoDay(p.date)).map(p => isoDay(p.date)).sort()[0] || "";
      return Object.assign(x, { day, month: null, key: day, name: txt(x.b.client), inv, asked: which === "waiting" ? sent : paid, sent });
    });
}
const listCount = k => { if (k === "enq") return eqAll().filter(e => e.kind === "new" || e.kind === "waiting").length + " open";
  const n = bkAll(k).length + (k === "cancelled" ? eqAll().filter(e => e.kind === "cancelled").length : 0); return n + " " + ({ waiting: "waiting", past: "past", cancelled: "cancelled" }[k] || "booked"); };
const listName = k => EQ_LISTS.find(x => x[0] === k)[1];

/* ---------- the picker ---------- */
const PICK_CHEV = "<svg class=\"tl-pc\" aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\"><path d=\"M6 9.5l6 6 6-6\"/></svg>";
const PICK_TICK = "<svg class=\"tl-ot\" aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\"><path d=\"M5.5 12.5l4.2 4.2L18.5 8\"/></svg>";
function pickHtml(lap) {
  const name = listName(eqList);
  /* on a laptop the button is the page's title (the h1); the menu sits beside it, not inside the heading */
  const btn = "<button type=\"button\" class=\"tl-pick" + (eqList === "waiting" ? " long" : "") + "\" data-do=\"tl-pick\" data-fid=\"tl-pick\" aria-haspopup=\"menu\" aria-expanded=\"" + pickOpen + "\" aria-controls=\"tl-menu\">" +
    "<span class=\"tl-pt\">" + esc(lap ? name.toLowerCase() : name) + "</span>" + PICK_CHEV + "<span class=\"sr\">. Show another list</span></button>";
  return "<div class=\"tl-pickw" + (lap ? " lap" : "") + "\">" + (lap ? "<h1 class=\"tl-h1\">" + btn + "</h1>" : btn) +
    "<div class=\"tl-menu\" id=\"tl-menu\" role=\"menu\" aria-label=\"Show\"" + (pickOpen ? "" : " hidden") + ">" + EQ_LISTS.map(([k, w]) =>
      "<button type=\"button\" class=\"tl-opt\" role=\"menuitemradio\" aria-checked=\"" + (k === eqList) + "\" data-do=\"tl-list\" data-list=\"" + k + "\" data-fid=\"tl-list-" + k + "\" tabindex=\"-1\">" +
      "<span class=\"tl-on\">" + w + "</span><span class=\"tl-oc\">" + esc(listCount(k)) + "</span>" + PICK_TICK + "</button>").join("") + "</div></div>";
}
function pickShow(open, focusOpt) {
  pickOpen = open;
  const btn = $("[data-do=tl-pick]"), box = $("#tl-menu"); if (!btn || !box) return;
  btn.setAttribute("aria-expanded", open);
  if (open) {
    box.hidden = false;
    if (!lessMotion()) box.animate([{ opacity: 0, transform: "translateY(-4px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 160, easing: "cubic-bezier(.23,1,.32,1)" });
    if (focusOpt) { const on = $(".tl-opt[aria-checked=true]", box) || $(".tl-opt", box); if (on) on.focus(); }
  } else box.hidden = true;
}
function pickList(k) {
  pickOpen = false;
  if (k === eqList) { pickShow(false); const b = $("[data-do=tl-pick]"); if (b) b.focus(); return; }
  eqList = k; keepVal("wmhb2.eqList", k);
  SCREENS.enquiries.fill();
  const body = $("#tl-body"); if (body) slideIn(body, EQ_LISTS.findIndex(x => x[0] === k) > 0 ? "r" : "l");
  const b = $("[data-do=tl-pick]"); if (b) b.focus();
  scrollTo(0, 0);
}
/* a tap anywhere else, or Escape, closes it; the arrow keys move between the lists */
document.addEventListener("click", e => { if (pickOpen && !(e.target.closest && e.target.closest(".tl-pickw"))) pickShow(false); }, true);
document.addEventListener("keydown", e => {
  if (!pickOpen || !$("#tl-menu")) return;
  const opts = $$("#tl-menu .tl-opt"), at = opts.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); pickShow(false); const b = $("[data-do=tl-pick]"); if (b) b.focus(); }
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = opts.length, i = at < 0 ? 0 : (at + (e.key === "ArrowDown" ? 1 : n - 1)) % n; opts[i].focus(); }
  else if (e.key === "Tab") pickShow(false);
}, true);

/* ---------- the two booking lists ---------- */
const BK_MAIL = "<svg class=\"tl-i in\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3.5 6.5l8.5 6.5 8.5-6.5\"/></svg>";
const BK_DOLLAR = '<path d="M15.5 7.5c-.8-1-2-1.5-3.5-1.5-2 0-3.5 1-3.5 2.7 0 3.8 7.5 2 7.5 5.9 0 1.8-1.6 2.9-3.8 2.9-1.6 0-3-.6-3.8-1.7M12 3.5v2.5M12 18v2.5"/>';
const BK_MONEY = "<svg class=\"tl-i mo\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\">" + BK_DOLLAR + "</svg>";
const BK_TODO = () => "<svg class=\"tl-i td\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\">" + QUICK_ICON.details + "</svg>";
const bkLine = (icon, words, cls) => " <span class=\"tl-d " + (cls || "") + "\">" + icon + "<span>" + esc(words) + "</span></span>";
/** Where the deposit is up to on a Waiting card: [words, tone]. tone: late (the card goes red), over (amber), "" (quiet). */
function bkDeposit(x) {
  const f = x.f, n = f.next, amt = n && n.amount != null ? money(n.amount) + " " : "", what = n ? n.what.toLowerCase() : "deposit", late = lateOf(x.b), hold = heldOf(x.b);
  if (late) return [late.what + " " + late.days + " " + eqPlural(late.days, "day") + " late", "late"];
  if (hold && hold.ended) return [hold.words, "over"];
  const due = n && (n.due || n.held);
  if (due) { const d = eqDays(todayIso(), due); return [amt + what + " due " + (d === 0 ? "today" : d === 1 ? "tomorrow" : fmt(due)), ""]; }
  return [amt + what + " to pay", ""];
}
/** What is paid on a Booked card: [words, tone]. tone: late (red), soon (amber), paid (green), "". page = without "x of y paid", which its bar says. */
function bkPaid(x, page) {
  const f = x.f, n = f.next, late = lateOf(x.b);
  if (f.free) return ["No hire fee", "paid"];
  if (!(f.total > 0)) return ["No total yet", ""];
  if (f.owing <= 0) return ["Paid in full, " + money(f.total), "paid"];
  const so = page ? "" : money(f.received) + " of " + money(f.total) + " paid. ";
  if (f.past) return [f.received > 0 ? so + money(f.owing) + " still owing" : "No deposit paid", "late"];      /* version 65: Past events */
  if (late) return [so + late.what + " " + late.days + " " + eqPlural(late.days, "day") + " late", "late"];
  if (n && n.due) { const d = eqDays(todayIso(), n.due); return [so + money(n.amount) + " " + (n.what === "Balance" ? "balance" : n.what.toLowerCase()) + " due " + (d === 0 ? "today" : d === 1 ? "tomorrow" : fmt(n.due)), d <= NEEDS.due ? "soon" : ""]; }
  return [so + money(f.owing) + " to pay", ""];
}
function bkCard(x) {
  const b = x.b, f = x.f, off = f.cancelled, waiting = !off && f.stage === "waiting" && !f.past, venue = venueUnknown(b.venue) ? "" : txt(b.venue), what = [txt(b.type), venue].filter(Boolean).join(", ");
  const e = { day: x.day, month: null }, box = x.day ? "<b>" + dParts(x.day).d + "</b> <span>" + dParts(x.day).mo + "</span>" : "<b>?</b> <span>no date</span>";
  let lines = "", late = false;
  if (off) {                                                         /* version 67: on Cancelled, when and why, and the refund */
    const r = num(b.refund), sent = txt(b.refundSent);
    lines += cxLine(cxWords(isoDay(b.cancelledOn), txt(b.cancelReason)), "tl-d");
    if (r > 0) lines += sent ? bkLine(BK_MONEY, "Refund " + money(r) + " sent" + (isoDay(sent) ? " " + dayMon(isoDay(sent)) : ""), "mo") : " <span class=\"tl-amb\">Refund " + money(r) + " to send</span>";
  } else if (waiting) {
    lines += bkLine(BK_MAIL, bkMail(x, d => dParts(d).d + " " + dParts(d).mo), "in");
    const dp = bkDeposit(x); late = dp[1] === "late";
    lines += dp[1] === "late" ? " <span class=\"tl-due\">⚠ " + esc(dp[0]) + "</span>" : dp[1] === "over" ? " <span class=\"tl-amb\">" + esc(dp[0]) + "</span>" : bkLine(BK_MONEY, dp[0], "mo");
  } else {
    const pd = bkPaid(x); late = pd[1] === "late";
    lines += bkLine(BK_MONEY, pd[0], "mo" + (pd[1] ? " " + pd[1] : ""));
    if (f.past && f.bond === "held") lines += " <span class=\"tl-amb\">Bond to give back, " + money(f.bondHeld) + "</span>";
    else if (f.bond === "due" && !f.past) lines += bkLine(BK_MONEY, "Bond not in yet", "mo");      /* version 69: never late, and nothing after the event */
    const i = !f.past && (S.items || []).find(y => y.id === "b" + b.row), left = i && todoNames(i);
    if (left) lines += bkLine(BK_TODO(), "To do: " + left, "td");
  }
  const pill = off ? ["cancelled", "Cancelled"] : waiting ? ["dep", "Waiting"] : bkPill(f);
  return "<li class=\"tl-it\"><button type=\"button\" class=\"tl-card bk" + (late ? " due" : "") + "\" data-do=\"bk-open\" data-row=\"" + b.row + "\" data-fid=\"bk-" + b.row + "\" aria-haspopup=\"dialog\">" +
    "<span class=\"tl-box" + (waiting || off ? "" : " solid") + "\"><small>Event</small> " + box + "</span> " +
    "<span class=\"tl-mid\"><span class=\"tl-n\">" + esc(x.name) + (x.inv ? " <span class=\"tl-inv\">" + esc(x.inv) + "</span>" : "") + "</span> " + (what ? "<span class=\"tl-s\">" + esc(what) + "</span> " : "") +
    "<span class=\"tl-d ev\">" + EQ_CAL + "<span>" + esc(x.day ? fmt(x.day) + ", " + eqWhen(x.day) : "No date yet") + "</span></span>" + lines + "</span> " +
    "<span class=\"tl-st tl-" + pill[0] + "\">" + pill[1] + "</span></button></li>";
}
/** Newest: by the day the booking email went (Waiting) or the first payment came in (Booked), newest first, under a heading for each day. */
function bkNewest(list, which) {
  const today = todayIso(), groups = [], none = list.filter(x => !x.asked).sort((a, b) => b.b.row - a.b.row);
  list.filter(x => x.asked).sort((a, b) => a.asked < b.asked ? 1 : a.asked > b.asked ? -1 : b.b.row - a.b.row).forEach(x => {
    const g = groups[groups.length - 1]; if (g && g.day === x.asked) g.items.push(x); else groups.push({ day: x.asked, items: [x] });
  });
  const word = which === "waiting" ? "sent" : "booked";
  const head = (words, now, n) => "<li class=\"tl-month tl-day" + (now ? " now" : "") + "\"><i class=\"tl-mk " + (now ? "ring" : "dot") + "\" aria-hidden=\"true\"></i><h3>" + esc(words) + "</h3>" + (n ? "<span class=\"tl-cnt\">" + n + " " + word + "</span>" : "") + "</li>";
  const noneHtml = none.length ? head(which === "waiting" ? "Booking email not sent yet" : "No payment date", false, 0) + none.map(bkCard).join("") : "";
  const dated = groups.map(g => { const d = g.day, now = d === today, words = (now ? "Today, " : d === addDays(today, -1) ? "Yesterday, " : "") + fmt(d) + (d.slice(0, 4) === today.slice(0, 4) ? "" : " " + d.slice(0, 4));
    return head(words, now, g.items.length) + g.items.map(bkCard).join(""); }).join("");
  return (which === "waiting" ? noneHtml + dated : dated + noneHtml);
}
function bkBody(which) {
  const list = bkAll(which), s = bkSorts[which], empty = which === "waiting" ? "Nobody is waiting on a deposit." : "No bookings with the deposit in yet.";
  const key = s ? "" : "<p class=\"tl-key\"><span class=\"ev\">" + EQ_CAL + "Event</span> " + (which === "waiting" ? "<span class=\"in\">" + BK_MAIL + "Booking email</span> " : "") + "<span class=\"in\">" + BK_MONEY + (which === "waiting" ? "Deposit" : "Payments") + "</span></p>";
  return key + "<ol class=\"tl\" aria-label=\"" + listName(which) + ", " + (which === "past" ? "most recent first\">" + pastHtml(list) : s ? "newest first\">" + (bkNewest(list, which) || "<li class=\"tl-gap\">" + empty + "</li>") : "soonest event first\">" + eventHtml(list, bkCard, which === "waiting" ? "with nobody waiting" : "with no bookings", empty)) + "</ol>";
}

/** Version 65: Past events, the most recent first under a heading for each month; anything still open first, under Still to finish. */
function pastHtml(list) {
  const recent = (a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : a.name.localeCompare(b.name, "en-NZ", { sensitivity: "base" });
  const open = list.filter(x => bkLeft(x.f)).sort(recent);
  let h = open.length ? tlHead("Still to finish") + open.map(bkCard).join("") : "", at = "";
  list.filter(x => !bkLeft(x.f)).sort(recent).forEach(x => { const m = x.day.slice(0, 7); if (m !== at) { at = m; h += tlHead(MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4)); } h += bkCard(x); });
  return h || "<li class=\"tl-gap\">No past events yet.</li>";
}

const tlHead = words => "<li class=\"tl-month\"><i class=\"tl-mk dot\" aria-hidden=\"true\"></i><h3>" + esc(words) + "</h3></li>";

/* ---------- version 67 (Aadil, 21 Dec 2026): Cancelled, the fifth list ----------
   Cancelled bookings under Bookings, then cancelled enquiries under Enquiries, each newest cancel first (Clients "Cancelled on",
   Enquiries "Closed on"); those with no day kept go last, soonest event first. A booking's card opens its page, where it can be
   set back; an enquiry's opens its page, as from Cancelled and booked. An enquiry that became a booking is booked, not here. */
/** "Cancelled Mon 21 Dec: Price", "Cancelled: Price" or "Cancelled Mon 21 Dec"; "" with neither kept. */
const cxWords = (day, why) => day || why ? "Cancelled" + (day ? " " + fmt(day) : "") + (why ? ": " + why : "") : "";
/** An enquiry's why, as version 66 says it: the reason, and the words typed with Other after a comma. "" with no reason. */
const eqWhy = q => txt(q.lostReason) ? txt(q.lostReason) + (txt(q.lostNote) ? ", " + txt(q.lostNote) : "") : "";
/** The line with the cross: cls "tl-d" on a card, "la-d" on a page. */
const cxLine = (words, cls) => words ? " <span class=\"" + cls + " in\">" + etSvg("cross", "tl-i in", 16) + "<span>" + esc(words) + "</span></span>" : "";
const cxDay = x => isoDay(x.q ? x.q.closedOn : x.b.cancelledOn);
function cxBody() {
  const order = (a, b) => { const p = cxDay(a), q = cxDay(b), ka = a.key || "~", kb = b.key || "~";
    return p !== q ? (!p ? 1 : !q ? -1 : p < q ? 1 : -1) : ka !== kb ? (ka < kb ? -1 : 1) : a.name.localeCompare(b.name, "en-NZ", { sensitivity: "base" }); };
  const bks = bkAll("cancelled").sort(order), eqs = eqAll().filter(e => e.kind === "cancelled").sort(order);
  return "<ol class=\"tl\" aria-label=\"Cancelled, newest first\">" + (bks.length ? tlHead("Bookings") + bks.map(bkCard).join("") : "") + (eqs.length ? tlHead("Enquiries") + eqs.map(eqCard).join("") : "") +
    (bks.length || eqs.length ? "" : "<li class=\"tl-gap\">Nothing has been cancelled.</li>") + "</ol>";
}

/* ---------- Cancelled and Booked: a plain list ---------- */
function openClosed() {
  const all = eqAll(), row = e => {
    const pill = e.kind === "booked" && e.booking && txt(e.booking.invoice) ? txt(e.booking.invoice) : EQ_PILL[e.kind];
    return "<button type=\"button\" class=\"eqc-row\" data-do=\"eqc-open\" data-row=\"" + e.q.row + "\" data-fid=\"eqc-" + e.q.row + "\" aria-haspopup=\"dialog\"><span class=\"eqc-t\"><span class=\"eqc-n\">" + esc(e.name) + "</span> " +
      "<span class=\"eqc-s\">" + esc([txt(e.q.type), e.day ? fmt(e.day) : e.month ? dParts(e.month).mo + " " + dParts(e.month).y : ""].filter(Boolean).join(", ")) + "</span></span> <span class=\"tl-st tl-" + e.kind + "\">" + esc(pill) + "</span></button>";
  };
  const part = (k, w) => { const list = all.filter(e => e.kind === k).sort((a, b) => (b.asked || "") < (a.asked || "") ? -1 : 1); return list.length ? "<h3 class=\"sh\">" + w + "</h3><div class=\"eqc\">" + list.map(row).join("") + "</div>" : ""; };
  show("eqclosed", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Cancelled and booked</h2><p class=\"sub\">A cancelled enquiry can be set back to New from its sheet.</p>" + part("cancelled", "Cancelled") + part("booked", "Booked"));
  dlg.setAttribute("aria-label", "Cancelled and booked enquiries");
}

/* ---------- look A: the enquiry's sheet ---------- */
/** How to reach them, from the contact and how they got in touch: a phone (Call and Text), an email, an Instagram handle. */
function reachOf(q) {
  const src = sourceOf(q, true), contact = txt(q.contact), handle = txt(src.handle), both = contact + " " + handle;
  const digits = v => (v.match(/\d/g) || []).length;
  const phoneAt = v => { const m = /(\+?\d[\d\s().-]{5,}\d)/.exec(v); return m && digits(m[1]) >= 7 && digits(m[1]) <= 15 ? m[1].trim() : ""; };
  const phone = (["Text or call", "WhatsApp"].includes(src.source) && phoneAt(handle)) || phoneAt(contact);
  const email = (/[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}/.exec(both) || [])[0] || "";
  const insta = (src.source === "Instagram" && handle ? handle : /instagram/i.test(contact) ? (/@([A-Za-z0-9._]{1,30})/.exec(contact) || [])[0] || "" : "").replace(/^@/, "");
  return { phone, email, insta, shown: phone || email || (insta ? "@" + insta : "") || contact };
}
const LA_ICON = {
  call: "<path d=\"M6.6 3.5h2.6l1.4 4-2 1.4a12 12 0 0 0 6.5 6.5l1.4-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z\"/>",
  text: "<path d=\"M5 4.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-4.5 3.5v-3.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z\"/>",
  email: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3.5 6.5l8.5 6.5 8.5-6.5\"/>",
  insta: "<rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/><circle cx=\"17.2\" cy=\"6.8\" r=\".6\"/>"
};
/** The buttons that reach them: Call and Text with a number, Instagram instead of Text with only a handle, Email with an email. */
function reachButtons(q) {
  const r = reachOf(q), btns = [];
  const a = (k, words, href, said) => btns.push("<a class=\"la-act wm-card\" href=\"" + esc(href) + "\"" + (/^https:/.test(href) ? " target=\"_blank\" rel=\"noopener\"" : "") + " data-do=\"la-reach\" data-row=\"" + q.row + "\" data-fid=\"la-" + k + "\" aria-label=\"" + esc(said) + "\">" +
    "<svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\">" + LA_ICON[k] + "</svg><span>" + words + "</span></a>");
  if (r.phone) { a("call", "Call", "tel:" + telOf(r.phone), "Call " + r.phone); a("text", "Text", "sms:" + telOf(r.phone), "Text " + r.phone); }
  else if (r.insta) a("insta", "Instagram", "https://instagram.com/" + encodeURIComponent(r.insta), "Open @" + r.insta + " on Instagram");
  if (r.email) a("email", "Email", "mailto:" + r.email, "Email " + r.email);
  return btns.length ? "<div class=\"la-acts n" + btns.length + "\">" + btns.join("") + "</div>" : "<p class=\"none\">No number or email to reach them on yet.</p>";
}
/* ---------- version 50: the enquiry's sheet as a timeline (Aadil's pick C) ----------
   Under the top (kicker, status pill, name, the two dates, how they got in touch), three steps on one rail: New, Waiting on
   response, Book client. Only the step it is at is open; a step it has passed closes to one line that says what happened, and
   tapping that line sets the status back to it. Book client's key is always at the bottom. Cancel enquiry is a red link under
   everything; tapping it swaps that row for the question, and what was just done (with Undo) takes the row for 10 seconds.
   What is saved is version 44's and 46's: the statuses New, Waiting on response and Cancelled, and "Last reached out". The one
   change (asked 10 Dec): Call or Text on a New enquiry also moves it to Waiting on response, in the one save that stamps the day. */
/* laSaid = {id, text, undo, kind}: what was just done (undo: {status, lastReached} to put back, or null).
   laAsk = the enquiry row whose "Cancel …?" question is open. laHow = how an enquiry was last reached from this phone today.
   laWhy = the reason picked in that question (version 55): the tracker's Lost reason list, and one is needed to cancel.
   laNote = the words typed with Other (version 66), kept while the question is open. */
let laSaid = null, laAsk = 0, laUndoTimer = 0, laHow = {}, laWhy = "", laNote = "";
const LA_UNDO_MS = 10000;                   /* what was done, with Undo, stays about 10 seconds */
const laFirst = q => calendarName(txt(q.name)) || txt(q.name);
/** "Book Mele in": the first name (a contact in brackets counts), or "them" for two people or a business. */
function bookWho(q) {
  const name = txt(q.name), kind = kindOfType(q.type), contact = contactOf(name);
  if (contact) return contact.split(/\s+/)[0];
  if (/&|\+|\band\b/i.test(name) || (kind && kind.names.includes("Corporate"))) return "them";
  return name.split(/\s+/)[0] || "them";
}
const ET_ICON = {
  inbox: '<path d="M3.5 13.5l2.6-7.2a1.5 1.5 0 0 1 1.4-1h9a1.5 1.5 0 0 1 1.4 1l2.6 7.2V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3.5 18zM3.5 13.5h4.6l1.4 2.2h5l1.4-2.2h4.6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  book: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15.2l2 2 4-4"/>',
  money: BK_DOLLAR,
  check: '<path d="M5.5 12.5l4.2 4.2L18.5 8"/>',
  arrow: '<path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/>',
  cross: '<path d="M7 7l10 10M17 7L7 17"/>'
};
const etSvg = (k, cls, n) => "<svg class=\"" + cls + "\" width=\"" + (n || 20) + "\" height=\"" + (n || 20) + "\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">" + ET_ICON[k] + "</svg>";
const EQ_SHEET_PILL = { new: "New", waiting: "Waiting", due: "No reply", cancelled: "Cancelled", booked: "Booked" };
/** The top's date line: "Sat 20 Feb 2027" bold, "in 10 weeks" quiet; then "Came in Mon 7 Dec, 3 days ago". */
function laDates(e, more) {
  const ev = e.day ? "<b>" + esc(fmt(e.day) + " " + dParts(e.day).y) + "</b> <span class=\"la-w\">" + esc(eqWhen(e.day)) + "</span>" : esc(e.month ? "Month only, " + MONTHS[dParts(e.month).m] + " " + dParts(e.month).y : "No date yet");
  const came = e.asked ? "Came in " + fmt(e.asked) + ", " + agoWords(Math.max(0, eqDays(e.asked, todayIso()))) : "";
  return "<p class=\"la-dates\"><span class=\"la-d ev\">" + EQ_CAL + "<span>" + ev + "</span></span>" + (came ? " <span class=\"la-d in\">" + EQ_INBOX + "<span>" + esc(came) + "</span></span>" : "") + (more || "") + "</p>";
}
/** The quiet line under a step's title, for where the enquiry is up to. */
function etLines(q, e, f) {
  const today = todayIso(), last = isoDay(q.lastReached), how = laHow[q.row] && laHow[q.row].day === today && last === today ? laHow[q.row].how : "";
  const came = e.asked ? "Came in " + fmt(e.asked) + ", " + agoWords(Math.max(0, eqDays(e.asked, today))) : "Came in";
  const reached = how === "call" ? "Called today" : how === "text" ? "Texted today" : how === "email" ? "Emailed today" : how === "insta" ? "Messaged today" : how === "replied" ? "Replied today"
    : last ? "Reached out " + (last === today ? "today" : fmt(last)) : e.asked ? "Came in " + fmt(e.asked) : "Reached out";
  const lastWords = f && f.last ? "Last reached out " + fmt(f.last) : f ? "Came in " + fmt(f.base) : "";
  const inv = e.booking && txt(e.booking.invoice);
  return {
    new: e.kind === "new" || e.kind === "cancelled" ? came : reached,
    waiting: e.kind === "booked" ? "They said yes" : e.kind === "waiting" ? (f && f.due ? "No reply for " + f.days + " " + eqPlural(f.days, "day") + ". " + lastWords : f ? "Follow up " + fmt(addDays(f.base, FOLLOW_DAYS)) + " if it stays quiet" : "") : "After you reach out",
    book: e.kind === "booked" ? "Booked" + (inv ? " as " + inv : "") : "When they say yes"
  };
}
/** The three follow-up pips: a day each, red once the follow-up is due. */
function etPips(f) {
  const n = f ? Math.min(FOLLOW_DAYS, f.days) : 0, due = !!(f && f.due), left = FOLLOW_DAYS - n;
  const words = due ? "Follow-up due" : left + " " + eqPlural(left, "day") + " to go";
  return "<div class=\"et-pips" + (due ? " due" : "") + "\" role=\"img\" aria-label=\"" + esc(words) + "\">" + [0, 1, 2].map(i => "<i" + (i < n ? " class=\"on\"" : "") + "></i>").join("") + "<span aria-hidden=\"true\">" + words + "</span></div>";
}
/** The dark key beside Followed up: the same way to reach them again (a link, so it opens Messages, Instagram or email). */
function etAgain(q) {
  const r = reachOf(q), link = (k, words, href) => "<a class=\"k k-dark et-again\" href=\"" + esc(href) + "\"" + (/^https:/.test(href) ? " target=\"_blank\" rel=\"noopener\"" : "") + " data-do=\"la-reach\" data-how=\"" + k + "\" data-row=\"" + q.row + "\" data-fid=\"la-again\">" + "<svg class=\"et-ai\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">" + LA_ICON[k] + "</svg>" + "<span>" + words + "</span></a>";
  if (r.phone) return link("text", "Text again", "sms:" + telOf(r.phone));
  if (r.insta) return link("insta", "Message again", "https://instagram.com/" + encodeURIComponent(r.insta));
  if (r.email) return link("email", "Email again", "mailto:" + r.email);
  return "";
}
/** One step on the rail. state: done, now, next or off (cancelled). back = the status a tap on its line sets it back to. */
function etStep(key, title, icon, state, line, body, back, opts) {
  const late = opts && opts.late, open = state === "now" || !!(opts && opts.keep);      /* late: true (red) or "over" (amber, version 65) */
  const head = "<span class=\"et-n\">" + etSvg(icon, "et-ic") + etSvg("check", "et-ck") + "</span><span class=\"et-t\">" + title + "</span><span class=\"et-m\">" + esc(line) + "</span>";
  const h = back ? "<button type=\"button\" class=\"et-h\" data-do=\"et-back\" data-status=\"" + back + "\" data-fid=\"et-" + key + "\">" + head + "<span class=\"sr\">. Set it back to " + title + "</span></button>"
    : "<div class=\"et-h\">" + head + "</div>";
  return "<section class=\"et-s\" data-k=\"" + key + "\" data-s=\"" + state + "\"" + (late ? " data-late=\"" + late + "\"" : "") + ">" + h +
    (open && body ? "<div class=\"et-b\"><div class=\"et-pad\">" + body + "</div></div>" : "") + "</section>";
}
function lookAHtml(q) {
  const e = eqAll().find(x => x.q.row === q.row) || { q, kind: eqKind(q), day: parseLoose(q.date), month: eqMonth(q.date), asked: isoDay(q.received), venue: "", follow: followOf(q), booking: null };
  const f = e.follow, due = !!(f && f.due), what = [txt(q.type), e.venue].filter(Boolean).join(", "), r = reachOf(q);
  const gd = e.day && S.gb.get(e.day), full = !!gd && gd.live, src = sourceOf(q, true), k = e.kind, off = k === "cancelled";
  const pillKey = k === "waiting" && due ? "due" : k, lines = etLines(q, e, f);
  const at = k === "booked" ? 3 : k === "waiting" ? 1 : k === "new" ? 0 : -1, st = i => off ? "off" : i < at ? "done" : i === at ? "now" : "next";
  const again = etAgain(q), notes = (k === "new" || k === "waiting") && "notes" in q;      /* version 59: no Notes heading, no switch */
  const lost = off && txt(q.lostReason) ? cxWords(isoDay(q.closedOn), eqWhy(q)) : "";      /* version 66 */
  const newBody = reachButtons(q) + "<button type=\"button\" class=\"linkbtn et-replied\" data-do=\"et-replied\" data-row=\"" + q.row + "\" data-fid=\"et-replied\">I’ve already replied</button>";
  const waitBody = etPips(f) + "<div class=\"et-two" + (again ? "" : " one") + "\"><button type=\"button\" class=\"k k-ivory\" data-do=\"la-follow\" data-row=\"" + q.row + "\" data-fid=\"la-follow\">Followed up</button>" + again + "</div>";
  const bookBody = "<button class=\"k " + (k === "new" ? "k-dark" : "k-gold") + " wide et-book\" type=\"button\" data-do=\"cs-keen\" data-who=\"q" + q.row + "\" data-fid=\"cs-keen\"><span>Book " + esc(bookWho(q)) + " in</span>" + etSvg("arrow", "et-ar") + "</button>";
  const backTo = (i, status) => off || (st(i) === "done" && k !== "booked") ? status : "";
  return "<div class=\"pk-k et-k\">Enquiry <span class=\"eq-pill\" data-s=\"" + pillKey + "\"><i aria-hidden=\"true\"></i>" + EQ_SHEET_PILL[pillKey] + "</span></div>" +
    "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(q.name) + "</h2>" + (what ? "<p class=\"sub\">" + esc(what) + "</p>" : "") +
    laDates(e, cxLine(lost, "la-d")) +
    "<div class=\"la-how\">" + sourceTag(src, "q" + q.row) + (r.shown && r.shown !== src.source ? " <span class=\"la-c\">" + esc(r.shown) + "</span>" : "") + "</div>" +
    (notes ? cnSwitch(q) + "<div id=\"la-steps\"" + (laSide ? " hidden" : "") + ">" : "") +
    (full ? "<div class=\"warn\">Both guestbooks are out on " + fmt(e.day) + ". Check before booking " + esc(withoutBrackets(q.name)) + ".</div>" : "") +
    "<div class=\"et" + (off ? " off" : "") + "\" id=\"et\" role=\"group\" aria-label=\"Where this enquiry is up to\">" +
      etStep("new", "New", "inbox", st(0), lines.new, newBody, backTo(0, "New")) +
      etStep("waiting", "Waiting on response", "clock", st(1), lines.waiting, waitBody, backTo(1, "Waiting on response"), { late: k === "waiting" && due }) +
      etStep("book", "Waiting on deposit", "money", st(2), lines.book, off || k === "booked" ? "" : bookBody, "", { keep: !off && k !== "booked" }) +
      etStep("booked", "Booked", "book", off ? "off" : "next", "When the deposit is in") +      /* version 65: never opens on an enquiry */
    "</div><div class=\"et-cx\" id=\"et-cx\">" + etCxHtml(q) + "</div>" + (notes ? "</div>" + cnSide(q) : "");
}
/** The row under everything: what was just done (with Undo), the cancel question, or the red Cancel enquiry link. */
const laSaidHtml = s => "<div class=\"et-said\" role=\"status\">" + etSvg("check", "et-sc", 18) + "<span" + (s.kind === "cancel" ? " class=\"et-cut\"" : "") + ">" + esc(s.text) + "</span>" +
  (s.undo ? "<button type=\"button\" class=\"la-undo\" data-do=\"la-undo\" data-fid=\"la-undo\">Undo</button>" : "") + "<u aria-hidden=\"true\"></u></div>";
function etCxHtml(q) {
  const id = "q" + q.row, s = laSaid && laSaid.id === id ? laSaid : null, k = eqKind(q);
  if (s) return laSaidHtml(s);
  if (laAsk === q.row) return "<div class=\"la-ask\" id=\"la-ask\" role=\"alertdialog\" aria-labelledby=\"la-ask-h\" aria-describedby=\"la-ask-p\"><p class=\"la-ask-h\" id=\"la-ask-h\">Cancel " + esc(laFirst(q)) + "’s enquiry?</p>" +
    "<p class=\"la-ask-p\" id=\"la-ask-p\">It leaves the Timeline and goes into Cancelled. You can set it back to New any time.</p>" + laWhyHtml() +
    "<div class=\"la-ask-b\"><button type=\"button\" class=\"btn la-keep\" data-do=\"la-keep\" data-fid=\"la-keep\">Keep it</button><button type=\"button\" class=\"la-yes\" data-do=\"la-yes\" data-fid=\"la-yes\">Yes, cancel</button></div></div>";
  if (k === "cancelled") return "<button type=\"button\" class=\"linkbtn et-restore\" data-do=\"et-back\" data-status=\"New\" data-fid=\"et-restore\">Set back to New</button>";
  if (k === "booked") return "";
  return "<button type=\"button\" class=\"et-cancel\" data-do=\"et-cancel\" data-fid=\"et-cancel\" aria-haspopup=\"true\">" + etSvg("cross", "et-x", 18) + "<span>Cancel enquiry</span></button>";
}
/* ---------- version 65 (Aadil, 20 Dec 2026): a booking's page on the Enquiries tab ----------
   A booking opened from this tab (its card, a booked row in Cancelled and booked, search on this tab) gets the enquiry's page
   with a booking's facts: the same head, Steps | Details (Details is the client card), and four steps on one rail: New,
   Waiting on response, Waiting on deposit, Booked. The step it is at is open, and each tap in it saves at once by Confirm's
   save (bkSave, client.js): Deposit in and Log payment the amount in the box, the bond tick, Remove once the row has asked.
   Ticked steps aren't buttons: a booking isn't set back. Cancel booking opens the cancel sheet, for an event still to come.
   Version 67: a cancelled booking gets the page too, with its rail off (bkCxHtml below). */
/** Something still to finish on a booking: a balance owing or a bond held. A bond never paid is not (version 69: it is optional). */
const bkLeft = f => f.owing > 0 || f.bond === "held";
/** The pill by where the money is: [key, words]. Done once the event has been and nothing is left. */
function bkPill(f) {
  if (f.past && !bkLeft(f)) return ["done", "Done"];
  if (f.free) return ["free", "Free event"];
  if (f.stage === "waiting") return ["dep", "Waiting on deposit"];
  return f.owing > 0 ? ["part", "Part paid"] : ["paid", "Paid"];
}
/** "Booking email sent 19 Dec, yesterday" (day = how its day is written), "Booking email drafted, not sent yet", "Booking email not sent yet". */
const bkMail = (x, day) => x.sent ? "Booking email sent " + day(x.sent) + ", " + agoWords(Math.max(0, eqDays(x.sent, todayIso()))) : txt(x.b.emailDraft) ? "Booking email drafted, not sent yet" : "Booking email not sent yet";
/** Version 69: an email not made yet on the booking's page, with the key that opens its sheet. */
const bkEmailKey = (words, fid, label) => "<div class=\"bk-em\"><p class=\"bk-em-p\">" + words + "</p><button class=\"k k-ivory wide et-book\" type=\"button\" data-do=\"" + fid + "\" data-fid=\"" + fid + "\"" + (held && held.saving ? " disabled" : "") + ">" + label + "</button></div>";
/** "Priya is booked.", or "Ella and Noah are booked." for two people or a business. */
const bkWho = b => { const w = bookWho({ name: txt(b.client), type: b.type }); return w === "them" ? withoutBrackets(txt(b.client)) + " are booked." : w + " is booked."; };
function bkPage(b) {
  const f = moneyOf(b), off = f.cancelled, inv = txt(b.invoice), sent = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? b.invoiceSent : "", x = { b, f, sent }, busy = held.saving;
  const q = txt(b.id) && (S.data.enquiries || []).find(e => txt(e.bookingId) === txt(b.id)), came = q && (isoDay(q.received) || parseLoose(q.received));
  const first = ((S.payBy || {})[inv] || []).filter(p => p.what === "Hire" && isoDay(p.date)).map(p => isoDay(p.date)).sort()[0];
  const dep = f.free || (off ? bkLive(b) : f).stage !== "waiting", total = f.total > 0, pill = off ? ["cancelled", "Cancelled"] : bkPill(f), at = !dep ? 2 : f.past && !bkLeft(f) ? 4 : 3;
  const st = i => off ? "off" : i < at ? "done" : i === at ? "now" : "next";
  const dp = bkDeposit(x), pd = bkPaid(x, true), hold = holdState("b" + b.row), pays = hirePays(b), c = contactRows(b, false)[0], tag = sourceTag(sourceOf(b, false));
  const what = [txt(b.type), venueUnknown(b.venue) ? "" : txt(b.venue)].filter(Boolean).join(", ");
  const key = (cls, fid, words, arrow) => "<button class=\"k " + cls + " wide et-book\" type=\"button\" data-do=\"bk-pay\" data-fid=\"" + fid + "\"" + (busy ? " disabled" : "") + "><span>" + (busy ? "Saving…" : words) + "</span>" + (arrow && !busy ? etSvg("arrow", "et-ar") : "") + "</button>";
  const link = (fid, tap, words) => "<button type=\"button\" class=\"linkbtn\" data-do=\"" + tap + "\" data-fid=\"" + fid + "\">" + words + "</button>";
  const depBody = !total ? "<div class=\"bk-links\">" + link("bk-details", "bk-det", "See Details") + "</div>"
    : payPart(b) + key("k-gold", "bk-deposit", "Deposit in", true) + (inv && !sent && !txt(b.emailDraft) && !off ? bkEmailKey("No booking email yet", "bk-email", "Make the booking email") : "") +
      "<div class=\"bk-links\">" + (sent || txt(b.emailDraft) ? link("bk-mail", "bk-det", "See the email") : "") +
      (heldOf(b) && !hold.open && !hold.said ? link("bk-hold", "hold-open", "Change due day") : "") + "</div>" + (hold.open || hold.said ? holdPart(b) : "");
  const bookBody = f.free ? "" : (bookedOffered(b) && !txt(b.bookedDraft) && !/^\d{4}-\d{2}-\d{2}$/.test(txt(b.bookedSent)) ? bkEmailKey("Locked in email not made yet", "bk-locked", "Make the locked in email") : "") +
    (total ? payPart(b) + (f.owing > 0 ? key("k-ivory", "bk-log", "Log payment") : "") : "") + bondPart(b, true) +
    "<h3 class=\"sh\" id=\"bk-pays\" tabindex=\"-1\">Payments so far</h3>" + (pays.length ? "<div class=\"hrows\">" + pays.map(p => historyRow(p, true)).join("") + "</div>" : "<p class=\"none\">Nothing logged yet.</p>");
  const lines = [came ? "Came in " + fmt(came) : q ? "Came in" : "Added as a booking", "Said yes",
    !dep ? (off ? "No deposit paid" : total ? dp[0] : "No total yet") : f.free ? "No deposit: a free event" : "Deposit in" + (first ? " " + fmt(first) : ""),
    !dep ? "When the deposit is in" : (f.past ? "Event was " + fmt(f.date) + ". " : "") + (!off ? pd[0] : f.free ? "No hire fee" : money(f.received) + " paid")];
  return "<div class=\"pk-k et-k\">" + esc(inv || "Booking") + " <span class=\"eq-pill\" data-s=\"" + pill[0] + "\"><i aria-hidden=\"true\"></i>" + pill[1] + "</span></div>" +
    "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(b.client) + "</h2>" + (what ? "<p class=\"sub\">" + esc(what) + "</p>" : "") +
    laDates({ day: f.date, month: null, asked: "" }, off ? cxLine(cxWords(isoDay(b.cancelledOn), txt(b.cancelReason)), "la-d") : dep ? "" : " <span class=\"la-d in\">" + BK_MAIL + "<span>" + esc(bkMail(x, fmt)) + "</span></span>") +
    (tag || c ? "<div class=\"la-how\">" + tag + (c ? " <span class=\"la-c\">" + esc(c[1]) + "</span>" : "") + "</div>" : "") +      /* how they got in touch: words here, changed in Details */
    cnSwitch(b, true) + "<div id=\"la-steps\"" + (laSide ? " hidden" : "") + "><div class=\"et" + (off ? " off" : "") + "\" id=\"et\" role=\"group\" aria-label=\"Where this booking is up to\">" +
      etStep("new", "New", "inbox", st(0), lines[0]) + etStep("waiting", "Waiting on response", "clock", st(1), lines[1]) +
      etStep("book", "Waiting on deposit", "money", st(2), lines[2], depBody, "", { late: !off && !dep && (dp[1] === "late" || (dp[1] === "over" && "over")) }) +
      etStep("booked", "Booked", "book", st(3), lines[3], bookBody, "", { late: !off && dep && pd[1] === "late" }) + "</div>" +
      "<div class=\"et-cx bk-cx\" id=\"et-cx\">" + bkCxHtml(b) + "</div></div>" +
    "<div id=\"bk-det\"" + (laSide ? "" : " hidden") + "><div class=\"bk-edit\">" + ciEdit + "</div>" + infoView(b, true) + "</div>";
}
/* ---------- version 67: a cancelled booking, set back ----------
   Its page has the rail off, the refund under it, and in Cancel booking's place "Set back to …": the list it will be on, from
   its money and date as if it weren't cancelled. Set back saves at once; it asks first, in the row, when another live booking
   now has its date or the refund was ticked as sent. The page says what was done in the said row, with Undo for 10 seconds, as
   the enquiry's does: Undo of a set back cancels it again as it was (the reason, the refund and both days), and Undo of a
   cancel made from the page sets it back. Its Money sheet and client sheet have the same link and question, and say it in
   their message line. */
const BK_LIVE = { cancelled: "", cancelReason: "", refund: "", refundSent: "", cancelledOn: "", status: "" };
const bkLive = b => moneyOf(Object.assign({}, b, BK_LIVE));
const bkBackTo = b => { const g = bkLive(b); return listName(g.past ? "past" : g.stage === "waiting" ? "waiting" : "booked"); };
/** The row under the rail (and under Cancelled on the Money and client sheets): what was just done (the page only), the set back
    question, the refund (the page only) and Set back, or Cancel booking for a live event still to come. */
function bkCxHtml(b) {
  const id = "b" + b.row, page = sheetPart === "steps", f = moneyOf(b);
  if (page && laSaid && laSaid.id === id) return laSaidHtml(laSaid);
  if (!f.cancelled) return page && !f.past ? "<button type=\"button\" class=\"et-cancel\" data-do=\"bk-cancel\" data-fid=\"bk-cancel\" aria-haspopup=\"dialog\">" + etSvg("cross", "et-x", 18) + "<span>Cancel booking</span></button>" : "";
  const r = num(b.refund), sent = txt(b.refundSent), on = isoDay(sent);
  const refund = !page ? "" : f.free ? "A free event: nothing was paid." : !(r > 0) ? "No refund to send." : "Refund " + money(r) + (sent ? " sent" + (on ? " " + fmt(on) : "") : " to send");
  return (refund ? "<p class=\"bk-rf\">" + esc(refund) + "</p>" : "") + (page && !f.free && r > 0 && !sent ? "<button type=\"button\" class=\"k k-ivory wide et-book\" data-do=\"bk-refund\" data-fid=\"bk-refund\">Refund sent</button>" : "") +
    (laAsk === id ? bkAskHtml(b) : "<button type=\"button\" class=\"linkbtn et-restore\" data-do=\"bk-restore\" data-fid=\"bk-restore\">Set back to " + bkBackTo(b) + "</button>");
}
/** Set back asks first with another live booking on its date now (the words newWarn has for it), or the refund ticked as sent. */
const bkClash = b => newWarn(txt(b.date), "b" + b.row, invNo(b));
function bkAskHtml(b) {
  const clash = bkClash(b), r = num(b.refund), sent = txt(b.refundSent), on = isoDay(sent);
  const lines = (clash ? [clash.words] : []).concat(sent ? [esc("The " + (r > 0 ? money(r) + " " : "") + "refund was ticked as sent" + (on ? " on " + fmt(on) : "") + ". Setting it back clears that. Their payments stay as they are logged, so check the money after.")] : []);
  return "<div class=\"la-ask\" id=\"la-ask\" role=\"alertdialog\" aria-labelledby=\"la-ask-h\" aria-describedby=\"la-ask-p\"><p class=\"la-ask-h\" id=\"la-ask-h\">Set it back to " + bkBackTo(b) + "?</p>" +
    "<div id=\"la-ask-p\">" + lines.map(l => "<p class=\"la-ask-p\">" + l + "</p>").join("") + "</div>" +
    "<div class=\"la-ask-b\"><button type=\"button\" class=\"btn la-keep\" data-do=\"la-keep\" data-fid=\"bk-keep\">Keep it cancelled</button><button type=\"button\" class=\"la-yes\" data-do=\"bk-yes\" data-fid=\"bk-yes\">Yes, set it back</button></div></div>";
}
/** One change from the row, saved at once: part = {restore: true}, {refundSent} or an Undo's {cancel} with keep. On the page the
    said row says it (undo = the part that puts it back); on the Money and client sheets, their message line once it has saved. */
function bkCxSave(id, part, words, undo) {
  const b = whoOf(id); if (!b) return;
  const arg = Object.assign({ kind: "booking", row: b.row, id: b.id, invoice: b.invoice }, part), c = part.cancel;
  const now = part.restore ? BK_LIVE : c ? { cancelled: "Yes", cancelReason: c.reason, refund: c.refund, refundSent: c.keep.refundSent, cancelledOn: c.keep.cancelledOn } : { refundSent: part.refundSent ? todayIso() : "" };
  const change = data => {
    const m = data.bookings.find(x => x.row === b.row);
    (part.remove || []).forEach(e => { const r = data.payments.find(y => y.row === e.row); if (r) r.removed = todayIso(); });      /* version 69: Undo of Deposit in */
    if (m) { if (!part.remove) Object.assign(m, now); recount(data, m.invoice); }
  };
  if (part.remove && held && held.id === id && held.pay === held.prefill) held.pay = held.prefill = "";      /* the box fills again with what is due now */
  if (sheetPart !== "steps") { save("saveClient", arg, change).then(res => { if (res && laOpen(id)) { openSheet(id, true, words); focusQuietly($("#dlg-title", dlg)); } }); return; }
  laSay(id, words, undo, "");
  const done = laNow(id, () => save("saveClient", arg, change).then(res => !!res));
  laInView(".et-said");      /* the page grows when it goes live again, so the row (and its Undo) is brought into view */
  if (undo) laFocusSaid(); else done.then(() => { if (laOpen(id)) focusQuietly($("#dlg-title", dlg)); });      /* after the answer's redraw */
}
function bkRestore(id) {
  const b = whoOf(id); if (!b || !moneyOf(b).cancelled) return;
  laAsk = 0;
  if (held && held.id === id) held.refundSent = null;          /* a Refund sent tick held on the Money sheet isn't for a live booking */
  bkCxSave(id, { restore: true }, "Set back to " + bkBackTo(b) + ".", { cancel: { reason: txt(b.cancelReason), refund: txt(b.refund) === "" ? "" : num(b.refund), keep: { refundSent: txt(b.refundSent), cancelledOn: isoDay(b.cancelledOn) } } });
}
/** Version 55: "Why didn't it go ahead?" with the tracker's Lost reason list. Without the list it isn't asked (as before). */
function laWhyHtml() {
  const list = settingsList("Lost reason"); if (!list.length) return "";
  return "<p class=\"la-why-h\" id=\"la-why-h\">Why didn’t it go ahead?</p>" + pickChips("la-why", list, laWhy, "Why didn’t it go ahead?", "la-why") +
    (list.some(isOther) ? "<div class=\"la-note\"" + (isOther(laWhy) ? "" : " hidden") + "><label class=\"la-why-h\" for=\"la-note\">What was the reason?</label>" +
      "<textarea class=\"inp long wm-card\" id=\"la-note\" rows=\"2\" maxlength=\"200\" data-fid=\"la-note\">" + esc(laNote) + "</textarea></div>" : "") +      /* version 66 */
    "<p class=\"la-why-e\" id=\"la-why-e\" role=\"alert\"></p>";
}
/** Version 66: the box, Keep it and Yes, cancel in view, above a phone's keyboard when it is up (as cnGrow keeps the notes' end),
    and 12 px inside the sheet's own bottom edge where it ends above the window (a laptop). */
function laNoteInView(smooth) {
  const box = $("#la-note", dlg), keys = $("#dlg .la-ask-b"); if (!box || !keys || box.parentNode.hidden) return;
  const v = visualViewport, d = dlg.getBoundingClientRect(), top = Math.max(v ? v.offsetTop : 0, d.top), bottom = Math.min(v ? v.offsetTop + v.height : innerHeight, d.bottom);
  const over = keys.getBoundingClientRect().bottom + 12 - bottom, room = box.parentNode.getBoundingClientRect().top - top;      /* never past the box's label */
  if (over > 0 && room > 0) dlg.scrollBy({ top: Math.min(over, room), behavior: smooth && !lessMotion() ? "smooth" : "auto" });
}
if (window.visualViewport) visualViewport.addEventListener("resize", () => { const a = document.activeElement; if (a && a.id === "la-note") laNoteInView(); });
dlg.addEventListener("input", e => { if (e.target.id === "la-note") laNote = e.target.value; });
/** The foot: anything that went wrong (what was done shows in the row above, version 50). */
function laFoot(id, wrong) {
  return "<div class=\"sfoot ci-vfoot la-foot\" id=\"sfoot\"><p class=\"said\" id=\"said\" role=\"status\"></p><p class=\"err\" id=\"err\" role=\"alert\">" + esc(wrong || "") + "</p></div>";
}
const laOpen = id => dlg.open && sheetKind === "client" && sheetFor === id && !!whoOf(id);
const laRedraw = id => { if (laOpen(id)) openSheet(id, true); };
/** The cancel row drawn again on its own (the timer's end, the question), so the rest of the sheet doesn't move. */
function etCxRedraw(id, focus) {
  const box = laOpen(id) && $("#et-cx", dlg), q = whoOf(id); if (!box || !q) return;
  const had = box.contains(document.activeElement);
  box.innerHTML = id[0] === "b" ? bkCxHtml(q) : etCxHtml(q);
  if (focus || had) { const el = $(focus || "[data-fid=et-cancel], [data-fid=et-restore], [data-fid=la-undo], [data-fid=bk-cancel], [data-fid=bk-restore]", box) || $("#dlg-title", dlg); if (el) focusQuietly(el); }
}
function laSay(id, text, undo, kind) {
  laSaid = { id, text, undo: undo || null, kind };
  clearTimeout(laUndoTimer);
  laUndoTimer = setTimeout(() => {                                   /* after about 10 seconds, Cancel enquiry comes back */
    if (!laSaid || laSaid.id !== id) return;
    laSaid = null; etCxRedraw(id);
  }, LA_UNDO_MS);
}
/** What is on screen just before a change, so the change can move from it: each step's state. */
function laSnap() { return { steps: $$("#dlg .et-s").map(x => x.dataset.s) }; }
/** After the sheet is drawn again: a step that opened grows in, a step that was passed fills its piece of the rail and draws its tick. */
function laMove(id, snap) {
  if (!snap || !laOpen(id)) return;
  const soft = !lessMotion();
  $$("#dlg .et-s").forEach((x, i) => {
    const was = snap.steps[i], now = x.dataset.s; if (!was || was === now) return;
    if (now === "done") { x.classList.add("et-grow"); void x.offsetWidth; x.classList.remove("et-grow"); }
    const body = $(".et-b", x);
    if (body && now === "now") {
      if (soft) { const h = body.offsetHeight; body.classList.add("et-anim"); body.animate([{ height: "0px", opacity: 0 }, { height: h + "px", opacity: 1 }], { duration: 300, easing: "cubic-bezier(.32,.72,0,1)" }).finished.then(() => body.classList.remove("et-anim"), () => body.classList.remove("et-anim")); }
      else body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
  });
  const said = $("#dlg .et-said"); if (said && soft) said.animate([{ opacity: 0, filter: "blur(3px)", transform: "translateY(4px)" }, { opacity: 1, filter: "blur(0)", transform: "none" }], { duration: 250, easing: "cubic-bezier(.23,1,.32,1)" });
}
/** Shows a change at once (save changes the copy, the sheet, the Timeline and the count straight away), then lets the answer confirm it quietly. */
function laNow(id, start) {
  const snap = laSnap(), done = start();
  laRedraw(id); laMove(id, snap);
  return done.then(ok => { if (ok === false) { if (laSaid && laSaid.id === id) laSaid = null; laRedraw(id); } return ok; });      /* didn't save: everything went back, and the foot says so */
}
/** Marks an open enquiry as reached out today (Text again, Followed up), or puts back what was there (restore, for Undo). */
function laReach(row, restore) {
  const q = enquiryAt(row), id = "q" + row; if (!q) return;
  const undoing = restore !== undefined; if (!undoing && !["new", "waiting"].includes(eqKind(q))) return;
  const to = undoing ? restore : todayIso();
  const get = () => isoDay((enquiryAt(row) || {}).lastReached), set = v => { const x = enquiryAt(row); if (x) x.lastReached = v; };
  return laNow(id, () => saveLatest("reach" + row, "reachedOut", Object.assign({ row, name: txt(q.name) }, undoing ? { restore } : {}), to, get, set));
}
/** Sets an enquiry's status at once; a tap while one saves waits its turn, and the newest wins (saveLatest). keep = Last reached
    out stays as it was (Undo, and a tap setting a step back); otherwise Waiting on response stamps today, as in version 44.
    lost (version 55) = { reason } for a cancel, and with keep (Undo) { reason, closedOn } as they were. A cancel's Closed on is
    today; any other status empties both, as the script does. Version 66: lost.note, the words typed with Other, the same way. */
function laStatus(row, status, keep, lost) {
  const q = enquiryAt(row), id = "q" + row; if (!q) return;
  const now = x => ({ status: txt(x.status) || "New", what: txt(x.what), lastReached: txt(x.lastReached), lostReason: txt(x.lostReason), closedOn: txt(x.closedOn), lostNote: txt(x.lostNote) });
  const before = now(q), cut = status === "Cancelled", back = keep && lost && typeof lost.closedOn === "string";
  const value = { status, what: cut ? "Cancelled" : "", lastReached: status === "Waiting on response" && !keep ? todayIso() : before.lastReached,
    lostReason: cut ? txt(lost && lost.reason) : "", closedOn: cut ? (back ? lost.closedOn : todayIso()) : "", lostNote: cut ? txt(lost && lost.note) : "" };
  const get = () => { const x = enquiryAt(row); return x ? now(x) : before; };
  const set = v => { const x = enquiryAt(row); if (x && v) Object.assign(x, v); };
  const arg = Object.assign({ row, name: txt(q.name), status }, keep ? { keep: true } : {}, cut && lost ? { reason: value.lostReason } : {}, cut && back ? { closedOn: lost.closedOn } : {}, value.lostNote ? { note: value.lostNote } : {});
  return laNow(id, () => saveLatest("status" + row, "setEnquiryStatus", arg, value, get, set));
}
/** What a change can put back: the status and Last reached out as they are now, and why and when it was cancelled (version 55). */
const laBefore = q => ({ status: txt(q.status) || "New", lastReached: isoDay(q.lastReached), lost: { reason: txt(q.lostReason), closedOn: isoDay(q.closedOn), note: txt(q.lostNote) } });
/** After a tap: focus on Undo (so a key user can take it back at once), or on the title. */
const laFocusSaid = () => { const u = $("#dlg [data-fid=la-undo]"); if (u) focusQuietly(u); };
/** Scrolls the sheet just enough to show part of it (the question, or a booking page's said row), smoothly unless Reduce Motion,
    once a step growing in (laMove) has its full height. */
const laInView = sel => Promise.all($$("#dlg .et-anim").flatMap(x => x.getAnimations().map(a => a.finished.catch(() => {})))).then(() => {
  const el = dlg.open && $("#dlg " + sel); if (el) el.scrollIntoView({ block: "nearest", behavior: !lessMotion() ? "smooth" : "auto" });
});
/** Opens the question in the row (at: the enquiry's row, or the booking's id); focus goes to its first key. */
function laAskOpen(id, at, focus) {
  laAsk = at; laSaid = null; clearTimeout(laUndoTimer);
  etCxRedraw(id, focus); laInView(".la-ask");
}
/** Closes the question; focus goes back to Cancel enquiry (or Set back). */
function laKeep() {
  const id = sheetFor; if (!laAsk) return;
  laAsk = 0; laNote = ""; etCxRedraw(id, "[data-fid=et-cancel], [data-fid=bk-restore]");
}
/* Escape (or the back gesture) closes the question first, not the sheet */
dlg.addEventListener("keydown", e => { if (e.key === "Escape" && laAsk && sheetKind === "client") { e.preventDefault(); e.stopPropagation(); laKeep(); } }, true);
dlg.addEventListener("cancel", e => { if (laAsk && sheetKind === "client") { e.preventDefault(); laKeep(); } });
/* ---------- version 59: call notes ----------
   An open enquiry's sheet gets Steps | Notes under its contact row (only when the tracker has the Enquiries "Notes" heading).
   Notes is one free box. It opens with the tracker's "Call notes" lines (or the six built in), Date and Venue filled from the
   enquiry, and nothing is saved until she types. Then it saves by itself: 1.5 seconds after the typing stops, and at once when
   the box is left, Steps is picked, the sheet closes or the page is put away. What hasn't saved yet stays on this device (by
   the enquiry's row and name) until it has. Nothing redraws the box while it has focus. Two phones: each save sends the notes
   this page last read or saved (was); when the tracker holds something else, both go in the box and that is saved.
   The notes are only ever a text box's value or text, never markup, and never logged. */
const CN_LINES = ["Date", "Time", "Venue", "Package", "Setup/Power", "Other notes"];
const NOTE_MOST = 5000;
const CN_ICON = "<svg class=\"tl-i cn-i\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><path d=\"M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM13.5 3.5v4h4M8.5 12.5h7M8.5 16h5\"/></svg>";
/** As callNotes_ in Code.gs: "\n" line endings, no control characters but new lines and tabs, nothing blank at the end. */
const noteText = v => String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\s+$/, "");
let laSide = "", laStale = false;           /* "notes" while Notes is picked (a fresh sheet opens on Steps); a redraw that waited for the box */
const cn = {};                              /* each enquiry's notes on this page, by "row name" */
const cnKey = q => q.row + " " + txt(q.name);
const cnStore = key => "wmhb2.notes" + (DEMO ? ".demo " : " ") + key;
const cnLabels = () => settingsList("Call notes").length ? settingsList("Call notes") : CN_LINES;
const cnTyping = () => { const a = document.activeElement; return !!a && a.id === "cn-box" && dlg.contains(a); };
/** The lines it opens with: "Label: " each, Date and Venue filled as the sheet's top shows them. */
function cnTemplate(q) {
  const day = parseLoose(q.date), month = day ? null : eqMonth(q.date), venue = venueIn(q.message).trim();
  const date = day ? fmt(day) + " " + dParts(day).y : month ? "Month only, " + MONTHS[dParts(month).m] + " " + dParts(month).y : "";
  return cnLabels().map(l => l + ": " + (l.toLowerCase() === "date" ? date : l.toLowerCase() === "venue" && !venueUnknown(venue) ? venue : "")).join("\n");
}
/**
 * This enquiry's notes on this page: text = what the box holds once typed in (null until then), was = the notes as this page
 * last read or saved them. Unsaved words from before (kept on this device) come back, and save. Once all is saved, the notes
 * follow the tracker again.
 */
function cnOf(q) {
  const key = cnKey(q), saved = q.notes == null ? "" : String(q.notes);
  let s = cn[key];
  if (!s) {
    s = cn[key] = { key, row: q.row, name: txt(q.name), text: null, was: saved, lost: [], line: null, at: 0, timer: 0, out: false, again: false, both: false };
    let kept = null; try { kept = JSON.parse(localStorage.getItem(cnStore(key)) || "null"); } catch (e) {}
    if (kept && typeof kept.text === "string") { s.text = kept.text; s.was = String(kept.was || ""); s.lost = Array.isArray(kept.lost) ? kept.lost.map(String) : []; cnSoon(s, 0); }
  } else if (s.text == null || (!s.out && !s.timer && !cnDirty(s))) { s.text = null; s.was = saved; }
  s.tpl = cnTemplate(q);
  return s;
}
/** Typed and not saved yet. The lines it opened with, typed back to as they were, don't count. */
const cnDirty = s => s.text != null && noteText(s.text) !== noteText(s.was) && !(!noteText(s.was) && noteText(s.text) === noteText(s.tpl));
const cnShown = s => dlg.open && sheetKind === "client" && sheetFor === "q" + s.row && !!$("#cn-box", dlg);
function cnKeep(s) { try { if (cnDirty(s)) localStorage.setItem(cnStore(s.key), JSON.stringify({ text: s.text, was: s.was, lost: s.lost })); else localStorage.removeItem(cnStore(s.key)); } catch (e) {} }
function cnSoon(s, ms) { clearTimeout(s.timer); s.timer = setTimeout(() => cnSave(s), ms); }
/** The line under the box: what happened last (Saving, Saved 12:41 pm, or why not), then the quiet words. */
function cnLine(s) {
  const l = s.line || {}, warn = l.kind === "warn";
  return (warn ? "" : etSvg("check", "cn-ck" + (l.kind === "ok" ? " ok" : ""), 18)) + (l.words ? "<b class=\"" + (l.kind || "") + "\">" + esc(l.words) + "</b> " : "") +
    (warn ? "" : "<span>" + (s.both ? "Someone else changed these notes. Both are here now." : "It saves as you type.") + "</span>");
}
function cnSay(s, kind, words) { s.line = { kind, words }; const el = cnShown(s) && $("#cn-st", dlg); if (el) el.innerHTML = cnLine(s); }
async function cnSave(s) {
  clearTimeout(s.timer); s.timer = 0;
  if (s.out) { s.again = true; return; }
  if (!cnDirty(s)) { cnKeep(s); if (s.line && s.line.kind === "warn") cnSay(s, "", ""); return; }      /* typed back to what is saved: nothing to save, and no warning left up */
  const notes = noteText(s.text);
  if (notes.length > NOTE_MOST) { cnSay(s, "warn", "Notes can hold " + NOTE_MOST.toLocaleString("en-NZ") + " characters at most, and these have " + notes.length.toLocaleString("en-NZ") + ". Take some out and they will save."); return; }
  if (notes.charAt(0) === "=") { cnSay(s, "warn", "Notes can’t start with an equals sign (=). Take it out and they will save."); return; }
  s.out = true; s.again = false; saving++; cnSay(s, "", "Saving");
  let res = null, x = null;
  try { res = await server("saveEnquiryNotes", { row: s.row, name: s.name, notes, was: s.was }); } catch (e) { x = e; }
  s.out = false; saving--;
  if (x) {
    if (!x.told) { s.lost = s.lost.filter(l => l !== notes).concat(notes).slice(-5); cnKeep(s); cnSoon(s, 10000); }      /* no answer: it may have landed all the same */
    cnSay(s, "warn", "Not saved yet. " + (x.told ? why(x) : "Trying again."));
  } else if (res.conflict && s.lost.includes(noteText(res.notes))) { s.was = String(res.notes); s.lost = []; cnKeep(s); cnSoon(s, 0); }      /* it was hers, from a save whose answer was lost: save on from there */
  else if (res.conflict && noteText(res.notes) !== notes) {
    /* another phone saved since: theirs first, then hers, and that is saved */
    const box = cnShown(s) && $("#cn-box", dlg), end = box ? box.value.length - box.selectionEnd : 0;
    s.was = String(res.notes); s.text = noteText(res.notes) + "\n\nTyped on this phone:\n" + s.text; s.both = true;
    if (box) { box.value = s.text; if (document.activeElement === box) box.setSelectionRange(s.text.length - end, s.text.length - end); cnGrow(box); }
    cnKeep(s); cnSoon(s, 0);
  } else {
    s.was = String(res.notes); s.lost = []; s.at = Date.now(); cnKeep(s); cnSay(s, "ok", "Saved " + clock(s.at));
    if (newest || answers) mixed = true;      /* as saveLatest: an answer read before this landed would undo it, so the tracker is read again */
    const q = enquiryAt(s.row), tagged = !!q && !!txt(q.notes);
    if (q && txt(q.name) === s.name) { q.notes = s.was; keepCopy(); }
    const sw = cnShown(s) && $("#la-sw", dlg); if (sw) sw.classList.toggle("has", !!s.was);
    if (S.tab === "enquiries" && $("#tlw") && tagged !== !!s.was) keepFocus(() => SCREENS.enquiries.fill());      /* the card's Call notes tag, when it comes or goes */
  }
  if (s.again) cnSave(s);
  settle();
}
/** Every save that is waiting goes now (the sheet closed, or the page is put away). */
const cnNow = () => Object.values(cn).forEach(s => { if (s.timer) cnSave(s); });
dlg.addEventListener("close", cnNow);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") cnNow(); });
addEventListener("pagehide", cnNow);
/** The box grows with what is typed, from about 8 lines, then scrolls inside; the line being typed at the end stays in view. */
function cnGrow(box) {
  if (!box) return;
  box.style.height = "auto"; box.style.height = box.scrollHeight + 2 + "px";
  const v = visualViewport, r = box.getBoundingClientRect(), bottom = v ? v.offsetTop + v.height : innerHeight;
  if (document.activeElement === box && box.selectionEnd === box.value.length && r.bottom > bottom) dlg.scrollTop += r.bottom - bottom + 12;
}
function cnSwitch(q, booking) {
  const on = !!laSide, has = !booking && !!txt(q.notes), k = booking ? "details" : "notes";      /* version 65: Steps | Details on a booking's page */
  return "<div class=\"wm-track seg2 la-sw" + (has ? " has" : "") + "\" id=\"la-sw\" role=\"group\" aria-label=\"Steps or " + (booking ? "details" : "call notes") + "\"><span aria-hidden=\"true\" class=\"thumb\"" + (on ? " data-at=\"right\"" : "") + "></span>" +
    "<button type=\"button\" data-do=\"la-side\" data-side=\"\" data-fid=\"la-side-steps\" aria-pressed=\"" + !on + "\">Steps</button>" +
    "<button type=\"button\" data-do=\"la-side\" data-side=\"" + k + "\" data-fid=\"la-side-" + k + "\" aria-pressed=\"" + on + "\">" + (booking ? "Details" : "<i class=\"cn-dot\" aria-hidden=\"true\"></i>Notes") + "</button></div>";
}
function cnSide(q) {
  const s = cnOf(q), fresh = s.text == null && !txt(s.was);
  /* the box's words go in as text: a text box shows what is between its tags as plain words. The new line after the tag is
     dropped by the browser, so one the notes start with is kept */
  return "<div class=\"cn\" id=\"cn\"" + (laSide ? "" : " hidden") + ">" + (fresh ? "<p class=\"cn-help\" id=\"cn-help\">Date and venue are filled in for you.</p>" : "") +
    "<label class=\"cn-l\" for=\"cn-box\">Notes</label><textarea class=\"cn-box\" id=\"cn-box\" data-fid=\"cn-box\" rows=\"8\" autocapitalize=\"sentences\">\n" + esc(s.text != null ? s.text : s.was || s.tpl) + "</textarea>" +
    "<p class=\"cn-st\" id=\"cn-st\" role=\"status\">" + cnLine(s) + "</p></div>";
}
/** The call notes as they stand (typed here or saved), for the docket and the booking: "" with none, or no Notes heading. */
function cnText(q) {
  if (!q || !("notes" in q)) return "";
  const s = cnOf(q); return noteText(s.text != null ? s.text : s.was);
}
/** Their lines for the client's Notes: a line of the lines it opened with that has nothing after its colon is left out. */
function cnNoteLines(text) {
  const labels = cnLabels().map(l => l.toLowerCase());
  return text.split("\n").filter(l => { const m = /^([^:]*):\s*$/.exec(l); return !(m && labels.includes(m[1].trim().toLowerCase())); });
}
dlg.addEventListener("input", e => {
  if (e.target.id !== "cn-box" || sheetKind !== "client") return;
  const q = whoOf(sheetFor); if (!q) return;
  const s = cn[cnKey(q)] || cnOf(q), help = $("#cn-help", dlg);      /* the state the box was drawn from: a read since then must not move its was */
  s.text = e.target.value; s.both = false; cnKeep(s); cnGrow(e.target);
  if (help) help.remove();
  if (s.line && s.line.kind === "warn") cnSave(s); else cnSoon(s, 1500);      /* after a save that didn't go: the next key tries again */
});
dlg.addEventListener("focusout", e => { if (e.target.id === "cn-box") { const q = whoOf(sheetFor), s = q && cn[cnKey(q)]; if (s && s.timer) cnSave(s); } });

Object.assign(TAPS, {
  "tl-open": el => openSheet("q" + el.dataset.row),
  "tl-closed": () => openClosed(),
  /* version 64: the list picker, and a booking's card opens the client */
  "tl-pick": () => pickShow(!pickOpen, true),
  "tl-list": el => pickList(el.dataset.list),
  "bk-open": el => openSheet("b" + el.dataset.row, false, "", "steps"),      /* version 65: the booking's page */
  /* version 59: Steps | Notes. The key slides, the side comes in; leaving Notes saves what is waiting, and makes any redraw that waited for the box */
  "la-side": el => {
    const side = ["notes", "details"].includes(el.dataset.side) ? el.dataset.side : "", q = whoOf(sheetFor), other = sheetFor[0] === "b" ? "#bk-det" : "#cn";
    if (!q || side === laSide || !$("#la-sw", dlg)) return;
    const box = $("#cn-box", dlg); if (box && document.activeElement === box) box.blur();
    if (!side && laStale) { laStale = false; keepFocus(() => openSheet(sheetFor, true)); if (!$("#la-sw", dlg)) { laSide = ""; return; } }      /* caught up: booked, cancelled or gone has no switch */
    laSide = side;
    $$("[data-do=la-side]", dlg).forEach(b => b.setAttribute("aria-pressed", b.dataset.side === side));
    const thumb = $("#la-sw .thumb", dlg); if (side) thumb.dataset.at = "right"; else delete thumb.dataset.at;
    const on = $(side ? other : "#la-steps", dlg); $(side ? "#la-steps" : other, dlg).hidden = true; on.hidden = false;
    slideIn(on, side ? "r" : "l");
    if (side === "notes") cnGrow($("#cn-box", dlg)); else if (!side) { const s = cn[cnKey(q)]; if (s && s.timer) cnSave(s); }
  },
  /* version 59: Event date | Newest in; the key slides and the list comes in from its side */
  "tl-sort": el => {
    const k = el.dataset.sort === "new" ? "new" : ""; if (k === listSort()) return;
    if (eqList === "enq") { eqSort = k; keepVal("wmhb2.eqSort", k); } else { bkSorts[eqList] = k; keepVal("wmhb2.eqSort." + eqList, k); }      /* version 64: each list keeps its own */
    $$("[data-do=tl-sort]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === k));
    const thumb = $("#tl-thumb"); if (k) thumb.dataset.at = "right"; else delete thumb.dataset.at;
    const body = $("#tl-body"); if (!body) return;
    body.innerHTML = tlBody(); slideIn(body, k ? "r" : "l");
  },
  "eqc-open": el => {
    const e = eqAll().find(x => x.q.row === +el.dataset.row); if (!e) return;
    if (e.kind === "booked" && e.booking) { openSheet("b" + e.booking.row, false, "", "steps"); return; }        /* a booked one: its booking's page (version 65) */
    openSheet("q" + e.q.row); sheetReturn = openClosed;                                       /* look A; closing it goes back to the list */
  },
  /* Call, Text, Instagram or Email (the link itself opens the phone, Messages, Instagram or email). New: moved to Waiting on
     response with today stamped, in one save; waiting already: today stamped, so the 3 days start again */
  "la-reach": el => {
    const row = +el.dataset.row, q = enquiryAt(row), id = "q" + row; if (!q) return;
    const kind = eqKind(q), how = el.dataset.how || (el.dataset.fid || "").replace(/^la-/, ""), before = laBefore(q);
    if (kind === "new") {
      laHow[row] = { how, day: todayIso() };
      laSay(id, ({ call: "Calling.", text: "Text opened.", insta: "Instagram opened.", email: "Email opened." }[how] || "Opened.") + " Marked as reached out today.", before, "status");
      laStatus(row, "Waiting on response"); laFocusSaid(); return;
    }
    if (kind !== "waiting") return;
    laHow[row] = { how, day: todayIso() };
    laSay(id, "Marked as reached out today. The 3 days start again.", { lastReached: before.lastReached }, "reach");
    laReach(row); laFocusSaid();
  },
  "la-follow": el => {
    const row = +el.dataset.row, q = enquiryAt(row); if (!q) return;
    delete laHow[row];
    laSay("q" + row, "Followed up. The 3 days start again.", { lastReached: laBefore(q).lastReached }, "reach");
    laReach(row); laFocusSaid();
  },
  "et-replied": el => {
    const row = +el.dataset.row, q = enquiryAt(row); if (!q || eqKind(q) !== "new") return;
    laHow[row] = { how: "replied", day: todayIso() };
    laSay("q" + row, "Waiting on response. Marked as reached out today.", laBefore(q), "status");
    laStatus(row, "Waiting on response"); laFocusSaid();
  },
  /* a passed step's line (or Set back to New on a cancelled one): that status again, Last reached out as it is */
  "et-back": el => {
    const q = whoOf(sheetFor); if (!q || sheetFor[0] !== "q") return;
    const status = el.dataset.status, before = laBefore(q); if (status === before.status) return;
    laAsk = 0; delete laHow[q.row];
    laSay(sheetFor, "Set back to " + status + ".", { status: before.status, lost: before.lost }, "status");
    laStatus(q.row, status, true); laFocusSaid();
  },
  "la-undo": () => {
    const s = laSaid; if (!s || !s.undo) return;
    if (s.id[0] === "b") { bkCxSave(s.id, s.undo, s.undo.remove ? bkUndoWords(s.id) : "Put back as it was.", null); return; }      /* version 67: a booking's page (version 69: and Deposit in) */
    const row = +s.id.slice(1), q = enquiryAt(row), u = s.undo; if (!q) return;
    const now = laBefore(q); delete laHow[row];
    laSay(s.id, "Put back as it was.", null, "undo");
    if (u.status != null && u.status !== now.status) laStatus(row, u.status, true, u.lost);
    if (u.lastReached != null && u.lastReached !== now.lastReached) laReach(row, u.lastReached);
    const t = $("#dlg-title", dlg); if (t && !$("#dlg [data-fid=la-undo]")) etCxRedraw(s.id);
  },
  /* Cancel enquiry: the row becomes the question (version 46's), nothing changes until Yes, cancel */
  "et-cancel": () => {
    const q = whoOf(sheetFor); if (!q || sheetFor[0] !== "q") return;
    laWhy = ""; laNote = ""; laAskOpen(sheetFor, q.row, "[data-fid=la-keep]");
  },
  /* version 67: a cancelled booking set back; asked first when its date is taken now or its refund was ticked as sent */
  "bk-restore": () => {
    const id = sheetFor, b = whoOf(id); if (!b || id[0] !== "b" || !moneyOf(b).cancelled) return;
    if (bkClash(b) || txt(b.refundSent)) laAskOpen(id, id, "[data-fid=bk-keep]"); else bkRestore(id);
  },
  "bk-yes": () => { if (laAsk === sheetFor) bkRestore(sheetFor); },
  "bk-refund": () => {
    const id = sheetFor, b = whoOf(id), r = num(b && b.refund); if (!b || id[0] !== "b" || !(r > 0) || txt(b.refundSent)) return;
    bkCxSave(id, { refundSent: true }, "Refund " + money(r) + " sent " + fmt(todayIso()) + ".", { refundSent: false });
  },
  "la-keep": () => laKeep(),
  /* version 55: a reason picked; it alone is picked, and any "pick one" line goes. Version 66: Other shows the box and puts the
     keyboard there in the same tap; another reason hides it, keeping the words */
  "la-why": el => {
    if (!laAsk) return; laWhy = el.dataset.v; pickedChip(el); const e = $("#la-why-e", dlg); if (e) e.textContent = "";
    const box = $("#la-note", dlg); if (!box) return;
    box.parentNode.hidden = !isOther(laWhy);
    if (!box.parentNode.hidden) { box.focus({ preventScroll: true }); laNoteInView(true); }
  },
  "la-yes": () => {
    const id = sheetFor, q = whoOf(id); if (!q || !laAsk) return;
    const list = settingsList("Lost reason");
    if (list.length && !list.includes(laWhy)) {                    /* the list is there: a reason is needed first, said in words */
      const e = $("#la-why-e", dlg); if (e) e.textContent = "Pick why it didn’t go ahead, then Yes, cancel.";
      const first = $("#dlg [data-do=la-why]"); if (first) focusForKeys(first);
      return;
    }
    const other = isOther(laWhy), note = other ? laNote.trim() : "";
    if (other && !note) {                                  /* version 66: Other needs the words */
      const e = $("#la-why-e", dlg), box = $("#la-note", dlg); if (e) e.textContent = "Type the reason, then Yes, cancel.";
      if (box) box.focus({ preventScroll: true });
      return;
    }
    const was = laBefore(q), reason = list.length ? laWhy : ""; laAsk = 0; laWhy = ""; laNote = "";
    laSay(id, reason ? "Cancelled: " + reason + (note ? ", " + note : "") + (/[.!?]$/.test(note) ? "" : ".") : "Cancelled.", { status: was.status }, "cancel");
    laStatus(q.row, "Cancelled", false, note ? { reason, note } : { reason }); laFocusSaid();
  }
});
