"use strict";
/* wmhb app: the Dashboard (version 53, the "wmhb dashboard design" Aadil approved on 11 Dec 2026). The first toolbar icon and
   the screen the app opens on. Top to bottom: one sentence of how much is booked and the profit so far, one line graph of
   booked value by the month of the event, up to three ideas to grow, and what to do today.
   Everything is worked out from what the app already has from the tracker (S.data), afresh each time the screen is drawn, so
   opening the app in the morning gives that day's list. Nothing here writes to the tracker: a tick on a Today row is kept on
   this device for that day only. Where Today says something the wall also says about a booking (late money, a date held, the
   "N to do" chip), it says it in the wall's words (wall.js: lateOf, dueNext, heldOf, todoLeft). */

const DB_DONE = "wmhb2.dash.done.";                  /* + the day: the Today rows ticked off on this device that day */
const DB_ROWS = 6, DB_IDEAS = 3, DB_AHEAD = 6;
/** How far back the graph goes at most: on a phone five months (twelve points with this month and six ahead), on a laptop eleven. */
const dbBack = () => phone() ? 5 : 11;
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

/* ---------- How it's going: the line graph ----------
   Booked value by the month of the event, from the first event's month (at most dbBack() months back) to six months ahead.
   Months that have happened (this one too) are a solid line with a soft fill; months still to come, a dashed line and hollow
   dots. A month with no event is tinted amber; the key says what amber is, and a stretch wide enough says "Nothing booked" in
   it too. Values only on the highest point and the highest one still to come, each put where nothing else is. */
function dbMonths() {
  const now = dbMonthKey(todayIso()), by = {}, n = {};
  dbBooked().forEach(x => { if (!x.f.date) return; const k = dbMonthKey(x.f.date); by[k] = (by[k] || 0) + x.f.total; n[k] = (n[k] || 0) + 1; });
  const first = Object.keys(by).sort()[0], back = dbMonthAdd(now, -dbBack());
  let from = first && first < now ? first : now;
  if (from < back) from = back;
  const out = [];
  for (let k = from; k <= dbMonthAdd(now, DB_AHEAD); k = dbMonthAdd(k, 1)) out.push({ key: k, value: by[k] || 0, events: n[k] || 0, future: k > now, now: k === now });
  return out;
}
const dbAxis = v => v >= 1000 ? "$" + (v / 1000) + "k" : "$" + v;
/** A word's box at a font size, near enough for keeping labels apart (Inter Tight's figures and capitals at that weight). */
const dbTextW = (s, px) => s.length * px * .6 + 2;
const dbBox = (x, y, w, anchor, up, down) => { const a = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x; return { x1: a, x2: a + w, y1: y - up, y2: y + down }; };
const dbMeets = (a, b, pad) => a.x1 < b.x2 + pad && b.x1 < a.x2 + pad && a.y1 < b.y2 + pad && b.y1 < a.y2 + pad;
/** Whether a line from p to q passes through a box (checked every pixel and a half, which is plenty at these sizes). */
function dbCrosses(p, q, box) {
  const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.5));
  for (let k = 0; k <= n; k++) { const x = p[0] + (q[0] - p[0]) * k / n, y = p[1] + (q[1] - p[1]) * k / n; if (x > box.x1 - 2 && x < box.x2 + 2 && y > box.y1 - 2 && y < box.y2 + 2) return true; }
  return false;
}
function dbGraph(width) {
  const pts = dbMonths(), W = Math.max(240, Math.round(width)), H = phone() ? 200 : 230;
  const L = 40, R = 14, T = 26, B = 26, n = pts.length, step = (W - L - R) / Math.max(1, n - 1), base = H - B;
  const top = Math.max(1, ...pts.map(p => p.value)), gap = [250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000].find(s => top / s <= 4) || 100000, max = Math.ceil(top / gap) * gap;
  const x = i => L + i * step, y = v => T + (base - T) * (1 - v / max), r1 = v => Math.round(v * 10) / 10;
  const now = pts.findIndex(p => p.now), name = p => dbMonthLong(p.key) + " " + p.key.slice(0, 4), XY = pts.map((p, i) => [x(i), y(p.value)]);
  const taken = [];                                                         /* boxes already holding words: nothing else goes there */
  let s = "<defs><linearGradient id=\"db-fill\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#F1C22D\" stop-opacity=\".28\"/><stop offset=\"1\" stop-color=\"#F1C22D\" stop-opacity=\"0\"/></linearGradient></defs>";
  for (let v = 0; v <= max; v += gap) s += "<line x1=\"" + L + "\" x2=\"" + (W - R) + "\" y1=\"" + r1(y(v)) + "\" y2=\"" + r1(y(v)) + "\" stroke=\"rgba(250,250,247," + (v ? ".09" : ".22") + ")\"/><text x=\"" + (L - 8) + "\" y=\"" + r1(y(v) + 4) + "\" text-anchor=\"end\" class=\"db-ax\">" + dbAxis(v) + "</text>";
  /* months with no event: amber, one band for each stretch of them, with the words when the stretch has room for them */
  for (let i = 0; i < n; i++) {
    if (pts[i].events) continue;
    let j = i; while (j + 1 < n && !pts[j + 1].events) j++;
    const a = Math.max(L - 6, x(i) - step / 2), b = Math.min(W - R + 6, x(j) + step / 2), mid = (a + b) / 2, w = dbTextW("Nothing booked", 11);
    s += "<rect x=\"" + r1(a) + "\" y=\"" + T + "\" width=\"" + r1(b - a) + "\" height=\"" + (base - T) + "\" fill=\"rgba(241,169,30,.08)\"/>";
    if (b - a >= w + 8) { s += "<text x=\"" + r1(mid) + "\" y=\"" + (base - 13) + "\" text-anchor=\"middle\" class=\"db-none\" aria-hidden=\"true\">Nothing booked</text>"; taken.push(dbBox(mid, base - 13, w, "middle", 9, 3)); }
    i = j;
  }
  const line = list => list.map(i => r1(XY[i][0]) + "," + r1(XY[i][1])).join(" "), idx = pts.map((p, i) => i);
  const past = idx.filter(i => i <= now), ahead = idx.filter(i => i >= now);
  if (past.length > 1) s += "<path d=\"M" + r1(x(0)) + "," + r1(base) + " L" + line(past).replace(/ /g, " L") + " L" + r1(x(now)) + "," + r1(base) + " Z\" fill=\"url(#db-fill)\"/>";
  s += "<line x1=\"" + r1(x(now)) + "\" x2=\"" + r1(x(now)) + "\" y1=\"" + (T - 6) + "\" y2=\"" + r1(base) + "\" stroke=\"rgba(250,250,247,.35)\" stroke-dasharray=\"2 3\"/>";
  const nowAt = x(now) + 4 + dbTextW("Now", 10.5) > W ? { x: x(now) - 4, a: "end" } : { x: x(now) + 4, a: "start" };
  s += "<text x=\"" + r1(nowAt.x) + "\" y=\"" + (T - 9) + "\" text-anchor=\"" + nowAt.a + "\" class=\"db-now\">Now</text>"; taken.push(dbBox(nowAt.x, T - 9, dbTextW("Now", 10.5), nowAt.a, 9, 3));
  if (past.length > 1) s += "<polyline points=\"" + line(past) + "\" fill=\"none\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/>";
  if (ahead.length > 1) s += "<polyline points=\"" + line(ahead) + "\" fill=\"none\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-dasharray=\"6 5\" stroke-linejoin=\"round\" stroke-linecap=\"round\" opacity=\".8\"/>";
  pts.forEach((p, i) => {
    const said = dbMonthShort(p.key) + " " + p.key.slice(0, 4) + ": " + (p.events ? money(p.value) + " booked" + (p.value ? "" : " (" + (p.events === 1 ? "a free event" : "free events") + ")") : "nothing booked") + (p.future ? ", still to come" : "");
    s += "<circle cx=\"" + r1(XY[i][0]) + "\" cy=\"" + r1(XY[i][1]) + "\" r=\"4.5\" fill=\"" + (p.future ? "#0E0E0F" : "#F1C22D") + "\" stroke=\"" + (p.future ? "#F1C22D" : "#1E1F22") + "\" stroke-width=\"2\"><title>" + esc(said) + "</title></circle>";
  });
  /* the months under the line: this month always (in white), and others every so many from it, so no two meet */
  const every = Math.max(1, Math.ceil(30 / step));
  pts.forEach((p, i) => { if ((i - now) % every === 0) s += "<text x=\"" + r1(x(i)) + "\" y=\"" + (H - 6) + "\" text-anchor=\"middle\" class=\"db-mo" + (p.now ? " on" : "") + "\">" + dbMonthShort(p.key) + "</text>"; });
  /* the two values: the highest point, and the highest still to come. Each goes in the first place round its point that no line,
     point, word or edge is in: above, above to either side, to either side, then below */
  const best = list => list.reduce((b, i) => pts[i].value > (b < 0 ? 0 : pts[b].value) ? i : b, -1);
  const hi = best(idx), hiAhead = best(idx.filter(i => pts[i].future)), labels = [hi, hiAhead].filter((i, k, a) => i >= 0 && a.indexOf(i) === k);
  const segs = []; for (let i = 0; i + 1 < n; i++) segs.push([XY[i], XY[i + 1]]);
  const around = [[0, -12, "middle"], [7, -10, "start"], [-7, -10, "end"], [10, 4, "start"], [-10, 4, "end"], [0, 20, "middle"], [7, 18, "start"], [-7, 18, "end"]];
  labels.forEach(i => {
    const words = money(pts[i].value), w = dbTextW(words, 12.5), [cx, cy] = XY[i];
    const fits = c => { const bx = dbBox(cx + c[0], cy + c[1], w, c[2], 10, 3);
      return bx.x1 >= L - 4 && bx.x2 <= W - 1 && bx.y1 >= 0 && bx.y2 <= base - 2 && !taken.some(t => dbMeets(t, bx, 2)) &&
        !XY.some(q => q[0] > bx.x1 - 7 && q[0] < bx.x2 + 7 && q[1] > bx.y1 - 7 && q[1] < bx.y2 + 7) && !segs.some(g => dbCrosses(g[0], g[1], bx)); };
    const c = around.find(fits) || around[0], bx = dbBox(cx + c[0], cy + c[1], w, c[2], 10, 3); taken.push(bx);
    s += "<text x=\"" + r1(cx + c[0]) + "\" y=\"" + r1(cy + c[1]) + "\" text-anchor=\"" + c[2] + "\" class=\"db-val\">" + words + "</text>";
  });
  const words = "Line graph of booked value by the month of the event. " + pts.map(p => name(p) + ": " + (p.events ? money(p.value) + (p.value ? "" : ", a free event") : "nothing booked")).join(". ") + ". " +
    (now > 0 ? "Up to " + dbMonthLong(pts[now].key) + " has happened" : dbMonthLong(pts[now].key) + " is this month") + "; the months after it are booked and still to come.";
  return "<svg class=\"db-svg\" role=\"img\" aria-label=\"" + esc(words) + "\" viewBox=\"0 0 " + W + " " + H + "\" width=\"" + W + "\" height=\"" + H + "\">" + s + "</svg>";
}
const DB_KEY = "<div class=\"db-key\" aria-hidden=\"true\"><span><svg width=\"22\" height=\"6\"><line x1=\"1\" y1=\"3\" x2=\"21\" y2=\"3\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-linecap=\"round\"/></svg>Happened</span>" +
  "<span><svg width=\"22\" height=\"6\"><line x1=\"1\" y1=\"3\" x2=\"21\" y2=\"3\" stroke=\"#F1C22D\" stroke-width=\"2.5\" stroke-dasharray=\"5 4\" stroke-linecap=\"round\"/></svg>Booked, still to come</span>" +
  "<span class=\"db-keynone\"><i></i>Nothing booked</span></div>";

/* ---------- How to grow: up to three ideas, by these rules in this order ---------- */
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
  /* 2. of the enquiries lost in the last 90 days (by the day they came in: the tracker keeps no day for a cancel), more than half
     wanted a date under 30 days from when they came in. Three at least, so one lost enquiry isn't called a pattern */
  const lost = eqAll().filter(e => e.kind === "cancelled" && !dbIsTest(e.name) && e.asked && e.asked >= addDays(today, -90) && e.key);
  const rushed = lost.filter(e => eqDays(e.asked, e.key) < 30);
  if (lost.length >= 3 && rushed.length * 2 > lost.length)
    out.push({ key: "early", title: "Catch people earlier", line: "Most lost enquiries wanted a date only days or weeks away. Saying “book 2 months ahead” on the website and Instagram could stop that.",
      fact: rushed.length + " of " + lost.length + " lost enquiries were less than a month out" });
  /* 3. finished events with no review logged, or clips not cleared to share */
  const done = booked.filter(x => x.f.stage === "done"), reviewed = done.filter(x => /\S/.test(txt(x.b.videos && x.b.videos.review)) && !/^no\b/i.test(txt(x.b.videos.review))).length;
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
   follow up, deposits not in, bonds to give back, reviews to ask for. One row for each client, so each opens that client and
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
  booked.filter(x => /ask\s+for\s+(a\s+)?reviews?/i.test(txt(x.b.nextStep))).forEach(x => add("review", id(x), "Ask " + x.b.client + " for a review", x.f.date ? "Their event was " + fmt(x.f.date) : "Next step on the tracker", "b" + x.b.row));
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
/* the graph is drawn to the width it has, so its words stay their size */
let dbResize = 0;
addEventListener("resize", () => { clearTimeout(dbResize); dbResize = setTimeout(() => { if (S.tab === "dashboard" && S.data && $("#db-graph")) dbDrawGraph(); }, 120); });
/* left open overnight: coming back to it on a new day gives that day's list */
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.tab === "dashboard" && S.data && S.dbDay && S.dbDay !== todayIso() && $("#view [data-screen=dashboard]")) keepFocus(() => SCREENS.dashboard.fill()); });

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
