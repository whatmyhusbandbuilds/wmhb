"use strict";
/* wmhb app: the client sheets (Aadil's workflow of 27 Nov 2026; split in two in version 22).
   - The client sheet is about the client, the event and the package. Since version 30 it is the info sheet (info.js): what
     opens is for looking, and its Edit form changes the details, the times and the notes. It opens from the day card's details,
     the list, search, Event day and anywhere else a client is opened to look at.
   - The Money sheet holds the money: bar B, the amount box, the bond tick and History, and for a cancelled booking its
     refund. It opens from the swipe's Money button, the calendar's Money option, a Money card, the bonds list, a row under
     "Refunds to send" and Event day's Deposit and Full payment.
   Both work like a form (version 20): a payment typed in, the bond tick, how they got in touch, a Remove in History and an
   enquiry's status are all held until Confirm, which saves them in one go. Closing one while it holds changes asks first.
   Nothing has Undo: a payment logged by mistake is removed in History. A payment is never deleted: it is marked removed in
   the tracker, keeps its line in History, and counts for nothing. An enquiry has one sheet, as before. */

let sheetFor = "", sheetPart = "", held = null, histOpen = false, barWas = null, clientView = "", bkAsk = "";      /* sheetPart "money": the Money sheet; "steps": the booking's page (version 65); "" the client sheet. bkAsk: the payment its row asks about */
const bookingAt = row => (S.data.bookings || []).find(b => b.row === row);
const enquiryAt = row => (S.data.enquiries || []).find(q => q.row === row);
const whoOf = id => !S.data || !id ? null : id[0] === "b" ? bookingAt(+id.slice(1)) : enquiryAt(+id.slice(1));
/* A booking's statuses, in their colours. They follow the hire money, so the client sheet only shows the one it is at. */
const BOOKING_KEYS = [["waiting", "Waiting on deposit"], ["deposit", "Deposit received"], ["booked", "Booked"], ["done", "Done"]];
const dayMon = iso => iso ? dParts(iso).d + " " + dParts(iso).mo : "";
/**
 * What the sheet holds until Confirm. pay = the amount typed in. bond = the bond tick as it now is (null: not touched).
 * source = {source, handle} picked (null: not touched). remove = History rows to remove ("Payments12"). status = an enquiry's
 * new status. eventDate = the date asked for when an enquiry becomes a booking. refundSent = the tick (null: not touched).
 */
const freshHeld = id => ({ id, pay: "", prefill: "", bond: null, source: null, remove: [], status: "", eventDate: undefined, refundSent: null, saving: false, edit: null, once: "" });      /* edit: the info sheet's Edit form, as typed (version 30); null while it shows what opens */
/** What is held, as it counts now: nothing while it is being saved (the screen already shows it). */
const holding = () => held && held.id === sheetFor && !held.saving ? held : freshHeld(sheetFor);

/* ---------- the sheets ---------- */
const openClient = row => openSheet("b" + row);
const openMoney = row => openSheet("b" + row, false, "", "money");
/**
 * The Money sheet straight at logging a payment (version 29: a To chase row, or Log a payment): the amount box filled in with
 * that payment's amount and in view (focused when there is no amount to fill in). The filled-in amount alone isn't a change,
 * so closing the sheet doesn't ask.
 */
function openPayment(row, amount) {
  openMoney(row);
  if (!held || held.id !== "b" + row) return;
  if (amount > 0) { held.pay = held.prefill = String(Math.round(amount * 100) / 100); openSheet("b" + row, true); }
  const box = $("#other", dlg); if (!box) return;
  const fld = box.closest(".fld") || box, top = fld.getBoundingClientRect().top - dlg.getBoundingClientRect().top + dlg.scrollTop - 16;
  if (top > dlg.clientHeight * .5) dlg.scrollTop = Math.max(0, top);
  if (!(amount > 0)) focusQuietly(box);          /* filled in: Confirm is all it needs, so no keyboard over it; empty: ready to type */
}
/**
 * Opens a client's sheet. keep = it is only being drawn again (or came back from a smaller sheet): what it holds stays.
 * said = what was saved. part = "money" for the Money sheet; otherwise the client sheet (version 22).
 */
function openSheet(id, keep, said, part) {
  const x = whoOf(id); if (!x) { hide(); return; }
  if (keep && id === sheetFor && (cnTyping() || actAt[0] === "p")) { laStale = true; return; }      /* version 59: never redrawn under her while she types call notes (version 72: or the action line) */
  if (!keep || !held || held.id !== id) { held = freshHeld(id); histOpen = false; sheetPart = part || ""; laSaid = null; laAsk = 0; holdEd = null; laSide = ""; laStale = false; bkAsk = ""; }
  const again = sheetKind === "client" && sheetFor === id;
  const slotSaid = again && $("#said", dlg) ? $("#said", dlg).textContent : "", slotErr = again && $("#err", dlg) ? $("#err", dlg).textContent : "";
  sheetFor = id;
  const booking = id[0] === "b", f = booking ? moneyOf(x) : null;
  const money = booking && sheetPart === "money", info = booking && !money, editing = info && !!held.edit, steps = info && !editing && sheetPart === "steps";      /* version 67: a cancelled one too */
  if (editing) infoFollow(x);
  if (steps && !f.cancelled && held.pay === held.prefill && !held.saving) { const fill = f.stage === "waiting" ? f.next && f.next.amount : f.owing; held.pay = held.prefill = fill > 0 ? String(Math.round(fill * 100) / 100) : ""; }      /* version 65: the box opens with what is left of the deposit, or what is owing; version 71: and follows it until it is typed in, so a deposit the other phone logs isn't offered again */
  const view = id + (money ? "m" : editing ? "e" : "v");
  if (dlg.open && sheetKind === "client" && clientView !== view) swapNext = true;      /* version 52: another view of it (Money, Edit details, another client) cross-fades in place */
  clientView = view;
  const body = !booking ? lookAHtml(x)                    /* version 44: look A (enquiries.js), each tap saved as it is made */
    : money ? bookingHead(x) + (f.cancelled ? cancelledPart(x) : f.free ? "<p class=\"none\">A free event: nothing to pay, and no bond.</p>" : payPart(x) + holdPart(x) + bondPart(x)) + historyPart(x)
    : editing ? infoEdit(x) : steps ? bkPage(x) : infoView(x);
  /* the info sheet's view has nothing to confirm (version 30): only what was saved, when there is something to say */
  show("client", body + (!booking ? laFoot(id, said ? "" : slotErr) : steps ? sheetFoot("", said || slotSaid, said ? "" : slotErr) : info && !editing ? infoFoot(said || slotSaid, said ? "" : slotErr)
    : sheetFoot("<button class=\"btn big confirm\" type=\"button\" data-do=\"cs-confirm\" data-fid=\"cs-confirm\"" + (held.saving ? " disabled" : "") + ">" + (held.saving ? "Saving…" : "Confirm") + "</button>", said || slotSaid, said ? "" : slotErr)));
  dlg.setAttribute("aria-label", !booking ? "Enquiry" : money ? "Money" : editing ? "Edit details" : "Client");
  if (money && !f.cancelled || steps) growBar(id, f);
  if (info) { sheetReturn = editing ? infoBack : null; if (editing) { growNotes(); ciFit(); } }        /* Edit's Cancel, Escape, the dark layer and a swipe down go back to the view */
}
SHEETS.client = {
  sync() { if (!whoOf(sheetFor)) { hide(); return; } keepFocus(() => openSheet(sheetFor, true)); },
  dirty: () => {
    if (!held || held.id !== sheetFor || held.saving) return false;
    const typed = held.pay; if (held.prefill && held.pay === held.prefill) held.pay = "";       /* only the amount it opened with: not a change */
    const any = changesOf(whoOf(sheetFor)).any; held.pay = typed;
    const hd = holdEd && holdEd.id === sheetFor && holdEd.open && sheetPart === "money" ? holdEd : null;          /* a day typed in Change and not saved yet */
    return any || (!!hd && hd.value !== (txt(whoOf(sheetFor).holdUntil) || (moneyOf(whoOf(sheetFor)).hold.until || "")));
  },
  reopen() { if (whoOf(sheetFor)) openSheet(sheetFor, true); }
};

function bookingHead(b) {
  const f = moneyOf(b), where = [txt(b.venue), txt(b.suburb)].filter(Boolean).join(", ");
  return "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(b.client) + "</h2>" +
    "<p class=\"sub\">" + [txt(b.type), f.date ? dayOf(f.date) : "No date yet", timesWords(timesOf(b)), where].filter(Boolean).map(p => "<span class=\"nw\">" + esc(p) + "</span>").join(", ") + (txt(b.invoice) ? " <span class=\"csinv\">" + esc(b.invoice) + "</span>" : "") + "</p>";
}
function enquiryHeadOf(q) {
  const date = parseLoose(q.date), when = date ? dayOf(date) : txt(q.date) || "no date yet", venue = venueIn(q.message).trim();
  const gd = date && S.gb.get(date), full = !!gd && gd.live;          /* both guestbooks out on its day (version 37) */
  const src = (sheetFor === "q" + q.row && holding().source) || sourceOf(q, true);
  return "<div class=\"pk-k\">Enquiry</div><h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(q.name) + "</h2><p class=\"sub\">" + esc([txt(q.type), venue, when].filter(Boolean).join(", ")) + "</p>" +
    "<div class=\"cstag\">" + sourceTag(src, "q" + q.row) + "</div>" +
    (full ? "<div class=\"warn\">Both guestbooks are out on " + fmt(date) + ". Check before booking " + esc(withoutBrackets(q.name)) + ".</div>" : "");      /* one booking on the day: a guestbook is free, no note */
}
/* an add-on is on when the tracker says Yes (or ticks it), or gives it an amount */
const addOnOn = v => isYes(v) || /^(true|✓|✔)$/i.test(txt(v)) || num(v) > 0;
/** The add-ons on a booking, in words, from the Money tab: custom board, highlight reel, extra hours, host, no power point, travel, discount. */
function addOnsOf(b) {
  const out = [], n = v => Math.abs(num(v)), plural = (k, w) => k + " " + w + (k === 1 ? "" : "s");
  if (addOnOn(b.customDesign)) out.push("Custom board");
  if (addOnOn(b.highlightReel)) out.push("Highlight reel");
  if (n(b.extraHours) > 0) out.push(plural(n(b.extraHours), "extra hour"));
  if (n(b.hostHours) > 0) out.push("Host, " + plural(n(b.hostHours), "hour"));
  if (noPowerPoint(b)) out.push("No power point");
  if (n(b.travelFee) > 0) out.push("Travel " + money(n(b.travelFee)));
  if (n(b.discount) > 0) out.push("Discount " + money(n(b.discount)));
  return out;
}
/**
 * The money, as bar B: what is paid, big, and what is still to go; a line filled in the status colour, with a stop at the
 * deposit and one at the total that turn green with a tick once reached. While an amount is typed it shows ahead of what
 * is paid, lighter, until Confirm. Below it, one box for what came in.
 */
function payPart(b) {
  const f = moneyOf(b), h = holding();
  return barHtml_(f, typedAmount(h.pay)) +
    (f.owing > 0 ? "<div class=\"fld paybox\"><label for=\"other\">How much came in? ($)</label><input class=\"inp wm-card\" id=\"other\" type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" data-fid=\"other\" value=\"" + esc(h.pay) + "\"" + (held.saving ? " disabled" : "") + "></div>" : "");
}
const typedAmount = v => { const n = Math.round(num(v) * 100) / 100; return n > 0 ? n : 0; };
const pct = (part, whole) => whole > 0 ? Math.max(0, Math.min(100, part / whole * 100)) : 0;
function barHtml_(f, typed) {
  const paidW = pct(f.received, f.total), newW = Math.max(paidW, pct(f.received + typed, f.total)), dep = f.deposit != null && f.deposit > 0 && f.total > 0 && f.deposit < f.total ? f.deposit : null;
  const depAt = dep == null ? 0 : pct(dep, f.total), depOn = dep != null && f.received >= dep, totOn = f.total > 0 && f.received >= f.total;
  const stop = (cls, at, on) => "<span class=\"mstop " + cls + (on ? " on" : "") + "\" style=\"left:" + at.toFixed(2) + "%\">" + (on ? "✓" : "") + "</span>";
  const said = money(f.received) + " paid of " + money(f.total) + (dep != null ? ". Deposit " + money(dep) + (depOn ? " in" : " not in yet") : "") + ". " + (totOn ? "Paid in full." : money(f.owing) + " to go.");
  return "<div class=\"mbar2 st-" + f.stage + "\">" +
    "<div class=\"mtop\"><span class=\"mpaid\">" + money(f.received) + " <span>paid</span></span><span class=\"mgo\">" + (totOn ? "Paid in full" : f.total > 0 ? money(f.owing) + " to go" : "No total yet") + "</span></div>" +
    "<div class=\"mline\" role=\"img\" aria-label=\"" + esc(said) + "\"><span class=\"mtrack\"></span><span class=\"mfill\" style=\"width:" + paidW.toFixed(2) + "%\"></span>" +
    "<span class=\"mnew\" style=\"left:" + paidW.toFixed(2) + "%;width:" + (newW - paidW).toFixed(2) + "%\"></span>" +
    (dep != null ? stop("dep", depAt, depOn) + "<span class=\"mlab dep" + (depAt > 55 ? " end" : depAt < 14 ? " start" : "") + "\" style=\"left:" + depAt.toFixed(2) + "%\">Deposit " + money(dep) + "</span>" : "") +
    stop("full", 100, totOn) + "<span class=\"mlab full\">Total " + money(f.total) + "</span></div></div>";
}
/** The fill grows from where it was when money comes in (not with reduced motion). */
function growBar(id, f) {
  const fill = $(".mfill", dlg), w = pct(f.received, f.total);
  if (fill && barWas && barWas.id === id && Math.abs(barWas.w - w) > 0.01 && !lessMotion()) {
    fill.style.transition = "none"; fill.style.width = barWas.w.toFixed(2) + "%"; void fill.offsetWidth;
    fill.style.transition = ""; fill.style.width = w.toFixed(2) + "%";
  }
  barWas = { id, w };
}
/** The typed amount, shown ahead of what is paid as it is typed (without drawing the sheet again). */
function previewPay() {
  const b = whoOf(sheetFor); if (!b || sheetFor[0] !== "b") return;
  const f = moneyOf(b), paidW = pct(f.received, f.total), newW = Math.max(paidW, pct(f.received + typedAmount(held.pay), f.total)), el = $(".mnew", dlg);
  if (el) el.style.width = (newW - paidW).toFixed(2) + "%";
}
/**
 * The bond, as one tick box. Before the event: "Bond" and its amount, ticked once it is paid (Confirm logs Bond in). From the day after
 * the event: "Bond given back" (Confirm logs Bond back). A package with no bond has no row. The bond isn't in History.
 */
function bondState_(b) {
  const f = moneyOf(b);
  if (f.bond === "none" || f.cancelled) return null;
  if (!f.past) { const amount = f.bond === "held" ? f.bondHeld : num(f.bondAmount); return { after: false, was: f.bond === "held" || f.bond === "back", amount, label: "Bond " + money(amount) }; }
  if (f.bond === "due") return { after: true, none: true };
  return { after: true, was: f.bond === "back", amount: f.bondHeld, label: "Bond given back" };
}
/** The bond tick box. on = how it is ticked now. tap and fid = what a tap does and its id (it is on the client sheet and on Event day's). */
function bondTick(b, on, tap, fid) {
  const st = bondState_(b); if (!st) return "";
  if (st.none) return "<p class=\"none\">No bond was paid, so there is nothing to give back.</p>";
  const words = on ? (st.after ? "Given back" : "Paid") : st.after ? "Not given back yet" : "Not in yet";
  return "<button class=\"tickf bondtick" + (on ? " on" : "") + "\" type=\"button\" data-do=\"" + tap + "\" data-fid=\"" + fid + "\" aria-pressed=\"" + on + "\"><span class=\"box\" aria-hidden=\"true\">" + CHECK + "</span><span class=\"bl\">" + esc(st.label) + "</span><span class=\"bs\">" + words + "</span></button>";
}
function bondPart(b, page) {
  const st = bondState_(b); if (!st) return "";
  const h = holding(), on = h.bond == null ? !!st.was : h.bond;
  return "<h3 class=\"sh\">Bond, held apart</h3>" + bondTick(b, on, "cs-bond", "cs-bond") + (page ? bondText(b) : "");
}
/**
 * Version 69 (Aadil, 22 Dec): the bond is optional, so a friendly text, never a chase. On the booking's page, from 7 days before the
 * balance is due until the event, while the bond isn't in and there is a phone number: Text a reminder opens the phone's own
 * messages with the words ready. Nothing is sent from here, and no bank details are in it.
 */
function bondText(b) {
  const f = moneyOf(b), today = todayIso(), phone = contactRows(b, false).find(r => r[0] === "Phone");
  if (f.bond !== "due" || f.cancelled || f.free || !f.date || !f.balanceDue || today < addDays(f.balanceDue, -7) || today > f.date || !phone) return "";
  const words = "Hi " + calendarName(txt(b.client)) + "! Just a friendly reminder about the " + money(f.bondAmount) + " refundable bond for your " + (EMAIL_EVENT[txt(b.type)] || "event") + " on " + holdLong(f.date) +
    ". You can pay it to the same account with the reference " + txt(b.invoice) + ", and it comes straight back within 7 days of your event. Thank you, wmhb";
  return "<div class=\"bk-links\"><a class=\"linkbtn\" href=\"sms:" + esc(telOf(phone[1])) + "?&body=" + esc(encodeURIComponent(words)) + "\" data-fid=\"bk-text\">Text a reminder</a></div>";
}
/* ---------- the day the date is held until (version 49, brief section 4) ----------
   While a booking waits on its deposit, its Money sheet says "Date held until Thu 17 Dec" (amber "Hold ended …" once it has
   passed), with Change: a date box, Save and Cancel. Save goes to the tracker at once (Money "Hold until"), not with Confirm,
   and says so with Undo, which puts back what was there. A typed day wins over the worked-out one; clearing it goes back. */
let holdEd = null;              /* {id, open, value, said, undo}: one sheet's Change box, what is typed in it, and its last save */
const holdState = id => holdEd && holdEd.id === id ? holdEd : (holdEd = { id, open: false, value: "", said: "", undo: undefined });
/** The day worked out from the tracker, as if nothing were typed in Hold until. */
const workedHold = b => moneyOf(Object.assign({}, b, { holdUntil: "" })).hold.until;
function holdPart(b) {
  const w = heldOf(b); if (!w) return "";
  const st = holdState("b" + b.row), h = moneyOf(b).hold, worked = h.typed ? workedHold(b) : null, busy = !!st.busy;
  const edit = st.open ? "<div class=\"hold-ed\" id=\"hold-ed\"><div class=\"fld\"><label for=\"hold-d\">Deposit due</label><input class=\"inp wm-card\" id=\"hold-d\" type=\"date\" data-fid=\"hold-d\" value=\"" + esc(st.value) + "\"" + (busy ? " disabled" : "") + "></div>" +
    "<div class=\"hold-b\"><button class=\"btn\" type=\"button\" data-do=\"hold-save\" data-fid=\"hold-save\"" + (busy ? " disabled" : "") + ">Save</button><button class=\"btn line\" type=\"button\" data-do=\"hold-cancel\" data-fid=\"hold-cancel\">Cancel</button></div>" +
    (h.typed ? "<button class=\"linkbtn hold-auto\" type=\"button\" data-do=\"hold-auto\" data-fid=\"hold-auto\"" + (busy ? " disabled" : "") + ">" + (worked ? "Go back to the worked-out day, " + esc(heldDay(worked)) : "Go back to the worked-out day") + "</button>" : "") + "</div>" : "";
  return "<div class=\"hold" + (w.ended ? " ended" : "") + "\" role=\"group\" aria-labelledby=\"hold-w\"><div class=\"hold-top\"><p class=\"hold-w\" id=\"hold-w\">" + esc(w.words) + "</p>" +
    (st.open ? "" : "<button class=\"btn line hold-ch\" type=\"button\" data-do=\"hold-open\" data-fid=\"hold-open\" aria-expanded=\"false\" aria-controls=\"hold-ed\" aria-label=\"Change the day the deposit is due\">Change</button>") + "</div>" +
    (h.typed && !st.open ? "<p class=\"hold-n\">Typed in on the Money tab" + (worked ? ". Worked out, it would be " + esc(heldDay(worked)) : "") + ".</p>" : "") + edit +
    "<p class=\"hold-said\" role=\"status\">" + (st.said ? esc(st.said) + (st.undo !== undefined ? " <button type=\"button\" class=\"la-undo\" data-do=\"hold-undo\" data-fid=\"hold-undo\">Undo</button>" : "") : "") + "</p>" +
    (st.said && txt(b.emailDraft) && !/^\d{4}-\d{2}-\d{2}$/.test(txt(b.invoiceSent)) ? "<button class=\"k k-ivory wide hold-mail\" type=\"button\" data-do=\"hold-mail\" data-fid=\"hold-mail\">Make the email again</button>" : "") + "</div>";      /* version 69: the draft says the old day */
}
/** Saves Hold until (an ISO day, or "" to go back to the worked-out day) at once. undo = what to put back after, or undefined for none. */
async function saveHold(b, value, said, undo) {
  const id = "b" + b.row, st = holdState(id); if (st.busy) return;
  st.busy = true; st.said = ""; st.undo = undefined;
  const res = await save("saveClient", { kind: "booking", row: b.row, id: b.id, invoice: b.invoice, holdUntil: value, was: { "Hold until": txt(b.holdUntil) } }, data => { const y = data.bookings.find(r => r.row === b.row); if (y) y.holdUntil = value; });
  st.busy = false;
  if (res) { st.open = false; st.said = said; st.undo = undo; }
  if (dlg.open && sheetKind === "client" && sheetFor === id) {
    keepFocus(() => openSheet(id, true));
    if (res) { const u = $("[data-fid=hold-undo]", dlg) || $("[data-fid=hold-open]", dlg); if (u) focusQuietly(u); }
  }
}
/** What a change to the bond tick saves: a new Bond in or Bond back row, or (unticked) its rows marked removed. null = no change. */
function bondChanges(b, on) {
  const st = bondState_(b); if (!st || st.none || on === !!st.was) return null;
  const pays = S.payBy[b.invoice] || [], rows = what => pays.filter(p => what.includes(p.what) && p.row > 0).map(p => ({ tab: "Payments", row: p.row, amount: p.amount, invoice: b.invoice, what: p.what }));
  if (on) return { payments: [{ what: st.after ? "Bond back" : "Bond in", amount: st.amount }], remove: [], words: st.after ? "bond given back" : "bond in" };
  return { payments: [], remove: rows(st.after ? ["Bond back"] : ["Bond in", "Bond back"]), words: st.after ? "bond back taken off" : "bond taken off" };
}
/** The hire payments for this client, newest first, removed ones too. The bond isn't here: it has its own tick. */
const hirePays = b => (S.payAll[b.invoice] || []).filter(p => p.what === "Hire").slice().sort((p, q) => (p.date || "") < (q.date || "") ? 1 : (p.date || "") > (q.date || "") ? -1 : q.row - p.row);
/** The hire payments, folded away under "History (3)". */
function historyPart(b) {
  const all = hirePays(b);
  if (!all.length) return "<h3 class=\"sh\">History</h3><p class=\"none\">Nothing logged yet.</p>";
  return "<button class=\"hhead\" type=\"button\" data-do=\"cs-hist\" data-fid=\"cs-hist\" aria-expanded=\"" + histOpen + "\" aria-controls=\"hist\"><span>History (" + all.length + ")</span><svg class=\"chev\" aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\"><path d=\"M6 9l6 6 6-6\"/></svg></button>" +
    "<div class=\"coll" + (histOpen ? " open" : "") + "\" id=\"hist\"><div><div class=\"hrows\">" + all.map(historyRow).join("") + "</div></div></div>";
}
function historyRow(p, page) {
  const key = "Payments" + p.row, going = holding().remove.includes(key), words = "Payment, " + money(num(p.amount)) + (p.date ? ", " + dayMon(p.date) : "");
  if (page && bkAsk === key && !p.removed) return "<div class=\"hrow ask\" data-hrow=\"" + key + "\"><span class=\"hd\">" + esc(dayMon(p.date)) + "</span><span class=\"hq\">Remove this payment?</span><span class=\"hv\">" + money(num(p.amount)) + "</span><span class=\"ha\">" +
    "<button class=\"cardbtn wm-card hyes\" type=\"button\" data-do=\"h-yes\" data-key=\"" + key + "\" data-fid=\"hy-" + key + "\" aria-label=\"Remove " + esc(words) + "\">Remove</button>" +
    "<button class=\"linkbtn hx\" type=\"button\" data-do=\"h-keep\" data-key=\"" + key + "\" data-fid=\"hk-" + key + "\" aria-label=\"Keep " + esc(words) + "\">Keep</button></span></div>";      /* version 65: the booking's page asks in the row */
  const end = p.removed ? "<span class=\"hgone\">Removed " + esc(dayMon(p.removed)) + "</span>"
    : going ? "<span class=\"hgone\">Will be removed</span><button class=\"linkbtn hx\" type=\"button\" data-do=\"h-keep\" data-key=\"" + key + "\" data-fid=\"hk-" + key + "\" aria-label=\"Keep " + esc(words) + "\">Keep</button>"
    : p.row > 0 ? "<button class=\"linkbtn hx\" type=\"button\" data-do=\"h-remove\" data-key=\"" + key + "\" data-fid=\"hx-" + key + "\" aria-label=\"Remove " + esc(words) + "\">Remove</button>" : "<span class=\"hgone\">Saving…</span>";
  return "<div class=\"hrow" + (p.removed || going ? " gone" : "") + "\" data-hrow=\"" + key + "\"><span class=\"hd\">" + esc(dayMon(p.date)) + "</span><span class=\"hw\">Payment</span><span class=\"hv\">" + money(num(p.amount)) + "</span>" + end + "</div>";
}
/** A cancelled booking: why, and the refund still to send. Refund sent is a tick, held until Confirm. */
function cancelledPart(b) {
  const h = holding(), sentNow = h.refundSent == null ? !!txt(b.refundSent) : h.refundSent, refund = txt(b.refund) === "" ? null : num(b.refund), sentOn = txt(b.refundSent);
  return "<h3 class=\"sh\">Status</h3><p class=\"csdone\"><span class=\"skey st-done\">Cancelled</span>" + (txt(b.cancelReason) ? "<span>" + esc(b.cancelReason) + "</span>" : "") + "</p>" +
    "<div class=\"et-cx\" id=\"et-cx\">" + bkCxHtml(b) + "</div>" +      /* version 67: Set back */
    (refund == null ? "" : refund > 0 ? "<h3 class=\"sh\">Refund</h3><div class=\"refundbox\"><p class=\"rv\">" + (sentOn ? "Refund " + money(refund) + " sent" + (/^\d{4}-/.test(sentOn) ? " " + dayMon(sentOn) : "") : "Refund " + money(refund) + " to send") + "</p>" +
      "<button class=\"tickf\" type=\"button\" data-do=\"cs-refund\" data-fid=\"cs-refund\" aria-pressed=\"" + sentNow + "\"><span class=\"box\" aria-hidden=\"true\">" + CHECK + "</span>Refund sent</button></div>" : "<p class=\"none\">No refund to send.</p>");
}
function linksPart(b) {
  const onEventDay = live(b) && !moneyOf(b).past;
  return "<div class=\"cslinks\">" + (onEventDay ? "<button class=\"cardbtn wm-card\" type=\"button\" data-do=\"cs-event\" data-row=\"" + b.row + "\" data-fid=\"cs-event\">Event day details</button>" : "") +
    "<button class=\"cardbtn wm-card\" type=\"button\" data-do=\"cs-designs\" data-row=\"" + b.row + "\" data-fid=\"cs-designs\">Designs</button></div>";
}

/* ---------- Confirm: everything held, saved in one call ---------- */
/**
 * What the sheet holds that differs from the tracker, ready to save. any = something to save. problem = why it can't be
 * saved yet. arg = the parts for saveClient. change(data) = the same change on the app's copy. words = what was saved.
 */
function changesOf(x) {
  const out = { any: false, problem: "", arg: {}, words: [], change: null };
  if (!x || !held || held.id !== sheetFor) return out;
  const h = held, booking = sheetFor[0] === "b", arg = out.arg, edits = [], was = sourceOf(x, !booking);      /* edits(m, data): the same changes on the app's copy */
  arg.was = {};                                                     /* version 71: what the page had for the cells it changes, so nobody else's change is saved over */
  if (h.source && (h.source.source !== was.source || h.source.handle !== was.handle)) {
    arg.source = h.source; Object.assign(arg.was, { "Got in touch by": x.gotInTouch, "Handle or number": x.handle }); out.words.push("how they got in touch");
    edits.push(m => { m.gotInTouch = h.source.source; m.handle = h.source.handle; });
  }
  if (!booking) {
    const now = arg.was = txt(x.status) || "New";
    if (h.status && h.status !== now) { arg.status = h.status; out.words.push("the status"); }
    out.any = !!(arg.source || arg.status);
    out.change = data => { const q = data.enquiries.find(r => r.row === x.row); if (!q) return; edits.forEach(e => e(q));
      if (arg.status) { q.status = arg.status; q.what = arg.status === "Waiting on deposit" ? "Moved to bookings" : arg.status === "Cancelled" ? "Cancelled" : ""; q.closedUntil = ""; } };
    return out;
  }
  infoChanges(x, out, edits);                                       /* the info sheet's Edit: details, notes and times (version 30) */
  const f = moneyOf(x), typed = h.edit ? "" : txt(h.pay), pay = typedAmount(typed), payments = [], remove = [];      /* Edit (from the booking's page) never saves the box */
  if (typed !== "" && !(pay > 0)) out.problem = "Type the amount that came in, or clear the box.";
  else if (pay > f.owing) out.problem = "That’s more than the " + money(f.owing) + " still to pay.";
  if (pay > 0) { payments.push({ what: "Hire", amount: pay }); out.words.push("payment " + money(pay)); }
  const bond = h.bond == null ? null : bondChanges(x, h.bond);
  if (bond) { payments.push.apply(payments, bond.payments); remove.push.apply(remove, bond.remove); out.words.push(bond.words); }
  const gone = h.remove.map(key => (S.data.payments || []).find(r => "Payments" + r.row === key)).filter(p => p && !p.removed);
  gone.forEach(p => remove.push({ tab: "Payments", row: p.row, amount: p.amount, invoice: x.invoice, what: p.what }));
  if (gone.length) out.words.push(gone.length === 1 ? "1 payment removed" : gone.length + " payments removed");
  if (h.refundSent != null && h.refundSent !== !!txt(x.refundSent)) { arg.refundSent = h.refundSent; out.words.push(h.refundSent ? "refund sent" : "refund not sent yet"); }
  if (payments.length) arg.payments = payments;
  if (remove.length) arg.remove = remove;
  out.any = !!(arg.source || arg.payments || arg.remove || "refundSent" in arg || arg.details || arg.notes || arg.times || (typed !== "" && out.problem));
  out.change = data => {
    const m = data.bookings.find(r => r.row === x.row); if (!m) return;
    edits.forEach(e => e(m, data));
    (arg.payments || []).forEach((p, i) => data.payments.push({ row: -(Date.now() + i), date: todayIso(), invoice: x.invoice, client: x.client, amount: p.amount, what: p.what, note: "", removed: "" }));
    (arg.remove || []).forEach(e => { const r = data.payments.find(y => y.row === e.row); if (r) r.removed = todayIso(); });
    if ("refundSent" in arg) m.refundSent = arg.refundSent ? todayIso() : "";
    recount(data, x.invoice);
  };
  return out;
}
/** quiet (version 69, Deposit in): the page is drawn without its "Saved" line, and what was saved comes back ({res, said, arg}). */
async function confirmClient(quiet) {
  const x = whoOf(sheetFor); if (!x || !held || held.saving) return;
  const id = sheetFor, booking = id[0] === "b", ch = changesOf(x);
  if (ch.problem) { say(ch.problem); return; }
  if (!ch.any) { if (held.edit) infoBack(); else if (sheetPart !== "steps") hide(); return; }       /* nothing changed: Confirm just closes (Edit: back to the view; the booking's page stays) */
  const arg = Object.assign(booking ? { kind: "booking", row: x.row, id: x.id, invoice: x.invoice } : { kind: "enquiry", row: x.row, name: x.name }, ch.arg);
  const converting = !booking && arg.status === "Waiting on deposit";
  if (converting) {
    if (!parseLoose(x.date) && held.eventDate === undefined) { askDate(x); return; }        /* no date yet: ask for it first, as before */
    arg.eventDate = held.eventDate || "";
    const date = arg.eventDate || parseLoose(x.date) || "", venue = venueIn(x.message).trim(), src = held.source || sourceOf(x, true), base = ch.change;
    ch.change = data => { base(data); data.bookings.push({ row: -Date.now(), client: x.name, date, status: date ? "Waiting on deposit" : "Date needed", type: x.type, venue, suburb: "", cancelled: "", total: 0, received: 0, owing: 0, invoice: "", gotInTouch: src.source, handle: src.handle }); };
  }
  if (arg.payments && arg.payments.length) { arg.known = knownRows(x.invoice); arg.once = held.once || (held.once = onceId()); }      /* new payment rows: made once, however often Confirm sends them (version 47) */
  held.saving = true;
  if (sheetKind !== "client") openSheet(id, true); else SHEETS.client.sync();
  const snap = sheetPart === "steps" && laSnap(), waiting = !!snap && moneyOf(x).stage === "waiting";
  const saved = save("saveClient", arg, ch.change); if (snap) laMove(id, snap);      /* version 65: the booking's page moves on a step as an enquiry's does */
  const res = await saved;
  if (!held || held.id !== id) return;
  held.saving = false;
  if (!res) {                                               /* it didn't save: the sheet stays, with what it held and why */
    if (res === false) Object.assign(held, { pay: "", prefill: "", bond: null, once: "" });      /* Leave it: that payment is in already (version 71) */
    held.told = !!refused;
    if (sheetKind === "client" && sheetFor === id) SHEETS.client.sync(); return;
  }
  const edited = !!held.edit; held = freshHeld(id);
  if (converting) { hide(); toast(x.name + " is now a booking" + (res.invoice ? ", " + res.invoice : "") + ", waiting on deposit."); return; }
  const y = whoOf(id), booked = waiting && y && moneyOf(y).stage !== "waiting" ? " " + bkWho(y) : "", said = "Saved: " + listAnd(ch.words) + "." + booked;
  if (quiet) return { res, said, arg };
  if (sheetKind === "client" && sheetFor === id && y) {
    openSheet(id, true, said);
    if (edited) { dlg.scrollTop = 0; focusQuietly($("[data-fid=ci-edit]", dlg)); }        /* Edit saved: the view, with the new details */
  }
}

/**
 * Version 65: a tap on the booking's page saves at once, by Confirm's save. No part: the amount in the box (Deposit in, Log
 * payment). part: one other change on its own ({bond} the tick, {remove} a payment), and what is typed in the box stays.
 */
async function bkSave(part) {
  const id = sheetFor; if (!held || held.id !== id || held.saving) return;
  if (!part && txt(held.pay) === "") { say("Type the amount that came in."); return; }
  const box = { pay: held.pay, prefill: held.prefill, once: held.once }, x = whoOf(id), deposit = !part && !!x && moneyOf(x).stage === "waiting";
  if (part) held = Object.assign(freshHeld(id), part);
  const out = await confirmClient(deposit);
  if (!held || held.id !== id || sheetKind !== "client" || sheetFor !== id) return;
  if (out) { bkDeposited(id, out); return; }
  if (part) {
    if (held.bond != null || held.remove.length) held = Object.assign(freshHeld(id), box);          /* it didn't save: the tick and the row as they were */
    else if (box.pay !== box.prefill) Object.assign(held, { pay: box.pay, once: box.once });          /* saved: what was typed stays in the box */
    openSheet(id, true);
  }
  focusQuietly($(part ? (part.bond != null ? "[data-fid=cs-bond]" : "#bk-pays") : "[data-fid=bk-deposit], [data-fid=bk-log]", dlg) || $("#dlg-title", dlg));
}

/**
 * Version 69, Deposit in: saved, then the locked in email's sheet opens with the email ready (once the deposit moves the booking
 * on, with an email to send it to). Closing it, or making the draft, comes back to the page, which says what was saved with Undo
 * for about 10 seconds from then. Undo takes the payment back (its rows marked removed, as History's Remove does) and leaves a
 * draft he chose to make alone, saying so.
 */
function bkDeposited(id, out) {
  const y = whoOf(id), rows = (out.res && out.res.rows) || [], pays = out.arg.payments || [];
  const undo = y && rows.length && rows.length === pays.length ? { remove: pays.map((p, i) => ({ tab: "Payments", row: rows[i], amount: p.amount, invoice: y.invoice, what: p.what })) } : null;
  const back = made => {
    if (!whoOf(id)) { hide(); toast(out.said); return; }
    laSay(id, out.said + (made ? " The locked in email is in Gmail drafts." : ""), undo, "pay");
    openSheet(id, true); etCxRedraw(id, undo ? "[data-fid=la-undo]" : "#dlg-title"); laInView(".et-said");
  };
  if (y && bookedOffered(y) && dkEmailOk(y.email)) { openEmailSheet(y.row, "booked", back); return; }
  back("");
}
/** What Undo of a deposit says: the locked in email made since stays in Gmail drafts. */
const bkUndoWords = id => "Put back as it was." + (txt((whoOf(id) || {}).bookedDraft) ? " The locked in email is still in Gmail drafts. Delete it there if you don’t need it." : "");

/* ---------- how they got in touch: picked on its own small sheet, then held on the client sheet until Confirm ---------- */
let srcFor = "", srcPick = "", srcBack = "";
const HANDLE_HINT = { "Instagram": "@their handle", "Messenger": "Their name on Messenger", "WhatsApp": "Their number", "TikTok": "@their handle", "Text or call": "Their number", "Email": "Their email", "Website form": "How to reach them" };
function openSource(id) {
  const x = whoOf(id); if (!x) return;
  srcBack = sheetKind === "client" && sheetFor === id ? id : "";
  const now = srcBack && held && held.id === id && held.source ? held.source : sourceOf(x, id[0] === "q");
  srcFor = id; srcPick = now.source;
  show("source", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">how they got in touch</h2><p class=\"sub\">" + esc(id[0] === "b" ? x.client : x.name) + "</p>" +
    "<div class=\"srcs\" role=\"group\" aria-label=\"How they got in touch\">" + SOURCES.map(n => "<button class=\"chip srcchip\" type=\"button\" data-do=\"src-pick\" data-src=\"" + esc(n) + "\" aria-pressed=\"" + (srcPick === n) + "\">" + sourceIcon(n, 18) + "<span>" + esc(n) + "</span></button>").join("") + "</div>" +
    "<div class=\"fld\" style=\"margin-top:14px\"><label for=\"src-handle\">Handle or number, if you have it</label><input class=\"inp wm-card\" id=\"src-handle\" type=\"text\" autocomplete=\"off\" maxlength=\"80\" placeholder=\"" + esc(HANDLE_HINT[srcPick] || "") + "\" value=\"" + esc(now.handle) + "\"></div>" +
    sheetFoot("<button class=\"btn big save\" type=\"button\" data-do=\"src-save\" data-fid=\"src-save\">" + (srcBack ? "Done" : "Save") + "</button><button class=\"btn line cancel\" type=\"button\" data-do=\"src-back\">" + (srcBack ? "Back" : "Cancel") + "</button>"));
  dlg.setAttribute("aria-label", "How they got in touch");
}
/* Closing the picker asks first if a new pick is waiting, or the client sheet behind it holds changes. */
SHEETS.source = {
  dirty() {
    const x = whoOf(srcFor); if (!x) return false;
    const was = srcBack && held && held.id === srcFor && held.source ? held.source : sourceOf(x, srcFor[0] === "q"), box = $("#src-handle", dlg);
    return srcPick !== was.source || (!!box && box.value.trim() !== was.handle) || (!!srcBack && changesOf(whoOf(srcBack)).any);
  }
};
/** From the client sheet: the pick goes back to it, held until Confirm. From anywhere else (Event day): it saves straight away. */
async function saveSource() {
  const id = srcFor, x = whoOf(id); if (!x) return;
  if (!srcPick) { $("#err", dlg).textContent = "Pick how they got in touch."; return; }
  const pick = { source: srcPick, handle: $("#src-handle", dlg).value.trim() };
  const enquiry = id[0] === "q";
  if (srcBack && !enquiry) { if (!held || held.id !== id) held = freshHeld(id); held.source = pick; openSheet(id, true); return; }      /* a booking's Edit holds it until Confirm */
  const arg = Object.assign({ kind: enquiry ? "enquiry" : "booking", row: x.row, source: pick }, enquiry ? { name: x.name } : { id: x.id, invoice: x.invoice });
  const btn = $("[data-do=src-save]", dlg); if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
  const res = await save("saveClient", arg, data => { const y = (enquiry ? data.enquiries : data.bookings).find(r => r.row === x.row); if (y) { y.gotInTouch = pick.source; y.handle = pick.handle; } });
  if (sheetKind !== "source") return;
  const words = "Got in touch by " + pick.source + (pick.handle ? ", " + pick.handle : "") + ".";
  if (res && srcBack) { laSay(id, words, null, "source"); openSheet(id, true); }        /* look A saves each change as it is made (version 44) */
  else if (res) { hide(); toast(words); }
  else if (btn) { btn.disabled = false; btn.textContent = "Save"; }
}

/* ---------- Keen: the "Client is keen" form (keen.js, version 34), filled in from the enquiry (stage 7 adds the booking email later) ---------- */
const FORM_KINDS = { "Engagement": "Engagement party", "Corporate": "Brand / corporate", "Market": "Market / fair", "Something else": "Other celebration" };
function keen(q) {
  const L = S.data.lists || {}, src = sourceOf(q, true), date = parseLoose(q.date), type = FORM_KINDS[txt(q.type)] || txt(q.type);
  const venue = venueIn(q.message).trim(), message = txt(q.message);
  const values = { "Client name": q.name };
  if (date) values["Event date"] = date;
  if ((L["Event type"] || []).includes(type)) values["Event type"] = type;
  values["Venue"] = venueUnknown(venue) ? "To be confirmed" : venue;      /* version 58: never the client's "Not sure yet" */
  if (src.source === "Text or call" || src.source === "WhatsApp") values["Phone"] = src.handle;
  if (src.source === "Email") values["Email"] = src.handle;
  if (src.source === "Instagram") values["Instagram"] = src.handle;
  const ct = txt(q.contact), m = /^(phone|instagram)\s+(.+)$/i.exec(ct);      /* everything after "Phone " or "Instagram ", as the sample back end and Code.gs read it */
  const c = m ? { source: /^p/i.test(m[1]) ? "Text or call" : "Instagram", handle: m[2].trim() } : sourceOf({ contact: ct }, true), col = { "Text or call": "Phone", Instagram: "Instagram", Email: "Email" }[c.source];
  if (col && !(col === "Email" && values.Email)) values[col] = c.handle;      /* version 58: the Instagram or phone column on its own, whatever Got in touch by says */
  if (!values["Phone"] && waOf(q)) values["Phone"] = waOf(q);      /* version 73: the enquiry page's WhatsApp number. Its line stays in Notes */
  if (src.source) values["Got in touch by"] = src.source;          /* not boxes on the form: they go with it, so the source carries over */
  if (src.handle) values["Handle or number"] = src.handle;
  if (src.source === "Website form" && settingsList("How they found us").includes("Website")) values["How they found us"] = "Website";      /* version 55: it came from the website's form */
  const got = /^\d{4}-\d{2}-\d{2}/.test(txt(q.received)) ? dParts(txt(q.received).slice(0, 10)) : null;      /* one note per line (version 30): "From the enquiry of 21 Nov 2026", what they want, the message */
  values["Notes"] = ["From the enquiry" + (got ? " of " + got.d + " " + got.mo + " " + got.y : ""), !date && txt(q.date) ? "Wants: " + txt(q.date) : "", message]
    .concat(cnNoteLines(cnText(q))).filter(l => txt(l)).join("\n");      /* version 59: then the call notes, a note a line */
  openNew(values, "", { row: q.row, name: q.name });
}

/* ---------- Board and Screen: that client on the Designs tab, on that side ---------- */
function designsFor(row, side) {
  const b = eventAt(row); if (!b) return;
  hide(); S.backTo = null; S.dz.row = b.row; S.dz.side = side;
  const state = dzState(b); dzGo(state === "ready" || state === "chosen" ? "styles" : "brief", "fwd");
}

/* ---------- taps ---------- */
Object.assign(TAPS, {
  "client": el => openMoney(+el.dataset.row),                  /* a Money card and the bonds list: the Money sheet (version 22) */
  "cs-confirm": () => confirmClient(),
  "cs-bond": () => {
    const b = whoOf(sheetFor), st = b && bondState_(b); if (!st || st.none || !held || held.saving) return;
    const on = !(held.bond == null ? !!st.was : held.bond);
    if (sheetPart === "steps") { bkSave({ bond: on }); return; }          /* version 65: the booking's page saves the tick at once */
    held.bond = on === !!st.was ? null : on; SHEETS.client.sync();
  },
  "cs-refund": el => {
    const b = whoOf(sheetFor); if (!b || !held || held.saving) return;
    const on = el.getAttribute("aria-pressed") !== "true";
    held.refundSent = on === !!txt(b.refundSent) ? null : on; el.setAttribute("aria-pressed", on);
  },
  "hold-open": () => {
    const b = whoOf(sheetFor); if (!b || sheetFor[0] !== "b") return;
    const st = holdState(sheetFor); st.open = true; st.said = ""; st.undo = undefined; st.value = moneyOf(b).hold.until || "";
    keepFocus(() => openSheet(sheetFor, true)); const box = $("#hold-d", dlg); if (box) focusQuietly(box);
  },
  "hold-cancel": () => { const st = holdState(sheetFor); st.open = false; keepFocus(() => openSheet(sheetFor, true)); const ch = $("[data-fid=hold-open], [data-fid=bk-hold]", dlg); if (ch) focusQuietly(ch); },
  "hold-save": () => {
    const b = whoOf(sheetFor); if (!b || sheetFor[0] !== "b") return;
    const st = holdState(sheetFor), value = txt(($("#hold-d", dlg) || {}).value || st.value), was = txt(b.holdUntil);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) { say("Pick the day the deposit is due."); return; }
    if (value === was) { st.open = false; keepFocus(() => openSheet(sheetFor, true)); return; }
    saveHold(b, value, "Deposit due " + heldDay(value) + ".", was);
  },
  "hold-auto": () => { const b = whoOf(sheetFor); if (b && sheetFor[0] === "b") saveHold(b, "", "Back to the worked-out day.", txt(b.holdUntil)); },
  "hold-mail": () => { const id = sheetFor, b = whoOf(id); if (b && id[0] === "b") emailFrom(b.row, "booking", "[data-fid=hold-mail], [data-fid=hold-open], [data-fid=bk-hold]", made => { if (made) holdState(id).said = ""; }); },
  "hold-undo": () => {
    const b = whoOf(sheetFor), st = holdState(sheetFor); if (!b || st.undo === undefined) return;
    const back = st.undo; saveHold(b, back, "Put back as it was.", undefined);
  },
  "cs-hist": el => { histOpen = !histOpen; el.setAttribute("aria-expanded", histOpen); $("#hist", dlg).classList.toggle("open", histOpen); },
  "h-remove": el => { if (!held || held.saving) return; if (sheetPart === "steps") bkAsk = el.dataset.key; else held.remove = held.remove.concat(el.dataset.key); SHEETS.client.sync(); const back = $("[data-fid=\"hk-" + el.dataset.key + "\"]", dlg); focusQuietly(back); },
  "h-keep": el => { if (!held || held.saving) return; if (sheetPart === "steps") bkAsk = ""; else held.remove = held.remove.filter(k => k !== el.dataset.key); SHEETS.client.sync(); const back = $("[data-fid=\"hx-" + el.dataset.key + "\"]", dlg); focusQuietly(back); },
  /* version 65: the booking's page. Remove, once asked; Deposit in and Log payment; See the email, or Details for a booking with
     no total yet; Cancel booking, which comes back to the page when the cancel sheet is closed */
  "h-yes": el => { bkAsk = ""; bkSave({ remove: [el.dataset.key] }); },
  "bk-pay": () => bkSave(),
  /* version 69: the booking's page, with no booking email yet or no locked in email yet: its sheet, back to the page after */
  "bk-email": () => {
    const b = whoOf(sheetFor); if (!b || sheetFor[0] !== "b") return;
    if (!dkEmailOk(b.email)) { TAPS["bk-det"]({ dataset: { fid: "bk-mail" } }); return; }      /* no email yet: Details, where the email block has its box */
    emailFrom(b.row, "booking", "[data-fid=bk-email], [data-fid=bk-mail], #dlg-title");
  },
  "bk-locked": () => { const b = whoOf(sheetFor); if (b && sheetFor[0] === "b") emailFrom(b.row, "booked", "[data-fid=bk-locked], #dlg-title"); },
  "bk-det": el => {
    TAPS["la-side"]({ dataset: { side: "details" } });
    const eb = el.dataset.fid === "bk-mail" && $("#dlg .eb"); if (eb) eb.scrollIntoView({ block: "start", behavior: lessMotion() ? "auto" : "smooth" });
    focusQuietly(eb ? $("button, input", eb) : $("[data-fid=la-side-details]", dlg));
  },
  "bk-cancel": () => {
    const id = sheetFor, b = whoOf(id); if (!b || id[0] !== "b") return;
    openCancel(b.row); cx.page = true; sheetReturn = () => { openSheet(id, true); focusQuietly($("[data-fid=bk-cancel]", dlg)); };
  },
  "src-open": el => openSource(el.dataset.who),
  "src-pick": el => { srcPick = el.dataset.src; $$(".srcchip", dlg).forEach(c => c.setAttribute("aria-pressed", c === el)); $("#src-handle", dlg).placeholder = HANDLE_HINT[srcPick] || ""; },
  "src-save": () => saveSource(),
  "src-back": () => { if (srcBack) openSheet(srcBack, true); else hide(); },
  "cs-keen": el => { const q = whoOf(el.dataset.who); if (q) keen(q); },
  "cs-event": el => {                                  /* that client's card on Event day, open */
    const row = +el.dataset.row; hide(); S.eopen[row] = true; go("eventday");
    const card = $("[data-ecard=\"" + row + "\"]"); if (card) { card.scrollIntoView({ block: "start" }); $(".ehead", card).focus({ preventScroll: true }); }
  },
  "cs-designs": el => { hide(); TAPS["dz-client"]({ dataset: { row: el.dataset.row, side: "screen" } }); },
  /* the round buttons behind a booking row swiped left (or beside it on a laptop): sheets over the list (version 21) */
  "q-board": el => openPreview(+el.dataset.who.slice(1), "board"),
  "q-screen": el => openPreview(+el.dataset.who.slice(1), "screen"),
  "q-money": el => openMoney(+el.dataset.who.slice(1)),
  "q-details": el => openDetails(+el.dataset.who.slice(1)),
  "q-cancel": el => openCancel(+el.dataset.who.slice(1))
});
/* the hold's date box (version 49): held as it is typed, so a redraw keeps it */
dlg.addEventListener("input", e => { if (sheetKind === "client" && e.target.id === "hold-d" && holdEd && holdEd.id === sheetFor) holdEd.value = e.target.value; });
/* the amount box: held as it is typed, and shown ahead of what is paid */
dlg.addEventListener("input", e => {
  if (sheetKind !== "client" || !held || e.target.id !== "other") return;
  held.pay = e.target.value; previewPay();
  const err = $("#err", dlg); if (err && err.textContent) err.textContent = "";
});

/* ---------- Cancel or change the date: Cancel behind a booking's row opens it ----------
   Cancel the booking: a reason, and the refund worked out line by line. Confirm ticks Cancelled and keeps the reason and the
   refund; it writes no refund payment. Change the date: a month that shows the days already taken, warning of a clash.
   Both are held until Confirm, and closing with a reason typed or a date picked asks first. Version 67: the key says what it
   will do (Yes, cancel the booking; Save the new date), and a cancel from the booking's page comes back to it, with Undo. */
let cx = null;                             /* {row, mode: "cancel" or "date", reason, why, date, ym: [year, month], saving, page}; why = the Lost reason picked (version 55); page = from the booking's page (version 67) */
function openCancel(row, keep) {
  const b = bookingAt(row); if (!b) { hide(); return; }
  if (!keep || !cx || cx.row !== row) { const base = moneyOf(b).date || todayIso(); cx = { row, mode: "", reason: "", why: "", date: "", ym: [+base.slice(0, 4), +base.slice(5, 7) - 1], saving: false }; }
  const f = moneyOf(b), again = sheetKind === "cancel", slotErr = again && $("#err", dlg) ? $("#err", dlg).textContent : "";
  const opt = (mode, title, words) => "<button class=\"opt cxopt wm-card\" type=\"button\" data-do=\"cx-mode\" data-mode=\"" + mode + "\" data-fid=\"cx-" + mode + "\" aria-pressed=\"" + (cx.mode === mode) + "\"><span class=\"tl\"><span>" + title + "</span><span>" + words + "</span></span>" + (cx.mode === mode ? "<span class=\"chk\" aria-hidden=\"true\">" + CHECK + "</span>" : "") + "</button>";
  show("cancel", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">cancel or change the date</h2><p class=\"sub\">" + esc([b.client, f.date ? dayOf(f.date) : "No date yet", txt(b.invoice)].filter(Boolean).join(", ")) + "</p>" +
    "<div class=\"cxopts\" role=\"group\" aria-label=\"What to do\">" + opt("cancel", "Cancel the booking", "Works out the refund") + opt("date", "Change the date", "Moves the booking to another day") + "</div>" +
    (cx.mode === "cancel" ? cancelPane(b) : cx.mode === "date" ? datePane(b) : "") +
    sheetFoot("<button class=\"btn big confirm\" type=\"button\" data-do=\"cx-confirm\" data-fid=\"cx-confirm\"" + (cx.saving ? " disabled" : "") + ">" + (cx.saving ? "Saving…" : { cancel: "Yes, cancel the booking", date: "Save the new date" }[cx.mode] || "Confirm") + "</button>", "", slotErr));
  dlg.setAttribute("aria-label", "Cancel or change the date");
}
SHEETS.cancel = {
  sync() { if (cx && bookingAt(cx.row)) keepFocus(() => openCancel(cx.row, true)); else hide(); },
  dirty() { const b = cx && bookingAt(cx.row); return !!b && !cx.saving && (cx.mode === "cancel" ? !!(cx.reason.trim() || cx.why) : cx.mode === "date" ? !!cx.date && cx.date !== b.date : false); },
  reopen() { if (cx && bookingAt(cx.row)) openCancel(cx.row, true); }
};
/**
 * The refund if the booking is cancelled today: the hire paid so far, less the deposit (it isn't refunded), plus the bond if
 * it was paid. From the balance due date on, the hire money is kept unless the date is rebooked, so the refund is the bond only.
 */
function refundOf(b) {
  const f = moneyOf(b), late = !!f.balanceDue && todayIso() >= f.balanceDue;
  const kept = late ? f.received : Math.min(f.received, f.deposit || 0), bond = f.bond === "held" ? f.bondHeld : 0;
  return { paid: f.received, kept, bond, late, due: f.balanceDue, total: Math.max(0, f.received - kept) + bond };
}
/** Version 66: the reason box's label; with Other picked it asks for the words. */
const cxLabel = () => isOther(cx.why) ? "What was the reason?" : "Reason for cancelling";
function cancelPane(b) {
  const r = refundOf(b), line = (words, amount, cls) => "<div class=\"rl" + (cls ? " " + cls : "") + "\"><span>" + words + "</span><span>" + amount + "</span></div>";
  /* version 55: the tracker's Lost reason list, offered as chips above the reason box; a chip, words, or both make the reason */
  const list = settingsList("Lost reason");
  const reason = (list.length ? "<div class=\"fld cxfld cx-why\"><p class=\"flh\" id=\"cx-why-h\">Why didn’t it go ahead?</p>" + pickChips("cx-why", list, cx.why, "Why didn’t it go ahead?", "cx-why") + "</div>" : "") +
    "<div class=\"fld cxfld\"><label for=\"cx-reason\">" + cxLabel() + "</label><textarea class=\"inp long wm-card\" id=\"cx-reason\" rows=\"3\" maxlength=\"300\" data-fid=\"cx-reason\">" + esc(cx.reason) + "</textarea></div>";
  const off = "It leaves the Calendar and goes into Cancelled, on the Enquiries tab. You can set it back any time.";      /* version 67 */
  if (isFree(b)) return reason + "<p class=\"cxnote\">A free event: nothing was paid, so there is nothing to refund. " + off + "</p>";      /* version 46 */
  return reason +
    "<h3 class=\"sh\">The refund</h3><div class=\"rlines\">" + line("Hire paid so far", money(r.paid)) +
    (r.late ? line("Kept: it’s past the balance due date", r.kept ? "−" + money(r.kept) : money(0)) : line("Minus the deposit (non-refundable)", r.kept ? "−" + money(r.kept) : money(0))) +
    (r.bond ? line("Plus the bond", money(r.bond)) : "") + line("Refund", money(r.total), "sum") + "</div>" +
    (r.late ? "<p class=\"cxnote\">It’s on or after the balance due date" + (r.due ? " (" + fmt(r.due) + ")" : "") + ", so the balance is kept unless the date is rebooked. The refund is the bond only.</p>" : "") +
    "<p class=\"cxnote\">" + off + " The refund isn’t sent or logged by the app: it stays under Refunds to send on the Calendar until you tick Refund sent on their sheet.</p>";
}
function datePane(b) {
  const [y, m] = cx.ym, today = todayIso(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const taken = new Map();
  (S.data.bookings || []).forEach(o => { if (o.row !== b.row && live(o) && /^\d{4}-\d{2}-\d{2}$/.test(txt(o.date))) taken.set(o.date, (taken.get(o.date) || []).concat(o.client)); });
  let grid = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => "<span class=\"cxdow\" aria-hidden=\"true\">" + d + "</span>").join("") + "<span></span>".repeat(lead);
  for (let d = 1; d <= days; d++) {
    const iso = isoOf(y, m, d), who = taken.get(iso), sel = cx.date === iso, now = b.date === iso;
    grid += "<button class=\"cxd" + (who ? " taken" : "") + (now ? " now" : "") + "\" type=\"button\" data-do=\"cx-day\" data-day=\"" + iso + "\" data-fid=\"cxd-" + iso + "\" aria-pressed=\"" + sel + "\"" + (iso < today ? " disabled" : "") +
      " aria-label=\"" + esc(fmt(iso) + (who ? ", taken by " + listAnd(who) : "") + (now ? ", its date now" : "")) + "\">" + d + "</button>";
  }
  /* who is on the new day, by the guestbooks (version 37): one booking there, which guestbook this one takes; both out, a warning */
  const note = cx.date ? newWarn(cx.date, "b" + b.row, invNo(b)) : null, wedding = (kindOfType(b.type) || { names: [] }).names.includes("Weddings");
  return "<h3 class=\"sh\">The new date</h3><div class=\"cxcal\"><div class=\"cxmon\"><button type=\"button\" data-do=\"cx-month\" data-by=\"-1\" data-fid=\"cx-prev\" aria-label=\"Previous month\">&lsaquo;</button><div aria-live=\"polite\">" + MONTHS[m] + " " + y + "</div>" +
    "<button type=\"button\" data-do=\"cx-month\" data-by=\"1\" data-fid=\"cx-next\" aria-label=\"Next month\">&rsaquo;</button></div><div class=\"cxgrid\">" + grid + "</div>" +
    "<p class=\"cxkey\"><span><i class=\"taken\" aria-hidden=\"true\"></i>Taken</span>" + (b.date ? "<span><i class=\"now\" aria-hidden=\"true\"></i>Its date now</span>" : "") + "</p></div>" +
    (cx.date ? "<p class=\"cxpick\">New date: <b>" + esc(dayOf(cx.date)) + "</b></p>" : "<p class=\"none\">Pick the new day.</p>") +
    (note ? "<div class=\"warn" + (note.hard ? "" : " soft") + "\">" + note.words + "</div>" : "") +
    (wedding ? "<p class=\"cxnote\">Weddings get one free date change, with at least 3 months’ notice.</p>" : "");
}
async function confirmCancel() {
  const b = cx && bookingAt(cx.row); if (!b || cx.saving) return;
  const id = "b" + b.row, row = b.row, err = $("#err", dlg), page = cx.page;
  if (!cx.mode) { err.textContent = "Pick Cancel the booking or Change the date."; return; }
  let arg = { kind: "booking", row, id: b.id, invoice: b.invoice }, change, said;
  if (cx.mode === "cancel") {
    const words = cx.reason.trim(), why = settingsList("Lost reason").includes(cx.why) ? cx.why : "", refund = refundOf(b).total;
    const reason = why && words ? why + ": " + words : why || words;                  /* version 55: "Price: …", "Price" or the words */
    const wrong = isOther(why) && !words ? "Type the reason for cancelling."                 /* version 66: Other needs the words */
      : !reason ? (settingsList("Lost reason").length ? "Pick why it didn’t go ahead, or write the reason for cancelling." : "Write the reason for cancelling.") : "";
    if (wrong) { err.textContent = wrong; const box = $("#cx-reason", dlg); if (box) box.focus(); return; }
    arg.cancel = { reason, refund };
    change = data => { const m = data.bookings.find(x => x.row === row); if (!m) return; m.cancelled = "Yes"; m.cancelReason = reason; m.refund = refund; m.refundSent = ""; m.cancelledOn = todayIso(); recount(data, m.invoice); };
    said = "Saved: cancelled. " + (refund > 0 ? "Refund " + money(refund) + " to send." : "No refund to send.");
  } else {
    if (!cx.date || cx.date === b.date) { err.textContent = "Pick the new day."; return; }
    const date = cx.date;
    arg.date = date; arg.was = { "Event date": txt(b.date) };
    change = data => { const m = data.bookings.find(x => x.row === row); if (!m) return; m.date = date; recount(data, m.invoice); };
    said = "Saved: the new date, " + dayOf(date) + ".";
  }
  cx.saving = true; SHEETS.cancel.sync();
  const res = await save("saveClient", arg, change);
  if (!cx || cx.row !== row) return;
  cx.saving = false;
  if (!res) {                                               /* it didn't save: the sheet stays, with what was typed and why; cancelled already on the other phone, it goes (version 71) */
    if (sheetKind === "cancel" && arg.cancel && refused) { cx = null; openSheet(id, false, refused, page ? "steps" : "money"); }
    else if (sheetKind === "cancel") SHEETS.cancel.sync();
    return;
  }
  cx = null;
  if (sheetKind !== "cancel") return;
  if (page && arg.cancel) { openSheet(id, false, "", "steps"); laSay(id, "Booking cancelled.", { restore: true }, "cancel"); etCxRedraw(id, "[data-fid=la-undo]"); laInView(".et-said"); return; }      /* version 67: back to the page, with Undo */
  openSheet(id, false, said, arg.cancel ? "money" : "");      /* the Money sheet with the refund, or the client sheet with the new date */
}
Object.assign(TAPS, {
  "cx-mode": el => { if (!cx || cx.saving) return; if (cx.mode !== el.dataset.mode) swapNext = true; cx.mode = el.dataset.mode; SHEETS.cancel.sync(); const focus = cx.mode === "cancel" ? $("#cx-reason", dlg) : null; if (focus) focus.focus({ preventScroll: true }); },
  "cx-month": el => { if (!cx) return; const n = cx.ym[0] * 12 + cx.ym[1] + +el.dataset.by; cx.ym = [Math.floor(n / 12), n % 12]; SHEETS.cancel.sync(); },
  "cx-day": el => { if (!cx || cx.saving) return; cx.date = el.dataset.day; SHEETS.cancel.sync(); },
  "cx-confirm": () => confirmCancel(),
  "cx-why": el => {
    if (!cx || cx.saving) return; cx.why = el.dataset.v; pickedChip(el); const err = $("#err", dlg); if (err) err.textContent = "";
    const box = $("#cx-reason", dlg), label = $("label[for=cx-reason]", dlg); if (!box || !label) return;
    label.textContent = cxLabel();                                  /* version 66: Other asks for the words, with the keyboard up */
    if (isOther(cx.why)) { box.focus({ preventScroll: true }); box.scrollIntoView({ block: "nearest", behavior: lessMotion() ? "auto" : "smooth" }); }
  }
});
dlg.addEventListener("input", e => { if (sheetKind === "cancel" && cx && e.target.id === "cx-reason") { cx.reason = e.target.value; const err = $("#err", dlg); if (err) err.textContent = ""; } });
