"use strict";
/* wmhb app: Today, on the Calendar (version 70; the Dashboard's Today list from version 53, which went with the Dashboard). One
   line above Past / Next 12 months / After that (on a laptop, beside the title): Today, the first thing to do, how many there
   are, and a chevron; nothing to do, no line. A tap opens a sheet with all of them. Everything is worked out from what the app
   already has from the tracker (S.data), afresh each time it is drawn, so opening the app in the morning gives that day's list.
   Nothing here writes to the tracker: a tick is kept on this device for that day only. Where Today says something the wall also
   says about a booking (late money, a date held, the "N to do" chip), it says it in the wall's words (wall.js: lateOf, dueNext,
   heldOf, todoLeft). */

const DB_DONE = "wmhb2.dash.done.";                  /* + the day: the rows ticked off on this device that day (the Dashboard's key, so its ticks hold) */
const dbIsTest = name => /^test$/i.test(txt(name));     /* the enquiry called "Test" is never counted */
const dbPlural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
/** Every booking that isn't cancelled, with its money (moneyOf). */
const dbBooked = () => (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) })).filter(x => !x.f.cancelled);
/** The enquiries still open, as the Enquiries tab counts them (New and Waiting on response), "Test" left out. */
const dbOpenEnquiries = () => eqAll().filter(e => (e.kind === "new" || e.kind === "waiting") && !dbIsTest(e.name));

/* ---------- what to do, most urgent first ----------
   The same checks as Aadil's morning brief, in its order: events in the next two days, enquiries to answer or follow up,
   deposits not in, bonds to give back. Sending the videos and asking for a review aren't rows: Aadil and Sara know when
   (version 69). One row for each client, so each opens that client and ticks off by itself. A tick hides a row for the rest
   of that day on this device. */
const DB_TAGS = { event: "Event", enquiry: "Enquiry", deposit: "Money", bond: "Bond" };
const dbDayWords = (iso, today) => iso === today ? "Today, " + fmt(iso) : iso === addDays(today, 1) ? "Tomorrow, " + fmt(iso) : fmt(iso);
const dbWall = b => (S.items || []).find(i => i.id === "b" + b.row);       /* the wall's own row for a booking, to say things in its words */
/** What a deposit row says, in the wall's words: late, due, the date held, or the hold ended. */
function dbDepositWords(x) {
  const late = lateOf(x.b); if (late) return late.what + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late";
  const i = dbWall(x.b), due = i && dueNext(i); if (due) return due.w;
  const held = heldOf(x.b); if (held) return held.short;
  return "Deposit not in yet";
}
function dbTasks() {
  const today = todayIso(), booked = dbBooked().sort(byDate), out = [];
  const id = x => txt(x.b.id) || "r" + x.b.row, add = (kind, key, title, detail, open) => out.push({ kind, key: kind + ":" + key, title, detail, open });
  booked.filter(x => x.f.date && x.f.date >= today && x.f.date <= addDays(today, 2)).forEach(x => {
    const hours = firstNumber(x.b.eventDay && x.b.eventDay.hours), where = [txt(x.b.venue), txt(x.b.suburb)].filter(Boolean).join(", "), w = dbWall(x.b), left = w && todoLeft(w);
    add("event", id(x), "Pack and test the board for " + x.b.client, [dbDayWords(x.f.date, today), where, hours ? dbPlural(hours, "hour") : "", x.f.free ? "free event" : "", left ? left + "\u00a0to\u00a0do" : ""      /* the wall's chip, kept on one line */].filter(Boolean).join(", "), "b" + x.b.row);
  });
  dbOpenEnquiries().filter(e => e.kind === "new" || (e.follow && e.follow.due)).sort((a, b) => (a.key || "9") < (b.key || "9") ? -1 : (a.key || "9") > (b.key || "9") ? 1 : a.q.row - b.q.row).forEach(e => {
    const type = txt(e.q.type), when = e.day ? "on " + fmt(e.day) : e.month ? "in " + MONTHS[+e.month.slice(5, 7) - 1] : "";
    const what = type ? type + (when ? " " + when : ", no date yet") : when ? when.charAt(0).toUpperCase() + when.slice(1) : "No date yet";
    if (e.kind === "new") add("enquiry", "q" + e.q.row, "Reply to " + e.name, what + ", not answered yet", "q" + e.q.row);
    else add("enquiry", "q" + e.q.row, "Follow up " + e.name, what + ", " + (e.follow.last ? "last reached out " + fmt(e.follow.last) : "never reached out"), "q" + e.q.row);
  });
  booked.filter(x => x.f.stage === "waiting" && !x.f.free && x.f.total > 0).forEach(x =>
    add("deposit", id(x), "Remind " + x.b.client + " about their deposit", dbDepositWords(x) + (x.f.date ? ", event " + fmt(x.f.date) : ""), "m" + x.b.row));
  booked.filter(x => x.f.bond === "held" && x.f.date && x.f.date <= addDays(today, -3)).forEach(x => add("bond", id(x), "Return " + x.b.client + "’s bond", (x.f.bondHeld ? money(x.f.bondHeld) + " bond, " : "") + "event was " + fmt(x.f.date), "m" + x.b.row));
  return out;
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
/** All of today's rows not ticked, in the brief's order. */
const dbRows = () => { const ticked = dbTicked(); return dbTasks().filter(t => !ticked.includes(t.key)); };
const dbRowHtml = t => "<li data-key=\"" + esc(t.key) + "\">" +
  "<button type=\"button\" class=\"db-tick\" data-do=\"db-tick\" data-key=\"" + esc(t.key) + "\" data-fid=\"dbt-" + esc(t.key) + "\" aria-label=\"" + esc("Done: " + t.title) + "\"><i aria-hidden=\"true\"></i></button>" +
  "<button type=\"button\" class=\"db-row\" data-do=\"db-open\" data-to=\"" + esc(t.open) + "\" data-fid=\"dbo-" + esc(t.key) + "\" aria-haspopup=\"dialog\"><span class=\"db-t\"><b>" + esc(t.title) + "</b><span>" + esc(t.detail) + "</span></span>" +
  "<span class=\"db-tag db-" + t.kind + "\">" + DB_TAGS[t.kind] + "</span></button></li>";
const dbListHtml = rows => rows.length ? "<ul class=\"db-list db-today wm-card\">" + rows.map(dbRowHtml).join("") + "</ul>" : "<p class=\"db-empty wm-card\">Nothing needs you today.</p>";

/* ---------- the line on the Calendar ---------- */
const TD_CHEV = "<svg class=\"td-chev\" aria-hidden=\"true\" width=\"8\" height=\"14\" viewBox=\"0 0 8 14\"><path d=\"M1 1l6 6-6 6\"/></svg>";
function drawTodayLine() {
  const host = $("#tdl"); if (!host || !S.data) return;
  const rows = dbRows(), n = rows.length + " to do";
  S.dbDay = todayIso();
  host.innerHTML = rows.length ? "<button type=\"button\" class=\"td-line wm-card\" data-do=\"today-open\" data-fid=\"tdl\" aria-haspopup=\"dialog\" aria-label=\"" + esc("Today, " + n + ". First: " + rows[0].title) + "\">" +
    "<b class=\"td-k\">Today</b><span class=\"td-t\">" + esc(rows[0].title) + "</span><span class=\"td-n\">" + n + "</span>" + TD_CHEV + "</button>" : "";
}
/* left open overnight: coming back to it on a new day gives that day's line */
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.tab === "clients" && S.data && S.dbDay && S.dbDay !== todayIso()) drawTodayLine(); });

/* ---------- the sheet: all of today's rows; a tick drops the row and the number on the line ---------- */
function openToday() {
  show("today", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Today</h2><p class=\"sub\">" + esc(fmt(todayIso())) + "</p><div id=\"db-rows\">" + dbListHtml(dbRows()) + "</div>" +
    "<p class=\"db-note\">Made fresh each morning from the tracker. Tick one and it drops off.</p>");
  dlg.setAttribute("aria-label", "Today");
}
SHEETS.today = { sync() { keepFocus(() => { const host = $("#db-rows", dlg); if (host) host.innerHTML = dbListHtml(dbRows()); }); drawTodayLine(); } };

/* ---------- a tick ----------
   The row slides a little to the right as it fades (200 ms), while the gap it leaves closes with the docket's fold (300 ms).
   With Reduce Motion the row only fades, then the list closes up. Taps are never held up: a second tick while the first goes
   carries on. */
const DB_FOLD = "cubic-bezier(.32,.72,0,1)";
function dbRedrawRows(focusKey) {
  drawTodayLine();
  const host = $("#db-rows", dlg); if (!host) return;
  const rows = dbRows();
  host.innerHTML = dbListHtml(rows);
  if (!rows.length) { const e = $(".db-empty", host); if (e) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" }); }
  const f = focusKey && $("[data-fid=\"dbt-" + focusKey + "\"]", host);
  focusQuietly(f || $("#dlg-title", dlg));
}
Object.assign(TAPS, {
  "today-open": () => openToday(),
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
  /* a row opens its client (Money for a deposit or a bond); closing that comes back to Today */
  "db-open": el => {
    const to = el.dataset.to, row = +to.slice(1);
    if (to[0] === "m") openMoney(row); else if (to[0] === "b") openClient(row); else openSheet(to);
    if (dlg.open && sheetKind !== "today") sheetReturn = openToday;
  }
});
