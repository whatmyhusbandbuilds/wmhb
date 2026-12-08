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
      venue: ((/venue:\s*([^\n]+)/i.exec(txt(q.message)) || [])[1] || "").trim(), follow: followOf(q) };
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
const gapWords = n => n + " " + eqPlural(n, "month") + " with no enquiries";
function eqCard(e) {
  const f = e.follow, due = !!(f && f.due), ok = followOkWords(f), what = [txt(e.q.type), e.venue].filter(Boolean).join(", ");
  /* spaces between the parts: a flex layout ignores them, and the card is read as words ("Event 6 Dec"), not "Event6Dec" */
  const box = e.day ? "<b>" + dParts(e.day).d + "</b> <span>" + dParts(e.day).mo + "</span>" : e.month ? "<b>?</b> <span>no day</span>" : "<b>?</b> <span>no date</span>";
  return "<li class=\"tl-it\"><button type=\"button\" class=\"tl-card" + (due ? " due" : "") + "\" data-do=\"tl-open\" data-row=\"" + e.q.row + "\" data-fid=\"tl-" + e.q.row + "\" aria-haspopup=\"dialog\">" +
    "<span class=\"tl-box\"><small>Event</small> " + box + "</span> " +
    "<span class=\"tl-mid\"><span class=\"tl-n\">" + esc(e.name) + "</span> " + (what ? "<span class=\"tl-s\">" + esc(what) + "</span> " : "") +
    eqDateLines(e, "tl-d") +
    (due ? " <span class=\"tl-due\">⚠ Follow up: no reply for " + f.days + " " + eqPlural(f.days, "day") + "</span>" : ok ? " <span class=\"tl-ok\">✓ " + esc(ok) + "</span>" : "") + "</span> " +
    "<span class=\"tl-st tl-" + e.kind + "\">" + EQ_PILL[e.kind] + "</span></button></li>";
}
function timelineHtml() {
  const all = eqAll(), open = all.filter(e => e.kind === "new" || e.kind === "waiting"), today = todayIso(), thisMonth = monthNo(today);
  const byKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : a.name.localeCompare(b.name, "en-NZ", { sensitivity: "base" });
  const passed = open.filter(e => e.key && (e.day ? e.day < today : monthNo(e.month) < thisMonth)).sort(byKey);
  const coming = open.filter(e => e.key && !passed.includes(e)).sort(byKey), none = open.filter(e => !e.key).sort(byKey);
  const months = [];
  coming.forEach(e => { const k = monthNo(e.key); let g = months[months.length - 1]; if (!g || g.k !== k) months.push(g = { k, iso: e.key.slice(0, 7) + "-01", items: [] }); g.items.push(e); });
  const tp = dParts(today), mark = cls => "<i class=\"tl-mk " + cls + "\" aria-hidden=\"true\"></i>";
  let h = "<li class=\"tl-today\">" + mark("ring") + "<span>Today, " + tp.d + " " + tp.mo + "</span></li>";
  if (passed.length) h += "<li class=\"tl-month past\">" + mark("dot") + "<h3>Date passed</h3></li>" + passed.map(eqCard).join("");
  let at = thisMonth - 1;
  months.forEach(g => {
    const gap = g.k - at - 1; if (gap > 0) h += "<li class=\"tl-gap\">" + gapWords(at < thisMonth ? g.k - thisMonth : gap) + "</li>";
    h += "<li class=\"tl-month\">" + mark("dot") + "<h3>" + MONTHS[+g.iso.slice(5, 7) - 1] + " " + g.iso.slice(0, 4) + "</h3></li>" + g.items.map(eqCard).join(""); at = g.k;
  });
  if (none.length) h += "<li class=\"tl-month\">" + mark("dot") + "<h3>No date yet</h3></li>" + none.map(eqCard).join("");
  if (!open.length) h += "<li class=\"tl-gap\">No open enquiries.</li>";
  const n = k => all.filter(e => e.kind === k).length, closed = [["cancelled", "Cancelled"], ["booked", "Booked"]].filter(([k]) => n(k)).map(([k, w]) => w + " " + n(k));
  return "<div class=\"tl-head ph\"><h2 class=\"tl-title\">Enquiries</h2><span class=\"tl-open\">" + open.length + " open</span></div>" +
    "<p class=\"tl-key\"><span class=\"ev\">" + EQ_CAL + "Event</span> <span class=\"in\">" + EQ_INBOX + "Enquiry came in</span></p>" +
    "<ol class=\"tl\" aria-label=\"Open enquiries, soonest event first\">" + h + "</ol>" +
    (closed.length ? "<button type=\"button\" class=\"tl-closed\" data-do=\"tl-closed\" data-fid=\"tl-closed\" aria-haspopup=\"dialog\">" + closed.join(" · ") + " <span aria-hidden=\"true\">›</span></button>" : "");
}
SCREENS.enquiries = {
  narrow: true,
  side: () => "<span class=\"tl-open lp\">" + eqAll().filter(e => e.kind === "new" || e.kind === "waiting").length + " open</span>",
  html: () => "<div class=\"tlw\" data-screen=\"enquiries\" id=\"tlw\"></div>",
  fill() { const host = $("#tlw"); if (host) host.innerHTML = timelineHtml(); const side = $(".titlerow .tl-open"); if (side) side.outerHTML = this.side(); }
};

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
const LA_KEYS = [["New", "New"], ["Waiting on response", "Waiting on response"], ["Cancelled", "Cancelled"]];
/* laSaid = {id, text, undo, kind}: the last thing done, shown at the foot (undo: what to put back; kind "reach" or "status").
   laAsk = the enquiry row whose "Cancel …?" question is open (version 46). */
let laSaid = null, laAsk = 0, laUndoTimer = 0;
const LA_UNDO_MS = 10000;                   /* "Cancelled. Undo" stays about 10 seconds */
const laFirst = q => calendarName(txt(q.name)) || txt(q.name);
function lookAHtml(q) {
  const e = eqAll().find(x => x.q.row === q.row) || { q, kind: eqKind(q), day: parseLoose(q.date), month: eqMonth(q.date), asked: isoDay(q.received), venue: "", follow: followOf(q) };
  const f = e.follow, what = [txt(q.type), e.venue].filter(Boolean).join(", "), r = reachOf(q), now = txt(q.status) || "New", at = Math.max(0, LA_KEYS.findIndex(k => k[0] === now));
  const gd = e.day && S.gb.get(e.day), full = !!gd && gd.live, src = sourceOf(q, true), openOne = e.kind === "new" || e.kind === "waiting", asking = laAsk === q.row;
  const dueBox = f && f.due ? "<div class=\"la-due\" role=\"group\" aria-labelledby=\"la-due-h\"><p class=\"la-due-h\" id=\"la-due-h\">No reply for " + f.days + " " + eqPlural(f.days, "day") + "</p>" +
    "<p class=\"la-due-p\">" + (f.last ? "You last reached out on " + dParts(f.last).d + " " + dParts(f.last).mo : "It came in on " + dParts(f.base).d + " " + dParts(f.base).mo) + ". Time to follow up.</p>" +
    "<button type=\"button\" class=\"la-follow\" data-do=\"la-follow\" data-row=\"" + q.row + "\" data-fid=\"la-follow\">I’ve followed up</button><p class=\"la-due-n\">Starts the 3 days again</p></div>" : "";
  /* version 46: followed up today, the red box turns green: when it goes red again if there's no reply */
  const doneBox = f && !f.due && f.last && f.days === 0 ? "<div class=\"la-done\" role=\"group\" aria-labelledby=\"la-done-h\"><p class=\"la-done-h\" id=\"la-done-h\">✓ Followed up today</p>" +
    "<p class=\"la-done-p\">If " + esc(laFirst(q)) + " doesn’t reply, it goes red again on " + fmt(addDays(f.last, FOLLOW_DAYS)) + ".</p></div>" : "";
  const ok = doneBox ? "" : followOkWords(f);
  /* the question before Cancelled: nothing changes until Yes, cancel */
  const ask = asking ? "<div class=\"la-ask\" id=\"la-ask\" role=\"alertdialog\" aria-labelledby=\"la-ask-h\" aria-describedby=\"la-ask-p\"><p class=\"la-ask-h\" id=\"la-ask-h\">Cancel " + esc(txt(q.name)) + "’s enquiry?</p>" +
    "<p class=\"la-ask-p\" id=\"la-ask-p\">It leaves the Timeline and goes into Cancelled. You can set it back to New any time.</p>" +
    "<div class=\"la-ask-b\"><button type=\"button\" class=\"btn la-keep\" data-do=\"la-keep\" data-fid=\"la-keep\">Keep it</button><button type=\"button\" class=\"la-yes\" data-do=\"la-yes\" data-fid=\"la-yes\">Yes, cancel</button></div></div>" : "";
  return "<div class=\"pk-k\">Enquiry</div><h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(q.name) + "</h2>" + (what ? "<p class=\"sub\">" + esc(what) + "</p>" : "") +
    "<p class=\"la-dates\">" + eqDateLines(e, "la-d") + "</p>" +
    "<div class=\"la-how\">" + sourceTag(src, "q" + q.row) + (r.shown && r.shown !== src.source ? " <span class=\"la-c\">" + esc(r.shown) + "</span>" : "") + "</div>" +
    (full ? "<div class=\"warn\">Both guestbooks are out on " + fmt(e.day) + ". Check before booking " + esc(withoutBrackets(q.name)) + ".</div>" : "") +
    dueBox + doneBox + (ok ? "<p class=\"la-ok\">✓ " + esc(ok) + "</p>" : "") + reachButtons(q) +
    /* the pressed key's ivory is one thumb that slides under the keys, as the bottom bar's lens does */
    "<h3 class=\"sh\">Status</h3><div class=\"cskeys la-keys wm-track\" role=\"group\" aria-label=\"Status\"><i class=\"la-thumb\" aria-hidden=\"true\" style=\"--i:" + at + "\"></i>" + LA_KEYS.map(k =>
      "<button class=\"wm-seg\" type=\"button\" data-do=\"la-status\" data-status=\"" + k[0] + "\" data-fid=\"st-" + k[0] + "\" aria-pressed=\"" + (now === k[0]) + "\"" + (k[0] === "Cancelled" && asking ? " aria-expanded=\"true\" aria-controls=\"la-ask\"" : "") + ">" + esc(k[1]) + "</button>").join("") + "</div>" +
    ask + (!asking && (openOne || e.kind === "cancelled") ? "<button class=\"k k-gold wide mt16\" type=\"button\" data-do=\"cs-keen\" data-who=\"q" + q.row + "\" data-fid=\"cs-keen\">Client is keen</button><p class=\"dnote center\">Fills in a booking from this enquiry</p>" : "");
}
/** The foot's line: what was done, with Undo while it can still be put back. */
function laSaidHtml(id) {
  const s = laSaid && laSaid.id === id ? laSaid : null;
  return s ? esc(s.text) + (s.undo != null ? " <button type=\"button\" class=\"la-undo\" data-do=\"la-undo\" data-fid=\"la-undo\">Undo</button>" : "") : "";
}
/** The foot: what was done, and anything that went wrong. */
function laFoot(id, wrong) {
  return "<div class=\"sfoot ci-vfoot la-foot\" id=\"sfoot\"><p class=\"said\" id=\"said\" role=\"status\">" + laSaidHtml(id) + "</p><p class=\"err\" id=\"err\" role=\"alert\">" + esc(wrong || "") + "</p></div>";
}
const laOpen = id => dlg.open && sheetKind === "client" && sheetFor === id && !!whoOf(id);
const laRedraw = id => { if (laOpen(id)) openSheet(id, true); };
function laSay(id, text, undo, kind) {
  laSaid = { id, text, undo: undo === undefined ? null : undo, kind };
  clearTimeout(laUndoTimer);
  if (kind === "status" && undo != null) laUndoTimer = setTimeout(() => {          /* "Cancelled. Undo" for about 10 seconds, then just "Cancelled." */
    if (!laSaid || laSaid.id !== id || laSaid.kind !== "status") return;
    laSaid.undo = null; const slot = laOpen(id) && $("#said", dlg); if (slot) slot.innerHTML = laSaidHtml(id);
  }, LA_UNDO_MS);
}
const laSoft = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
/** What is on screen just before a change, so the change can move from it: the thumb's place, and the red box's height. */
function laSnap() {
  const th = $("#dlg .la-thumb"), due = $("#dlg .la-due");
  return { thumb: th ? getComputedStyle(th).transform : "", due: due ? due.offsetHeight : 0 };
}
/** After the sheet is drawn again: the thumb slides on from where it was, and a red box that turned green grows or shrinks to fit. */
function laMove(id, snap) {
  if (!snap || !laOpen(id) || !laSoft()) return;
  const th = $("#dlg .la-thumb");
  if (th && snap.thumb && snap.thumb !== "none") {
    const to = getComputedStyle(th).transform;
    if (to !== snap.thumb) { th.style.transition = "none"; th.style.transform = snap.thumb; void th.offsetWidth; th.style.transition = ""; th.style.transform = ""; }
  }
  const box = $("#dlg .la-done");
  if (box && snap.due) {
    const h = box.offsetHeight; box.classList.add("la-from"); box.style.height = snap.due + "px"; void box.offsetWidth;
    box.classList.add("la-go"); box.classList.remove("la-from"); box.style.height = h + "px";
    const end = () => { box.style.height = ""; box.classList.remove("la-go"); box.removeEventListener("transitionend", end); };
    box.addEventListener("transitionend", end); setTimeout(end, 400);
  }
}
/** Shows a change at once (save changes the copy, the sheet, the Timeline and the count straight away), then lets the answer confirm it quietly. */
function laNow(id, start) {
  const snap = laSnap(), done = start();
  laRedraw(id); laMove(id, snap);
  return done.then(ok => { if (ok === false) { if (laSaid && laSaid.id === id) laSaid = null; laRedraw(id); } return ok; });      /* didn't save: everything went back, and the foot says so */
}
/** Marks an open enquiry as reached out today (Call, Text, Email, Instagram, I've followed up), or puts back what was there (Undo). */
function laReach(row, how, restore) {
  const q = enquiryAt(row), id = "q" + row; if (!q) return;
  const undoing = restore !== undefined; if (!undoing && !["new", "waiting"].includes(eqKind(q))) return;
  const was = isoDay(q.lastReached), to = undoing ? restore : todayIso();
  laSay(id, undoing ? "Put back as it was." : how === "follow" ? "Marked as followed up today." : "Marked as reached out today.", undoing ? null : was, "reach");
  const get = () => isoDay((enquiryAt(row) || {}).lastReached), set = v => { const x = enquiryAt(row); if (x) x.lastReached = v; };
  return laNow(id, () => saveLatest("reach" + row, "reachedOut", Object.assign({ row, name: txt(q.name) }, undoing ? { restore } : {}), to, get, set));
}
/** Sets an enquiry's status at once; a tap while one saves waits its turn, and the newest wins (saveLatest). keep = put back by Undo: Last reached out stays as it was. */
function laStatus(row, status, keep) {
  const q = enquiryAt(row), id = "q" + row; if (!q) return;
  const before = { status: txt(q.status) || "New", what: txt(q.what), lastReached: txt(q.lastReached) };
  const value = { status, what: status === "Cancelled" ? "Cancelled" : "", lastReached: status === "Waiting on response" && !keep ? todayIso() : before.lastReached };
  const get = () => { const x = enquiryAt(row); return x ? { status: txt(x.status) || "New", what: txt(x.what), lastReached: txt(x.lastReached) } : before; };
  const set = v => { const x = enquiryAt(row); if (x && v) { x.status = v.status; x.what = v.what; x.lastReached = v.lastReached; } };
  return laNow(id, () => saveLatest("status" + row, "setEnquiryStatus", Object.assign({ row, name: txt(q.name), status }, keep ? { keep: true } : {}), value, get, set));
}
/** Closes the question; focus goes back to the Cancelled key. */
function laKeep() {
  const id = sheetFor; if (!laAsk) return;
  laAsk = 0; laRedraw(id);
  const key = $("#dlg [data-fid=st-Cancelled]"); if (key) focusQuietly(key);
}
/* Escape (or the back gesture) closes the question first, not the sheet */
dlg.addEventListener("keydown", e => { if (e.key === "Escape" && laAsk && sheetKind === "client") { e.preventDefault(); e.stopPropagation(); laKeep(); } }, true);
dlg.addEventListener("cancel", e => { if (laAsk && sheetKind === "client") { e.preventDefault(); laKeep(); } });
Object.assign(TAPS, {
  "tl-open": el => openSheet("q" + el.dataset.row),
  "tl-closed": () => openClosed(),
  "eqc-open": el => {
    const e = eqAll().find(x => x.q.row === +el.dataset.row); if (!e) return;
    if (e.kind === "booked" && e.booking) { openSheet("b" + e.booking.row); return; }        /* a booked one: its booking */
    openSheet("q" + e.q.row); sheetReturn = openClosed;                                       /* look A; closing it goes back to the list */
  },
  "la-reach": el => { laReach(+el.dataset.row, "reach"); },        /* the link itself opens the phone, Messages, email or Instagram */
  "la-follow": el => laReach(+el.dataset.row, "follow"),
  "la-undo": () => {
    const s = laSaid; if (!s || s.undo == null) return;
    if (s.kind === "status") { laSay(s.id, "Put back as it was.", null, "status"); laStatus(+s.id.slice(1), s.undo, true); }
    else laReach(+s.id.slice(1), "undo", s.undo);
  },
  "la-status": el => {
    const q = whoOf(sheetFor); if (!q || sheetFor[0] !== "q") return;
    const status = el.dataset.status, now = txt(q.status) || "New";
    if (status === "Cancelled" && now !== "Cancelled") {                 /* asks first (version 46) */
      laAsk = q.row; laRedraw(sheetFor);
      const box = $("#dlg .la-ask"); if (box) box.scrollIntoView({ block: "nearest", behavior: laSoft() ? "smooth" : "auto" });      /* clear of the pinned foot (scroll-margin) */
      const keep = $("#dlg [data-fid=la-keep]"); if (keep) focusQuietly(keep);
      return;
    }
    laAsk = 0;
    if (status === now) { laRedraw(sheetFor); return; }
    laSay(sheetFor, status === "Waiting on response" ? "Waiting on response. Marked as reached out today." : "Status: " + status + ".", null, "status");
    laStatus(q.row, status);
  },
  "la-keep": () => laKeep(),
  "la-yes": () => {
    const id = sheetFor, q = whoOf(id); if (!q || !laAsk) return;
    const was = txt(q.status) || "New"; laAsk = 0;
    laSay(id, "Cancelled.", was, "status");
    laStatus(q.row, "Cancelled");
    const key = $("#dlg [data-fid=st-Cancelled]"); if (key) focusQuietly(key);
  }
});
