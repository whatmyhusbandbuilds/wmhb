"use strict";
/* wmhb app: version 72 (Aadil, 22 Dec 2026), on the Enquiries list and on an enquiry's page:
   - The action line: one line for each enquiry that says where it is up to and what is next. A tap turns the line itself into the
     box. It saves by itself 0.7 seconds after the typing stops, and at once when she taps away. Each save sends the words the line
     had when she tapped in and what this page last knew, so the script keeps the old words, and any the other phone wrote
     meanwhile, under Earlier actions (saveAction_ in Code.gs). Words not saved yet stay on this device until they are.
   - The label: Open, or Closed with the day it opens again (Closed until), or none. It opens again by itself on the day.
   - Details: every card in full, or a short one for each, where a tap shows that one in full.
   Until the tracker has the headings ("action" isn't in what is read) there is no line and no menu. The words are only ever a
   text box's value or text, never markup, and never logged. */

const ACT_MOST = 140, ACT_SOON = 700, ACT_SAID = 2500;
const enName = q => withoutBrackets(txt(q.name));
/** The day of their event: a month with no day is its last day; "" with none. */
const enEvent = e => e.day || (e.month ? new Date(Date.UTC(+e.month.slice(0, 4), +e.month.slice(5, 7), 0)).toISOString().slice(0, 10) : "");
/** " 2027" when the day is 330 days or more away. */
const yearAway = iso => eqDays(todayIso(), iso) >= 330 ? " " + iso.slice(0, 4) : "";
/** "Closed until Mon 22 Mar", "Closed, no date", "Opened again today" or "Opened again Mon 22 Mar"; "" for any other. day: how the day is written. */
const enWords = (e, day) => e.kind === "closed" ? "Closed" + (e.until ? " until " + (day || fmt)(e.until) + yearAway(e.until) : ", no date")
  : e.again ? "Opened again " + (e.until === todayIso() ? "today" : (day || fmt)(e.until)) : "";

/* ---------- the cards ---------- */
let enDetails = keptVal("wmhb2.details", v => v === "off", "") !== "off", enGrown = 0, enStale = false, enTimer = 0;      /* enGrown: the row shown in full while Details is off; enStale: the list waits to be drawn again */
const enSwitch = () => eqList !== "enq" ? "" : "<button type=\"button\" class=\"en-sw\" role=\"switch\" aria-checked=\"" + enDetails + "\" data-do=\"en-details\" data-fid=\"en-details\">Details<i aria-hidden=\"true\"></i></button>";
/** An open or closed enquiry: three buttons (their page, the label, the action line), or the short card. */
function enCard(e) {
  const q = e.q, at = "c" + q.row, who = esc(enName(q)), shut = e.kind === "closed" ? " shut" : "", event = enEvent(e), far = event && eqDays(todayIso(), event) > 364 ? " ’" + event.slice(2, 4) : "";
  const box = "<b>" + (e.day ? dParts(e.day).d : "?") + "</b> <span" + (e.key && !far ? "" : " class=\"en-7\"") + ">" + (e.key ? dParts(e.key).mo + far : "no date") + "</span>";
  const btn = (cls, tap, more) => "<button type=\"button\" class=\"" + cls + "\" data-do=\"" + tap + "\" data-row=\"" + q.row + "\" data-fid=\"tl-" + q.row + "\" " + more + ">";
  if (!enDetails && enGrown !== q.row) {
    const line = actClean(actText(q)), came = e.asked ? "Came in " + agoWords(Math.max(0, eqDays(e.asked, todayIso()))) : "", none = !line && !shut && "action" in q;
    return "<li class=\"tl-it\">" + btn("tl-card en-c en-s" + shut, "en-grow", "aria-expanded=\"false\"") + "<span class=\"sr\">Show " + who + "’s card. </span><span class=\"tl-box\">" + box + "</span> " +
      "<span class=\"tl-mid\"><span class=\"en-n\"><span class=\"tl-n\">" + esc(e.name) + "</span> <span class=\"en-r\">" + (shut ? e.until ? enWords(e, dayMon) : "Closed" : e.again ? "Open again" : "") + "</span></span> " +
      "<span class=\"en-l" + (none ? " none" : "") + "\">" + esc(line || [none ? "Add an action" : "", came].filter(Boolean).join(". ")) + "</span></span></button></li>";
  }
  const words = enWords(e);
  return "<li class=\"tl-it\"><div class=\"tl-card en-c" + shut + "\">" + btn("en-top", "tl-open", "aria-haspopup=\"dialog\"") + "<span class=\"sr\">Open " + who + "’s page. </span>" +
    eqFace(e, box, words ? " <span class=\"tl-d en-w" + (e.again ? " again" : "") + "\">" + etSvg("clock", "tl-i", 14) + "<span>" + words + "</span></span>" : "") + "</button>" + labHtml(e, at) + actHtml(e, at) + "</div></li>";
}
const enBody = () => { const body = $("#tl-body"); if (body) body.innerHTML = tlBody(); };
/** Scrolls just enough to show el, clear of the toolbar, a message or a phone's keyboard, and never past its own top. */
function enInView(el) {
  if (!el) return;
  const page = dlg.contains(el), v = visualViewport, r = el.getBoundingClientRect(), d = page && dlg.getBoundingClientRect(), keys = !!v && v.height < innerHeight - 120;
  const said = $("#toast.on"), low = Math.min(said && !page && !keys ? said.offsetTop : Infinity, v ? v.offsetTop + v.height : innerHeight, page ? d.bottom : Infinity) - (page || keys || !phone() ? 12 : 100), high = page ? d.top + 12 : phone() ? 72 : 12;
  const by = Math.min(r.bottom - low, r.top - high);
  if (by > 0) (page ? dlg : window).scrollBy({ top: by, behavior: lessMotion() ? "auto" : "smooth" });
}
/** What waited for a line being typed in: the list, and the page it was on. A moment later, so a tap that ended the typing isn't lost. */
function enSoon() {
  clearTimeout(enTimer);
  enTimer = setTimeout(() => {
    if (actAt) return;
    if (enStale) { enStale = false; steady(refresh); }
    if (laStale && !laSide && dlg.open && sheetKind === "client") { laStale = false; keepFocus(() => openSheet(sheetFor, true)); }
  }, 350);
}
/** The list is drawn from new (its tab was opened): nothing is typed in or open on it. */
function enLeft() { actDone(); if (lab.at[0] === "c") lab = LAB_OFF; enGrown = 0; enStale = false; }

/* ---------- the action line ---------- */
const act = {};                             /* each enquiry's line while it is typed in or not saved yet, by "row name" (cnKey) */
let actAt = "", actIt = null;               /* where one is being typed in: "c5" on row 5's card, "p5" on its page; and its state */
const actStore = key => "wmhb2.action" + (DEMO ? ".demo " : " ") + key;
/** As typed_ in Code.gs: one line, nothing blank at its ends, 140 characters at most. */
const actClean = v => String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, ACT_MOST);
/**
 * text = what the box holds (null once it is all saved and she has tapped away, so the line follows the tracker again), start = the
 * words the line had when she tapped in, was = the words as this page last read or saved them, mine = words sent with no answer.
 */
function actOf(q) {
  const key = cnKey(q); if (act[key]) return act[key];
  const s = act[key] = { key, row: q.row, name: txt(q.name), text: null, start: "", was: "", mine: [], timer: 0, out: false, again: false, line: null, other: "" };
  try { const kept = JSON.parse(localStorage.getItem(actStore(key)) || "null"); if (kept && typeof kept.text === "string") { Object.assign(s, { text: kept.text, start: String(kept.start), was: String(kept.was), mine: kept.mine.map(String) }); actSoon(s, 0); } } catch (e) {}
  return s;
}
/** The line as it stands on this phone: typed here and not saved yet, or the tracker's. */
const actText = q => { if (!("action" in q)) return ""; const s = actOf(q); return s.text != null ? s.text : txt(q.action); };
/** What the yellow count and Today go by: "again" (opened again, not dealt with), "none" (open, with no action), or "". */
const eqTodo = q => eqKind(q) !== "open" || !("action" in q) ? "" : eqAgain(q) ? "again" : actClean(actText(q)) ? "" : "none";
const actDirty = s => s.text != null && (actClean(s.text) !== s.was || s.mine.length > 0);
function actKeep(s) { try { if (actDirty(s)) localStorage.setItem(actStore(s.key), JSON.stringify({ text: s.text, start: s.start, was: s.was, mine: s.mine })); else localStorage.removeItem(actStore(s.key)); } catch (e) {} }
function actSoon(s, wait) { clearTimeout(s.timer); s.timer = setTimeout(() => actSave(s), wait); }
/** Saved, or why not yet. */
const actLine = s => !s.line ? "" : s.line.ok ? etSvg("check", "act-ck", 15) + "Saved" : esc(s.line.words);
const actHtml = (e, at) => !("action" in e.q) ? "" : "<div class=\"act\" data-act=\"" + at + "\">" + actIn(e.q, at) + "</div><div class=\"dt-w\" data-slot=\"dates " + at + "\">" + slotIn("dates", at) + "</div>";
function actIn(q, at) {
  const s = actOf(q), who = esc(enName(q)), pen = etSvg("pen", "act-i", 15), text = esc(actClean(actText(q)));
  return (actAt === at ? "<label class=\"act-e\">" + pen + "<textarea id=\"act-box\" data-fid=\"act-box\" rows=\"1\" maxlength=\"" + ACT_MOST + "\" enterkeyhint=\"done\" autocapitalize=\"sentences\" aria-label=\"Action for " + who + "\" placeholder=\"What did they say? What’s next?\">" + esc(s.text) + "</textarea></label>"
    : "<button type=\"button\" class=\"act-b" + (text ? "" : eqKind(q) === "closed" ? " shut" : " none") + "\" data-do=\"act-open\" data-at=\"" + at + "\" data-fid=\"act-" + at + "\" aria-label=\"" + (text ? "Change the action for " + who + ": " + text : "Add an action for " + who) + "\">" + pen + "<span>" + (text || "Add an action") + "</span></button>") +
    "<p class=\"act-s" + (s.line ? s.line.ok ? " ok" : " not" : "") + "\" role=\"status\">" + actLine(s) + "</p>";
}
/** The line drawn again wherever it shows; the box she is typing in is left alone, but for its Saved. */
function actDraw(s) {
  const q = enquiryAt(s.row); if (!q) return;
  $$("[data-act=c" + s.row + "],[data-act=p" + s.row + "]").forEach(el => {
    if (el.dataset.act !== actAt) { const on = el.contains(document.activeElement); el.innerHTML = actIn(q, el.dataset.act); if (on) focusQuietly($("button", el)); return; }
    const said = $(".act-s", el); said.className = "act-s" + (s.line ? s.line.ok ? " ok" : " not" : ""); said.innerHTML = actLine(s);
  });
  $$(".act-s.ok").forEach(said => said.classList.toggle("in", actRoom(said.parentNode)));
}
/** Is there room for Saved at the end of the line? Not beside two lines of words, or one that runs under it: it sits on the edge then. */
function actRoom(el) {
  const box = $("textarea", el);
  if (box) { box.style.paddingRight = "64px"; const one = box.scrollHeight < 30; box.style.paddingRight = ""; return one; }
  const words = $(".act-b span", el), r = document.createRange(); r.selectNodeContents(words);
  return words.offsetHeight < 30 && r.getBoundingClientRect().right + 64 < words.getBoundingClientRect().right;
}
function actSay(s, line) {
  s.line = line; actDraw(s);
  if (line && line.ok) setTimeout(() => { if (s.line === line && actIt !== s) actSay(s, null); }, ACT_SAID);      /* on the line it goes after a moment; in the box it stays until the next letter */
}
async function actSave(s) {
  clearTimeout(s.timer); s.timer = 0;
  if (s.out) { s.again = true; return; }
  if (!actDirty(s)) { actKeep(s); if (s.line && !s.line.ok) actSay(s, null); return; }
  const text = actClean(s.text);
  if (text.charAt(0) === "=") { actKeep(s); actSay(s, { words: "An action can’t start with an equals sign (=). Take it out and it will save." }); return; }
  s.out = true; s.again = false; saving++;
  let res = null, x = null;
  try { res = await server("saveAction", { row: s.row, name: s.name, action: text, start: s.start, was: s.was, mine: s.mine }); } catch (e) { x = e; }
  s.out = false; saving--;
  if (x) {
    if (!x.told) { s.mine = s.mine.filter(m => m !== text).concat(text).slice(-5); actSoon(s, 10000); }      /* no answer: it may have landed all the same, so the next save says these words were hers */
    actKeep(s); actSay(s, { words: "Not saved yet. " + (x.told ? why(x) : "Trying again.") });
  } else {
    s.was = res.action; s.mine = []; actKeep(s);
    S.seen = ""; if (newest || answers) mixed = true;      /* as saveLatest: a read from before this landed would undo it, so the tracker is read again */
    const q = enquiryAt(s.row), here = q && txt(q.name) === s.name, again = here && eqAgain(q);
    if (here) {
      q.action = res.action; q.earlier = res.earlier; if (!(lanes["status" + s.row] || {}).busy) { q.status = res.status; q.closedUntil = res.closedUntil; }
      const was = $("#act-was", dlg); if (was && sheetFor === "q" + s.row) was.outerHTML = actEarlier(q);
    }
    if (res.other) s.other = "The other phone wrote: " + res.other + (/[.!?]$/.test(res.other) ? "" : ".") + " It’s kept under Notes.";
    actRest(s); actSay(s, { ok: true });
    if (here && again !== eqAgain(q)) steady(refresh); else keepCopy();      /* dealt with: Opened again goes, and the count */
  }
  if (s.again) actSave(s);
  settle();
}
/** She has tapped away: once it is all saved the line follows the tracker again, and she hears of what the other phone wrote. */
function actRest(s) {
  if (actIt === s) return;
  if (!s.out && !actDirty(s)) s.text = null;
  if (s.other) { toast(s.other); s.other = ""; }
}
/** The line becomes the box, in the tap itself (an iPhone only brings the keyboard up then), as high as the line was. */
function actOpen(at) {
  const q = enquiryAt(+at.slice(1)), el = $("[data-act=" + at + "]"); if (!q || !el) return;
  const s = actOf(q), high = $(".act-b", el).offsetHeight;
  if (s.text == null) { s.start = s.was = s.text = txt(q.action); s.mine = []; }
  if (s.line && s.line.ok) s.line = null;
  actAt = at; actIt = s; el.innerHTML = actIn(q, at);
  const box = $("#act-box"); box.parentNode.style.minHeight = high + "px"; box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length);
  actGrow(box); enInView(at[0] === "c" ? el.closest("li") : el);
}
function actGrow(box) { box.style.height = "auto"; box.style.height = box.scrollHeight + "px"; }
/** Tapped away, Enter, Escape, another tab, or the sheet closed: saved now, and the line is back. focus: for Enter and Escape. */
function actDone(focus) {
  const at = actAt, s = actIt; if (!at) return;
  actAt = ""; actIt = null;
  actSave(s); actRest(s); actDraw(s);
  if (s.line && s.line.ok) actSay(s, s.line);
  if (focus) focusQuietly($("[data-fid=act-" + at + "]"));
  const n = S.noAction + S.openAgain; build(S.data); if (n !== S.noAction + S.openAgain) { drawMenu(); drawBar(); }
  enSoon();
}
document.addEventListener("input", e => {
  const box = e.target, s = actIt; if (box.id !== "act-box" || !s) return;
  if (/[\r\n]/.test(box.value)) box.value = box.value.replace(/\s*[\r\n]+\s*/g, " ");
  s.text = box.value; if (s.line && s.line.ok) actSay(s, null);
  actKeep(s); actGrow(box); actSoon(s, ACT_SOON);
});
/* the keyboard's own Done, or Tab: a moment later, so a tap on something else does its own part first (the click below) */
document.addEventListener("focusout", e => { if (e.target.id === "act-box" && actIt) { if (actIt.timer) actSave(actIt); setTimeout(() => { if (actAt && (document.activeElement || {}).id !== "act-box") actDone(); }, 250); } });
const actNow = () => Object.values(act).forEach(s => { if (s.timer) actSave(s); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") actNow(); });
addEventListener("pagehide", actNow);
if (window.visualViewport) visualViewport.addEventListener("resize", () => { if (actAt) enInView($("[data-act=" + actAt + "]")); });
/** Under the Notes box: the words the line had before, newest first, as the tracker keeps them ("22 Dec: Call again, no answer"). */
const actEarlier = q => "<div id=\"act-was\">" + (txt(q.earlier) ? "<h3 class=\"act-h\">Earlier actions</h3><ul class=\"act-l\">" + txt(q.earlier).split("\n").map(l => "<li>" + esc(l) + "</li>").join("") + "</ul>" : "") + "</div>";

/* ---------- the label, and Closed until ---------- */
const LAB_OFF = { at: "", part: "", cal: "", was: null };
let lab = LAB_OFF;                          /* what is open: at as actAt, part "menu" or "dates", cal = the calendar's month ("2027-03"), was = the label Undo puts back */
function labHtml(e, at) {
  const page = at[0] === "p", word = EQ_PILL[e.kind], live = eqLive(e) && "action" in e.q;
  const pill = "<span class=\"" + (page ? "eq-pill\" data-s=\"" + e.kind + "\"><i aria-hidden=\"true\"></i>" : "en-p\">") + word + (live ? etSvg("down", "lb-c", 15) : "") + "</span>";
  return "<div class=\"lb" + (page ? " page" : "") + "\">" + (live ? "<button type=\"button\" class=\"lb-b\" data-do=\"lab-open\" data-at=\"" + at + "\" data-fid=\"lab-" + at + "\" aria-haspopup=\"menu\" aria-expanded=\"" + (lab.at === at && lab.part === "menu") + "\" aria-label=\"" +
    esc(enName(e.q)) + (bookWho(e.q) === "them" ? " are " : " is ") + word.toLowerCase() + ". Change it\">" + pill + "</button><div data-slot=\"menu " + at + "\">" + slotIn("menu", at) + "</div>" : pill) + "</div>";
}
/** What a card or the page has open: its menu, its dates, or nothing. */
function slotIn(part, at) {
  const q = lab.at === at && lab.part === part && enquiryAt(+at.slice(1)); if (!q) return "";
  if (part === "dates") return datesIn(q, at);
  return "<div class=\"lb-m\" role=\"menu\" aria-label=\"Open or closed\">" + [["Open", "Still talking to them", "open"], ["Closed", "They’ll decide later", "closed"]].map(([v, say, kind]) =>
    "<button type=\"button\" role=\"menuitemradio\" aria-checked=\"" + (eqKind(q) === kind) + "\" data-do=\"lab-pick\" data-at=\"" + at + "\" data-v=\"" + v + "\" data-fid=\"lab-" + kind + "\" tabindex=\"-1\"><span>" + v + "<small>" + say + "</small></span>" + PICK_TICK + "</button>").join("") + "</div>";
}
/** n months from today: the same day, or the last day of a shorter month. */
function inMonths(n) {
  const p = dParts(todayIso()), k = p.y * 12 + p.m + n, y = Math.floor(k / 12), m = k - y * 12;
  return isoOf(y, m, Math.min(p.d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()));
}
/** Closed until: how long, a day off the calendar, or not sure. A day on or after their event, today and days gone are greyed out. */
function datesIn(q, at) {
  const e = { day: parseLoose(q.date), month: eqMonth(q.date) }, event = enEvent(e), until = eqKind(q) === "closed" ? isoDay(q.closedUntil) : "", first = addDays(todayIso(), 1), late = iso => !!event && iso >= event;
  const btn = (tap, v, words, on, off, more) => "<button type=\"button\" class=\"dt-b\" data-do=\"" + tap + "\" data-at=\"" + at + "\" data-v=\"" + v + "\" data-fid=\"dt-" + (more || v || "none") + "\" " + on + (off ? " disabled" : "") + ">" + words + "</button>";
  const spans = [[1, "1 month"], [3, "3 months"], [6, "6 months"], [12, "1 year"]].map(([n, w]) => [inMonths(n), w]), own = !!until && !spans.some(x => x[0] === until), pressed = on => "aria-pressed=\"" + on + "\"";
  return "<div class=\"dt-s\" role=\"group\" aria-labelledby=\"dt-h\"><p class=\"dt-h\"><span id=\"dt-h\">Closed until</span>" + (event ? "<span>Event " + (e.day ? dayMon(e.day) : dParts(e.month).mo) + " " + event.slice(0, 4) + "</span>" : "") + "</p>" +
    "<div class=\"dt-4\">" + spans.map(([iso, w]) => btn("lab-until", iso, w + "<span class=\"sr\">, " + fmt(iso) + yearAway(iso) + "</span>", pressed(iso === until), late(iso))).join("") + "</div>" +
    "<div class=\"dt-2\">" + btn("lab-cal", lab.cal ? "" : (until || first).slice(0, 7), own ? fmt(until) + yearAway(until) + "<span class=\"sr\">. Pick another date</span>" : "Pick a date", "aria-expanded=\"" + !!lab.cal + "\"" + (own || lab.cal ? " data-on" : ""), late(first), "pick") +
      btn("lab-until", "", "Not sure yet", pressed(false)) + "</div>" + (lab.cal ? calIn(at, first, until, late, event) : "") + "</div>";
}
function calIn(at, first, until, late, event) {
  const y = +lab.cal.slice(0, 4), m = +lab.cal.slice(5) - 1, one = isoOf(y, m, 1), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), before = addDays(one, -1).slice(0, 7), after = addDays(one, days).slice(0, 7);
  const monthOf = ym => MONTHS[+ym.slice(5) - 1] + " " + ym.slice(0, 4), lead = (new Date(ms(one)).getUTCDay() + 6) % 7;      /* Monday first */
  const turn = (v, icon, say, off) => "<button type=\"button\" data-do=\"lab-cal\" data-at=\"" + at + "\" data-v=\"" + v + "\" data-fid=\"dt-" + icon + "\" aria-label=\"" + say + "\"" + (off ? " disabled" : "") + ">" + etSvg(icon, "dt-t", 18) + "</button>";
  return "<div class=\"dt-c\"><div class=\"dt-m\">" + turn(before, "left", "Month before, " + monthOf(before), before < first.slice(0, 7)) + "<b>" + monthOf(lab.cal) + "</b>" + turn(after, "right", "Month after, " + monthOf(after), late(after + "-01")) + "</div>" +
    "<div class=\"dt-g\">" + ["M", "T", "W", "T", "F", "S", "S"].map(d => "<span aria-hidden=\"true\">" + d + "</span>").join("") + (lead ? "<i style=\"grid-column:span " + lead + "\"></i>" : "") +
    Array.from({ length: days }, (_, i) => addDays(one, i)).map((iso, i) => "<button type=\"button\" data-do=\"lab-until\" data-at=\"" + at + "\" data-v=\"" + iso + "\" data-fid=\"dt-" + iso + "\" aria-label=\"" + fmt(iso) + " " + y + "\" aria-pressed=\"" + (iso === until) + "\"" + (iso < first || late(iso) ? " disabled" : "") + ">" + (i + 1) + "</button>").join("") + "</div></div>";
}
/** Draws only what is open (the menu, the dates), so nothing else on the screen is touched. */
function slotDraw() {
  $$("[data-slot]").forEach(el => { const [part, at] = el.dataset.slot.split(" "); el.innerHTML = slotIn(part, at); });
  $$("[data-do=lab-open]").forEach(b => b.setAttribute("aria-expanded", lab.at === b.dataset.at && lab.part === "menu"));
}
const labBtn = at => $("[data-fid=lab-" + at + "]");
const labShut = () => { if (lab.at) { lab = LAB_OFF; slotDraw(); } };
function labShow(at, part, was) {
  lab = { at, part, cal: "", was }; slotDraw();
  const box = part === "menu" ? $(".lb-m") : $(".dt-s"); if (!box) return;
  if (!lessMotion()) box.animate([{ opacity: 0, transform: "translateY(-4px)" + (part === "menu" ? " scale(.97)" : "") }, { opacity: 1, transform: "none" }], { duration: 160, easing: "cubic-bezier(.23,1,.32,1)" });
  focusQuietly($(part === "menu" ? "[aria-checked=true]" : "button:not([disabled])", box));
  enInView(part === "menu" ? box : at[0] === "c" ? box.closest("li") : box);
}
/** What the label's change says, with Undo: in the toast on the list, in the page's own said row on the page. */
function labSay(at, words, was) {
  if (at[0] === "p") laSay("q" + at.slice(1), words, { status: was.status, until: was.until }, "status");
  else toast(words, () => laPutBack(+at.slice(1), was), "lab-" + at);
}
function labSaid(at) {
  if (at[0] === "p") { laFocusSaid(); laInView(".et-said"); return; }
  const btn = labBtn(at), up = btn ? btn.closest("li").getBoundingClientRect().top - (phone() ? 72 : 12) : 0;
  if (!keyed) focusQuietly(btn);
  if (up < 0) scrollBy({ top: up, behavior: lessMotion() ? "auto" : "smooth" });      /* the dates folded away and left its card above the screen */
}
Object.assign(TAPS, {
  "en-details": el => {
    enDetails = !enDetails; keepVal("wmhb2.details", enDetails ? "on" : "off"); enGrown = 0;
    $$("[data-do=en-details]").forEach(b => b.setAttribute("aria-checked", enDetails));      /* the switch itself stays, so its knob slides */
    steady(enBody);
  },
  "en-grow": el => {
    const row = +el.dataset.row; enGrown = row;
    steady(enBody, el); focusQuietly($("[data-fid=tl-" + row + "]")); enInView($("[data-fid=tl-" + row + "]").closest("li"));
  },
  "act-open": el => actOpen(el.dataset.at),
  "lab-open": el => {
    const at = el.dataset.at, q = enquiryAt(+at.slice(1)); if (!q) return;
    if (lab.at === at && lab.part === "menu") { labShut(); return; }
    const was = laBefore(q); if (eqAgain(q)) laStatus(q.row, "Open");      /* opened again: a tap on its label deals with it */
    labShow(at, "menu", was);
  },
  "lab-pick": el => {
    const at = el.dataset.at, q = enquiryAt(+at.slice(1)), was = lab.was; if (!q || !was) return;
    const shut = eqKind(q) === "closed", v = el.dataset.v;
    if (v === "Closed") { if (!shut) { lab = LAB_OFF; laStatus(q.row, "Closed"); } labShow(at, "dates", was); return; }
    labShut();
    if (shut) { labSay(at, whoIs(q, "open again"), was); laStatus(q.row, "Open"); labSaid(at); } else focusQuietly(labBtn(at));
  },
  "lab-cal": el => {
    lab.cal = el.dataset.v; keepFocus(slotDraw);
    if (!$(".dt-s :focus")) focusQuietly($(".dt-m button:not([disabled])"));      /* the arrow just used has gone grey */
    const box = $(".dt-s"); if (box) enInView(box);
  },
  "lab-until": el => {
    const at = el.dataset.at, q = enquiryAt(+at.slice(1)), was = lab.was, v = el.dataset.v; if (!q || !was) return;
    labShut();
    labSay(at, whoIs(q, v ? "closed until " + fmt(v) + yearAway(v) : "closed, no date"), was);
    laStatus(q.row, "Closed", false, null, v); labSaid(at);
  }
});
/* A tap anywhere else finishes the line, and folds the menu or the dates away (the action line beside the dates may still be typed
   in). First of all, so what was tapped then does its own part. */
document.addEventListener("click", e => {
  const on = sel => !!(e.target.closest && e.target.closest(sel)), at = lab.at;
  if (actAt && !on("[data-act=" + actAt + "]")) actDone();
  if (at && !on("[data-fid=lab-" + at + "],[data-slot$=\"" + at + "\"]" + (lab.part === "dates" ? ",[data-act=" + at + "]" : ""))) labShut();
}, true);
document.addEventListener("keydown", e => {
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (actAt && e.target.id === "act-box") { if ((e.key === "Enter" || e.key === "Escape") && !e.isComposing) { stop(); actDone(true); } return; }
  if (!lab.at) return;
  const btn = labBtn(lab.at), opts = $$(".lb-m button"), i = opts.indexOf(document.activeElement);
  if (e.key === "Escape") { stop(); labShut(); focusQuietly(btn); }
  else if (lab.part === "menu" && (e.key === "ArrowDown" || e.key === "ArrowUp")) { stop(); opts[i < 0 ? 0 : 1 - i].focus(); }
  else if (lab.part === "menu" && e.key === "Tab") { labShut(); if (btn) btn.focus(); }
}, true);
/* on the page, the back gesture and Escape finish the line or fold what is open first, not the sheet */
document.addEventListener("cancel", e => { if (e.target === dlg && (actAt[0] === "p" || lab.at[0] === "p")) { e.preventDefault(); e.stopPropagation(); actDone(); labShut(); } }, true);
dlg.addEventListener("close", () => { if (actAt[0] === "p") actDone(); if (lab.at[0] === "p") lab = LAB_OFF; });
