"use strict";
/* wmhb app: the Money screen, the business: income, expenses (logging and fixing them), profit, should be in the bank and
   the bonds. Bonds are never income. A payment is a row on the tracker's Payments tab, and an expense a row on its Expenses
   tab; a removed row stays there, marked with the day it was removed, and counts for nothing. A client card opens the
   client sheet (client.js), where every change for a client is made. */

{ const t = todayIso(); Object.assign(S, { period: "all", py: +t.slice(0, 4), pm: [+t.slice(0, 4), +t.slice(5, 7) - 1], mopen: { coming: null, done: false, bonds: false }, xopen: false, xask: 0, mtip: "", mview: "paid" }); }      /* mtip: the totals' sentence shown (version 29); mview: Received or By event (version 47) */
/* The expense types come from the tracker's Settings tab. These are only used if it sends none. */
const EXPENSE_TYPES = ["Equipment", "Running costs", "Marketing", "Software", "Contractor"];
const expenseTypes = () => { const fromTracker = (S.data.lists || {})["Expense type"]; return fromTracker && fromTracker.length ? fromTracker : EXPENSE_TYPES; };
/* The usual expenses on the "add an expense" sheet, and the type each one fills in. */
const USUAL = [["Fuel", "Running costs"], ["Board sticker", "Running costs"], ["Power station hire", "Running costs"], ["Advertising", "Marketing"]];

/* ---------- the period: all time, one year or one month ---------- */
const periodKey = () => S.period === "year" ? String(S.py) : isoOf(S.pm[0], S.pm[1], 1).slice(0, 7);
const inPeriod = iso => S.period === "all" ? true : !!iso && iso.indexOf(periodKey()) === 0;
const periodName = () => S.period === "year" ? String(S.py) : MONTHS[S.pm[1]] + " " + S.pm[0];

/* ---------- the sums ----------
   Version 47: Received (the day the money came in, as before) or By event: a Hire payment counts on its booking's event date,
   and an expense with an invoice number on that booking's event date (a payment or expense whose booking has no date keeps its
   own). Bonds are never income in either. Should be in the bank is always the money received, all time: it is the bank check. */
const byEvent = () => S.mview === "event";
function eventDayOf(invoice, own) {
  const b = invoice ? (S.data.bookings || []).find(x => x.invoice === invoice) : null, d = b && /^\d{4}-\d{2}-\d{2}$/.test(txt(b.date)) ? b.date : "";
  return d || own;
}
/** The day an expense counts on, in the view picked. */
const costDay = x => byEvent() && txt(x.invoice) ? eventDayOf(txt(x.invoice), x.date) : x.date;
function moneySums() {
  const pays = kept(S.data.payments), costs = kept(S.data.expenses), hire = pays.filter(p => p.what === "Hire");
  const books = (S.data.bookings || []).filter(live).map(b => ({ b, f: moneyOf(b) }));
  const all = { income: sum(hire), spent: sum(costs), held: sum(pays.filter(p => p.what === "Bond in")) - sum(pays.filter(p => p.what === "Bond back")), expected: books.reduce((s, x) => s + x.f.owing, 0) };
  all.bank = all.income - all.spent + all.held;
  const payDay = p => byEvent() ? eventDayOf(txt(p.invoice), p.date) : p.date;
  const income = sum(hire.filter(p => inPeriod(payDay(p)))), spent = sum(costs.filter(x => inPeriod(costDay(x))));
  const expected = S.period === "all" ? all.expected : byEvent() ? books.filter(x => inPeriod(x.f.date)).reduce((s, x) => s + x.f.owing, 0)
    : books.reduce((s, x) => s + sum(x.f.plan.filter(p => inPeriod(p.due))), 0);
  return { all, income, spent, profit: income - spent, expected, books };
}
/** The tracker keeps its own totals on the Money tab. If the app's sums differ from them, say so rather than show a wrong number quietly. */
function totalsNote(all) {
  const r = S.data.reports; if (!r || saving) return "";
  const off = [["Income", all.income, r.income], ["Expenses", all.spent, r.expenses], ["Expected income", all.expected, r.expected], ["Bonds held", all.held, r.bondsHeld], ["Should be in the bank", all.bank, r.bank]]
    .filter(x => Math.abs(x[1] - num(x[2])) >= 0.5);
  return off.length ? "<p class=\"note\" role=\"status\">The app’s totals don’t match the tracker’s Money tab. Tell Aadil. " + esc(off.map(x => x[0] + ": the app says " + money(x[1]) + ", the tracker says " + money(num(x[2]))).join(". ")) + ".</p>" : "";
}

/* ---------- the screen ----------
   Version 29 (Aadil's layout, "for convenience and ease of use"): the doing first. On a phone, top to bottom: To chase, the two
   quick buttons, the period switch (All time, Year, Month) just above the totals it changes, the totals, Clients, Expenses,
   Bonds. On a laptop the same parts in its two columns: To chase and the quick buttons at the top of the left column, above
   Clients; the period switch stays beside the title, above the totals. */
const periodBox = "<div class=\"segbox\" id=\"m-period\"></div>";
SCREENS.money = {
  head: "h8",
  side: () => periodBox,
  html() {
    if (S.mopen.coming == null) S.mopen.coming = !phone();          /* on a laptop there is room, so Coming up starts open */
    const doing = "<div id=\"m-chase\" class=\"mq-chase\"></div><div id=\"m-quick\" class=\"mq-quick\"></div>";
    return "<div id=\"m-note\" data-screen=\"money\"></div>" + (phone() ? doing + periodBox : "") + "<div id=\"m-top\"></div>" +
      "<div class=\"mcols\"><div class=\"mleft\">" + (phone() ? "" : doing) + "<h3 class=\"mh\">Clients</h3><div class=\"msecs\" id=\"m-clients\"></div></div>" +
      "<div class=\"mright\"><div id=\"m-costs\"></div><div id=\"m-bonds\"></div></div></div>";
  },
  fill(first) {
    const M = moneySums();
    $("#m-note").innerHTML = totalsNote(M.all);
    drawChase(); drawQuick(); drawPeriod(); drawTop(M); drawMoneyClients(M, first); drawCosts(); drawBonds(M);
  }
};

function drawPeriod() {
  const box = $("#m-period"); if (!box) return;
  if (!box.firstChild) box.innerHTML = "<div class=\"mvrow\"><div class=\"segs wm-track\" role=\"group\" aria-label=\"Show money for\">" + [["all", "All time"], ["year", "Year"], ["month", "Month"]].map(p =>
    "<button class=\"wm-seg\" type=\"button\" data-do=\"period\" data-period=\"" + p[0] + "\" data-fid=\"p-" + p[0] + "\">" + p[1] + "</button>").join("") + "</div>" +
    "<div class=\"segs mv wm-track\" role=\"group\" aria-label=\"Count income by\">" + [["paid", "Received"], ["event", "By event"]].map(v =>
    "<button class=\"wm-seg\" type=\"button\" data-do=\"mview\" data-view=\"" + v[0] + "\" data-fid=\"mv-" + v[0] + "\">" + v[1] + "</button>").join("") + "</div></div>" +
    "<p class=\"mv-line\" id=\"m-vline\">Income by the month of each event, not when it was paid.</p>" +
    "<div class=\"pbar\" id=\"m-pbar\"><button type=\"button\" data-do=\"pstep\" data-by=\"-1\" data-fid=\"p-prev\" aria-label=\"Earlier\">&lsaquo;</button><div id=\"m-pname\" aria-live=\"polite\"></div><button type=\"button\" data-do=\"pstep\" data-by=\"1\" data-fid=\"p-next\" aria-label=\"Later\">&rsaquo;</button></div>";
  $$("[data-period]", box).forEach(b => b.setAttribute("aria-pressed", S.period === b.dataset.period));
  $$("[data-view]", box).forEach(b => b.setAttribute("aria-pressed", S.mview === b.dataset.view));
  $("#m-vline").hidden = !byEvent();
  $("#m-pbar").hidden = S.period === "all"; $("#m-pname").textContent = S.period === "all" ? "" : periodName();
}

/* ---------- To chase: who owes you, first (version 29) ----------
   Exactly the bookings the toolbar's Money count counts (waiting on deposit, or still owing), so the two always match. It is
   about now, so the period never filters it. Late ones first, then by what is due soonest: the next payment's due date, or for
   a deposit with no due date its event date. */
const ROW_CHEV = "<i class=\"mq-chv\" aria-hidden=\"true\"></i>";
function chaseList() {
  return (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) }))
    .filter(x => !x.f.cancelled && (x.f.stage === "waiting" || x.f.owing > 0))
    .map(x => Object.assign(x, { late: lateOf(x.b), key: (x.f.next && (x.f.next.due || x.f.next.held)) || x.f.date || "9999-12-31" }))      /* version 49: a deposit by the day its date is held until */
    .sort((a, b) => (a.late ? 0 : 1) - (b.late ? 0 : 1) || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.b.row - b.b.row));
}
const dayWords = n => n === 0 ? "today" : n > 0 ? "in " + n + " day" + (n === 1 ? "" : "s") : Math.abs(n) + " day" + (n === -1 ? "" : "s") + " ago";
/** What is next for someone to chase: the words, whether they need attention now (the red tag), and the amount of that payment. */
function chaseWhat(x) {
  const f = x.f, n = f.next, what = n ? n.what : "Deposit", days = f.date ? Math.round((ms(f.date) - ms(todayIso())) / DAY) : null;
  if (x.late) return { red: true, words: x.late.what + " " + x.late.days + " day" + (x.late.days === 1 ? "" : "s") + " late", amount: n ? n.amount : null };      /* the app's late rule and wording */
  if (f.stage === "waiting" && days != null && days <= 14) return { red: true, words: what + ", event " + dayWords(days), amount: n ? n.amount : null };      /* a deposit still not in, the event close */
  const hold = heldOf(x.b);                   /* version 49: the day the date is held until, amber once it has passed (never late) */
  /* version 63: since version 62 the words start with "Deposit", so they stand alone ("Deposit overdue since Wed 9 Dec"), not "Deposit, deposit…" */
  if (hold) return { red: false, amber: hold.ended, words: hold.short, amount: n ? n.amount : null };
  return { red: false, words: what + (n && n.due ? ", due " + fmt(n.due) : f.date ? ", event " + fmt(f.date) : ", no date yet"), amount: n ? n.amount : null };
}
/** version 63 (Aadil, 18 Dec): the name with the invoice number beside it, the way he knows a client. */
const mqName = b => "<span class=\"mq-nl\"><b>" + esc(b.client) + "</b>" + (txt(b.invoice) ? "<span class=\"mq-inv\">" + esc(txt(b.invoice)) + "</span>" : "") + "</span>";
function chaseRow(x) {
  const w = chaseWhat(x), bond = x.f.bond === "due" ? " · bond not in yet" : "", amt = w.amount != null ? money(w.amount) : "";
  return "<button class=\"mq-row wm-card\" type=\"button\" data-do=\"chase\" data-row=\"" + x.b.row + "\" data-fid=\"ch-" + x.b.row + "\" aria-haspopup=\"dialog\" aria-label=\"" +
    esc(x.b.client + (txt(x.b.invoice) ? ", " + txt(x.b.invoice) : "") + ". " + w.words + bond + (amt ? ". " + amt : "") + ". Log the payment") + "\"><span class=\"mq-t\">" + mqName(x.b) +
    "<span class=\"mq-w\">" + (w.red || w.amber ? "<span class=\"" + (w.red ? "mq-red" : "mq-amber") + "\">" + esc(w.words) + "</span>" + esc(bond) : esc(w.words + bond)) + "</span></span>" + (amt ? "<span class=\"mq-amt\">" + amt + "</span>" : "") + ROW_CHEV + "</button>";
}
function drawChase() {
  const box = $("#m-chase"); if (!box) return;
  const list = chaseList();
  box.innerHTML = "<div class=\"mq-head\"><h3>To chase</h3>" + (list.length ? "<span class=\"mq-cnt\" aria-label=\"" + list.length + " to chase\">" + list.length + "</span><span class=\"mq-hint\">Tap one to log the payment</span>" : "") + "</div>" +
    (list.length ? "<div class=\"mq-rows\">" + list.map(chaseRow).join("") + "</div>" : "<p class=\"mq-none\">Nobody owes you anything right now.</p>");
}
const PLUS_ICON = "<svg class=\"mq-plus\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 5v14M5 12h14\"/></svg>";
function drawQuick() {
  const box = $("#m-quick"); if (!box) return;
  box.innerHTML = "<button class=\"cardbtn wm-card\" type=\"button\" data-do=\"pay-pick\" data-fid=\"pay-pick\" aria-haspopup=\"dialog\">" + PLUS_ICON + "Log a payment</button>" +
    "<button class=\"cardbtn wm-card\" type=\"button\" data-do=\"cost-new\" data-fid=\"cost-new-q\" aria-haspopup=\"dialog\">" + PLUS_ICON + "Add an expense</button>";
}
/** Log a payment: who to log it for. Those who still owe first (in To chase's order), then the other clients who are not done or cancelled. */
function openPayPick() {
  const owe = chaseList(), rows = owe.map(x => [x, chaseWhat(x).words, chaseWhat(x).amount]);
  const rest = (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) }))
    .filter(x => !x.f.cancelled && x.f.stage !== "done" && !owe.some(o => o.b.row === x.b.row)).sort(byDate).map(x => [x, x.f.total > 0 ? "Paid in full" : "No total yet", null]);
  const row = r => "<button class=\"mq-row wm-card\" type=\"button\" data-do=\"pay-for\" data-row=\"" + r[0].b.row + "\" data-fid=\"pf-" + r[0].b.row + "\"><span class=\"mq-t\">" + mqName(r[0].b) + "<span class=\"mq-w\">" +
    esc(r[1]) + "</span></span>" + (r[2] != null ? "<span class=\"mq-amt\">" + money(r[2]) + "</span>" : "") + ROW_CHEV + "</button>";
  show("paypick", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Which client?</h2><p class=\"sub\">Log a payment for:</p>" +
    (rows.length ? "<h3 class=\"sh\">Still to pay</h3><div class=\"mq-rows\">" + rows.map(row).join("") + "</div>" : "") +
    (rest.length ? "<h3 class=\"sh\">Other clients</h3><div class=\"mq-rows\">" + rest.map(row).join("") + "</div>" : "") +
    (rows.length || rest.length ? "" : "<p class=\"none\">No clients to log a payment for.</p>") +
    "<button class=\"btn line cancel\" type=\"button\" data-do=\"close\">Cancel</button>");
  dlg.setAttribute("aria-label", "Which client?");
}

/* ---------- the totals: Income, Expenses and Profit as one row; two small tiles, each with an i for its sentence ---------- */
function drawTop(M) {
  const expectedNote = S.period === "all" ? "Still to be paid by clients who have booked. Bonds are not counted." : byEvent() ? "Still to be paid for events in " + periodName() + ". Bonds are not counted." : "Due from booked clients in " + periodName() + ". Bonds are not counted.";
  const bankNote = "Income minus expenses, plus bonds you hold. All time, by the money received, in Received and By event alike. If it matches your bank balance, everything is logged.";
  const tile = (id, label, value, note) => "<div class=\"mq-tile wm-card\"><span class=\"mq-l\">" + label + "</span><span class=\"mq-v\">" + money(value) + "</span>" +
    "<button class=\"mq-i\" type=\"button\" data-do=\"mtip\" data-tip=\"" + id + "\" data-fid=\"mi-" + id + "\" aria-expanded=\"" + (S.mtip === id) + "\" aria-controls=\"m-tip\" aria-label=\"What is " + label + "?\"><span aria-hidden=\"true\">i</span></button></div>";
  const tips = { expected: expectedNote, bank: bankNote };
  $("#m-top").innerHTML = "<div class=\"mq-totals\"><div class=\"nums\"><div><div class=\"nl\">Income</div><div class=\"nv\">" + money(M.income) + "</div><div class=\"ns\">" + (byEvent() ? "by event" : "received") + "</div></div><div><div class=\"nl\">Expenses</div><div class=\"nv\">" + money(M.spent) + "</div><div class=\"ns\">spent</div></div><div><div class=\"nl\">Profit</div><div class=\"nv\">" + money(M.profit) + "</div><div class=\"ns\">income minus expenses</div></div></div>" +
    "<div class=\"mq-two\">" + tile("expected", "Still to come in", M.expected, expectedNote) + tile("bank", "Should be in the bank", M.all.bank, bankNote) + "</div></div>" +
    "<p class=\"mq-tip\" id=\"m-tip\" role=\"status\"" + (S.mtip ? "" : " hidden") + ">" + (S.mtip ? esc(tips[S.mtip]) : "") + "</p>";
}

/* ---------- clients: coming up, and completed, as two-line rows (version 29) ---------- */
/* Where a client is up to, short, in its status colour: waiting red, what is left to pay amber, paid green. */
function shortPill(f) {
  if (f.stage === "waiting") return "<span class=\"pill2 waiting\">Waiting on deposit</span>";
  if (f.owing > 0) return "<span class=\"pill2 deposit\">" + money(f.owing) + " to pay</span>";
  return f.total > 0 ? "<span class=\"pill2\">Paid</span>" : "<span class=\"pill2 over\">No total yet</span>";
}
const paidLine = f => money(f.received) + " of " + money(f.total) + " paid";
function clientRow(x, grow) {
  const b = x.b, f = x.f, part = f.total > 0 ? Math.max(0, Math.min(100, Math.round(f.received / f.total * 100))) : 0, pill = shortPill(f);
  const said = b.client + ", " + (f.date ? fmt(f.date) : "no date yet") + ". " + paidLine(f) + ". " + pill.replace(/<[^>]+>/g, "");
  return "<button class=\"mq-crow wm-card\" type=\"button\" data-do=\"client\" data-row=\"" + b.row + "\" data-fid=\"cc-" + b.row + "\" aria-haspopup=\"dialog\" aria-label=\"" + esc(said) + "\">" +
    "<span class=\"mq-a\"><b>" + esc(b.client) + "</b><span class=\"mq-d\">" + (f.date ? fmt(f.date) : "No date yet") + "</span></span>" +
    "<span class=\"mq-p\"><span class=\"mq-m\">" + money(f.received) + " of " + money(f.total) + "</span>" + pill + "</span>" +
    "<span class=\"mq-track\" aria-hidden=\"true\"><span class=\"mq-bar" + (grow ? " wm-bar" : "") + "\" style=\"width:" + part + "%\"></span></span></button>";
}
const byDate = (a, b) => (a.f.date || "9") < (b.f.date || "9") ? -1 : (a.f.date || "9") > (b.f.date || "9") ? 1 : a.b.row - b.b.row;
/** An opening section (Coming up, Completed, Bonds): its heading button with a line under it, and what opens. */
const msecHtml = (id, title, line, inner) => "<div class=\"msec\"><button class=\"acch\" type=\"button\" data-do=\"msec\" data-sec=\"" + id + "\" data-fid=\"ms-" + id + "\" aria-expanded=\"" + !!S.mopen[id] + "\"><span class=\"t\"><span>" + title + "</span><span>" + line + "</span></span>" + PLUS + "</button>" +
  "<div class=\"coll" + (S.mopen[id] ? " open" : "") + "\" id=\"ms-" + id + "\"><div>" + inner + "</div></div></div>";
function drawMoneyClients(M, grow) {
  const shown = M.books.filter(x => S.period === "all" || inPeriod(x.f.date)).sort(byDate);
  const sec = (id, title, list) => {
    const owe = list.filter(x => x.f.owing > 0).length;
    const line = list.length + " client" + (list.length === 1 ? "" : "s") + (list.length ? ", " + (owe ? owe + " still to pay" : "all paid") : "");
    return msecHtml(id, title, line, "<div class=\"mcards\">" + (list.length ? "<div class=\"mq-crows\">" + list.map(x => clientRow(x, grow && S.mopen[id])).join("") + "</div>" : "") + "</div>");
  };
  $("#m-clients").innerHTML = sec("coming", "Coming up", shown.filter(x => !x.f.past)) + sec("done", "Completed", shown.filter(x => x.f.past));      /* by the event date: a past one not paid in full shows what is still to pay */
}

/* ---------- expenses ---------- */
function drawCosts() {
  const listed_ = (S.data.expenses || []).filter(x => inPeriod(costDay(x))), costs = kept(listed_), n = listed_.length;
  const listed = expenseTypes(), types = listed.concat(costs.map(x => txt(x.type)).filter((t, i, a) => t && !listed.includes(t) && a.indexOf(t) === i));
  const newest = listed_.slice().sort((a, b) => (a.date || "") < (b.date || "") ? 1 : (a.date || "") > (b.date || "") ? -1 : b.row - a.row);
  /* Add an expense is one of the two quick buttons at the top (version 29), on the phone and the laptop, so the heading has none */
  $("#m-costs").innerHTML = "<div class=\"xhead\"><h3>Expenses</h3></div><div class=\"xrows\">" +
    types.map(t => { const of = costs.filter(x => txt(x.type) === t); return "<div class=\"xrow\"><span class=\"n\">" + esc(t) + "</span><span class=\"c\">" + of.length + " item" + (of.length === 1 ? "" : "s") + "</span><span class=\"v\">" + money(sum(of)) + "</span></div>"; }).join("") +
    (n ? "<button class=\"linkbtn xall\" type=\"button\" data-do=\"cost-all\" data-fid=\"cost-all\" aria-expanded=\"" + S.xopen + "\">" + (S.xopen ? "Hide the list" : "Show all " + n) + "</button>" +
      "<div class=\"coll" + (S.xopen ? " open" : "") + "\" id=\"x-all\"><div><div>" + newest.map(costRow).join("") + "</div></div></div>" : "") + "</div>";
}

/**
 * One expense in the full list, with Remove (it asks first). A removed one stays, greyed, with the day it was removed. Version 47:
 * a tap on it opens its details (receipts.js openExpense); one with a receipt has the receipt mark by its amount.
 */
function costRow(x) {
  const words = x.what + ", " + money(num(x.amount)) + (x.date ? ", " + dParts(x.date).d + " " + dParts(x.date).mo : "");
  if (S.xask === x.row) return "<div class=\"xitem ask\"><span class=\"hq\">Remove " + esc(words) + "?</span><span class=\"ha\"><button class=\"cardbtn wm-card hyes\" type=\"button\" data-do=\"x-yes\" data-row=\"" + x.row + "\" data-fid=\"xy-" + x.row + "\">Remove</button><button class=\"linkbtn\" type=\"button\" data-do=\"x-no\" data-fid=\"xn-" + x.row + "\">Keep</button></span></div>";
  const said = words + (x.receipt ? ", with its receipt" : "") + (x.removed ? ", removed" : "") + ". Details";
  return "<div class=\"xitem" + (x.removed ? " gone" : "") + "\"><button class=\"xopen\" type=\"button\" data-do=\"x-open\" data-row=\"" + x.row + "\" data-fid=\"xo-" + x.row + "\" aria-haspopup=\"dialog\" aria-label=\"" + esc(said) + "\">" +
    "<span class=\"d\">" + (x.date ? fmt(x.date) : "") + "</span><span class=\"w\"><span>" + esc(x.what) + "</span><span>" + esc(txt(x.type) + (txt(x.invoice) ? ", for " + x.invoice : "")) + "</span>" +
    (x.removed ? "<span class=\"hgone\">Removed " + dParts(x.removed).d + " " + dParts(x.removed).mo + "</span>" : "") + "</span><span class=\"v\">" + money(num(x.amount)) + (x.receipt ? PAPER : "") + "</span></button>" +
    (x.removed ? "" : x.row > 0 ? "<button class=\"linkbtn hx\" type=\"button\" data-do=\"x-remove\" data-row=\"" + x.row + "\" data-fid=\"xx-" + x.row + "\" aria-label=\"Remove " + esc(words) + "\">Remove</button>" : "") + "</div>";
}

/* ---------- bonds, held apart: one line that opens (version 29) ---------- */
function bondState(f) {
  if (f.bond === "back") return ["back", "Given back"];
  if (f.bond === "held") return ["held", "Holding " + money(f.bondHeld) + (f.date ? ". Give back after " + fmt(f.date) : "")];
  return ["due", "Not paid yet" + (f.balanceDue ? ". Due " + fmt(f.balanceDue) : "")];
}
/** The bonds' summary, leaving out any part that is nothing: "Holding $X · 1 to give back · 1 late · 5 not in yet". Late (not in,
    past its due date) and not in yet (not in, not due yet) are counted apart, so the parts add up. */
function bondSummary(M, list) {
  const today = todayIso(), giveBack = list.filter(x => x.f.bond === "held" && x.f.date && x.f.date < today).length;
  const notIn = list.filter(x => x.f.bond === "due"), late = notIn.filter(x => x.f.balanceDue && x.f.balanceDue < today).length, waiting = notIn.length - late;
  const parts = [M.all.held > 0 ? esc("Holding " + money(M.all.held)) : "", giveBack ? giveBack + " to give back" : "", late ? "<span class=\"mq-red\">" + late + " late</span>" : "", waiting ? waiting + " not in yet" : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "None held, none to come";
}
function drawBonds(M) {
  const list = M.books.filter(x => x.f.bond !== "none").sort(byDate);
  $("#m-bonds").innerHTML = "<div class=\"mq-bonds\">" + msecHtml("bonds", "Bonds", bondSummary(M, list), "<p class=\"mq-bnote\">Not your money, so never counted as income. Holding " + money(M.all.held) + " now.</p><div class=\"brows\">" +
    list.map(x => { const st = bondState(x.f); return "<button class=\"brow\" type=\"button\" data-do=\"client\" data-row=\"" + x.b.row + "\" data-fid=\"br-" + x.b.row + "\" aria-haspopup=\"dialog\"><i class=\"" + st[0] + "\" aria-hidden=\"true\"></i><span class=\"t\"><span>" + esc(x.b.client) + "</span><span class=\"" + st[0] + "\">" + esc(st[1]) + "</span></span><span class=\"inv\">" + esc(x.b.invoice) + "</span></button>"; }).join("") + "</div>") + "</div>";
}

/** Marks rows of Payments or Expenses removed (Remove in the list of expenses, once it is confirmed). done = the message once it is saved. */
async function removeEntries(entries, done) {
  const res = await save("removeEntries", { entries }, data => {
    entries.forEach(e => { const x = (e.tab === "Payments" ? data.payments : data.expenses).find(r => r.row === e.row); if (x) x.removed = todayIso(); });
    entries.forEach(e => { if (e.invoice) recount(data, e.invoice); });
    data.reports = null;
  });
  if (res) toast(done);
  return !!res;
}

/* ---------- add an expense ---------- */
let cost = null;
const comingUp = () => (S.data.bookings || []).filter(live).map(b => ({ b, f: moneyOf(b) })).filter(x => !x.f.past && txt(x.b.invoice)).sort(byDate);
const chips = (group, list, picked) => "<div class=\"chips\">" + list.map(x => "<button class=\"chip\" type=\"button\" data-do=\"cost-pick\" data-group=\"" + group + "\" data-value=\"" + esc(x[0]) + "\" aria-pressed=\"" + (picked === x[0]) + "\">" + esc(x[1]) + "</button>").join("") + "</div>";
/**
 * The add-an-expense sheet. Version 47: the receipt first (receipts.js), the date on the receipt, and the receipt's items. values
 * fills it in: an expense to edit (row, was: what the row held), or what was there when a save failed, so nothing typed is lost,
 * photo included; problem is why it failed. once stays with it, so a save sent again after a failure is made only once.
 */
/** Version 55: the tracker's Product list (empty until the tracker has it: then nothing is asked or written). */
const costProducts = () => settingsList("Product");
function openCost(values, problem) {
  cost = Object.assign({ usual: "", what: "", amount: "", type: "", invoice: "", date: todayIso(), notes: "", items: [], photo: null, receipt: "", ending: ".jpg", row: 0, was: null, once: "", auto: null, reading: false, photoBusy: false, readSaid: "" }, values || {});
  cost.items = (cost.items || []).map(x => Object.assign({}, x));
  if (!cost.once) cost.once = onceId();
  /* version 55: which product, from the tracker's Product list; a new one starts on General */
  if (cost.product == null) cost.product = !cost.row && costProducts().includes("General") ? "General" : "";
  if (!cost.auto) cost.auto = { what: false, amount: false, date: !cost.row, items: false };       /* a new one is dated today until the receipt says otherwise */
  const edit = !!cost.row, picks = [["", "No client"]].concat(comingUp().map(x => [x.b.invoice, chipName(x.b.client) + ", " + x.b.invoice]));
  if (cost.invoice && !picks.some(p => p[0] === cost.invoice)) { const b = (S.data.bookings || []).find(x => x.invoice === cost.invoice); picks.push([cost.invoice, (b ? chipName(b.client) + ", " : "") + cost.invoice]); }      /* an edit keeps its client, even once the event has been */
  show("cost", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + (edit ? "edit the expense" : "add an expense") + "</h2><p class=\"sub\">Snap the receipt, then fill in the rest.</p>" +
    "<h3 class=\"sh mid\">Receipt</h3><div id=\"c-receipt\">" + receiptBlock() + "</div>" +
    "<h3 class=\"sh mid\">Usual ones</h3>" + chips("usual", USUAL.map(u => [u[0], u[0]]), cost.usual) +
    "<form id=\"costfrm\" novalidate><div class=\"two cg\"><div class=\"fld\"><label for=\"c-what\">What was it</label><input class=\"inp wm-card\" id=\"c-what\" type=\"text\" autocomplete=\"off\" value=\"" + esc(cost.what) + "\"></div>" +
    "<div class=\"fld\"><label for=\"c-date\">Date on the receipt</label><input class=\"inp wm-card c-date\" id=\"c-date\" type=\"date\" value=\"" + esc(cost.date) + "\"></div></div>" +
    "<div class=\"two cg\"><div class=\"fld\"><label for=\"c-amount\">Amount ($)</label><input class=\"inp wm-card\" id=\"c-amount\" type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" value=\"" + esc(cost.amount) + "\"></div></div>" +
    "<h3 class=\"sh mid\" id=\"c-ih\">Items <span class=\"sh-opt\">(optional)</span></h3><div id=\"c-items\" role=\"group\" aria-labelledby=\"c-ih\">" + itemsBlock() + "</div>" +
    "<h3 class=\"sh mid\">Type</h3>" + chips("type", expenseTypes().map(t => [t, t]), cost.type) +
    (costProducts().length ? "<h3 class=\"sh mid\" id=\"c-ph\">Which product is this for?</h3>" + chips("product", costProducts().map(t => [t, t]), cost.product).replace("<div class=\"chips\">", "<div class=\"chips\" role=\"group\" aria-labelledby=\"c-ph\">") : "") +
    "<h3 class=\"sh mid\">Was it for one client?</h3>" + chips("invoice", picks, cost.invoice) +
    "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(problem || "") + "</p><button class=\"btn big save\" type=\"submit\">" + (edit ? "Save changes" : "Save expense") + "</button></form><button class=\"btn line cancel\" type=\"button\" data-do=\"close\">Cancel</button>");
  dlg.setAttribute("aria-label", edit ? "Edit the expense" : "Add an expense");
}
dlg.addEventListener("submit", async e => {
  if (sheetKind !== "cost") return;
  e.preventDefault();
  costRead();
  const c = cost, err = $("#err", dlg), what = txt(c.what), amount = num(c.amount), date = txt(c.date), row = c.row;
  if (!what || !(amount > 0) || !c.type) { err.textContent = "An expense needs what it was, an amount and a type."; return; }
  const product = costProducts().includes(c.product) ? c.product : "";
  if (!row && costProducts().length && !product) { err.textContent = "Pick which product this is for."; return; }      /* version 55: a new expense needs one */
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err.textContent = "Pick the date on the receipt."; focusQuietly($("#c-date", dlg)); return; }
  if (c.photoBusy) { err.textContent = "The photo is still getting ready. Try again in a moment."; return; }
  const items = c.items.map(x => ({ what: txt(x.what), amount: x.amount === "" || x.amount == null ? null : Number(x.amount) })).filter(x => x.what || x.amount != null);
  if (items.some(x => x.amount != null && !(x.amount >= 0))) { err.textContent = "An item’s price needs to be a number, zero or more."; return; }
  const out = Object.assign({ what, amount, type: c.type, invoice: c.invoice, date, items, notes: c.notes || "", once: c.once }, product ? { product } : {});      /* an edit left on no product leaves the cell as it is */
  if (c.photo) out.receipt = { mime: c.photo.mime, data: c.photo.data };
  if (row) Object.assign(out, { row, was: c.was });
  const kept = Object.assign({}, c, { what, items: c.items.map(x => Object.assign({}, x)), reading: false, photoBusy: false, readSaid: c.reading ? "" : c.readSaid });
  const change = data => {
    const b = out.invoice ? data.bookings.find(x => x.invoice === out.invoice) : null;      /* "No client" has no invoice number: it belongs to no booking */
    const now = Object.assign({ date, what, type: out.type, amount, invoice: out.invoice, client: b ? b.client : "", items: items.map(x => ({ what: x.what || "Item", amount: x.amount })) }, product ? { product } : {});
    if (row) { const x = data.expenses.find(r => r.row === row); if (x) Object.assign(x, now, c.photo ? { receipt: "pending" } : {}); }
    else data.expenses.push(Object.assign({ row: -Date.now(), notes: out.notes, removed: "", receipt: c.photo ? "pending" : "", product: "" }, now));
    data.reports = null;
  };
  if (row) {
    /* an edit goes back to the expense's details, which show the change at once */
    openExpense(row, c.photo ? "Saving, with the new receipt…" : "Saving…");
    const res = await save("saveExpense", out, change);
    if (res) {
      const said = res.again ? "That change was already saved." : "Saved." + (res.note ? " " + res.note : "");
      if (sheetKind === "expense" && xFor === row) openExpense(row, said); else toast(said);
    } else {
      const why_ = (sheetKind === "expense" && $("#err", dlg) && $("#err", dlg).textContent) || $("#toast").textContent;
      if (!dlg.open || sheetKind === "expense") { openCost(kept, why_); sheetReturn = () => openExpense(row); }
    }
    return;
  }
  hide();
  if (c.photo) toast("Saving " + what + " and its receipt…");
  const res = await save("addExpense", out, change);
  if (res) toast(res.again ? "That expense was already saved." : "Saved: " + what + ", " + money(amount) + "." + (c.photo ? " Its receipt is in " + receiptPlace(date) + "." : ""));
  else if (!dlg.open) openCost(kept, $("#toast").textContent);
});

/* ---------- taps ---------- */
Object.assign(TAPS, {
  "period": el => { S.period = el.dataset.period; keepFocus(() => SCREENS.money.fill()); },
  "mview": el => { S.mview = el.dataset.view; keepFocus(() => SCREENS.money.fill()); },          /* Received or By event (version 47) */
  "pstep": el => {
    if (S.period === "year") S.py += +el.dataset.by;
    else { const n = S.pm[0] * 12 + S.pm[1] + +el.dataset.by; S.pm = [Math.floor(n / 12), n % 12]; }
    keepFocus(() => SCREENS.money.fill());
  },
  "msec": el => {
    const id = el.dataset.sec, open = S.mopen[id] = !S.mopen[id], box = $("#ms-" + id);
    el.setAttribute("aria-expanded", open); box.classList.toggle("open", open);
    if (open) $$(".mq-bar", box).forEach(bar => { bar.classList.remove("wm-bar"); void bar.offsetWidth; bar.classList.add("wm-bar"); });   /* the paid bars grow as the section opens */
  },
  /* version 29: a To chase row logs that payment; the quick buttons; the totals' i */
  "chase": el => { const x = chaseList().find(c => c.b.row === +el.dataset.row); if (x) openPayment(x.b.row, chaseWhat(x).amount); },
  "pay-pick": () => openPayPick(),
  "pay-for": el => { const row = +el.dataset.row, x = chaseList().find(c => c.b.row === row); openPayment(row, x ? chaseWhat(x).amount : null); },
  "mtip": el => {
    S.mtip = S.mtip === el.dataset.tip ? "" : el.dataset.tip;
    keepFocus(() => drawTop(moneySums()));
  },
  "cost-all": el => { S.xopen = !S.xopen; el.setAttribute("aria-expanded", S.xopen); el.textContent = S.xopen ? "Hide the list" : "Show all " + $$("#x-all .xitem").length; $("#x-all").classList.toggle("open", S.xopen); },
  "cost-new": () => openCost(),
  "x-remove": el => { S.xask = +el.dataset.row; drawCosts(); const yes = $("[data-do=x-yes]"); if (yes) yes.focus(); },
  "x-no": () => { const row = S.xask; S.xask = 0; drawCosts(); const back = $("[data-fid=\"xx-" + row + "\"]"); if (back) back.focus(); },
  "x-yes": el => {
    const x = (S.data.expenses || []).find(r => r.row === +el.dataset.row); S.xask = 0; if (!x) return;
    const entry = { tab: "Expenses", row: x.row, amount: x.amount, invoice: x.invoice || "", what: x.what }, words = x.what + ", " + money(num(x.amount));
    removeEntries([entry], "Removed: " + words + ".");
  },
  "cost-pick": el => {
    const group = el.dataset.group, value = el.dataset.value;
    cost[group] = value;
    if (group === "usual") { const u = USUAL.find(x => x[0] === value); cost.type = u[1]; cost.what = u[0]; cost.auto.what = false; $("#c-what").value = u[0]; nameChanged(); $("#c-amount").focus(); }
    $$(".chip", dlg).forEach(c => c.setAttribute("aria-pressed", cost[c.dataset.group] === c.dataset.value));
  }
});
