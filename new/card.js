"use strict";
/* wmhb app: a booking's calendar day, flipped over into a card (version 23, Aadil's animation A and card layout 1, Glass).
   A tap on a booking's day (a click on a name on a laptop) turns that tile over sideways as it flies to the middle and grows
   into a card in the day's own colour: the date and a status chip (what is late, if anything), the bond's shield for a booked
   client, the name, the times, the event and package, where it is, and Board, Screen, Money and Details as four frosted
   squares. The calendar dims behind it and nothing else moves; the tile's own spot stays empty until the card flies back.
   A swipe down (1:1; past about 100 px, or a flick) or a tap outside flips it back into its day, Escape too; a smaller drag
   springs back. The card's pose is numbers tweened every frame, so a tap outside while it opens turns it round from wherever
   it is, with no jump. Transform only, with both faces' backs hidden. With Reduce Motion it fades and scales in instead. */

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
const CARD_CHIP = { booked: "Booked", deposit: "Deposit in", waiting: "Waiting on deposit" };
const PIN = '<path d="M12 21s-6.5-6.1-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.9 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>';
const cardIcon = (paths, size) => "<svg class=\"fic\" width=\"" + size + "\" height=\"" + size + "\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">" + paths + "</svg>";
/** The status chip: what is late, if anything ("Deposit 5 days late"), or where it is up to. */
function cardChip(item) {
  const late = lateOf(item.ref);
  return late ? late.what + " " + late.days + " day" + (late.days === 1 ? "" : "s") + " late" : CARD_CHIP[item.kind];
}
function cardFace(item) {
  const b = item.ref, f = moneyOf(b), where = [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", "), times = timesWords(timesOf(b));
  const shield = item.kind === "booked" && f.bond !== "none" ? "<span class=\"fshb\" role=\"img\" aria-label=\"" + (f.bond === "held" || f.bond === "back" ? "Bond paid" : "Bond still to pay") + "\">" + SHIELD(f.bond === "held" || f.bond === "back").replace("width=\"15\" height=\"17\"", "width=\"18\" height=\"20\"") + "</span>" : "";
  return "<div class=\"fbk s-" + item.kind + "\">" +
    "<div class=\"finfo\"><div class=\"fbt\"><span>" + esc(f.date ? fmt(f.date) : "No date yet") + "</span><span class=\"fchip" + (lateOf(b) ? " late" : "") + "\">" + esc(cardChip(item)) + "</span>" + shield + "</div>" +
    "<h2 class=\"fbn\" id=\"fc-name\" tabindex=\"-1\">" + esc(b.client) + "</h2>" +
    "<div class=\"fbm\">" + esc(times || "Time not set yet") + "</div>" +
    "<div class=\"fbm2\">" + esc([txt(b.type), txt(b.pkg)].filter(Boolean).join(", ")) + "</div>" +
    "<div class=\"fbm2 floc\">" + cardIcon(PIN, 15) + "<span>" + esc(where || "Venue not set yet") + "</span></div></div>" +
    "<div class=\"facts\">" + HOLD_ACTS.map(a => "<button type=\"button\" class=\"fact\" data-act=\"" + a[0] + "\" data-fid=\"fc-" + a[0] + "\" aria-label=\"" + a[1] + ", " + esc(b.client) + "\">" + cardIcon(QUICK_ICON[a[0]], 26) + "<span>" + a[1] + "</span></button>").join("") + "</div>" +
    "<p class=\"fbh\">Swipe down or tap outside to close</p></div>";
}

/* ---------- where it flies ---------- */
const cardW = () => Math.min(340, innerWidth - 36);
/** The card's place in the middle, and the move and scale that put it over the tile. */
function cardGeo(tile, h) {
  const r = tile.getBoundingClientRect(), W = cardW(), H = Math.min(h, innerHeight - 32), L = (innerWidth - W) / 2, T = (innerHeight - H) / 2;
  return { r, W, H, L, T, dx: r.left + r.width / 2 - (L + W / 2), dy: r.top + r.height / 2 - (T + H / 2), sx: Math.max(.01, r.width / W), sy: Math.max(.01, r.height / H) };
}
/** The day on the calendar now (the calendar may have been drawn again while the card was out). */
const cardTile = () => fc && ($$("#grid [data-iso]").find(c => c.dataset.iso === fc.iso) || fc.tile);
const fcReduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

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
  card.style.width = W + "px"; face.style.height = "auto";
  const g = cardGeo(cell, Math.ceil(face.getBoundingClientRect().height)); face.style.height = "";
  Object.assign(card.style, { left: g.L + "px", top: g.T + "px", height: g.H + "px" });
  /* the front is the tile itself, so it reads as the tile turning over: a copy at its own size, scaled up with the card */
  const copy = cell.cloneNode(true);
  [copy].concat(Array.from(copy.querySelectorAll("*"))).forEach(el => { el.removeAttribute("id"); el.removeAttribute("data-do"); el.removeAttribute("data-fid"); if (el.tabIndex >= 0 && /^(BUTTON|A)$/.test(el.tagName)) el.tabIndex = -1; });
  copy.style.cssText = "position:absolute;left:0;top:0;margin:0;visibility:visible;width:" + g.r.width + "px;height:" + g.r.height + "px;transform-origin:0 0;transform:scale(" + (1 / g.sx) + "," + (1 / g.sy) + ")";
  $(".ffront", ov).appendChild(copy);
  cell.style.visibility = "hidden";
  $("#main").inert = true;
  fc = { ov, card, faces: [$(".ffront", ov), back], scrim: $(".fcscrim", ov), tile: cell, iso: cell.dataset.iso, row: item.ref.row, g, phase: "opening", byKey };
  const done = () => { if (!fc || fc.phase !== "opening") return; fc.phase = "open"; if (fc.byKey) focusForKeys($(".fact", ov)); else focusQuietly($("#fc-name", ov)); };
  if (fcReduced()) { fp = { x: 0, y: 0, sx: .92, sy: .92, ry: 180, scrim: 0, op: 0 }; fcApply(); fcTween([{ to: { sx: 1, sy: 1, scrim: 1, op: 1 }, d: 220, e: FC_FADE }], done); }
  else { fp = { x: g.dx, y: g.dy, sx: g.sx, sy: g.sy, ry: 0, scrim: 0, op: 1 }; fcApply(); fcTween([{ to: { x: 0, y: 0, sx: 1, sy: 1, ry: 180, scrim: 1 }, d: 480, e: FC_OUT }], done); }
  card.addEventListener("pointerdown", fcDown); card.addEventListener("pointermove", fcMove); card.addEventListener("pointerup", fcUp); card.addEventListener("pointercancel", fcUp);
  /* a button acts on its click (a tap or a key), not on the finger's lift: the click that follows a lift would land on the
     sheet that had just opened and close it again. A drag on the card is not a click. */
  card.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-act]"); if (!b || !fc || fc.phase !== "open" || fc.dragged) return; fcAct(b.dataset.act); });
  ov.addEventListener("wheel", e => e.preventDefault(), { passive: false });
  fc.scrim.addEventListener("click", () => closeDayCard());
}
/** Flips the card back into its day, from wherever it is now. */
function closeDayCard() {
  if (!fc || fc.phase === "closing") return;
  fc.phase = "closing"; fdrag = null;
  if (fcReduced()) { fcTween([{ to: { sx: .92, sy: .92, scrim: 0, op: 0 }, d: 180, e: FC_FADE }], () => fcEnd()); return; }
  const g = cardGeo(cardTile(), fc.g.H);
  fcTween([{ to: { x: g.dx, y: g.dy, sx: g.sx, sy: g.sy, ry: 0, scrim: 0 }, d: 430, e: FC_BACK }], () => fcEnd());
}
/** Takes the card away and puts the day back. quiet = a sheet opens next, so focus stays out of the way. */
function fcEnd(quiet) {
  if (!fc) return;
  cancelAnimationFrame(fraf); fraf = 0;
  const t = cardTile(), was = fc;
  if (t) t.style.visibility = ""; if (was.tile && was.tile !== t) was.tile.style.visibility = "";
  was.ov.remove(); $("#main").inert = false; fc = null; fdrag = null;
  if (!quiet && t) focusForKeys($(".pcb, .pill", t));
}
/** A button on the card: the card goes, and its view opens over the calendar, as from the swipe. */
function fcAct(act) {
  if (!fc) return;
  const row = fc.row; fcEnd(true);
  if (act === "board" || act === "screen") openPreview(row, act);
  else if (act === "money") openMoney(row);
  else openDetails(row);
}
/** The calendar was drawn again while the card was out: its day stays empty. */
function cardRedrawn() { const t = cardTile(); if (t) t.style.visibility = "hidden"; }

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
  if (fcReduced()) { fp.y = Math.max(0, dy); fp.scrim = 1 - Math.min(1, fp.y / 420) * .8; fcApply(); return; }
  fcDragTo(d.bx, d.by, dx, dy);
}
function fcUp() {
  const d = fdrag; fdrag = null;
  if (!d || !fc) return;
  if (!d.moved) return;                                       /* a tap: its click does it */
  setTimeout(() => { if (fc) fc.dragged = false; }, 350);       /* the drag's own click is past: keys work again */
  const a = d.hist[0], z = d.hist[d.hist.length - 1], vy = (z[1] - a[1]) / Math.max(1, z[2] - a[2]);
  if (fp.y > 100 || vy > .5) closeDayCard();
  else { fc.phase = "open"; fcTween([{ to: { x: 0, y: 0, scrim: 1 }, d: 420, e: FC_SPRING }], null); }
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && fc) { e.preventDefault(); closeDayCard(); } });
