"use strict";
/* wmhb app: the frame. The side menu, the tabs, the sheets, and talking to the tracker.
   Each screen lives in its own file beside this one (clients.js and so on). */

/* The /exec address of the new back end, the Apps Script project "wmhb app 2". It is no use to anyone without the key.
   If it is emptied, or the page address ends in ?demo, the page shows made-up sample data and saves nothing. */
const API = "https://script.google.com/macros/s/AKfycbxCelu-LC38ofC3zWNnGrJfFM3VeH4injtC13eEpnJMNVqBjcvWzCToEE-aKsUI1wIe_w/exec";
const DEMO = !API || /[?&]demo\b/.test(location.search);
/* The key comes from the page address (#k=...) and is kept on this device only. It is never written in this file. */
let KEY = (/[#&]k=([^&]+)/.exec(location.hash) || [])[1] || "";
try { if (KEY) localStorage.setItem("wmhb2.k", KEY); else KEY = localStorage.getItem("wmhb2.k") || ""; } catch (e) {}
/* Version 43: the key leaves the address once this phone has it, but only in the app opened from the home screen. On an iPhone
   the home-screen app keeps its own storage and is made from Safari's address, so in Safari the key must stay in the address
   until Add to Home Screen. The home-screen app always starts from the address it was added with, so it never loses the key. */
try {
  const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  if (installed && /[#&]k=/.test(location.hash) && localStorage.getItem("wmhb2.k") === KEY) {
    const rest = location.hash.replace(/^#/, "").split("&").filter(p => !/^k=/.test(p)).join("&");
    history.replaceState(history.state, "", location.pathname + location.search + (rest ? "#" + rest : ""));
  }
} catch (e) { /* the address stays as it was */ }

/* ---------- small helpers ---------- */
const DAY = 864e5;
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-NZ");
const txt = v => v == null ? "" : String(v).trim();
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const ms = iso => Date.parse(iso + "T00:00:00Z");
const addDays = (iso, n) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
const dParts = iso => { const d = new Date(ms(iso)); return { wd: WD[d.getUTCDay()], d: d.getUTCDate(), mo: MO[d.getUTCMonth()], m: d.getUTCMonth(), y: d.getUTCFullYear() }; };
const fmt = iso => { const p = dParts(iso); return p.wd + " " + p.d + " " + p.mo; };
const isoOf = (y, m, d) => y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
function todayIso() {
  const p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "Pacific/Auckland", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).forEach(x => p[x.type] = x.value);
  return p.year + "-" + p.month + "-" + p.day;
}
const clock = t => new Intl.DateTimeFormat("en-NZ", { timeZone: "Pacific/Auckland", hour: "numeric", minute: "2-digit" }).format(new Date(t)).replace(/\s/g, " ").toLowerCase();
/** When the tracker was read, in words: "9:14 am today", "4:02 pm yesterday", "11:30 am on Sat 28 Nov". */
const readWhen = t => { const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date(t)), today = todayIso();
  return clock(t) + (d === today ? " today" : d === addDays(today, -1) ? " yesterday" : " on " + fmt(d)); };
const listAnd = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const phone = () => !matchMedia("(min-width:1000px)").matches;
const copy = x => JSON.parse(JSON.stringify(x));
const CHECK = "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\"><path d=\"M5 12l5 5L20 7\"/></svg>";
const PLUS = "<span class=\"plus\" aria-hidden=\"true\"><i></i><i class=\"v\"></i></span>";
const RULER = (() => { let p = "M0 0h500v6H0zM0 0h6v57h-6z"; for (let x = 22, k = 0; x <= 472; x += 25, k++) p += "M" + x + " 0h6v" + [23, 39, 23, 57][k % 4] + "h-6z"; return p + "M494 0h6v57h-6z"; })();
const LOGO = "<div class=\"logo\" role=\"img\" aria-label=\"wmhb\"><div>wmhb</div><svg aria-hidden=\"true\" width=\"76\" height=\"9\" viewBox=\"0 0 500 57\"><path d=\"" + RULER + "\"/></svg></div>";

/* ---------- what the app knows ---------- */
const S = { tab: "clients", data: null, readAt: 0, trouble: "", T: null, payBy: {}, payAll: {} }; /* version 67: opens on the Calendar */

/* ---------- names ---------- */
/* "Glow Studio (Mia)" is a business with its contact in brackets. */
const contactOf = name => (/\(([^)]+)\)\s*$/.exec(name) || [])[1] || "";
const withoutBrackets = name => name.replace(/\s*\([^)]*\)\s*$/, "") || name;
/** The short name under a calendar date: the contact if there is one in brackets, otherwise the first name. */
const calendarName = name => contactOf(name) || name.split(/\s+/)[0];
/** The short name on a chip: the business, or the first name. */
const chipName = name => contactOf(name) ? withoutBrackets(name) : name.split(/\s+/)[0];

/* ---------- the booking terms: read from the Prices tab, as the tracker sends it ---------- */
const firstNumber = v => { const m = /\d[\d,]*(?:\.\d+)?/.exec(String(v == null ? "" : v)); return m ? Number(m[0].replace(/,/g, "")) : null; };
const sum = (list, key) => list.reduce((s, x) => s + num(x[key || "amount"]), 0);
/**
 * No amount and no number of days is written in this app. They come from the Prices tab (tracker v3):
 *  - the packages table, headings in row 5: B Package, C For, F Bond? (Yes or No), O Balance due (days before),
 *    P Deposit (an amount such as "$200"; since 9 Dec 2026 every package's is an amount, though "30% of the total" still reads);
 *  - the booking terms under it ("Booking terms"): the smallest deposit that marks a booking Booked, the bond, and the invoice
 *    number the old 7-day terms run up to;
 *  - for the "Client is keen" form (version 34): each package's D Price, E Hours, G Extra hour price and the extras it includes
 *    (the ticks in H to N, by their headings), and the Extras table (headings Extra, Price, Per, and since version 48 Offered?).
 * Version 48: nothing is read from a fixed cell. The package table is found by its "Package" heading and read down to the first
 * row without Yes or No under Bond?; the Extras table by its heading row; the terms by their labels under "Booking terms". So
 * a package row inserted in the tracker (Milestone, 9 Dec 2026) moves nothing the app reads.
 */
function readTerms(data) {
  const g = (data && data.prices) || [], cell = (r, c) => txt(g[r] && g[r][c]);
  const T = { smallestDeposit: null, bond: null, oldTo: 0, oldDays: null, holdDays: null, packages: {}, extras: [], order: [] };
  const hr = g.findIndex(r => r && txt(r[1]) === "Package");
  if (hr >= 0) {
    const head = g[hr].map(txt), find = (re, spare) => { const i = head.findIndex((h, c) => c > 1 && re.test(h)); return i >= 0 ? i : spare; };
    const forCol = find(/^for$/i, 2), bondCol = find(/bond/i, 5), dueCol = find(/due/i, 14), depositCol = find(/deposit/i, 15), weeks = /week/i.test(head[dueCol] || "");
    const noPowerCol = find(/no power point/i, -1);          /* one of the included ticks (H to N): "No power point needed" (version 22) */
    const priceCol = find(/^price$/i, 3), hoursCol = find(/^hours$/i, 4), extraHourCol = find(/extra hour price/i, 6);
    /* the included ticks: every heading between Extra hour price and Balance due (H to N in tracker v3) */
    const tickCols = head.map((h, c) => c).filter(c => c > extraHourCol && c < dueCol && head[c]);
    const included = v => !!v && !/^(no|false|0|-|–|—|n\/a|✗|✘)$/i.test(v);        /* a tick, a Yes or a TRUE; not an empty cell, a No or a FALSE */
    /* a package row has Yes or No under Bond?: the list stops at the first row that doesn't (the tracker has a note straight
       after the last package, then the Extras table, with no empty row between) */
    for (let r = hr + 1; r < g.length && cell(r, 1) && /^(yes|no)$/i.test(cell(r, bondCol)); r++) {
      const due = firstNumber(cell(r, dueCol));
      T.order.push(cell(r, 1));
      T.packages[cell(r, 1)] = { for: cell(r, forCol), bond: /^yes$/i.test(cell(r, bondCol)), dueDays: due == null ? null : due * (weeks ? 7 : 1), deposit: cell(r, depositCol), noPower: noPowerCol >= 0 && included(cell(r, noPowerCol)),
        price: firstNumber(cell(r, priceCol)), hours: firstNumber(cell(r, hoursCol)), extraHour: firstNumber(cell(r, extraHourCol)), includes: tickCols.filter(c => included(cell(r, c))).map(c => head[c]) };
    }
  }
  /* the Extras table (version 34): a heading row "Extra", "Price", "Per", then one row for each extra until an empty one.
     Version 48: an "Offered?" column, where No hides that extra from a new booking (battery power, 9 Dec 2026); empty is Yes */
  const xr = g.findIndex((row, r) => r !== hr && /^extras?$/i.test(cell(r, 1)) && cell(r, 2));
  if (xr >= 0) {
    const head = g[xr].map(txt), priceAt = Math.max(2, head.findIndex(h => /^price$/i.test(h))), perAt = head.findIndex(h => /^per$/i.test(h)), offeredAt = head.findIndex((h, c) => c > 1 && /^offered/i.test(h));
    for (let r = xr + 1; r < g.length && cell(r, 1); r++) T.extras.push({ name: cell(r, 1), price: firstNumber(cell(r, priceAt)), per: perAt >= 0 ? cell(r, perAt) : "", offered: offeredAt < 0 || !/^(no|false|n|✗|✘)$/i.test(cell(r, offeredAt)) });
  }
  /* the booking terms (version 48): by their labels, under the "Booking terms" heading when there is one, so rows can move;
     only a term with no label anywhere falls back to its old row (C29, C30, C31) */
  const termsAt = g.findIndex((row, r) => r !== hr && /^booking terms$/i.test(cell(r, 1)));
  const term = (re, usual) => {
    const at = g.findIndex((row, r) => r !== hr && r > termsAt && re.test(cell(r, 1)) && cell(r, 2) !== "");
    return at >= 0 ? at : usual;
  };
  const depositRow = term(/deposit/i, 28), bondRow = term(/bond/i, 29), oldRow = term(/old .*terms/i, 30);
  T.smallestDeposit = firstNumber(cell(depositRow, 2)); T.bond = firstNumber(cell(bondRow, 2));
  T.oldTo = firstNumber(cell(oldRow, 2)) || 0; T.oldDays = firstNumber(cell(oldRow, 1));        /* the "7" in "Old 7-day terms" */
  /* version 49: how many days the date is held for the deposit ("Date held for (days)", 7), by its label only: no fallback row */
  const holdAt = g.findIndex((row, r) => r !== hr && r > termsAt && /^date held for/i.test(cell(r, 1)) && cell(r, 2) !== "");
  T.holdDays = holdAt >= 0 ? firstNumber(cell(holdAt, 2)) : null;
  return T;
}
/* Bookings up to this invoice number were taken on the first deposit, whatever the package's Deposit column says now. */
const FIRST_DEPOSIT_UP_TO = 8;
/* A deposit written as a share of the total is rounded to the nearest this many dollars. */
const DEPOSIT_ROUNDS_TO = 50;
/* The four kinds of event, the same four as the calendar's filter, and the event types on the Settings tab that belong to each.
   This list is fixed (Aadil, 26 Nov 2026). It is not worked out from the wording: an event type that is not on it has no kind.
   names = what a package's "For" column (Prices, column C) calls the kind. They are matched whole, as written in tracker v3. */
const EVENT_KINDS = [
  { names: ["Weddings"], types: ["Wedding"] },
  { names: ["Birthdays & celebrations", "Celebrations"], types: ["Engagement party", "Birthday", "Anniversary", "Baby shower", "Other celebration"] },
  { names: ["Corporate (30% deposit)", "Corporate"], types: ["Brand / corporate"] },
  { names: ["Markets & fairs", "Markets"], types: ["Expo / show", "Market / fair"] }
];
/* Version 46: a free event. On the calendar as Booked, with no invoice, no money and no bond. The Clients tab's Package says "Free event". */
const FREE_EVENT = "Free event";
const isFree = b => !!b && txt(b.pkg).toLowerCase() === FREE_EVENT.toLowerCase();
const sameWords = (a, b) => { const tidy = v => txt(v).toLowerCase().replace(/\band\b/g, "&").replace(/\s+/g, " "); return tidy(a) === tidy(b); };
const kindOfType = type => EVENT_KINDS.find(k => k.types.some(t => sameWords(t, type))) || null;
const kindOfPackage = p => EVENT_KINDS.find(k => k.names.some(n => sameWords(n, p.for))) || null;
/**
 * The deposit for one booking, or null when it can't be told (then no amount is shown).
 * It is the Deposit of the booking's package. A package with none (Custom) takes the deposit of the packages for the same kind of event.
 */
function depositOf(b, T, total) {
  const invNo = /^INV-(\d+)$/.exec(txt(b.invoice));
  if (invNo && +invNo[1] <= FIRST_DEPOSIT_UP_TO) return T.smallestDeposit;
  const read = words => {
    const share = /(\d+(?:\.\d+)?)\s*%/.exec(txt(words));
    if (share) return total > 0 ? Math.round(total * share[1] / 100 / DEPOSIT_ROUNDS_TO) * DEPOSIT_ROUNDS_TO : null;
    return firstNumber(words);
  };
  const own = T.packages[txt(b.pkg)], fromOwn = own ? read(own.deposit) : null;
  if (fromOwn != null) return fromOwn;
  const kind = kindOfType(b.type);
  if (!kind) return null;
  const same = Object.keys(T.packages).map(name => T.packages[name]).filter(p => txt(p.deposit) && kindOfPackage(p) === kind).map(p => txt(p.deposit)).filter((d, i, a) => a.indexOf(d) === i);
  return same.length === 1 ? read(same[0]) : null;
}
/** A date written inside a line of words, such as "Balance due Sat 5 Dec". near = a date it should be close to. */
function dateIn(words, near) {
  const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?/.exec(txt(words)); if (!m) return null;
  const mo = MO.findIndex(x => x.toLowerCase() === m[2].toLowerCase()); if (mo < 0) return null;
  if (m[3]) return isoOf(+m[3], mo, +m[1]);
  const y = +near.slice(0, 4), tries = [y - 1, y, y + 1].map(yy => isoOf(yy, mo, +m[1]));
  return tries.sort((a, b) => Math.abs(ms(a) - ms(near)) - Math.abs(ms(b) - ms(near)))[0];
}
/** A booking's whole deposit: the tracker's Deposit column, or, until the tracker has one, worked out here. null = it can't be told. */
const depositFor = (b, T, total) => b.deposit == null ? depositOf(b, T, total) : txt(b.deposit) === "" ? null : num(b.deposit);
/**
 * Where a booking is up to, from the hire money alone (never the bond), as the tracker's Status formula has it (version 20):
 * waiting = less than its deposit in, deposit = the deposit in but not the total, booked = the total in, done = paid in full
 * and the event day is over. A past event that isn't paid in full keeps its money stage, so it still gets chased.
 */
function stageOf(received, deposit, total, date, today) {
  if (total > 0 && received >= total) return date && date < today ? "done" : "booked";
  return received > 0 && received >= (deposit || 0) ? "deposit" : "waiting";
}
/* The tracker's Status for each stage. */
const STAGE_STATUS = { waiting: "Waiting on deposit", deposit: "Deposit received", booked: "Booked", done: "Done" };
/**
 * What the app works out about one booking's money: what is still to pay and by when, and where the bond is at.
 * stage: waiting, deposit, booked, done (stageOf) or cancelled. deposit: the whole deposit. next: the next amount due.
 * plan: every amount still to come, with its due date. bond: none (this package takes no bond), due, held or back.
 */
function moneyOf(b) {
  const T = S.T || readTerms(null), today = todayIso(), pkg = T.packages[txt(b.pkg)];
  const date = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? b.date : null;
  if (isFree(b)) {                         /* version 46: Booked (Done once it has been), $0, nothing to pay, no bond, whatever the tracker's formulas say */
    const off = txt(b.cancelled) === "Yes" || txt(b.status) === "Cancelled", stage = off ? "cancelled" : date && date < today ? "done" : "booked";
    return { free: true, stage, done: stage === "done", past: !!date && date < today, cancelled: off, date, total: 0, received: 0, owing: 0, deposit: null, next: null, plan: [],
      balanceDue: null, termsDue: null, depositDue: null, closeIn: false, hold: { until: null, ended: false, typed: false, soon: false, allDue: null, days: null }, bond: "none", bondAmount: T.bond, bondHeld: 0 };
  }
  const total = num(b.total), received = num(b.received), owing = Math.max(0, num(b.owing));
  const cancelled = txt(b.cancelled) === "Yes" || txt(b.status) === "Cancelled", whole = depositFor(b, T, total);
  const stage = cancelled ? "cancelled" : stageOf(received, whole, total, date, today);
  const pays = S.payBy[b.invoice] || [], bondIn = sum(pays.filter(p => p.what === "Bond in")), bondBack = sum(pays.filter(p => p.what === "Bond back"));
  const said = txt(b.bond).toLowerCase();
  const bond = said === "returned" || (bondBack > 0 && bondBack >= bondIn) ? "back" : said === "held" || bondIn > bondBack ? "held" : pkg && pkg.bond ? "due" : "none";
  const invNo = /^INV-(\d+)$/.exec(txt(b.invoice));
  const dueDays = invNo && T.oldTo && T.oldDays && +invNo[1] <= T.oldTo ? T.oldDays : pkg ? pkg.dueDays : null;
  /* version 40: for an event closer than its terms allow (the balance's due day on or before the day the booking email went, Money
     "Invoice sent"), the deposit, balance and bond are all due together, 48 hours after it went (Aadil, 2 Dec). */
  const termsDue = date && dueDays != null ? addDays(date, -dueDays) : null, sent = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? b.invoiceSent : null;
  const depositDue = sent ? addDays(sent, 2) : null, closeIn = !!sent && !!termsDue && termsDue <= sent, balanceDue = closeIn ? depositDue : termsDue;
  const hold = holdOf(b, T, sent, termsDue, today);
  const written = dateIn(b.nextStep, date || today);
  const left = whole == null ? null : Math.max(0, Math.min(whole - received, owing));        /* what is left of the deposit */
  const depositNext = stage === "waiting";
  /* version 49: the deposit has no due day, only the day the date is held until (hold.until); a hold that has ended is not late.
     Close in, it is due with the rest (hold.allDue). A date written in Next step is the balance's, never the deposit's. */
  const next = owing <= 0 ? null : depositNext ? { what: received > 0 ? "Rest of deposit" : "Deposit", amount: left, due: hold.allDue, held: hold.until, ended: hold.ended }
    : { what: "Balance", amount: owing, due: written || balanceDue };
  const plan = [];
  if (owing > 0 && depositNext && left) { plan.push({ amount: left, due: hold.allDue || hold.until || today }); if (owing > left) plan.push({ amount: owing - left, due: balanceDue || date }); }
  else if (owing > 0) plan.push({ amount: owing, due: written || balanceDue || date });
  return { stage, done: stage === "done", past: !!date && date < today, cancelled, date, total, received, owing, deposit: whole, next, plan, balanceDue, termsDue, depositDue, closeIn, hold, bond, bondAmount: T.bond,
    bondHeld: bond === "held" ? (bondIn - bondBack > 0 ? bondIn - bondBack : num(T.bond)) : 0 };
}
/**
 * Version 49 (Aadil, 10 Dec): the deposit locks in the date, and until it is paid the date is held until a named day. Gives back
 * {until, ended, typed, soon, allDue, days}:
 *  - soon: an event closer than its terms allow (the balance's due day on or before the day the booking email went, or today
 *    before it goes): the deposit, balance and bond are all due together 48 hours after it goes (allDue, today + 2 before then);
 *  - otherwise until = the day the email went (today before it goes) + the Prices tab's "Date held for (days)", or the balance's
 *    due day if that comes first; a "Hold until" typed on the Money tab wins over both;
 *  - ended: that day has passed. It is never late: the booking stays Waiting on deposit.
 * until is null when nothing can be told (no hold days on the tracker), or close in.
 */
function holdOf(b, T, sent, termsDue, today) {
  const typed = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.holdUntil)) ? b.holdUntil : null, from = sent || today;
  const soon = !typed && !!termsDue && termsDue <= from, days = T.holdDays;
  let until = typed;
  if (!until && !soon && days != null) { until = addDays(from, days); if (termsDue && until > termsDue) until = termsDue; }
  return { until, ended: !!until && until < today, typed: !!typed, soon, allDue: soon ? addDays(from, 1) : null, days };      /* version 62: the day after (was 48 hours) */
}
const live = b => txt(b.client) && txt(b.status) !== "Cancelled" && txt(b.cancelled) !== "Yes";
/** The rows of Payments and Expenses that count: a removed row stays in the tracker, marked with the day it was removed. */
const kept = list => (list || []).filter(x => !x.removed);
/**
 * After a change on this phone, a booking's money as the tracker's formulas will work it out (it answers a moment later):
 * Received from its Hire payments, Owing, the bond, and its status (Cancelled, Date needed, then the money: stageOf).
 */
function recount(data, invoice) {
  const b = (data.bookings || []).find(x => x.invoice === invoice); if (!b || !invoice) return;
  const pays = kept(data.payments).filter(p => p.invoice === invoice), of = what => sum(pays.filter(p => p.what === what));
  b.received = of("Hire"); b.owing = txt(b.cancelled) === "Yes" ? 0 : Math.max(0, num(b.total) - b.received);
  b.bond = of("Bond back") > 0 ? "Returned" : of("Bond in") > 0 ? "Held" : "";
  const T = S.T || readTerms(data), date = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? b.date : null;
  b.status = txt(b.cancelled) === "Yes" ? "Cancelled" : !date ? "Date needed" : STAGE_STATUS[stageOf(b.received, depositFor(b, T, num(b.total)), num(b.total), date, todayIso())];
  data.reports = null;                     /* the tracker's own totals are out of date until it answers */
}

/* ---------- how a client got in touch: Aadil's seven, each with a one-colour icon ---------- */
const SOURCE_ICON = {
  "Instagram": '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle class="fill" cx="17.3" cy="6.7" r="1.2"/>',
  "Messenger": '<path d="M12 3.5c-4.8 0-8.5 3.5-8.5 8.1 0 2.5 1.1 4.6 2.9 6.1V21l2.9-1.6c.9.3 1.8.4 2.7.4 4.8 0 8.5-3.5 8.5-8.1S16.8 3.5 12 3.5z"/><path d="M7.5 14l3.1-3.3 2.4 2.1 3.5-3.6"/>',
  "WhatsApp": '<path d="M4.3 19.7l1.2-3.9a8.5 8.5 0 1 1 3.1 3z"/><path d="M9.2 8.2c.1 3.2 3.2 6.4 6.6 6.6l.9-1.6-1.9-1-1 .8c-1-.5-1.9-1.4-2.4-2.4l.8-1-1-1.9z"/>',
  "TikTok": '<path d="M13.5 3.5v11.3a3.7 3.7 0 1 1-3.7-3.7"/><path d="M13.5 3.5c.5 2.7 2.4 4.6 5 4.8"/>',
  "Text or call": '<path d="M7 3.7l2.8-.2 1.5 4.1-2 1.4a10.5 10.5 0 0 0 5.7 5.7l1.4-2 4.1 1.5-.2 2.8a2 2 0 0 1-2.1 1.9A16.6 16.6 0 0 1 5.1 5.8 2 2 0 0 1 7 3.7z"/>',
  "Email": '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.8 7.2L12 13l8.2-5.8"/>',
  "Website form": '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.7 2.6 14.3 0 17M12 3.5c-2.6 2.7-2.6 14.3 0 17"/>'
};
const SOURCES = Object.keys(SOURCE_ICON);
const sourceIcon = (name, size) => "<svg class=\"sico\" aria-hidden=\"true\" width=\"" + (size || 16) + "\" height=\"" + (size || 16) + "\" viewBox=\"0 0 24 24\">" + (SOURCE_ICON[name] || "") + "</svg>";
/** How a booking or an enquiry got in touch: its own column, or for an enquiry with none, its contact text where that is clear. */
function sourceOf(x, enquiry) {
  if (txt(x.gotInTouch)) return { source: txt(x.gotInTouch), handle: txt(x.handle) };
  if (!enquiry) return { source: "", handle: "" };
  const c = txt(x.contact), insta = /^instagram\s+(@\S+)/i.exec(c), call = /^phone\s+([\d\s()+-]{7,})$/i.exec(c);
  return insta ? { source: "Instagram", handle: insta[1] } : call ? { source: "Text or call", handle: call[1].trim() }
    : /^[\d\s()+-]{7,}$/.test(c) ? { source: "Text or call", handle: c } : /^\S+@\S+\.\S+$/.test(c) ? { source: "Email", handle: c } : { source: "", handle: "" };
}
/** The small tag: the icon and the name. who = the client's id ("b12", "q5"): then a tap on it changes it. */
function sourceTag(src, who, inRow) {
  const inner = src.source ? sourceIcon(src.source, 14) + "<span>" + esc(src.source) + "</span>" : "<span>How they got in touch?</span>";
  if (!src.source && inRow) return "";
  /* on a list row the row itself is the button: the tag inside it opens the change, the rest of the row the client */
  if (inRow) return "<span class=\"stag\" data-src=\"" + who + "\">" + inner + "</span>";
  return who ? "<button type=\"button\" class=\"stag" + (src.source ? "" : " none") + "\" data-do=\"src-open\" data-who=\"" + who + "\" data-fid=\"src-" + who + "\" aria-haspopup=\"dialog\" aria-label=\"How they got in touch: " + esc(src.source || "not set") + ". Change it\">" + inner + "</button>"
    : src.source ? "<span class=\"stag\">" + inner + "</span>" : "";
}
/* NZ numbers for WhatsApp: 021 555 0101 is +64 21 555 0101. 00 at the start means + (version 73) */
const telOf = n => txt(n).replace(/[^\d+]/g, "");
const intlOf = n => { const d = telOf(n).replace(/^(\+|00)/, ""); return /^0/.test(d) ? "64" + d.slice(1) : d; };
const waLink = n => "https://wa.me/" + intlOf(n);
/**
 * Every way to reach a client, as rows: [label, what it says, [[link words, address], ...]]. A phone can be called, texted or messaged on
 * WhatsApp (version 73), an email emailed, and a handle opens its app.
 */
function contactRows(x, enquiry) {
  const src = sourceOf(x, enquiry), rows = [], seen = new Set();
  const add = (label, value, links) => { const key = label + "|" + value.toLowerCase(); if (!value || seen.has(key)) return; seen.add(key); rows.push([label, value, links]); };
  const phoneOf = v => [["Call", "tel:" + telOf(v)], ["Text", "sms:" + telOf(v)], ["WhatsApp", waLink(v)]];
  const handle = src.handle, bare = handle.replace(/^@/, "");
  if (src.source === "Instagram" && handle) add("Instagram", "@" + bare, [["Open", "https://instagram.com/" + encodeURIComponent(bare)]]);
  if (src.source === "Messenger" && handle) add("Messenger", handle, [["Open", "https://m.me/" + encodeURIComponent(bare)]]);
  if (src.source === "TikTok" && handle) add("TikTok", "@" + bare, [["Open", "https://www.tiktok.com/@" + encodeURIComponent(bare)]]);
  if (src.source === "WhatsApp" && handle) add("WhatsApp", handle, [["Open", waLink(handle)]]);
  if (src.source === "Text or call" && handle) add("Phone", handle, phoneOf(handle));
  if (src.source === "Email" && /@/.test(handle)) add("Email", handle, [["Email", "mailto:" + handle]]);
  if (!enquiry) {
    if (txt(x.phone)) add("Phone", txt(x.phone), phoneOf(x.phone));
    if (txt(x.email)) add("Email", txt(x.email), [["Email", "mailto:" + txt(x.email)]]);
    if (txt(x.insta)) { const n = txt(x.insta).replace(/^@/, ""); add("Instagram", "@" + n, [["Open", "https://instagram.com/" + encodeURIComponent(n)]]); }
  } else if (!rows.length && txt(x.contact)) add("Contact", txt(x.contact), []);
  return rows;
}
const contactHtml = rows => rows.map(r => "<div class=\"crow\"><span class=\"cl\">" + esc(r[0]) + "</span><span class=\"cv\">" + esc(r[1]) + "</span><span class=\"ca\">" +
  r[2].map(l => "<a class=\"cbtn\" href=\"" + esc(l[1]) + "\"" + (/^https:/.test(l[1]) ? " target=\"_blank\" rel=\"noopener\"" : "") + " aria-label=\"" + esc(l[0] + " " + r[1]) + "\">" + esc(l[0]) + "</a>").join("") + "</span></div>").join("");
/** "Birthday, Sat 12 Dec, INV-0003" and the like. The year shows only when it is not this year. */
const dayOf = iso => iso ? fmt(iso) + (dParts(iso).y !== +todayIso().slice(0, 4) ? " " + dParts(iso).y : "") : "no date yet";

/* ---------- the tabs ---------- */
/* Money's dollar sign (version 27): thicker and a little smaller than the first one, its stroke set on the path */
const DOLLAR = '<path d="M15.6 8.3c-.5-1.3-1.9-2.1-3.6-2.1-2.1 0-3.6 1.1-3.6 2.8 0 1.6 1.3 2.3 3.6 2.9s3.6 1.3 3.6 2.9c0 1.7-1.5 2.8-3.6 2.8-1.7 0-3.1-.8-3.6-2.1M12 4.2v15.6" stroke-width="2.3"/>';
const ICON = {
  clients: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  money: DOLLAR,                                           /* a dollar sign since version 27, not the banknote */
  enquiries: '<path d="M5 4.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-4.5 3.5v-3.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z"/>',      /* a speech bubble (version 44) */
  eventday: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 3h6v3H9zM8.5 12.8l2.2 2.2 4.8-4.8"/>',
  videos: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.2v5.6l4.8-2.8z"/>',
  designs: '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3"/>',
  prices: '<path d="M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7z"/><circle cx="8" cy="9" r="1.4"/>',
  partners: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M15.5 14.2a4.6 4.6 0 0 1 5 5.3"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'
};
/* next = a tab that is not designed yet (Partners and Settings): it shows what it will have. Every other tab has its screen in SCREENS. */
const TABS = [
  { id: "clients", label: "Calendar" },                    /* "Clients" until version 26; the id stays */
  { id: "enquiries", label: "Enquiries" },                 /* version 44: its own tab, second (enquiries.js) */
  { id: "money", label: "Money" },
  { id: "eventday", label: "Event day" },
  { id: "videos", label: "Videos" },
  { id: "designs", label: "Designs" },
  { id: "prices", label: "Prices and packages", group: "Business" },
  { id: "partners", label: "Partners", group: "Business", next: ["Decor businesses that send you clients", "Who referred who, and the 10% fee owed"] },
  { id: "settings", label: "Settings", end: true, next: ["Aadil’s and Sara’s logins", "Email signature and templates"] }
];
/* A screen adds itself here: SCREENS.clients = { html(), fill(), right, side }.
   right = a button for the top right. side = what sits right of the title on a laptop, if not that button.
   A screen with pages of its own (Designs) may also have top() = its own top for a page, cls() = a class for the page
   being drawn, and reset() = go back to its first page, for when its tab is tapped in the menu. */
const SCREENS = {};

function drawMenu() {
  const row = t => {
    const n = t.id === "enquiries" ? S.noAction + S.openAgain : 0;      /* version 64: Money has no count */
    return "<button type=\"button\" class=\"m-row\" data-do=\"tab\" data-tab=\"" + t.id + "\" data-fid=\"m-" + t.id + "\"" + (S.tab === t.id ? " aria-current=\"page\"" : "") +
      (t.id === "enquiries" && n ? " aria-label=\"Enquiries, " + enquiryWords() + "\"" : "") + "><svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\">" + ICON[t.id] + "</svg><span class=\"lab\">" + t.label + "</span>" +
      (n ? "<span class=\"count\">" + n + " to do</span>" : "") + "</button>";
  };
  $("#menuList").innerHTML = "<div class=\"m-grp\">" + TABS.filter(t => !t.group && !t.end).map(row).join("") + "</div><h2 class=\"m-h\">Business</h2><div class=\"m-grp\">" + TABS.filter(t => t.group).map(row).join("") + "</div>";
  $("#menuEnd").innerHTML = "<div class=\"m-grp\">" + TABS.filter(t => t.end).map(row).join("") + phoneHtml("m-row", 22, "phone-note-l") + "</div>";
}
/* ---------- Set up another phone (version 43) ----------
   The key no longer stays in the home-screen app's address, so it can't be copied from there. This sends the full private
   link, made from the key this device holds, through the phone's share sheet (a text to Sara), or copies it when there is
   no share sheet. Only shown when this device has the key. The key is never shown, logged or kept anywhere else. */
const PHONE_NOTE = "Send this only to people who should see every booking. They open it in Safari, then Share > Add to Home Screen.";
const PHONE_ICON = '<rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><path d="M10.5 18.5h3"/>';
const phoneHtml = (cls, px, note) => !KEY ? "" : "<button type=\"button\" class=\"" + cls + " phone-share\" data-do=\"phone-share\" data-fid=\"phone-share\" aria-describedby=\"" + note + "\">" +
  "<svg aria-hidden=\"true\" width=\"" + px + "\" height=\"" + px + "\" viewBox=\"0 0 24 24\">" + PHONE_ICON + "</svg><span class=\"lab\">Set up another phone</span></button><p class=\"phone-note\" id=\"" + note + "\">" + esc(PHONE_NOTE) + "</p>";
/** The app's address with this device's key: the app's own page, without ?demo or anything else after it. */
const appLink = () => location.origin + location.pathname + "#k=" + KEY;
async function sharePhone() {
  if (!KEY) return;
  const url = appLink(), done = msg => { if (dlg.open && sheetKind === "more") hide(); if (msg) toast(msg); };
  if (navigator.share) {
    try { await navigator.share({ title: "wmhb app", url }); done(""); return; }
    catch (e) { if (e && e.name === "AbortError") return; }            /* closed without sending: nothing to do */
  }
  try { await navigator.clipboard.writeText(url); done("The private link is copied. Paste it into a text."); }
  catch (e) { done("Couldn’t share or copy the link on this device."); }
}
/** Version 72: what the Enquiries count is made of: "2 with no action and 1 opened again". */
const enquiryWords = () => [S.noAction ? S.noAction + " with no action" : "", S.openAgain ? S.openAgain + " opened again" : ""].filter(Boolean).join(" and ");
function menu(open) {
  $("#menu").classList.toggle("open", open); $("#scrim").classList.toggle("on", open);
  $$("[data-do=menu-open]").forEach(b => b.setAttribute("aria-expanded", open));
  document.body.classList.toggle("lock", open); $("#main").inert = open;
  if (open) focusSoon($("#menu .xbtn")); else if (phone()) { const b = $("[data-do=menu-open]"); if (b) b.focus(); }
}
/** Moves focus to something that is only just becoming visible (the sliding menu), trying again for a few frames. */
function focusSoon(el, tries) {
  el.focus();
  if (document.activeElement !== el && (tries || 0) < 8) requestAnimationFrame(() => { if (menuOpen()) focusSoon(el, (tries || 0) + 1); });
}
const menuOpen = () => $("#menu").classList.contains("open");

/* Refresh is a button at the top of the side menu on a laptop (index.html). The phone pulls the page down instead (version 27, nav.js). */

/* The phone's top bar (version 27): the magnifier to find a client, the logo in the middle, and More (three lines) for the
   screens that aren't in the toolbar. The menu button and Refresh went: the toolbar and a pull down took their places (nav.js).
   One more button is there only for a keyboard or a screen reader, which can't pull: it shows when it has focus. */
const FIND_ICON = "<svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\"><circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"M16 16l4.6 4.6\"/></svg>";
const MORE_ICON = "<svg aria-hidden=\"true\" width=\"25\" height=\"25\" viewBox=\"0 0 24 24\"><path d=\"M4 7h16M4 12h16M4 17h16\"/></svg>";      /* three lines (Aadil, 5:50 pm), not a gear */
const barHtml = () => "<div class=\"bar ph\"><button class=\"kb kfind\" type=\"button\" data-do=\"find-open\" data-fid=\"find-open\" aria-label=\"Find a client\" aria-haspopup=\"dialog\">" + FIND_ICON + "</button>" +
  "<button class=\"kread\" type=\"button\" data-do=\"refresh\" data-fid=\"kread\">Read the tracker again</button>" + LOGO +
  "<button class=\"kb kmore\" type=\"button\" data-do=\"more-open\" data-fid=\"more-open\" aria-label=\"More\" aria-haspopup=\"dialog\">" + MORE_ICON + "</button></div>";
/**
 * The top of every screen: the phone's top bar, then the title.
 * right = a button for right of the title on a laptop. side = what sits right of the title on a laptop instead, if given.
 * cls = a class for a screen whose design has a different gap under the title.
 */
const SECTION_TABS = ["clients", "enquiries", "money", "designs", "prices"];      /* the toolbar's sections (Designs is Screen and Board) */
function headHtml(title, right, side, cls) {
  /* on a phone the lit icon says where you are, so a section's title is for screen readers only (version 27); the screens
     behind More keep theirs, since nothing in the toolbar is lit there */
  return "<div class=\"head" + (cls ? " " + cls : "") + (SECTION_TABS.includes(S.tab) ? " notitle" : "") + "\">" + barHtml() +
    "<div class=\"titlerow\"><h1>" + esc(title) + "</h1>" + (side != null ? side : right ? right.replace("class=\"btn\"", "class=\"btn lp\"") : "") + "</div></div>";
}
const boxHtml = (lead, lines) => "<div class=\"next wm-card\"><p>" + esc(lead) + "</p>" + lines.map(x => "<div><i aria-hidden=\"true\"></i><span>" + esc(x) + "</span></div>").join("") + "</div>";
const footHtml = () => "<p class=\"foot\" id=\"fresh\"></p>";

/** Shows a tab. Draws the whole screen again, so its parts arrive one after another. */
function go(tab) {
  scrollTo(0, 0);      /* first, while the old page is still there: after the swap, Chrome's scroll anchoring put the new page back part way down */
  S.tab = tab;
  const t = TABS.find(x => x.id === tab), screen = SCREENS[tab], name = tab === "designs" && phone() ? (S.dz.side === "board" ? "Board" : "Screen") : t.label, title = name.toLowerCase();      /* Designs is two sections on a phone: Screen and Board (version 27) */
  let body;
  if (t.next || !screen) body = headHtml(title) + (t.next ? boxHtml("We design this screen next. It will have:", t.next) : "") + (tab === "settings" && VERSION ? "<p class=\"ver\">Version " + VERSION + "</p>" : "") +
    (tab === "settings" && !DEMO && S.data && S.readAt ? "<p class=\"ver\" id=\"readat\">Read from the tracker at " + readWhen(S.readAt) + "</p>" : "");
  else if (!S.data) body = headHtml(title, screen.right) + (S.trouble ? troubleHtml() : "<p class=\"wait wm-card\" role=\"status\"><span>Loading your bookings…</span></p>");
  else body = (screen.top && screen.top() || headHtml(title, screen.right, !phone() && screen.side ? screen.side() : null, screen.head)) + troubleHtml() + screen.html() + footHtml();
  /* a screen with no laptop design keeps the phone layout, in a centred column */
  $("#view").innerHTML = "<section class=\"view wm-scroll" + (screen && screen.narrow ? " narrow" : "") + (screen && screen.cls && S.data ? screen.cls() : "") + "\" aria-label=\"" + esc(name) + "\">" + body + "</section>";
  if (screen && S.data && !t.next) screen.fill(true);
  drawMenu(); drawBar(); barFull(); stamp();
}
/** Brings the screen up to date after the data changes, without drawing it all again. */
function refresh() {
  if (S.data) {
    keepCopy();
    S.T = readTerms(S.data); S.payBy = {}; S.payAll = {};
    (S.data.payments || []).forEach(p => { (S.payAll[p.invoice] = S.payAll[p.invoice] || []).push(p); if (!p.removed) (S.payBy[p.invoice] = S.payBy[p.invoice] || []).push(p); });      /* a removed row stays for History, and counts for nothing */
    build(S.data);
  }
  const screen = SCREENS[S.tab];
  if (screen && S.data && $("#view [data-screen=" + S.tab + "]")) keepFocus(() => { drawMenu(); drawBar(); screen.fill(); });
  else keepFocus(() => go(S.tab));
  stamp();
  if (dlg.open && SHEETS[sheetKind] && SHEETS[sheetKind].sync) SHEETS[sheetKind].sync();
  if (S.data && typeof dsSoon === "function") dsSoon();                  /* the coming events' boards, quietly in the background (version 32) */
}
function keepFocus(fn) {
  const a = document.activeElement, id = a && a.dataset && a.dataset.fid, at = a && a.tagName === "TEXTAREA" ? [a.selectionStart, a.selectionEnd] : null; fn();
  if (id) { const el = document.querySelector("[data-fid=\"" + id + "\"]"); if (el) { focusQuietly(el); if (at && el.tagName === "TEXTAREA") el.setSelectionRange(at[0], at[1]); } }      /* never scrolls: a plain focus() scrolled a swiped row's box sideways in WebKit (version 22); a box typed in keeps its place (version 69) */
}
/* How the last thing was done: by a key, or by a touch or a click. Typing in a box isn't using keys, a phone's Done included; Tab
   is. Focus is moved for someone using keys; after a touch or a click it stays where it is, since Safari draws its focus ring on
   whatever a script focuses (the white box round Board, version 22). */
let keyed = false;
document.addEventListener("keydown", e => { if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "Tab" || !/^(INPUT|TEXTAREA)$/.test(e.target.tagName))) keyed = true; }, true);
["pointerdown", "touchstart", "mousedown"].forEach(t => document.addEventListener(t, () => { keyed = false; }, { capture: true, passive: true }));
/** Moves focus to el only for someone using keys. */
function focusForKeys(el) { if (el && keyed) el.focus({ preventScroll: true }); }
/** Moves focus to el (so a screen reader follows), without a ring after a touch or a click; a key shows it again. Never scrolls. */
function focusQuietly(el) {
  if (!el) return;
  if (!keyed) { el.classList.add("qf"); el.addEventListener("blur", () => el.classList.remove("qf"), { once: true }); }
  el.focus({ preventScroll: true });
}
document.addEventListener("keydown", () => { const a = document.activeElement; if (keyed && a && a.classList && a.classList.contains("qf")) a.classList.remove("qf"); }, true);
function troubleHtml() {
  const lines = S.trouble ? [S.trouble] : (S.data && S.data.problems || []).slice(0, 4);
  if (!lines.length) return "";
  return "<p class=\"note\" role=\"status\">" + (S.trouble ? esc(S.trouble) + " <button class=\"linkbtn\" type=\"button\" data-do=\"refresh\">Try again</button>"
    : "The tracker is missing something the app needs. Tell Aadil: " + esc(lines.join(" "))) + "</p>";
}
function stamp() {
  const el = $("#fresh"); if (!el) return;
  el.textContent = DEMO ? "Sample data, made up for testing the screens. Nothing is saved." : S.getting ? "Getting the latest from the tracker…" : "Read from the tracker at " + readWhen(S.readAt) + ".";
  const at = $("#readat"); if (at && S.readAt) at.textContent = "Read from the tracker at " + readWhen(S.readAt);      /* Settings says it too */
}

/* ---------- sheets: one <dialog>, a bottom sheet on the phone and a centred box on a laptop ---------- */
const dlg = $("#dlg");
/* A sheet may add itself here: { sync() } keeps it up to date while it is open; dirty() says it holds changes that differ from
   how it opened (then closing it asks first); reopen() draws it again, with what it holds, if it was closed anyway. */
const SHEETS = {};
let sheetKind = "", closing = false, discarding = false;
/* Where closing this sheet goes back to instead of closing, when it was opened from another sheet (a checklist row's why
   sheet opened from the Details sheet goes back to Details: version 21). Set after show(); any other sheet clears it. */
let sheetReturn = null;
const GRAB = "<div class=\"grab\" aria-hidden=\"true\"></div>";

/* ---------- version 52: how a sheet moves (Aadil, 11 Dec 2026: "not just a blink and it's gone") ----------
   One way to open, follow a finger, spring back and leave, shared by the <dialog>, the opened month (wall.js), search
   (nav.js) and "Which client?" (clients.js). Whatever opens with a movement leaves with the same movement backwards, by every
   way of closing it, and its dark layer fades with it over the same time: a sheet slides back down by its own height in
   260 ms (after a flick, at the finger's speed), search sinks and fades, the day's menu shrinks back into its day. With
   Reduce Motion each is a 200 ms fade both ways. Only transform and opacity move.
   What leaves is the thing itself with its ids taken off, or for a <dialog>, which has to close at once for the code that
   follows hide(), a copy of it in its place. A tap goes straight through what is leaving, and focus, sheet.closed, the held
   toast and the page carry on at once, in the same order as before. A new drag, or the same thing opened again, while it is
   still moving carries on from where it has got to. */
const MOVE = { ease: "cubic-bezier(.32,.72,0,1)", open: 380, leave: 260, fade: 200 };
const lessMotion = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
/** Where el is now: how far it has slid down (px) and its opacity, mid-slide, mid-drag or mid-fade included. */
function moveAt(el) {
  const cs = getComputedStyle(el), t = cs.transform;
  let y = 0; try { if (t && t !== "none") y = new DOMMatrixReadOnly(t).m42; } catch (e) { y = 0; }
  return { y, o: +cs.opacity };
}
/** Stops whatever moves el (its opening slide, a spring, a leave) and holds it where it is now, so what comes next starts there. */
function moveHold(el) {
  const at = moveAt(el);
  el.getAnimations().forEach(a => a.cancel());
  el.style.animation = "none"; el.style.transition = "none";
  el.style.transform = at.y ? "translateY(" + at.y + "px)" : "";
  el.style.opacity = at.o < 1 ? String(at.o) : "";
  return at;
}
/** Springs el back to its place from where it is now: no bounce. */
function moveBack(el, ms) {
  const at = moveHold(el);
  el.style.transform = ""; el.style.opacity = "";
  if (Math.abs(at.y) < .5 && at.o >= 1) return null;
  return el.animate([{ transform: "translateY(" + at.y + "px)", opacity: at.o }, { transform: "translateY(0)", opacity: 1 }], { duration: lessMotion() ? MOVE.fade : ms || MOVE.open, easing: MOVE.ease });
}
/**
 * Takes el away the way it came in, from where it is now, its dark layer (scrim) fading with it, then done(). how: "down" (a
 * sheet: down by its own height; v = the finger's speed in px a ms after a flick), "box" (the laptop's centred box: the
 * same, fading), "sink" (search: a little down as it fades), "shrink" (the day's menu: back into its day). Returns the
 * movement; cancelling it (moveHold) means done() never runs.
 */
function moveAway(el, scrim, how, done, v) {
  const at = moveHold(el), fade = lessMotion(), h = el.getBoundingClientRect().height;
  let ms = fade ? MOVE.fade : MOVE.leave, ease = MOVE.ease, frames;
  if (fade) frames = [{ opacity: at.o }, { opacity: 0 }];
  else if (how === "sink") frames = [{ transform: "translateY(" + at.y + "px)", opacity: at.o }, { transform: "translateY(" + (at.y + 24) + "px)", opacity: 0 }];
  else if (how === "shrink") frames = [{ transform: "scale(1)", opacity: at.o }, { transform: "scale(.9)", opacity: 0 }];
  else {
    const to = h + 2;
    if (v > .3 && to > at.y) { ms = Math.max(120, Math.min(360, (to - at.y) / v)); ease = "linear"; }      /* a flick: it carries on at the finger's speed */
    frames = [{ transform: "translateY(" + at.y + "px)", opacity: at.o }, { transform: "translateY(" + to + "px)", opacity: how === "box" ? 0 : at.o }];
  }
  const a = el.animate(frames, { duration: ms, easing: ease, fill: "forwards" });
  if (scrim) {
    const so = moveAt(scrim).o; scrim.getAnimations().forEach(x => x.cancel()); scrim.style.animation = "none";
    scrim.animate([{ opacity: so }, { opacity: 0 }], { duration: ms, easing: "ease", fill: "forwards" });
  }
  let over = false;
  const end = () => { if (over) return; over = true; clearTimeout(t); if (done) done(); }, t = setTimeout(end, ms + 150);
  a.onfinish = end; a.oncancel = () => { over = true; clearTimeout(t); };
  return a;
}
/** el and everything in it lose their ids (so nothing finds what is leaving) and can't be reached or tapped. */
function moveOff(el) {
  el.removeAttribute("id"); $$("[id]", el).forEach(n => n.removeAttribute("id"));
  el.setAttribute("aria-hidden", "true"); el.inert = true; el.style.pointerEvents = "none";
}
/**
 * A copy of an open <dialog> (d) and its dark layer, in their place on the screen, that leaves the way the dialog came in, so
 * the dialog itself can close at once. bg = the dark layer's colour. Returns { g, sc, a } or null when there is nothing
 * to see (already swiped off the screen).
 */
function dialogCopy(d, how, bg, z, v) {
  const r = d.getBoundingClientRect(), at = moveAt(d);
  if (!r.height || at.o < .02 || at.y >= r.height - 1) return null;
  let bo = 1; try { bo = +getComputedStyle(d, "::backdrop").opacity; if (!(bo >= 0)) bo = 1; } catch (e) { bo = 1; }
  const g = d.cloneNode(true), sc = document.createElement("div");
  moveOff(g); g.classList.remove("held"); g.classList.add("dcopy");
  g.style.cssText = "z-index:" + (z + 1) + ";left:" + r.left + "px;top:" + (r.top - at.y) + "px;width:" + r.width + "px;height:" + r.height + "px;transform:translateY(" + at.y + "px);opacity:" + at.o;
  sc.className = "dcopy-scrim"; sc.style.cssText = "z-index:" + z + ";background:" + bg + ";opacity:" + bo;
  const cv = $$("canvas", d); $$("canvas", g).forEach((c, n) => { try { c.getContext("2d").drawImage(cv[n], 0, 0); } catch (e) { /* nothing to copy */ } });
  document.body.append(sc, g);
  g.scrollTop = d.scrollTop;
  const rec = { g, sc };
  rec.a = moveAway(g, sc, how, () => { g.remove(); sc.remove(); }, v);
  return rec;
}
/** Takes a leaving copy off the screen's moving layer: its sheet goes now, its dark layer finishes fading. Returns the copy's
    sheet, still in the page, for its content and where it had got to. */
function copyCatch(rec) {
  if (!rec || !rec.g.isConnected) return null;
  rec.a.oncancel = null; rec.a.onfinish = null;
  const g = rec.g, top = g.getBoundingClientRect().top, scroll = g.scrollTop, o = moveAt(g).o;
  rec.a.cancel(); g.remove();
  const sa = rec.sc.getAnimations()[0]; if (sa) sa.onfinish = () => rec.sc.remove(); else rec.sc.remove();
  return { g, top, scroll, o };
}

/* The <dialog>: a copy of it leaves while the dialog itself closes at once. */
let dlgCopy = null;
function dlgLeave(v) {
  if (dlgCopy) { const old = copyCatch(dlgCopy); if (old) old.g.remove(); }
  dlgCopy = dialogCopy(dlg, phone() ? "down" : "box", "rgba(28,27,21,.5)", 50, v);
}
/* One sheet becoming another (Details to Edit details and back, a sheet that goes back to the one it came from, a sheet that
   closes and opens again before it has gone): the sheet stays put, what was in it fades out on top of what comes in, and
   its top edge eases from where it was to where it is now (moved by transform only; the sheet's own colour fills below it
   while it does). swapNext = the next show() is such a change even though it is the same kind of sheet. */
let swapNext = false, swapSkip = false;
function swapTo(old) {
  const layer = document.createElement("div");
  layer.className = "swapold"; old.nodes.forEach(n => layer.appendChild(n)); moveOff(layer);
  dlg.appendChild(layer);
  queueMicrotask(() => {                                         /* after the code that drew it has set the sheet's scroll */
    if (!layer.isConnected) return;
    layer.style.top = (dlg.scrollTop - old.scroll) + "px";
    layer.style.minHeight = (old.scroll + dlg.clientHeight) + "px";      /* down to the sheet's bottom edge, whatever comes in */
    const fade = lessMotion(), d = old.top - dlg.getBoundingClientRect().top;
    /* what was there lies over what comes in, on the sheet's own colour, and fades: one layer moves, so what both have never
       dims and nothing is half drawn (fading each part that comes in on its own made every frame slow in WebKit) */
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade ? MOVE.fade : 260, easing: "ease", fill: "forwards" }).onfinish = () => layer.remove();
    setTimeout(() => layer.remove(), 700);
    if (fade || Math.abs(d) < 1) return;
    if (phone()) dlg.classList.add("swapping");
    const a = dlg.animate([{ transform: "translateY(" + d + "px)" }, { transform: "translateY(0)" }], { duration: old.open ? MOVE.open : 300, easing: MOVE.ease });
    a.onfinish = a.oncancel = () => dlg.classList.remove("swapping");
  });
}
function show(kind, html, cls) {
  const swap = !swapSkip && !drag.on && (dlg.open ? swapNext || (!!sheetKind && kind !== sheetKind) : !!dlgCopy);
  let old = null;
  swapNext = false;
  if (swap && dlg.open) old = { nodes: [...dlg.childNodes], top: dlg.getBoundingClientRect().top, scroll: dlg.scrollTop };
  else if (swap) { const c = copyCatch(dlgCopy); dlgCopy = null; if (c) old = { nodes: [...c.g.childNodes], top: c.top, scroll: c.scroll, open: true }; }
  if (kind !== sheetKind) { discarding = false; sheetReturn = null; }
  sheetKind = kind; dlg.className = "wm-sheet" + (cls ? " " + cls : "") + ((dlg.open && dlg.classList.contains("held")) || (old && old.open) ? " held" : "");
  dlg.innerHTML = GRAB + html;      /* a sheet that has been swiped and sprung back doesn't slide in again when it is redrawn */
  if (discarding) askDiscard();
  if (paying) payDraw();
  if (!dlg.open) { lockPage(); dlg.showModal(); dlg.scrollTop = 0; }
  if (old) swapTo(old);
}
/** Closes the sheet straight away, dropping anything it holds; a copy of it slides away (v: after a flick, at the finger's speed). */
function hide(v) { if (dlg.open) { dlgLeave(typeof v === "number" ? v : 0); closing = true; dlg.close(); unlockPage(); } }        /* the page is let go at once: what is tapped next may scroll it */
dlg.addEventListener("close", () => {
  const kind = sheetKind, sheet = SHEETS[kind], lost = !closing && !!(sheet && sheet.dirty && sheet.dirty() && sheet.reopen);
  closing = false; discarding = false; sheetReturn = null; sheetKind = ""; dlg.innerHTML = ""; dlg.removeAttribute("style"); unlockPage();
  if (typeof closeSwiped === "function") closeSwiped();                /* a row swiped open closes with any sheet (version 22) */
  if (lost) { sheet.reopen(); askDiscard(); return; }          /* closed by the browser while it held changes: back, asking first */
  if (sheet && sheet.closed) setTimeout(() => sheet.closed(), 0);      /* a sheet that puts focus back somewhere of its own (version 26) */
  if (heldToast) { const m = heldToast; heldToast = ""; toast(m); }
});
/* ---------- a sheet that holds its changes until Confirm (version 20) ----------
   Every way of closing it (its Cancel, a tap on the dark layer, Escape, the back gesture, a swipe down) asks "Discard changes?"
   first, but only while what it holds still differs from how it opened. */
const isDirty = () => { const sheet = dlg.open && SHEETS[sheetKind]; return !!(sheet && sheet.dirty && sheet.dirty()); };
/** Closes the sheet the way a person does: if it holds changes, it asks first. */
function closeSheet() { if (isDirty()) askDiscard(); else backOrHide(); }
/** Goes back to the sheet this one was opened from, if any; otherwise closes. */
function backOrHide() { const back = sheetReturn; sheetReturn = null; if (back && dlg.open) back(); else hide(); }
/**
 * The pinned bottom of a sheet: what was saved (or went wrong), then its buttons. The "Discard changes?" question takes its
 * place while it is asked. main = the buttons.
 */
const sheetFoot = (main, said, wrong) => "<div class=\"sfoot\" id=\"sfoot\"><p class=\"said\" id=\"said\" role=\"status\">" + esc(said || "") + "</p><p class=\"err\" id=\"err\" role=\"alert\">" + esc(wrong || "") + "</p>" +
  "<div class=\"sfmain\">" + main + "</div><div class=\"sfask\" role=\"group\" aria-labelledby=\"sfq\"><p class=\"sfq\" id=\"sfq\">Discard changes?</p><div class=\"sfbtns\">" +
  "<button class=\"btn line\" type=\"button\" data-do=\"discard\" data-fid=\"discard\">Discard</button><button class=\"btn big\" type=\"button\" data-do=\"keep-editing\" data-fid=\"keep-editing\">Keep editing</button></div></div></div>";
function askDiscard() {
  const foot = $("#sfoot", dlg); if (!foot) { hide(); return; }
  const was = foot.classList.contains("asking");
  discarding = true; foot.classList.add("asking");
  if (!was) footIn($(".sfask", foot));                             /* version 52: the question fades in where the buttons were */
  const keep = $("[data-do=keep-editing]", foot); if (keep && !foot.contains(document.activeElement)) focusQuietly(keep);
}
const footIn = el => { if (el) el.animate(lessMotion() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: lessMotion() ? MOVE.fade : 220, easing: MOVE.ease }); };
function keepEditing() {
  discarding = false; const foot = $("#sfoot", dlg); if (!foot) return;
  if (foot.classList.contains("asking")) { foot.classList.remove("asking"); footIn($(".sfmain", foot)); }
  const main = $(".sfmain button", foot) || $("#other", dlg); if (main) focusQuietly(main);      /* version 65: the booking's page has no main button */
}
/* Version 71: "This deposit was already logged today. Log another?", in the foot of the sheet that is saving it, in the place of
   its buttons. Closing the sheet leaves it. The rows a page shows (knownRows) go with the payment, so the script can tell. */
let paying = null;
const knownRows = invoice => (S.payAll[invoice] || []).map(p => p.row).filter(row => row > 0);
const payAsk = words => new Promise(done => { paying = { words, done, kind: sheetKind }; if (dlg.open) payDraw(); if (paying && !$(".sfoot.asking", dlg)) { toast(words + " This one wasn’t logged."); payDone(false); } });
function payDraw() {
  const foot = $("#sfoot", dlg), ask = foot && $(".sfask", foot); if (!ask || sheetKind !== paying.kind) return;
  foot.classList.add("asking");
  ask.innerHTML = "<p class=\"sfq\" id=\"sfq\">" + esc(paying.words) + " Log another?</p><div class=\"sfbtns\"><button class=\"btn line\" type=\"button\" data-do=\"pay-leave\" data-fid=\"pay-leave\">Leave it</button>" +
    "<button class=\"btn big\" type=\"button\" data-do=\"pay-again\" data-fid=\"pay-again\">Log another</button></div>";
  if (!foot.contains(document.activeElement)) { footIn(ask); focusQuietly($("[data-do=pay-leave]", ask)); }
}
function payDone(again) {
  const p = paying; paying = null; if (!p) return;
  const foot = $("#sfoot", dlg); if (foot) foot.classList.remove("asking");
  p.done(again);
}
dlg.addEventListener("close", () => payDone(false));
/* Escape, and the back gesture on Android: the sheet asks first if it holds changes */
dlg.addEventListener("cancel", e => {
  if (!e.cancelable) { if (!isDirty()) dlgLeave(0); return; }         /* the browser closes it anyway: a copy still slides away */
  e.preventDefault(); if (isDirty()) askDiscard(); else backOrHide();  /* version 52: closed by hide(), so it slides away */
});
/* While a sheet is open the page behind it never moves: it is held where it was, and put back exactly there when the sheet
   closes. (The sheet's own scrolling stays inside it: overscroll-behavior in app.css.) */
let pageAt = null;
function lockPage() {
  if (pageAt !== null) return;
  const root = document.documentElement, bar = innerWidth - root.clientWidth;      /* a laptop's scroll bar goes while it is held: the page keeps its width */
  pageAt = scrollY; root.classList.add("held"); if (bar > 0) root.style.paddingRight = bar + "px";
}
function unlockPage() {
  if (pageAt === null) return;
  const root = document.documentElement, y = pageAt; pageAt = null;
  root.classList.remove("held"); root.style.paddingRight = ""; scrollTo(0, y);
}
/** Where the page is scrolled to, even while a sheet holds it. */
const pageY = () => pageAt === null ? scrollY : pageAt;

/* ---------- swipe a sheet down to close it (phone; the laptop's centred box stays as it is) ----------
   Drag the grab bar, or drag anywhere on the sheet when its content is at the top: it follows the finger 1:1, from wherever
   it is on the screen (still sliding in, or sliding away after a swipe, it is caught where it has got to). Dragging up past
   its open position resists. Let go after more than a quarter of its height, or with a quick flick down, and it slides off
   the bottom at the finger's speed and closes; otherwise it springs back up, with no bounce. With Reduce Motion nothing
   follows the finger, and a swipe far enough fades it. */
const drag = { armed: false, on: false, outside: false, grab: false, leaving: null, start: 0, last: 0, at: 0, v: 0, dy: 0, h: 0, base: 0 };
const pull = d => -40 * (1 - 1 / (d / 90 + 1));                       /* past the open position: a rubber band, at most 40 px */
dlg.addEventListener("touchstart", e => {
  if (!dlg.open || !phone() || e.touches.length !== 1) return;
  const caught = !!drag.leaving;
  if (caught) { drag.leaving = null; moveHold(dlg); dlg.classList.add("held"); }      /* sliding away after a swipe: caught where it is (moveHold reads where, then stops it) */
  const t = e.touches[0], r = dlg.getBoundingClientRect();
  drag.outside = !caught && t.clientY < r.top;                          /* on the dark layer above the sheet */
  drag.grab = caught || t.clientY - r.top < 26 || !!(e.target.closest && e.target.closest(".grab"));    /* the grab bar, or the strip it sits in */
  drag.armed = !drag.outside && (drag.grab || dlg.scrollTop <= 0);
  drag.on = false; drag.start = drag.last = t.clientY; drag.at = e.timeStamp; drag.v = 0; drag.dy = 0; drag.h = r.height; drag.base = 0;
  if (caught) { drag.on = true; drag.base = moveAt(dlg).y; }
}, { passive: true });
dlg.addEventListener("touchmove", e => {
  if (!dlg.open) return;
  if (drag.outside) { if (e.cancelable) e.preventDefault(); return; }  /* a drag on the dark layer never scrolls the page */
  if (!drag.armed || e.touches.length !== 1) return;
  const y = e.touches[0].clientY, dy = y - drag.start;
  if (!drag.on) {
    if (Math.abs(dy) < 6) return;
    if (dy < 0 && !drag.grab) { drag.armed = false; return; }           /* up on the content: it scrolls as usual */
    drag.on = true; drag.base = lessMotion() ? 0 : moveHold(dlg).y; dlg.classList.add("held");      /* still sliding in: from where it has got to */
  }
  if (e.cancelable) e.preventDefault();
  if (e.timeStamp > drag.at) drag.v = (y - drag.last) / (e.timeStamp - drag.at);
  drag.last = y; drag.at = e.timeStamp; drag.dy = dy;
  if (lessMotion()) return;                                             /* with Reduce Motion nothing follows the finger */
  const at = drag.base + dy;
  dlg.style.transition = "none"; dlg.style.transform = "translateY(" + (at >= 0 ? at : pull(-at)) + "px)";
}, { passive: false });
const dragEnd = e => {
  const was = drag.on; drag.on = false; drag.armed = false; drag.outside = false;
  if (!was || !dlg.open) return;
  const v = e.timeStamp - drag.at > 100 ? 0 : drag.v;                  /* the finger stopped before it let go: no flick */
  const away = drag.base + drag.dy > drag.h * 0.25 || (v > 0.5 && drag.dy > 10);
  if (away && !isDirty()) closeSheetDown(v);
  else { if (away) askDiscard(); moveBack(dlg); }                       /* back up */
};
dlg.addEventListener("touchend", dragEnd); dlg.addEventListener("touchcancel", dragEnd);
/** Slides an open sheet off the bottom, the way it came in, at the finger's speed (px per ms), then closes it; or, opened
    from another sheet, slides that one back up in its place. */
function closeSheetDown(v) {
  if (!sheetReturn) { hide(v); return; }
  drag.leaving = moveAway(dlg, null, "down", () => { drag.leaving = null; downDone(); }, v);
}
/** Swiped away, opened from another sheet: that sheet slides back up in its place. */
function downDone() {
  if (!dlg.open) return;
  moveHold(dlg); dlg.classList.add("held");
  swapSkip = true; try { backOrHide(); } finally { swapSkip = false; }
  if (dlg.open) moveBack(dlg);
}

/* ---------- the copy on this device (version 23) ----------
   The app opens straight from the last data it had, kept on this device, with no loading screen and no read: the tracker
   is read only when Refresh is tapped, on the very first open on a device (no copy yet), and when brief words are waiting
   to save once the internet is back. Version 63: also quietly each time the app opens or comes back to the front (below). Every change still saves to the tracker as before, and the copy follows the screen:
   a change is in it at once, and goes back out of it if the save fails; a read replaces it. Changes made straight in the
   tracker, or on another device, show within about 20 seconds while the app is open (version 71), or after a Refresh. Demo mode
   keeps no copy. */
const COPY = "wmhb2.copy";
let copyTimer = 0;
/** The data changed: the copy is written a moment later (once, however many changes come together). */
function keepCopy() { if (DEMO || !S.data) return; clearTimeout(copyTimer); copyTimer = setTimeout(writeCopy, 250); }
function writeCopy() {
  clearTimeout(copyTimer); copyTimer = 0;
  if (DEMO || !S.data) return;
  try { localStorage.setItem(COPY, JSON.stringify({ readAt: S.readAt, data: S.data })); }
  catch (e) { try { localStorage.removeItem(COPY); } catch (e2) {} }           /* no room on this device: it reads the tracker on opening, as before */
}
function readCopy() {
  if (DEMO || !KEY) return null;
  try { const c = JSON.parse(localStorage.getItem(COPY) || "null"); return c && c.data && typeof c.data === "object" && Array.isArray(c.data.bookings) ? c : null; }
  catch (e) { return null; }
}
/* leaving (or the app put away): a copy still waiting is written now */
addEventListener("pagehide", () => { if (copyTimer) writeCopy(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && copyTimer) writeCopy(); });

/* ---------- talking to the tracker ---------- */
async function server(fn, arg) {
  const out = DEMO ? await demoServer(fn, arg) : await fromScript(fn, arg);
  missedSay(out);
  return out;
}
async function fromScript(fn, arg) {
  const res = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ k: KEY, fn, arg }), credentials: "omit", redirect: "follow" });
  if (!res.ok) throw new Error("");
  const j = await res.json();
  if (!j.ok) throw Object.assign(new Error(j.error || ""), { told: true, data: j.data, ask: j.ask });      /* data: the other phone was first, so nothing was written, and this is the tracker now (version 71) */
  return typeof j.result === "string" ? JSON.parse(j.result) : j.result;
}
/** Why something failed, in plain words. The back end's own reasons are kept. A dropped connection gets the usual line. */
const why = x => x && x.told && x.message ? x.message.replace(/^Error:\s*/, "") : "Check your internet and try again.";

/** What a read gave, as text, leaving out when it was read, its stamp and the tracker's date: the same text means nothing changed (version 68).
    Taken before build() adds the app's own workings (such as a booking's status) to it. */
const seenOf = data => JSON.stringify(Object.assign({}, data, { readAt: 0, today: "", stamp: "" }));
function apply(data, seen) {
  S.seen = seen || seenOf(data); S.day = todayIso();
  S.data = data; S.readAt = data.readAt || Date.now(); S.trouble = ""; refresh();
  /* version 63: an open search and an opened month show fresh data too (not while a card is out of the month) */
  if (typeof findOpen === "function" && findOpen()) drawFind();
  if (typeof drawMonth === "function" && $("#ymon") && !$("#ymon").inert && !$("#ymon").classList.contains("going")) drawMonth();
  if (typeof dzFresh === "function") setTimeout(dzFresh, 0);           /* fresh data: the brief follows the tracker, and words that didn't save are tried again (designs.js) */
}
let busy = false;
/**
 * Reads everything from the tracker again. asked = someone pressed Refresh, so say when it is done.
 * Gives back true once it has read, false if it couldn't (and said so), or null when it didn't read now (one is already on
 * its way, or a change is still saving and it reads once that has landed). The phone's pull down shows its own "Up to date".
 * Version 71: Refresh and the pull down (fresh) read the tracker itself; any other read takes the script's ready copy when that is the newest.
 */
async function load(asked, quiet, fresh) {      /* quiet: "silent" says nothing at all, even when it fails (version 68) */
  if (!DEMO && !KEY) { S.trouble = "This device doesn’t have the key yet. Open the full private link you were sent, then add that page to your home screen."; go(S.tab); return false; }
  if (saving) { mixed = true; wanted = wanted || !!asked; return null; }        /* a change is still saving: read the tracker once it has landed */
  if (busy) return null; busy = true; if (!quiet) $("#app").classList.add("reading");
  try {
    const data = (await server("getData", asked || fresh ? { fresh: true } : {})).data;
    if (saving) { mixed = true; wanted = wanted || !!asked; return null; }      /* something changed while this was being read, so it is already out of date */
    const seen = seenOf(data);
    if (seen === S.seen && !S.trouble && S.day === todayIso()) { S.data.stamp = data.stamp; S.readAt = data.readAt || Date.now(); keepCopy(); stamp(); if (typeof dzFresh === "function") setTimeout(dzFresh, 0); }      /* version 68: nothing changed, so nothing is drawn again but the time read (a new day is a change: an enquiry can open again on it) */
    else if (quiet) steady(() => apply(data, seen)); else apply(data, seen);
    if (asked) toast(DEMO ? "Up to date." : "Up to date. Read from the tracker at " + clock(S.readAt) + ".");
    return true;
  } catch (x) {
    if (quiet === "silent") return false;
    if (S.data) toast(quiet ? "Couldn’t get the latest from the tracker, so this is what was read at " + readWhen(S.readAt) + "." : "Couldn’t read the tracker. " + why(x));
    else { S.trouble = "Couldn’t read the tracker. " + why(x); go(S.tab); }
    return false;
  }
  finally { busy = false; $("#app").classList.remove("reading"); }
}

/**
 * Makes a change: it shows on screen straight away, then saves.
 * change(data) edits the app's copy. If the save fails the screen goes back and says so.
 * Gives back the back end's answer, or null if it didn't save.
 * Version 71: when the other phone was first, nothing is written, and the screen goes to the tracker as it is now with the script's
 * reason (refused). For a payment already logged it asks, and Log another sends it again; Leave it gives back false.
 */
let saving = 0, answers = 0, newest = null, mixed = false, wanted = false, refused = "";
async function save(fn, arg, change) {
  const before = copy(S.data);
  let failed;
  change(S.data); saving++; answers++; refresh();
  try {
    const res = await server(fn, arg);
    if (res && res.data) newest = res.data;
    gmailFollow(fn, arg, res);
    return res || {};
  } catch (x) {
    failed = x; newest = x.data || newest;
    if (saving > 1) mixed = true; else { S.data = before; refresh(); }
  } finally {
    saving--; answers--; settle();
  }
  if (!failed.ask) { didntSave(failed); return null; }
  return await payAsk(why(failed)) ? save(fn, Object.assign({}, arg, { another: true }), change) : false;
}
function didntSave(x) { refused = x.data ? why(x) : ""; say(refused || "That didn’t save. " + why(x)); }
/** Version 68: once a save that moves a client to another stage is answered, their Gmail labels follow. Never waited on and never
    said: if Gmail fails, the hourly run catches up. */
function gmailFollow(fn, arg, res) {
  const a = arg || {}, to = fn === "addBooking" ? res && res.id && { row: res.row, id: res.id }
    : fn === "setEnquiryStatus" || (fn === "saveClient" && a.kind === "enquiry" && a.status) ? { enquiry: { row: a.row, name: a.name } }
    : fn === "saveClient" && (a.payments || a.remove || a.cancel || a.restore) ? { row: a.row, id: a.id } : null;
  if (to) server("followGmail", to).catch(() => {});
}
/** Once every save has come back, show what the tracker now says. */
function settle() {
  if (saving) return;
  setTimeout(reloadSoon, 0);
  const again = mixed, data = newest, asked = wanted;
  newest = null; mixed = false; wanted = false;
  if (again) load(asked); else if (data) apply(data);
}
/**
 * For things that are tapped quickly, such as ticks: the change shows at once and saves behind the scenes.
 * Once one lands, what was last read no longer matches the screen, so the next read always draws (version 69): a tick
 * undone on the other phone within the minute still shows.
 * Saves for the same thing go one at a time, and only the newest is sent, so a late answer can't undo a newer tap.
 * value = what to show. get() reads what the screen shows now. set(value) shows a value.
 * If a save fails the screen goes back to what was last saved, and says so.
 */
const lanes = {};
async function saveLatest(key, fn, arg, value, get, set) {      /* arg may be made from what was last saved (version 72: laStatus) */
  const lane = lanes[key] || (lanes[key] = { busy: false, next: null, saved: undefined });
  if (!lane.busy) lane.saved = get();
  set(value); refresh();
  if (lane.busy) { lane.next = { arg, value }; return; }
  lane.busy = true; saving++;
  let job = { arg, value }, failed = null;
  while (job) {
    lane.next = null;
    try { const sent = typeof job.arg === "function" ? job.arg(lane.saved) : job.arg; await server(fn, sent); lane.saved = job.value; S.seen = ""; if (newest || answers) mixed = true; gmailFollow(fn, sent); }      /* an answer read before this landed would undo it: read the tracker again instead */
    catch (x) { failed = x; break; }
    job = lane.next;
  }
  lane.busy = false; lane.next = null; saving--;
  if (failed) { set(lane.saved); newest = failed.data || newest; refresh(); }
  settle();
  if (failed) didntSave(failed);
  return !failed;                       /* true once the newest value has saved; a tap that joined a save already on its way gives back nothing */
}

/* ---------- messages ---------- */
let toastTimer, heldToast = "";
/**
 * A message at the bottom of the page, for about 5 seconds. While a sheet is open nothing may cover its buttons, so the
 * message goes in the sheet's own line above them instead; a sheet without one shows it once it closes.
 */
let lastSaid = { msg: "", at: 0 };
/** undo (version 72): what a tap on Undo does; back = the data-fid focus goes back to when the toast goes. */
let toastUndo = null, toastBack = "";
function toast(msg, undo, back) {
  lastSaid = { msg, at: performance.now() };
  if (dlg.open) { const slot = $("#said", dlg); if (slot) { slot.textContent = msg; const err = $("#err", dlg); if (err) err.textContent = ""; } else heldToast = msg; return; }
  const t = $("#toast");
  t.innerHTML = "<span>" + esc(msg) + "</span>" + (undo ? "<button type=\"button\" data-do=\"toast-undo\" data-fid=\"toast-undo\">Undo</button>" : "");
  t.classList.toggle("undo", !!undo); toastUndo = undo || null; toastBack = back || "";
  try { if (t.showPopover) { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); } } catch (e) {}
  requestAnimationFrame(() => t.classList.add("on"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
  if (undo) focusForKeys($("button", t));                               /* for a key, Undo is at the end of the page: it stays up while it has focus */
}
function hideToast(now) {
  const t = $("#toast"), on = t.contains(document.activeElement);
  if (on && keyed && now !== true) { toastTimer = setTimeout(hideToast, 5000); return; }
  if (on) focusQuietly($("[data-fid=" + toastBack + "]"));
  toastUndo = null; t.classList.remove("on");
  setTimeout(() => { try { if (!t.classList.contains("on") && t.matches(":popover-open")) t.hidePopover(); } catch (e) {} }, 250);
}
/** Version 55: a save the tracker took, all but a new column it doesn't have yet (the answer's skipped). Said once, just after
    the save's own words, and joined to them if they were said a moment ago, so neither hides the other. */
function missedSay(res) {
  const h = res && Array.isArray(res.skipped) ? res.skipped.filter(x => typeof x === "string" && x) : [];
  if (!h.length) return;
  const q = h.map(x => "“" + x + "”"), cols = q.length > 1 ? q.slice(0, -1).join(", ") + " or " + q[q.length - 1] + " columns" : q[0] + " column";
  const words = "The tracker has no " + cols + " yet, so " + (q.length > 1 ? "those weren’t" : "that wasn’t") + " kept. Tell Aadil.";
  setTimeout(() => toast(lastSaid.msg && performance.now() - lastSaid.at < 400 && lastSaid.msg.indexOf(words) < 0 ? lastSaid.msg + " " + words : words), 0);
}
/** Version 55: a Settings list (Lost reason, How they found us, Product, Review); empty when the tracker doesn't have it yet. */
const settingsList = name => (((S.data && S.data.lists) || {})[name] || []).map(x => txt(x)).filter(Boolean);
/** Version 66: the Lost reason list's "Other" (any capitals), which asks for the reason in words. */
const isOther = v => /^other$/i.test(txt(v));
/** Version 55: one of a list, picked with the docket's chips; a screen reader hears one group, named by label. */
function pickChips(act, list, picked, label, fid, more) {
  return "<div class=\"dk-chips\" role=\"radiogroup\" aria-label=\"" + esc(label) + "\">" + list.map((t, i) => "<button type=\"button\" class=\"dk-chip\" role=\"radio\" aria-checked=\"" + (t === picked) + "\" data-do=\"" + act + "\" data-v=\"" + esc(t) + "\" data-fid=\"" + fid + "-" + i + "\"" + (more || "") + ">" + esc(t) + "</button>").join("") + "</div>";
}
/** Version 55: a chip tapped: it alone in its group is picked, without drawing the group again (focus stays on it). */
function pickedChip(el) { Array.from(el.parentNode.children).forEach(b => b.setAttribute("aria-checked", String(b === el))); }
/** A message about a save: inside the open sheet if it has room for one, otherwise as a toast. */
function say(msg) { const slot = dlg.open && $("#err", dlg); if (slot) { slot.textContent = msg; const ok = $("#said", dlg); if (ok) ok.textContent = ""; } else toast(msg); }

/* ---------- taps ---------- */
const TAPS = {
  "tab": el => { const screen = SCREENS[el.dataset.tab]; if (screen && screen.reset) screen.reset(); S.backTo = null; go(el.dataset.tab); if (menuOpen()) menu(false); },      /* a tab chosen from the menu forgets any way back */
  "menu-open": () => menu(true),
  "menu-close": () => menu(false),
  "close": () => closeSheet(),
  "discard": () => backOrHide(),
  "keep-editing": () => keepEditing(),
  "pay-leave": () => payDone(false),
  "pay-again": () => payDone(true),
  "phone-share": () => sharePhone(),
  "toast-undo": () => { const undo = toastUndo; hideToast(true); if (undo) undo(); },
  "refresh": () => { if (!S.data) { S.trouble = ""; go(S.tab); } load(true); }
};
document.addEventListener("click", e => {
  if (e.target === dlg) {                /* a tap on the dark layer around the sheet closes it */
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet();
    return;
  }
  const el = e.target.closest("[data-do]");
  if (el && TAPS[el.dataset.do]) TAPS[el.dataset.do](el, e);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !dlg.open && menuOpen()) menu(false); });
matchMedia("(min-width:1000px)").addEventListener("change", () => {
  $("#menu").classList.remove("open"); $("#scrim").classList.remove("on"); document.body.classList.remove("lock"); $("#main").inert = false;
  hide(); if (typeof closeFind === "function") closeFind(true); go(S.tab);
});
/* ---------- version 63: the latest from the tracker, by itself ----------
   Aadil, 18 Dec 2026: Emi was booked and paid on another phone, and his phone's copy didn't have her until he refreshed.
   The app still opens straight from the copy (version 23), then reads the tracker quietly whenever it opens or comes back to
   the front, not again within 30 seconds of a read. "Getting the latest…" shows under the top bar while it reads, once it
   takes more than a moment, and the line at the foot of each screen says it too. It waits while something is being typed or
   a sheet holds changes, and reads once that is done. Refresh and the pull down work as before.
   Version 68, Aadil, 22 Dec 2026: a booking cancelled on one device still showed on Sara's phone two hours later, because an app
   left open never asked again. So it also reads on pageshow and focus, with the same waits, and a read that brings back what is
   shown only changes the time read (load).
   Version 71, instead of that version's read every minute: while it is visible it asks the script every 20 seconds (every minute
   after 10 without a touch; never while hidden or offline) for its stamp, which opens nothing. Another stamp than the one the
   screen was read at means something changed, on the other phone or on the tracker, and the tracker is read, silently (no "Getting
   the latest", nothing said if it fails). One that has to wait is simply tried at the next. "Getting the latest" shows only once a
   read takes more than 2 seconds, as most now take about one (the script's ready copy). */
const FRESH_GAP = 30000, ASK_EVERY = 20000, ASK_IDLE = 60000, IDLE_AFTER = 600000;
let freshWanted = false, gettingTimer = 0, asking = false, askedAt = 0, touchedAt = Date.now();
const sheetHeld = () => dlg.open && !!SHEETS[sheetKind] && typeof SHEETS[sheetKind].dirty === "function" && !!SHEETS[sheetKind].dirty();
async function freshen(silent) {
  if (DEMO || !KEY || !S.data) return;
  if (busyTyping() || sheetHeld()) { if (!silent) freshWanted = true; return; }
  if (!silent) { freshWanted = false; touchedAt = Date.now(); }
  if (busy || saving) return;
  if (silent || Date.now() - (S.readAt || 0) < FRESH_GAP) {
    if (asking) return;
    let now; asking = true; askedAt = Date.now();
    try { now = (await server("changed")).stamp; } catch (x) { return; } finally { asking = false; }      /* no internet: asked again next time */
    if (now === S.data.stamp && S.day === todayIso()) { S.readAt = Date.now(); stamp(); }
    else if (!busyTyping() && !sheetHeld()) await load(false, "silent");
    return;
  }
  getting(true);
  try { await load(false, true); } finally { getting(false); }
}
/** Draws something new with the page held where it is: what was under the thumb (or el) stays there when something comes in above it. */
function steady(draw, el) {
  const at = el || scrollY > 0 && !dlg.open && [.3, .45, .6, .75].map(y => document.elementFromPoint(innerWidth / 2, innerHeight * y)).map(el => el && el.closest("#view [data-fid]")).find(Boolean);
  const top = at && at.getBoundingClientRect().top, root = document.documentElement;
  root.style.overflowAnchor = "none";                                  /* Chrome would move it as well; Safari never does */
  draw();
  const now = at && $("#view [data-fid=\"" + CSS.escape(at.dataset.fid) + "\"]");
  if (now) scrollTo({ top: scrollY + now.getBoundingClientRect().top - top, behavior: "instant" });
  requestAnimationFrame(() => { root.style.overflowAnchor = ""; });
}
function getting(on) {
  clearTimeout(gettingTimer);
  const el = $("#getting");
  if (on) { gettingTimer = setTimeout(() => { S.getting = true; stamp(); if (el) { el.innerHTML = "<i aria-hidden=\"true\"></i>Getting the latest…"; el.classList.add("on"); } }, 2000); return; }
  S.getting = false; stamp();
  if (el) { el.classList.remove("on"); gettingTimer = setTimeout(() => { if (!S.getting) el.textContent = ""; }, 250); }      /* empty once it has faded, so nothing is read out */
}
dlg.addEventListener("close", () => setTimeout(() => { if (freshWanted) freshen(); }, 0));
addEventListener("pageshow", () => { freshen(); lookSoon(); });
addEventListener("focus", () => { freshen(); lookSoon(); });
setInterval(() => {
  if (document.visibilityState === "visible" && navigator.onLine && (Date.now() - touchedAt < IDLE_AFTER || Date.now() - askedAt > ASK_IDLE - 1000)) freshen(true);
}, ASK_EVERY);
["pointerdown", "keydown"].forEach(t => document.addEventListener(t, () => { touchedAt = Date.now(); }, { capture: true, passive: true }));
document.addEventListener("focusout", () => setTimeout(() => { if (freshWanted && !busyTyping()) freshen(); }, 400));
/* Version 71, Aadil: a booking email or locked in email drafted and not seen as sent is looked for in Gmail when the app opens or
   comes back to the front, for those bookings only. One small request, once the screen is up and Gmail has had a moment to send it,
   not again within 30 seconds of the last. Nothing is said either way: one it finds moves the stamp, so the next check shows it. */
const LOOK_AFTER = 5000, LOOK_GAP = 30000;
let lookTimer = 0, lookedAt = 0, looking = false;
const draftWaiting = b => !moneyOf(b).cancelled && ((txt(b.emailDraft) && !txt(b.invoiceSent)) || (txt(b.bookedDraft) && !txt(b.bookedSent)));
function lookSoon() {
  clearTimeout(lookTimer);
  lookTimer = setTimeout(async () => {
    if (document.visibilityState !== "visible") return;
    if (busy || looking) return lookSoon();
    const rows = DEMO || !S.data ? [] : S.data.bookings.filter(draftWaiting).map(b => b.row);
    if (!rows.length) return;
    looking = true; lookedAt = Date.now();
    try { await server("lookSent", { rows }); } catch (x) {} finally { looking = false; }
  }, Math.max(LOOK_AFTER, lookedAt + LOOK_GAP - Date.now()));
}

/* ---------- start ---------- */
function start() {
  $$(".ruler").forEach(el => el.setAttribute("d", RULER));
  if (/[?&]fresh=/.test(location.search)) { try { history.replaceState(null, "", location.pathname + withoutFresh(location.search) + location.hash); } catch (e) {} }
  const kept = readCopy();
  if (kept) { S.data = kept.data; S.readAt = kept.readAt || 0; refresh(); freshen(); }      /* straight from the copy, then the latest quietly (version 63) */
  else { document.documentElement.classList.remove("hascopy"); go(S.tab); load(); }      /* a first open on this device (or demo): read the tracker */
  checkVersion();
}

/* ---------- staying up to date ----------
   A phone can keep an old copy of the app. Its version is the ?v= number index.html loads app.js with. When the app
   opens or comes back to the front, it reads index.html afresh; if that names a newer version, the app reloads itself
   once, at a fresh address so the old copy can't be used again. It waits while a sheet is open, while anything is
   being typed or saved, and while part of a brief hasn't saved, so nothing typed is lost. */
const VERSION = (/[?&]v=(\d+)/.exec((document.currentScript || {}).src || "") || [])[1] || "";
let newer = "", checking = false;
/** The page address's ?… part without the fresh=… marker the reload adds. */
const withoutFresh = search => search.replace(/([?&])fresh=\d*(&|$)/, (all, before, after) => after ? before : "").replace(/^&/, "?").replace(/^\?$/, "");      /* a lone "?" left over goes too */
async function checkVersion() {
  if (!VERSION || checking) return;
  checking = true;
  try {
    const res = await fetch("index.html?check=" + Date.now(), { cache: "no-store" });
    const m = res.ok ? /app\.js\?v=(\d+)/.exec(await res.text()) : null;
    if (m && +m[1] > +VERSION) { newer = m[1]; reloadSoon(); }
  } catch (x) { /* no internet: try again next time */ }
  finally { checking = false; }
}
const busyTyping = () => {
  const a = document.activeElement;
  if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
  return typeof dzWaiting === "function" && !!S.data && dzWaiting().length > 0;      /* brief words that didn't save, whatever tab is open */
};
function reloadSoon() {
  if (!newer || dlg.open || saving || busyTyping()) return;           /* tried again when the sheet closes, the typing stops or a save lands */
  let tried = {}; try { tried = JSON.parse(sessionStorage.getItem("wmhb2.fresh") || "{}"); } catch (e) {}
  if (tried[newer]) return;                                            /* once only for each version, so it can never go round in circles */
  tried[newer] = 1; try { sessionStorage.setItem("wmhb2.fresh", JSON.stringify(tried)); } catch (e) {}
  if (copyTimer) writeCopy();                                          /* the new version opens from the copy too */
  const search = withoutFresh(location.search);
  location.replace(location.pathname + (search ? search + "&" : "?") + "fresh=" + newer + location.hash);
}
dlg.addEventListener("close", () => setTimeout(reloadSoon, 0));
addEventListener("online", () => { if (typeof dzWaiting === "function" && S.data && dzWaiting().length) load(); });    /* back online: read the tracker afresh, which tries brief words that didn't save again (designs.js) */
document.addEventListener("focusout", () => setTimeout(reloadSoon, 400));
/* Phone: the pinned top bar gets its hairline once the page has scrolled under it, and fades to about half while the page
   scrolls down, so it hides less of it. Scrolling up a little, or reaching the top, brings it back (app.css). */
let barFrom = 0;
const markScrolled = () => {
  const root = document.documentElement, y = Math.max(0, scrollY);
  root.classList.toggle("scrolled", y > 0);
  if (root.classList.contains("held")) return;                            /* a sheet is open: the page isn't really moving */
  if (y <= 0) { root.classList.remove("dimbar"); barFrom = 0; return; }
  if (y > barFrom + 12 && y > 60) { root.classList.add("dimbar"); barFrom = y; }
  else if (y < barFrom - 24) { root.classList.remove("dimbar"); barFrom = y; }
  else if (root.classList.contains("dimbar") ? y > barFrom : y < barFrom) barFrom = y;      /* keep measuring from the turn */
};
addEventListener("scroll", markScrolled, { passive: true }); markScrolled();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { checkVersion(); freshen(); lookSoon(); } });      /* version 63: and the latest */
