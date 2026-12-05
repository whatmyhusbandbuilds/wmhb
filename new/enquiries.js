"use strict";
/* wmhb app: every enquiry under the calendar (version 42, Aadil's look C). On the phone, an Enquiries section replaces the
   enquiries under "Not on the calendar yet": a card for each, with a countdown to the event, the status, and when it was
   asked; chips to show one status; a menu to sort. Enquiries are often months apart, so this saves flipping through the
   calendar for the dashed circles. Everything comes from the read's enquiries (cancelled and booked ones too); nothing is new on
   the tracker. A tap opens the same enquiry sheet as before (its status keys can set a cancelled one back to New); a booked one
   opens its booking. */

const EQ_SORTS = [["soonest", "Soonest event"], ["furthest", "Furthest event"], ["newest", "Newest enquiry"], ["longest", "Waiting longest"], ["name", "Name, A to Z"]];
/* the chips: All is the open ones (New and Waiting on response) */
const EQ_CHIPS = [["all", "All"], ["new", "New"], ["waiting", "Waiting"], ["cancelled", "Cancelled"], ["booked", "Booked"]];
const EQ_PILL = { new: "New", waiting: "Waiting", cancelled: "Cancelled", booked: "Booked" };
const EQ_KEEP = { sort: "wmhb2.eqSort", chip: "wmhb2.eqChip" };
const eqKept = (k, list, spare) => { try { const v = localStorage.getItem(EQ_KEEP[k]); return list.some(x => x[0] === v) ? v : spare; } catch (e) { return spare; } };
const eqKeep = (k, v) => { try { localStorage.setItem(EQ_KEEP[k], v); } catch (e) { /* not remembered on this phone */ } };
Object.assign(S, { eq: { sort: eqKept("sort", EQ_SORTS, "soonest"), chip: eqKept("chip", EQ_CHIPS, "all"), menu: false } });

/** "February 2027" (a month with no day) as the first of that month, for sorting; null otherwise. */
function eqMonth(t) {
  const m = /^([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})$/.exec(txt(t)); if (!m) return null;
  const mo = MO.findIndex(x => x.toLowerCase() === m[1].toLowerCase());
  return mo < 0 ? null : isoOf(+m[2], mo, 1);
}
/** Every enquiry on the tracker, with what the list needs: its status (new, waiting, cancelled, booked) and its dates. */
function eqAll() {
  return (S.data.enquiries || []).filter(q => txt(q.name)).map(q => {
    const st = txt(q.status), what = txt(q.what), day = parseLoose(q.date), month = day ? null : eqMonth(q.date);
    const kind = what === "Moved to bookings" || txt(q.bookingId) || st === "Waiting on deposit" ? "booked" : st === "Cancelled" || what === "Cancelled" ? "cancelled" : st === "Waiting on response" ? "waiting" : "new";
    const booking = kind === "booked" && txt(q.bookingId) ? (S.data.bookings || []).find(b => txt(b.id) === txt(q.bookingId)) : null;
    return { q, kind, day, month, key: day || month, asked: parseLoose(q.received), name: txt(q.name), booking,
      venue: ((/venue:\s*([^\n]+)/i.exec(txt(q.message)) || [])[1] || "").trim() };
  });
}
const eqDays = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
const eqPlural = (n, w) => n === 1 ? w : w + "s";
/** The dashed box: "in 4 / days", "in 2 / weeks", "in 4 / months"; "Feb / 2027, no day"; "No date"; past: "6 / days ago" in red. */
function eqCountdown(e) {
  if (e.day) {
    const n = eqDays(todayIso(), e.day);
    if (n < 0) { const a = -n, w = Math.round(a / 7); return a < 14 ? { big: String(a), small: eqPlural(a, "day") + " ago", past: true } : { big: String(w), small: eqPlural(w, "week") + " ago", past: true }; }
    if (n === 0) return { big: "today", small: "" };
    if (n < 14) return { big: "in " + n, small: eqPlural(n, "day") };
    if (n < 56) { const w = Math.round(n / 7); return { big: "in " + w, small: eqPlural(w, "week") }; }
    const m = Math.round(n / 30.44); return { big: "in " + m, small: eqPlural(m, "month") };
  }
  if (e.month) { const p = dParts(e.month); return { big: p.mo, small: p.y + ", no day" }; }
  return { big: "No date", small: "", none: true };
}
/** "asked today", "asked yesterday", "asked 4 days ago", "asked 3 weeks ago". */
function eqAsked(e) {
  if (!e.asked) return "";
  const n = Math.max(0, eqDays(e.asked, todayIso()));
  return "asked " + (n === 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? n + " days ago" : Math.round(n / 7) + " weeks ago");
}
/** Sorted as chosen. Months with no day sort as the 1st; no date at all goes last for the event sorts. */
function eqSorted(list, how) {
  const byName = (a, b) => a.name.localeCompare(b.name, "en-NZ", { sensitivity: "base" });
  const last = (x, y, f) => !x && !y ? 0 : !x ? 1 : !y ? -1 : f(x, y);
  const cmp = {
    soonest: (a, b) => last(a.key, b.key, (x, y) => x < y ? -1 : x > y ? 1 : 0),
    furthest: (a, b) => last(a.key, b.key, (x, y) => x > y ? -1 : x < y ? 1 : 0),
    newest: (a, b) => last(a.asked, b.asked, (x, y) => x > y ? -1 : x < y ? 1 : 0),
    longest: (a, b) => last(a.asked, b.asked, (x, y) => x < y ? -1 : x > y ? 1 : 0),
    name: () => 0
  }[how] || (() => 0);
  return list.slice().sort((a, b) => cmp(a, b) || byName(a, b));
}
const EQ_CHEV = "<svg class=\"eq-chev\" width=\"12\" height=\"12\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 9l6 6 6-6\"/></svg>";
const EQ_TICK = "<svg class=\"eq-tick\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 12.5l4.5 4.5L19 7.5\"/></svg>";
/** The Enquiries section (phone): heading and sort, the chips, and a card for each enquiry the chosen chip shows. */
function enquiriesHtml() {
  const all = eqAll(), count = k => k === "all" ? all.filter(e => e.kind === "new" || e.kind === "waiting").length : all.filter(e => e.kind === k).length;
  if (!all.length) return "";
  if (S.eq.chip !== "all" && !count(S.eq.chip)) S.eq.chip = "all";                 /* a remembered chip with nothing in it now */
  const shown = eqSorted(all.filter(e => S.eq.chip === "all" ? e.kind === "new" || e.kind === "waiting" : e.kind === S.eq.chip), S.eq.sort);
  const sortName = (EQ_SORTS.find(s => s[0] === S.eq.sort) || EQ_SORTS[0])[1];
  const menu = S.eq.menu ? "<div class=\"eq-menu\" role=\"menu\" aria-label=\"Sort enquiries by\"><p class=\"eq-mh\" aria-hidden=\"true\">Sort enquiries by</p>" +
    EQ_SORTS.map(([k, w]) => "<button type=\"button\" class=\"eq-mi" + (k === S.eq.sort ? " on" : "") + "\" role=\"menuitemradio\" aria-checked=\"" + (k === S.eq.sort) + "\" data-do=\"eq-pick\" data-sort=\"" + k + "\" data-fid=\"eq-pick-" + k + "\">" + w + (k === S.eq.sort ? EQ_TICK : "") + "</button>").join("") + "</div>" : "";
  const card = e => {
    const c = eqCountdown(e), p = e.day ? dParts(e.day) : e.month ? dParts(e.month) : null;
    const what = [txt(e.q.type), e.venue].filter(Boolean).join(", "), when = p ? (e.day ? p.d + " " + p.mo : p.mo + " " + p.y) : "";
    const line = esc(what) + (when ? (what ? " · " : "") + "<span class=\"nw\">" + esc(when) + "</span>" : "");      /* the day stays whole */
    const pill = e.kind === "booked" && e.booking && txt(e.booking.invoice) ? txt(e.booking.invoice) : EQ_PILL[e.kind];
    return "<button type=\"button\" class=\"eq-card\" data-do=\"eq-open\" data-row=\"" + e.q.row + "\" data-fid=\"eq-" + e.q.row + "\" aria-haspopup=\"dialog\">" +
      "<span class=\"eq-when" + (c.past ? " past" : "") + (c.none ? " none" : "") + "\"><b>" + esc(c.big) + "</b>" + (c.small ? "<small>" + esc(c.small) + "</small>" : "") + "</span>" +
      "<span class=\"eq-mid\"><span class=\"eq-n\">" + esc(e.name) + "</span>" + (line ? "<span class=\"eq-s\">" + line + "</span>" : "") + (eqAsked(e) ? "<span class=\"eq-a\">" + eqAsked(e) + "</span>" : "") + "</span>" +
      "<span class=\"eq-st eq-" + e.kind + "\">" + esc(pill) + "</span></button>";
  };
  return "<section class=\"eq\" aria-labelledby=\"eq-h\"><div class=\"eq-head\"><h3 class=\"eq-title\" id=\"eq-h\">Enquiries</h3>" +
    "<div class=\"eq-sortw\"><button type=\"button\" class=\"eq-sortb\" data-do=\"eq-sort\" data-fid=\"eq-sort\" aria-haspopup=\"menu\" aria-expanded=\"" + S.eq.menu + "\" aria-label=\"Sort enquiries by: " + sortName + "\">" + sortName + EQ_CHEV + "</button>" + menu + "</div></div>" +
    "<div class=\"eq-chips\" role=\"group\" aria-label=\"Show enquiries\">" + EQ_CHIPS.filter(([k]) => k === "all" || count(k)).map(([k, w]) =>
      "<button type=\"button\" class=\"eq-chip" + (k === S.eq.chip ? " on" : "") + "\" aria-pressed=\"" + (k === S.eq.chip) + "\" data-do=\"eq-chip\" data-chip=\"" + k + "\" data-fid=\"eq-chip-" + k + "\">" + w + " <span>" + count(k) + "</span></button>").join("") + "</div>" +
    "<div class=\"eq-list\">" + (shown.map(card).join("") || "<p class=\"empty\">No open enquiries.</p>") + "</div></section>";
}
function eqRedraw() { keepFocus(() => drawList()); }
const eqClose = back => { if (!S.eq.menu) return; S.eq.menu = false; eqRedraw(); if (back) { const b = $("[data-fid=eq-sort]"); if (b) focusQuietly(b); } };
/* a touch outside the open menu closes it, and that tap goes no further (it doesn't open a card under it). The touch itself
   closes it, since some taps send no click (the toolbar's) */
let eqShut = 0;
const eqOutside = e => S.eq.menu && !(e.target.closest && e.target.closest(".eq-menu, .eq-sortb"));
document.addEventListener("pointerdown", e => { if (eqOutside(e)) { eqShut = performance.now(); eqClose(false); } }, true);
document.addEventListener("click", e => {
  if (eqOutside(e)) { e.preventDefault(); e.stopPropagation(); eqClose(false); return; }
  if (eqShut && performance.now() - eqShut < 700) { eqShut = 0; if (!(e.target.closest && e.target.closest(".eq-sortb"))) { e.preventDefault(); e.stopPropagation(); } }
}, true);
document.addEventListener("keydown", e => { if (e.key === "Escape" && S.eq.menu) { e.preventDefault(); eqClose(true); } });
Object.assign(TAPS, {
  "eq-sort": () => { S.eq.menu = !S.eq.menu; eqRedraw(); if (S.eq.menu && keyed) { const on = $(".eq-mi.on"); if (on) focusQuietly(on); } },
  "eq-pick": el => { S.eq.sort = el.dataset.sort; eqKeep("sort", S.eq.sort); S.eq.menu = false; eqRedraw(); const b = $("[data-fid=eq-sort]"); if (b && keyed) focusQuietly(b); },
  "eq-chip": el => { S.eq.chip = el.dataset.chip; eqKeep("chip", S.eq.chip); eqRedraw(); },
  "eq-open": el => {
    const e = eqAll().find(x => x.q.row === +el.dataset.row); if (!e) return;
    if (e.kind === "booked" && e.booking) openSheet("b" + e.booking.row);        /* a booked one: its booking */
    else openSheet("q" + e.q.row);                                                 /* the enquiry sheet, with its status keys */
  }
});
