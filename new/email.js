"use strict";
/* wmhb app: the booking email (version 40, stage 7 part 3 of 4). The card's Booking email opens a sheet with the email as it will
   read and its two PDFs (pdf.js); Put it in Gmail drafts sends the words and the PDFs to the tracker's script, which makes a draft
   in the business account's Gmail. Nothing here or there sends it: Aadil checks it in Gmail and presses send. The numbers are the
   invoice's (keenPay for what is charged, the tracker's total, moneyOf for what is paid); the sign-off's name and phone come from
   the tracker's Settings tab with the read (S.data.pay), never from this file.
   Version 69 (Part C and D of the version 68 brief): new words, by who signs and the kind of event; Signed by, Deposit due and
   Change the words on the sheet; Book and Deposit in open the sheet instead of making the draft by themselves. */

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

/* ---------- version 69: the words ----------
   An email is a list of paragraphs, {kind: "p" | "h" | "li", parts}. A part is either words he can change for this client ({key,
   def}: the standard words, which follow who signs and the due day until he changes them) or words from the booking that always
   match the invoice ({fix: pieces, note}: plain words, or [words] for bold). Corporate, show and market emails stay formal whoever
   signs; the others read as the person signing them. */
const EM_FORMAL = ["Brand / corporate", "Expo / show", "Market / fair"];
const emFormal = b => EM_FORMAL.some(t => sameWords(t, b.type));
const emIsDay = v => /^\d{4}-\d{2}-\d{2}$/.test(txt(v));
/** "Saturday 10 April": the emails' days have no year (the subject has it), unless more than 330 days away (farOff). */
const emDay = iso => FULL_DAYS[new Date(ms(iso)).getUTCDay()] + " " + dParts(iso).d + " " + MONTHS[dParts(iso).m] + (farOff(iso) ? " " + dParts(iso).y : "");
const EM_MAX = 1500;                           /* characters a box */
const EM_FROM = "From the booking, so it matches the invoice.", EM_FROM_DUE = "From the booking. Use Deposit due to change the day.";
const emEd = (key, def) => ({ key, def }), emFx = (fix, note) => ({ fix, note: note || EM_FROM });
const emPara = (kind, ...parts) => ({ kind, parts });
/** Who can sign: Settings' "Signed by" and "Phone", and "Second signer" and "Second signer phone" when both names are there. */
function emSigners() {
  const pay = S.data.pay || {}, one = { name: txt(pay.signedBy), phone: txt(pay.phone) }, two = { name: txt(pay.signer2), phone: txt(pay.signer2Phone) };
  return one.name && two.name ? [one, two] : [one];
}
const emFirstName = s => txt(s && s.name).split(/\s+/)[0];
/** The board line, by who signs (who: 1 or 2; 0 without a second signer): no "Sara will be in touch" in an email Sara signs. */
const emBoard = (who, paid) => (who === 2 ? "I’ll" : who === 1 ? emFirstName(emSigners()[1]) + " will" : "We’ll") + " be in touch about your custom board and screen design" + (paid ? "." : " once your deposit is in.");
const EM_WITH = { board: "your custom board and screen", reel: "the highlight reel", host: "a host", second: "a second event" };
/** "for up to 6 hours", or "from 6:30 pm to 12:30 am" with a start time. The hours are the booking's own (Event day Hours, extra
    hours counted), or the package's when the tracker has none yet. */
function emHours(b) {
  const e = b.eventDay || {}, pkg = kfTerms().packages[txt(b.pkg)] || null, start = clockOf(e.startTime);
  const hours = num(e.hours) > 0 ? num(e.hours) : pkg && pkg.hours ? pkg.hours + Math.abs(num(b.extraHours)) : 0;
  if (start && hours > 0) return "from " + dkClockWords(start) + " to " + dkClockWords(clockAfter(start, hours));
  if (hours > 0) return "for up to " + kfPlural(hours, "hour");
  return start ? "from " + dkClockWords(start) : "";
}
/** "You're down for our Forever package: (its total) for up to 6 hours, with your custom board and screen, the highlight reel and every video." */
function emPackage(b, p) {
  const name = sameWords(b.pkg, "Custom") ? "" : txt(b.pkg), hours = emHours(b), items = emIncluded(b, p).map(x => EM_WITH[x.k]).concat("every video");
  return ["You’re down for " + (name ? "our " + name + " package" : "a custom package") + ": ", [emMoney(num(b.total))], (hours ? " " + hours : "") + ", with " + listAnd(items) + "."];
}
/** The booking email's paragraphs. who: 1 or 2, or 0 without a second signer. */
function bookingWords(b, who) {
  const p = keenPay(pdfValues(b), true), f = moneyOf(b), pay = S.data.pay || {}, { due, closeIn, told } = pdfDue(b, p), total = num(b.total), received = f.received;
  const first = calendarName(txt(b.client)), deposit = f.deposit != null ? f.deposit : p.deposit, inv = txt(b.invoice), formal = emFormal(b), own = who === 2 && !formal;
  const what = EMAIL_EVENT[txt(b.type)] || "event", date = emIsDay(b.date) ? b.date : "", venue = pdfVenue(b), at = venue ? " at " + venue : "";
  const bond = p.bond != null && f.bond !== "held" && f.bond !== "back" ? p.bond : null;
  const paid = deposit != null && received >= deposit, owing = deposit != null && !paid, together = closeIn && owing;
  const balance = Math.max(0, total - Math.max(received, deposit == null ? 0 : Math.min(deposit, total))), left = Math.max(0, total - received);
  const name = sameWords(b.pkg, "Custom") ? "" : txt(b.pkg), lines = p.rows.filter(r => r.amount !== 0 || r.key === "package"), board = emIncluded(b, p).some(x => x.k === "board");
  const out = [emPara("p", emEd("hi", "Hi " + first + (own ? "!" : ","))),
    emPara("p", emEd("open", formal ? "Thank you so much for choosing us for your " + what + at + (date ? " on " + emDay(date) : "") + "."
      : (own ? "Yay, we’re" : "We’re") + " so excited to be part of your " + what + at + ". Thank you so much for choosing us!")),
    emPara("p", emEd("attach", "I’ve attached your invoice (" + inv + ") and our hire agreement for you to have a read through."), emFx(emPackage(b, p)))];
  if (lines.length > 1) out.push(emPara("p", emFx(emPriceLine(b, p, name))));      /* with extras, the sum still shows */
  if (!venue) out.push(emPara("p", emEd("venue", "Once your venue is confirmed, just let us know so we can plan your setup.")));      /* version 58 */
  /* the steps: the deposit line by when it's due (Part C's table), then the balance (Part D); the bond on its own after them */
  const note = heldOf(b) ? EM_FROM_DUE : EM_FROM, steps = [];
  /* version 69 review: a day that has gone by is "now"; a draft is always made today, so today and tomorrow are counted from it */
  if (together) steps.push([emFx(["Your event is close, so your deposit and balance are both due "].concat(dayGone(due) ? ["now: "] : ["by ", [emDay(due)], ": "], [[emMoney(left)], " in total."]), note)]);
  else {
    if (owing) {
      const today = todayIso(), day = told.day, typed = f.hold.typed, part = received > 0;
      const pay = part ? [(formal ? "We’ve received " : "We’ve got "), [emMoney(received)], " of your deposit, thank you. Pay the last ", [emMoney(Math.max(0, Math.min(deposit, total) - received))]]
        : ["Pay your ", [emMoney(deposit)], " deposit"];      /* part of it already in: what is left of it, as the invoice's Rest of the deposit */
      if (told.kind === "held" && day && !typed) steps.push([emFx(pay.concat(day === today ? [" by today (", [emDay(day)], ")."] : day === addDays(today, 1) ? [" by tomorrow (", [emDay(day)], ")."] : [" by ", [emDay(day)], "."]), note),
        emEd("dep", "That’s how long we can hold your date for you. After that we can’t promise it’ll still be free, so if you need a bit longer, just reply with a day that suits you.")]);
      else if (told.kind === "held" && day) steps.push([emFx(pay.concat([" by ", [emDay(day)], "."]), note), emEd("dep", "We’ll hold your date for you until then. If anything changes, just reply and let us know.")]);
      else if (told.kind === "free") steps.push([emFx(pay.concat([" to lock in your date."]), note), emEd("dep", "It’s still free right now, but we can’t promise for how long.")]);
      else steps.push([emFx(pay.concat(["."]), note), emEd("dep", "It locks in your date and comes off your total.")]);      /* taken: with the sheet's warning note */
    } else if (deposit != null && received > 0) steps.push([emFx(left < 0.005 ? ["Your payment of ", [emMoney(received)], " is in, thank you, so you’re all paid up and your date is locked in."]
      : received - deposit > 0.005 ? ["Your payment of ", [emMoney(received)], " is in, thank you, and your date is locked in."] : ["Your ", [emMoney(deposit)], " deposit is in, thank you, and your date is locked in."])]);
    if (balance > 0) steps.push([emFx(["Pay the balance of ", [emMoney(balance)]].concat(!due ? [" before your " + what + "."] : dayGone(due) ? [" now, as your event is close."] : [" by ", [emDay(due)], "."],
      owing ? [" If you’d rather pay it all now, " + (received > 0 ? "that’s " : "the full hire is "), [emMoney(left)], "."] : []))]);
  }
  if (owing) out.push(emPara("h", emFx(["Here’s how to lock in " + (date ? emDay(date) : "your date")], note)));
  steps.forEach((s, i) => { if (steps.length > 1) s[0] = emFx([(i + 1) + ". "].concat(s[0].fix), s[0].note); out.push(emPara("p", ...s)); });
  if (bond != null) out.push(emPara("p", emFx(["Your ", [emMoney(bond)], " refundable bond is separate from your hire. " + (balance > 0 || together ? "Pay it with your balance and it comes back" : "It comes back") + " within 7 days of your event."])));
  if (owing || balance > 0 || bond != null) {      /* How to pay, from the tracker's Settings tab (the same as the invoice's) */
    out.push(emPara("h", emFx(["How to pay"])));
    [txt(pay.bank) ? "Bank: " + txt(pay.bank) : "", txt(pay.accountName) ? "Account name: " + txt(pay.accountName) : "", txt(pay.accountNumber) ? "Account number: " + txt(pay.accountNumber) : ""]
      .filter(Boolean).map(l => [l]).concat([["Reference: ", [inv], " (please use this for every payment)"]]).forEach(l => out.push(emPara("li", emFx(l))));
  }
  if (owing) out.push(emPara("p", emEd("shot", "Once it’s sent, just reply with a screenshot and we’ll confirm your date is locked in.")));
  if (board) out.push(emPara("p", emEd("board", emBoard(who, paid))));
  out.push(emPara("p", emEd("close", "Any questions at all, just reply here. " + (formal ? "We’re looking forward to it." : "We can’t wait to see all the lovely messages your guests leave you!"))));
  out.push(emPara("p", emEd("sign", own ? "Thank you so much," : "Thanks,")));
  return out;
}
/** The locked in email's paragraphs (once the deposit is in). Paid in full: "you're all paid up", and the bond only if still owed. */
function lockedWords(b, who) {
  const p = keenPay(pdfValues(b), true), f = moneyOf(b), total = num(b.total), received = f.received, formal = emFormal(b), own = who === 2 && !formal;
  const first = calendarName(txt(b.client)), owing = Math.max(0, total - received), bond = p.bond != null && f.bond !== "held" && f.bond !== "back" ? p.bond : null;
  const date = emIsDay(b.date) ? b.date : "", due = f.balanceDue, dep = f.deposit != null && Math.abs(received - f.deposit) < 0.005, m = [emMoney(received)];
  const got = owing <= 0 ? [formal ? "We’ve received your payment of " : "We’ve got your payment of ", m, ", so you’re all paid up."]
    : formal ? (dep ? ["We’ve received your ", m, " deposit, thank you."] : ["We’ve received your payment of ", m, ", thank you."])
    : dep ? ["We’ve got your ", m, " deposit and your date is locked in."] : ["We’ve got your payment of ", m, " and your date is locked in."];
  const out = [emPara("p", emEd("hi", "Hi " + first + (own ? "!" : ","))),
    emPara("p", emEd("open", formal ? "Your booking" + (date ? " for " + emDay(date) : "") + " is confirmed." : "It’s official, " + (date ? pdfDay(date, true) : "your date") + " is all yours! 🎉"), emFx(got)),
    emPara("h", emEd("next", "What happens next"))];
  if (emIncluded(b, p).some(x => x.k === "board")) out.push(emPara("li", emEd("board", emBoard(who, true))));
  if (owing > 0) out.push(emPara("li", emFx(["The balance of ", [emMoney(owing)], " is due "].concat(!due ? ["before your event."] : dayGone(due) ? ["now, as your event is close."] : ["by ", [emDay(due)], "."]))));
  if (bond != null) out.push(emPara("li", emFx(["Your ", [emMoney(bond)], owing > 0 ? " refundable bond is separate, and you can pay it at the same time." : " refundable bond is separate from your hire, and you can pay it any time before your event."])));
  out.push(emPara("li", emEd("change", "If your venue or times change, just reply here and we’ll sort it.")),
    emPara("p", emEd("inv", "Your updated invoice is attached, with your " + (dep ? "deposit" : "payment") + " taken off.")),
    emPara("p", emEd("close", formal ? "We’re looking forward to it." : "We can’t wait to be part of your day!")),
    emPara("p", emEd("sign", own ? "Thank you so much," : "Thanks,")));
  return out;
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
/**
 * The words with what was typed for this client (t: {ed: {key: words}, added: [{key, after}]}): each part he can change gets its
 * words (typed, or the standard ones), and Add a line's boxes go after the paragraph they were added after (after a list, never in
 * it); one whose paragraph has gone goes before the closing line.
 */
function emResolve(paras, t) {
  const list = paras.map(x => ({ kind: x.kind, parts: x.parts.slice() })), at = key => list.findIndex(x => x.parts.some(y => y.key === key));
  t.added.forEach(a => {
    let i = at(a.after); if (i < 0) i = Math.max(0, at("close") - 1);
    while (list[i].kind === "li" && list[i + 1] && list[i + 1].kind === "li") i++;
    list.splice(i + 1, 0, emPara("p", emEd(a.key, "")));
  });
  list.forEach(x => { x.parts = x.parts.map(y => y.fix ? y : Object.assign({ text: y.key in t.ed ? t.ed[y.key] : y.def }, y)); });
  return list;
}
/** "+64215550100" from "021 555 0100". */
const emTel = v => { const d = txt(v).replace(/[^\d+]/g, ""); return /^\+/.test(d) ? d : /^0/.test(d) ? "+64" + d.slice(1) : d; };
/* pieces as HTML (typed words escaped, their line breaks kept) and as plain words */
const emPiecesHtml = s => s.map(x => Array.isArray(x) ? "<b>" + esc(x[0]).replace(/\n/g, "<br>") + "</b>" : esc(x).replace(/\n/g, "<br>")).join("");
const emPiecesText = s => s.map(x => Array.isArray(x) ? x[0] : x).join("");
/**
 * Any client email's body (version 50): the 600 px wrapper; the paragraphs (a bold one for a heading, and a list for a run of list
 * lines), the last of them the sign-off; then the signature (the logo by its link, and under it the signer's name, phone and the
 * rest, each line with its own yellow line: version 74). The same words as plain text, with the signature's plain lines.
 * Version 69: a box left empty is left out, and what was typed in one is plain text. The logo is a link, never a file.
 */
function emailRender(list, signer) {
  const name = txt(signer && signer.name), phone = txt(signer && signer.phone);
  const blocks = list.map(x => ({ kind: x.kind, segs: x.parts.map(y => y.fix || [String(y.text == null ? "" : y.text).trim().slice(0, EM_MAX)]).filter(s => emPiecesText(s)) })).filter(x => x.segs.length);
  const P = "<p style=\"margin:0 0 14px\">", html = [], text = [];
  for (let i = 0; i < blocks.length; i++) {
    const k = blocks[i], line = x => x.segs.map(emPiecesHtml).join(" "), plain = x => x.segs.map(emPiecesText).join(" ");
    if (k.kind !== "li") { html.push(P + (k.kind === "h" ? "<b>" + line(k) + "</b>" : line(k)) + "</p>"); text.push(plain(k)); continue; }
    const run = []; while (i < blocks.length && blocks[i].kind === "li") run.push(blocks[i++]); i--;
    html.push("<ul style=\"margin:0 0 14px;padding-left:22px\">" + run.map(x => "<li style=\"margin:0 0 4px\">" + line(x) + "</li>").join("") + "</ul>");
    text.push(run.map(x => "- " + plain(x)).join("\n"));
  }
  /* version 74: no table, and nothing inherited. The Gmail phone app cuts a draft just before "What My Husband Builds" and puts the rest
     in a box outside ours, so each line carries its own yellow line, font, size and colour, and the cut can't be seen */
  const line = (css, words) => "<div style=\"border-left:3px solid #f1c22d;padding:0 0 0 14px;font-family:Arial,Helvetica,sans-serif;" + css + "\">" + words + "</div>", ink = "font-size:13px;line-height:18px;color:#1c1b15";
  const signature = "<div style=\"margin:0 0 10px\"><a href=\"https://wmhb.co.nz\"><img style=\"display:block;width:116px;height:116px;border:0\" src=\"" + EMAIL_WORDS.logo + "\" width=\"116\" height=\"116\" alt=\"What My Husband Builds\"></a></div>" +
    [name ? line("font-size:16px;line-height:22px;color:#1c1b15;font-weight:bold", esc(name)) : "", line(ink + ";font-weight:bold", "What My Husband Builds"), line("font-size:12px;line-height:18px;color:#5c5a50", "Video guestbook hire, Auckland and Hamilton"),
      phone ? line(ink, "<a href=\"tel:" + esc(emTel(phone)) + "\" style=\"color:#1c1b15;text-decoration:none\">" + esc(phone) + "</a>") : "", line(ink, "<a style=\"color:#1c1b15;text-decoration:none\" href=\"mailto:team@wmhb.co.nz\">team@wmhb.co.nz</a>"),
      line("font-size:13px;line-height:18px;color:#5c5a50", "<a href=\"https://www.instagram.com/whatmyhusbandbuilds/\" style=\"color:#1c1b15;text-decoration:none;font-weight:bold\">@whatmyhusbandbuilds</a> on Instagram")].join("");
  const body = "<div style=\"max-width:600px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#1C1B15\">" + html.join("") + signature + "</div>";
  const sign = [name, "What My Husband Builds", "Video guestbook hire, Auckland and Hamilton", phone, "team@wmhb.co.nz", "@whatmyhusbandbuilds on Instagram"].filter(Boolean);
  /* version 74: GmailApp breaks an emoji into symbols, so the email has its number code and the plain words go without it */
  return { html: body.replace(/[\u{10000}-\u{10FFFF}]/gu, c => "&#" + c.codePointAt(0) + ";"), plain: (text.join("\n\n") + "\n\n" + sign.join("\n") + "\n").replace(/ ?[\u{10000}-\u{10FFFF}]/gu, "") };
}

/* ---------- the locked in email (version 41, renamed in version 69): once the deposit is in, a draft reply in the client's chain ----------
   With the updated invoice (what has been paid, what is still owing) and nothing else. With no chain, the script makes a new draft
   with the booking email's subject. Never sent: Aadil sends it from Gmail. */
const BOOKED_WORDS = {
  sheet: "Locked in email", action: "Locked in email",
  again: who => "There’s already a locked in email for " + who + " in Gmail drafts. Make another?",
  done: who => "The locked in email for " + who + " is in Gmail drafts. Check it there and press send.",
  pillReady: "Locked in email: ready to make", pillDraft: "Locked in email: draft in Gmail",
  pillSent: iso => "Locked in email: sent " + dParts(iso).d + " " + dParts(iso).mo
};
/** The locked in email is offered once the deposit is in (the booking has moved on from Waiting on deposit), while the event is to come. */
const bookedOffered = b => { const f = moneyOf(b); return !f.free && !f.cancelled && f.stage !== "waiting" && !f.past; };      /* a free event has no emails (version 46) */

/* ---------- the sheet (booking-email.png): who signs, the email, its PDFs (pdf.js's rows, with Open and Share), and the button ---------- */
/** Why the button can't show, or "": no email, the invoice can't be made (its row says why), Gmail not approved, an older script. */
function emailStop(b, invoiceStop) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(txt(b.email))) return EMAIL_WORDS.noEmail(txt(b.client));
  if (invoiceStop) return " ";                                              /* the invoice's row already says why */
  if (S.data.gmail == null) return EMAIL_WORDS.oldScript;
  if (!S.data.gmail) return EMAIL_WORDS.notApproved;
  return "";
}
/* the two emails' sheets differ in their words, their call and their PDFs: the booking email has both, the locked in email the invoice
   only. by: who it starts signed by (the locked in email: whoever signed the booking email, kept on Money "Booking email" as by:1 or by:2) */
const EMAIL_KINDS = {
  booking: { title: () => EMAIL_WORDS.sheet, words: bookingWords, by: () => 1, subject: b => emailSubject(b), fn: "createBookingDraft", has: b => txt(b.emailDraft), again: w => EMAIL_WORDS.again(w), done: w => EMAIL_WORDS.done(w), agreement: true },
  booked: { title: () => BOOKED_WORDS.sheet, words: lockedWords, by: b => +b.emailBy === 2 ? 2 : 1, subject: b => (txt(b.emailThread) ? "Re: " : "") + emailSubject(b), fn: "createBookedDraft", has: b => txt(b.bookedDraft), again: w => BOOKED_WORDS.again(w), done: w => BOOKED_WORDS.done(w), agreement: false }
};
/* What he has done on a sheet, per booking and email, while the app is open: who signs (by) and what he typed (ed: the boxes he
   changed; added: Add a line's boxes, after the one last used). Never written to the tracker or the device's storage; gone once
   the draft is made. */
const emTyped = {};
const emHeld = (row, kind) => emTyped[row + ":" + kind] || (emTyped[row + ":" + kind] = { by: 0, ed: {}, added: [], n: 0, last: "" });
/** The email as it is now: {to, subject, html, plain, first, list, by, names}. */
function emailOf(b, kind) {
  const K = EMAIL_KINDS[kind], t = emHeld(b.row, kind), signers = emSigners(), by = signers.length > 1 ? t.by || K.by(b) : 1;
  const list = emResolve(K.words(b, signers.length > 1 ? by : 0), t), out = emailRender(list, signers[by - 1]);
  return { to: txt(b.email), subject: K.subject(b), html: out.html, plain: out.plain, first: calendarName(txt(b.client)), list, by, names: signers.length > 1 ? signers.map(emFirstName) : [] };
}
function openBookedEmail(row) { openEmailSheet(row, "booked"); }      /* version 41 */
/**
 * Version 69: back(made) = where closing the sheet goes (the booking's page or sheet it was opened from); made = the done words
 * once the draft is made, "" when it was closed without one. Without back, it closes as before.
 */
function openEmailSheet(row, kind, back) {
  const b = bookingAt(row); if (!b) return;
  const K = EMAIL_KINDS[kind], pay = S.data.pay, invoiceStop = !pay ? PDF_WORDS.oldScript : !txt(pay.accountNumber) ? PDF_WORDS.noAccount : pdfLinesOff(b);
  const state = { row, id: b.id, kind, ask: false, saving: false, stop: emailStop(b, invoiceStop), edit: false, askStart: false, pick: false, dueBusy: false, dueSaid: "", dueErr: "", back: back || null };
  pdOpen({ title: K.title(), sub: txt(b.client) + ", " + txt(b.invoice), older: pdfOlder(b), email: state, items: [
      { key: "invoice", name: pdfInvoiceName(b), stop: invoiceStop, make: () => invoicePdf(invoiceOf(bookingAt(row) || b)) }].concat(K.agreement ?
      [{ key: "agreement", name: pdfAgreementName(txt(b.client)), make: () => agreementPdf(agreementOf(bookingAt(row) || b)) }] : []),
    head: () => emHead(state), hideItems: () => state.edit, after: emGrow,
    foot: () => {
      const s = state, ready = pd && pd.items.every(it => it.blob), e = s.ask && emailOf(bookingAt(s.row) || b, kind);
      if (s.stop.trim()) return "<p class=\"warn soft em-stop\">" + esc(s.stop) + "</p>";
      if (s.stop) return "";
      if (s.ask) return "<p class=\"em-ask\" role=\"status\">" + esc(K.again(e.first)) + "</p><div class=\"ds-two\"><button class=\"btn big\" type=\"button\" data-do=\"em-yes\" data-fid=\"em-yes\">Make another</button><button class=\"btn line\" type=\"button\" data-do=\"em-no\" data-fid=\"em-no\">Keep the one there</button></div>";
      return "<button class=\"btn big em-go\" type=\"button\" data-do=\"em-go\" data-fid=\"em-go\"" + (ready && !s.saving && !s.dueBusy ? "" : " disabled") + ">" + (s.saving ? EMAIL_WORDS.saving : EMAIL_WORDS.button) + "</button><p class=\"dnote em-under\">" + EMAIL_WORDS.under + "</p>";
    } });
  if (back) sheetReturn = () => { pdDone(); back(""); };      /* closing it goes back, with the booking (or the deposit) saved and no draft */
}
/** The top of the sheet: Signed by, Deposit due, then the email (To, Subject and how it will read) or its words in boxes. */
function emHead(s) {
  const b = bookingAt(s.row); if (!b) return "";
  const e = emailOf(b, s.kind), signed = e.names.length ? "<div class=\"em-by\"><span class=\"em-l\" id=\"em-by-l\">Signed by</span><div class=\"segs wm-track em-seg\" role=\"group\" aria-labelledby=\"em-by-l\">" +
    e.names.map((n, i) => "<button type=\"button\" class=\"wm-seg\" data-do=\"em-by\" data-by=\"" + (i + 1) + "\" data-fid=\"em-by-" + (i + 1) + "\" aria-pressed=\"" + (e.by === i + 1) + "\"" + (s.saving ? " disabled" : "") + ">" + esc(n) + "</button>").join("") + "</div></div>" : "";
  const top = emailTakenNote(b, s.kind) + signed + (s.kind === "booking" ? emDueHtml(b, s) : "");
  if (s.edit) return top + emEditHtml(e, s);
  return top + "<div class=\"em-head wm-card\"><div class=\"em-kv\"><span>To</span><b>" + esc(e.to || "No email yet") + "</b></div><div class=\"em-kv\"><span>Subject</span><b>" + esc(e.subject) + "</b></div></div>" +
    "<div class=\"em-eh\"><h3 class=\"em-t\" id=\"em-t\" tabindex=\"-1\">The email</h3>" + (s.stop || s.saving ? "" : "<button type=\"button\" class=\"linkbtn\" data-do=\"em-edit\" data-fid=\"em-edit\">Change the words</button>") + "</div>" +
    "<div class=\"em-card\" aria-label=\"The email as it will read\">" + emPreview(e.html) + "</div>";
}
const EM_BOX = { hi: "Greeting", open: "Opening", attach: "Invoice and agreement", venue: "Venue", dep: "After the deposit line", shot: "Screenshot", board: "Board and screen", close: "Closing", sign: "Sign-off", next: "Heading", change: "If anything changes", inv: "Updated invoice" };
/** Change the words (picture 2): each paragraph he can change in its own box; the words from the booking greyed between them. */
function emEditHtml(e, s) {
  let html = "", fixed = [], note = "";
  const flush = () => { if (fixed.length) html += "<div class=\"em-fix\">" + fixed.join("") + "<small>" + esc(note || EM_FROM) + "</small></div>"; fixed = []; note = ""; };
  e.list.forEach(x => x.parts.forEach(y => {
    if (y.fix) { fixed.push("<p class=\"em-fx-" + x.kind + "\">" + emPiecesHtml(y.fix) + "</p>"); if (y.note !== EM_FROM) note = y.note; return; }
    flush();
    html += "<textarea class=\"em-box\" data-em=\"" + esc(y.key) + "\" data-fid=\"em-box-" + esc(y.key) + "\" maxlength=\"" + EM_MAX + "\" rows=\"1\" aria-label=\"" + esc(EM_BOX[y.key] || "Added line") + "\"" + (s.saving ? " disabled" : "") + ">" + esc(y.text) + "</textarea>";
  }));
  flush();
  const ask = s.askStart ? "<div class=\"la-ask em-askstart\" role=\"alertdialog\" aria-labelledby=\"em-ask-h\" aria-describedby=\"em-ask-p\"><p class=\"la-ask-h\" id=\"em-ask-h\">Put the standard words back?</p><p class=\"la-ask-p\" id=\"em-ask-p\">What you changed for " + esc(e.first) + " goes.</p>" +
    "<div class=\"la-ask-b\"><button type=\"button\" class=\"btn la-keep\" data-do=\"em-start-no\" data-fid=\"em-start-no\">Keep my words</button><button type=\"button\" class=\"la-yes\" data-do=\"em-start-yes\" data-fid=\"em-start-yes\">Start again</button></div></div>" : "";
  return "<div class=\"em-eh\"><h3 class=\"em-t\" id=\"em-t\" tabindex=\"-1\">Change the words, for " + esc(e.first) + " only</h3>" + (s.askStart || s.saving ? "" : "<span class=\"em-ehb\"><button type=\"button\" class=\"linkbtn\" data-do=\"em-start\" data-fid=\"em-start\">Start again</button>" +
      "<button type=\"button\" class=\"linkbtn\" data-do=\"em-see\" data-fid=\"em-see\">See the email</button></span>") + "</div>" + ask +
    "<div class=\"em-boxes\" role=\"group\" aria-labelledby=\"em-t\">" + html + "<button type=\"button\" class=\"linkbtn em-add\" data-do=\"em-add\" data-fid=\"em-add\"" + (s.saving ? " disabled" : "") + ">+ Add a line</button></div>";
}
/** The boxes grow with their words. */
const emGrow = only => (only ? [only] : $$(".em-box", dlg)).forEach(x => { x.style.height = "auto"; x.style.height = x.scrollHeight + 2 + "px"; });
/* a box typed in: its words are held for this client (the same as the standard words: nothing held, so it follows them again) */
dlg.addEventListener("input", ev => {
  const x = ev.target, s = pd && pd.email; if (!s || sheetKind !== "docs" || !x.dataset || !x.dataset.em) return;
  const b = bookingAt(s.row), t = emHeld(s.row, s.kind), key = x.dataset.em, part = b && emailOf(b, s.kind).list.flatMap(p => p.parts).find(y => y.key === key); if (!part) return;
  const v = x.value.slice(0, EM_MAX);
  if (v === part.def) delete t.ed[key]; else t.ed[key] = v;
  emGrow(x);
});
dlg.addEventListener("focusin", ev => { const s = pd && pd.email, x = ev.target; if (s && sheetKind === "docs" && x.dataset && x.dataset.em) emHeld(s.row, s.kind).last = x.dataset.em; });

/* ---------- Deposit due (Part C, on the Book form and the booking email's sheet) ---------- */
const EM_DUE = [["1", "Tomorrow"], ["3", "3 days"], ["7", "1 week"], ["day", "Pick a day"]];
/** The four chips; picked = "1", "3", "7", "day" or "" for none. */
const emDueChips = (act, picked, fid, off) => "<div class=\"dk-chips\" role=\"radiogroup\" aria-labelledby=\"" + fid + "-l\">" + EM_DUE.map(d => "<button type=\"button\" class=\"dk-chip\" role=\"radio\" aria-checked=\"" + (d[0] === picked) +
  "\" data-do=\"" + act + "\" data-v=\"" + d[0] + "\" data-fid=\"" + fid + "-" + d[0] + "\"" + (off ? " disabled" : "") + ">" + d[1] + "</button>").join("") + "</div>";
/** The day a chip stands for, from today ("" for Tomorrow when that is the worked-out day, so nothing is typed). */
const emDueOf = (v, worked) => { const d = addDays(todayIso(), +v); return v === "1" && worked === d ? "" : d; };
/** Which chip the booking's due day is. */
function emDuePick(b) {
  const h = moneyOf(b).hold, u = h.until, today = todayIso();
  return !u || h.ended ? "" : u === addDays(today, 1) ? "1" : u === addDays(today, 3) ? "3" : u === addDays(today, 7) ? "7" : "day";
}
function emDueHtml(b, s) {
  if (!heldOf(b)) return "";                                              /* waiting on the deposit, with a day it is due by */
  const pick = s.pick ? "day" : emDuePick(b), off = s.dueBusy || s.saving, u = moneyOf(b).hold.until;
  return "<div class=\"em-due\" role=\"group\" aria-labelledby=\"em-due-l\"><span class=\"em-l\" id=\"em-due-l\">Deposit due</span>" + emDueChips("em-due", pick, "em-due", off) +
    (pick === "day" ? "<div class=\"em-day\"><label class=\"sr\" for=\"em-day\">The day the deposit is due</label><input class=\"inp wm-card\" id=\"em-day\" data-fid=\"em-day\" type=\"date\" min=\"" + todayIso() + "\"" +
      (emIsDay(b.date) ? " max=\"" + b.date + "\"" : "") + " value=\"" + esc(u || "") + "\"" + (off ? " disabled" : "") + "><button class=\"btn\" type=\"button\" data-do=\"em-day-save\" data-fid=\"em-day-save\"" + (off ? " disabled" : "") + ">Save</button></div>" : "") +
    "<p class=\"err em-due-err\" role=\"alert\">" + esc(s.dueErr) + "</p><p class=\"em-due-said\" role=\"status\">" + esc(s.dueBusy ? "Saving…" : s.dueSaid) + "</p></div>";
}
/** Saves the typed due day (Money "Hold until", as Change due day does): the words, the invoice and the reminders then agree. */
async function emDueSave(value) {
  const s = pd && pd.email, b = s && bookingAt(s.row); if (!b || s.dueBusy || s.saving) return;
  if (value && emIsDay(b.date) && value > b.date) { s.dueSaid = ""; s.dueErr = "The deposit can’t be due after the event."; pdDraw(); return; }
  s.dueErr = ""; s.dueSaid = "";
  if (value === txt(b.holdUntil)) { s.pick = false; pdDraw(); return; }
  s.dueBusy = true; pdDraw();
  const res = await save("saveClient", { kind: "booking", row: b.row, id: b.id, invoice: b.invoice, holdUntil: value, was: { "Hold until": txt(b.holdUntil) } }, data => { const y = data.bookings.find(r => r.row === b.row); if (y) y.holdUntil = value; });
  const why = !res && (($("#err", dlg) && $("#err", dlg).textContent) || $("#toast").textContent || "That didn’t save.");
  if (!pd || pd.email !== s) return;
  s.dueBusy = false;
  const y = bookingAt(s.row), u = y && moneyOf(y).hold.until;
  if (res) { s.pick = false; s.dueSaid = "Saved: deposit due " + (u ? heldDay(u) : "as worked out") + "."; pdRemake(); }      /* the invoice says the new day too */
  else s.dueErr = why;
  pdDraw();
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
  const s = pd && pd.email, b = s && bookingAt(s.row); if (!s || !b || s.saving || s.stop || s.dueBusy) return;
  const K = EMAIL_KINDS[s.kind];
  if (!replace && K.has(b)) { s.ask = true; pdDraw(); return; }
  const files = pd.items.map(it => it.blob ? { name: it.name, blob: it.blob } : null); if (files.some(x => !x)) return;
  const e = emailOf(b, s.kind), row = s.row, err = () => $("#err", dlg);
  s.ask = false; s.saving = true; pdDraw();
  /* the subject is the booking email's (a reply keeps its chain's); version 69: by = who signed it, so the locked in email starts on them */
  const arg = { row, id: b.id, subject: emailSubject(b), plain: e.plain, html: e.html, replace: !!replace, files: await Promise.all(files.map(async f => ({ name: f.name, data: await emB64(f.blob) }))) };
  if (s.kind === "booking") arg.by = e.by;
  const res = await save(K.fn, arg, () => {});
  if (!pd || pd.email !== s) return;
  s.saving = false;
  if (res && res.exists) { s.ask = true; pdDraw(); return; }                 /* another phone made one meanwhile */
  if (!res) { pdDraw(); const box = err(); if (box) box.textContent = $("#toast").textContent; return; }
  delete emTyped[row + ":" + s.kind];                                        /* what was typed goes once the draft is made */
  if (s.back) { sheetReturn = null; pdDone(); s.back(K.done(e.first)); } else { hide(); toast(K.done(e.first)); }
}
Object.assign(TAPS, {
  "em-go": () => emailToDrafts(false),
  "em-yes": () => emailToDrafts(true),
  "em-no": () => { if (pd && pd.email) { pd.email.ask = false; pdDraw(); } },
  /* who signs: the name, phone and words follow at once; boxes he changed stay as typed */
  "em-by": el => { const s = pd && pd.email; if (!s || s.saving) return; emHeld(s.row, s.kind).by = +el.dataset.by; pdDraw(); },
  "em-edit": () => { const s = pd && pd.email; if (!s) return; s.edit = true; pdDraw(); focusQuietly($("#em-t", dlg)); },
  /* version 69 review: the email as it will read, with the typed words kept; Change the words goes back to the boxes */
  "em-see": () => { const s = pd && pd.email; if (!s) return; s.edit = false; pdDraw(); focusQuietly($("#em-t", dlg)); },
  "em-start": () => {
    const s = pd && pd.email; if (!s) return;
    const t = emHeld(s.row, s.kind);
    if (Object.keys(t.ed).length) { s.askStart = true; pdDraw(); focusQuietly($("[data-fid=em-start-no]", dlg)); return; }      /* asks first only if something was changed */
    t.added = []; pdDraw();
  },
  "em-start-yes": () => { const s = pd && pd.email; if (!s) return; Object.assign(emHeld(s.row, s.kind), { ed: {}, added: [], last: "" }); s.askStart = false; pdDraw(); focusQuietly($("[data-fid=em-start]", dlg)); },
  "em-start-no": () => { const s = pd && pd.email; if (!s) return; s.askStart = false; pdDraw(); focusQuietly($("[data-fid=em-start]", dlg)); },
  /* Add a line: an empty box after the one last used (before the closing line when none has been) */
  "em-add": () => {
    const s = pd && pd.email; if (!s || s.saving) return;
    const t = emHeld(s.row, s.kind), key = "add" + (++t.n);
    t.added.push({ key, after: t.last || "" }); t.last = key; pdDraw();
    const box = $("[data-fid=em-box-" + key + "]", dlg); if (box) { box.focus({ preventScroll: true }); box.scrollIntoView({ block: "center", behavior: lessMotion() ? "auto" : "smooth" }); }
  },
  "em-due": el => {
    const s = pd && pd.email, b = s && bookingAt(s.row); if (!b || s.dueBusy) return;
    if (el.dataset.v === "day") { s.pick = true; s.dueErr = ""; pdDraw(); focusQuietly($("#em-day", dlg)); return; }
    s.pick = false; emDueSave(emDueOf(el.dataset.v, workedHold(b)));
  },
  "em-day-save": () => {
    const box = $("#em-day", dlg), v = box ? txt(box.value) : "", s = pd && pd.email;
    if (!emIsDay(v)) { if (s) { s.dueErr = "Pick the day the deposit is due."; pdDraw(); } return; }
    emDueSave(v);
  }
});

/* ---------- version 50: the booking email's block on the booking's sheet ----------
   Where the booking email is up to, with See the email and Make another (version 69: both open the sheet, and so does Make the
   booking email), or an email box when there is none yet. The app still never sends. */
const ebState = {};                  /* row: {typed: an email typed in the box, err: why it wasn't saved, busy: the words while it saves} */
/** The block near the top of a paid booking's sheet. */
function emailBlock(b) {
  const f = moneyOf(b); if (f.free || f.cancelled || !txt(b.invoice)) return "";
  const st = ebState[b.row] || {}, to = txt(b.email), sent = /^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? b.invoiceSent : "", draft = txt(b.emailDraft);
  if (!draft && !sent && (f.stage !== "waiting" || f.past)) return "";      /* paid, or the event has been, with no booking email: nothing to ask for */
  const hold = f.stage === "waiting" && f.deposit != null && f.hold.until && !f.hold.ended ? money(f.deposit) + " deposit locks in the date, due " + heldDay(f.hold.until) + "." : "";
  const busy = st.busy ? " busy" : "", off = st.busy ? " aria-disabled=\"true\"" : "";
  const key = (cls, tap, words, fid) => "<button type=\"button\" class=\"k " + cls + busy + " eb-k\" data-do=\"" + tap + "\" data-row=\"" + b.row + "\" data-fid=\"" + fid + "\"" + off + "><span class=\"dk-fill\" aria-hidden=\"true\"></span><span class=\"dk-lbl\">" + esc(st.busy && st.busyKey === fid ? st.busy : words) + "</span></button>";
  const head = (title, line) => "<div class=\"eb-t\"><span class=\"eb-i\" aria-hidden=\"true\"><svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3.5 6.5l8.5 6.5 8.5-6.5\"/></svg></span><div><h3 class=\"eb-h\" id=\"eb-h\">" + title + "</h3><p class=\"eb-p\">" + line + "</p></div></div>";
  const taken = depositTold(b).kind === "taken" ? emailTakenNote(b, "booking") : "";
  let body;
  if (draft || sent) body = head(sent ? "Booking email sent " + esc(fmt(sent)) : "Booking email is in Gmail drafts", "To " + esc(to || "no email yet") + ", with the invoice and hire agreement." + (sent ? "" : " Send it from Gmail on the laptop.")) +
    "<div class=\"eb-two\"><button type=\"button\" class=\"k k-ivory\" data-do=\"eb-see\" data-row=\"" + b.row + "\" data-fid=\"eb-see\"" + off + ">See the email</button>" + key("k-dark", "eb-make", "Make another", "eb-again") + "</div>";
  else if (dkEmailOk(to)) body = head("No booking email yet", "To " + esc(to) + ", with the invoice and hire agreement.") + key("k-gold wide", "eb-make", "Make the booking email", "eb-make");
  else body = head("No booking email yet", "Add their email, then check the booking email with the invoice and hire agreement.") + ebBox(b, key);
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
/**
 * Opens an email's sheet from a booking's page or sheet; closing it, or making the draft, comes back there with focus on the key
 * that opened it (or the title once that key has gone), and the done words in its message line.
 */
function emailFrom(row, kind, sel, then) {
  const id = "b" + row;
  openEmailSheet(row, kind, made => {
    if (then) then(made);
    if (!whoOf(id)) { hide(); if (made) toast(made); return; }
    openSheet(id, true, made || "");
    focusQuietly(sel.split(/,\s*/).map(x => $(x, dlg)).find(Boolean) || $("#dlg-title", dlg));      /* the first of them still there, in that order */
  });
}
/** Make the booking email (or Make another): saves an email typed in the block first, then opens the sheet. */
async function ebMake(row, fid) {
  const b = bookingAt(row), st = ebState[row] = Object.assign({}, ebState[row] || {}); if (!b || st.busy) return;
  const box = $("#eb-email", dlg), typed = box ? txt(box.value) : "";
  if (box) {
    st.typed = typed;
    if (!dkEmailOk(typed)) { st.err = typed ? KEEN_WORDS.badEmail : "Type their email first."; ebRedraw(row); focusQuietly($("#eb-email", dlg)); return; }
    st.err = ""; st.busyKey = fid; st.busy = "Saving the email"; ebRedraw(row);
    const ok = await save("saveClient", { kind: "booking", row, id: b.id, invoice: b.invoice, details: { "Email": typed }, was: { "Email": txt(b.email) } }, data => { const y = data.bookings.find(r => r.row === row); if (y) y.email = typed; });
    st.busy = "";
    if (!ok) { st.err = ($("#err", dlg) && $("#err", dlg).textContent) || "That didn’t save."; ebRedraw(row); return; }
    ebState[row] = {};
  }
  emailFrom(row, "booking", "[data-fid=" + fid + "], [data-fid=eb-see], [data-fid=eb-make]");
}
Object.assign(TAPS, {
  "eb-see": el => emailFrom(+el.dataset.row, "booking", "[data-fid=eb-see]"),
  "eb-make": el => ebMake(+el.dataset.row, el.dataset.fid)
});
