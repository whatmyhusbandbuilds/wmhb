"use strict";
/* wmhb app: the booking email (version 40, stage 7 part 3 of 4). The card's Booking email opens a sheet with the email as it will
   read and its two PDFs (pdf.js); Put it in Gmail drafts sends the words and the PDFs to the tracker's script, which makes a draft
   in the business account's Gmail. Nothing here or there sends it: Aadil checks it in Gmail and presses send. The numbers are the
   invoice's (keenPay for what is charged, the tracker's total, moneyOf for what is paid); the sign-off's name and phone come from
   the tracker's Settings tab with the read (S.data.pay), never from this file. */

const EMAIL_WORDS = {
  sheet: "Booking email",
  button: "Put it in Gmail drafts",
  under: "You check it in Gmail and press send. The app never sends.",
  noEmail: who => "Add " + who + "’s email in Details first.",
  notApproved: "Gmail isn’t approved yet. Ask Claude chat for the two-minute steps.",
  oldScript: "The booking email can’t be made yet: the tracker’s script needs updating.",
  again: who => "There’s already a draft for " + who + " in Gmail. Make another?",
  saving: "Putting it in Gmail drafts…",
  done: who => "The booking email for " + who + " is in Gmail drafts. Check it there and press send.",
  pillDraft: "Booking email: draft in Gmail",
  pillNone: "No booking email yet",
  pillSent: iso => "Invoice sent " + dParts(iso).d + " " + dParts(iso).mo,
  logo: "https://wmhb.co.nz/assets/email-logo.png"
};
/* what the email calls each kind of event: "Thanks for choosing us for your birthday" */
const EMAIL_EVENT = { "Wedding": "wedding", "Engagement party": "engagement party", "Birthday": "birthday", "Anniversary": "anniversary", "Baby shower": "baby shower",
  "Other celebration": "celebration", "Brand / corporate": "event", "Expo / show": "show", "Market / fair": "market" };
/** Version 68: the enquiry alert's subject, which the client sees on our reply in its chain; a new email gets it too.
    "Ella Smith: video guestbook for your wedding, 10 April 2027", without the day when there is none. */
const emailSubject = b => { const p = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? dParts(b.date) : null;
  return txt(b.client) + ": video guestbook for your " + (EMAIL_EVENT[txt(b.type)] || "event") + (p ? ", " + p.d + " " + MONTHS[p.m] + " " + p.y : ""); };
/** The card's pill: where the booking email is up to (card-pill.png). */
const emailPill = b => isFree(b) ? "" : bookedOffered(b) ? (/^\d{4}-\d{2}-\d{2}$/.test(txt(b.bookedSent)) ? BOOKED_WORDS.pillSent(b.bookedSent) : txt(b.bookedDraft) ? BOOKED_WORDS.pillDraft : BOOKED_WORDS.pillReady)      /* version 41 */
  : /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? EMAIL_WORDS.pillSent(b.invoiceSent) : txt(b.emailDraft) ? EMAIL_WORDS.pillDraft : txt(b.invoice) && !moneyOf(b).cancelled ? EMAIL_WORDS.pillNone : "";      /* version 50: says so when there is none */
const emMoney = n => Number.isInteger(n) ? money(n) : pdfMoney(n);

/**
 * The booking email for a booking: {to, subject, html, plain, first}. Version 50: the words Aadil approved for a first email (his
 * own, 10 Dec), sendable as it is, since Book makes it by itself. What is charged, paid and due is the invoice's, so the email and
 * its invoice say the same.
 */
function bookingEmail(b) {
  const p = keenPay(pdfValues(b), true), f = moneyOf(b), pay = S.data.pay || {}, { due, closeIn, told } = pdfDue(b, p), total = num(b.total), received = f.received;
  const first = calendarName(txt(b.client)), deposit = f.deposit != null ? f.deposit : p.deposit, inv = txt(b.invoice);
  const what = EMAIL_EVENT[txt(b.type)] || "event", date = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? pdfDay(b.date, true) : "", venue = pdfVenue(b);
  const bondPaid = f.bond === "held" || f.bond === "back", bond = p.bond != null && !bondPaid ? p.bond : null;
  const paid = deposit != null && received >= deposit, owing = deposit != null && !paid, together = closeIn && owing;
  const balance = Math.max(0, total - Math.max(received, deposit == null ? 0 : Math.min(deposit, total)));
  const name = sameWords(b.pkg, "Custom") ? "" : txt(b.pkg), board = emIncluded(b, p).some(x => x.k === "board");
  /* version 50 (Aadil, 10 Dec): the words he approved; each line is a list of pieces, plain words or [words] for bold */
  const blocks = [
    { p: ["Hi " + first + ","] },
    { p: ["Thank you so much for booking our video guestbook for your " + what + (date ? " on " + date : "") + (venue ? " at " + venue : "") + ". We’re so excited to be part of it."] },
    { h: name ? "Your " + name + " package" : "Your package" },
    { ul: [emHoursLine(b), emIncludedLine(b, p), emPriceLine(b, p, name)].filter(Boolean) },
    venue ? null : { p: ["Once your venue is confirmed, just let us know so we can plan your setup."] },      /* version 58 */
    { h: "To lock in your date" }
  ].filter(Boolean);
  const lock = [];
  /* version 62 (Aadil, 17 Dec): we never hold a date. The deposit is due the day after the email, in his approved words; "tomorrow"
     only when that day is the day after the email is made (today before it goes) */
  const open = "Until it’s paid, the date is still open to other bookings, so once you’ve paid, just reply with a screenshot and we’ll confirm your date is locked in.";
  if (together) lock.push(["Your event is close, so your deposit" + (bond != null ? ", balance and bond are all" : " and balance are both") + " due by ", [holdLong(due)], ": ", [emMoney(Math.max(0, total - received) + (bond || 0))], " in total. " + open]);
  else {
    const dueDay = told.kind === "held" && told.day ? told.day : null, from = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? b.invoiceSent : todayIso();
    const dueWords = dueDay ? (dueDay === addDays(from, 1) ? [", due tomorrow (", [holdLong(dueDay)], ")."] : [", due ", [holdLong(dueDay)], "."]) : ["."];
    if (deposit != null) lock.push(paid ? ["Deposit: ", [emMoney(deposit)], ", received, thank you. Your date is locked in."]
      : ["Deposit: ", [emMoney(deposit)]].concat(dueWords, [" It locks in your date and comes off your total." + (told.kind === "taken" ? "" : " " + open)]));
    const span = !closeIn && due && date ? Math.round((ms(b.date) - ms(due)) / DAY) : null;
    const when = due ? [" by ", [pdfDay(due, true)]].concat(span > 0 ? [", " + kfSpan(span) + " before your " + what] : []).concat(["."]) : [" before your " + what + "."];
    if (balance > 0) lock.push(["Balance: ", [emMoney(balance)]].concat(bond != null ? [" and a ", [emMoney(bond)], " refundable bond"] : [], when));
    else if (bond != null) lock.push(["A ", [emMoney(bond)], " refundable bond"].concat(when));
  }
  blocks.push({ ul: lock });
  /* version 62: How to pay, from the tracker's Settings tab (the same as the invoice's), whenever anything is still to pay */
  const toPay = owing || balance > 0 || bond != null;
  if (toPay) {
    blocks.push({ h: "How to pay" });
    blocks.push({ ul: [txt(pay.bank) ? "Bank: " + txt(pay.bank) : "", txt(pay.accountName) ? "Account name: " + txt(pay.accountName) : "", txt(pay.accountNumber) ? "Account number: " + txt(pay.accountNumber) : "",
      ["Reference: ", [inv], " (please use this for every payment)"]].filter(Boolean) });
  }
  if (board) blocks.push({ p: [paid ? "Sara will be in touch about your custom board and screen design." : "Once your deposit is in, Sara will be in touch about your custom board and screen design."] });
  blocks.push({ p: ["I’ve attached your invoice (" + inv + ") and the hire agreement."] });
  blocks.push({ p: ["Any questions at all, just reply here."] });
  const out = emailRender(blocks, pay);
  return { to: txt(b.email), subject: emailSubject(b), html: out.html, plain: out.plain, first };
}
/** The hours line: "6:30 pm to 9:30 pm, starting when your guests arrive", or "Up to 6 hours, …" with no start time. The hours are
    the booking's own (Event day Hours, extra hours counted), or the package's when the tracker has none yet. */
function emHoursLine(b) {
  const e = b.eventDay || {}, pkg = kfTerms().packages[txt(b.pkg)] || null, start = clockOf(e.startTime);
  const hours = num(e.hours) > 0 ? num(e.hours) : pkg && pkg.hours ? pkg.hours + Math.abs(num(b.extraHours)) : 0;
  if (start && hours > 0) return dkClockWords(start) + " to " + dkClockWords(clockAfter(start, hours)) + ", starting when your guests arrive";      /* "6:30 pm to 9:30 pm" */
  if (hours > 0) return "Up to " + kfPlural(hours, "hour") + ", starting when your guests arrive";
  return start ? "From " + dkClockWords(start) + ", when your guests arrive" : "";
}
/** What the booking includes beyond the guestbook itself: the package's Prices ticks and the extras paid for, in the app's words. A
    Custom package ticks every heading on Prices, so only what is on the booking counts. Never battery power, never table cards.
    own (version 58, the invoice's package line): the package's own ticks only, since paid extras have their own invoice lines. */
function emIncluded(b, p, own) {
  const v = pdfValues(b), pkg = kfTerms().packages[txt(b.pkg)] || null, custom = sameWords(b.pkg, "Custom");
  const on = (x, flag) => (!custom && kfIncluded(pkg, x.name)) || !own && (flag || p.rows.some(r => r.key === x.key && r.amount > 0));
  return [
    { k: "board", w: "a custom board and screen design", on: on(KEEN_EXTRAS[0], v["Custom board and screen"] === "Yes") },
    { k: "reel", w: "a highlight reel", on: on(KEEN_EXTRAS[1], v["Highlight reel"] === "Yes") },
    { k: "host", w: "a host", on: on(KEEN_EXTRAS[3], v["Host"] === "Yes" && kfNum(v["Host hours"]) > 0) },
    { k: "second", w: "a second event", on: on(KEEN_SECOND, v["Second event"] === "Yes") }
  ].filter(x => x.on);
}
function emIncludedLine(b, p) {
  const items = emIncluded(b, p).map(x => x.w);
  return "Delivery and setup, the vintage phone, soft lighting" + (items.length ? ", " + items.join(", ") : "") + " and every video";
}
/* how each invoice line is named in the price line */
const EM_LINE = { "Custom board and screen": () => "custom board and screen", "Highlight reel": () => "highlight reel", "No power point": () => "battery power", "Host hours": () => "host",
  "Extra hours": r => r.label.toLowerCase(), "Extra days": r => r.label.toLowerCase(), "Second event": () => "second event", "Travel fee": () => "travel" };
/** The invoice's own lines joined the way the total is made: "Keepsake $650 + travel $60 = $710", or "Forever: $895" for one line. */
function emPriceLine(b, p, name) {
  const rows = p.rows.filter(r => r.amount !== 0 || r.key === "package"), total = num(b.total), pk = name || "Custom";
  if (rows.length <= 1) return [pk + ": ", [emMoney(total)]];
  const out = [pk + " ", [emMoney(rows[0].amount)]];
  rows.slice(1).forEach(r => { if (r.amount < 0) out.push(" less ", [emMoney(-r.amount)]); else out.push(" + " + (EM_LINE[r.key] ? EM_LINE[r.key](r) : r.label.toLowerCase()) + " ", [emMoney(r.amount)]); });
  return out.concat([" = ", [emMoney(total)]]);
}
/** "+64215550100" from "021 555 0100". */
const emTel = v => { const d = txt(v).replace(/[^\d+]/g, ""); return /^\+/.test(d) ? d : /^0/.test(d) ? "+64" + d.slice(1) : d; };
/**
 * Any client email's body (version 50): the 600 px wrapper; blocks of {p: line} (a paragraph), {h: words} (a bold heading
 * paragraph) or {ul: [lines]} (a list); then "Thanks," and the signature Gmail's own makes (Aadil's: the logo on the left by its
 * link, a yellow line down the middle, the Settings tab's name and phone on the right). The same words as plain text, with the
 * signature's plain lines. Each line is a list of pieces: plain words, or [words] for bold. The logo is a link, never a file.
 */
function emailRender(blocks, pay) {
  const name = txt(pay.signedBy), phone = txt(pay.phone);
  const pieces = line => Array.isArray(line) ? line : [line];      /* a line of plain words alone may come as a string */
  const html = line => pieces(line).map(x => Array.isArray(x) ? "<b>" + esc(x[0]) + "</b>" : esc(x)).join(""), plain = line => pieces(line).map(x => Array.isArray(x) ? x[0] : x).join("");
  const P = "<p style=\"margin:0 0 14px\">";
  const part = k => k.p ? P + html(k.p) + "</p>" : k.h ? P + "<b>" + esc(k.h) + "</b></p>" : k.ul && k.ul.length ? "<ul style=\"margin:0 0 14px;padding-left:22px\">" + k.ul.map(l => "<li style=\"margin:0 0 4px\">" + html(l) + "</li>").join("") + "</ul>" : "";
  /* version 62: one <div> per line, never <br>: the Gmail phone app keeps a cell of divs together, but splits a cell of <br> lines */
  const details = [name ? "<div style=\"font-size:16px;line-height:22px;color:#1c1b15;font-weight:bold\">" + esc(name) + "</div>" : "", "<div style=\"color:#1c1b15;font-weight:bold\">What My Husband Builds</div>", "<div style=\"font-size:12px\">Video guestbook hire, Auckland and Hamilton</div>",
    phone ? "<div><a href=\"tel:" + esc(emTel(phone)) + "\" style=\"color:#1c1b15;text-decoration:none\">" + esc(phone) + "</a></div>" : "", "<div><a style=\"color:#1c1b15;text-decoration:none\" href=\"mailto:team@wmhb.co.nz\">team@wmhb.co.nz</a></div>",
    "<div><a href=\"https://www.instagram.com/whatmyhusbandbuilds/\" style=\"color:#1c1b15;text-decoration:none;font-weight:bold\">@whatmyhusbandbuilds</a> on Instagram</div>"].filter(Boolean).join("");
  const signature = "<table style=\"border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;color:#1c1b15\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tbody><tr>" +
    "<td style=\"padding:0 14px 0 0;vertical-align:middle\"><a href=\"https://wmhb.co.nz\"><img style=\"display:block;width:116px;height:116px;border:0\" src=\"" + EMAIL_WORDS.logo + "\" width=\"116\" height=\"116\" alt=\"What My Husband Builds\"></a></td>" +
    "<td style=\"border-left:3px solid #f1c22d;padding:0 0 0 14px;vertical-align:middle;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;color:#5c5a50\">" + details + "</td></tr></tbody></table>";
  const body = "<div style=\"max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#1C1B15\">" + blocks.map(part).join("") + P + "Thanks,</p>" + signature + "</div>";
  const sign = [name, "What My Husband Builds", "Video guestbook hire, Auckland and Hamilton", phone, "team@wmhb.co.nz", "@whatmyhusbandbuilds on Instagram"].filter(Boolean);
  const text = blocks.map(k => k.p ? plain(k.p) : k.h ? k.h : k.ul && k.ul.length ? k.ul.map(l => "- " + plain(l)).join("\n") : "").filter(Boolean).join("\n\n") + "\n\nThanks,\n\n" + sign.join("\n") + "\n";
  return { html: body, plain: text };
}

/* ---------- You're booked (version 41, stage 7 part 4): once the deposit is in, a draft reply in the booking email's thread ----------
   With the updated invoice (what has been paid, what is still owing) and nothing else. With no sent booking email, the script
   makes a new draft with its own subject instead. Never sent: Aadil sends it from Gmail. */
const BOOKED_WORDS = {
  sheet: "You’re booked", action: "You’re booked email",
  subjectNew: "You’re booked: your wmhb video guestbook", subjectReply: b => "Re: " + emailSubject(b),
  again: who => "There’s already a You’re booked draft for " + who + " in Gmail. Make another?",
  done: who => "The You’re booked email for " + who + " is in Gmail drafts. Check it there and press send.",
  pillReady: "You’re booked: ready to make", pillDraft: "You’re booked: draft in Gmail",
  pillSent: iso => "You’re booked: sent " + dParts(iso).d + " " + dParts(iso).mo
};
/** You're booked is offered once the deposit is in (the booking has moved on from Waiting on deposit), while the event is to come. */
const bookedOffered = b => { const f = moneyOf(b); return !f.free && !f.cancelled && f.stage !== "waiting" && !f.past; };      /* a free event has no emails (version 46) */
/** The You're booked email: {to, subject, html, plain, first}. Paid in full: "you're all paid up", and the bond only if still owed. */
function bookedEmail(b) {
  const p = keenPay(pdfValues(b), true), f = moneyOf(b), pay = S.data.pay || {}, total = num(b.total), received = f.received;
  const first = calendarName(txt(b.client)), owing = Math.max(0, total - received), bond = p.bond != null && f.bond !== "held" && f.bond !== "back" ? p.bond : null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? pdfDay(b.date, true) : "your date", due = f.balanceDue;
  const paras = [["Hi " + first + ","], owing <= 0 ? ["Thanks, we’ve received your payment of ", [emMoney(received)], ", so you’re all paid up."]
    : ["Thanks, we’ve received your " + (f.deposit != null && Math.abs(received - f.deposit) < 0.005 ? "deposit" : "payment") + " of ", [emMoney(received)], ", so " + date + " is locked in for you."]];
  const owed = (owing > 0 ? ["balance ", [emMoney(owing)]] : []).concat(owing > 0 && bond != null ? [" and "] : [], bond != null ? ["refundable bond ", [emMoney(bond)]] : []);
  const list = (owed.length ? [["Still to pay: "].concat(owed, due ? [", by ", [pdfDay(due, true)]] : [], [" (use the bank details on the invoice with the reference ", [txt(b.invoice)], ")"])] : [])
    .concat([["Your updated invoice is attached."]]);
  const out = emailRender(paras.map(l => ({ p: l })).concat([{ ul: list }, { p: ["Sara will be in touch about your board design."] }]), pay);      /* version 50: the same signature as the booking email */
  return { to: txt(b.email), subject: txt(b.emailThread) && txt(b.invoiceSent) ? BOOKED_WORDS.subjectReply(b) : BOOKED_WORDS.subjectNew, html: out.html, plain: out.plain, first };
}

/* ---------- the sheet (booking-email.png): the email, its two PDFs (pdf.js's rows, with Open and Share), and the button ---------- */
/** Why the button can't show, or "": no email, the invoice can't be made (its row says why), Gmail not approved, an older script. */
function emailStop(b, invoiceStop) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt(b.email))) return EMAIL_WORDS.noEmail(txt(b.client));
  if (invoiceStop) return " ";                                              /* the invoice's row already says why */
  if (S.data.gmail == null) return EMAIL_WORDS.oldScript;
  if (!S.data.gmail) return EMAIL_WORDS.notApproved;
  return "";
}
/* the two emails' sheets differ in their words, their call and their PDFs: the booking email has both, You're booked the invoice only */
const EMAIL_KINDS = {
  booking: { title: () => EMAIL_WORDS.sheet, make: b => bookingEmail(b), fn: "createBookingDraft", has: b => txt(b.emailDraft), again: w => EMAIL_WORDS.again(w), done: w => EMAIL_WORDS.done(w), agreement: true },
  booked: { title: () => BOOKED_WORDS.sheet, make: b => bookedEmail(b), fn: "createBookedDraft", has: b => txt(b.bookedDraft), again: w => BOOKED_WORDS.again(w), done: w => BOOKED_WORDS.done(w), agreement: false }
};
function openBookingEmail(row) { openEmailSheet(row, "booking"); }
function openBookedEmail(row) { openEmailSheet(row, "booked"); }      /* version 41 */
function openEmailSheet(row, kind) {
  const b = bookingAt(row); if (!b) return;
  const K = EMAIL_KINDS[kind], pay = S.data.pay, e = K.make(b), invoiceStop = !pay ? PDF_WORDS.oldScript : !txt(pay.accountNumber) ? PDF_WORDS.noAccount : pdfLinesOff(b);
  const state = { row, id: b.id, kind, ask: false, saving: false, stop: emailStop(b, invoiceStop) };
  pdOpen({ title: K.title(), sub: txt(b.client) + ", " + txt(b.invoice), older: pdfOlder(b), email: state, items: [
      { key: "invoice", name: pdfInvoiceName(b), stop: invoiceStop, make: () => invoicePdf(invoiceOf(b)) }].concat(K.agreement ?
      [{ key: "agreement", name: pdfAgreementName(txt(b.client)), make: () => agreementPdf(agreementOf(b)) }] : []),
    head: () => emailTakenNote(b, kind) + "<div class=\"em-head wm-card\"><div class=\"em-kv\"><span>To</span><b>" + esc(e.to || "No email yet") + "</b></div><div class=\"em-kv\"><span>Subject</span><b>" + esc(e.subject) + "</b></div></div>" +
      "<div class=\"em-card\" aria-label=\"The email as it will read\">" + emPreview(e.html) + "</div>",
    foot: () => {
      const s = state, ready = pd && pd.items.every(it => it.blob);
      if (s.stop.trim()) return "<p class=\"warn soft em-stop\">" + esc(s.stop) + "</p>";
      if (s.stop) return "";
      if (s.ask) return "<p class=\"em-ask\" role=\"status\">" + esc(K.again(e.first)) + "</p><div class=\"ds-two\"><button class=\"btn big\" type=\"button\" data-do=\"em-yes\" data-fid=\"em-yes\">Make another</button><button class=\"btn line\" type=\"button\" data-do=\"em-no\" data-fid=\"em-no\">Keep the one there</button></div>";
      return "<button class=\"btn big em-go\" type=\"button\" data-do=\"em-go\" data-fid=\"em-go\"" + (ready && !s.saving ? "" : " disabled") + ">" + (s.saving ? EMAIL_WORDS.saving : EMAIL_WORDS.button) + "</button><p class=\"dnote em-under\">" + EMAIL_WORDS.under + "</p>";
    } });
}
/** The email as the draft has it, for the sheet: the app only loads its own pictures, so the logo (a link to the website's picture
    in the draft) shows as a stand-in of the same size here. */
const emPreview = html => html.replace(/<img [^>]*>/, "<span class=\"em-logo\" role=\"img\" aria-label=\"What My Husband Builds logo\">wmhb</span>");
/** Version 49: before a booking email is made for a date whose hold has ended and that another booking has since paid its deposit
    for, the same note the booking form shows about who is already on that day. */
function emailTakenNote(b, kind) {
  if (kind !== "booking" || depositTold(b).kind !== "taken") return "";
  const note = newWarn(txt(b.date), "b" + b.row, invNo(b));
  return note ? "<div class=\"warn" + (note.hard ? "" : " soft") + " em-taken\" role=\"note\">" + note.words + "</div>" : "";
}
const emB64 = async blob => { const a = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
/** Put it in Gmail drafts. A draft already made for the booking is asked about first; yes deletes it before the new one is made. */
async function emailToDrafts(replace) {
  const s = pd && pd.email, b = s && bookingAt(s.row); if (!s || !b || s.saving || s.stop) return;
  const K = EMAIL_KINDS[s.kind];
  if (!replace && K.has(b)) { s.ask = true; pdDraw(); return; }
  const files = pd.items.map(it => it.blob ? { name: it.name, blob: it.blob } : null); if (files.some(x => !x)) return;
  const e = K.make(b), row = s.row, err = () => $("#err", dlg);
  s.ask = false; s.saving = true; pdDraw();
  const arg = { row, id: b.id, subject: e.subject, plain: e.plain, html: e.html, replace: !!replace, files: await Promise.all(files.map(async f => ({ name: f.name, data: await emB64(f.blob) }))) };
  if (s.kind === "booked") delete arg.subject;                              /* the script keeps the thread's subject, or gives its own */
  const res = await save(K.fn, arg, () => {});
  if (!pd || pd.email !== s) return;
  s.saving = false;
  if (res && res.exists) { s.ask = true; pdDraw(); return; }                 /* another phone made one meanwhile */
  if (!res) { pdDraw(); const box = err(); if (box) box.textContent = $("#toast").textContent; return; }
  hide(); toast(K.done(e.first));
}
Object.assign(TAPS, {
  "em-go": () => emailToDrafts(false),
  "em-yes": () => emailToDrafts(true),
  "em-no": () => { if (pd && pd.email) { pd.email.ask = false; pdDraw(); } }
});

/* ---------- version 50: the booking email made at the moment of booking, and its block on the booking's sheet ----------
   Book (keen.js) saves the booking, then makes the invoice and agreement PDFs and the Gmail draft at once, with every check the
   Booking email sheet makes. The booking's sheet (info.js) then opens with this block near the top: where the booking email is
   up to, See the email (today's sheet) and Make another, or an email box when there is none yet. The app still never sends. */
const ebState = {};                  /* row: {said: "made" | "again", why: a reason it wasn't made, busy: the words while it works} */
/** Why a booking email can't be made for this booking, in the Booking email sheet's words, or "". */
function bookingDraftStop(b) {
  const pay = S.data.pay, invoiceStop = !pay ? PDF_WORDS.oldScript : !txt(pay.accountNumber) ? PDF_WORDS.noAccount : pdfLinesOff(b);
  return invoiceStop || emailStop(b, "");
}
/**
 * Makes the booking email's draft: both PDFs, then the call (never a send). once = this draft's save id, so a retry never makes a
 * second one (and the script refuses a second draft unless replace). step(words) shows how far it is. Gives back {ok, why}.
 */
async function bookingDraft(row, once, step, replace) {
  const b = bookingAt(row); if (!b) return { ok: false, why: "The booking isn’t on the tracker yet. Press Refresh." };
  const stop = bookingDraftStop(b);
  if (stop.trim()) return { ok: false, why: stop };
  if (step) step("Making the invoice and agreement");
  let files;
  try { files = [{ name: pdfInvoiceName(b), blob: await invoicePdf(invoiceOf(b)) }, { name: pdfAgreementName(txt(b.client)), blob: await agreementPdf(agreementOf(b)) }]; }
  catch (x) { return { ok: false, why: PDF_WORDS.failed }; }
  if (step) step("Putting the email in Gmail drafts");
  const e = bookingEmail(b);
  const arg = { row, id: b.id, subject: e.subject, plain: e.plain, html: e.html, replace: !!replace, once, files: await Promise.all(files.map(async f => ({ name: f.name, data: await emB64(f.blob) }))) };
  const res = await save("createBookingDraft", arg, () => {});
  if (!res) return { ok: false, why: ($("#err", dlg) && $("#err", dlg).textContent) || $("#toast").textContent || "That didn’t save." };
  return { ok: true, exists: !!res.exists };
}
/** The block near the top of a paid booking's sheet. */
function emailBlock(b) {
  const f = moneyOf(b); if (f.free || f.cancelled || !txt(b.invoice)) return "";
  const st = ebState[b.row] || {}, to = txt(b.email), sent = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? b.invoiceSent : "", draft = txt(b.emailDraft);
  if (!draft && !sent && !st.why && (f.stage !== "waiting" || f.past)) return "";      /* paid, or the event has been, with no booking email: nothing to ask for */
  const hold = f.stage === "waiting" && f.deposit != null && f.hold.until && !f.hold.ended ? money(f.deposit) + " deposit locks in the date, due " + heldDay(f.hold.until) + "." : "";
  const busy = st.busy ? " busy" : "", off = st.busy ? " aria-disabled=\"true\"" : "";
  const key = (cls, tap, words, fid) => "<button type=\"button\" class=\"k " + cls + busy + " eb-k\" data-do=\"" + tap + "\" data-row=\"" + b.row + "\" data-fid=\"" + fid + "\"" + off + "><span class=\"dk-fill\" aria-hidden=\"true\"></span><span class=\"dk-lbl\">" + esc(st.busy && st.busyKey === fid ? st.busy : words) + "</span></button>";
  const head = (title, line) => "<div class=\"eb-t\"><span class=\"eb-i\" aria-hidden=\"true\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3.5 6.5l8.5 6.5 8.5-6.5\"/></svg></span><div><h3 class=\"eb-h\" id=\"eb-h\">" + title + "</h3><p class=\"eb-p\">" + line + "</p></div></div>";
  const taken = depositTold(b).kind === "taken" ? emailTakenNote(b, "booking") : "";
  let body;
  if (st.why && !draft) body = head("The booking email wasn’t made", esc(st.why)) + (dkEmailOk(to) ? key("k-gold wide", "eb-make", "Try again", "eb-make") : ebBox(b, key));
  else if (draft || sent) body = head(sent ? "Booking email sent " + esc(fmt(sent)) : "Booking email is in Gmail drafts", "To " + esc(to || "no email yet") + ", with the invoice and hire agreement." + (sent ? "" : " Send it from Gmail on the laptop.")) +
    "<div class=\"eb-two\"><button type=\"button\" class=\"k k-ivory\" data-do=\"eb-see\" data-row=\"" + b.row + "\" data-fid=\"eb-see\"" + off + ">See the email</button>" + key("k-dark", "eb-again", "Make another", "eb-again") + "</div>" +
    (st.said === "again" ? "<p class=\"eb-said\" role=\"status\">A new booking email is in Gmail drafts.</p>" : "");
  else if (dkEmailOk(to)) body = head("No booking email yet", "To " + esc(to) + ", with the invoice and hire agreement.") + key("k-gold wide", "eb-make", "Make the booking email", "eb-make");
  else body = head("No booking email yet", "Add the email and the invoice, agreement and email are made straight away.") + ebBox(b, key);
  return "<section class=\"eb\" role=\"group\" aria-labelledby=\"eb-h\">" + taken + body + (hold ? "<p class=\"eb-hold\">" + esc(hold) + "</p>" : "") + "<p class=\"err eb-err\" id=\"eb-err\" role=\"alert\">" + esc(st.err || "") + "</p></section>";
}
/** The email box and its key, for a booking with no email yet. */
function ebBox(b, key) {
  const st = ebState[b.row] || {};
  return "<div class=\"fld eb-box\"><label class=\"sr\" for=\"eb-email\">Their email</label><input class=\"inp wm-card\" id=\"eb-email\" data-fid=\"eb-email\" type=\"email\" inputmode=\"email\" autocapitalize=\"off\" spellcheck=\"false\" autocomplete=\"off\" placeholder=\"name@example.com\" value=\"" + esc(st.typed || "") + "\"" + (st.busy ? " disabled" : "") + "></div>" +
    key("k-gold wide", "eb-make", "Make the booking email", "eb-make");
}
/** Draws the booking's sheet again, keeping focus where it was. */
const ebRedraw = row => { if (dlg.open && sheetKind === "client" && sheetFor === "b" + row) keepFocus(() => openSheet("b" + row, true)); };
/** Make the booking email (or Try again, or Make another): saves an email typed in the block first, then makes the draft. */
async function ebMake(row, replace) {
  const b = bookingAt(row), st = ebState[row] = Object.assign({}, ebState[row] || {}), fid = replace ? "eb-again" : "eb-make"; if (!b || st.busy) return;
  const box = $("#eb-email", dlg), typed = box ? txt(box.value) : "";
  if (box) {
    st.typed = typed;
    if (!dkEmailOk(typed)) { st.err = typed ? KEEN_WORDS.badEmail : "Type their email first."; ebRedraw(row); focusQuietly($("#eb-email", dlg)); return; }
  }
  st.err = ""; st.busyKey = fid; st.busy = box ? "Saving the email" : "Making the invoice and agreement"; ebRedraw(row);
  if (box) {
    const ok = await save("saveClient", { kind: "booking", row, id: b.id, invoice: b.invoice, details: { "Email": typed } }, data => { const y = data.bookings.find(r => r.row === row); if (y) y.email = typed; });
    if (!ok) { st.busy = ""; st.err = ($("#err", dlg) && $("#err", dlg).textContent) || "That didn’t save."; ebRedraw(row); return; }
  }
  const made = await bookingDraft(row, onceId(), w => { st.busy = w; ebRedraw(row); }, !!replace);
  ebState[row] = made.ok ? { said: replace ? "again" : "made" } : { why: made.why, typed };
  ebRedraw(row);
  const k = $("[data-fid=eb-see], [data-fid=eb-make]", dlg); if (k) focusQuietly(k);
}
Object.assign(TAPS, {
  "eb-see": el => openEmailSheet(+el.dataset.row, "booking"),
  "eb-make": el => ebMake(+el.dataset.row, false),
  "eb-again": el => ebMake(+el.dataset.row, true)
});
