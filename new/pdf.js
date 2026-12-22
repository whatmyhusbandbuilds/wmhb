"use strict";
/* wmhb app: the invoice and the hire agreement as PDFs (version 39, stage 7 part 2 of 4). Made on the device with pdf-lib and
   fontkit (new/vendor/, loaded only when a PDF is made, never on start), in Inter Tight, laid out as Aadil's two templates: a
   794 × 1123 px page, which is A4 at 96 px to the inch (1 px is about 0.75 pt). Every size below is the template's own, in px.
   What the invoice charges is worked out by keenPay (keen.js), the same as the Client is keen form's What they pay, so the two
   can't disagree; what has been paid comes from moneyOf (app.js). The bank details come from the tracker's Settings tab with
   the read (S.data.pay), never from this file. Nothing is saved to Drive in this version. */

const PDF_FONTS = { 500: "InterTight-Medium.ttf", 600: "InterTight-SemiBold.ttf", 700: "InterTight-Bold.ttf", 800: "InterTight-ExtraBold.ttf", 900: "InterTight-Black.ttf" };
const PDF_ASC = 1984 / 2048, PDF_DESC = 494 / 2048;            /* Inter Tight's heights above and below the line, for where letters sit in a line */
const PDF_W = 794, PDF_H = 1123, PDF_A4 = [595.28, 841.89], PDF_PT = PDF_A4[0] / PDF_W;      /* the page is exactly A4: 1 px is 0.7497 pt */
const PDF_C = { ink: "#1C1B15", grey: "#5C5A50", body: "#3E3C35", intro: "#4A483F", rule: "#D9D7CE", yellow: "#F1C22D", brown: "#4D4220", paper: "#FAFAF7", white: "#FFFFFF" };
/* The fixed words, in one place. A line on the invoice: its short description, by the What they pay row it comes from. */
const PDF_WORDS = {
  sheet: "Invoice and agreement",
  next: "The booking email that sends these comes next.",
  older: "This client is on older terms. Check the dates before sending.",
  noAccount: "Add your account number on the tracker’s Settings tab, next to Account number.",
  linesOff: (lines, theirs) => "The invoice lines add to " + money(lines) + ", but the tracker’s total is " + money(theirs) + ". Check the booking in Details first.",
  oldScript: "The invoice can’t be made yet: the tracker’s script needs updating.",
  making: "Making the PDF…",
  failed: "Couldn’t make the PDF. Check your internet, then close this and try again.",
  gst: "Not GST registered, no GST charged.",
  gstBond: "Totals don’t include the bond. Not GST registered, no GST charged.",
  paidUp: "Paid in full, thank you",
  payAll: "Or pay your full hire now",
  /* version 69 (Aadil, 22 Dec): the bond on its own, never in a total */
  bondDue: "Separate from your hire. Pay it with your balance and it comes back within 7 days of your event.",
  bondAny: "Separate from your hire. Pay it any time before your event and it comes back within 7 days of your event.",      /* nothing left of the hire to pay it with */
  bondHeld: "Paid, thank you. It comes back within 7 days of your event.",
  bondBack: "Returned, thank you.",
  thanks: "Thank you for booking with us.",
  lockIn: "To lock in your date",              /* version 49: the deposit with no day to name (its hold has ended) */
  beforeEvent: "Before your event"
};
const PDF_NOTES = {
  "package": "Delivery, setup and pack-down, the vintage phone, soft lighting and every video sent to you.",
  "Custom board and screen": "Your board and screen, designed for your event.",
  "Highlight reel": "A short film of the best messages, edited for you.",
  "No power point": "Runs on its own battery, so it doesn’t need a power point.",
  "Host hours": "One of us stays with the guestbook and helps your guests.",
  "Extra hours": "More time for your guests to leave messages.",
  "Extra days": "The guestbook stays on for another day.",
  "Second event": "The guestbook at your second event.",
  "Travel fee": "For a venue outside Auckland.",
  "Discount": ""
};
/* How the hire agreement's package field names each paid extra: "Celebration hire, 3 hours, with a custom board design and a host for 2 hours". */
const PDF_WITH = { "Custom board and screen": () => "a custom board design", "Highlight reel": () => "a highlight reel", "No power point": () => "battery power",
  "Host hours": r => "a host for " + r.label.replace(/^A host, /, ""), "Extra hours": r => r.label, "Extra days": r => r.label, "Second event": () => "a second event" };

/* ---------- loading pdf-lib, fontkit and the fonts, the first time a PDF is made ---------- */
let pdfKitP = null;
function pdfKit() {
  if (!pdfKitP) pdfKitP = (async () => {
    const add = src => new Promise((done, fail) => { const s = document.createElement("script"); s.src = src; s.onload = done; s.onerror = () => fail(new Error("load")); document.head.appendChild(s); });
    if (!window.PDFLib) await add("vendor/pdf-lib/pdf-lib-1.17.1.min.js");
    if (!window.fontkit) await add("vendor/fontkit/fontkit-1.1.1.umd.min.js");
    const fonts = {};
    await Promise.all(Object.keys(PDF_FONTS).map(async w => { const r = await fetch("vendor/inter-tight/" + PDF_FONTS[w]); if (!r.ok) throw new Error("font"); fonts[w] = new Uint8Array(await r.arrayBuffer()); }));
    return { L: window.PDFLib, fontkit: window.fontkit, fonts };
  })().catch(x => { pdfKitP = null; throw x; });
  return pdfKitP;
}

/* ---------- a page to draw on, in the template's px, top down ---------- */
/** The ruler under the wordmark (a 500 × 57 box) and along the foot (936 × 34), as rectangles: the bar, then the marks. */
function pdfRuler(long) {
  const out = long ? [[0, 0, 936, 3.5]] : [[0, 0, 500, 6]], w = long ? 3.5 : 6;
  if (long) { for (let k = 0; k <= 61; k++) out.push([15 * k, 0, w, [33.5, 13.5, 23.5, 13.5][k % 4]]); out.push([932.5, 0, w, 33.5]); }
  else { out.push([0, 0, w, 57]); for (let k = 0; k <= 18; k++) out.push([22 + 25 * k, 0, w, [23, 39, 23, 57][k % 4]]); out.push([494, 0, w, 57]); }
  return { rects: out, w: long ? 936 : 500, h: long ? 34 : 57 };
}
async function pdfPage(bg, title) {
  const kit = await pdfKit(), L = kit.L, doc = await L.PDFDocument.create();
  doc.registerFontkit(kit.fontkit);
  const f = {}; for (const w of Object.keys(PDF_FONTS)) f[w] = await doc.embedFont(kit.fonts[w], { subset: true });
  const page = doc.addPage(PDF_A4);
  doc.setTitle(title); doc.setAuthor("What My Husband Builds"); doc.setCreator("wmhb app"); doc.setLanguage("en-NZ");
  const col = hex => L.rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  const Y = y => PDF_A4[1] - y * PDF_PT;
  const P = {
    dry: false,                                       /* true: measure only (to see whether a page fits), draw nothing */
    /** A line's width in px: its letters, plus the letter spacing after each. */
    width: (s, size, w, ls) => f[w || 500].widthOfTextAtSize(String(s), size * PDF_PT) / PDF_PT + (ls || 0) * [...String(s)].length,
    /** One line of text whose line box starts at top (px). o: size, weight, color, lh (the line box's height), ls, align, base (a baseline instead of top). */
    text(s, x, top, o) {
      o = o || {}; s = String(s == null ? "" : s); if (!s) return 0;
      const size = o.size || 14, w = o.weight || 500, lh = o.lh || size * 1.21, ls = o.ls || 0, wide = P.width(s, size, w, ls);
      const left = o.align === "right" ? x - wide : o.align === "center" ? x - wide / 2 : x;
      const base = o.base != null ? o.base : top + (lh - (PDF_ASC + PDF_DESC) * size) / 2 + PDF_ASC * size;
      if (P.dry) return wide;
      if (ls) page.pushOperators(L.setCharacterSpacing(ls * PDF_PT));
      page.drawText(s, { x: left * PDF_PT, y: Y(base), size: size * PDF_PT, font: f[w], color: col(o.color || PDF_C.ink) });
      if (ls) page.pushOperators(L.setCharacterSpacing(0));
      return wide;
    },
    /** Words broken into lines no wider than max (px); a word too long for a line is broken where it must be. */
    wrap(s, size, w, max, ls) {
      const out = [], fits = t => P.width(t, size, w, ls) <= max;
      String(s == null ? "" : s).split("\n").forEach(par => {
        let line = "";
        par.split(/\s+/).filter(Boolean).forEach(word => {
          const t = line ? line + " " + word : word;
          if (fits(t)) { line = t; return; }
          if (line) out.push(line);
          line = word;
          while (!fits(line) && line.length > 1) { let n = line.length - 1; while (n > 1 && !fits(line.slice(0, n))) n--; out.push(line.slice(0, n)); line = line.slice(n); }
        });
        if (line) out.push(line);
      });
      return out;
    },
    /** Wrapped text from top (px); gives back its height. */
    para(s, x, top, max, o) {
      o = o || {}; const size = o.size || 14, lh = o.lh || size * 1.21, lines = P.wrap(s, size, o.weight || 500, max, o.ls);
      lines.forEach((line, i) => P.text(line, x, top + i * lh, Object.assign({}, o, { lh })));
      return lines.length * lh;
    },
    /** A filled box (r = rounded corners), or a stroked one (o.line = its width). */
    box(x, top, w, h, color, r, line) {
      if (P.dry) return;
      if (!r && !line) { page.drawRectangle({ x: x * PDF_PT, y: Y(top + h), width: w * PDF_PT, height: h * PDF_PT, color: col(color) }); return; }
      const k = PDF_PT, i = line ? line / 2 : 0, W = (w - 2 * i) * k, H = (h - 2 * i) * k, R = Math.min(r || 0, w / 2, h / 2) * k;
      const path = "M" + R + " 0H" + (W - R) + "Q" + W + " 0 " + W + " " + R + "V" + (H - R) + "Q" + W + " " + H + " " + (W - R) + " " + H + "H" + R + "Q0 " + H + " 0 " + (H - R) + "V" + R + "Q0 0 " + R + " 0Z";
      page.drawSvgPath(path, Object.assign({ x: (x + i) * k, y: Y(top + i) }, line ? { borderColor: col(color), borderWidth: line * k } : { color: col(color) }));
    },
    ruler(x, top, w, h, long) { const r = pdfRuler(long), sx = w / r.w, sy = h / r.h; r.rects.forEach(([rx, ry, rw, rh]) => P.box(x + rx * sx, top + ry * sy, rw * sx, rh * sy, PDF_C.ink)); },
    /** The wmhb wordmark with its ruler: the word at (x, top), the ruler at (x + rx, top + ry), rw × rh. */
    mark(x, top, size, ls, rx, ry, rw, rh) { P.text("wmhb", x, top, { size, weight: 900, lh: size, ls }); P.ruler(x + rx, top + ry, rw, rh, false); },
    async blob() { return new Blob([await doc.save()], { type: "application/pdf" }); }
  };
  P.box(0, 0, PDF_W, PDF_H, bg);
  return P;
}
/** "$1,150.00", or "−$50.00" for a discount. */
const pdfMoney = n => (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "Saturday 19 Dec 2026" (long = "Saturday 19 December 2026"), "19 December 2026", "5 Dec 2026", "5 Dec". */
const pdfDay = (iso, long) => { const p = dParts(iso); return FULL_DAYS[new Date(ms(iso)).getUTCDay()] + " " + p.d + " " + (long ? MONTHS[p.m] : p.mo) + " " + p.y; };
const pdfLong = iso => { const p = dParts(iso); return p.d + " " + MONTHS[p.m] + " " + p.y; };
const pdfShort = (iso, year) => { const p = dParts(iso); return p.d + " " + p.mo + (year ? " " + p.y : ""); };
/** A file name that every phone and laptop accepts. */
const pdfFile = s => fileSafe(s) + ".pdf";

/* ---------- what the documents say, from the booking ---------- */
const pdfYes = v => addOnOn(v) ? "Yes" : "";
/** The booking as the Client is keen form's values (the tracker's headings), for keenPay. */
const pdfValues = b => ({ "Package": txt(b.pkg), "Custom price": b.customPrice, "Event type": txt(b.type), "Event date": txt(b.date),
  "Custom board and screen": pdfYes(b.customDesign), "Highlight reel": pdfYes(b.highlightReel), "No power point": pdfYes(b.noPowerPoint), "Second event": pdfYes(b.secondEvent),
  "Host": num(b.hostHours) > 0 ? "Yes" : "", "Host hours": num(b.hostHours), "Extra hours": num(b.extraHours), "Extra days": num(b.extraDays), "Travel fee": num(b.travelFee), "Discount": num(b.discount) });
/** Bookings up to INV-0008 were taken on older terms (FIRST_DEPOSIT_UP_TO, app.js). */
const pdfOlder = b => { const m = /^INV-(\d+)$/.exec(txt(b.invoice)); return !!m && +m[1] <= FIRST_DEPOSIT_UP_TO; };
const pdfVenue = b => [venueUnknown(b.venue) ? "" : txt(b.venue), txt(b.suburb)].filter(Boolean).join(", ");      /* version 58: "Not sure yet" never reaches a client */
const pdfInvoiceName = b => pdfFile(txt(b.invoice) + ", " + txt(b.client) + ", " + [(typeShown(b) || "event").toLowerCase(), b.date ? pdfShort(b.date, true) : ""].filter(Boolean).join(" "));
const pdfAgreementName = who => pdfFile("Hire agreement, " + who);
/**
 * The invoice's Hire total is the booking's own total on the tracker (Money!Q), so it never disagrees with the Money tab. Its lines
 * come from keenPay; when they don't add up to that total, no invoice is made, and the sheet says why. "" when they do.
 */
function pdfLinesOff(b) {
  const p = keenPay(pdfValues(b), true), lines = p.ready ? p.total : 0, theirs = num(b.total);
  return Math.abs(lines - theirs) < 0.005 ? "" : PDF_WORDS.linesOff(lines, theirs);
}
/**
 * When the balance is due: the date Money shows (moneyOf), or the form's; and whether the event is closer than its terms allow
 * (judged on the day the email went, or today before it goes). Close in, everything is due 48 hours after it goes, as a day
 * (version 49: named, never "within 48 hours"). told = what the client is told about the deposit (depositTold).
 */
function pdfDue(b, p) {
  const f = moneyOf(b), terms = f.termsDue || p.due, sent = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? b.invoiceSent : null, from = sent || todayIso();
  const closeIn = !!terms && terms <= from;
  return { due: closeIn ? addDays(from, 1) : terms, closeIn, told: depositTold(b) };      /* version 62: the day after, like the deposit */
}
/**
 * Version 49 (Aadil, 10 Dec): what the client reads about the deposit's day, the same in the email and on the invoice. A client
 * never sees a deposit day that has passed. kind: "soon" (close in: everything due on day), "held" (the date is held until day),
 * "free" (the hold has ended and the date is still free), "taken" (it has ended, and another booking that isn't cancelled has
 * paid its deposit for that date), "none" (the tracker has no hold days, so no day is named).
 */
function depositTold(b) {
  const h = moneyOf(b).hold;
  if (h.soon) return { kind: "soon", day: h.allDue };
  if (h.until && !h.ended) return { kind: "held", day: h.until };
  if (h.until) return { kind: dateTaken(b) ? "taken" : "free", day: null };
  return { kind: "none", day: null };
}
/** Another booking that isn't cancelled has this one's event date, with its deposit paid. */
function dateTaken(b) {
  const d = txt(b.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  return (S.data.bookings || []).some(o => o.row !== b.row && txt(o.client) && txt(o.date) === d && !isFree(o) && (f => !f.cancelled && ["deposit", "booked", "done"].includes(f.stage))(moneyOf(o)));
}
/* a hold day as the client reads it, with the year only when it isn't this year: "Thursday 17 December", "Thu 17 Dec", "17 Dec" */
const otherYear = iso => dParts(iso).y !== +todayIso().slice(0, 4);
/* version 69 review (Aadil, 22 Dec): a day more than 330 days after today has its year, so it never reads as next year's; and a
   balance day that has gone by while money is still owed reads as now (the event is close) */
const farOff = iso => iso > addDays(todayIso(), 330);
const dayGone = iso => !!iso && iso < todayIso();
const holdLong = iso => { const p = dParts(iso); return FULL_DAYS[new Date(ms(iso)).getUTCDay()] + " " + p.d + " " + MONTHS[p.m] + (otherYear(iso) ? " " + p.y : ""); };

/**
 * The invoice, from the booking as the tracker holds it. Issued is today until version 40 stores the day it is sent (so there
 * is no Updated line yet). An event closer than its terms allow (Aadil, 2 Dec): everything is due with the deposit, 48 hours after
 * the email goes, named as a day. Otherwise the deposit's row names the day the date is held until (version 49).
 */
function invoiceOf(b) {
  const p = keenPay(pdfValues(b), true), f = moneyOf(b), pay = S.data.pay || {}, { due, closeIn, told } = pdfDue(b, p);
  const total = num(b.total), received = f.received, deposit = f.deposit != null ? f.deposit : p.deposit, bondPaid = f.bond === "held" || f.bond === "back";
  const lines = p.rows.map(r => ({ title: r.key === "package" ? r.label + (b.date ? " (" + pdfLong(b.date) + ")" : "") : r.key === "Custom board and screen" ? "Custom board design" : r.label,
    note: r.key === "package" ? PDF_NOTES.package.replace(" and every", emIncluded(b, p, true).map(x => ", " + x.w).join("") + " and every") : PDF_NOTES[r.key] || "", amount: r.amount }));      /* version 58: what the package includes. shortcut: needs " and every" in PDF_NOTES.package, build the line from parts if those words change */
  const words = iso => dayGone(iso) ? "Now" : pdfDay(iso).replace(/^(\w{3})\w*/, "$1"), by = due ? words(due) : PDF_WORDS.beforeEvent, rows = [];      /* due: the day after the email goes when close in, as a day */
  if (received > 0) rows.push({ what: "Paid so far", note: ", " + (received >= total ? "in full" : deposit != null && received > deposit ? "your deposit and part of the balance" : deposit != null && received < deposit ? "part of your deposit" : "your deposit"), due: "Paid, thank you", amount: received, paid: true });
  const depositLeft = deposit == null ? 0 : Math.max(0, Math.min(deposit, total) - received), balance = Math.max(0, total - Math.max(received, deposit == null ? 0 : Math.min(deposit, total)));
  if (depositLeft > 0) rows.push({ what: received > 0 ? "Rest of the deposit" : "Deposit", note: "", due: told.kind === "soon" ? words(told.day) : told.day ? heldDay(told.day) : PDF_WORDS.lockIn, amount: depositLeft });      /* version 49: the day the date is held until (close in, the day everything is due, as the rows under it say it) */
  if (balance > 0) rows.push({ what: "Balance remaining", note: "", due: by, amount: balance });
  /* version 69 (Aadil, 22 Dec): the yellow box is the next thing to pay, not a sum, and the bond is never in it. Close in, the
     whole hire is due together. "Or pay your full hire now" only while the deposit is owing and there is a balance after it. */
  const left = Math.max(0, total - received), soon = told.day;
  const short = iso => dayGone(iso) ? "now" : pdfShort(iso, farOff(iso));
  const next = !left ? { label: PDF_WORDS.paidUp, amount: null } : closeIn ? { label: due ? "Due " + short(due) : PDF_WORDS.lockIn, amount: left }
    : depositLeft > 0 ? { label: soon ? "Deposit due " + pdfShort(soon, otherYear(soon)) : PDF_WORDS.lockIn, amount: depositLeft }
    : { label: due ? "Balance due " + short(due) : "Due " + PDF_WORDS.beforeEvent.toLowerCase(), amount: balance };
  const payAll = !closeIn && depositLeft > 0 && balance > 0 ? left : 0, bondOwed = p.bond != null && !bondPaid;
  const bond = p.bond == null ? null : { amount: p.bond, note: f.bond === "back" ? PDF_WORDS.bondBack : bondPaid ? PDF_WORDS.bondHeld : balance > 0 ? PDF_WORDS.bondDue : PDF_WORDS.bondAny };
  const last = balance > 0 ? "Pay your balance" + (!due ? " before your event" : dayGone(due) ? " now" : " by " + short(due)) + (bondOwed ? ", and your bond at the same time." : ".")
    : bondOwed ? "Pay your bond before your event." : left ? "" : "Everything is paid, thank you.";
  const first = told.kind === "held" ? "Pay your deposit by " + heldDay(told.day) + " to lock in your date. We’re holding it for you until then."      /* version 62: we never hold a date; version 69: until the day it names */
    : told.kind === "soon" ? "Pay your deposit " + (dayGone(told.day) ? "now" : "by " + heldDay(told.day)) + " to lock in your date." : told.kind === "free" ? "Your date is still free. Pay your deposit to lock it in."
    : told.kind === "taken" ? "Your deposit locks in your date." : "Pay your deposit to lock in your date.";
  const steps = [depositLeft > 0 || (deposit == null && !received) ? first : "Deposit received: your date is locked in.",
    venueUnknown(b.venue) || !txt(b.venue) ? "Tell us the venue and if there’s power nearby." : "",      /* version 62: only while the venue is unknown */
    last].filter(Boolean);
  return { number: txt(b.invoice), client: txt(b.client), email: txt(b.email), type: typeShown(b) || "", day: b.date ? pdfDay(b.date) : "Date to be confirmed", venue: pdfVenue(b),
    issued: pdfShort(todayIso(), true), lines, total, rows, next, payAll, bond, small: bond ? PDF_WORDS.gstBond : PDF_WORDS.gst, steps, closeIn,
    pay: { bank: txt(pay.bank), name: txt(pay.accountName), number: txt(pay.accountNumber) }, file: pdfInvoiceName(b) };
}

/** The agreement's clause 2 to 4 differ by kind of event (brief v39, section 3); the bond follows the package's Bond? column. */
function pdfClauses(a) {
  const bond = a.bond != null ? money(a.bond) : "", when = a.closeIn ? "with your deposit" : a.days != null ? kfSpan(a.days) + " before your event" : "before your event";
  return [
    ["Your booking", "Your non-refundable deposit locks in your date and comes off your total. Our prices are set for each type of event, so please tell us exactly what you're celebrating." +
      (bond ? " If it turns out to be something different (for example, a wedding booked as an engagement), your bond covers the difference, or we'll invoice you for it." : "")],
    ["Paying the balance", "Your full balance is due " + when + ". If it isn't paid by then, we may release your date." + (bond ? " Your " + bond + " refundable bond is separate from your hire and is due at the same time." : "")],      /* version 69: the bond on its own */
    ["Cancelling", "Cancel before your balance is due and we refund everything except your deposit. Cancel after that and your balance is non-refundable, unless we rebook your date, in which case we refund your balance." +
      (bond ? " Your bond is always refunded in full if you cancel." : "") + " If we ever have to cancel, we refund everything you've paid." +
      (a.wedding ? " Weddings can change date once for free with 3 months' notice, if we're free. If not, keep your date or cancel as above." : "")],
    bond ? ["The bond", "Your " + bond + " bond covers damage to our guestbook, phone, board, screen or lighting during your hire. If something is damaged, we use the bond towards the repair and send you photos and receipts. If any equipment is lost or stolen, or the damage costs more than your bond, you're responsible for the full cost of repair or replacement. This applies whether or not a bond has been paid. This doesn't include normal wear or damage caused by us. If everything comes back as it left, we return your bond in full within 7 days of your event."]
      : ["Equipment", "One of us hosts the whole time, so there is no bond. If any equipment is lost or damaged by your guests, you're responsible for the cost of repair or replacement."],
    ["On the day", "We arrive 30 minutes before your guests to set up, and your hours start when guests arrive. Please make sure we can get into the venue. Venues outside Auckland have a travel fee."],
    ["Power and location", "The guestbook needs a power point within 10 metres. Outside, it needs a flat spot with cover from rain and direct sun. Please check your venue is happy for us to set up, and tell us about any rules they have for outside suppliers. We'll confirm your setup with you before your event."],
    ["Your videos", "Every video message is sent to you within 48 hours of your event. Your download link stays active for 30 days, so please save everything to keep. Guests choose what they record, so we can't be responsible for what they say."],
    ["If something goes wrong", "If our equipment stops working, we'll fix it as quickly as we can. If it's down for more than 30 minutes, or messages are lost because of a fault with our equipment, we'll refund 25 to 50% of your hire depending on how much was lost. If you get no usable messages because of our equipment, we'll refund your hire in full. This doesn't cover problems caused by guests, the venue (such as a power cut) or anything outside our control. Our liability is limited to the amount you paid."],
    ["Sharing on social media", "We'd love to share a few clips. We'll ask you first, and only share guests who are happy to be shown."]
  ];
}
/** The hire agreement for a booking: its fields filled in, its clauses by its kind of event, and our name typed on our line. */
function agreementOf(b) {
  const p = keenPay(pdfValues(b), true), { due, closeIn } = pdfDue(b, p), date = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? b.date : null, pay = S.data.pay || {};
  const extras = p.rows.slice(1).filter(r => r.amount > 0 && PDF_WITH[r.key]).map(r => PDF_WITH[r.key](r));
  return { closeIn, bond: p.bond, wedding: p.kind === EVENT_KINDS[0], days: date && due ? Math.round((ms(date) - ms(due)) / DAY) : p.dueDays,
    fields: { client: txt(b.client), date: date ? pdfDay(date, true) : "", venue: pdfVenue(b) || "To be confirmed", pkg: p.rows[0].label + (extras.length ? ", with " + listAnd(extras) : ""), total: pdfMoney(num(b.total)) },      /* the tracker's total, as the invoice: the hire only (version 69) */
    signed: txt(pay.signedBy) ? txt(pay.signedBy) + ", " + pdfShort(todayIso(), true) : "", file: pdfAgreementName(txt(b.client)) };
}
/** A blank agreement for one kind of event (Prices, Hire agreements): its weeks and bond from that kind's packages. */
function blankAgreement(i) {
  const T = kfTerms(), kind = EVENT_KINDS[i], mine = Object.keys(T.packages).map(n => T.packages[n]).filter(p => kindOfPackage(p) === kind);
  const days = (mine.find(p => p.dueDays != null) || {}).dueDays;
  return { closeIn: false, bond: mine.some(p => p.bond) && T.bond != null ? T.bond : null, wedding: i === 0, days: days == null ? null : days,
    fields: { client: "", date: "", venue: "", pkg: "", total: "" }, signed: "", file: pdfAgreementName(KEEN_KIND_WORDS[i][1]) };
}

/* ---------- the invoice (invoice-template.dc.html) ---------- */
/* Tighter steps for an invoice with many lines: the lines' padding first, then the type, never under 12 px (9 pt). */
const PDF_TIGHT = [{ pad: 11, title: 15, note: 14, sched: 8 }, { pad: 7, title: 15, note: 14, sched: 6 }, { pad: 5, title: 14, note: 13, sched: 4 }, { pad: 3, title: 13, note: 12, sched: 3 }];
async function invoicePdf(v) {
  const P = await pdfPage(PDF_C.white, "Invoice " + v.number + ", " + v.client), foot = 1008.9;      /* the flow ends above the thank you (bottom padding 26) */
  let t = PDF_TIGHT[PDF_TIGHT.length - 1];
  for (const step of PDF_TIGHT) { P.dry = true; if (drawInvoice(P, v, step) <= foot) { t = step; break; } }
  P.dry = false; drawInvoice(P, v, t);
  P.text(PDF_WORDS.thanks, 56, 1018.9, { size: 16, weight: 800 });
  P.text("Please use the reference " + v.number + " for every payment.", 56, 1042.3, { size: 13, color: PDF_C.grey });
  P.ruler(56, 1072, 682, 25, true);
  return P.blob();
}
/** An email address in lines no wider than max (px), never broken inside a word (version 50): on one line when it fits, otherwise
    broken after the @, then before a dot; a piece that still doesn't fit has its line made smaller, in the same line height. */
function pdfEmailLines(P, s, size, w, max) {
  s = txt(s); const wide = (t, z) => P.width(t, z || size, w);
  if (!s) return [];
  if (wide(s) <= max) return [{ t: s, size }];
  const at = s.lastIndexOf("@"), halves = at > 0 && at < s.length - 1 ? [s.slice(0, at + 1), s.slice(at + 1)] : [s], out = [];
  halves.forEach(h => {
    let line = "";
    h.split(/(?=\.)/).forEach(bit => { if (line && wide(line + bit) > max) { out.push(line); line = bit; } else line += bit; });
    if (line) out.push(line);
  });
  return out.map(t => ({ t, size: wide(t) <= max ? size : Math.floor(size * max / wide(t) * 10) / 10 }));
}
/** Draws everything down to How to pay and Next steps; gives back where it ends (px). */
function drawInvoice(P, v, t) {
  const L = 56, R = 738, lh = 14 * 1.55, label = (s, x, y) => { P.text(s, x, y, { size: 13, weight: 700, color: PDF_C.grey, lh: 13 * 1.55 }); return 13 * 1.55 + 6; };
  /* the yellow band: the wordmark, the name under it, and "invoice" */
  P.box(0, 0, PDF_W, 165, PDF_C.yellow);
  P.mark(L, 32, 56, -5.7, 21, 64, 110, 13);
  P.text("What My Husband Builds", L, 123, { size: 15, weight: 600, color: PDF_C.brown });
  P.text("invoice", R, 72.2, { size: 88, weight: 900, lh: 74.8, ls: -4.4, align: "right" });
  /* From, Bill to and Event, Invoice details: three columns, 1.15fr 1fr 1fr with 28 px between */
  const fr = (682 - 56) / 3.15, X = [L, L + 1.15 * fr + 28, L + 2.15 * fr + 56], W = [1.15 * fr, fr, fr];
  let a = 189 + label("From", X[0], 189);
  a += P.para("What My Husband Builds", X[0], a, W[0], { size: 15, weight: 800, lh: 15 * 1.55 });
  ["Video guestbook hire", "Auckland, New Zealand", "team@wmhb.co.nz", "@whatmyhusbandbuilds"].forEach(s => { a += P.para(s, X[0], a, W[0], { lh }); });
  let b = 189 + label("Bill to", X[1], 189);
  b += P.para(v.client, X[1], b, W[1], { size: 15, weight: 800, lh: 15 * 1.55 });
  pdfEmailLines(P, v.email, 14, 500, W[1]).forEach(l => { P.text(l.t, X[1], b, { size: l.size, lh }); b += lh; });
  b += 14; b += label("Event", X[1], b);
  if (v.type) b += P.para(v.type, X[1], b, W[1], { lh });
  b += P.para(v.venue ? v.day + ", " + v.venue : v.day, X[1], b, W[1], { lh });
  if (!v.venue) b += P.para("Venue to be confirmed", X[1], b, W[1], { lh });      /* version 58: its own line, no comma after the day */
  let c = 189 + label("Invoice details", X[2], 189);
  [["Number", v.number, 700], ["Issued", v.issued, 500]].forEach(([k, val, w]) => { P.text(k, X[2], c, { lh, color: PDF_C.grey }); P.text(val, X[2] + W[2], c, { lh, weight: w, align: "right" }); c += lh + 2; });
  let y = Math.max(a, b, c) + 16;
  /* what is charged: one line for each thing, then the hire total */
  P.text("Description", L, y, { size: 13, weight: 700, color: PDF_C.grey, lh: 19.5 }); P.text("Amount (NZD)", R, y, { size: 13, weight: 700, color: PDF_C.grey, lh: 19.5, align: "right" });
  y += 19.5 + 10; P.box(L, y, 682, 2, PDF_C.ink); y += 2;
  v.lines.forEach(line => {
    const top = y + t.pad;
    let h = P.para(line.title, L, top, 508, { size: t.title, weight: 800, lh: t.title * 1.5 });
    if (line.note) h += 2 + P.para(line.note, L, top + h + 2, 508, { size: t.note, lh: t.note * 1.5, color: PDF_C.grey });
    P.text(pdfMoney(line.amount), R, top, { weight: 700, lh: t.note * 1.5, align: "right" });
    y = top + h + t.pad; P.box(L, y, 682, 1, PDF_C.rule); y += 1;
  });
  P.text("Hire total", L + 508, y + 12, { weight: 800, lh: 21, align: "right" }); P.text(pdfMoney(v.total), R, y + 12, { weight: 800, lh: 21, align: "right" });
  y += 12 + 21 + 12;
  /* the payment schedule */
  const H = { size: 13, weight: 700, color: PDF_C.grey, lh: 19.5 };
  P.text("Payment schedule", L, y, H); P.text("Due by", L + 382, y, H); P.text("Amount (NZD)", R, y, Object.assign({}, H, { align: "right" }));
  y += 19.5 + 8; P.box(L, y, 682, 2, PDF_C.ink); y += 2;
  v.rows.forEach(row => {
    const top = y + t.sched, w = P.text(row.what, L, top, { weight: 700, lh: 21 });
    if (row.note) P.text(row.note, L + w, top, { lh: 21, color: PDF_C.grey });
    P.text(row.due, L + 382, top, { lh: 21, color: row.paid ? PDF_C.grey : PDF_C.ink });
    P.text(pdfMoney(row.amount), R, top, { weight: 700, lh: 21, align: "right", color: row.paid ? PDF_C.grey : PDF_C.ink });
    y = top + 21 + t.sched; P.box(L, y, 682, 1, PDF_C.rule); y += 1;
  });
  /* what is due next, in the yellow box (version 69), the bond on its own to its left, and the small print */
  y += 14; const bx = R - 340, bw = bx - 24 - L;
  P.box(bx, y, 340, 60.3, PDF_C.yellow, 4);
  const amt = v.next.amount != null ? pdfMoney(v.next.amount) : "", room = 340 - 36 - (amt ? P.width(amt, 30, 900, -1) + 4 : 0);
  const two = P.width(v.next.label, 16, 800) > room && /^(.*?\bdue) (.+)$/i.exec(v.next.label);      /* version 69 review: a day with its year that would touch the amount goes under the words */
  if (two) two.slice(1).forEach((line, i) => P.text(line, bx + 18, y + 12 + i * 18.15, { size: 16, weight: 800, lh: 18.15 }));
  else P.text(v.next.label, bx + 18, y + 12, { size: 16, weight: 800, lh: 36.3 });
  if (amt) P.text(amt, R - 18, y + 12, { size: 30, weight: 900, lh: 36.3, ls: -1, align: "right" });
  let bondEnd = y;
  if (v.bond) { bondEnd += 10; bondEnd += P.para("Refundable bond, " + money(v.bond.amount), L, bondEnd, bw, { size: 15, weight: 800, lh: 15 * 1.55 }); bondEnd += P.para(v.bond.note, L, bondEnd, bw, { size: 13, lh: 13 * 1.55, color: PDF_C.grey }); }
  y += 60.3;
  if (v.payAll) { y += 8; P.text(PDF_WORDS.payAll, bx + 18, y, { size: 15, weight: 800, lh: 21 }); P.text(pdfMoney(v.payAll), R - 18, y, { size: 15, weight: 800, lh: 21, align: "right" }); y += 21; }
  y = Math.max(y + 8, bondEnd + 4); P.text(v.small, R, y, { size: 12, color: PDF_C.grey, align: "right" }); y += 12 * 1.21;
  /* How to pay and Next steps, in a ruled box */
  const top = y + 14, x1 = L + 1.5 + 26, cw = (682 - 3 - 52 - 24) / 2, x2 = x1 + cw + 24;
  let p1 = top + 1.5 + 16; P.text("How to pay", x1, p1, { size: 15, weight: 800, lh: 15 * 1.55 }); p1 += 15 * 1.55 + 8;
  const keys = [["Bank", v.pay.bank, 500], ["Account name", v.pay.name, 500], ["Account number", v.pay.number, 500], ["Reference", v.number, 700]], kw = Math.max(...keys.map(k => P.width(k[0], 14))) + 14;
  keys.forEach(([k, val, w]) => { P.text(k, x1, p1, { lh, color: PDF_C.grey }); p1 += P.para(val, x1 + kw, p1, cw - kw, { lh, weight: w }) + 2; });
  let p2 = top + 1.5 + 16; P.text("Next steps", x2, p2, { size: 15, weight: 800, lh: 15 * 1.55 }); p2 += 15 * 1.55 + 8;
  v.steps.forEach((s, i) => { P.text((i + 1) + ".", x2 + 18 - 6, p2, { lh, color: PDF_C.body, align: "right" }); p2 += P.para(s, x2 + 18, p2, cw - 18, { lh, color: PDF_C.body }); });
  const bottom = Math.max(p1 - 2, p2) + 16 + 1.5;
  P.box(L, top, 682, bottom - top, PDF_C.ink, 4, 1.5);
  return bottom;
}

/* ---------- the hire agreement (agreement-template.dc.html) ---------- */
const PDF_AGREE_TIGHT = [{ size: 13, lh: 1.45, gap: 10 }, { size: 12.5, lh: 1.4, gap: 8 }, { size: 12, lh: 1.38, gap: 6 }];
async function agreementPdf(a) {
  const P = await pdfPage(PDF_C.paper, "Hire agreement" + (a.fields.client ? ", " + a.fields.client : "")), sign = 982.5;
  let t = PDF_AGREE_TIGHT[PDF_AGREE_TIGHT.length - 1];
  for (const step of PDF_AGREE_TIGHT) { P.dry = true; if (drawAgreement(P, a, step) <= sign - 8) { t = step; break; } }
  P.dry = false; drawAgreement(P, a, t);
  /* the two signature lines, ours with our name and today typed on it */
  [["Client signature and date", 48, ""], ["What My Husband Builds, signature and date", 48 + 333 + 32, a.signed]].forEach(([words, x, typed]) => {
    if (typed) P.text(typed, x, 0, { size: 14, weight: 600, base: sign + 32 });
    P.box(x, sign + 40, 333, 1.5, PDF_C.ink); P.text(words, x, sign + 49.5, { size: 12, weight: 700 });
  });
  P.ruler(48, 1058.5, 698, 10, true);
  P.text("We bring one guestbook to one event per date.", 48, 1078.5, { size: 12, weight: 800 });
  P.text("team@wmhb.co.nz, @whatmyhusbandbuilds, Auckland and Hamilton", 746, 1078.5, { size: 12, color: PDF_C.grey, align: "right" });
  return P.blob();
}
function drawAgreement(P, a, t) {
  const L = 48;
  /* the title, the line under it, and the wordmark on the right */
  const hire = P.text("Hire ", L, 32, { size: 60, weight: 900, lh: 54, ls: -3 });
  P.text("agreement", L + hire + 4, 32, { size: 60, weight: 900, lh: 54, ls: -3 });
  const intro = P.para("Video guestbook hire in Auckland and Hamilton. Please read this before you pay your deposit. Paying your deposit means you agree to these terms.", L, 96, 560, { size: 13, lh: 13 * 1.45, color: PDF_C.intro });
  P.mark(614, 36, 49, -5, 18, 56, 97, 11);
  /* the yellow box of fields: client, date and venue; package and hours (two wide) and the total */
  const top = Math.max(96 + intro, 103) + 16, cw = (698 - 40 - 48) / 3, fx = [L + 20, L + 20 + cw + 24, L + 20 + 2 * (cw + 24)];
  P.box(L, top, 698, 116.4, PDF_C.yellow, 4);
  const field = (label, value, x, y, w) => {
    P.text(label, x, y, { size: 10.5, weight: 700, ls: 0.8 });
    const line = y + 12.7 + 20; P.box(x, line, w, 1.5, PDF_C.ink);
    if (!value) return;
    let size = 13; while (size > 12 && P.width(value, size, 600) > w) size -= 0.5;
    const rows = P.width(value, size, 600) <= w ? [value] : P.wrap(value, size, 600, w).slice(0, 2);
    rows.forEach((r, i) => P.text(r, x, 0, { size, weight: 600, base: line - 4 - (rows.length - 1 - i) * (size + 2) }));
  };
  const f = a.fields, r1 = top + 16, r2 = r1 + 34.2 + 14;
  field("CLIENT NAME", f.client, fx[0], r1, cw); field("EVENT DATE", f.date, fx[1], r1, cw); field("VENUE", f.venue, fx[2], r1, cw);
  field("PACKAGE AND HOURS", f.pkg, fx[0], r2, 2 * cw + 24); field("TOTAL", f.total, fx[2], r2, cw);
  /* version 69: the bond on its own line under the box, never in the total */
  if (a.bond != null) P.text("Refundable bond: " + money(a.bond) + ", separate from the hire", L, top + 116.4 + 10, { size: 13, weight: 700, lh: 18 });
  /* the nine clauses, numbered as they fall: 1 to 4 on the left, 5 to 9 on the right */
  const clauses = pdfClauses(a), y0 = top + 116.4 + (a.bond != null ? 38 : 18), colX = [L, L + 333 + 32], ends = [y0, y0];
  clauses.forEach(([title, words], i) => {
    const c = i < 4 ? 0 : 1, x = colX[c], y = ends[c] + (ends[c] > y0 ? t.gap : 0);
    P.box(x, y, 22, 22, PDF_C.yellow, 3); P.text(String(i + 1), x + 11, y, { size: 12, weight: 900, lh: 22, align: "center" });
    const h = P.para(title, x + 34, y, 299, { size: 15, weight: 800, lh: 15 * 1.45, ls: -0.2 });
    ends[c] = y + h + 2 + P.para(words, x + 34, y + h + 2, 299, { size: t.size, lh: t.size * t.lh, color: PDF_C.body });
  });
  return Math.max(ends[0], ends[1]);
}

/* ---------- the sheet: Invoice and agreement (from the client's card), or one blank agreement (from Prices) ---------- */
let pd = null;            /* { title, sub, older, note, items: [{ key, name, make, stop, blob, url, error }] } */
const pdCanShare = () => matchMedia("(pointer:coarse)").matches && !!navigator.canShare;
function pdHtml() {
  const row = (it, i) => "<div class=\"pd-row wm-card\" data-pd=\"" + it.key + "\"><div class=\"pd-top\"><span class=\"pd-chip\" aria-hidden=\"true\">PDF</span><span class=\"pd-name\">" + esc(it.name) + "</span></div>" +
    (it.stop ? "<p class=\"warn soft pd-stop\">" + esc(it.stop) + "</p>" : it.error ? "<p class=\"warn soft pd-stop\" role=\"alert\">" + esc(it.error) + "</p>" : !it.url ? "<p class=\"pd-wait\" role=\"status\">" + PDF_WORDS.making + "</p>" :
      "<div class=\"ds-two pd-two\"><a class=\"btn big pd-open\" href=\"" + it.url + "\" target=\"_blank\" rel=\"noopener\" data-fid=\"pd-open-" + it.key + "\" aria-label=\"Open " + esc(it.name) + "\">Open</a>" +
      "<button class=\"btn big pd-share\" type=\"button\" data-do=\"pd-share\" data-i=\"" + i + "\" data-fid=\"pd-share-" + it.key + "\" aria-label=\"" + (pdCanShare() ? "Share " : "Download ") + esc(it.name) + "\">" + (pdCanShare() ? "Share" : "Download") + "</button></div>") + "</div>";
  return "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(pd.title) + "</h2><p class=\"sub\">" + esc(pd.sub) + "</p>" +
    (pd.older ? "<p class=\"warn soft pd-older\">" + PDF_WORDS.older + "</p>" : "") + (pd.head ? pd.head() : "") + (pd.hideItems && pd.hideItems() ? "" : pd.items.map(row).join("")) + (pd.foot ? pd.foot() : "") + (pd.note ? "<p class=\"dnote left\">" + pd.note + "</p>" : "") +      /* head, foot: the booking email's parts (version 40, email.js) */
    "<p class=\"err\" id=\"err\" role=\"alert\"></p>";
}
function pdDraw() { if (!pd) return; if (dlg.open && sheetKind === "docs") keepFocus(() => show("docs", pdHtml())); else { show("docs", pdHtml()); focusQuietly($("#dlg-title", dlg)); } dlg.setAttribute("aria-label", pd.title); if (pd.after) pd.after(); }
/* each PDF is made as the sheet opens, and drawn in once it is ready */
const pdMake = async it => {
  if (it.stop) return;
  try { it.blob = await it.make(); it.url = URL.createObjectURL(it.blob); } catch (e) { it.error = PDF_WORDS.failed; }
  if (pd && pd.items.includes(it)) pdDraw(); else if (it.url) URL.revokeObjectURL(it.url);
};
function pdOpen(x) { pdDone(); pd = x; pdDraw(); pd.items.forEach(pdMake); }
/** Version 69: the PDFs made again (the booking email's due day changed on its sheet). */
function pdRemake() {
  if (!pd) return;
  pd.items = pd.items.map(it => { if (it.url) URL.revokeObjectURL(it.url); return { key: it.key, name: it.name, stop: it.stop, make: it.make }; });
  pd.items.forEach(pdMake);
}
function pdDone() { if (pd) pd.items.forEach(it => { if (it.url) setTimeout(() => URL.revokeObjectURL(it.url), 60000); }); pd = null; }
SHEETS.docs = { closed() { pdDone(); } };
/** The card's Invoice and agreement: both PDFs for the booking, made as the sheet opens. */
function openDocs(row) {
  const b = bookingAt(row); if (!b || isFree(b)) return;                 /* a free event has no invoice or agreement (version 46) */
  const pay = S.data.pay;
  pdOpen({ title: PDF_WORDS.sheet, sub: txt(b.client) + ", " + txt(b.invoice), older: pdfOlder(b), note: PDF_WORDS.next, items: [
    { key: "invoice", name: pdfInvoiceName(b), stop: !pay ? PDF_WORDS.oldScript : !txt(pay.accountNumber) ? PDF_WORDS.noAccount : pdfLinesOff(b), make: () => invoicePdf(invoiceOf(b)) },
    { key: "agreement", name: pdfAgreementName(txt(b.client)), make: () => agreementPdf(agreementOf(b)) }] });
}
/** Prices' Hire agreements: one kind's agreement, blank. */
function openBlankAgreement(i) {
  const a = blankAgreement(i);
  pdOpen({ title: "Hire agreement", sub: KEEN_KIND_WORDS[i][1] + ", blank", items: [{ key: "blank", name: a.file, make: () => agreementPdf(a) }] });
}
Object.assign(TAPS, {
  "pd-share": async el => {
    const it = pd && pd.items[+el.dataset.i]; if (!it || !it.blob) return;
    const how = await handOver([{ name: it.name, blob: it.blob }]);              /* the share sheet on a phone, a download on a laptop */
    if (how === "saved") toast("Saved " + it.name + " to your downloads.");
    else if (how === "blocked") { const err = $("#err", dlg); if (err) err.textContent = "The share sheet didn’t open. Tap Share again."; }
  },
  "pd-blank": el => openBlankAgreement(+el.dataset.i)
});
