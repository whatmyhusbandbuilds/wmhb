"use strict";
/* wmhb app, version 51: the calendar as a year wall (Aadil, 10 Dec 2026: "if there are events booked in another month I
   actually have to swipe through all the months to see this").
   Three keys in a sunk track (Past, Next 12 months, After that, each with its count), a key row (or the filter's line, with
   Filter at its right), twelve month tiles drawn small with one dot per day, and under them the picked month's full list
   (version 60). A row opens the card a tap on its day opens (card.js), out of the row and back into it. A second tap on the
   picked tile raises the month as a sheet of its own (not the one <dialog>, so the
   card and the sheets the card opens can go over it): the guestbook notes, round days that do what days do (clients.js:
   calTap, "Which client?", the add card, press and hold), every row, and Add a booking. On a laptop the keys and the tiles sit
   above the month grid, which stays, with its ‹ ›; picking a tile shows that month there.
   Everything here comes from what the app already works out: S.items, match, statusWords, moneyOf, heldOf, lateOf, gbWarn. */

/* ---------- months as numbers: a month is year × 12 + month ---------- */
const monIx = (y, m) => y * 12 + m;
const ixYm = n => [Math.floor(n / 12), ((n % 12) + 12) % 12];
const isoIx = iso => monIx(+iso.slice(0, 4), +iso.slice(5, 7) - 1);
const nowIx = () => isoIx(todayIso());
const ymIx = () => monIx(S.ym[0], S.ym[1]);
const ixName = (n, full) => { const [y, m] = ixYm(n); return (full ? MONTHS[m] : MO[m]) + " " + y; };
/* The twelve months showing start at S.wst. Next 12 months always starts at this month, After that at the twelfth month on,
   Past twelve months back; past those, a quiet line moves on (or back) by twelve. */
S.wst = null;
const WKEYS = [["Past", -12], ["Next 12 months", 0], ["After that", 12]];
/** The first of the twelve months that hold month n. */
const wallBase = n => { const t = nowIx(); return n >= t ? t + 12 * Math.floor((n - t) / 12) : t - 12 * Math.ceil((t - n) / 12); };
/** Which key is lit for the twelve months from st: 0 Past, 1 Next 12 months, 2 After that (and anything further). */
const wallKey = st => st < nowIx() ? 0 : st === nowIx() ? 1 : 2;
/** The picked month is always among the twelve showing: when it isn't (search, ‹ ›, a swipe in the opened month), they follow. */
function wallFix() { const n = ymIx(); if (S.wst == null || n < S.wst || n > S.wst + 11) S.wst = wallBase(n); }
/** The order of what is on one day, as its day tile and "Which client?" have it: A and B first, then the most urgent, enquiries last. */
const dayOrder = (a, b) => gbRank(a) - gbRank(b) || (a.booking ? URGENT[a.kind] : 9) - (b.booking ? URGENT[b.kind] : 9);
/** What the filter shows in twelve months from st: [{ ix, its }], soonest first. */
function wallMonths(st) {
  const out = [], by = new Map();
  for (let k = 0; k < 12; k++) { const mo = { ix: st + k, its: [] }; out.push(mo); by.set(st + k, mo); }
  S.items.forEach(i => { if (!i.date || !match(i)) return; const mo = by.get(isoIx(i.date)); if (mo) mo.its.push(i); });
  out.forEach(mo => mo.its.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : dayOrder(a, b)));
  return out;
}
/** What is in one month, as the wall shows it. */
const monthItems = n => wallMonths(n)[0].its;
/** A key's count: what the filter shows in its twelve months; Next 12 months and After that leave out what is Done. */
function keyCount(k) {
  const st = nowIx() + WKEYS[k][1]; let n = 0;
  S.items.forEach(i => { if (!i.date || !match(i)) return; const x = isoIx(i.date); if (x >= st && x < st + 12 && (k === 0 || i.kind !== "done")) n++; });
  return n;
}
/** How many things the filter shows past the twelve months from st, the way the line under them goes: after (1) or before (−1). */
function beyond(st, way) {
  let n = 0;
  S.items.forEach(i => { if (!i.date || !match(i)) return; const x = isoIx(i.date); if (way > 0 ? x > st + 11 : x < st) n++; });
  return n;
}

/* ---------- the words: a month in words, why it needs him, and what a row's status line says ---------- */
const KIND_WORDS = [["booked", "booked", "booked"], ["deposit", "deposit received", "deposit received"], ["waiting", "waiting on deposit", "waiting on deposit"], ["enquiry", "enquiry", "enquiries"], ["done", "done", "done"]];
const monthSaid = its => KIND_WORDS.map(k => [k, its.filter(i => i.kind === k[0]).length]).filter(x => x[1]).map(x => x[1] + " " + (x[1] === 1 ? x[0][1] : x[0][2])).join(", ");
/* ---------- what needs him (version 52, Aadil 11 Dec 2026: "the wall says none of it") ----------
   Aadil's two numbers, in this one place so he can change them: money due in this many days or fewer counts as soon (bold
   yellow with a clock, and the month's red "!"), and a booking this many days or fewer from its event with checklist rows still
   to do lights the "!" and turns its "N to do" chip red. */
const NEEDS = { due: 7, close: 14 };
/** Days from today to a day: 0 today, 1 tomorrow, below 0 gone. */
const daysTo = iso => Math.round((ms(iso) - ms(todayIso())) / DAY);
const CLOCK = "<svg class=\"yclk\" aria-hidden=\"true\" width=\"12\" height=\"12\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7.5V12l3 2\"/></svg>";
/**
 * The next money due on a booking, and when: { w, said, tone } or null. tone: "late", "soon" (in NEEDS.due days or fewer) or "".
 *  - booked and paid, bond not paid: "Bond due tomorrow", by the date the card shows beside the shield (moneyOf's balanceDue);
 *    past it, "Bond late, was due Sat 28 Nov" (lateOf knows only the deposit and the final payment);
 *  - deposit in: "Balance $450 due Sat 9 Jan", by the date Money's "Next:" shows;
 *  - waiting on deposit: only close in, when the deposit is due with the rest (version 49: otherwise it has a hold, not a due day).
 * Money lateOf already calls late ("Deposit 2 days late") is left to it, so it is never said twice.
 */
function dueNext(i) {
  if (!i.booking) return null;
  const f = moneyOf(i.ref); if (f.cancelled || f.past || f.free) return null;
  let what, iso;
  if (i.kind === "booked") { if (f.bond !== "due" || !f.balanceDue) return null; what = "Bond"; iso = f.balanceDue; }
  else if (i.kind === "deposit" || i.kind === "waiting") {
    const n = f.next; if (!n || !n.due || lateOf(i.ref)) return null;
    what = n.what === "Balance" ? "Balance " + money(n.amount) : n.what; iso = n.due;
  } else return null;
  const d = daysTo(iso), who = plain(i) + "’s " + (what.startsWith("Balance") ? "balance" : what.toLowerCase());
  if (d < 0) return { w: what + " late, was due " + heldDay(iso), said: who + " " + -d + " day" + (d === -1 ? "" : "s") + " late", tone: "late" };
  const when = d === 0 ? "today" : d === 1 ? "tomorrow" : d <= NEEDS.due ? "in " + d + " days" : heldDay(iso);
  return { w: what + " due " + when, said: who + " due " + when, tone: d <= NEEDS.due ? "soon" : "" };
}
/** How many checklist rows are left: the card's own count (checklistLeft), so the two never disagree. Null when there is no chip. */
const todoLeft = i => i.booking ? checklistLeft(i.ref) || null : null;
/** The event is NEEDS.close days away or fewer. */
const todoClose = i => !!i.date && daysTo(i.date) <= NEEDS.close;
const todoSaid = n => n + " thing" + (n === 1 ? "" : "s") + " still to do";
/** The "4 to do" chip on a row's name line: a dark tag with the gold checklist icon, red with white words close to the event.
    Not a button: the row opens the card, and the row's own name says it. */
function todoChip(i) {
  const n = todoLeft(i); if (!n) return "";
  return "<span class=\"ytodo" + (todoClose(i) ? " close" : "") + "\" aria-hidden=\"true\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\">" + QUICK_ICON.details + "</svg>" + n + " to do</span>";
}
/** The checklist rows still to do that the status line doesn't already say (the money rows: the deposit, the full payment and
    the bond have their own words), by their own names in lowercase, in the checklist's order: "start time, design, sticker". */
function todoNames(i) {
  if (!todoLeft(i)) return "";
  return readyOf({ b: i.ref, f: moneyOf(i.ref) }).filter(r => !r.done && !["deposit", "fee", "bond"].includes(r.key)).map(r => r.label.toLowerCase()).join(", ");
}
/** Why a month needs him (the red "!"): money late, a hold that has ended, a follow-up due or an enquiry so close it would be
    due now, a day with more bookings than guestbooks (or an enquiry on a day both are out), a bond to return; and since version
    52, money due soon, a bond gone late, and things still to do close to the day. In words. */
function needsOf(its) {
  const why = [], add = w => { if (!why.includes(w)) why.push(w); }, own = i => plain(i) + "’s";
  its.forEach(i => {
    if (i.booking) {
      const late = lateOf(i.ref), f = moneyOf(i.ref), hold = i.kind === "waiting" && heldOf(i.ref), due = dueNext(i), left = todoLeft(i);
      if (late) add(own(i) + " " + late.what.toLowerCase() + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late");
      if (due && due.tone) add(due.said);
      if (left && todoClose(i)) add(plain(i) + " has " + left + " thing" + (left === 1 ? "" : "s") + " to do before " + fmt(i.date));
      if (hold && hold.ended) add(own(i) + " deposit overdue");
      if (f.past && !f.cancelled && f.bond === "held") add(own(i) + " bond to return");
    } else {
      if (i.due) add(own(i) + " follow-up due");
      if (urgentEnquiry(i.ref)) add(plain(i) + " is close in");
    }
    const gb = gbWarn(i.date);
    if (gb) add((gb === "over" ? "more bookings than guestbooks on " : "both guestbooks out on ") + fmt(i.date));
  });
  return why;
}
/**
 * A row's status line, in parts: [{ w, tone, lead }]. What needs him comes first (version 52), then where they are up to, then
 * the rest. tone: "late" (red), "soon" (bold yellow with a clock) or "". full (the opened month) ends with what is left to do.
 */
function rowParts(i, full) {
  const lead = [], rest = [], put = (w, tone, first) => (first ? lead : rest).push({ w, tone: tone || "" });
  let status = statusWords(i);
  if (i.booking) {
    const f = moneyOf(i.ref), hold = i.kind === "waiting" && heldOf(i.ref), late = lateOf(i.ref), due = dueNext(i);
    if (late) put(late.what + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late", "late", true);
    if (due) put(due.w, due.tone, !!due.tone);
    if (due && i.kind === "deposit") status = "Deposit received";           /* the balance's own words say what is left to pay */
    if (hold) put(hold.words, "", hold.ended);
    if (i.kind === "booked") { if (f.bond === "held" || f.bond === "back") put("Bond paid"); else if (f.bond === "due" && !due) put("Bond still to pay"); }      /* no day to tell yet */
    if (f.past && !f.cancelled && f.bond === "held") put("Bond to return", "", true);
  } else {
    if (i.due) put("Follow-up due", "", true);
    if (urgentEnquiry(i.ref)) put("Close in: everything due when they book", "", true);
  }
  if (clashes(i)) put(i.booking ? "No guestbook free" : "Both guestbooks out", "", true);
  const out = lead.map(x => Object.assign(x, { lead: true })).concat({ w: status, tone: "" }, rest);
  const left = full && todoNames(i);
  if (left) out.push({ w: "To do: " + left, tone: "" });
  return out;
}
/** The words alone, as a list (spoken, and the laptop's list). */
const rowWords = (i, full) => rowParts(i, full).map(x => x.w);
/** A day's dot (a tile's) or round day (the opened month's): the most urgent booking on it, else an enquiry (red when a follow-up is due). */
const dayTone = its => { const bk = its.filter(i => i.booking).sort((a, b) => URGENT[a.kind] - URGENT[b.kind])[0]; return bk ? bk.kind : its.length ? (its.some(i => i.due) ? "fu" : "enquiry") : ""; };
const CHEV_R = "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><path d=\"M9 5l7 7-7 7\"/></svg>";
const CHEV_L = "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><path d=\"M15 5l-7 7 7 7\"/></svg>";

/* ---------- the wall's parts ---------- */
/** The three keys, the key row (or the filter's line) with Filter, the twelve months, the line past them; the phone adds the panel. */
function wallHtml(P) {
  return "<div class=\"wall\" id=\"wall\"><div class=\"wkeys wm-track\" role=\"group\" aria-label=\"Which months\">" +
    WKEYS.map((k, n) => "<button type=\"button\" class=\"wk wm-seg\" data-do=\"wkey\" data-k=\"" + n + "\" data-fid=\"wk-" + n + "\" aria-pressed=\"false\"><span>" + k[0] + "</span><span class=\"wkn\"></span></button>").join("") + "</div>" +
    "<div class=\"wkrow\"><div class=\"wkey\" id=\"wkey\"></div>" +
    (P ? "<div class=\"fline\" id=\"fline\" hidden><span id=\"fsum\"></span><button type=\"button\" class=\"flreset\" data-do=\"fline-reset\" data-fid=\"fline-reset\">Reset</button></div>" +
      "<button type=\"button\" class=\"mfilt\" id=\"mfilt\" data-do=\"filter-open\" data-fid=\"mfilt\" aria-haspopup=\"dialog\" aria-label=\"Filter the calendar\"><svg aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\"><path d=\"M4 6h16M7 12h10M10 18h4\"/></svg><span>Filter</span></button>" : "") + "</div>" +
    "<div class=\"wtiles\" id=\"wtiles\" role=\"group\" aria-label=\"Months\"></div><div class=\"wmore\" id=\"wmore\"></div>" +
    (P ? "<section class=\"wpanel\" id=\"wpanel\" aria-labelledby=\"wp-title\"></section>" : "") + "</div>";
}
/** The key: Booked, Deposit in, Waiting, Enquiry; on Past, Done; and Done beside the others whenever a Done dot is showing. */
function keyHtml(months, k) {
  const shown = new Set(); months.forEach(mo => mo.its.forEach(i => shown.add(i.kind)));
  const keys = (k === 0 ? [] : [["booked", "Booked"], ["deposit", "Deposit in"], ["waiting", "Waiting"], ["enquiry", "Enquiry"]])
    .concat(k === 0 ? ["booked", "deposit", "waiting", "enquiry"].filter(x => shown.has(x)).map(x => [x, { booked: "Booked", deposit: "Deposit in", waiting: "Waiting", enquiry: "Enquiry" }[x]]) : [])
    .concat(k === 0 || shown.has("done") ? [["done", "Done"]] : []);
  return keys.map(x => "<span><i class=\"yd " + x[0] + "\" aria-hidden=\"true\"></i>" + x[1] + "</span>").join("");
}
/** One month's tile: one button with its name, its count, a red "!" when it needs him, and the month small, one dot per day. */
function tileHtml(mo, first, today) {
  const [y, m] = ixYm(mo.ix), its = mo.its, n = its.length, why = needsOf(its), on = mo.ix === ymIx();
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), by = new Map();
  its.forEach(i => by.set(i.date, (by.get(i.date) || []).concat(i)));
  let dots = "";
  for (let c = 0; c < 42; c++) {
    const d = c - lead + 1;
    if (d < 1 || d > days) { dots += "<i class=\"o\"></i>"; continue; }
    const iso = isoOf(y, m, d), on2 = by.get(iso) || [], tone = dayTone(on2);
    dots += "<i class=\"" + ((tone ? "s " + tone + (on2.length > 1 ? " x2" : "") : "") + (iso === today ? " t" : "")).trim() + "\"></i>";
  }
  const said = MONTHS[m] + " " + y + ": " + (n ? monthSaid(its) : "nothing on") + "." + (why.length ? " Needs you: " + why.join(", ") + "." : "");
  return "<button type=\"button\" class=\"wmt" + (n ? " has" : "") + "\" data-do=\"wmonth\" data-ix=\"" + mo.ix + "\" data-fid=\"wt-" + mo.ix + "\" aria-pressed=\"" + on + "\" aria-label=\"" + esc(said) + "\">" +
    "<span class=\"wth\"><span class=\"wtn\">" + MO[m] + (first || m === 0 ? " <i>" + y + "</i>" : "") + "</span><span class=\"wtr\">" + (why.length ? "<b class=\"wtb\">!</b>" : "") + (n ? "<b class=\"wtc\">" + n + "</b>" : "") + "</span></span>" +
    "<span class=\"wtd\" aria-hidden=\"true\">" + dots + "</span></button>";
}
/** A row for one booking or enquiry in the picked month: the weekday and day, the name and the kind of event with the "4 to do"
    chip at its right, then the status line with its dot, what needs him first (version 52). On a day with two bookings the
    guestbook letter leads the name. where: "wp" (the panel: two lines, the status line cut with an ellipsis) or "ym" (the opened
    month: it says it all and may wrap, ending with what is left to do). */
function wrowHtml(i, where) {
  const p = dParts(i.date), kindOf = i.booking ? typeShown(i.ref) : i.type, gb = i.booking && i.gb ? i.gb + ": " : "";
  const parts = rowParts(i, where === "ym"), left = todoLeft(i), title = gb + i.name + (kindOf ? ", " + kindOf : "");
  const inv = i.booking ? txt(i.ref.invoice) : "";      /* version 63 (Aadil, 18 Dec): a client is known by name and invoice number */
  const label = plain(i) + (inv ? ", " + inv : "") + (i.booking && i.gb != null ? ", " + gbSaid(i) : "") + (kindOf ? ", " + kindOf : "") + ", " + fmt(i.date) + (left ? ", " + todoSaid(left) : "") + ": " + rowWords(i, true).join(", ") + ". Open their card";
  const line = parts.map(x => x.tone ? "<b class=\"y" + x.tone + "\">" + (x.tone === "soon" ? CLOCK : "") + esc(x.w) + "</b>" : esc(x.w)).join(" · ");
  return "<button type=\"button\" class=\"yrow\" data-do=\"yrow\" data-item=\"" + i.id + "\" data-iso=\"" + i.date + "\" data-fid=\"" + where + "-" + i.id + "\" aria-haspopup=\"dialog\" aria-label=\"" + esc(label) + "\">" +
    "<span class=\"yrd\" aria-hidden=\"true\"><span>" + p.wd + "</span><b>" + p.d + "</b></span>" +
    "<span class=\"yrw\" aria-hidden=\"true\"><span class=\"yrnl\"><span class=\"yrn\">" + esc(title) + "</span>" + (inv ? "<span class=\"yinv\">" + esc(inv) + "</span>" : "") + todoChip(i) + "</span><span class=\"yrs\"><i class=\"yd " + (i.booking ? i.kind : i.due ? "fu" : "enquiry") + "\"></i><span class=\"yrt\">" + line + "</span></span></span>" + CHEV_R + "</button>";
}
/** What an empty month says: on Past, with a filter on, or free. */
function emptyWords(n) {
  const [y, m] = ixYm(n), name = MONTHS[m];
  if (offStatus().length + offType().length) return "Nothing in " + name + " matches the filter.";
  return n < nowIx() ? "No events in " + name + "." : "Nothing booked. Every date in " + name + " is free.";
}
const addWords = n => "Add a booking in " + MONTHS[ixYm(n)[1]];
/** The picked month's full list under the twelve months (version 60): its name and a quiet count, then every row, in date order. */
function panelHtml() {
  const n = ymIx(), its = monthItems(n), past = n < nowIx();
  return "<div class=\"wph\"><h2 id=\"wp-title\">" + ixName(n, true) + "</h2>" + (its.length ? "<span class=\"wpc\">" + its.length + (n === nowIx() ? " this month" : " in " + MONTHS[S.ym[1]]) + "</span>" : "") + "</div>" +
    (its.length ? "<div class=\"wprows\">" + its.map(i => wrowHtml(i, "wp")).join("") + "</div>"
      : "<div class=\"wpempty\"><p>" + esc(emptyWords(n)) + "</p>" + (past ? "" : "<button type=\"button\" class=\"wpwide k-gold\" data-do=\"wadd\" data-fid=\"wadd\" aria-haspopup=\"dialog\">" + addWords(n) + "</button>") + "</div>");
}
/** The quiet line under the months: what lies past them, and the way back once it has moved on. */
function moreHtml(st) {
  const k = wallKey(st), base = nowIx() + WKEYS[k][1], parts = [];
  if (k === 2 && st > base) parts.push("<button type=\"button\" class=\"wmb\" data-do=\"wmore\" data-by=\"-12\" data-fid=\"wmore-back\">" + CHEV_L + "<span>Back to " + ixName(st - 12) + "</span></button>");
  if (k === 0 && st < base) parts.push("<button type=\"button\" class=\"wmb\" data-do=\"wmore\" data-by=\"12\" data-fid=\"wmore-fwd\"><span>On to " + ixName(st + 12) + "</span>" + CHEV_R + "</button>");
  const n = k === 1 ? 0 : beyond(st, k === 2 ? 1 : -1);
  if (n && k === 2) parts.push("<button type=\"button\" class=\"wmb end\" data-do=\"wmore\" data-by=\"12\" data-fid=\"wmore-on\"><span>" + n + " more after " + ixName(st + 11) + "</span>" + CHEV_R + "</button>");
  if (n && k === 0) parts.push("<button type=\"button\" class=\"wmb end\" data-do=\"wmore\" data-by=\"-12\" data-fid=\"wmore-on\">" + CHEV_L + "<span>" + n + " more before " + ixName(st) + "</span></button>");
  return parts.join("");
}

/* ---------- drawing the wall ---------- */
/** Draws the keys, the key row, the twelve months, the line past them and (phone) the panel, and the opened month if it is up.
    how.slide: "r" or "l" when the months changed by a key or the line (they slide the way he went). */
function drawWall(how) {
  const wall = $("#wall"); if (!wall) return;
  how = how || {};
  wallStill();
  wallFix();
  const st = S.wst, k = wallKey(st), months = wallMonths(st), today = todayIso();
  $$(".wk", wall).forEach((b, n) => { const c = keyCount(n); b.setAttribute("aria-pressed", n === k); $(".wkn", b).textContent = c; b.setAttribute("aria-label", WKEYS[n][0] + ", " + c + (n === 0 ? " in the last 12 months" : " still to come")); });
  $("#wkey").innerHTML = keyHtml(months, k);
  const tiles = $("#wtiles");
  tiles.innerHTML = months.map((mo, n) => tileHtml(mo, n === 0, today)).join("") + "<i class=\"wring\" aria-hidden=\"true\"></i>";
  markPicked();
  if (how.slide) slideIn(tiles, how.slide);
  $("#wmore").innerHTML = moreHtml(st);
  drawPanel(false);
  placeRing(false);
  if ($("#ymon")) drawMonth(how.mslide);
  if (typeof fc !== "undefined" && fc) cardRedrawn();          /* a card is out: its row (or day) stays empty */
}
/** The tiles (or the opened month's days) come in from the side he went; with Reduce Motion they fade (tabR and tabL do). */
function slideIn(el, way) { el.classList.remove("w-r", "w-l"); void el.offsetWidth; el.classList.add(way === "r" ? "w-r" : "w-l"); }
function drawPanel(fade) {
  const p = $("#wpanel"); if (!p) return;
  p.innerHTML = panelHtml();
  if (fade) { p.classList.remove("wfade"); void p.offsetWidth; p.classList.add("wfade"); }
}
/** The yellow ring round the picked month: it moves to the new month (200 ms), or is put there when the months were drawn. */
function placeRing(move) {
  const ring = $("#wtiles .wring"), t = $("#wtiles .wmt[aria-pressed=true]"); if (!ring) return;
  ring.hidden = !t; if (!t) return;
  ring.classList.toggle("moving", !!move && !lessMotion());
  ring.style.width = t.offsetWidth + "px"; ring.style.height = t.offsetHeight + "px";
  ring.style.transform = "translate(" + t.offsetLeft + "px," + t.offsetTop + "px)";
}
addEventListener("resize", () => placeRing(false));
/** The picked month's tile is pressed; on the phone (version 60) a tap on it opens the month, and it says so. */
const PICKED = " Picked. Opens the month.";
function markPicked() {
  const n = ymIx(), P = phone();
  $$("#wtiles .wmt").forEach(b => {
    const on = +b.dataset.ix === n;
    b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", b.getAttribute("aria-label").replace(PICKED, "") + (on && P ? PICKED : ""));
    if (on && P) b.setAttribute("aria-haspopup", "dialog"); else b.removeAttribute("aria-haspopup");
  });
}
/** A month picked on the wall: the ring moves, the panel's words change (phone) or the grid shows it (laptop). */
function wallPick(n) {
  closeHold(true);
  S.ym = ixYm(n);
  markPicked();
  placeRing(true);
  if (phone()) { keepFocus(() => drawPanel(true)); return; }
  keepFocus(() => { drawCal(); drawList(); });
}
/** A key: its twelve months, and the month it picks (this month; the first with something; the latest with something). */
function wallKeyTo(k) {
  const was = wallKey(S.wst), st = nowIx() + WKEYS[k][1], months = wallMonths(st), full = months.filter(mo => mo.its.length);
  const pick = k === 1 ? st : k === 2 ? (full[0] || months[0]).ix : (full[full.length - 1] || months[11]).ix;
  S.wst = st; S.ym = ixYm(pick);
  closeHold(true);
  keepFocus(() => { if (phone()) drawWall({ slide: k >= was ? "r" : "l" }); else { drawCal(); drawList(); slideIn($("#wtiles"), k >= was ? "r" : "l"); } });
}
/** The line past the months, or a swipe (version 60): twelve on (or back), picking the first month with something going on (the
    latest, going back; this month, landing on Next 12 months, as its key does). swiped: the twelve are in place already (with
    Reduce Motion they fade), and the list fades. */
function wallMore(by, swiped) {
  const st = S.wst + by, months = wallMonths(st), full = months.filter(mo => mo.its.length);
  const pick = st === nowIx() ? st : by > 0 ? (full[0] || months[0]).ix : (full[full.length - 1] || months[11]).ix;
  S.wst = st; S.ym = ixYm(pick);
  const slide = swiped && !lessMotion() ? "" : by > 0 ? "r" : "l";
  keepFocus(() => { if (phone()) { drawWall({ slide }); if (swiped) drawPanel(true); } else { drawCal(); drawList(); slideIn($("#wtiles"), slide); } });
  focusQuietly($("#wtiles .wmt[aria-pressed=true]"));
}
/* Arrow keys move between the months (three across on a phone, six on a laptop); Enter or Space picks one. */
document.addEventListener("keydown", e => {
  const t = e.target.closest && e.target.closest("#wtiles .wmt"); if (!t || e.altKey || e.ctrlKey || e.metaKey) return;
  const all = $$("#wtiles .wmt"), at = all.indexOf(t), across = getComputedStyle($("#wtiles")).gridTemplateColumns.split(" ").length;
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + across, ArrowUp: at - across, Home: 0, End: all.length - 1 }[e.key];
  if (to == null || to < 0 || to >= all.length) return;
  e.preventDefault(); all[to].focus();
});

/* ---------- version 60: a finger sideways on the twelve months (the phone) ----------
   They follow it 1:1, the next (or last) twelve beside them, and go where the keys and the line under them go: Past, Next 12
   months, After that, then on by twelve only while there is something there (moreHtml). Where there is nowhere to go they
   resist and spring back. Let go past 70 px, or a flick faster than .45 px a ms (the opened month's numbers), and they go, at
   the finger's speed; otherwise they spring back. It locks to whichever way the finger first goes 10 px, so up and down stays
   the page's scroll and the pull to refresh's (nav.js). A touch while they settle takes them from where they are; anywhere across
   their band, as the twelve coming in are inert and a touch on them isn't theirs (version 61). If they were on their way on, the
   twelve coming in are the twelve now, held where they are, and the touch is a new swipe on them, so quick swipes chain. With
   Reduce Motion nothing follows the finger and the twelve fade. */
let wsd = null, wallDragged = 0;
/** There are twelve that way: 1 on (later), −1 back (earlier). */
const wallCan = way => way > 0 ? wallKey(S.wst) < 2 || beyond(S.wst, 1) > 0 : wallKey(S.wst) > 0 || beyond(S.wst, -1) > 0;
/** fcRub (card.js) the other way round: how far the finger went for the twelve to be resisted to r px. */
const unRub = r => { const a = Math.min(Math.abs(r), 290); return Math.sign(r) * 300 * a / (165 - .55 * a); };
/** The twelve that way (1 later, −1 earlier) drawn beside these, if there are any: seen only, never reached. */
function wallBeside(d, way) {
  if (!way || d.nx[way] || !wallCan(way)) return d.nx[way];
  const el = document.createElement("div"), today = todayIso();
  el.className = "wtiles wnext"; el.setAttribute("aria-hidden", "true"); el.inert = true;
  el.innerHTML = wallMonths(S.wst + 12 * way).map((mo, n) => tileHtml(mo, n === 0, today)).join("");
  $$("[data-fid]", el).forEach(b => b.removeAttribute("data-fid"));
  el.style.transform = "translateX(" + way * d.w + "px)";
  d.tiles.appendChild(el); return (d.nx[way] = el);
}
/** The twelve to x px from their place, the twelve that way beside them; resisted with none. */
function wallAt(d, x) {
  d.shown = wallBeside(d, x < 0 ? 1 : x > 0 ? -1 : 0) || !x ? x : fcRub(x);
  d.tiles.style.transform = "translateX(" + d.shown + "px)";
}
/** Stops a swipe where it is, the twelve back in their place and nothing beside them (drawWall runs it before it draws). */
function wallStill() {
  const d = wsd; wsd = null; if (!d) return;
  if (d.a) { d.a.onfinish = null; d.a.cancel(); }
  d.tiles.style.transform = ""; d.tiles.classList.remove("wdrag"); Object.values(d.nx).forEach(el => el.remove());
}
document.addEventListener("touchstart", e => {
  const tiles = e.target.closest && e.target.closest("#wtiles"), t = e.touches[0], d = wsd, band = d && d.a && d.tiles.getBoundingClientRect();
  if (band && e.touches.length === 1 && t.clientY >= band.top && t.clientY <= band.bottom) {      /* settling: the finger takes them where they are */
    let x = 0; try { x = new DOMMatrixReadOnly(getComputedStyle(d.tiles).transform).m41; } catch (er) { x = 0; }
    const go = d.go, at = go ? x + go * d.w : wallBeside(d, x < 0 ? 1 : -1) || !x ? x : unRub(x);
    if (go) { wallStill(); wallMore(12 * go, true); wsd = d; d.nx = {}; }     /* on their way on: the twelve coming in are the twelve now */
    else { d.a.onfinish = null; d.a.cancel(); }
    if (!e.target.isConnected) {          /* the tile under the finger went with the twelve: the rest of this touch comes to it, not the page */
      e.target.addEventListener("touchmove", wallMove, { passive: false }); ["touchend", "touchcancel"].forEach(k => e.target.addEventListener(k, wallLetGo));
    }
    /* from: where this swipe's own way and distance are measured from (a chained one: from where it caught them) */
    Object.assign(d, { a: null, go: 0, x0: t.clientX, y0: t.clientY, dx: 0, way: "", off: false, caught: true, base: at, from: go ? at : 0, hist: [[t.clientX, e.timeStamp]] });
    wallAt(d, d.base);
    return;
  }
  if (d && !d.a) wsd = null;
  if (!tiles || e.touches.length !== 1 || !phone() || (d && d.a)) return;
  wsd = { tiles, x0: t.clientX, y0: t.clientY, dx: 0, way: "", base: 0, from: 0, nx: {}, w: tiles.offsetWidth + tiles.getBoundingClientRect().left, hist: [[t.clientX, e.timeStamp]] };
}, { passive: true });
const wallMove = e => {
  const d = wsd; if (!d || d.a || d.off || e.touches.length !== 1) return;
  const t = e.touches[0], dx = t.clientX - d.x0, dy = t.clientY - d.y0;
  if (!d.way) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (Math.abs(dx) <= Math.abs(dy) || PULL.lock === "pull") { d.off = true; return; }      /* up or down: the page scrolls, or the pull has it */
    d.way = "x"; d.tiles.classList.add("wdrag");
  }
  if (e.cancelable) e.preventDefault();
  d.dx = dx;
  d.hist.push([t.clientX, e.timeStamp]); while (d.hist.length > 2 && e.timeStamp - d.hist[0][1] > 100) d.hist.shift();
  if (!lessMotion()) wallAt(d, d.base + dx);
};
document.addEventListener("touchmove", wallMove, { passive: false });
const wallLetGo = e => {
  const d = wsd; if (!d || d.a) return;
  if (!d.way && !d.caught) { wsd = null; return; }
  wallDragged = performance.now();                                       /* the tap that ends it picks nothing (the click guard) */
  const a = d.hist[0], z = d.hist[d.hist.length - 1], v = e.timeStamp - z[1] > 100 ? 0 : (z[0] - a[0]) / Math.max(1, z[1] - a[1]);
  const x = d.base + d.dx, m = x - d.from, way = m < 0 ? 1 : -1, go = wallCan(way) && (Math.abs(m) > 70 || -way * v > .45);
  if (lessMotion()) { wallStill(); if (go) wallMore(12 * way, true); return; }
  /* the app's ease starts at 2.25 times its mean speed: matched to the finger's, within the open and the leave's times */
  if (go) wallBeside(d, way);
  d.go = go ? way : 0;
  const to = go ? -way * d.w : 0, ms = go ? Math.max(180, Math.min(MOVE.open, 2.25 * Math.abs(to - d.shown) / Math.max(.01, Math.abs(v)))) : MOVE.open;
  d.a = d.tiles.animate([{ transform: "translateX(" + d.shown + "px)" }, { transform: "translateX(" + to + "px)" }], { duration: ms, easing: MOVE.ease, fill: "forwards" });
  d.a.onfinish = () => { wallStill(); if (go) wallMore(12 * way, true); };
};
document.addEventListener("touchend", wallLetGo); document.addEventListener("touchcancel", wallLetGo);

/* ---------- the opened month: a sheet of its own over the wall ----------
   Not the one <dialog>: a day's card (card.js) and the sheets the card opens (Money, Checklist, the docket) go over it, and
   closing them comes back to it. It holds the page and everything under it while it is up; Escape, the Close key, a tap on the
   dark layer and a swipe down close it, and focus goes back to the picked month's tile. A swipe sideways on it goes to the
   next or the last month (the wall's ring follows): it locks to whichever way the finger first goes 10 px, so the swipe down
   and the page's own scrolling are left alone. */
let ymDragged = 0;
const UNDER = ["#main", "#tbar"];
/** While the month is up, nothing under it can be reached; while a card is out, the month can't be either (card.js). */
function monthUnder(on) { UNDER.forEach(s => { const el = $(s); if (el) el.inert = on; }); }
function openMonth() {
  if ($("#ymon") || !phone()) return;
  closeHold(true);
  /* version 52: still leaving? the new one carries on from where that one had got to */
  const was = $(".ymon.going"), wasAt = was ? moveAt($(".ymsheet", was)) : null, wasDim = was ? moveAt($(".ymscrim", was)).o : 1;
  if (was) was.remove();
  const wrap = document.createElement("div"); wrap.className = "ymon"; wrap.id = "ymon";
  wrap.innerHTML = "<button class=\"ymscrim\" type=\"button\" data-do=\"ym-close\" tabindex=\"-1\" aria-label=\"Close the month\"></button>" +
    "<div class=\"ymsheet wm-sheet\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"ym-title\">" + GRAB +
    "<div class=\"ymhead\"><h2 id=\"ym-title\" tabindex=\"-1\"></h2><button type=\"button\" class=\"ymx\" data-do=\"ym-close\" data-fid=\"ym-close\" aria-label=\"Close the month\"><svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button></div>" +
    "<div class=\"ymbody\" id=\"ymbody\"></div></div>";
  $("#app").appendChild(wrap);
  monthUnder(true); lockPage();
  drawMonth();
  if (wasAt) {
    const sheet = $(".ymsheet", wrap), scrim = $(".ymscrim", wrap);
    sheet.style.animation = scrim.style.animation = "none";
    sheet.animate([{ transform: "translateY(" + wasAt.y + "px)", opacity: wasAt.o }, { transform: "translateY(0)", opacity: 1 }], { duration: lessMotion() ? MOVE.fade : MOVE.open, easing: MOVE.ease });
    scrim.animate([{ opacity: wasDim }, { opacity: 1 }], { duration: lessMotion() ? MOVE.fade : 260, easing: "ease" });
  }
  if (keyed) focusForKeys($(".ymx", wrap)); else focusQuietly($("#ym-title", wrap));
}
/** quiet: something else takes focus next (or the screen is going). v: after a flick, the finger's speed (px a ms).
    Version 52: it slides back down the way it came, from wherever it is, and the dark layer fades with it, by every way of
    closing it; the wall can be reached, the page is let go and focus goes back at once, while it slides. */
function closeMonth(quiet, v) {
  const wrap = $("#ymon"); if (!wrap) return;
  closeHold(true);
  const sheet = $(".ymsheet", wrap), scrim = $(".ymscrim", wrap);
  ymd = null; moveOff(wrap); wrap.classList.add("going");
  moveAway(sheet, scrim, "down", () => wrap.remove(), v);
  monthUnder(false); if (!dlg.open) unlockPage();
  if (!quiet) focusQuietly($("#wtiles .wmt[aria-pressed=true]"));      /* version 60: the tile that opened it (the month it shows now) */
}
/** The opened month's days: round, Monday first, real numbers. Each does what a day does today (clients.js: TAPS item, day,
    empty; the hold), so the ids and the data-do are the calendar's own. */
function monthDays(y, m, its) {
  const today = todayIso(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), by = new Map();
  its.forEach(i => by.set(i.date, (by.get(i.date) || []).concat(i)));
  let h = "";
  for (let c = 0; c < Math.ceil((lead + days) / 7) * 7; c++) {
    const d = c - lead + 1;
    if (d < 1 || d > days) { h += "<div class=\"ydy out\"></div>"; continue; }
    const iso = isoOf(y, m, d), on = (by.get(iso) || []).slice().sort(dayOrder), tone = dayTone(on), gbDay = on.filter(i => i.booking && i.gb).length > 1;
    const cls = "ydy" + (tone ? " st-" + tone : "") + (iso === today ? " today" : "") + (iso < today ? " past" : "") + (on.length > 1 ? " x2" : "");
    const num = "<span class=\"num\">" + d + "</span>" + (on.length > 1 ? "<b class=\"ytwo\" aria-hidden=\"true\">" + on.length + "</b>" : "");
    if (on.length > 1) h += "<div class=\"" + cls + "\" data-iso=\"" + iso + "\"><button type=\"button\" class=\"pcb\" data-do=\"day\" data-day=\"" + iso + "\" data-fid=\"c-" + iso + "\" aria-haspopup=\"true\" aria-label=\"" + (gbDay ? esc(gbLabel(iso, on)) : on.length + " things on " + fmt(iso) + ": " + esc(on.map(i => i.name + ", " + word(i)).join("; "))) + "\">" + num + "</button></div>";
    else if (on.length) h += "<div class=\"" + cls + "\" data-iso=\"" + iso + "\"><button type=\"button\" class=\"pcb\" data-do=\"item\" data-item=\"" + on[0].id + "\" data-fid=\"c-" + iso + "\" aria-haspopup=\"dialog\" aria-label=\"Open " + esc(on[0].name) + ", " + word(on[0]) + ", " + fmt(iso) + "\">" + num + "</button></div>";
    else if (freeDay(iso, false)) h += "<div class=\"" + cls + "\" data-iso=\"" + iso + "\"><button type=\"button\" class=\"pcb\" data-do=\"empty\" data-fid=\"c-" + iso + "\" aria-haspopup=\"dialog\" aria-label=\"" + fmt(iso) + ", nothing booked. Add a booking\">" + num + "</button></div>";
    else h += "<div class=\"" + cls + "\" data-iso=\"" + iso + "\">" + num + "</div>";      /* gone, or someone the filter hides is on it */
  }
  return h;
}
/** Draws the opened month for the picked month. slide: "r" or "l" after a swipe sideways. */
function drawMonth(slide) {
  const wrap = $("#ymon"); if (!wrap) return;
  const n = ymIx(), [y, m] = S.ym, its = monthItems(n), past = n < nowIx(), key = isoOf(y, m, 1).slice(0, 7);
  $("#ym-title", wrap).textContent = ixName(n, true).toLowerCase();
  $(".ymsheet", wrap).setAttribute("aria-label", ixName(n, true));
  const notes = gbNotesHtml(key);
  const body = $("#ymbody", wrap);
  body.innerHTML = notes + "<div class=\"ymdows\" aria-hidden=\"true\">" + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => "<span>" + d + "</span>").join("") + "</div>" +
    "<div class=\"ymgrid\" id=\"grid\">" + monthDays(y, m, its) + "</div>" +
    "<div class=\"ymrows\">" + (its.length ? its.map(i => wrowHtml(i, "ym")).join("") : "<p class=\"ymempty\">" + esc(emptyWords(n)) + "</p>") + "</div>" +
    (past ? "" : "<button type=\"button\" class=\"ymadd k-gold\" data-do=\"wadd\" data-fid=\"ym-add\" aria-haspopup=\"dialog\">" + addWords(n) + "</button>");
  if (slide) slideIn(body, slide);
}
/** The opened month moves on (or back) one month; the wall's ring and panel follow, and its twelve months if it leaves them. */
function monthStep(by) {
  closeHold(true);
  S.ym = ixYm(ymIx() + by);
  keepFocus(() => drawWall({ mslide: by > 0 ? "r" : "l" }));
}
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || e.defaultPrevented || !$("#ymon") || dlg.open || (typeof fc !== "undefined" && fc) || $("#holdm") || (typeof findOpen === "function" && findOpen())) return;
  e.preventDefault(); closeMonth();
});
/* While the month is up, Tab stays in it. */
document.addEventListener("keydown", e => {
  const wrap = $("#ymon"); if (e.key !== "Tab" || !wrap || dlg.open || (typeof fc !== "undefined" && fc) || $("#holdm")) return;
  const all = $$("button:not([tabindex='-1']), a[href]", $(".ymsheet", wrap)).filter(b => b.offsetParent !== null); if (!all.length) return;
  const first = all[0], last = all[all.length - 1], a = document.activeElement;
  if (!wrap.contains(a)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && (a === first || a === $("#ym-title"))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
});
/* A sheet (or the docket) opened over the month and closed again: the page is held again, as it was. */
dlg.addEventListener("close", () => { if ($("#ymon")) setTimeout(() => { if ($("#ymon") && !dlg.open) lockPage(); }, 0); });

/* ---------- a finger on the opened month: down closes it, sideways goes to the next or the last month ---------- */
let ymd = null;
document.addEventListener("touchstart", e => {
  ymd = null;
  const sheet = e.target.closest && e.target.closest("#ymon .ymsheet"), wrap = $("#ymon");
  if (!wrap) return;
  if (!sheet) { if (e.target.closest && e.target.closest(".ymscrim")) ymd = { scrim: true }; return; }
  if (e.touches.length !== 1) return;
  const t = e.touches[0], r = sheet.getBoundingClientRect();
  ymd = { sheet, body: $("#ymbody", sheet), x: t.clientX, y: t.clientY, top: t.clientY - r.top < 64 || !!e.target.closest(".grab, .ymhead"), at0: sheet.scrollTop, way: "", dx: 0, dy: 0, base: 0, hist: [[t.clientX, t.clientY, e.timeStamp]] };
}, { passive: true });
document.addEventListener("touchmove", e => {
  const d = ymd; if (!d) return;
  if (d.scrim) { if (e.cancelable) e.preventDefault(); return; }       /* the dark layer never scrolls the page */
  if (d.off || e.touches.length !== 1) return;
  const t = e.touches[0], dx = t.clientX - d.x, dy = t.clientY - d.y;
  if (!d.way) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (typeof dayHold !== "undefined" && dayHold && dayHold.fired) { d.off = true; return; }      /* a hold opened the add card */
    if (Math.abs(dx) > Math.abs(dy)) d.way = "x";
    else if (dy > 0 && (d.top || d.sheet.scrollTop <= 0)) d.way = "y";
    else { d.off = true; return; }                                    /* up, or down inside the scrolled sheet: it scrolls */
    closeHold(true);
    if (d.way === "y" && !lessMotion()) d.base = moveHold(d.sheet).y;    /* still sliding up: the finger takes it from where it has got to */
  }
  if (e.cancelable) e.preventDefault();
  d.dx = dx; d.dy = dy;
  d.hist.push([t.clientX, t.clientY, e.timeStamp]); while (d.hist.length > 2 && e.timeStamp - d.hist[0][2] > 100) d.hist.shift();
  if (lessMotion()) return;                                              /* with Reduce Motion nothing follows the finger */
  if (d.way === "x") { d.body.style.transition = "none"; d.body.style.transform = "translateX(" + dx + "px)"; d.body.style.opacity = String(Math.max(.4, 1 - Math.abs(dx) / 500)); }
  else { d.sheet.style.transition = "none"; d.sheet.style.transform = "translateY(" + Math.max(0, d.base + dy) + "px)"; }
}, { passive: false });
const ymLetGo = e => {
  const d = ymd; ymd = null;
  if (!d || d.scrim || !d.way) return;
  ymDragged = performance.now();
  const a = d.hist[0], z = d.hist[d.hist.length - 1], still = e.timeStamp - z[2] > 100;
  const vx = still ? 0 : (z[0] - a[0]) / Math.max(1, z[2] - a[2]), vy = still ? 0 : (z[1] - a[1]) / Math.max(1, z[2] - a[2]);
  const ease = "cubic-bezier(.23,1,.32,1)";
  if (d.way === "x") {
    const by = Math.abs(d.dx) > 70 || Math.abs(vx) > .45 ? (d.dx < 0 ? 1 : -1) : 0;
    d.body.style.transition = lessMotion() ? "none" : "transform 240ms " + ease + ", opacity 240ms " + ease;
    d.body.style.transform = ""; d.body.style.opacity = "";
    if (by) { d.body.style.transition = "none"; monthStep(by); }
    return;
  }
  const away = d.base + d.dy > d.sheet.offsetHeight * .25 || (vy > .5 && d.dy > 10);
  if (away) { closeMonth(false, vy); return; }
  moveBack(d.sheet);                                                  /* not far enough: it springs back, no bounce */
};
document.addEventListener("touchend", ymLetGo); document.addEventListener("touchcancel", ymLetGo);
/* the tap that ends a swipe opens nothing (here, and on the wall's twelve months after their own swipe) */
document.addEventListener("click", e => {
  const on = e.target.closest && e.target.closest("#ymon, #wtiles");
  if (on && performance.now() - (on.id === "ymon" ? ymDragged : wallDragged) < 400) { e.preventDefault(); e.stopPropagation(); }
}, true);

/* ---------- taps ---------- */
Object.assign(TAPS, {
  "wkey": el => wallKeyTo(+el.dataset.k),
  "wmonth": el => +el.dataset.ix === ymIx() && phone() ? openMonth() : wallPick(+el.dataset.ix),      /* version 60: a second tap opens it */
  "wmore": el => wallMore(+el.dataset.by),
  "ym-close": () => closeMonth(),
  /* a row: the card its day opens, out of the row (card.js) */
  "yrow": el => { const i = itemOf(el.dataset.item); if (i) openDayCard(el, i, keyed); },
  /* the booking docket, its Date calendar on the picked month (keen.js) */
  "wadd": () => { const [y, m] = S.ym; openNew({}, "", null, { dk: { calM: isoOf(y, m, 1) } }); }
});
/* Phone and laptop draw the Calendar differently: crossing between them draws it again. */
let wallPhone = phone();
addEventListener("resize", () => {
  const p = phone(); if (p === wallPhone) return;
  wallPhone = p;
  closeMonth(true);
  if (S.tab === "clients" && S.data && $("#view [data-screen=clients]") && !dlg.open) { if (typeof fc !== "undefined" && fc) fcEnd(true); go("clients"); }
});
