"use strict";
/* wmhb app: the booking email (version 40, stage 7 part 3 of 4). The card's Booking email opens a sheet with the email as it will
   read and its two PDFs (pdf.js); Put it in Gmail drafts sends the words and the PDFs to the tracker's script, which makes a draft
   in the business account's Gmail. Nothing here or there sends it: Aadil checks it in Gmail and presses send. The numbers are the
   invoice's (keenPay for what is charged, the tracker's total, moneyOf for what is paid); the sign-off's name and phone come from
   the tracker's Settings tab with the read (S.data.pay), never from this file. */

const EMAIL_WORDS = {
  sheet: "Booking email",
  subject: "Your wmhb video guestbook: invoice and hire agreement",
  button: "Put it in Gmail drafts",
  under: "You check it in Gmail and press send. The app never sends.",
  noEmail: who => "Add " + who + "’s email in Details first.",
  notApproved: "Gmail isn’t approved yet. Ask Claude chat for the two-minute steps.",
  oldScript: "The booking email can’t be made yet: the tracker’s script needs updating.",
  again: who => "There’s already a draft for " + who + " in Gmail. Make another?",
  saving: "Putting it in Gmail drafts…",
  done: who => "The booking email for " + who + " is in Gmail drafts. Check it there and press send.",
  pillDraft: "Booking email: draft in Gmail",
  pillSent: iso => "Invoice sent " + dParts(iso).d + " " + dParts(iso).mo,
  logo: "https://wmhb.co.nz/assets/email-logo.png"
};
/* what the email calls each kind of event: "Thanks for choosing us for your birthday" */
const EMAIL_EVENT = { "Wedding": "wedding", "Engagement party": "engagement party", "Birthday": "birthday", "Anniversary": "anniversary", "Baby shower": "baby shower",
  "Other celebration": "celebration", "Brand / corporate": "event", "Expo / show": "show", "Market / fair": "market" };
/** The card's pill: where the booking email is up to (card-pill.png). */
const emailPill = b => isFree(b) ? "" : bookedOffered(b) ? (/^\d{4}-\d{2}-\d{2}$/.test(txt(b.bookedSent)) ? BOOKED_WORDS.pillSent(b.bookedSent) : txt(b.bookedDraft) ? BOOKED_WORDS.pillDraft : BOOKED_WORDS.pillReady)      /* version 41 */
  : /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? EMAIL_WORDS.pillSent(b.invoiceSent) : txt(b.emailDraft) ? EMAIL_WORDS.pillDraft : "";
const emMoney = n => Number.isInteger(n) ? money(n) : pdfMoney(n);

/**
 * The booking email for a booking: {to, subject, html, plain, first}. The words are fixed here (NZ English, no dashes); what is
 * charged, paid and due is the invoice's, so the email and its invoice say the same.
 */
function bookingEmail(b) {
  const p = keenPay(pdfValues(b), true), f = moneyOf(b), pay = S.data.pay || {}, { due, closeIn, told } = pdfDue(b, p), total = num(b.total);
  const first = calendarName(txt(b.client)), deposit = f.deposit != null ? f.deposit : p.deposit, balance = Math.max(0, total - (deposit || 0));
  const extras = p.rows.slice(1).filter(r => r.amount > 0 && PDF_WITH[r.key]).map(r => PDF_WITH[r.key](r));
  const what = EMAIL_EVENT[txt(b.type)] || "event", date = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? pdfDay(b.date, true) : "", venue = pdfVenue(b);
  /* each line is a list of pieces: plain words, or [words] for bold */
  const paras = [
    ["Hi " + first + ","],
    ["Thanks for choosing us for your " + what + (date ? " on " + date : "") + (venue ? " at " + venue : "") + ". Your invoice and hire agreement are attached."]
  ];
  const list = [[p.rows[0].label + (extras.length ? ", with " + listAnd(extras) : "") + ": ", [emMoney(total)]]];
  if (deposit != null) list.push(["Your deposit to lock in your date: ", [emMoney(deposit)]]);
  const rest = ["Balance ", [emMoney(balance)]].concat(p.bond != null ? [" and refundable bond ", [emMoney(p.bond)]] : []);
  /* version 49 (Aadil, 10 Dec): the date is held until a named day, never "within 48 hours"; a day that has passed is never named.
     Close in, the balance's line keeps only its amounts and one sentence after the list names the day everything is due. */
  const owing = deposit != null && f.received < deposit, together = closeIn && owing;
  list.push(rest.concat(together ? [] : due ? [": by ", [pdfDay(due, true)]] : [": as on the invoice"]));
  const held = !owing ? [] : together ? [["Your event is close, so your deposit" + (p.bond != null ? ", balance and bond are all" : " and balance are both") + " due by ", [holdLong(due)], "."]]
    : told.kind === "held" ? [["We’re holding "].concat(date ? [[date]] : ["your date"], [" for you until ", [holdLong(told.day)], ". After that the date opens to other enquiries, but if it’s still free when you’re ready, it’s yours."])]
    : told.kind === "free" ? [["Your date is still free, and your deposit locks it in."]] : told.kind === "taken" ? [["Your deposit locks in your date."]] : [];
  const after = held.concat([["To pay, please use the bank details on the invoice with the reference ", [txt(b.invoice)], "."], ["Sara will be in touch about your board design."], ["Thanks,"]]);
  const out = emailRender(paras, list, after, pay);
  return { to: txt(b.email), subject: EMAIL_WORDS.subject, html: out.html, plain: out.plain, first };
}

/**
 * Any client email's body (version 40's layout, version 41's too): the 600 px wrapper, paragraphs, the list, the sign-off and the
 * signature (the logo by its link, the yellow line, then the Settings tab's name and phone), and the same words as plain text.
 * Each line is a list of pieces: plain words, or [words] for bold.
 */
function emailRender(paras, list, after, pay) {
  const sign = [txt(pay.signedBy), "What My Husband Builds", "Video guestbook hire, Auckland and Hamilton", txt(pay.phone), "team@wmhb.co.nz", "@whatmyhusbandbuilds on Instagram"].filter(Boolean);
  const html = line => line.map(x => Array.isArray(x) ? "<b>" + esc(x[0]) + "</b>" : esc(x)).join(""), plain = line => line.map(x => Array.isArray(x) ? x[0] : x).join("");
  const P = "<p style=\"margin:0 0 14px\">";
  const body = "<div style=\"max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#1C1B15\">" +
    paras.map(l => P + html(l) + "</p>").join("") +
    "<ul style=\"margin:0 0 14px;padding-left:22px\">" + list.map(l => "<li style=\"margin:0 0 4px\">" + html(l) + "</li>").join("") + "</ul>" +
    after.map(l => P + html(l) + "</p>").join("") +
    "<img src=\"" + EMAIL_WORDS.logo + "\" width=\"116\" height=\"116\" alt=\"What My Husband Builds\" style=\"display:block;width:116px;height:116px;border:0\">" +
    "<div style=\"width:240px;height:0;border-top:2px solid #F1C22D;margin:12px 0 10px\"></div>" +
    "<p style=\"margin:0\">" + sign.map(esc).join("<br>") + "</p></div>";
  const text = paras.map(plain).join("\n\n") + "\n\n" + list.map(l => "- " + plain(l)).join("\n") + "\n\n" + after.map(plain).join("\n\n") + "\n\n" + sign.join("\n") + "\n";
  return { html: body, plain: text };
}

/* ---------- You're booked (version 41, stage 7 part 4): once the deposit is in, a draft reply in the booking email's thread ----------
   With the updated invoice (what has been paid, what is still owing) and nothing else. With no sent booking email, the script
   makes a new draft with its own subject instead. Never sent: Aadil sends it from Gmail. */
const BOOKED_WORDS = {
  sheet: "You’re booked", action: "You’re booked email",
  subjectNew: "You’re booked: your wmhb video guestbook", subjectReply: "Re: " + EMAIL_WORDS.subject,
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
  const out = emailRender(paras, list, [["Sara will be in touch about your board design."], ["Thanks,"]], pay);
  return { to: txt(b.email), subject: txt(b.emailThread) && txt(b.invoiceSent) ? BOOKED_WORDS.subjectReply : BOOKED_WORDS.subjectNew, html: out.html, plain: out.plain, first };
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
      "<div class=\"em-card\" aria-label=\"The email as it will read\">" + e.html.replace(/<img [^>]*>/, "") + "</div>",
    foot: () => {
      const s = state, ready = pd && pd.items.every(it => it.blob);
      if (s.stop.trim()) return "<p class=\"warn soft em-stop\">" + esc(s.stop) + "</p>";
      if (s.stop) return "";
      if (s.ask) return "<p class=\"em-ask\" role=\"status\">" + esc(K.again(e.first)) + "</p><div class=\"ds-two\"><button class=\"btn big\" type=\"button\" data-do=\"em-yes\" data-fid=\"em-yes\">Make another</button><button class=\"btn line\" type=\"button\" data-do=\"em-no\" data-fid=\"em-no\">Keep the one there</button></div>";
      return "<button class=\"btn big em-go\" type=\"button\" data-do=\"em-go\" data-fid=\"em-go\"" + (ready && !s.saving ? "" : " disabled") + ">" + (s.saving ? EMAIL_WORDS.saving : EMAIL_WORDS.button) + "</button><p class=\"dnote em-under\">" + EMAIL_WORDS.under + "</p>";
    } });
}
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
