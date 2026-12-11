"use strict";
/* wmhb app: the Dashboard (version 53, the "wmhb dashboard design" Aadil approved on 11 Dec 2026). The middle toolbar icon and
   the screen the app opens on. Top to bottom: one sentence of how much is booked and the profit so far, the picked month's
   figures over twelve months of booked value by the month of the event (version 56), up to three ideas to grow, and what to do today.
   Everything is worked out from what the app already has from the tracker (S.data), afresh each time the screen is drawn, so
   opening the app in the morning gives that day's list. Nothing here writes to the tracker: a tick on a Today row is kept on
   this device for that day only. Where Today says something the wall also says about a booking (late money, a date held, the
   "N to do" chip), it says it in the wall's words (wall.js: lateOf, dueNext, heldOf, todoLeft). */

const DB_DONE = "wmhb2.dash.done.";                  /* + the day: the Today rows ticked off on this device that day */
const DB_ROWS = 6, DB_IDEAS = 3;
const dbIsTest = name => /^test$/i.test(txt(name));     /* the enquiry called "Test" is never counted */
const dbMonthKey = iso => iso.slice(0, 7);
const dbMonthAdd = (key, n) => { const y = +key.slice(0, 4), m = +key.slice(5, 7) - 1 + n, yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12; return yy + "-" + String(mm + 1).padStart(2, "0"); };
const dbMonthShort = key => MO[+key.slice(5, 7) - 1];
const dbMonthLong = key => MONTHS[+key.slice(5, 7) - 1];
const dbPlural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");

/** Every booking that isn't cancelled, with its money (moneyOf): what the headline, the graph and the ideas count. */
const dbBooked = () => (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) })).filter(x => !x.f.cancelled);
/** The enquiries still open, as the Enquiries tab counts them (New and Waiting on response), "Test" left out. */
const dbOpenEnquiries = () => eqAll().filter(e => (e.kind === "new" || e.kind === "waiting") && !dbIsTest(e.name));

/* ---------- the headline ---------- */
/** All-time money, as Money shows it on All time: hire payments in, less every expense. */
function dbProfit() { const all = moneySums().all; return all.income - all.spent; }
function dbHeadline() {
  const list = dbBooked(), total = list.reduce((s, x) => s + x.f.total, 0);
  return "<p class=\"db-lead\"><b>" + money(total) + "</b> booked across " + dbPlural(list.length, "event") + ", and <b class=\"db-gold\">" + money(dbProfit()) + "</b> profit so far.</p>";
}

/* ---------- How it's going: layout 4 (Aadil's pick, 11 Dec 2026) ----------
   The picked month and its three figures, then a dot for each of twelve months: the three before this one, this one and the
   eight after. Filled dots on a solid line have happened (this month too); open dots on a dashed line are booked and still to
   come. A tap on a month's column, or Left and Right while the graph has focus, picks that month. Nothing moves. */
try { localStorage.removeItem("wmhb2.dash.range"); } catch (e) { /* layout 1's chip memory, no longer read */ }
/** Every month with an event: { "2026-12": { value, events, paid } }, the value counted as the headline counts it and paid the
    bookings above $0 (a free event is an event). A booking with no event date is in the headline and in no month. */
function dbByMonth() {
  const by = {};
  dbBooked().forEach(x => { if (!x.f.date) return; const k = dbMonthKey(x.f.date), m = by[k] = by[k] || { value: 0, events: 0, paid: 0 }; m.value += x.f.total; m.events++; if (x.f.total > 0) m.paid++; });
  return by;
}
/** The twelve months the graph shows, oldest first. */
function dbMonths(by) {
  const now = dbMonthKey(todayIso());
  return Array.from({ length: 12 }, (_, k) => { const key = dbMonthAdd(now, k - 3); return Object.assign({ key, now: k === 3, future: k > 3, value: 0, events: 0, paid: 0 }, by[key]); });
}
const dbMonthName = p => dbMonthLong(p.key) + " " + p.key.slice(0, 4);
/** The word beside the month: what it is, or in amber that it has no event at all (a free event is booked). */
const dbState = p => p.events ? { amber: false, w: p.now ? "This month" : p.future ? "Still to come" : "Has happened" } : { amber: true, w: "Nothing booked" + (p.future ? " yet" : "") };
/** "Also booked further out: $895 in October 2028." for the events after the twelve months, or "" when there are none. */
function dbFurther(by, last) {
  const keys = Object.keys(by).filter(k => k > last).sort();
  if (!keys.length) return "";
  const value = keys.reduce((s, k) => s + by[k].value, 0), events = keys.reduce((s, k) => s + by[k].events, 0);
  return "Also booked further out: " + (value ? money(value) : dbPlural(events, "free event")) + " in " + listAnd(keys.map(k => dbMonthName({ key: k }))) + ".";
}
let dbG = null;                                       /* what the graph shows: its months, where each dot is, the month picked, its width */
/* drawn again when its card's width changes: a window resized, or a laptop's scroll bar coming or going as the lists fill in */
const dbSize = new ResizeObserver(() => requestAnimationFrame(() => { const h = $("#db-plot"); if (h && dbG && S.data && Math.round(h.clientWidth) !== dbG.W) dbDrawGraph(); }));
/** Draws the twelve months to the width the card has, the top line at the highest month, and picks the month kept (or this one). */
function dbDrawGraph() {
  const host = $("#db-plot"); if (!host) return;
  const by = dbByMonth(), pts = dbMonths(by), max = Math.max(0, ...pts.map(p => p.value));
  const W = Math.round(host.clientWidth || 290), H = phone() ? 150 : 200, top = 24, floor = H - 30, col = W / 12, had = host.contains(document.activeElement);
  const r1 = v => Math.round(v * 10) / 10, x = i => r1(col * (i + .5)), y = v => r1(floor - (floor - top) * (max ? v / max : 0));
  const line = (from, to, cls) => "<polyline class=\"" + cls + "\" points=\"" + pts.slice(from, to + 1).map((p, k) => x(from + k) + "," + y(p.value)).join(" ") + "\"/>";
  host.innerHTML = "<svg class=\"db-svg\" aria-hidden=\"true\" width=\"" + W + "\" height=\"" + H + "\" viewBox=\"0 0 " + W + " " + H + "\">" +
    "<rect class=\"db-pill\" y=\"" + (top - 8) + "\" width=\"28\" height=\"" + (floor - top + 16) + "\" rx=\"14\"/>" +
    "<line class=\"db-edge\" x1=\"0\" x2=\"" + W + "\" y1=\"" + top + "\" y2=\"" + top + "\"/><line class=\"db-edge\" x1=\"0\" x2=\"" + W + "\" y1=\"" + floor + "\" y2=\"" + floor + "\"/>" +
    "<text class=\"db-topv\" x=\"" + W + "\" y=\"" + (top - 11) + "\" text-anchor=\"end\">" + money(max) + "</text>" + line(0, 3, "db-past") + line(3, 11, "db-ahead") +
    pts.map((p, i) => "<circle class=\"" + (p.future ? "db-open" : "db-dot") + "\" cx=\"" + x(i) + "\" cy=\"" + y(p.value) + "\" r=\"" + (p.future ? 4.5 : 5.5) + "\"/>").join("") +
    pts.map((p, i) => "<text class=\"db-mol" + (p.now ? " db-this" : "") + "\" x=\"" + x(i) + "\" y=\"" + (H - 3) + "\" text-anchor=\"middle\">" + dbMonthLong(p.key)[0] + "</text>").join("") + "</svg>" +
    "<div class=\"db-hits\" role=\"radiogroup\" aria-label=\"Booked value by the month of the event\">" + pts.map((p, i) =>
      "<button type=\"button\" role=\"radio\" aria-checked=\"false\" tabindex=\"-1\" data-do=\"db-month\" data-i=\"" + i + "\" style=\"left:" + r1(col * i) + "px;width:" + r1(col) + "px\" aria-label=\"" +
        esc(dbMonthName(p) + ", " + money(p.value) + ", " + dbPlural(p.events, "event") + ", " + dbState(p).w.toLowerCase()) + "\"></button>").join("") + "</div>";
  host.onkeydown = e => { if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && dbG) { e.preventDefault(); dbPickMonth(dbG.at + (e.key === "ArrowLeft" ? -1 : 1)); } };
  dbG = { pts, x, at: 0, W }; dbSize.disconnect(); dbSize.observe(host);
  const at = pts.findIndex(p => p.key === S.dbAt);
  dbPickMonth(at < 0 ? 3 : at, had);                  /* a month that had the focus before the redraw keeps it */
  const far = dbFurther(by, pts[11].key); $("#db-far").textContent = far; $("#db-far").hidden = !far;
}
/** Picks month i: the pill and its letter, the month, its word and its three figures, and which radio is checked. */
function dbPickMonth(i, focus) {
  const g = dbG, host = $("#db-plot"); if (!g || !host) return;
  i = Math.max(0, Math.min(g.pts.length - 1, i)); g.at = i;
  const p = g.pts[i], st = dbState(p), keys = focus || (document.activeElement && document.activeElement.closest && document.activeElement.closest(".db-hits"));
  S.dbAt = p.key;
  $(".db-pill", host).setAttribute("x", g.x(i) - 14);
  $$(".db-mol", host).forEach((t, k) => t.classList.toggle("on", k === i));
  $("#db-mo").textContent = dbMonthName(p);
  $("#db-st").textContent = st.w; $("#db-st").classList.toggle("amber", st.amber);
  $("#db-booked").textContent = money(p.value);
  $("#db-events").textContent = String(p.events);
  $("#db-avg").textContent = money(p.paid ? p.value / p.paid : 0);
  $$(".db-hits button", host).forEach((b, k) => { b.setAttribute("aria-checked", k === i ? "true" : "false"); b.tabIndex = k === i ? 0 : -1; if (k === i && keys) b.focus({ preventScroll: true }); });
}

/* ---------- How to grow: up to three ideas, by these rules in this order ---------- */
/** Version 56: as the tracker's Next step reads Review, empty or "None yet" (or a word starting "no") isn't a review yet. */
const dbNoReview = b => /^((no|none yet)\b|$)/i.test(txt(b.videos && b.videos.review));
/** Every idea that applies today, in the rules' order (the screen shows the first three). */
function dbIdeasAll() {
  const out = [], today = todayIso(), now = dbMonthKey(today), booked = dbBooked();
  /* 1. a month in the next three with no event, and the open enquiries (New or Waiting on response) for it */
  const empty = [1, 2, 3].map(k => dbMonthAdd(now, k)).filter(k => !booked.some(x => x.f.date && dbMonthKey(x.f.date) === k));
  if (empty.length) {
    const asks = dbOpenEnquiries().filter(e => e.key && empty.includes(dbMonthKey(e.key))).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    const which = empty.length === 1 ? "that month" : empty.length === 2 ? "either month" : "any of them";
    out.push({ key: "fill", title: "Fill " + listAnd(empty.map(dbMonthLong)),
      line: "Nothing is booked for " + which + " yet. " + (asks.length ? "Get back to the " + (asks.length === 1 ? "open enquiry" : asks.length + " open enquiries") + " for " + (empty.length === 1 ? "it" : "them") + ", and Sara could post your free dates on Instagram."
        : "No open enquiries are for " + (empty.length === 1 ? "it" : "them") + ", so Sara could post your free dates on Instagram."),
      fact: asks.length ? asks.map(e => e.name.split(/\s+/)[0] + " " + (e.day ? dParts(e.day).d + " " + dParts(e.day).mo : "in " + dParts(e.month).mo)).join(", ") : "0 events booked in " + listAnd(empty.map(dbMonthShort)) });
  }
  /* 2. of the enquiries lost in the last 90 days, more than half wanted a date under 30 days from when they came in. Three at
     least, so one lost enquiry isn't called a pattern. Lost when: the day it was closed (Closed on, version 55), or for one
     cancelled before the tracker kept that day, the day it came in */
  const lost = eqAll().filter(e => { const at = isoDay(e.q.closedOn) || e.asked; return e.kind === "cancelled" && !dbIsTest(e.name) && e.asked && at >= addDays(today, -90) && e.key; });
  const rushed = lost.filter(e => eqDays(e.asked, e.key) < 30);
  if (lost.length >= 3 && rushed.length * 2 > lost.length)
    out.push({ key: "early", title: "Catch people earlier", line: "Most lost enquiries wanted a date only days or weeks away. Saying “book 2 months ahead” on the website and Instagram could stop that.",
      fact: rushed.length + " of " + lost.length + " lost enquiries were less than a month out" });
  /* 3. finished events with no review logged, or clips not cleared to share */
  const done = booked.filter(x => x.f.stage === "done"), reviewed = done.filter(x => !dbNoReview(x.b)).length;
  const cleared = done.filter(x => /^(yes|y|true|ok)/i.test(txt(x.b.videos && x.b.videos.clipsOk))).length;
  if (done.length && (reviewed < done.length || cleared < done.length))
    out.push({ key: "review", title: "Ask every client for a review",
      line: (reviewed === 0 && cleared === 0 ? (done.length === 1 ? "Your finished event has no review or clips cleared to share yet." : "None of your " + done.length + " finished events has a review or clips cleared to share yet.")
        : reviewed < done.length ? dbPlural(done.length - reviewed, "finished event") + " still " + (done.length - reviewed === 1 ? "has" : "have") + " no review."
        : dbPlural(done.length - cleared, "finished event") + " still " + (done.length - cleared === 1 ? "has" : "have") + " no clips cleared to share.") + " Asking within a week works best, and it gives Sara posts.",
      fact: reviewed + " of " + done.length + " reviews, " + cleared + " of " + done.length + " clips cleared" });
  /* 4. bookings with How they found us blank */
  const blank = booked.filter(x => !txt(x.b.source)).length;
  if (blank) out.push({ key: "found", title: "Ask how people found you", line: "Knowing which posts and referrals bring in bookings shows where to spend your time. Ask each new client, and fill in How they found us.",
    fact: blank + " of " + booked.length + " bookings don’t say" });
  return out;
}
const dbIdeas = () => dbIdeasAll().slice(0, DB_IDEAS);
function dbIdeasHtml() {
  const ideas = dbIdeas();
  const sub = ideas.length ? countWord(ideas.length) + " " + (ideas.length === 1 ? "idea" : "ideas") + " from your tracker this month" : "From your tracker this month";
  return "<div class=\"db-sh\"><h2 id=\"db-h-grow\">How to grow</h2><p>" + sub + "</p></div>" +
    (ideas.length ? "<ol class=\"db-list db-ideas wm-card\">" + ideas.map((x, k) => "<li data-idea=\"" + x.key + "\"><span class=\"db-num\" aria-hidden=\"true\">" + (k + 1) + "</span><div><b>" + esc(x.title) + "</b><span>" + esc(x.line) + "</span><span class=\"db-fact\">" + esc(x.fact) + "</span></div></li>").join("") + "</ol>"
      : "<p class=\"db-empty wm-card\">Nothing to fix this week.</p>");
}

/* ---------- Today: what to do, most urgent first, six at most ----------
   The same checks as Aadil's morning brief, in its order: events in the next two days, videos to send, enquiries to answer or
   follow up, deposits not in, bonds to give back, reviews to ask for (until the client sheet says one came in, version
   55; "None yet" is not one, version 56). One row for each client, so each opens that client and
   ticks off by itself; when there are more than six, every kind that has rows gets one first, then the rest go in the brief's
   order. A tick hides a row for the rest of that day on this device. */
const DB_KINDS = ["event", "video", "enquiry", "deposit", "bond", "review"];
const DB_TAGS = { event: "Event", video: "Videos", enquiry: "Enquiry", deposit: "Money", bond: "Bond", review: "Review" };
const dbDayWords = (iso, today) => iso === today ? "Today, " + fmt(iso) : iso === addDays(today, 1) ? "Tomorrow, " + fmt(iso) : fmt(iso);
const dbWall = b => (S.items || []).find(i => i.id === "b" + b.row);       /* the wall's own row for a booking, to say things in its words */
const dbByDate = (a, b) => (a.f.date || "9") < (b.f.date || "9") ? -1 : (a.f.date || "9") > (b.f.date || "9") ? 1 : a.b.row - b.b.row;
/** What a deposit row says, in the wall's words: late, due, the date held, or the hold ended. */
function dbDepositWords(x) {
  const late = lateOf(x.b); if (late) return late.what + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late";
  const i = dbWall(x.b), due = i && dueNext(i); if (due) return due.w;
  const held = heldOf(x.b); if (held) return held.short;
  return "Deposit not in yet";
}
function dbTasks() {
  const today = todayIso(), booked = dbBooked().sort(dbByDate), out = [];
  const id = x => txt(x.b.id) || "r" + x.b.row, add = (kind, key, title, detail, open) => out.push({ kind, key: kind + ":" + key, title, detail, open });
  booked.filter(x => x.f.date && x.f.date >= today && x.f.date <= addDays(today, 2)).forEach(x => {
    const hours = firstNumber(x.b.eventDay && x.b.eventDay.hours), where = [txt(x.b.venue), txt(x.b.suburb)].filter(Boolean).join(", "), w = dbWall(x.b), left = w && todoLeft(w);
    add("event", id(x), "Pack and test the board for " + x.b.client, [dbDayWords(x.f.date, today), where, hours ? dbPlural(hours, "hour") : "", x.f.free ? "free event" : "", left ? left + "\u00a0to\u00a0do" : ""      /* the wall's chip, kept on one line */].filter(Boolean).join(", "), "b" + x.b.row);
  });
  booked.filter(x => /send\s+videos?/i.test(txt(x.b.nextStep))).sort(dbByDate).forEach(x => add("video", id(x), "Send videos to " + x.b.client, x.f.date ? "Their event was " + fmt(x.f.date) : "Next step on the tracker", "b" + x.b.row));
  dbOpenEnquiries().filter(e => e.kind === "new" || (e.follow && e.follow.due)).sort((a, b) => (a.key || "9") < (b.key || "9") ? -1 : (a.key || "9") > (b.key || "9") ? 1 : a.q.row - b.q.row).forEach(e => {
    const type = txt(e.q.type), when = e.day ? "on " + fmt(e.day) : e.month ? "in " + dbMonthLong(dbMonthKey(e.month)) : "";
    const what = type ? type + (when ? " " + when : ", no date yet") : when ? when.charAt(0).toUpperCase() + when.slice(1) : "No date yet";
    if (e.kind === "new") add("enquiry", "q" + e.q.row, "Reply to " + e.name, what + ", not answered yet", "q" + e.q.row);
    else add("enquiry", "q" + e.q.row, "Follow up " + e.name, what + ", " + (e.follow.last ? "last reached out " + fmt(e.follow.last) : "never reached out"), "q" + e.q.row);
  });
  booked.filter(x => x.f.stage === "waiting" && !x.f.free && x.f.total > 0).forEach(x =>
    add("deposit", id(x), "Remind " + x.b.client + " about their deposit", dbDepositWords(x) + (x.f.date ? ", event " + fmt(x.f.date) : ""), "m" + x.b.row));
  booked.filter(x => x.f.bond === "held" && x.f.date && x.f.date <= addDays(today, -3)).forEach(x => add("bond", id(x), "Return " + x.b.client + "’s bond", (x.f.bondHeld ? money(x.f.bondHeld) + " bond, " : "") + "event was " + fmt(x.f.date), "m" + x.b.row));
  booked.filter(x => /ask\s+for\s+(a\s+)?reviews?/i.test(txt(x.b.nextStep)) && dbNoReview(x.b)).forEach(x => add("review", id(x), "Ask " + x.b.client + " for a review", x.f.date ? "Their event was " + fmt(x.f.date) : "Next step on the tracker", "b" + x.b.row));
  return out;
}
/** The six to show from what isn't ticked: one of each kind first, then the rest in the brief's order; shown in the brief's order. */
function dbPick(rows) {
  if (rows.length <= DB_ROWS) return rows;
  const pick = new Set();
  DB_KINDS.forEach(k => { const r = rows.find(t => t.kind === k); if (r && pick.size < DB_ROWS) pick.add(r); });
  rows.forEach(r => { if (pick.size < DB_ROWS) pick.add(r); });
  return rows.filter(r => pick.has(r));
}
/** The rows ticked off today on this device. Older days' ticks are dropped. */
function dbTicked() {
  const today = todayIso();
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.indexOf(DB_DONE) === 0 && k !== DB_DONE + today) localStorage.removeItem(k); }
    const list = JSON.parse(localStorage.getItem(DB_DONE + today) || "[]"); return Array.isArray(list) ? list : [];
  } catch (e) { return S.dbTicks && S.dbTicks.day === today ? S.dbTicks.list.slice() : []; }
}
function dbTick(key) {
  const list = dbTicked(); if (!list.includes(key)) list.push(key);
  S.dbTicks = { day: todayIso(), list }; try { localStorage.setItem(DB_DONE + todayIso(), JSON.stringify(list)); } catch (e) { /* kept for this visit only */ }
}
const dbRows = () => { const ticked = dbTicked(); return dbPick(dbTasks().filter(t => !ticked.includes(t.key))); };
const dbRowHtml = t => "<li data-key=\"" + esc(t.key) + "\">" +
  "<button type=\"button\" class=\"db-tick\" data-do=\"db-tick\" data-key=\"" + esc(t.key) + "\" data-fid=\"dbt-" + esc(t.key) + "\" aria-label=\"" + esc("Done: " + t.title) + "\"><i aria-hidden=\"true\"></i></button>" +
  "<button type=\"button\" class=\"db-row\" data-do=\"db-open\" data-to=\"" + esc(t.open) + "\" data-fid=\"dbo-" + esc(t.key) + "\" aria-haspopup=\"dialog\"><span class=\"db-t\"><b>" + esc(t.title) + "</b><span>" + esc(t.detail) + "</span></span>" +
  "<span class=\"db-tag db-" + t.kind + "\">" + DB_TAGS[t.kind] + "</span></button></li>";
const dbListHtml = rows => rows.length ? "<ul class=\"db-list db-today wm-card\">" + rows.map(dbRowHtml).join("") + "</ul>" : "<p class=\"db-empty wm-card\">Nothing needs you today.</p>";
function dbTodayHtml() {
  return "<div class=\"db-sh db-sh2\"><h2 id=\"db-h-today\" tabindex=\"-1\">Today</h2><p>" + fmt(todayIso()) + "</p></div><div id=\"db-rows\">" + dbListHtml(dbRows()) + "</div>" +
    "<p class=\"db-note\">Made fresh each morning from the tracker. Tick one and it drops off.</p>";
}

/* ---------- the screen ---------- */
SCREENS.dashboard = {
  cls: () => " dbv",
  html: () => "<div class=\"db\" data-screen=\"dashboard\"><div id=\"db-lead\"></div><div class=\"db-tw\">" +
    "<section class=\"db-trend wm-card\" aria-labelledby=\"db-h-trend\"><h2 id=\"db-h-trend\" class=\"sr\">How it’s going</h2>" +
    "<div class=\"db-read\" aria-live=\"polite\" aria-atomic=\"true\"><div class=\"db-mrow\"><p id=\"db-mo\"></p><p id=\"db-st\"></p></div>" +
    "<dl class=\"db-figs\"><div><dt>Booked</dt><dd id=\"db-booked\"></dd></div><div><dt>Events</dt><dd id=\"db-events\"></dd></div><div><dt>A booking</dt><dd id=\"db-avg\"></dd></div></dl></div>" +
    "<div id=\"db-plot\" class=\"db-plot\"></div></section>" +
    "<p class=\"db-note\">Filled dots have happened. Open dots are booked and still to come. Tap a month for its numbers.</p><p class=\"db-note\" id=\"db-far\" hidden></p></div>" +
    "<div class=\"db-cols\"><section class=\"db-grow\" aria-labelledby=\"db-h-grow\" id=\"db-grow\"></section><section class=\"db-day\" aria-labelledby=\"db-h-today\" id=\"db-today\"></section></div></div>",
  fill(first) {
    S.dbDay = todayIso(); if (first) S.dbAt = null;      /* opened afresh: back on this month; a Refresh keeps the month picked */
    $("#db-lead").innerHTML = dbHeadline();
    dbDrawGraph();
    $("#db-grow").innerHTML = dbIdeasHtml();
    $("#db-today").innerHTML = dbTodayHtml();
  }
};
/* left open overnight: coming back to it on a new day gives that day's list, on this month */
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.tab === "dashboard" && S.data && S.dbDay && S.dbDay !== todayIso() && $("#view [data-screen=dashboard]")) keepFocus(() => SCREENS.dashboard.fill(true)); });

/* ---------- a tick ----------
   The row slides a little to the right as it fades (200 ms), while the gap it leaves closes with the docket's fold (300 ms);
   a row that comes up from below the six fades in. With Reduce Motion the row only fades, then the list closes up. Taps are
   never held up: a second tick while the first goes carries on. */
const DB_FOLD = "cubic-bezier(.32,.72,0,1)";
function dbRedrawRows(focusKey) {
  const host = $("#db-rows"); if (!host) return;
  const was = new Set($$("li[data-key]", host).map(li => li.dataset.key)), rows = dbRows();
  host.innerHTML = dbListHtml(rows);
  if (was.size) $$("li[data-key]", host).forEach(li => { if (!was.has(li.dataset.key)) li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" }); });
  if (!rows.length) { const e = $(".db-empty", host); if (e) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" }); }
  const f = focusKey && $("[data-fid=\"dbt-" + focusKey + "\"]", host);
  focusQuietly(f || $("#db-h-today"));
}
Object.assign(TAPS, {
  "db-month": el => dbPickMonth(+el.dataset.i),
  "db-tick": el => {
    const key = el.dataset.key, li = el.closest("li"); if (!li || li.classList.contains("db-going")) return;
    const sib = li.nextElementSibling || li.previousElementSibling, nextKey = sib && sib.dataset.key;
    dbTick(key); li.classList.add("db-going"); el.disabled = true;
    const done = () => { if (li.isConnected) dbRedrawRows(nextKey && !dbTicked().includes(nextKey) ? nextKey : null); };
    if (lessMotion()) { li.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOVE.fade, easing: "ease", fill: "forwards" }).onfinish = done; return; }
    const h = li.getBoundingClientRect().height;
    li.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(24px)" }], { duration: 200, easing: "ease", fill: "forwards" });
    li.animate([{ height: h + "px", borderBottomColor: "rgba(250,250,247,.1)" }, { height: "0px", borderBottomColor: "rgba(250,250,247,0)" }], { duration: 300, delay: 120, easing: DB_FOLD, fill: "forwards" }).onfinish = done;
  },
  "db-open": el => {
    const to = el.dataset.to, row = +to.slice(1);
    if (to[0] === "m") openMoney(row); else if (to[0] === "b") openClient(row); else openSheet(to);
  }
});
