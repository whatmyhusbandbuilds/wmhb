"use strict";
/* wmhb app: getting around on the phone (version 27, Aadil's picks). The glass toolbar along the bottom with its lens, the
   More sheet (three lines, top right), finding a client, and pulling the page down to read the tracker again. The laptop keeps its side menu, its
   month arrows and its Refresh button, so none of this shows there. */

/* ---------- the toolbar ----------
   Four sections since version 70 (Calendar, Enquiries, Money, Prices; the Dashboard went into Money; three in version 32), icons only: an outline when off, filled when on (the paths
   from Aadil's reference). Screen and Board, the two sides of the old Designs, moved into More. A screen opened from More
   lights none of them. */
const TB_ICONS = {
  clients: ["<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15\" rx=\"2\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/>",
    "<path d=\"M3.5 9.1V7a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2.1zM3.5 10.9h17V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z\"/><path d=\"M8 3v3.2M16 3v3.2\" fill=\"none\" stroke-width=\"1.9\"/>"],
  money: [DOLLAR, DOLLAR.replace("stroke-width=\"2.3\"", "fill=\"none\" stroke-width=\"3\"")],
  enquiries: [ICON.enquiries, ICON.enquiries],                /* version 44: a speech bubble, filled when on (svg.f fills it) */
  screen: [QUICK_ICON.screen,                                /* a plain screen and stand, nothing inside (version 27) */
    "<path d=\"M4.5 4.5h15a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z\"/><path d=\"M9 20.5h6M12 17.3v3.2\" fill=\"none\" stroke-width=\"1.9\"/>"],
  board: ["<rect x=\"6\" y=\"2.5\" width=\"12\" height=\"19\" rx=\"2\"/><rect x=\"8.6\" y=\"8.2\" width=\"6.8\" height=\"5.2\" rx=\".9\"/><path d=\"M9.2 5.3h5.6M9.2 16.4h5.6M10.4 18.7h3.2\"/>",
    "<path d=\"M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM9.4 8.2h5.2a.8.8 0 0 1 .8.8v3.6a.8.8 0 0 1-.8.8H9.4a.8.8 0 0 1-.8-.8V9a.8.8 0 0 1 .8-.8zM9.2 4.7h5.6v1.2H9.2zM9.2 15.8h5.6V17H9.2z\"/>"],
  prices: ["<path d=\"M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7z\"/><circle cx=\"8\" cy=\"9\" r=\"1.4\"/>",
    "<path d=\"M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7zM8 7.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z\"/>"]
};
const SECTIONS = [["clients", "Calendar"], ["enquiries", "Enquiries"], ["money", "Money"], ["prices", "Prices"]];      /* version 44: Enquiries second */
/** The section that is on; none on a screen from More (Screen and Board too, since version 32). */
const sectionNow = () => SECTIONS.some(s => s[0] === S.tab) ? S.tab : "";
let lensAt = -1;                          /* the section the lens is under (its place), or -1 while it is faded out */
/** Brings the toolbar up to date: which section is on, the counts, and the lens, which slides to the section that is on. */
function drawBar() {
  const bar = $("#tbar"); if (!bar) return;
  if (!bar.firstChild) bar.innerHTML = "<i class=\"lens off\" aria-hidden=\"true\"><i></i></i>" + SECTIONS.map(s => "<button type=\"button\" data-do=\"section\" data-sec=\"" + s[0] + "\" data-fid=\"tb-" + s[0] + "\">" +
    "<svg class=\"o\" aria-hidden=\"true\" viewBox=\"0 0 24 24\">" + TB_ICONS[s[0]][0] + "</svg><svg class=\"f\" aria-hidden=\"true\" viewBox=\"0 0 24 24\">" + TB_ICONS[s[0]][1] + "</svg><b aria-hidden=\"true\" hidden></b></button>").join("");
  const sec = sectionNow(), at = SECTIONS.findIndex(s => s[0] === sec), lens = $(".lens", bar);
  SECTIONS.forEach((s, k) => {
    const btn = $("[data-sec=" + s[0] + "]", bar), on = k === at, n = s[0] === "enquiries" ? S.noAction + S.openAgain : 0, pill = $("b", btn);      /* version 64: Money has no count (To chase moved to Enquiries > Waiting on deposit; the count stays enquiries only) */
    btn.classList.toggle("on", on);
    if (on) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    pill.hidden = !n; pill.textContent = n ? String(n) : "";
    btn.setAttribute("aria-label", s[1] + (n ? ", " + enquiryWords() : ""));      /* "Enquiries, 2 with no action and 1 opened again" */      /* the spoken label keeps the words */
  });
  if (at < 0) { lens.classList.add("off"); lensAt = -1; return; }          /* a screen from More: no section is on */
  if (lensAt < 0) {                                                        /* back from one: it shows where it belongs, without a slide */
    lens.classList.remove("go"); lens.style.transition = "none"; lens.style.transform = "translateX(" + at * 100 + "%)";
    void lens.offsetWidth; lens.style.transition = ""; lens.classList.remove("off"); lensAt = at; return;
  }
  if (at === lensAt) return;
  /* it slides, never jumps: a little longer for a longer trip, stretching slightly on the way. Moved by its transform only,
     so a second tap while it slides carries on from where it is (the transition starts from where it has got to). */
  lens.style.setProperty("--slide", (300 + 45 * Math.abs(at - lensAt)) + "ms");
  lens.classList.remove("go"); void lens.offsetWidth; lens.classList.add("go");
  lens.style.transform = "translateX(" + at * 100 + "%)"; lensAt = at;
}
/* ---------- the toolbar shrinks a little as the page scrolls down (version 70) ----------
   Down more than 24 px: 86% of its size (app.css, .tbar.small). Up more than 12 px, near the top or on another page: full
   size. A wobble or the iPhone's bounce at either end doesn't flip it, and neither does a sheet or a page that got shorter. */
let tbAt = null, tbRun = 0;                /* where the page last was (null: just opened), and how far it has gone one way */
function barFull() { $("#tbar").classList.remove("small"); tbAt = null; tbRun = 0; }
addEventListener("scroll", () => {
  const root = document.documentElement; if (root.classList.contains("held")) return;                 /* a sheet is open: the page isn't really moving */
  const end = root.scrollHeight - innerHeight, y = Math.min(Math.max(0, scrollY), end), d = tbAt === null ? 0 : y - Math.min(tbAt, end); tbAt = y;
  if (d) tbRun = d > 0 === tbRun > 0 ? tbRun + d : d; else return;
  if (y < 40 || tbRun < -12) $("#tbar").classList.remove("small"); else if (tbRun > 24) $("#tbar").classList.add("small");
}, { passive: true });

/** A screen's first page: its own pages (Designs' client, a big price card) are one level in. */
const atFirstPage = tab => tab === "designs" ? !S.dz.row : tab === "prices" ? !(S.pc && S.pc.open >= 0) : tab === "money" ? S.mo.at === "home" : true;
function goSection(sec) {
  const tab = sec === "screen" || sec === "board" ? "designs" : sec, same = sec === sectionNow();
  closeSwiped();
  if (same && atFirstPage(tab)) { scrollTo({ top: 0, behavior: lessMotion() ? "auto" : "smooth" }); return; }      /* the section that is on: back to its top */
  const screen = SCREENS[tab];
  if (screen && screen.reset) screen.reset();                              /* as the menu did: a section opens on its first page */
  S.backTo = null;
  if (tab === "designs") { if (typeof dzWheelOff === "function") dzWheelOff(); S.dz.side = sec; }
  go(tab);
}

/* ---------- the glass darkens while something bright is under it ----------
   Aadil's clear glass (36% tint) is the look. Over the gold folders its icons would read at 1.7:1, so while anything marked
   bright here passes under the bar's strip the tint eases to 70% (app.css, .tbar.dim), then back once it has gone. */
const BRIGHT = ".fold, .pcard, .pcbig, .k-gold, .wcard, .ocard, .obig, .oscr, .dph, .pvimg";
let brightIO = null, brightOn = new Set(), brightTimer = 0;
function brightWatch() {
  const bar = $("#tbar"); if (!bar) return;
  if (brightIO) { brightIO.disconnect(); brightIO = null; } brightOn.clear();
  if (!phone() || typeof IntersectionObserver !== "function") { bar.classList.remove("dim"); return; }
  const top = Math.max(0, bar.offsetTop), below = Math.max(0, innerHeight - bar.offsetTop - bar.offsetHeight);      /* its place at full size, even while it is small */
  brightIO = new IntersectionObserver(seen => {
    seen.forEach(e => { if (e.isIntersecting) brightOn.add(e.target); else brightOn.delete(e.target); });
    bar.classList.toggle("dim", brightOn.size > 0);
  }, { rootMargin: "-" + top + "px 0px -" + below + "px 0px" });                        /* only the strip the bar covers */
  const all = Array.from(document.querySelectorAll(BRIGHT)); all.forEach(el => brightIO.observe(el));
  if (!all.length) bar.classList.remove("dim");
}
/* watched again whenever a screen is drawn (what it watched may be gone), and when the window changes size */
const brightSoon = () => { clearTimeout(brightTimer); brightTimer = setTimeout(brightWatch, 30); };
{ const v = $("#view"); if (v && typeof MutationObserver === "function") new MutationObserver(brightSoon).observe(v, { childList: true, subtree: true }); }
addEventListener("resize", brightSoon);

/* ---------- More (three lines, top right): the screens that aren't in the toolbar ---------- */
/* Screen and Board (version 32): the two sides of the old Designs section, as they were in the toolbar. Inside a client's
   pages the Screen | Board switch goes between the two, as before. */
const MORE_ROWS = [["eventday", "Event day", "The checklist for each coming event"], ["videos", "Videos", "Each client’s folder in Drive"], ["screen", "Screen", "The old screen styles"], ["board", "Board", "The old board styles"], ["partners", "Partners", "Not built yet"], ["settings", "Settings", "Logins, signature, version"]];
const moreOn = tab => tab === "screen" || tab === "board" ? S.tab === "designs" && (S.dz.side === "board" ? "board" : "screen") === tab : S.tab === tab;
let moreChosen = false;
function openMore() {
  moreChosen = false;
  show("more", "<h2 id=\"dlg-title\" class=\"sr\">More</h2><div class=\"morelist\">" + MORE_ROWS.map(r => "<button type=\"button\" class=\"morerow\" data-do=\"more-go\" data-tab=\"" + r[0] + "\" data-fid=\"more-" + r[0] + "\"" + (moreOn(r[0]) ? " aria-current=\"page\"" : "") + ">" +
    "<svg aria-hidden=\"true\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\">" + (ICON[r[0]] || TB_ICONS[r[0]][0]) + "</svg><span>" + r[1] + "<small>" + r[2] + "</small></span></button>").join("") + "</div>" + (KEY ? "<div class=\"morephone\">" + phoneHtml("morerow", 24, "phone-note-m") + "</div>" : ""), "moresheet");
}
SHEETS.more = { closed() { if (!moreChosen) focusQuietly($(".bar.ph [data-do=more-open]")); moreChosen = false; } };      /* closed without choosing: focus back on More */

/* ---------- finding a client (phone) ----------
   A full screen of its own, above everything: the field with the keyboard up, Cancel, and every client. Before typing,
   the nearest coming event first, then those with no date, then past ones. Typing matches a name, an invoice number or a
   venue. A tap goes to the Calendar on that client's month and opens their card; no date, or cancelled: their sheet. */
const findDlg = () => $("#find");
const findOpen = () => { const d = findDlg(); return !!(d && d.open); };
const FIND_WORDS = { waiting: "Waiting on deposit", deposit: "Deposit in", booked: "Booked", done: "Done", enquiry: "Enquiry", cancelled: "Cancelled" };
/** Everyone to look through: every booking (cancelled ones too) and every open or closed enquiry. */
function findList() {
  const out = [], today = todayIso();
  for (const b of (S.data && S.data.bookings) || []) {
    const name = txt(b.client); if (!name) continue;
    const f = moneyOf(b);
    out.push({ id: "b" + b.row, name, date: f.date || "", when: f.date ? dayOf(f.date) : "No date yet", kind: f.cancelled ? "cancelled" : f.stage, type: txt(b.type), inv: txt(b.invoice), venue: [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", ") });
  }
  for (const i of S.items) if (!i.booking) out.push({ id: i.id, name: i.name, date: i.date || "", when: i.date ? dayOf(i.date) : i.dateText || "No date yet", kind: "enquiry", shut: i.shut && i.status, type: i.type, inv: "", venue: i.venue });
  const rank = x => !x.date ? 1 : x.date >= today ? 0 : 2;
  return out.sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) : (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) || a.name.localeCompare(b.name));
}
function openFind() {
  const d = findDlg(); if (!d || d.open || !S.data) return;
  closeSwiped();
  d.innerHTML = "<div class=\"sx-top\"><label class=\"sx-box\">" + FIND_ICON + "<input id=\"sxq\" type=\"search\" placeholder=\"Find a client\" aria-label=\"Find a client\" autocomplete=\"off\" autocapitalize=\"off\" autocorrect=\"off\" spellcheck=\"false\" enterkeyhint=\"search\"></label>" +
    "<button type=\"button\" class=\"sx-cancel\" data-do=\"find-close\" data-fid=\"find-close\">Cancel</button></div><h3 class=\"sx-count\" id=\"sxcount\" aria-live=\"polite\"></h3><div class=\"sx-res\" id=\"sxres\"></div>";
  /* version 52: it rises a little as it fades in, and sinks back as it fades out; opened again while it is still going, it
     carries on from where that had got to */
  const was = copyCatch(findCopy); findCopy = null;
  lockPage(); d.showModal();
  if (was) was.g.remove();
  const at = was ? { y: Math.max(0, was.top - d.getBoundingClientRect().top), o: was.o } : { y: 24, o: 0 };
  d.animate(lessMotion() ? [{ opacity: was ? at.o : 0 }, { opacity: 1 }] : [{ transform: "translateY(" + at.y + "px)", opacity: at.o }, { transform: "translateY(0)", opacity: 1 }], { duration: lessMotion() ? MOVE.fade : 280, easing: MOVE.ease });
  $("#sxq", d).focus();                     /* straight away, in the tap itself, or an iPhone won't bring the keyboard up */
  $("#sxq", d).addEventListener("input", drawFind);
  drawFind();
}
function drawFind() {
  const d = findDlg(), q = ($("#sxq", d).value || "").trim().toLowerCase(), all = findList();
  const hits = q ? all.filter(x => x.name.toLowerCase().includes(q) || x.inv.toLowerCase().includes(q) || x.venue.toLowerCase().includes(q)) : all;
  $("#sxcount", d).textContent = q ? hits.length + (hits.length === 1 ? " client" : " clients") : "Everyone";
  $("#sxres", d).innerHTML = hits.map(x => {
    const at = q ? x.name.toLowerCase().indexOf(q) : -1;
    const name = at < 0 ? esc(x.name) : esc(x.name.slice(0, at)) + "<mark>" + esc(x.name.slice(at, at + q.length)) + "</mark>" + esc(x.name.slice(at + q.length));
    return "<button type=\"button\" class=\"sx-row\" data-do=\"find-pick\" data-id=\"" + x.id + "\" data-fid=\"fr-" + x.id + "\"><i class=\"sx-dot k-" + x.kind + (x.shut ? " shut" : "") + "\" aria-hidden=\"true\"></i>" +
      "<span class=\"sx-t\"><span class=\"sx-n\">" + name + "</span><span class=\"sx-s\">" + esc([x.type, x.when].filter(Boolean).join(", ") + (x.inv ? " · " + x.inv : "")) + "</span></span><span class=\"sx-st\">" + (x.shut || FIND_WORDS[x.kind]) + "</span></button>";
  }).join("") || "<p class=\"sx-none\">No client by that name.</p>";
}
/** Closes the search. quiet = something else takes focus (a client was picked, or the laptop took over). */
function closeFind(quiet) {
  const d = findDlg(); if (!d || !d.open) return;
  findQuiet = !!quiet; findLeave(); d.close();
}
let findQuiet = false, findCopy = null;
/** A copy of search, in its place, sinks and fades while search itself closes at once (app.js: dialogCopy). */
function findLeave() {
  const d = findDlg(); if (!d || !d.open) return;
  if (findCopy) { const c = copyCatch(findCopy); if (c) c.g.remove(); }
  findCopy = dialogCopy(d, "sink", "#0E0E0F", 52, 0);
}
function findPick(id) {
  const it = findList().find(x => x.id === id); closeFind(true); if (!it) return;
  if (S.tab === "enquiries") { openSheet(it.id, false, "", it.id[0] === "b" ? "steps" : ""); return; }      /* version 65: their page, over the Enquiries tab (version 67: a cancelled one's too) */
  if (S.tab !== "clients") { S.backTo = null; go("clients"); }
  if (it.date && it.kind !== "cancelled") {                                /* to their month, and their card opens */
    const p = dParts(it.date), item = itemOf(it.id);
    closeMonth(true);
    S.ym = [p.y, p.m]; S.wst = null; drawCal(); drawList(); drawBar(); scrollTo(0, 0);      /* version 51: the key their month is under, that month picked */
    /* the phone: out of their row in the list, or out of their month's tile when the row is below the toolbar (version 60: the
       list holds the whole month); the laptop: their day */
    const row = $("#wpanel .yrow[data-item=\"" + it.id + "\"]"), seen = row && row.getBoundingClientRect().bottom <= $("#tbar").offsetTop;
    const cell = phone() ? (seen ? row : $("#wtiles .wmt[aria-pressed=true]")) : $$("#grid [data-iso]").find(c => c.dataset.iso === it.date);
    if (cell && item) { openDayCard(cell, item, keyed); return; }
  }
  openSheet(it.id);                                                        /* no date yet, or cancelled: their sheet */
}

/* ---------- pull down to refresh ----------
   On any screen, scrolled to the top: pulling down drags the page with the finger, 1 to 1, and a ring follows in the gap,
   its arc filling. It only arms once the ring reaches the middle of the screen, so an ordinary scroll can't set it off
   (Aadil wants it long): before that, letting go springs back. Armed, it turns gold, the arrow flips and it buzzes once
   where the phone can; letting go holds the page 122 px down, the ring spins while it reads exactly as Refresh did, then a
   green tick and "Up to date" for 0.7 s. If the read fails it shows Refresh's message and closes. */
const PULL = { state: "idle", down: false, lock: null, sx: 0, sy: 0, buzzed: false, timer: 0 };
const RING = 125.7, HOLD = 122;
const barHeight = () => { const b = $(".bar.ph"); return b ? b.getBoundingClientRect().height : 76; };
/** How far to pull: until the ring is in the middle of the screen (about 380 px on a 390 × 844 phone). */
const pullNeed = () => Math.round(innerHeight / 2 - barHeight() + 34);
const pullCanStart = () => phone() && !!S.data && PULL.state === "idle" && !busy && scrollY <= 0 && !dlg.open && !findOpen() &&
  !(typeof fc !== "undefined" && fc) && !(typeof cube !== "undefined" && cube) && !$("#holdm") && !$("#ymon") && !document.documentElement.classList.contains("held");      /* not with a sheet (More's too), the card, search or the day chooser open, while a month turns, or while a read runs */
function ptrPlace(p, anim) {
  const root = document.documentElement, ptr = $("#ptr"), ring = $(".pring", ptr), hint = $(".phint", ptr), gap = $(".pgap", ptr);
  clearTimeout(PULL.timer);
  root.classList.toggle("pullanim", !!anim); root.classList.add("pulling");
  const t = anim ? "transform 380ms cubic-bezier(.32,.72,0,1)" : "none";
  ring.style.transition = anim ? t + ",opacity 200ms ease" : "none"; hint.style.transition = ring.style.transition; gap.style.transition = anim ? "height 380ms cubic-bezier(.32,.72,0,1)" : "none";
  root.style.setProperty("--pull", p + "px"); gap.style.height = p + "px";
  ring.style.transform = "translateY(" + (p - 34) + "px)"; ring.style.opacity = Math.min(1, p / 50);
  hint.style.transform = "translateY(" + Math.max(8, p - 98) + "px)"; hint.style.opacity = p > 110 ? 1 : 0;
  if (!p) PULL.timer = setTimeout(() => { if (PULL.state === "idle") { root.classList.remove("pulling", "pullanim"); root.style.removeProperty("--pull"); } }, anim ? 400 : 0);      /* nothing left moved: the page is as it was */
}
function pullTo(dy) {
  const ptr = $("#ptr"), n = pullNeed(), p = Math.max(0, Math.min(dy, n + 46)), k = Math.min(1, p / n), ready = k >= 1;
  PULL.state = "pull"; ptrPlace(p, false);
  $(".pring .fg", ptr).style.strokeDashoffset = String(RING * (1 - k));
  ptr.classList.toggle("p-ready", ready); $(".phint", ptr).textContent = ready ? "Let go to refresh" : "Keep pulling";
  if (ready && !PULL.buzzed && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }      /* a buzz, where the phone has one */
  PULL.buzzed = ready;
}
function pullBack() {
  const ptr = $("#ptr");
  PULL.state = "idle"; ptrPlace(0, true);
  setTimeout(() => { if (PULL.state === "idle") { ptr.classList.remove("p-ready", "p-busy", "p-done"); $(".pring .fg", ptr).style.strokeDashoffset = String(RING); } }, 400);
}
async function pullLetGo(cancelled) {
  if (PULL.state !== "pull") return;
  const ptr = $("#ptr"), hint = $(".phint", ptr);
  if (cancelled || !ptr.classList.contains("p-ready")) { pullBack(); return; }         /* not far enough: it springs back and does nothing */
  PULL.state = "busy"; ptr.classList.remove("p-ready"); ptr.classList.add("p-busy"); hint.textContent = "Reading the tracker…";
  ptrPlace(HOLD, true); $(".pring", ptr).style.transform = "translateY(46px)"; hint.style.transform = "translateY(84px)"; hint.style.opacity = 1;
  let ok;
  if (saving) { load(true); ok = null; }                                   /* a change is still saving: it reads once that lands, and says so then */
  else ok = (await Promise.all([load(false, false, true), new Promise(r => setTimeout(r, 380))]))[0];      /* exactly what Refresh runs; a failure says so as Refresh did */
  if (ok) { ptr.classList.remove("p-busy"); ptr.classList.add("p-done"); hint.textContent = "Up to date"; await new Promise(r => setTimeout(r, 700)); }
  pullBack();
}
document.addEventListener("touchstart", e => {
  if (e.touches.length !== 1 || !pullCanStart() || e.target.closest("#tbar, .fcov, .holdwrap, .ymon, dialog")) { PULL.down = false; return; }
  PULL.down = true; PULL.lock = null; PULL.sx = e.touches[0].clientX; PULL.sy = e.touches[0].clientY; PULL.buzzed = false;
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!PULL.down) return;
  const t = e.touches[0], dx = t.clientX - PULL.sx, dy = t.clientY - PULL.sy;
  if (PULL.lock === null) {                                                /* only after 8 px, mostly downward: a sideways month swipe is left alone */
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    PULL.lock = dy > 0 && Math.abs(dy) > Math.abs(dx) && scrollY <= 0 ? "pull" : "no";
    if (PULL.lock === "no") { PULL.down = false; return; }
  }
  if (e.cancelable) e.preventDefault();                                    /* the page doesn't scroll, and the browser's own pull doesn't start */
  pullTo(dy - 8);
}, { passive: false });
document.addEventListener("touchend", () => { if (!PULL.down) return; PULL.down = false; pullLetGo(false); });
document.addEventListener("touchcancel", () => { if (!PULL.down) return; PULL.down = false; pullLetGo(true); });

/* ---------- taps ---------- */
Object.assign(TAPS, {
  "section": el => goSection(el.dataset.sec),
  "more-open": () => openMore(),
  "more-go": el => { moreChosen = true; hide(); const side = el.dataset.tab === "screen" || el.dataset.tab === "board" ? el.dataset.tab : "", tab = side ? "designs" : el.dataset.tab, screen = SCREENS[tab];
    if (screen && screen.reset) screen.reset(); S.backTo = null;
    if (side) { if (typeof dzWheelOff === "function") dzWheelOff(); S.dz.side = side; }        /* Screen or Board: the old Designs section on that side, as from the toolbar before version 32 */
    go(tab); const h = $("#view h1"); if (h && keyed) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); } },      /* a keyboard starts at the new screen's title */
  "find-open": () => openFind(),
  "find-close": () => closeFind(),
  "find-pick": el => findPick(el.dataset.id)
});
{
  const d = findDlg();
  /* Escape (or the back gesture): closed by closeFind, so it sinks away too */
  if (d) d.addEventListener("cancel", e => { if (e.cancelable) { e.preventDefault(); closeFind(); } else findLeave(); });
  if (d) d.addEventListener("close", () => {
    d.innerHTML = ""; unlockPage();
    if (!findQuiet) focusQuietly($(".bar.ph [data-do=find-open]"));       /* Cancel or Escape: focus back on the magnifier */
    findQuiet = false;
  });
}
