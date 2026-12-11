"use strict";
/* wmhb app: the Dashboard (version 53, the "wmhb dashboard design" Aadil approved on 11 Dec 2026). The first toolbar icon and
   the screen the app opens on. Top to bottom: one sentence of how much is booked and the profit so far, one line graph of
   booked value by the month of the event, up to three ideas to grow, and what to do today.
   Everything is worked out from what the app already has from the tracker (S.data), afresh each time the screen is drawn, so
   opening the app in the morning gives that day's list. Nothing here writes to the tracker: a tick on a Today row is kept on
   this device for that day only. */

const DB_DONE = "wmhb2.dash.done.";                  /* + the day: the Today rows ticked off on this device that day */
const DB_ROWS = 6, DB_IDEAS = 3, DB_AHEAD = 6, DB_BACK = 11;
const isTest = name => /^test$/i.test(txt(name));     /* the enquiry called "Test" is never counted */
const monthKey = iso => iso.slice(0, 7);
const monthAdd = (key, n) => { const y = +key.slice(0, 4), m = +key.slice(5, 7) - 1 + n, yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12; return yy + "-" + String(mm + 1).padStart(2, "0"); };
const monthShort = key => MO[+key.slice(5, 7) - 1];
const monthLong = key => MONTHS[+key.slice(5, 7) - 1];
const dbPlural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");

/** Every booking that isn't cancelled, with its money (moneyOf): what the headline, the graph and the ideas count. */
const dbBooked = () => (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) })).filter(x => !x.f.cancelled);
/** The enquiries still open (New, Waiting on response), "Test" left out, with what enquiries.js knows of each. */
const dbOpenEnquiries = () => eqAll().filter(e => (e.kind === "new" || e.kind === "waiting") && !isTest(e.name));

/* ---------- the headline ---------- */
function dbHeadline() {
  const list = dbBooked(), total = list.reduce((s, x) => s + x.f.total, 0), all = moneySums().all, profit = all.income - all.spent;      /* the all-time sums Money shows */
  return "<p class=\"db-lead\"><b>" + money(total) + "</b> booked across " + dbPlural(list.length, "event") + ", and <b class=\"db-gold\">" + money(profit) + "</b> profit so far.</p>";
}

/* ---------- How it's going: the line graph ----------
   Booked value by the month of the event, from the first event's month (at most DB_BACK months back) to DB_AHEAD months ahead.
   Months that have happened (this one too) are a solid line with a soft fill; months still to come, a dashed line and hollow dots.
   An empty month is tinted amber with "Nothing booked". Labels only on the highest point and the highest one still to come. */
function dbMonths() {
  const now = monthKey(todayIso()), by = {};
  dbBooked().forEach(x => { if (x.f.date) by[monthKey(x.f.date)] = (by[monthKey(x.f.date)] || 0) + x.f.total; });
  const keys = Object.keys(by).sort();
  let from = keys.length && keys[0] < now ? keys[0] : now;
  if (from < monthAdd(now, -DB_BACK)) from = monthAdd(now, -DB_BACK);
  const out = [];
  for (let k = from; k <= monthAdd(now, DB_AHEAD); k = monthAdd(k, 1)) out.push({ key: k, value: by[k] || 0, future: k > now, now: k === now });
  return out;
}
const dbAxis = v => v >= 1000 ? "$" + (v / 1000) + "k" : "$" + v;
function dbGraph(width) {
  const pts = dbMonths(), W = Math.max(280, Math.round(width)), H = phone() ? 200 : 230;
  const L = 40, R = 14, T = 24, B = 28, n = pts.length, step = (W - L - R) / Math.max(1, n - 1);
  const top = Math.max(1, ...pts.map(p => p.value)), gap = [250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000].find(s => top / s <= 4) || 100000, max = Math.ceil(top / gap) * gap;
  const x = i => L + i * step, y = v => T + (H - T - B) * (1 - v / max), r1 = v => Math.round(v * 10) / 10;
  const now = pts.findIndex(p => p.now), name = p => monthLong(p.key) + " " + p.key.slice(0, 4);
  let s = "<defs><linearGradient id=\"db-fill\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#F1C22D\" stop-opacity=\".28\"/><stop offset=\"1\" stop-color=\"#F1C22D\" stop-opacity=\"0\"/></linearGradient></defs>";
  for (let v = 0; v <= max; v += gap) s += "<line x1=\"" + L + "\" x2=\"" + (W - R) + "\" y1=\"" + r1(y(v)) + "\" y2=\"" + r1(y(v)) + "\" stroke=\"rgba(250,250,247," + (v ? ".09" : ".22") + ")\"/><text x=\"" + (L - 8) + "\" y=\"" + r1(y(v) + 4) + "\" text-anchor=\"end\" class=\"db-ax\">" + dbAxis(v) + "</text>";
  /* empty months: amber, one band (and one label) for each run of them */
  for (let i = 0; i < n; i++) {
    if (pts[i].value) continue;
    let j = i; while (j + 1 < n && !pts[j + 1].value) j++;
    const a = Math.max(L - 6, x(i) - step / 2), b = Math.min(W - R + 6, x(j) + step / 2), mid = (a + b) / 2, wide = b - a >= 86;
    s += "<rect x=\"" + r1(a) + "\" y=\"" + T + "\" width=\"" + r1(b - a) + "\" height=\"" + (H - T - B) + "\" fill=\"rgba(241,169,30,.08)\"/>" +
      (wide ? "<text x=\"" + r1(mid) + "\" y=\"" + (H - B - 12) + "\" text-anchor=\"middle\" class=\"db-none\">Nothing booked</text>"
        : "<text x=\"" + r1(mid) + "\" y=\"" + (H - B - 24) + "\" text-anchor=\"middle\" class=\"db-none\">Nothing</text><text x=\"" + r1(mid) + "\" y=\"" + (H - B - 11) + "\" text-anchor=\"middle\" class=\"db-none\">booked</text>");
    i = j;
  }
  const line = list => list.map(i => r1(x(i)) + "," + r1(y(pts[i].value))).join(" "), idx = pts.map((p, i) => i);
  const past = idx.filter(i => i <= now), ahead = idx.filter(i => i >= now);
  if (past.length > 1) s += "<path d=\"M" + r1(x(0)) + "," + r1(y(0)) + " L" + line(past).replace(/ /g, " L") + " L" + r1(x(now)) + "," + r1(y(0)) + " Z\" fill=\"url(#db-fill)\"/>";
  s += "<line x1=\"" + r1(x(now)) + "\" x2=\"" + r1(x(now)) + "\" y1=\"" + (T - 4) + "\" y2=\"" + r1(y(0)) + "\" stroke=\"rgba(250,250,247,.35)\" stroke-dasharray=\"2 3\"/>" +
    "<text x=\"" + r1(x(now) + 4) + "\" y=\"" + (T - 6) + "\" class=\"db-now\">Now</text>";
  if (past.length > 1) s += "<polyline points=\"" + line(past) + "\" fill=\"none\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/>";
  if (ahead.length > 1) s += "<polyline points=\"" + line(ahead) + "\" fill=\"none\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-dasharray=\"6 5\" stroke-linejoin=\"round\" stroke-linecap=\"round\" opacity=\".8\"/>";
  pts.forEach((p, i) => { s += "<circle cx=\"" + r1(x(i)) + "\" cy=\"" + r1(y(p.value)) + "\" r=\"4.5\" fill=\"" + (p.future ? "#0E0E0F" : "#F1C22D") + "\" stroke=\"" + (p.future ? "#F1C22D" : "#1E1F22") + "\" stroke-width=\"2\"><title>" + esc(monthShort(p.key) + " " + p.key.slice(0, 4) + ": " + money(p.value) + " booked" + (p.future ? " (still to come)" : "")) + "</title></circle>"; });
  /* the two labels: the highest point, and the highest still to come */
  const best = list => list.reduce((b, i) => pts[i].value > (b < 0 ? 0 : pts[b].value) ? i : b, -1);
  const hi = best(idx), hiAhead = best(idx.filter(i => pts[i].future)), labels = [hi, hiAhead].filter((i, k, a) => i >= 0 && a.indexOf(i) === k);
  labels.forEach(i => {
    const cx = x(i), cy = y(pts[i].value), byNow = Math.abs(cx - x(now)) < 1 && cy < T + 16;        /* beside "Now": to its left */
    const tx = byNow ? cx - 12 : Math.min(W - R - 22, Math.max(L + 22, cx)), ty = byNow ? cy + 4 : cy - 11;
    s += "<text x=\"" + r1(tx) + "\" y=\"" + r1(ty) + "\" text-anchor=\"" + (byNow ? "end" : "middle") + "\" class=\"db-val\">" + money(pts[i].value) + "</text>";
  });
  const every = n > 13 ? 3 : n > 9 ? 2 : 1;
  pts.forEach((p, i) => { if (p.now || (i % every === 0 && Math.abs(i - now) >= (every > 1 ? 1 : 0))) s += "<text x=\"" + r1(x(i)) + "\" y=\"" + (H - 8) + "\" text-anchor=\"middle\" class=\"db-mo" + (p.now ? " on" : "") + "\">" + monthShort(p.key) + "</text>"; });
  const words = "Line graph of booked value by event month. " + pts.map(p => name(p) + " " + (p.value ? money(p.value) : "nothing booked")).join(", ") + ". " +
    (now > 0 ? "Up to " + monthLong(pts[now].key) + " has happened; " : monthLong(pts[now].key) + " is this month; ") + "the months after it are already booked and still to come.";
  return "<svg class=\"db-svg\" role=\"img\" aria-label=\"" + esc(words) + "\" viewBox=\"0 0 " + W + " " + H + "\" width=\"" + W + "\" height=\"" + H + "\">" + s + "</svg>";
}
const DB_KEY = "<div class=\"db-key\" aria-hidden=\"true\"><span><svg width=\"22\" height=\"6\"><line x1=\"1\" y1=\"3\" x2=\"21\" y2=\"3\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-linecap=\"round\"/></svg>Happened</span>" +
  "<span><svg width=\"22\" height=\"6\"><line x1=\"1\" y1=\"3\" x2=\"21\" y2=\"3\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-dasharray=\"5 4\" stroke-linecap=\"round\"/></svg>Booked, still to come</span></div>";

/* ---------- How to grow: up to three ideas, by these rules in this order ---------- */
function dbIdeas() {
  const out = [], today = todayIso(), now = monthKey(today), booked = dbBooked();
  /* 1. a month in the next three with nothing booked, and the open enquiries waiting on a response for it */
  const empty = [1, 2, 3].map(k => monthAdd(now, k)).filter(k => !booked.some(x => x.f.date && monthKey(x.f.date) === k));
  if (empty.length) {
    const asks = dbOpenEnquiries().filter(e => e.kind === "waiting" && e.key && empty.includes(monthKey(e.key))).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    const which = empty.length === 1 ? "that month" : empty.length === 2 ? "either month" : "any of them";
    out.push({ title: "Fill " + listAnd(empty.map(monthLong)),
      line: "Nothing is booked for " + which + " yet. " + (asks.length ? "Follow up the " + (asks.length === 1 ? "open enquiry" : asks.length + " open enquiries") + " for those dates, and Sara could post your free dates on Instagram."
        : "No open enquiries are for those dates, so Sara could post your free dates on Instagram."),
      fact: asks.length ? asks.map(e => e.name.split(/\s+/)[0] + " " + (e.day ? dParts(e.day).d + " " + dParts(e.day).mo : "in " + dParts(e.month).mo)).join(", ") : "0 events booked in " + listAnd(empty.map(monthShort)) });
  }
  /* 2. of the enquiries lost in the last 90 days (by the day they came in), more than half wanted a date under 30 days away */
  const lost = eqAll().filter(e => e.kind === "cancelled" && !isTest(e.name) && e.asked && e.asked >= addDays(today, -90) && e.key);
  const rushed = lost.filter(e => eqDays(e.asked, e.key) < 30);
  if (lost.length >= 3 && rushed.length * 2 > lost.length)
    out.push({ title: "Catch people earlier", line: "Most lost enquiries wanted a date only days or weeks away. Saying “book 2 months ahead” on the website and Instagram could stop that.",
      fact: rushed.length + " of " + lost.length + " lost enquiries were less than a month out" });
  /* 3. finished events with no review logged, or clips not cleared to share */
  const done = booked.filter(x => x.f.stage === "done"), reviewed = done.filter(x => /\S/.test(txt(x.b.videos && x.b.videos.review)) && !/^no\b/i.test(txt(x.b.videos.review))).length;
  const cleared = done.filter(x => /^(yes|y|true|ok)/i.test(txt(x.b.videos && x.b.videos.clipsOk))).length;
  if (done.length && (reviewed < done.length || cleared < done.length))
    out.push({ title: "Ask every client for a review",
      line: (reviewed === 0 && cleared === 0 ? (done.length === 1 ? "Your finished event has no review or clips cleared to share yet." : "None of your " + done.length + " finished events has a review or clips cleared to share yet.")
        : dbPlural(done.length - reviewed, "finished event") + " still " + (done.length - reviewed === 1 ? "has" : "have") + " no review.") + " Asking within a week works best, and it gives Sara posts.",
      fact: reviewed + " of " + done.length + " reviews, " + cleared + " of " + done.length + " clips cleared" });
  /* 4. bookings with How they found us blank */
  const blank = booked.filter(x => !txt(x.b.source)).length;
  if (blank) out.push({ title: "Ask how people found you", line: "Knowing which posts and referrals bring in bookings shows where to spend your time. Ask each new client, and fill in How they found us.",
    fact: blank + " of " + booked.length + " bookings don’t say" });
  return out.slice(0, DB_IDEAS);
}
function dbIdeasHtml() {
  const ideas = dbIdeas();
  const sub = ideas.length ? countWord(ideas.length) + " " + (ideas.length === 1 ? "idea" : "ideas") + " from your tracker this month" : "From your tracker this month";
  return "<div class=\"db-sh\"><h2 id=\"db-h-grow\">How to grow</h2><p>" + sub + "</p></div>" +
    (ideas.length ? "<ol class=\"db-list db-ideas wm-card\">" + ideas.map((x, k) => "<li><span class=\"db-num\" aria-hidden=\"true\">" + (k + 1) + "</span><div><b>" + esc(x.title) + "</b><span>" + esc(x.line) + "</span><span class=\"db-fact\">" + esc(x.fact) + "</span></div></li>").join("") + "</ol>"
      : "<p class=\"db-empty wm-card\">Nothing to fix this week.</p>");
}

/* ---------- Today: what to do, most urgent first, six at most ----------
   The same checks as Aadil's morning brief: events in the next two days, videos to send, enquiries to follow up, deposits
   not in, bonds to give back, reviews to ask for. A tick hides a row for the rest of that day on this device. */
const DB_TAGS = { event: "Event", video: "Videos", enquiry: "Enquiry", deposit: "Money", bond: "Bond", review: "Review" };
const dbDayWords = (iso, today) => iso === today ? "Today" : iso === addDays(today, 1) ? "Tomorrow" : fmt(iso);
const dbShortDay = iso => dParts(iso).d + " " + dParts(iso).mo;
function dbTasks() {
  const today = todayIso(), booked = dbBooked().sort((a, b) => (a.f.date || "9") < (b.f.date || "9") ? -1 : (a.f.date || "9") > (b.f.date || "9") ? 1 : a.b.row - b.b.row), out = [];
  const id = x => txt(x.b.id) || "r" + x.b.row, add = (kind, key, title, detail, open) => out.push({ kind, key: kind + ":" + key, title, detail, open });
  booked.filter(x => x.f.date && x.f.date >= today && x.f.date <= addDays(today, 2)).forEach(x => {
    const hours = firstNumber(x.b.eventDay && x.b.eventDay.hours), where = [txt(x.b.venue), txt(x.b.suburb)].filter(Boolean).join(", ");
    add("event", id(x), "Pack and test the board for " + x.b.client, [dbDayWords(x.f.date, today) + (x.f.date === today || x.f.date === addDays(today, 1) ? ", " + fmt(x.f.date) : ""), where, hours ? dbPlural(hours, "hour") : ""].filter(Boolean).join(", ") + (x.f.free ? " (free event)" : ""), "b" + x.b.row);
  });
  booked.filter(x => /send videos?/i.test(txt(x.b.nextStep))).forEach(x => add("video", id(x), "Send videos to " + x.b.client, x.f.date ? "Their event was " + fmt(x.f.date) : "Next step on the tracker", "b" + x.b.row));
  dbOpenEnquiries().filter(e => e.kind === "new" || (e.follow && e.follow.due)).sort((a, b) => (a.key || "9") < (b.key || "9") ? -1 : (a.key || "9") > (b.key || "9") ? 1 : a.q.row - b.q.row).forEach(e => {
    const what = [e.day ? dbShortDay(e.day) : e.month ? dParts(e.month).mo : "", txt(e.q.type).toLowerCase()].filter(Boolean).join(" ") || "No date yet";
    if (e.kind === "new") add("enquiry", "q" + e.q.row, "Reply to " + e.name, what + ", not answered yet", "q" + e.q.row);
    else add("enquiry", "q" + e.q.row, "Follow up " + e.name, what + ", " + (e.follow.last ? "last messaged " + dbShortDay(e.follow.last) : "never messaged"), "q" + e.q.row);
  });
  booked.filter(x => x.f.stage === "waiting" && !x.f.free && x.f.total > 0).forEach(x => {
    const n = x.f.next, held = heldOf(x.b);
    add("deposit", id(x), "Remind " + x.b.client + " about their deposit", [n && n.amount ? money(n.amount) + " not in yet" : "Their deposit isn’t in yet", held ? held.short : x.f.date ? "event " + fmt(x.f.date) : ""].filter(Boolean).join(", "), "m" + x.b.row);
  });
  booked.filter(x => x.f.bond === "held" && x.f.date && x.f.date <= addDays(today, -3)).forEach(x => add("bond", id(x), "Return " + x.b.client + "’s bond", (x.f.bondHeld ? money(x.f.bondHeld) + " bond, " : "") + "event was " + fmt(x.f.date), "m" + x.b.row));
  booked.filter(x => /review/i.test(txt(x.b.nextStep))).forEach(x => add("review", id(x), "Ask " + x.b.client + " for a review", x.f.date ? "Event done " + fmt(x.f.date) : "Next step on the tracker", "b" + x.b.row));
  return out;
}
/** The rows ticked off today on this device. Older days' ticks are dropped. */
function dbTicked() {
  const today = todayIso();
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.indexOf(DB_DONE) === 0 && k !== DB_DONE + today) localStorage.removeItem(k); }
    const list = JSON.parse(localStorage.getItem(DB_DONE + today) || "[]"); return Array.isArray(list) ? list : [];
  } catch (e) { return S.dbTicks || []; }
}
function dbTick(key) {
  const list = dbTicked(); if (!list.includes(key)) list.push(key);
  S.dbTicks = list; try { localStorage.setItem(DB_DONE + todayIso(), JSON.stringify(list)); } catch (e) { /* kept for this visit only */ }
}
function dbTodayHtml() {
  const today = todayIso(), ticked = dbTicked(), rows = dbTasks().filter(t => !ticked.includes(t.key)).slice(0, DB_ROWS);
  return "<div class=\"db-sh db-sh2\"><h2 id=\"db-h-today\" tabindex=\"-1\">Today</h2><p>" + fmt(today) + "</p></div>" +
    (rows.length ? "<ul class=\"db-list db-today wm-card\">" + rows.map(t => "<li data-key=\"" + esc(t.key) + "\">" +
      "<button type=\"button\" class=\"db-tick\" data-do=\"db-tick\" data-key=\"" + esc(t.key) + "\" data-fid=\"dbt-" + esc(t.key) + "\" aria-label=\"" + esc("Done: " + t.title) + "\"><i aria-hidden=\"true\"></i></button>" +
      "<button type=\"button\" class=\"db-row\" data-do=\"db-open\" data-to=\"" + esc(t.open) + "\" data-fid=\"dbo-" + esc(t.key) + "\" aria-haspopup=\"dialog\"><span class=\"db-t\"><b>" + esc(t.title) + "</b><span>" + esc(t.detail) + "</span></span>" +
      "<span class=\"db-tag db-" + t.kind + "\">" + DB_TAGS[t.kind] + "</span></button></li>").join("") + "</ul>"
      : "<p class=\"db-empty wm-card\">Nothing needs you today.</p>") +
    "<p class=\"db-note\">Made fresh each morning from the tracker. Tick one and it drops off.</p>";
}

/* ---------- the screen ---------- */
SCREENS.dashboard = {
  html: () => "<div class=\"db\" data-screen=\"dashboard\"><div id=\"db-lead\"></div>" +
    "<section class=\"db-trend wm-card\" aria-labelledby=\"db-h-trend\"><div class=\"db-sh\"><h2 id=\"db-h-trend\">How it’s going</h2><p>Booked value by the month of the event</p></div><div id=\"db-graph\" class=\"db-graph\"></div>" + DB_KEY + "</section>" +
    "<div class=\"db-cols\"><section class=\"db-grow\" aria-labelledby=\"db-h-grow\" id=\"db-grow\"></section><section class=\"db-day\" aria-labelledby=\"db-h-today\" id=\"db-today\"></section></div></div>",
  fill() {
    S.dbDay = todayIso();
    $("#db-lead").innerHTML = dbHeadline();
    dbDrawGraph();
    $("#db-grow").innerHTML = dbIdeasHtml();
    $("#db-today").innerHTML = dbTodayHtml();
  }
};
function dbDrawGraph() { const host = $("#db-graph"); if (host) host.innerHTML = dbGraph(host.clientWidth || 326); }
/* the graph is drawn to the width it has, so its words stay their size on a laptop */
let dbResize = 0;
addEventListener("resize", () => { clearTimeout(dbResize); dbResize = setTimeout(() => { if (S.tab === "dashboard" && S.data) dbDrawGraph(); }, 120); });
/* left open overnight: coming back to it on a new day gives that day's list */
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.tab === "dashboard" && S.data && S.dbDay && S.dbDay !== todayIso() && $("#view [data-screen=dashboard]")) keepFocus(() => SCREENS.dashboard.fill()); });

Object.assign(TAPS, {
  "db-tick": el => {
    const key = el.dataset.key, li = el.closest("li"), next = li && (li.nextElementSibling || li.previousElementSibling);
    const nextKey = next && next.dataset.key;
    dbTick(key);
    const redraw = () => { $("#db-today").innerHTML = dbTodayHtml(); const f = nextKey && $("#db-today [data-fid=\"dbt-" + nextKey + "\"]"); if (f) focusQuietly(f); else focusQuietly($("#db-h-today")); };
    if (li && !reducedMotion()) { li.classList.add("db-going"); setTimeout(redraw, 220); } else redraw();
  },
  "db-open": el => {
    const to = el.dataset.to, row = +to.slice(1);
    if (to[0] === "m") openMoney(row); else if (to[0] === "b") openClient(row); else openSheet(to);
  }
});
