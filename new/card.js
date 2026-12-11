"use strict";
/* wmhb app: a booking's calendar day, flipped over into a card (version 23, Aadil's animation A and card layout 1, Glass).
   A tap on a booking's day (a click on a name on a laptop) turns that tile over sideways as it flies to the middle and grows
   into a card in the day's own colour: the date and a status chip (what is late, if anything), the bond's shield for a booked
   client, the name, the times, the event and package, where it is, and Board, Screen, Money and Details as four frosted
   squares. The calendar dims behind it and nothing else moves; the tile's own spot stays empty until the card flies back.
   A swipe down (1:1; past about 100 px, or a flick) or a tap outside flips it back into its day, Escape too; a smaller drag
   springs back. The card's pose is numbers tweened every frame, so a tap outside while it opens turns it round from wherever
   it is, with no jump. Transform only, with both faces' backs hidden. With Reduce Motion it fades and scales in instead.
   An enquiry's day flips the same way into a dark card (Contact, Book them, Details, Not going ahead), and an empty day from
   today on into a small card with Add a booking (version 23, sections 7 and 8). */

let fc = null, fp = null, fraf = 0, fdrag = null;      /* the card that is out, its pose, the frame asked for, a finger on it */
/** A cubic-bezier easing, as CSS draws it. */
function cardEase(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = t => ((ax * t + bx) * t + cx) * t, sy = t => ((ay * t + by) * t + cy) * t, dx = t => (3 * ax * t + 2 * bx) * t + cx;
  return x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x; for (let i = 0; i < 6; i++) { const e = sx(t) - x, d = dx(t); if (Math.abs(e) < 1e-4 || !d) break; t -= e / d; }
    return sy(Math.min(1, Math.max(0, t)));
  };
}
const FC_OUT = cardEase(.22, .9, .24, 1), FC_BACK = cardEase(.65, 0, .35, 1), FC_SPRING = cardEase(.2, 1.35, .4, 1), FC_FADE = cardEase(.23, 1, .32, 1);
const fcTf = p => "translate(" + p.x.toFixed(2) + "px," + p.y.toFixed(2) + "px) scale(" + p.sx.toFixed(4) + "," + p.sy.toFixed(4) + ") perspective(1100px) rotateY(" + p.ry.toFixed(2) + "deg)";
function fcApply() {
  fc.card.style.transform = fcTf(fp);
  fc.faces.forEach(f => { f.style.opacity = fp.op < 1 ? String(fp.op) : ""; });      /* on the faces: opacity on the card itself would flatten its 3D and lose the back */
  fc.scrim.style.opacity = String(Math.max(0, Math.min(1, fp.scrim)));
}
/** Tweens the pose from wherever it is now through the steps given: [{to, d (ms), e (easing)}]. */
function fcTween(steps, done) {
  cancelAnimationFrame(fraf);
  let i = 0, from = Object.assign({}, fp), t0 = performance.now();
  const step = now => {
    if (!fc) return;
    const s = steps[i], t = Math.min(1, (now - t0) / s.d), k = s.e(t);
    for (const key in s.to) fp[key] = from[key] + (s.to[key] - from[key]) * k;
    fcApply();
    if (t >= 1) { i++; if (i >= steps.length) { fraf = 0; if (done) done(); return; } from = Object.assign({}, fp); t0 = now; }
    fraf = requestAnimationFrame(step);
  };
  fraf = requestAnimationFrame(step);
}

/* ---------- the card's face ---------- */
const CARD_CHIP = { booked: "Booked", deposit: "Deposit in", waiting: "Waiting on deposit", done: "Done" };
/* a booking's three (version 32, Aadil's layout C): the Design tile, tall on the left over both rows, then Money and
   Checklist on the right. Details reads Checklist on its card (version 24), since it opens the checklist; an enquiry's keeps Details */
const CARD_ACTS = [["design", "Design"], ["money", "Money"], ["details", "Checklist"]];
/* Booking email (version 40; Invoice and agreement in version 39): a wide button under the three, for the email and its two PDFs (email.js) */
const DOC_ICON = "<path d=\"M3.5 6.5h17v11h-17z\"/><path d=\"M4 7.5l8 5.5 8-5.5\"/>";
const PIN = '<path d="M12 21s-6.5-6.1-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.9 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>';
const CARD_ICONS = {
  contact: '<path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  book: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8.5 14.5l2.5 2.5 4.5-5"/>',
  nope: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  addq: '<path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"/><path d="M12 7.8v5.4M9.3 10.5h5.4"/>'      /* a speech bubble with a plus: Add an enquiry (version 28) */
};
const ENQ_ACTS = [["contact", "Contact"], ["book", "Book them"], ["details", "Details"], ["nope", "Not going ahead"]];
const FULL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** How an enquiry got in touch, in words: "Instagram @handle", "Phone 021 …", "Email …". */
function gotInTouchWords(q) {
  const s = sourceOf(q, true), h = txt(s.handle);
  if (!s.source) return "";
  if (s.source === "Text or call") return h ? "Phone " + h : "Text or call";
  if (s.source === "Instagram" || s.source === "TikTok") return s.source + (h ? " @" + h.replace(/^@/, "") : "");
  return s.source + (h ? " " + h : "");
}
const actBtn = (act, words, icon, who) => "<button type=\"button\" class=\"fact\" data-act=\"" + act + "\" data-fid=\"fc-" + act + "\" aria-label=\"" + esc(words + (who ? ", " + who : "")) + "\">" + cardIcon(icon, 26) + "<span>" + esc(words) + "</span></button>";
const cardHint = "<p class=\"fbh\">Swipe down or tap outside to close</p>";
/** An enquiry's card: the date and its chips, the name, the event, where, how they got in touch and when, and the four. */
function enquiryFace(item) {
  const q = item.ref, date = parseLoose(q.date), got = gotInTouchWords(q), recd = parseLoose(q.received) || txt(q.received), leaf = enquiryLeaf(q);
  return "<div class=\"fbk s-enq" + (leaf ? " hasleaf" : "") + "\">" + leaf + "<div class=\"finfo\"><div class=\"fbt\"><span class=\"fbd\"" + (date ? " data-short=\"" + dParts(date).d + " " + dParts(date).mo + "\"" : "") + ">" + esc(date ? fmt(date) : txt(q.date) || "No date yet") + "</span><span class=\"fchip\">Enquiry</span>" + (urgentEnquiry(q) ? "<span class=\"fchip now\">Payment due now</span>" : "") + "</div>" +
    "<h2 class=\"fbn\" id=\"fc-name\" tabindex=\"-1\">" + esc(item.name) + "</h2>" +
    "<div class=\"fbm\">" + esc(txt(q.type) || "Event type not set yet") + "</div>" +
    "<div class=\"fbm2 floc\">" + cardIcon(PIN, 15) + "<span>" + esc(item.venue || "Venue not set yet") + "</span></div>" +
    (got ? "<div class=\"fbm2\">" + esc(got) + "</div>" : "") +
    (recd ? "<div class=\"fbm2 fdim\">Enquired " + esc(/^\d{4}-/.test(recd) ? dParts(recd).d + " " + dParts(recd).mo : recd) + "</div>" : "") + "</div>" +
    "<div class=\"facts\" id=\"fc-acts\">" + ENQ_ACTS.map(a => actBtn(a[0], a[1], CARD_ICONS[a[0]] || QUICK_ICON[a[0]], item.name)).join("") + "</div>" + cardHint + "</div>";
}
/**
 * The add card (version 28): the big day and its weekday, who is already on it, with their times where they're set ("Ruby
 * Carter, 4:00pm to 10:00pm, is already on this day."), or that nobody is yet, and Add a booking and Add an enquiry. An empty
 * day's tap opens it; a day with someone on it opens it with a hold, "Add another on this day" or the laptop's + (clients.js).
 */
function emptyFace(item) {
  const p = dParts(item.iso), wd = FULL_DAYS[new Date(Date.UTC(p.y, p.m, p.d)).getUTCDay()], on = dayAlready(item.iso);
  const words = on.map(i => { const t = i.booking ? timesWords(timesOf(i.ref)) : ""; return plain(i) + (t ? ", " + t + "," : ""); });
  const who = words.reduce((all, w, k) => all + (k === 0 ? "" : k === words.length - 1 ? " and " : words[k - 1].endsWith(",") ? " " : ", ") + w, "");      /* a time sits between commas */
  return "<div class=\"fbk s-empty\"><div class=\"finfo\"><div class=\"fbig\"><b>" + p.d + "</b><span>" + wd + "</span></div>" +
    "<h2 class=\"fbm2 fnone\" id=\"fc-name\" tabindex=\"-1\">" + (on.length ? esc(who) + (on.length > 1 ? " are" : " is") + " already on this day." : "Nothing booked on this day yet.") + "</h2></div>" +
    "<div class=\"facts\">" + actBtn("add", "Add a booking", CARD_ICONS.add, fmt(item.iso)) + actBtn("addq", "Add an enquiry", CARD_ICONS.addq, fmt(item.iso)) + "</div>" + cardHint + "</div>";
}
/** Who is already on a day, for its add card: everyone still going ahead, bookings first (the most urgent first), then enquiries. */
const dayAlready = iso => S.items.filter(i => i.live && i.date === iso).sort((a, b) => (a.booking ? URGENT[a.kind] : 9) - (b.booking ? URGENT[b.kind] : 9));
const cardIcon = (paths, size) => "<svg class=\"fic\" width=\"" + size + "\" height=\"" + size + "\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">" + paths + "</svg>";
/** The status chip: what is late, if anything ("Deposit 5 days late"), or where it is up to. Version 49: waiting on the deposit, the
    day the date is held until, or amber once that has passed ("Hold ended Mon 7 Dec", with "Check in with them." for a screen
    reader only, so the card's top row stays on one line). Gives back HTML. */
function cardChip(item) {
  const late = lateOf(item.ref);
  if (late) return esc(late.what + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late");
  const hold = item.kind === "waiting" && heldOf(item.ref);
  if (hold) return esc(hold.short) + (hold.ended ? "<span class=\"sr\">. Check in with them.</span>" : "");
  return esc(cardChipWords(item));
}
function cardChipWords(item) {
  const f = item.kind === "deposit" ? moneyOf(item.ref) : null;                 /* deposit in: how much is left (version 26) */
  return f && f.owing > 0 ? CARD_CHIP.deposit + ", " + money(f.owing) + " to pay" : CARD_CHIP[item.kind];
}
/* ---------- when the full payment is due: a leaf torn off a desk calendar (Aadil's E, version 24) ----------
   The same date the Money tab shows in "Next: Balance … due …" for a client whose deposit is in: a date written in the
   booking's Next step, otherwise the event date less the package's "Balance due (days before)" from Prices (and the old
   invoices' 7 days), as moneyOf works it out. For a client still waiting on the deposit, the date in Next step is the
   deposit's, so the full payment's is the event date less the package's days, the second step of its payment plan. Past it
   and still owing: Late. Paid in full: Paid. No date to be had: no leaf. */
function dueLeaf(item) {
  if (isFree(item.ref)) return { band: "Free" };                    /* version 46: a free event's leaf, "Free ✓ $0" */
  if (item.kind === "booked" || item.kind === "done") return { band: "Paid" };
  const f = moneyOf(item.ref), iso = f.stage === "deposit" ? f.next && f.next.due : f.stage === "waiting" ? f.balanceDue : null;
  return iso ? { band: iso < todayIso() ? "Late" : "Due", iso } : null;
}
/**
 * An enquiry's leaf (version 27): when the full payment would be due if they book, by the rule the "Payment due now" chip
 * uses (enquiryDue), so the two always agree. Ahead: "Due" on the dark band. Today or past: "Was due" on the red band, and
 * the chip says "Payment due now". No date, no due time, or the event itself has gone (no chip either): no leaf. It opens
 * nothing, so it isn't a button.
 */
function enquiryLeaf(q) {
  const date = parseLoose(q.date), due = enquiryDue(q), today = todayIso();
  if (!due || !date || date < today) return "";
  const p = dParts(due), was = due <= today;
  return "<span class=\"fleaf" + (was ? " late" : "") + "\" role=\"img\" aria-label=\"" + (was ? "The full payment was due " + fmt(due) + ", so it’s due as soon as they book" : "If they book, the full payment is due " + fmt(due)) + "\">" +
    "<span class=\"flt\" aria-hidden=\"true\">" + (was ? "Was due" : "Due") + "</span><b aria-hidden=\"true\">" + p.d + "</b><span class=\"fls\" aria-hidden=\"true\">" + p.wd + " " + p.mo + "</span></span>";
}
function leafHtml(item, l) {
  const who = esc(item.ref.client);
  if (l.band === "Free") return "<button type=\"button\" class=\"fleaf\" data-act=\"money\" data-fid=\"fc-leaf\" aria-label=\"Free event, $0. Open Money, " + who + "\"><span class=\"flt\">Free</span><b class=\"fltick\" aria-hidden=\"true\">✓</b><span class=\"fls\">$0</span></button>";
  if (l.band === "Paid") return "<button type=\"button\" class=\"fleaf\" data-act=\"money\" data-fid=\"fc-leaf\" aria-label=\"Paid in full. Open Money, " + who + "\"><span class=\"flt\">Paid</span><b class=\"fltick\" aria-hidden=\"true\">✓</b><span class=\"fls\">in full</span></button>";
  const p = dParts(l.iso), late = l.band === "Late";
  return "<button type=\"button\" class=\"fleaf" + (late ? " late" : "") + "\" data-act=\"money\" data-fid=\"fc-leaf\" aria-label=\"Full payment " + (late ? "late, it was due " : "due ") + fmt(l.iso) + ". Open Money, " + who + "\">" +
    "<span class=\"flt\">" + l.band + "</span><b>" + p.d + "</b><span class=\"fls\">" + p.wd + " " + p.mo + "</span></button>";
}
function cardFace(item) {
  if (item.empty) return emptyFace(item);
  if (!item.booking) return enquiryFace(item);
  const b = item.ref, f = moneyOf(b), where = [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", "), times = timesWords(timesOf(b));
  const paid = f.bond === "held" || f.bond === "back", leaf = dueLeaf(item);
  /* the shield opens the bond on the Money sheet (version 24): the same look, a 44 px place to tap. A bond not paid yet says
     when it is due just left of it, the date Money's bonds list shows ("Due 12 Dec"), and past it a white "Late 28 Nov"
     (version 25); the date is part of the same button */
  const bdue = !paid && f.balanceDue ? f.balanceDue : null, blate = !!bdue && bdue < todayIso(), bp = bdue && dParts(bdue);
  const btag = bdue ? "<span class=\"fbdue" + (blate ? " late" : "") + "\">" + (blate ? "Late " : "Due ") + bp.d + " " + bp.mo + "</span>" : "";
  const bsaid = paid ? "Bond paid" : "Bond still to pay" + (bdue ? (blate ? ", it was due " : ", due ") + fmt(bdue) : "");
  const shield = item.kind === "booked" && f.bond !== "none" ? "<button type=\"button\" class=\"fshb" + (bdue ? " hasdue" : "") + "\" data-act=\"bond\" data-fid=\"fc-bond\" aria-label=\"" + bsaid + ". Open the bond, " + esc(b.client) + "\">" + btag + SHIELD(paid).replace("width=\"15\" height=\"17\"", "width=\"18\" height=\"20\"") + "</button>" : "";
  const dp = f.date && dParts(f.date);
  const lines = [times || "Time not set yet", [txt(b.type), f.free ? "free event" : txt(b.pkg)].filter(Boolean).join(", "), where || "Venue not set yet"];
  return "<div class=\"fbk s-" + item.kind + (leaf ? " hasleaf" : "") + "\">" +
    "<div class=\"finfo\"><div class=\"fbt\"><span class=\"fbd\"" + (dp ? " data-short=\"" + dp.d + " " + dp.mo + "\"" : "") + ">" + esc(f.date ? fmt(f.date) : "No date yet") + "</span><span class=\"fchip" + (lateOf(b) ? " late" : (h => h && h.ended ? " amber" : "")(heldOf(b))) + "\">" + cardChip(item) + "</span>" + shield + "</div>" +
    "<h2 class=\"fbn\" id=\"fc-name\" tabindex=\"-1\">" + esc(b.client) + "</h2>" +
    (gbWords(item) ? "<p class=\"fgb\">" + gbWords(item) + "</p>" : "") +      /* on a day with two bookings or more (version 37) */
    /* the time, the event and the venue are one button for the client's details (version 24); it looks just as before */
    "<button type=\"button\" class=\"fdet\" data-act=\"client\" data-fid=\"fc-client\" aria-label=\"" + esc(b.client + "’s details. " + lines.filter(Boolean).join(". ")) + "\">" +
    /* no start time yet: red writing on a white pill, the way Late shows beside the shield, so it stands out on every card colour (version 28) */
    "<span class=\"fbm\">" + (times ? esc(lines[0]) : "<span class=\"fnotime\">" + esc(lines[0]) + "</span>") + "</span>" +
    (emailPill(b) ? "<span class=\"fbm fpillrow\"><span class=\"fnotime\">" + esc(emailPill(b)) + "</span></span>" : "") +      /* where the booking email is up to (version 40) */
    "<span class=\"fbm2\">" + esc(lines[1]) + "</span>" +
    "<span class=\"fbm2 floc\">" + cardIcon(PIN, 15) + "<span>" + esc(lines[2]) + "</span></span></button></div>" +
    (leaf ? leafHtml(item, leaf) : "") +
    "<div class=\"facts fthree\">" + CARD_ACTS.map(a => a[0] === "details" ? checklistBtn(b) : a[0] === "design" ? designTile(b) : "<button type=\"button\" class=\"fact\" data-act=\"" + a[0] + "\" data-fid=\"fc-" + a[0] + "\" aria-label=\"" + a[1] + ", " + esc(b.client) + "\">" + cardIcon(QUICK_ICON[a[0]], 26) + "<span>" + a[1] + "</span></button>").join("") +
      /* once the deposit is in, the You're booked email (version 41); a free event has none (version 46). Version 50: the wide Booking
         email button is gone, since Book makes it and the booking's sheet holds it */
      (!f.free && bookedOffered(b) ? "<button type=\"button\" class=\"fact fdoc\" data-act=\"booked\" data-fid=\"fc-booked\" aria-haspopup=\"dialog\" aria-label=\"" + BOOKED_WORDS.action + ", " + esc(b.client) + "\">" + cardIcon(DOC_ICON, 22) + "<span>" + BOOKED_WORDS.action + "</span></button></div>" : "</div>") +
    /* along the bottom (version 26): the invoice number, and the swipe's Cancel as "Cancel or change date" */
    "<div class=\"fbot\"><span class=\"finv\">" + esc(f.free ? "Free event, no invoice" : txt(b.invoice)) + "</span><button type=\"button\" class=\"fcx\" data-act=\"cancel\" data-fid=\"fc-cancel\" aria-haspopup=\"dialog\" aria-label=\"Cancel or change date, " + esc(b.client) + "\">Cancel or change date</button></div></div>";
}

/**
 * How many of the checklist's rows are not done (version 31): the same rows the checklist sheet shows (readyOf), so the two
 * always agree. null after the event day (nothing to chase then, whatever is still owed) and for a cancelled booking.
 */
function checklistLeft(b) {
  const f = moneyOf(b);
  return f.cancelled || f.past ? null : readyOf({ b, f }).filter(r => !r.done).length;
}
/** The card's Checklist button. Rows left: the checklist's own red with "3 to do" over a small "Checklist" (white with red
    writing on the red Waiting on deposit card, so it stands out there too); all done, past or cancelled: as before. */
function checklistBtn(b) {
  const left = checklistLeft(b), said = "Checklist" + (left == null ? "" : left ? ", " + left + " to do" : ", all done") + ", " + b.client;
  return "<button type=\"button\" class=\"fact" + (left ? " flist" : "") + "\" data-act=\"details\" data-fid=\"fc-details\" aria-label=\"" + esc(said) + "\">" + cardIcon(QUICK_ICON.details, 26) +
    (left ? "<span class=\"fl2\"><span>" + left + " to do</span><small>Checklist</small></span>" : "<span>Checklist</span>") + "</button>";
}

/* ---------- where it flies ---------- */
const cardW = () => Math.min(340, innerWidth - 36);
/** The card's place in the middle, and the move and scale that put it over the tile. */
function cardGeo(tile, h) {
  const r = tile.getBoundingClientRect(), W = cardW(), H = Math.min(h, innerHeight - 32), L = (innerWidth - W) / 2, T = (innerHeight - H) / 2;
  return { r, W, H, L, T, dx: r.left + r.width / 2 - (L + W / 2), dy: r.top + r.height / 2 - (T + H / 2), sx: Math.max(.01, r.width / W), sy: Math.max(.01, r.height / H) };
}
/** The day on the calendar now (the calendar may have been drawn again while the card was out), or the row or month tile it
    came out of (version 51: on the wall or in the opened month, found again by its data-fid once it has been drawn again). */
const cardTile = () => { if (!fc) return null; const t = fc.tile, fid = t.matches(".yrow, .wmt") && t.dataset.fid;
  if (fid) return t.isConnected ? t : document.querySelector("[data-fid=\"" + fid + "\"]") || t;
  return $$("#grid [data-iso]").find(c => c.dataset.iso === fc.iso) || t; };
/** Version 51: while a card is out the opened month under it (wall.js) is held too; once it goes, the page stays held under the month. */
function cardUnder(on) { const m = $("#ymon"); $("#main").inert = on || !!m; if (m) m.inert = on; }
const fcReduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

/** The card's top row (the date, the chip, the bond) stays on one line: on a narrow phone the date drops its weekday first
    ("30 Sep"), and only if it still doesn't fit does the row wrap (version 25). */
function fitCardRow(face) {
  const row = $(".fbt", face), date = row && $(".fbd", row); if (!row) return;
  /* the items' own widths and the gaps between them (the shield's wider tap area doesn't count) */
  const over = () => { const kids = Array.from(row.children), gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    return kids.reduce((w, k) => w + k.getBoundingClientRect().width, 0) + gap * (kids.length - 1) > row.clientWidth + .5; };
  if (over() && date && date.dataset.short) date.textContent = date.dataset.short;
  if (over()) row.classList.add("wrap");
}
/** Flips a booking's day out into its card. cell = the day's tile; item = the booking (calendar item); byKey = opened with a key. */
function openDayCard(cell, item, byKey) {
  if (fc) fcEnd(true);
  closeHold(true);
  const W = cardW(), ov = document.createElement("div");
  ov.className = "fcov"; ov.id = "fcard";
  ov.innerHTML = "<button class=\"fcscrim\" type=\"button\" tabindex=\"-1\" aria-label=\"Close the card\" data-fid=\"fc-scrim\"></button>" +
    "<div class=\"fcard\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"fc-name\"><div class=\"fface ffront\" aria-hidden=\"true\"></div><div class=\"fface fback\">" + cardFace(item) + "</div></div>";
  document.body.appendChild(ov);
  const card = $(".fcard", ov), back = $(".fback", ov), face = back.firstElementChild;
  card.style.width = W + "px"; face.style.height = "auto"; fitCardRow(face);
  const g = cardGeo(cell, Math.ceil(face.getBoundingClientRect().height)); face.style.height = "";
  Object.assign(card.style, { left: g.L + "px", top: g.T + "px", height: g.H + "px" });
  /* the front is the tile itself, so it reads as the tile turning over: a copy at its own size, scaled up with the card */
  const copy = cell.cloneNode(true);
  [copy].concat(Array.from(copy.querySelectorAll("*"))).forEach(el => { el.removeAttribute("id"); el.removeAttribute("data-do"); el.removeAttribute("data-fid"); if (el.tabIndex >= 0 && /^(BUTTON|A)$/.test(el.tagName)) el.tabIndex = -1; });
  copy.style.cssText = "position:absolute;left:0;top:0;margin:0;visibility:visible;width:" + g.r.width + "px;height:" + g.r.height + "px;transform-origin:0 0;transform:scale(" + (1 / g.sx) + "," + (1 / g.sy) + ")";
  $(".ffront", ov).appendChild(copy);
  cell.style.visibility = "hidden";
  cardUnder(true);
  fc = { ov, card, faces: [$(".ffront", ov), back], scrim: $(".fcscrim", ov), tile: cell, iso: cell.dataset.iso, item, row: item.ref ? item.ref.row : 0, g, phase: "opening", byKey };
  const done = () => { if (!fc || fc.phase !== "opening") return; fc.phase = "open"; if (fc.byKey) focusForKeys($(".fact", ov)); else focusQuietly($("#fc-name", ov)); };
  if (fcReduced()) { fp = { x: 0, y: 0, sx: 1, sy: 1, ry: 180, scrim: 0, op: 0 }; fcApply(); fcTween([{ to: { scrim: 1, op: 1 }, d: MOVE.fade, e: FC_FADE }], done); }      /* version 52: Reduce Motion, a 200 ms fade both ways */
  else { fp = { x: g.dx, y: g.dy, sx: g.sx, sy: g.sy, ry: 0, scrim: 0, op: 1 }; fcApply(); fcTween([{ to: { x: 0, y: 0, sx: 1, sy: 1, ry: 180, scrim: 1 }, d: 480, e: FC_OUT }], done); }
  card.addEventListener("pointerdown", fcDown); card.addEventListener("pointermove", fcMove); card.addEventListener("pointerup", fcUp); card.addEventListener("pointercancel", fcUp);
  /* a button acts on its click (a tap or a key), not on the finger's lift: the click that follows a lift would land on the
     sheet that had just opened and close it again. A drag on the card is not a click. */
  card.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-act]"); if (!b || !fc || fc.phase !== "open" || fc.dragged) return; e.preventDefault(); fcAct(b.dataset.act, b); });
  ov.addEventListener("wheel", e => e.preventDefault(), { passive: false });
  fc.scrim.addEventListener("click", () => closeDayCard());
  if (!item.empty && cell.closest("#ymon")) holdTip();                   /* the hold's tip (version 28), only from the opened month, where there are days to hold (version 52) */
  if (item.booking) dsCardOpened(item.ref);                              /* its board, fetched if this device hasn't got it yet: the card doesn't wait (version 32) */
}
/** Flips the card back into its day, from wherever it is now. */
function closeDayCard() {
  if (!fc || fc.phase === "closing") return;
  fc.phase = "closing"; fdrag = null;
  if (fcReduced()) { fcTween([{ to: { scrim: 0, op: 0 }, d: MOVE.fade, e: FC_FADE }], () => fcEnd()); return; }
  const g = cardGeo(cardTile(), fc.g.H);
  fcTween([{ to: { x: g.dx, y: g.dy, sx: g.sx, sy: g.sy, ry: 0, scrim: 0 }, d: 430, e: FC_BACK }], () => fcEnd());
}
/** Takes the card away and puts the day back. quiet = a sheet opens next, so focus stays out of the way. */
function fcEnd(quiet) {
  if (!fc) return;
  cancelAnimationFrame(fraf); fraf = 0;
  const t = cardTile(), was = fc;
  if (t) t.style.visibility = ""; if (was.tile && was.tile !== t) was.tile.style.visibility = "";
  /* version 52: a card still out (a button on it opens a sheet next) fades as the sheet slides up over it, never a blink */
  /* it starts once the sheet coming up over it has been drawn, so a slow first frame of that sheet can't eat the fade */
  if (quiet && was.phase !== "closing") { const ov = was.ov; moveOff(ov); requestAnimationFrame(() => requestAnimationFrame(() => { if (ov.isConnected) ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOVE.fade, easing: "ease", fill: "forwards" }).onfinish = () => ov.remove(); })); setTimeout(() => ov.remove(), 1000); }
  else was.ov.remove();
  fc = null; fdrag = null; cardUnder(false);
  if (!quiet && t) focusForKeys(t.matches("button") ? t : $(".pcb, .pill, .lce", t));          /* a row or a month tile (version 51) is the button itself */
}
/** A button on the card: the card goes, and its view opens over the calendar, as from the swipe. */
function fcAct(act, el) {
  if (!fc) return;
  const item = fc.item, row = fc.row;
  if (item.empty) { const iso = item.iso; fcEnd(true); if (act === "addq") openAddEnquiry({ "Event date": iso }); else openNew({ "Event date": iso }); return; }      /* Add a booking or an enquiry, that day filled in */
  if (!item.booking) { enquiryAct(act, item, el); return; }
  if (act === "design") { openDesign(row); return; }                           /* the Design sheet over the card, which stays; closing it comes back to the tile (version 32) */
  fcEnd(true);
  if (act === "money") openMoney(row);
  else if (act === "client") openSheet("b" + row);                              /* the client's details, as a tap on them in the list (version 24) */
  else if (act === "bond") openBond(row);
  else if (act === "cancel") openCancel(row);                                    /* the same sheet as the swipe's Cancel (version 26) */
  else if (act === "docs") openBookingEmail(row);                                /* the booking email and its two PDFs (version 40, email.js) */
  else if (act === "booked") openBookedEmail(row);                               /* the You're booked email (version 41) */
  else openDetails(row);
}
/** The Money sheet with its bond in view and focused, where the bond is ticked as paid (version 24). */
function openBond(row) {
  openMoney(row);
  const tick = $("[data-do=cs-bond]", dlg); if (!tick) return;
  const box = tick.closest(".bondtick") || tick, sh = box.previousElementSibling && box.previousElementSibling.matches("h3") ? box.previousElementSibling : box;
  const top = sh.getBoundingClientRect().top - dlg.getBoundingClientRect().top + dlg.scrollTop - 16;
  dlg.scrollTop = Math.max(0, top);
  focusQuietly(tick);
}
/* ---------- an enquiry's card: Contact, Book them, Details, Not going ahead (each as on the enquiry sheet) ---------- */
/** Every way to reach an enquiry, as links: [words, address]: from how they got in touch, and from their contact words when
    those are a number, a handle or an email (a website form enquiry that left a phone number can still be called). */
const enquiryLinks = q => { const seen = new Set();
  return contactRows(q, true).concat(contactRows({ contact: q.contact }, true)).reduce((all, r) => all.concat(r[2].filter(l => !seen.has(l[1]) && seen.add(l[1])).map(l => [l[0] + " " + r[1], l[1]])), []); };
function goTo(url) { const a = document.createElement("a"); a.href = url; if (/^https:/.test(url)) { a.target = "_blank"; a.rel = "noopener"; } document.body.appendChild(a); a.click(); a.remove(); }
/** The buttons give way to a question or a choice (or come back), and the card grows or shrinks to fit, still in the middle. */
function cardPanel(html, panel) {
  const box = $("#fc-acts", fc.ov); if (!box) return;
  box.className = panel === false ? "facts" : "facts fpanel"; box.innerHTML = html;
  cardFit();
  const first = $("a.fact, button.fact", box); if (first) { if (keyed) focusForKeys(first); else focusQuietly(first); }
}
/** The card grows or shrinks to what is on it now, still in the middle. */
function cardFit() {
  const face = fc.faces[1].firstElementChild; face.style.height = "auto";
  const h = face.offsetHeight; face.style.height = "";
  fc.g = cardGeo(cardTile(), h); Object.assign(fc.card.style, { top: fc.g.T + "px", height: fc.g.H + "px" });
}
/* version 55: the reason picked in Not going ahead's question */
let fcWhy = "";
function enquiryAct(act, item, el) {
  const q = item.ref;
  if (act === "contact") {
    const links = enquiryLinks(q), said = contactRows(q, true).filter(r => !r[2].length);
    if (links.length === 1) { goTo(links[0][1]); return; }                               /* one way: it opens (the call, the text, their app) */
    cardPanel(links.length ? "<p class=\"fask\">Get in touch with " + esc(item.name) + "</p>" + links.map(l => "<a class=\"fact fpk\" href=\"" + esc(l[1]) + "\"" + (/^https:/.test(l[1]) ? " target=\"_blank\" rel=\"noopener\"" : "") + ">" + esc(l[0]) + "</a>").join("") + "<button type=\"button\" class=\"fact fback2\" data-act=\"back\">Back</button>"
      : "<p class=\"fask\">" + (said.length ? esc(said[0][1]) : "No way to reach " + esc(item.name) + " yet.") + "</p><button type=\"button\" class=\"fact\" data-act=\"details\">Open the enquiry</button><button type=\"button\" class=\"fact fback2\" data-act=\"back\">Back</button>");
    return;
  }
  if (act === "back") { cardPanel(ENQ_ACTS.map(a => actBtn(a[0], a[1], CARD_ICONS[a[0]] || QUICK_ICON[a[0]], item.name)).join(""), false); return; }
  if (act === "book") { fcEnd(true); keen(q); return; }                                  /* Keen: Add a booking, filled in from the enquiry */
  if (act === "details") { fcEnd(true); openSheet(item.id); return; }
  if (act === "nope") {                                                                    /* asks first, as the sheet's Discard does */
    /* the same question as the enquiry sheet's Cancelled (version 46) */
    /* version 55: and why, from the tracker's Lost reason list when it has one */
    const list = settingsList("Lost reason"); fcWhy = "";
    cardPanel("<p class=\"fask\">Cancel " + esc(item.name) + "’s enquiry?</p><p class=\"fask fasksub\">It leaves the Timeline and goes into Cancelled. You can set it back to New any time.</p>" +
      (list.length ? "<p class=\"fask fwhy\" id=\"fc-why-h\">Why didn’t it go ahead?</p>" + pickChips("nope-why", list, "", "Why didn’t it go ahead?", "fc-why").replace(/data-do=/g, "data-act=") + "<p class=\"err\" id=\"fc-why-e\" role=\"alert\"></p>" : "") +
      "<button type=\"button\" class=\"fact fyes\" data-act=\"nope-yes\">Yes, cancel</button><button type=\"button\" class=\"fact fback2\" data-act=\"back\">Keep it</button>");
    return;
  }
  if (act === "nope-why" && el) { fcWhy = el.dataset.v; pickedChip(el); const e = $("#fc-why-e", fc.ov); if (e && e.textContent) { e.textContent = ""; cardFit(); } return; }
  if (act === "nope-yes") {
    const list = settingsList("Lost reason");
    if (list.length && !list.includes(fcWhy)) {                      /* a reason is needed first, said in words */
      const e = $("#fc-why-e", fc.ov); if (e) { e.textContent = "Pick why it didn’t go ahead, then Yes, cancel."; cardFit(); }
      return;
    }
    saveNotGoingAhead(item, list.length ? fcWhy : ""); return;
  }
}
/** Not going ahead: the enquiry's status set to Cancelled, as Confirm on its sheet saves it. The card flips home first; the
    change shows at once, and if it doesn't save the enquiry comes back and the app says so (save). */
async function saveNotGoingAhead(item, reason) {
  const q = item.ref;
  closeDayCard();
  const res = await save("saveClient", { kind: "enquiry", row: q.row, name: q.name, status: "Cancelled", reason: reason || "" }, data => { const e = data.enquiries.find(r => r.row === q.row); if (e) { e.status = "Cancelled"; e.what = "Cancelled"; e.lostReason = reason || ""; e.closedOn = todayIso(); } });
  if (res) toast(item.name + "’s enquiry is cancelled. You can set it back to New from Enquiries.");
}
/** The calendar was drawn again while the card was out: its day stays empty. */
function cardRedrawn() {
  const t = cardTile(); if (t) t.style.visibility = "hidden";
  /* fresh data while a booking's card is out (version 31): its Checklist button follows, and its Design tile (version 32) */
  const b = fc && fc.item && fc.item.booking && bookingAt(fc.row), old = b && $(".fact[data-act=details]", fc.ov);
  if (!old) return;
  dsTileIn(b);
  const had = document.activeElement === old; old.outerHTML = checklistBtn(b);
  if (had) focusQuietly($(".fact[data-act=details]", fc.ov));
}

/* ---------- a finger on the card: it follows down 1:1; past about 100 px, or a flick, and it flips home ---------- */
const fcRub = v => { const a = Math.abs(v); return Math.sign(v) * (a * 300 * .55) / (300 + .55 * a); };      /* upward it resists */
function fcDragTo(bx, by, dx, dy) {
  fp.x = bx + dx * .25; fp.y = by + (dy > 0 ? dy : fcRub(dy));
  fp.scrim = 1 - Math.min(1, Math.abs(fp.y) / 420) * .8;
  fcApply();
}
function fcDown(e) {
  if (!fc || fc.phase === "closing") return;
  fc.dragged = false;
  fdrag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, bx: fp.x, by: fp.y, moved: false, hist: [[e.clientX, e.clientY, e.timeStamp]], target: e.target };
}
function fcMove(e) {
  const d = fdrag; if (!d || e.pointerId !== d.id || !fc) return;
  const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
  if (!d.moved) {
    if (Math.hypot(dx, dy) < 8 || fc.phase !== "open") return;
    d.moved = true; fc.dragged = true; cancelAnimationFrame(fraf); d.bx = fp.x; d.by = fp.y;
    try { fc.card.setPointerCapture(d.id); } catch (er) {}
  }
  d.hist.push([e.clientX, e.clientY, e.timeStamp]);
  while (d.hist.length > 2 && e.timeStamp - d.hist[0][2] > 100) d.hist.shift();
  if (fcReduced()) { d.ry = Math.max(0, dy); return; }       /* version 52: with Reduce Motion nothing follows the finger; far enough down, it fades away */
  fcDragTo(d.bx, d.by, dx, dy);
}
function fcUp(e) {
  const d = fdrag; fdrag = null;
  if (!d || !fc) return;
  if (!d.moved) return;                                       /* a tap: its click does it */
  setTimeout(() => { if (fc) fc.dragged = false; }, 350);       /* the drag's own click is past: keys work again */
  const a = d.hist[0], z = d.hist[d.hist.length - 1], still = e && e.timeStamp - z[2] > 100;      /* held still before letting go: no flick (version 24) */
  const vy = still ? 0 : (z[1] - a[1]) / Math.max(1, z[2] - a[2]);
  if ((fcReduced() ? d.ry || 0 : fp.y) > 100 || vy > .5) closeDayCard();
  else { fc.phase = "open"; fcTween([{ to: { x: 0, y: 0, scrim: 1 }, d: 420, e: FC_SPRING }], null); }
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && fc && !dlg.open) { e.preventDefault(); closeDayCard(); } });      /* with the Design sheet over it, Escape closes the sheet only */
