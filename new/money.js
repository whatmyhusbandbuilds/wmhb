"use strict";
/* wmhb app: Money (version 70, Aadil's design, approved 22 Dec 2026), one tab in place of the Dashboard and the old Money
   screen. A graph of money in (gold, up), out (blue, down) and booked but not paid yet (open gold, on top), four tiles that open
   their pages (Income, Expenses, Still to come, In the bank), and the latest money in or out. On a laptop the tiles stay on the
   page: the one picked gets a gold outline, the graph becomes its graph and the right side shows its list. Bonds are never
   income. A payment is a row on the tracker's Payments tab and an expense a row on its Expenses tab; a removed row stays there,
   marked with the day it was removed, and counts for nothing. It is all worked out from what the app holds, so a tap answers
   at once. */

/* The expense types come from the tracker's Settings tab. These are only used if it sends none. */
const EXPENSE_TYPES = ["Equipment", "Running costs", "Marketing", "Software", "Contractor"];
const expenseTypes = () => { const fromTracker = (S.data.lists || {})["Expense type"]; return fromTracker && fromTracker.length ? fromTracker : EXPENSE_TYPES; };
/* The usual expenses on the "add an expense" sheet, and the type each one fills in. */
const USUAL = [["Fuel", "Running costs"], ["Board sticker", "Running costs"], ["Power station hire", "Running costs"], ["Advertising", "Marketing"]];

/* ---------- where Money is ----------
   at: the page (home, income, expenses, type, soon, bank); type: the expense type a type page is for; view: bars or line; basis:
   paid (Day paid, how it opens) or event (By event); zoom: 0 one month by week, 1 seven months, 2 a year, 3 everything (null:
   the device's own, 7 months on a phone, a year on a laptop); off: the first month showing (null: this month third); focus: the
   month shown by week; pick: the bar or the year picked ({key, from, to, name, ix, end, year}); by: Kind of event or How they
   found us; group: the line open on Income; all: Show all pressed; open: the expense open on a type page; trail: the pages Back
   goes to. */
const moFront = () => ({ at: "home", type: "", zoom: null, off: null, focus: null, pick: null, group: "", all: false, open: 0, trail: [] });
S.mo = Object.assign(moFront(), { view: "bars", basis: "paid", by: "event" });
let moMove = "";                            /* the page turn the next draw shows: fwd or back */

const moOut = () => S.mo.at === "expenses" || S.mo.at === "type";
/** The line: profit (or money in, or money out) adding up. A type page and Still to come have bars only. */
const moLine = () => S.mo.view === "line" && ["home", "income", "expenses"].includes(S.mo.at);
/** The line always counts by the day paid, so it ends on the total at the top. */
const moPaid = () => S.mo.basis === "paid" || moLine();
const moZoom = () => { const z = S.mo.zoom == null ? (phone() ? 1 : 2) : S.mo.zoom; return moOut() ? Math.min(1, z) : z; };
const moMax = () => moOut() ? 1 : 3;
const ixIso = n => isoOf(ixYm(n)[0], ixYm(n)[1], 1);
const ixLast = n => addDays(ixIso(n + 1), -1);
/** "28 Nov", with the year when it isn't this year; "28 November 2026". */
const moShort = iso => { const p = dParts(iso); return p.d + " " + p.mo + (p.y !== +todayIso().slice(0, 4) ? " " + p.y : ""); };
const moLong = iso => { const p = dParts(iso); return p.d + " " + MONTHS[p.m] + " " + p.y; };
const moCount = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
/** "Shop: items" in What: the part before the first ": " is the shop, the rest the name. No colon: all of it is the name. */
const moShop = what => { const t = txt(what), i = t.indexOf(": "); return i > 0 && t.slice(i + 2).trim() ? { shop: t.slice(0, i), name: t.slice(i + 2).trim() } : { shop: "", name: t }; };
const moType = x => txt(x.type) || "No type";
/** A booking's kind of event, one and many: Wedding and Weddings; a corporate one is Corporate (as Event day says it). */
const moKind = b => typeShown(b) || "Event";
function moKinds(b) {
  const t = typeShown(b); if (!t) return "Not filled in";
  return t === "Corporate" ? t : t.split(" / ").map(part => part.replace(/(\w+)$/, w => /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + "ies" : /(s|x|ch|sh)$/i.test(w) ? w + "es" : w + "s")).join(" / ");
}

/* ---------- the money, from what the app holds ----------
   Three kinds of entry, each with its amount, the day it counts on by the day paid (day) and by its event (ev):
   - in: a kept Hire payment, named for where it leaves its booking: the first that leaves something owing is the Deposit, the
     one that finishes it the Final payment, one that covers it all Paid in full, and anything between a Part payment;
   - out: an expense (a removed one is kept for the full list, and counts for nothing);
   - soon: money still owed, one for each part of a live booking's plan (moneyOf): on its due day, or in this month once that
     has passed, and on its event's date. With neither it is in the totals and under "No date yet", not on the graph. A
     cancelled booking owes nothing; its kept payments stay income. */
function moData() {
  const today = todayIso(), books = (S.data.bookings || []).filter(b => txt(b.client)).map(b => ({ b, f: moneyOf(b) })), byInv = {};
  books.forEach(x => { if (txt(x.b.invoice)) byInv[txt(x.b.invoice)] = x; });
  const hire = kept(S.data.payments).filter(p => p.what === "Hire"), named = {};
  Object.keys(byInv).forEach(inv => {
    let had = 0;
    hire.filter(p => txt(p.invoice) === inv).sort((a, b) => (a.date || "") < (b.date || "") ? -1 : (a.date || "") > (b.date || "") ? 1 : a.row - b.row).forEach(p => {
      const full = had + num(p.amount) >= byInv[inv].f.total - 0.5;
      named[p.row] = had < 0.5 ? (full ? "Paid in full" : "Deposit") : full ? "Final payment" : "Part payment";
      had += num(p.amount);
    });
  });
  const evOf = (inv, own) => { const x = byInv[txt(inv)]; return (x && x.f.date) || own || null; };
  const ins = hire.map(p => { const x = byInv[txt(p.invoice)] || null; return { k: "in", row: p.row, amount: num(p.amount), day: p.date || null, ev: evOf(p.invoice, p.date), x, who: txt(p.client) || (x ? x.b.client : ""), what: named[p.row] || "Payment" }; });
  const outs = (S.data.expenses || []).map(e => ({ k: "out", row: e.row, amount: num(e.amount), day: e.date || null, ev: txt(e.invoice) ? evOf(e.invoice, e.date) : e.date || null, gone: !!e.removed, e }));
  const dues = [];
  books.filter(x => live(x.b)).forEach(x => x.f.plan.forEach((p, n) => {
    const dep = n === 0 && x.f.stage === "waiting" && x.f.deposit > 0, due = p.due || null;      /* a custom package can have no deposit: then it is all one payment */
    dues.push({ k: "soon", amount: num(p.amount), due, day: due ? (due < today ? today : due) : null, ev: x.f.date, x, dep,
      what: dep ? (x.f.next && x.f.next.what === "Rest of deposit" ? "Rest of deposit" : "Deposit") : n || x.f.received > 0 ? "Final payment" : "Full payment" });
  }));
  return { books, ins, outs, dues };
}
const moDay = (e, paid) => paid ? e.day : e.ev;
/** Is an entry in this range (a bar, a month, a year; everything when r is null), in the basis showing? */
const moAt = r => { const paid = moPaid(); return e => { if (!r) return true; const d = moDay(e, paid); return !!d && d >= r.from && d <= r.to; }; };
/** What a range holds: kept entries only. type: one expense type. */
function moIn(D, r, type) {
  const at = moAt(r);
  const ins = D.ins.filter(at), outs = D.outs.filter(e => !e.gone && (type == null || moType(e.e) === type) && at(e)), dues = D.dues.filter(at);
  return { ins, outs, dues, i: sum(ins), o: sum(outs), s: sum(dues) };
}
/** All time, whatever is picked: the totals the tracker's Money tab keeps too. In the bank is always all time, by the day paid. */
function moneyAll(D) {
  const pays = kept(S.data.payments), all = { income: sum(D.ins), spent: sum(D.outs.filter(e => !e.gone)), expected: sum(D.dues),
    held: sum(pays.filter(p => p.what === "Bond in")) - sum(pays.filter(p => p.what === "Bond back")) };
  all.bank = all.income - all.spent + all.held;
  return all;
}
/** The tracker keeps its own totals on the Money tab. If the app's sums differ from them, say so rather than show a wrong number quietly. */
function totalsNote(all) {
  const r = S.data.reports; if (!r || saving) return "";
  const off = [["Income", all.income, r.income], ["Expenses", all.spent, r.expenses], ["Expected income", all.expected, r.expected], ["Bonds held", all.held, r.bondsHeld], ["Should be in the bank", all.bank, r.bank]]
    .filter(x => Math.abs(x[1] - num(x[2])) >= 0.5);
  return off.length ? "<p class=\"note\" role=\"status\">The app’s totals don’t match the tracker’s Money tab. Tell Aadil. " + esc(off.map(x => x[0] + ": the app says " + money(x[1]) + ", the tracker says " + money(num(x[2]))).join(". ")) + ".</p>" : "";
}

/* ---------- the bars ----------
   The graph slides between the first month with any money and the last with money owed or an event, and never fewer than the
   seven months that open with this month third. The expense pages go to this month (or their last event's), Still to come
   starts at this month. Zoom: one month by week, seven months, a year, everything (three months a bar, six if that makes more
   than twelve). A year picked shows its twelve months. */
function moSpan(D) {
  const paid = moPaid(), now = nowIx(), ixs = list => list.map(e => moDay(e, paid)).filter(Boolean).map(isoIx);
  const lo_ = a => a.length ? Math.min.apply(null, a) : null, hi_ = a => a.length ? Math.max.apply(null, a) : null, or = (v, d) => v == null ? d : v;
  if (moOut()) { const o = ixs(D.outs.filter(e => !e.gone && (S.mo.at !== "type" || moType(e.e) === S.mo.type))); return { lo: Math.min(now, or(lo_(o), now)), hi: Math.max(now, or(hi_(o), now)) }; }
  const owed = ixs(D.dues);
  if (S.mo.at === "soon") { const lo = Math.min(now, or(lo_(owed), now)); return { lo, hi: Math.max(lo + 6, or(hi_(owed), lo)) }; }
  const events = D.books.filter(x => live(x.b) && x.f.date).map(x => isoIx(x.f.date));
  const first = lo_(ixs(D.ins).concat(ixs(D.outs.filter(e => !e.gone)), owed)), last = hi_(owed.concat(events));
  return { lo: Math.min(now - 2, or(first, now)), hi: Math.max(now + 4, or(last, now)) };
}
function moBuckets(D) {
  const m = S.mo, now = nowIx(), z = moZoom(), sp = moSpan(D), today = todayIso(), wide = !phone();
  const month = (ix, n) => { const [y, mo] = ixYm(ix); return { key: "m" + ix, from: ixIso(ix), to: ixLast(ix), ix, end: ix, lab: n > 8 && !wide ? MO[mo][0] : MO[mo], name: MONTHS[mo] + " " + y, now: ix === now }; };
  const years = list => list.map((b, k) => Object.assign(b, { yr: k === 0 || ixYm(b.ix)[0] !== ixYm(list[k - 1].ix)[0] ? String(ixYm(b.ix)[0]) : "" }));
  if (m.pick && m.pick.year) return years(Array.from({ length: 12 }, (x, k) => month(m.pick.year * 12 + k, 12)));
  if (z === 0) {
    const f = m.focus == null ? now : m.focus, [y, mo] = ixYm(f), end = +ixLast(f).slice(8);
    return [[1, 7], [8, 14], [15, 21], [22, 28], [29, end]].filter(w => w[0] <= end).map((w, k) => ({ key: "w" + f + "-" + w[0], from: isoOf(y, mo, w[0]), to: isoOf(y, mo, w[1]), ix: f, end: f,
      lab: w[0] + " to " + w[1], yr: k ? "" : MO[mo] + " " + y, name: w[0] + " to " + w[1] + " " + MONTHS[mo] + " " + y, now: isoOf(y, mo, w[0]) <= today && today <= isoOf(y, mo, w[1]) }));
  }
  if (z === 3) {
    const step = Math.ceil((sp.hi - sp.lo + 1) / 3) > 12 ? 6 : 3, out = [];
    for (let ix = sp.lo; ix <= sp.hi; ix += step) {
      const end = ix + step - 1, [y1, m1] = ixYm(ix), [y2, m2] = ixYm(end);
      out.push({ key: "g" + ix + "-" + step, from: ixIso(ix), to: ixLast(end), ix, end, lab: MO[m1], name: MONTHS[m1] + (y1 === y2 ? "" : " " + y1) + " to " + MONTHS[m2] + " " + y2, now: ix <= now && now <= end });
    }
    return years(out);
  }
  const n = moOut() ? Math.min(7, sp.hi - sp.lo + 1) : z === 2 ? 12 : 7, hi = Math.max(sp.hi, sp.lo + n - 1);
  let off = m.off == null ? (moOut() ? hi - n + 1 : m.at === "soon" ? now : now - 2) : m.off;
  const p = m.pick; if (p && !p.year) { if (p.ix < off) off = p.ix; if (p.end > off + n - 1) off = p.end - n + 1; }      /* what is picked stays in view */
  off = Math.max(sp.lo, Math.min(off, hi - n + 1));
  return years(Array.from({ length: n }, (x, k) => month(off + k, n)));
}
/** Each bar's money in (i), out (o) and still to come (s). */
const moCols = (D, B) => B.map(b => moIn(D, b, S.mo.at === "type" ? S.mo.type : null));
/**
 * The line: everything before the first bar, then each bar added on. This month's dot holds only what has happened; what is
 * still to come this month joins the dotted part (if everyone pays). added: what each bar's dot adds to the one before.
 */
function moLinePts(D, B, v) {
  const home = S.mo.at === "home", out = moOut(), r = moIn(D, { from: "0000-01-01", to: addDays(B[0].from, -1) }, null);
  const t0 = out ? r.o : r.i + r.s - (home ? r.o : 0);
  let t = t0;
  const tot = v.map(x => (t += out ? x.o : x.i + x.s - (home ? x.o : 0))), nowN = out ? -1 : B.findIndex(b => b.now), solid = tot.slice();
  if (nowN >= 0) solid[nowN] -= v[nowN].s;
  const added = solid.map((x, n) => x - (n ? tot[n - 1] : t0));
  return { tot, solid, added, last: out ? B.length - 1 : B.filter(b => b.from <= todayIso()).length - 1 };
}

/* ---------- the graph card ---------- */
const MO_CHEV = "<svg class=\"mo-chev\" aria-hidden=\"true\" width=\"8\" height=\"14\" viewBox=\"0 0 8 14\"><path d=\"M1 1l6 6-6 6\"/></svg>";
const MO_CARET = "<svg class=\"mo-caret\" aria-hidden=\"true\" width=\"12\" height=\"8\" viewBox=\"0 0 12 8\"><path d=\"M1 1.5l5 5 5-5\"/></svg>";
const moSw = cls => "<i class=\"mo-sw " + cls + "\" aria-hidden=\"true\"></i>";
/** The label and big number: with a bar picked, that bar's; with a dot picked on the line, the total by then. */
function moHero(D, B, L) {
  const m = S.mo, at = m.at, p = m.pick, r = moIn(D, p, at === "type" ? m.type : null), name = p ? p.name : "", sel = p ? B.findIndex(b => b.key === p.key) : -1;
  if (L && sel >= 0) {
    const till = B[sel].name.replace(/^.* to /, "").replace(/([A-Z][a-z]{2})[a-z]*/, "$1");
    return [B[sel].from > todayIso() ? "If everyone pays, by " + till : (at === "home" ? "Profit" : at === "income" ? "Money in" : "Spent") + " by the end of " + till, L.solid[sel]];
  }
  if (p && p.from > todayIso() && !moOut()) return [name + ", still to come", r.s];
  if (at === "home") return [p ? "Profit, " + name : "Profit so far", r.i - r.o];
  if (at === "income") return [p ? "Money in, " + name : "Money in so far", r.i];
  if (at === "expenses") return [p ? "Money out, " + name : "Money out so far", r.o];
  if (at === "type") return [p ? "Spent, " + name : "Spent so far", r.o];
  return [p ? "Still to come, " + name : "Still to come", r.s];
}
function moKeysHtml(D, B, L) {
  const m = S.mo, at = m.at, p = m.pick, type = at === "type" ? m.type : null, r = moIn(D, p, type), sel = p ? B.findIndex(b => b.key === p.key) : -1;
  const k = (cls, words) => "<span class=\"mo-k\">" + (cls ? moSw(cls) : "") + esc(words) + "</span>";
  if (L) {
    if (sel >= 0) { const a = L.added[sel], z = moZoom(); return k("", (a >= 0 ? "+" : "") + money(a) + " in " + (z === 0 ? "that week" : z === 3 ? "those months" : MONTHS[ixYm(B[sel].ix)[1]])); }
    return k(moOut() ? "blue" : "gold", "Adds up as you go") + (moOut() ? "" : k("open", "If everyone pays"));
  }
  if (at === "home") return k("gold", money(r.i) + " in") + k("blue", money(r.o) + " out") + k("open", money(r.s) + " to come");
  if (at === "income") return k("gold", moCount(r.ins.length, "payment")) + k("open", money(r.s) + " to come");
  if (at === "soon") return k("open", "Booked, not paid yet");
  const bought = moCount(r.outs.length, "thing") + " bought";
  return k("blue", type == null ? bought : bought + ", " + Math.round(100 * r.o / (moIn(D, p, null).o || 1)) + "% of what you spent");
}
/**
 * The bars, as buttons, and the line over them. Each bar says its month and figures. In is solid gold going up, out solid blue
 * going down, and still to come an open gold box on top of what is in: they differ by shape and place as well as colour.
 */
function moPlotHtml(D, B, v, L, W) {
  const m = S.mo, at = m.at, home = at === "home", out = moOut(), soonPg = at === "soon", wide = !phone(), H = wide ? 250 : 194, FOOT = 40, z = moZoom();
  const up = v.map(x => out ? x.o : soonPg ? x.s : x.i + x.s), dn = v.map(x => home && !L ? x.o : 0), dMax = Math.max(0, ...dn);
  const sel = m.pick ? B.findIndex(b => b.key === m.pick.key) : -1, paid = moPaid();
  const far = !L && !m.pick && !out && (z === 1 || z === 2) ? sum(D.dues.filter(e => { const d = moDay(e, paid); return !!d && d > B[B.length - 1].to; })) : 0;
  const room = H - FOOT - (home && !wide ? 14 : 26) - (far ? 22 : 0), k = room / Math.max(1, Math.max(...up) + dMax), zero = FOOT + dMax * k;
  const cw = W / B.length, w = wide ? Math.max(12, Math.min(44, Math.round(cw * .42))) : B.length > 8 ? 16 : B.length < 6 ? 34 : 24, pw = Math.min(cw - 2, w + 18);
  const labels = !L && (wide || (!home && B.length <= 8)), px = n => n.toFixed(1) + "px";
  const bars = B.map((b, n) => {
    const x = v[n], solid = L ? 0 : out ? x.o : soonPg ? 0 : x.i, so = L || out ? 0 : x.s, total = up[n];
    const val = !labels ? "" : solid && so && cw >= 96 ? money(solid) + " + " + money(so) : total ? money(total) : "";
    const words = [b.name];
    if (!out && !soonPg && x.i) words.push(money(x.i) + " in");
    if (x.o && (out || home)) words.push(money(x.o) + " out");
    if (!out && x.s) words.push(money(x.s) + " still to come");
    if (words.length < 2) words.push("nothing yet");
    if (L) words.push(money(L.solid[n]) + " by then");
    const bar = (cls, style) => "<span class=\"" + cls + "\" style=\"" + style + "width:" + w + "px;margin-left:" + (-w / 2) + "px\"></span>";
    return "<button class=\"mo-bar" + (b.now ? " now" : "") + "\" type=\"button\" data-do=\"mo-bar\" data-k=\"" + b.key + "\" data-fid=\"mb-" + b.key + "\" aria-pressed=\"" + (n === sel) + "\" aria-label=\"" + esc(words.join(", ")) + "\">" +
      "<span class=\"mo-pill\" style=\"width:" + px(pw) + ";margin-left:" + px(-pw / 2) + "\"></span>" +
      (so ? bar("mo-so", "bottom:" + px(zero + 1 + solid * k) + ";height:" + px(so * k) + ";") : "") +
      (solid ? bar("mo-up " + (out ? "blue" : "gold") + (so ? " flat" : ""), "bottom:" + px(zero + 1) + ";height:" + px(solid * k) + ";") : "") +
      (dn[n] ? bar("mo-dn", "top:" + px(H - zero + 1) + ";height:" + px(dn[n] * k) + ";") : "") +
      (val && !(home && !L && n === sel) ? "<span class=\"mo-v\" style=\"bottom:" + px(zero + total * k + 5) + "\">" + val + "</span>" : "") +
      "<span class=\"mo-lb\">" + esc(b.lab) + "</span><span class=\"mo-y\">" + esc(b.yr || "") + "</span>" +
      (wide ? "<span class=\"mo-tip\" aria-hidden=\"true\">" + esc(words.join(", ")) + "</span>" : "") + "</button>";
  }).join("");
  let line = "";
  if (L) {
    const lo = Math.min(0, ...L.tot, ...L.solid), hi = Math.max(1, ...L.tot), sc = (H - FOOT - 30) / ((hi - lo) || 1), Y = t => H - (FOOT + 6 + (t - lo) * sc);
    const P = L.solid.map((t, n) => [(n + .5) * cw, Y(t)]), path = a => a.map((q, n) => (n ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(""), last = L.last;
    const r = B.length > 8 ? 4 : 5, dot = q => "M" + (q[0] - r).toFixed(1) + " " + q[1].toFixed(1) + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 -" + 2 * r + " 0z";
    const zy = Y(0).toFixed(1), ink = out ? "blue" : "gold";
    let solidP = "", area = "", dots = "", rings = "", soon = "", here = "";
    if (last >= 0) { solidP = path(P.slice(0, last + 1)); area = solidP + "L" + P[last][0].toFixed(1) + " " + zy + "L" + P[0][0].toFixed(1) + " " + zy + "z"; dots = P.slice(0, last + 1).map(dot).join(""); }
    if (P.length > last + 1) { soon = path(P.slice(Math.max(0, last))); rings = P.slice(last + 1).map(dot).join(""); }
    if (sel >= 0) here = dot(P[sel]);
    /* a dot's amount: over it, or to its left or right where the line would cross it, and always above the line */
    const yAt = x => { const f = Math.max(0, Math.min(P.length - 1, x / cw - .5)), i = Math.floor(f), a = P[i][1]; return a + (P[Math.min(i + 1, P.length - 1)][1] - a) * (f - i); };
    const mark = n => {
      const t = money(L.solid[n]), w = t.length * 7, x = P[n][0], top = l => Math.min(yAt(l), yAt(l + w), ...P.filter(q => q[0] > l && q[0] < l + w).map(q => q[1]));
      const l = [x - w / 2, x - w, x].map(a => Math.max(-8, Math.min(W + 8 - w, a))).sort((a, b) => top(b) - top(a))[0];
      return "<span class=\"mo-v\" style=\"bottom:" + px(H - top(l) + 10) + ";left:" + px(l + w / 2) + "\">" + t + "</span>";
    };
    const marks = sel >= 0 ? [sel] : [last].concat(P.length - 1 - last > 1 ? [P.length - 1] : []).filter(n => n >= 0);
    line = "<div class=\"mo-zero\" style=\"bottom:" + px(H - +zy) + "\"></div>" +
      "<svg class=\"mo-line " + ink + "\" aria-hidden=\"true\" width=\"" + W + "\" height=\"" + H + "\" viewBox=\"0 0 " + W + " " + H + "\"><path class=\"a\" d=\"" + area + "\"/><path class=\"s\" d=\"" + solidP + "\"/><path class=\"d\" d=\"" + soon + "\"/>" +
      "<path class=\"o\" d=\"" + dots + "\"/><path class=\"r\" d=\"" + rings + "\"/><path class=\"h\" d=\"" + here + "\"/></svg>" + marks.map(mark).join("");
  }
  /* the menu a picked bar opens (home, bars): In, Out and To come when above $0, and Events */
  let menu = "";
  if (home && !L && sel >= 0) {
    const r = moIn(D, m.pick, null), cx = (sel + .5) * cw, mw = Math.max(r.i, r.o, r.s) >= 1e4 ? 180 : 164, left = cx <= W / 2 + 2 ? Math.min(cx + w / 2 + 8, W - mw - 4) : Math.max(0, cx - w / 2 - 8 - mw);
    const events = D.books.filter(x => live(x.b) && x.f.date && x.f.date >= m.pick.from && x.f.date <= m.pick.to).length;
    const door = (to, cls, name, val) => "<button type=\"button\" data-do=\"mo-door\" data-to=\"" + to + "\" data-fid=\"md-" + to + "\">" + moSw(cls) + "<span>" + name + "</span><b>" + val + "</b>" + MO_CHEV + "</button>";
    menu = "<div class=\"mo-menu\" role=\"group\" aria-label=\"" + esc(m.pick.name) + "\" style=\"left:" + px(left) + ";width:" + mw + "px\"><p>" + esc(m.pick.name) + "</p>" +
      (r.i ? door("income", "gold", "In", money(r.i)) : "") + (r.o ? door("expenses", "blue", "Out", money(r.o)) : "") + (r.s ? door("soon", "open", "To come", money(r.s)) : "") +
      door("cal", "", events === 1 ? "Event" : "Events", String(events)) + "</div>";
  }
  return (L ? "" : "<div class=\"mo-zero\" style=\"bottom:" + px(zero) + "\"></div>") + "<div class=\"mo-bars\">" + bars + "</div>" + line +
    (far ? "<button class=\"mo-far\" type=\"button\" data-do=\"mo-far\" data-fid=\"mo-far\">" + money(far) + " further out" + MO_CHEV + "</button>" : "") + menu;
}
const MO_MINUS = "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 16 16\"><path d=\"M3 8h10\"/></svg>", MO_PLUS = "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 16 16\"><path d=\"M3 8h10M8 3v10\"/></svg>";
/** Under the graph: minus, the zoom's name, plus; then Day paid or By event, or All months once something is picked. */
function moCtlHtml(L) {
  const m = S.mo, z = moZoom(), yr = m.pick && m.pick.year;
  const zb = (by, off, words, icon) => "<button class=\"mo-z\" type=\"button\" data-do=\"mo-zoom\" data-by=\"" + by + "\" data-fid=\"mo-z" + by + "\" aria-label=\"" + words + "\"" + (off ? " aria-disabled=\"true\"" : "") + ">" + icon + "</button>";
  const name = yr ? String(yr) : ["By week", moOut() ? "By month" : "7 months", "1 year", "Everything"][z];
  return "<div class=\"mo-zm\">" + zb(1, !yr && z >= moMax(), "Zoom out, see more", MO_MINUS) + "<span class=\"mo-zn\" aria-live=\"polite\">" + name + "</span>" + zb(-1, !yr && z <= 0, "Zoom in, see less", MO_PLUS) + "</div>" +
    (m.pick ? "<button class=\"mo-all k-ivory\" type=\"button\" data-do=\"mo-unpick\" data-fid=\"mo-unpick\">" + (yr ? "All time" : "All months") + "</button>"
      : L ? "" : "<button class=\"mo-basis\" type=\"button\" data-do=\"mo-basis-open\" data-fid=\"mo-basis\" aria-haspopup=\"dialog\">" + (S.mo.basis === "paid" ? "Day paid" : "By event") + MO_CARET + "</button>");
}
const MO_BARS = "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 20 20\"><rect x=\"2\" y=\"10\" width=\"4\" height=\"8\" rx=\"1\"/><rect x=\"8\" y=\"5\" width=\"4\" height=\"13\" rx=\"1\"/><rect x=\"14\" y=\"2\" width=\"4\" height=\"16\" rx=\"1\"/></svg>";
const MO_LINE = "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 20 20\"><path d=\"M2 16l5-6 4 3 7-9\"/></svg>";
function moTopHtml(D, B, L) {
  const h = moHero(D, B, L), canLine = ["home", "income", "expenses"].includes(S.mo.at), line = moLine();
  const sw = (v, words, icon) => "<button class=\"mo-vw\" type=\"button\" data-do=\"mo-view\" data-v=\"" + v + "\" data-fid=\"mo-v" + v + "\" aria-label=\"" + words + "\" aria-pressed=\"" + ((v === "line") === line) + "\">" + icon + "</button>";
  return "<div class=\"mo-hero\"><button class=\"mo-lab\" type=\"button\" data-do=\"mo-years\" data-fid=\"mo-years\" aria-haspopup=\"dialog\" aria-label=\"" + esc(h[0]) + ". Pick a year\">" + esc(h[0]) + MO_CARET + "</button>" +
    "<p class=\"mo-num\">" + money(h[1]) + "</p></div>" + (canLine ? "<div class=\"mo-vws wm-track\" role=\"group\" aria-label=\"Show as\">" + sw("bars", "Show as bars", MO_BARS) + sw("line", "Show as a line", MO_LINE) + "</div>" : "");
}
let moSig = "", moDrag = false;
/** Draws the graph card's parts in place. The plot itself stays (a finger on it keeps working); only what is in it changes. */
function moDrawChart(D) {
  const plot = $("#mo-plot"); if (!plot) return;
  const B = moBuckets(D), v = moCols(D, B), L = moLine() ? moLinePts(D, B, v) : null, W = Math.round(plot.clientWidth) || 326;
  /* new bars (another zoom, view, basis or page) grow in under 300 ms; a slide or a pick doesn't move them */
  const sig = [S.mo.at, S.mo.type, S.mo.view, S.mo.basis, moZoom(), B.length].join("|");
  plot.classList.toggle("mo-grow", !!moSig && sig !== moSig && !moDrag); moSig = sig;
  $("#mo-top").innerHTML = moTopHtml(D, B, L);
  const lab = $(".mo-lab"); if (lab.offsetHeight > 44) lab.firstChild.data = MONTHS.reduce((s, m) => s.replace(m, m.slice(0, 3)), lab.firstChild.data);      /* two lines: the short month */
  $("#mo-keys").innerHTML = moKeysHtml(D, B, L);
  plot.dataset.w = W; plot.innerHTML = moPlotHtml(D, B, v, L, W);
  $("#mo-ctl").innerHTML = moCtlHtml(L); moG = { B, first: B[0].ix, months: B[0].key[0] === "m" && !(S.mo.pick && S.mo.pick.year) };
}
let moG = null;
if (typeof ResizeObserver === "function") {
  const ro = new ResizeObserver(() => requestAnimationFrame(() => { const p = $("#mo-plot"); if (p && S.data && Math.round(p.clientWidth) !== +p.dataset.w) keepFocus(() => moDrawChart(moData())); }));
  new MutationObserver(() => { const p = $("#mo-plot"); if (p && !p.dataset.ro) { p.dataset.ro = "1"; ro.observe(p); } }).observe($("#view"), { childList: true, subtree: true });
}

/* ---------- the rows ---------- */
const moCell = iso => { if (!iso) return "<span class=\"mo-dc\"></span>"; const p = dParts(iso); return "<span class=\"mo-dc\"><b>" + p.d + "</b><span>" + p.mo + "</span></span>"; };
const moRowHtml = (attrs, day, name, sub, amt, sw, cls) => "<button class=\"mo-row" + (cls || "") + "\" type=\"button\" " + attrs + ">" + moCell(day) +
  "<span class=\"mo-rt\"><b>" + esc(name) + "</b><span>" + sub + "</span></span>" + moSw(sw) + "<span class=\"mo-ra\">" + amt + "</span></button>";
/** A payment: by the day paid it says the event, by event the day it was paid. A tap opens the client's card. */
function moPayRow(e) {
  const x = e.x, sub = moPaid() ? e.what + (x ? ", " + moKind(x.b).toLowerCase() + (x.f.date ? " " + moShort(x.f.date) : "") : "") : e.what + (e.day ? ", paid " + moShort(e.day) : "");
  return moRowHtml(x ? "data-do=\"mo-card\" data-row=\"" + x.b.row + "\" data-fid=\"mp-" + e.row + "\" aria-haspopup=\"dialog\"" : "data-do=\"pay-pick\" data-fid=\"mp-" + e.row + "\" aria-haspopup=\"dialog\"", e.day, e.who || "A payment", esc(sub), "+" + money(e.amount), "gold");
}
/** An expense: the shop and its type. A tap opens it (in place on its type's page; a sheet on a laptop). */
function moCostRow(e) {
  const x = e.e, s = moShop(x.what), sub = (s.shop ? s.shop + ", " + moType(x).toLowerCase() : moType(x)) + (e.gone ? ", removed " + moShort(x.removed) : "");
  return moRowHtml("data-do=\"mo-x\" data-row=\"" + x.row + "\" data-fid=\"mx-" + x.row + "\"" + (phone() ? "" : " aria-haspopup=\"dialog\""), x.date, s.name, esc(sub), "-" + money(e.amount), "blue", e.gone ? " gone" : "");
}
const moNewest = (a, b) => (a.day || "") < (b.day || "") ? 1 : (a.day || "") > (b.day || "") ? -1 : b.row - a.row;
/** A list of rows with Show all after the first five. */
function moListHtml(title, rows, none) {
  const cap = 5, all = S.mo.all || rows.length <= cap;
  return "<section class=\"mo-sec\"><h2>" + esc(title) + "</h2>" + (rows.length ? "<div class=\"mo-rows\">" + (all ? rows : rows.slice(0, cap)).join("") + "</div>" +
    (all ? "" : "<button class=\"mo-more\" type=\"button\" data-do=\"mo-all\" data-fid=\"mo-all\">Show all " + rows.length + "</button>") : "<p class=\"mo-none0\">" + esc(none) + "</p>") + "</section>";
}
function moLatestHtml(D) {
  const r = moIn(D, S.mo.pick, null), rows = r.ins.concat(r.outs).sort(moNewest).slice(0, phone() ? 5 : 9);
  return "<section class=\"mo-sec\"><h2>Latest</h2>" + (rows.length ? "<div class=\"mo-rows\">" + rows.map(e => e.k === "in" ? moPayRow(e) : moCostRow(e)).join("") + "</div>" : "<p class=\"mo-none0\">Nothing in or out yet.</p>") + "</section>";
}

/* ---------- the pages ---------- */
const MO_CAL = "<svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15\" rx=\"2\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/></svg>";
function moTilesHtml(D) {
  const m = S.mo, r = moIn(D, m.pick, null), all = moneyAll(D), lap = !phone(), held = D.books.filter(x => x.f.bond === "held").length;
  const bonds = all.held > 0 ? (held === 1 ? "With a " + money(all.held) + " bond" : "With " + money(all.held) + " in bonds") : "No bonds held";
  const tile = (to, sw, name, value, sub) => "<button class=\"mo-tile wm-card\" type=\"button\" data-do=\"mo-tile\" data-to=\"" + to + "\" data-fid=\"mt-" + to + "\"" +
    (lap ? " aria-pressed=\"" + (m.at === to || (to === "expenses" && m.at === "type")) + "\"" : "") + "><span class=\"mo-tn\">" + (sw ? moSw(sw) : "") + "<span>" + name + "</span>" + MO_CHEV + "</span>" +
    "<span class=\"mo-tv\">" + money(value) + "</span><span class=\"mo-ts\">" + esc(sub) + "</span></button>";
  return tile("income", "gold", "Income", r.i, moCount(r.ins.length, "payment")) + tile("expenses", "blue", "Expenses", r.o, moCount(r.outs.length, "item")) +
    tile("soon", "open", "Still to come", r.s, moCount(new Set(r.dues.map(e => e.x.b.row)).size, "event")) + tile("bank", "", "In the bank", all.bank, bonds);
}
/** The first of the next three months with no event booked (by its date), or nothing. */
function moNoneHtml(D) {
  const now = nowIx(), ev = new Set(D.books.filter(x => live(x.b) && x.f.date).map(x => isoIx(x.f.date)));
  for (let ix = now + 1; ix <= now + 3; ix++) if (!ev.has(ix)) return "<button class=\"mo-gap\" type=\"button\" data-do=\"mo-gap\" data-ix=\"" + ix + "\" data-fid=\"mo-gap\">" + MO_CAL + "<span>Nothing booked in " + MONTHS[ixYm(ix)[1]] + " yet</span>" + MO_CHEV + "</button>";
  return "";
}
/** A kind's line: its name, how many, its total, and a bar against the biggest. */
const moGroupHtml = (g, unit, top, ink) => "<span class=\"mo-gt\"><span><b>" + esc(g.name) + " <small>" + moCount(g.n, unit) + "</small></b><b>" + money(g.v) + "</b></span><span class=\"mo-gb\" aria-hidden=\"true\"><i class=\"" + ink + "\" style=\"width:" + Math.max(2, 100 * g.v / top).toFixed(1) + "%\"></i></span></span>";
/** What a client has paid (solid) and has to go (open), as a bar. */
function moTwoHtml(f, cls) {
  const whole = f.received + f.owing, pc = whole ? 100 * f.received / whole : 0;
  return "<span class=\"mo-two" + cls + "\" aria-hidden=\"true\"><i style=\"width:" + pc.toFixed(1) + "%\"></i>" + (f.owing > 0 ? "<i class=\"to\" style=\"width:" + (100 - pc).toFixed(1) + "%\"></i>" : "") + "</span>";
}
/** Income: where it came from (Kind of event, or How they found us), biggest first; a line opens with each client in it. */
function moGroupsHtml(D) {
  const m = S.mo, r = moIn(D, m.pick, null), G = {};
  r.ins.forEach(e => {
    const b = e.x && e.x.b, g = !b ? "Not filled in" : m.by === "event" ? moKinds(b) : txt(b.source) || "Not filled in", o = G[g] = G[g] || { name: g, n: 0, v: 0, who: {} };
    o.n++; o.v += e.amount; if (b) o.who[b.row] = (o.who[b.row] || 0) + e.amount;
  });
  const gs = Object.values(G).sort((a, b) => (a.name === "Not filled in") - (b.name === "Not filled in") || b.v - a.v), top = Math.max(1, ...gs.map(g => g.v));
  const seg = (v, words) => "<button class=\"wm-seg\" type=\"button\" data-do=\"mo-by\" data-by=\"" + v + "\" data-fid=\"mo-by-" + v + "\" aria-pressed=\"" + (m.by === v) + "\">" + words + "</button>";
  const who = (row, amt) => {
    const x = D.books.find(y => y.b.row === +row), f = x.f;
    const left = f.cancelled ? "Cancelled" : f.owing > 0 ? money(f.owing) + " to go" : "All paid";
    return "<button class=\"mo-who\" type=\"button\" data-do=\"mo-card\" data-row=\"" + row + "\" data-fid=\"mw-" + row + "\" aria-haspopup=\"dialog\"><span class=\"mo-wt\"><span><b>" + esc(x.b.client) + "</b><b>" + money(amt) + "</b></span>" +
      "<span><span>" + esc(moKind(x.b) + (f.date ? " " + moShort(f.date) : "")) + "</span><span>" + esc(left) + "</span></span>" +
      moTwoHtml(f, "") + "</span>" + MO_CHEV + "</button>";
  };
  const rows = gs.map(g => {
    const open = m.group === g.name, ws = Object.keys(g.who).sort((a, b) => { const fa = D.books.find(y => y.b.row === +a).f.date || "9", fb = D.books.find(y => y.b.row === +b).f.date || "9"; return fa < fb ? -1 : fa > fb ? 1 : 0; });
    return "<div class=\"mo-grp\"><button class=\"mo-gh\" type=\"button\" data-do=\"mo-group\" data-g=\"" + esc(g.name) + "\" data-fid=\"mg-" + esc(g.name) + "\" aria-expanded=\"" + open + "\">" +
      moGroupHtml(g, "payment", top, "gold") + MO_CHEV + "</button>" +
      (open ? "<div class=\"mo-ws\">" + ws.map(row => who(row, g.who[row])).join("") + "</div>" : "") + "</div>";
  }).join("");
  return "<section class=\"mo-sec\"><h2>Where it came from</h2><div class=\"wm-track mo-seg\" role=\"group\" aria-label=\"Group by\">" + seg("event", "Kind of event") + seg("from", "How they found us") + "</div>" +
    (rows ? "<div class=\"mo-groups\">" + rows + "</div>" : "<p class=\"mo-none0\">No payments" + (m.pick ? " in " + esc(m.pick.name) : " yet") + ".</p>") + "</section>";
}
const moPaysHtml = D => { const r = moIn(D, S.mo.pick, null); return moListHtml(S.mo.pick ? S.mo.pick.name : "Every payment", r.ins.slice().sort(moNewest).map(moPayRow), "No payments" + (S.mo.pick ? " in " + S.mo.pick.name : " yet") + "."); };
/* the expense types' small pictures (a type the app doesn't know gets a tag) */
const MO_TYPE_ICON = { Equipment: "M4 8h3l1.6-2.5h6.8L17 8h3v11H4zM12 16.5a3 3 0 1 0 0-6a3 3 0 0 0 0 6z", "Running costs": "M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2.5M17 16v2.5",
  Contractor: "M14.5 5.5a4.5 4.5 0 0 0-6 5.6L3.5 16l4 4 5-5a4.5 4.5 0 0 0 5.6-6l-3 3-3-3z", Marketing: "M4 10v4h3l9 4.5V5.5L7 10zM19 9.5v5", Software: "M3.5 5h17v14h-17zM3.5 9h17M9 12.5l-2 2 2 2M15 12.5l2 2-2 2" };
const moTypeIcon = t => "<span class=\"mo-ti\" aria-hidden=\"true\"><svg width=\"21\" height=\"21\" viewBox=\"0 0 24 24\"><path d=\"" + (MO_TYPE_ICON[t] || "M3.5 12.2V4.5h7.7l9.3 9.3-7.7 7.7zM8 7.6a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 0 0 0-2.8z") + "\"/></svg></span>";
function moTypesHtml(D) {
  const r = moIn(D, S.mo.pick, null), T = {};
  r.outs.forEach(e => { const t = moType(e.e), o = T[t] = T[t] || { name: t, n: 0, v: 0 }; o.n++; o.v += e.amount; });
  const ts = Object.values(T).sort((a, b) => b.v - a.v), top = Math.max(1, ...ts.map(t => t.v));
  return "<section class=\"mo-sec\"><h2>Where it went</h2>" + (ts.length ? "<div class=\"mo-groups\">" + ts.map(t => "<button class=\"mo-gh\" type=\"button\" data-do=\"mo-type\" data-t=\"" + esc(t.name) + "\" data-fid=\"mty-" + esc(t.name) + "\">" + moTypeIcon(t.name) + moGroupHtml(t, "item", top, "blue") + MO_CHEV + "</button>").join("") + "</div>"
    : "<p class=\"mo-none0\">Nothing spent" + (S.mo.pick ? " in " + esc(S.mo.pick.name) : " yet") + ".</p>") + "</section>";
}
/** Every expense in what is showing, newest first; a removed one stays in the list, greyed. */
function moCostsHtml(D) {
  const p = S.mo.pick, rows = D.outs.filter(moAt(p)).sort(moNewest).map(moCostRow);
  return moListHtml(p ? p.name : "Every expense", rows, "No expenses" + (p ? " in " + p.name : " yet") + ".");
}
/** A type's page: each thing bought, biggest first, with a bar; a tap opens it in place (receipts.js, xItemHtml). */
function moItemsHtml(D) {
  const m = S.mo, p = m.pick, list = D.outs.filter(moAt(p)).filter(e => moType(e.e) === m.type)
    .sort((a, b) => a.gone - b.gone || b.amount - a.amount || b.row - a.row), big = Math.max(1, ...list.filter(e => !e.gone).map(e => e.amount));
  const row = e => {
    const x = e.e, s = moShop(x.what), open = m.open === x.row && phone(), sub = [s.shop, x.date ? moShort(x.date) : ""].filter(Boolean).join(", ") + (e.gone ? ", removed" : "");
    return "<div class=\"mo-item" + (e.gone ? " gone" : "") + "\"><button class=\"mo-ih\" type=\"button\" data-do=\"mo-item\" data-row=\"" + x.row + "\" data-fid=\"mi-" + x.row + "\"" + (phone() ? " aria-expanded=\"" + open + "\"" : " aria-haspopup=\"dialog\"") + ">" +
      "<span class=\"mo-rc\" aria-hidden=\"true\"><i></i><i></i><i></i><i></i></span><span class=\"mo-gt\"><span><b>" + esc(s.name) + "</b><b>" + money(e.amount) + "</b></span><span class=\"mo-is\">" + esc(sub) + "</span>" +
      (e.gone ? "" : "<span class=\"mo-gb\" aria-hidden=\"true\"><i class=\"blue\" style=\"width:" + (100 * e.amount / big).toFixed(1) + "%\"></i></span>") + "</span></button>" +
      (open ? "<div class=\"mo-iopen\">" + xItemHtml(x) + "</div>" : "") + "</div>";
  };
  return "<section class=\"mo-sec\"><h2>What you bought</h2>" + (list.length ? list.map(row).join("") : "<p class=\"mo-none0\">Nothing bought" + (p ? " in " + esc(p.name) : "") + ".</p>") + "</section>";
}
/** Is this part of a booking's money the one the app calls late ({what, days})? While its deposit is waiting, only the deposit is. */
const moLate = e => e.dep || e.x.f.stage !== "waiting" ? lateOf(e.x.b) : null;
/** Who still owes, in the app's own words: late in red, a deposit whose day has passed in amber. */
function moDueWords(e) {
  const late = moLate(e), h = e.dep && !late && heldOf(e.x.b);
  if (late) return "<span class=\"mo-red\">" + esc(late.what + " " + moCount(late.days, "day") + " late") + "</span>";
  if (h && h.ended) return "<span class=\"mo-amber\">" + esc(h.short) + "</span>";
  return esc(e.what + (e.due ? (e.due < todayIso() ? ", was due " : " due ") + moShort(e.due) : ", no date yet"));
}
/** Still to come: the late ones on top, then those whose day has gone by, then the soonest; those with no date are on their own. */
function moSoonHtml(D) {
  const p = S.mo.pick, r = moIn(D, p, null), today = todayIso(), rank = e => moLate(e) ? 0 : e.due && e.due < today ? 1 : 2;
  const rows = r.dues.slice().sort((a, b) => rank(a) - rank(b) || ((a.due || "9") < (b.due || "9") ? -1 : (a.due || "9") > (b.due || "9") ? 1 : a.x.b.row - b.x.b.row));
  const row = e => moRowHtml("data-do=\"mo-card\" data-row=\"" + e.x.b.row + "\" data-fid=\"ms-" + e.x.b.row + "-" + (e.dep ? "d" : "f") + "\" aria-haspopup=\"dialog\"", moPaid() ? e.due : e.ev, e.x.b.client, moDueWords(e), money(e.amount), "open");
  const dated = rows.filter(e => moDay(e, moPaid())), undated = p ? [] : rows.filter(e => !moDay(e, moPaid()));
  return "<section class=\"mo-sec\"><h2>Who still has to pay</h2>" + (dated.length ? "<div class=\"mo-rows\">" + dated.map(row).join("") + "</div>" : "<p class=\"mo-none0\">Nobody" + (p ? " in " + esc(p.name) : "") + ".</p>") + "</section>" +
    (undated.length ? "<section class=\"mo-sec\"><h2>No date yet</h2><div class=\"mo-rows\">" + undated.map(row).join("") + "</div></section>" : "");
}
/** In the bank: income, plus the bonds held, less expenses, as a picture; then the check against the bank app. */
function moBankHtml(D) {
  const all = moneyAll(D), whole = Math.max(1, all.income + Math.max(0, all.held)), pc = n => (100 * Math.max(0, n) / whole).toFixed(1) + "%";
  const line = (name, amt, cls, left, width) => "<span class=\"mo-bl\"><span><span>" + name + "</span><b>" + amt + "</b></span><span class=\"mo-bt\" aria-hidden=\"true\"><i class=\"" + cls + "\" style=\"left:" + left + ";width:" + width + "\"></i></span></span>";
  return "<section class=\"mo-bank wm-card\"><p class=\"mo-lab0\">Should be in the bank</p><p class=\"mo-num\">" + money(all.bank) + "</p>" +
    line("Income", money(all.income), "gold", "0%", pc(all.income)) +
    "<button class=\"mo-bondb\" type=\"button\" data-do=\"mo-bonds\" data-fid=\"mo-bonds\" aria-haspopup=\"dialog\">" + line("Bonds you’re holding" + MO_CHEV, "+" + money(all.held), "grey", pc(all.income), pc(all.held)) + "</button>" +
    line("Expenses", "-" + money(all.spent), "blue", pc(whole - all.spent), pc(all.spent)) + "</section>" +
    "<p class=\"mo-check\">Check this against your bank app. If they differ, a payment or an expense hasn’t been logged.</p>";
}

/* ---------- the screen ----------
   A phone: the page's title (with Back on the pages behind the front) and its add button, the graph card, then the page. A
   laptop: the title with Log a payment and Add an expense, the four tiles in a row, the graph on the left and a list on the
   right. */
const MO_TITLES = { home: "Money", income: "Income", expenses: "Expenses", soon: "Still to come", bank: "In the bank" };
const MO_BACK = "<svg aria-hidden=\"true\" width=\"12\" height=\"20\" viewBox=\"0 0 12 20\"><path d=\"M10 2L2 10l8 8\"/></svg>";
SCREENS.money = {
  head: "mo-h",
  side: () => "<span class=\"mo-acts\"><button class=\"k k-gold k-sm\" type=\"button\" data-do=\"pay-pick\" data-fid=\"mo-pay\" aria-haspopup=\"dialog\">+ Log a payment</button>" +
    "<button class=\"k k-dark k-sm\" type=\"button\" data-do=\"cost-new\" data-fid=\"mo-cost\" aria-haspopup=\"dialog\">+ Add an expense</button></span>",
  reset() { const keep = { view: S.mo.view, basis: S.mo.basis, by: S.mo.by }; S.mo = Object.assign(moFront(), keep); },
  cls() { const c = moMove ? " pg-" + moMove : ""; moMove = ""; return c; },
  top() {
    if (!phone()) return null;
    const m = S.mo, home = m.at === "home", title = m.at === "type" ? m.type : MO_TITLES[m.at], back = m.trail[m.trail.length - 1];
    const add = home ? ["mo-add", "+ Add"] : m.at === "income" ? ["pay-pick", "+ Payment"] : moOut() ? ["cost-new", "+ Expense"] : null;
    return "<div class=\"head mo-head\">" + barHtml() + "<div class=\"titlerow\">" + (home ? "" : "<button class=\"mo-back\" type=\"button\" data-do=\"mo-back\" data-fid=\"mo-back\" aria-label=\"Back to " +
      esc(back ? (back.at === "type" ? back.type : MO_TITLES[back.at]) : "Money") + "\">" + MO_BACK + "</button>") + "<h1>" + esc(title) + "</h1>" +
      (add ? "<button class=\"k k-gold mo-addb\" type=\"button\" data-do=\"" + add[0] + "\" data-fid=\"mo-addb\" aria-haspopup=\"dialog\">" + add[1] + "</button>" : "") + "</div></div>";
  },
  html: () => "<div id=\"mo\" data-screen=\"money\"></div>",
  fill() { moFill(); }
};
const MO_CARD = "<section class=\"mo-card wm-card\"><div class=\"mo-top\" id=\"mo-top\"></div><div class=\"mo-keys\" id=\"mo-keys\"></div><div class=\"mo-plot\" id=\"mo-plot\"></div><div class=\"mo-ctl\" id=\"mo-ctl\"></div></section>";
function moFill() {
  const host = $("#mo"); if (!host || !S.data) return;
  const D = moData(), lap = !phone(), at = S.mo.at, chart = at !== "bank", shape = (lap ? "L" : "P" + at) + (chart ? "c" : "");
  if (host.dataset.shape !== shape) {
    host.dataset.shape = shape;
    host.innerHTML = "<div id=\"mo-note\"></div>" + (lap ? "<div class=\"mo-tiles\" id=\"mo-tiles\"></div><div class=\"mo-cols\"><div class=\"mo-left\">" + (chart ? MO_CARD : "") + "<div id=\"mo-under\"></div></div><div class=\"mo-right\" id=\"mo-right\"></div></div>"
      : (chart ? MO_CARD : "") + "<div id=\"mo-under\"></div>");
  }
  $("#mo-note").innerHTML = totalsNote(moneyAll(D));
  if (chart) moDrawChart(D);
  if (lap) {
    $("#mo-tiles").innerHTML = moTilesHtml(D);
    $("#mo-under").innerHTML = at === "income" ? moPaysHtml(D) : at === "expenses" ? moCostsHtml(D) : at === "bank" ? moBankHtml(D) : at === "home" ? moNoneHtml(D) : "";
    $("#mo-right").innerHTML = at === "income" ? moGroupsHtml(D) : at === "expenses" ? moTypesHtml(D) : at === "soon" ? moSoonHtml(D) : at === "bank" ? moBondsHtml(D)
      : at === "type" ? "<button class=\"mo-up1\" type=\"button\" data-do=\"mo-tile\" data-to=\"expenses\" data-fid=\"mo-up1\">" + MO_BACK + "Expenses</button><h2 class=\"mo-th\">" + esc(S.mo.type) + "</h2>" + moItemsHtml(D) : moLatestHtml(D);
    return;
  }
  $("#mo-under").innerHTML = at === "home" ? "<div class=\"mo-tiles\">" + moTilesHtml(D) + "</div>" + moNoneHtml(D) + moLatestHtml(D)
    : at === "income" ? moGroupsHtml(D) + moPaysHtml(D) : at === "expenses" ? moTypesHtml(D) + moCostsHtml(D) : at === "type" ? moItemsHtml(D) : at === "soon" ? moSoonHtml(D) : moBankHtml(D);
}
/** To another page. A phone turns to it (Back comes back here, at the same scroll, with the same month picked); a laptop changes
    the tile picked and the right side, in place. */
function moGo(at, extra) {
  const m = S.mo, a = document.activeElement;
  if (!phone()) { Object.assign(m, { at, group: "", all: false, open: 0 }, extra || {}); keepFocus(moFill); return; }
  m.trail.push({ at: m.at, type: m.type, pick: m.pick, zoom: m.zoom, off: m.off, focus: m.focus, group: m.group, all: m.all, open: m.open, y: pageY(), fid: a && a.dataset ? a.dataset.fid || "" : "" });
  Object.assign(m, { at, group: "", all: false, open: 0 }, extra || {});
  moMove = "fwd"; go("money");
  focusQuietly($("[data-fid=mo-back]"));
}
function moBack() {
  const m = S.mo, t = m.trail.pop(); if (!t) return;
  const y = t.y, fid = t.fid; delete t.y; delete t.fid;
  Object.assign(m, t); moMove = "back"; go("money"); scrollTo(0, y);
  const el = fid && $("[data-fid=\"" + fid + "\"]"); focusQuietly(el || $("#view h1"));
}
/** The bars as months, or another zoom. With a month picked, plus zooms in on it. */
function moZoomTo(z) {
  const m = S.mo, p = m.pick, now = nowIx(), i = p ? (p.year ? (p.year === ixYm(now)[0] ? now : p.year * 12) : p.ix) : moZoom() === 0 ? (m.focus == null ? now : m.focus) : null;
  m.zoom = z;
  if (!(p && !p.year && p.ix === p.end && (z === 1 || z === 2))) m.pick = null;      /* a month picked stays picked at 7 months and a year */
  if (z === 0) m.focus = i == null ? now : i;
  else if (z < 3 && i != null) m.off = i - 2;
  keepFocus(moFill);
}
function moPickBar(key) {
  const m = S.mo, b = moG && moG.B.find(x => x.key === key); if (!b) return;
  m.pick = m.pick && m.pick.key === key ? null : { key, from: b.from, to: b.to, name: b.name, ix: b.ix, end: b.end };
  m.all = false; m.group = "";
  keepFocus(moFill);
}

/* ---------- a slide, a pinch, and the arrow keys ----------
   One finger sideways moves through the months (a column at a time); up or down scrolls the page as always (touch-action:
   pan-y). Two fingers apart zoom in, together zoom out. A slide or a pinch is never a tap. */
const moT = { at: new Map(), x0: 0, first: 0, gap0: 0, moved: false };
const moGap = () => { const f = [...moT.at.values()]; return f.length < 2 ? 0 : Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]); };
document.addEventListener("pointerdown", e => {
  if (!e.target.closest || !e.target.closest("#mo-plot")) return;
  if (!moT.at.size) moT.moved = false;
  moT.at.set(e.pointerId, [e.clientX, e.clientY]); moT.x0 = e.clientX; moT.first = moG ? moG.first : 0;
  if (moT.at.size === 2) moT.gap0 = moGap();
});
document.addEventListener("pointermove", e => {
  if (!moT.at.has(e.pointerId) || !moG) return;
  moT.at.set(e.pointerId, [e.clientX, e.clientY]);
  if (moT.at.size === 2) {
    moT.moved = true;
    const g = moGap() / (moT.gap0 || 1), z = moZoom();
    if (g > 1.35 && z > 0) { moT.gap0 = moGap(); moZoomTo(z - 1); } else if (g < .74 && z < moMax()) { moT.gap0 = moGap(); moZoomTo(z + 1); }
    return;
  }
  const plot = $("#mo-plot"); if (!plot || !moG.months) return;
  if (Math.abs(e.clientX - moT.x0) > 12) moT.moved = true;
  const cw = plot.clientWidth / moG.B.length, to = moT.first + Math.round((moT.x0 - e.clientX) / cw);
  if (to !== moG.first) {
    S.mo.off = to; const had = !!S.mo.pick; S.mo.pick = null;
    moDrag = true; if (had) keepFocus(moFill); else moDrawChart(moData()); moDrag = false;
  }
});
["pointerup", "pointercancel"].forEach(t => document.addEventListener(t, e => moT.at.delete(e.pointerId)));
document.addEventListener("keydown", e => {
  const bar = e.target.closest && e.target.closest("#mo-plot .mo-bar"); if (!bar || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || !moG) return;
  e.preventDefault();
  const by = e.key === "ArrowLeft" ? -1 : 1, bars = $$("#mo-plot .mo-bar"), i = bars.indexOf(bar), picked = !!S.mo.pick && !S.mo.pick.year;
  let to = bars[i + by];
  if (!to && moG.months) { S.mo.off = moG.first + by; moDrag = true; moDrawChart(moData()); moDrag = false; const now = $$("#mo-plot .mo-bar"); to = now[by < 0 ? 0 : now.length - 1]; if (to && to.dataset.k === bar.dataset.k) to = null; }
  if (!to) return;
  if (picked) { moPickBar(to.dataset.k); to = $("[data-fid=\"mb-" + to.dataset.k + "\"]"); }
  if (to) to.focus();
});

/* ---------- the sheets: a client's card, + Add, Day paid or By event, a year, the bonds ---------- */
let moCardRow = 0;
/** A client's card: what they have paid and what is to go, each payment with its day and each one to come with its due day,
    the bond on its own line (outside the totals), then Log a payment (the next amount) and Open booking. */
function openMoCard(row) {
  const D = moData(), x = D.books.find(y => y.b.row === row); if (!x) { hide(); return; }
  moCardRow = row;
  const f = x.f, b = x.b, pays = D.ins.filter(e => e.x === x).sort((a, c) => -moNewest(a, c)), dues = D.dues.filter(e => e.x === x);
  const step = (cls, name, when, amt) => "<li><i class=\"mo-dot " + cls + "\" aria-hidden=\"true\"></i><span><b>" + esc(name) + "</b><span>" + when + "</span></span><b>" + amt + "</b></li>";
  const dueWhen = e => { const h = e.dep && heldOf(b), late = moLate(e); if (late) return "<span class=\"mo-red\">" + esc(moCount(late.days, "day") + " late, due " + moLong(late.what === "Deposit" ? f.next.due : e.due)) + "</span>";
    if (h && h.ended) return "<span class=\"mo-amber\">" + esc("Overdue since " + moLong(h.day)) + "</span>"; return esc(e.due ? (e.due < todayIso() ? "Was due " : "Due ") + moLong(e.due) : "No date yet"); };
  const bond = f.bond === "none" || f.bond === "due" && (f.past || f.cancelled) ? "" : step("grey", "Bond", esc(bondState(f)[1]), money(f.bond === "held" ? f.bondHeld : num(f.bondAmount)));
  const left = f.cancelled ? "Cancelled, owes nothing" : f.free ? "Free event" : f.owing > 0 ? money(f.owing) + " to go" : "All paid";
  show("mocard", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">" + esc(b.client) + "</h2><p class=\"sub\">" + esc(moKind(b) + ", " + (f.date ? moLong(f.date) : "no date yet")) + "</p>" +
    moTwoHtml(f, " big") +
    "<p class=\"mo-paid\"><span>" + money(f.received) + " paid</span><span>" + esc(left) + "</span></p>" +
    "<ul class=\"mo-steps\">" + pays.map(e => step("gold", e.what, esc("Paid " + moLong(e.day)), money(e.amount))).join("") + dues.map(e => step("open", e.what, dueWhen(e), money(e.amount))).join("") + bond + "</ul>" +
    "<div class=\"mo-cb\"><button class=\"k k-gold\" type=\"button\" data-do=\"mo-log\" data-row=\"" + row + "\" data-fid=\"mo-log\" aria-haspopup=\"dialog\">Log a payment</button>" +
    "<button class=\"k k-dark\" type=\"button\" data-do=\"mo-book\" data-row=\"" + row + "\" data-fid=\"mo-book\" aria-haspopup=\"dialog\">Open booking</button></div>");
  dlg.setAttribute("aria-label", b.client + ", money");
}
SHEETS.mocard = { sync() { if ((S.data.bookings || []).some(b => b.row === moCardRow)) keepFocus(() => openMoCard(moCardRow)); else hide(); } };
const MO_ADD_ICONS = { pay: "M12 4v13M6.5 11.5L12 17l5.5-5.5M5 20.5h14", cost: "M12 17V4M6.5 9.5L12 4l5.5 5.5M5 20.5h14", bond: "M9 8L4.5 12.5 9 17M4.5 12.5H15a4.5 4.5 0 0 0 0-9h-2" };
function openMoAdd() {
  const D = moData(), today = todayIso(), back = D.books.filter(x => live(x.b) && x.f.bond === "held" && x.f.date && x.f.date < today), owed = back.reduce((s, x) => s + x.f.bondHeld, 0);
  const row = (to, icon, name, sub) => "<button class=\"mo-choice\" type=\"button\" data-do=\"" + to + "\" data-fid=\"ma-" + to + "\" aria-haspopup=\"dialog\"><span class=\"mo-ci " + icon + "\" aria-hidden=\"true\"><svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\"><path d=\"" + MO_ADD_ICONS[icon] + "\"/></svg></span>" +
    "<span class=\"mo-ct\"><b>" + name + "</b><span>" + esc(sub) + "</span></span>" + MO_CHEV + "</button>";
  show("moadd", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Add to Money</h2><div class=\"mo-choices\">" + row("pay-pick", "pay", "Log a payment", "Deposit, final payment or bond") + row("cost-new", "cost", "Add an expense", "Snap the receipt or type it in") +
    row("mo-bonds", "bond", "Give a bond back", back.length ? moCount(back.length, "bond") + " to give back, " + money(owed) : "None to give back now") + "</div>");
  dlg.setAttribute("aria-label", "Add to Money");
}
function openMoBasis() {
  const opt = (v, name, sub) => "<button class=\"mo-opt\" type=\"button\" data-do=\"mo-basis\" data-b=\"" + v + "\" data-fid=\"mb-" + v + "\" aria-pressed=\"" + (S.mo.basis === v) + "\"><b>" + name + "</b><span>" + sub + "</span></button>";
  show("mobasis", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Which month does money count in?</h2><div class=\"mo-opts\">" + opt("paid", "Day paid", "Counts in the month the money moves. Matches your bank.") +
    opt("event", "By event", "Counts in the month of the event. Shows what each month’s events are worth.") + "</div>");
  dlg.setAttribute("aria-label", "Which month does money count in?");
}
/** All time, then each year with money in, out or to come. A year picked works like a month picked. */
function openMoYears() {
  const D = moData(), paid = moPaid(), ys = new Set(), now = S.mo.pick && S.mo.pick.year;
  D.ins.concat(D.outs.filter(e => !e.gone), D.dues).forEach(e => { const d = moDay(e, paid); if (d) ys.add(+d.slice(0, 4)); });
  const opt = (y, name) => "<button class=\"mo-opt one\" type=\"button\" data-do=\"mo-year\" data-y=\"" + y + "\" data-fid=\"my-" + (y || "all") + "\" aria-pressed=\"" + ((now || 0) === y) + "\"><b>" + name + "</b></button>";
  show("moyear", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Which year?</h2><div class=\"mo-opts\">" + opt(0, "All time") + [...ys].sort().map(y => opt(y, String(y))).join("") + "</div>");
  dlg.setAttribute("aria-label", "Which year?");
}
/* ---------- who still owes (version 29's To chase; since version 64 only "Which client?" uses it) ----------
   The bookings waiting on deposit, or still owing. Late ones first, then by what is due soonest: the next payment's due date,
   or for a deposit with no due date its event date. */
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
/** Log a payment: who to log it for. Those who still owe first (late first, then soonest due), then the other clients who are not done or cancelled. */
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
const byDate = (a, b) => (a.f.date || "9") < (b.f.date || "9") ? -1 : (a.f.date || "9") > (b.f.date || "9") ? 1 : a.b.row - b.b.row;
/* ---------- bonds, held apart (version 29; version 70: In the bank's Bonds) ---------- */
function bondState(f) {
  if (f.bond === "back") return ["back", "Given back"];
  if (f.bond === "held") return ["held", "Holding " + money(f.bondHeld) + (f.date ? ". Give back after " + fmt(f.date) : "")];
  return ["due", "Not in yet"];                                  /* version 69: the bond is optional, so it is never due or late */
}
/** The bonds' summary, leaving out any part that is nothing: "Holding $X · 1 to give back · 5 not in yet". Version 69: a bond not
    in is never late. */
function bondSummary(M, list) {
  const today = todayIso(), giveBack = list.filter(x => x.f.bond === "held" && x.f.date && x.f.date < today).length;
  const waiting = list.filter(x => x.f.bond === "due").length;
  const parts = [M.all.held > 0 ? esc("Holding " + money(M.all.held)) : "", giveBack ? giveBack + " to give back" : "", waiting ? waiting + " not in yet" : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "None held, none to come";
}
/** The bonds: today's list and words (version 29), each row to that client's Money sheet. On a laptop, In the bank's right side. */
function moBondsHtml(D) {
  const all = moneyAll(D), list = D.books.filter(x => live(x.b) && x.f.bond !== "none" && !(x.f.bond === "due" && x.f.past)).sort(byDate);      /* version 69: a bond never paid drops off once the event has been */
  return "<div class=\"mo-bonds\"><h2 class=\"mo-th\">Bonds</h2><p class=\"mo-bsum\">" + bondSummary({ all }, list) + "</p><p class=\"mq-bnote\">Not your money, so never counted as income. Holding " + money(all.held) + " now.</p>" +
    list.map(x => { const st = bondState(x.f); return "<button class=\"brow\" type=\"button\" data-do=\"client\" data-row=\"" + x.b.row + "\" data-fid=\"br-" + x.b.row + "\" aria-haspopup=\"dialog\"><i class=\"" + st[0] + "\" aria-hidden=\"true\"></i><span class=\"t\"><span>" + esc(x.b.client) + "</span><span class=\"" + st[0] + "\">" + esc(st[1]) + "</span></span><span class=\"inv\">" + esc(x.b.invoice) + "</span></button>"; }).join("") +
    (list.length ? "" : "<p class=\"mo-none0\">No bonds held or to come.</p>") + "</div>";
}
function openBonds() { show("bonds", moBondsHtml(moData()).replace("<h2 class=\"mo-th\">Bonds</h2>", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight\">Bonds</h2>")); dlg.setAttribute("aria-label", "Bonds"); }
SHEETS.bonds = { sync() { keepFocus(openBonds); } };

/** Marks rows of Payments or Expenses removed (an expense's Remove, once it is confirmed). done = the message once it is saved. */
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
    /* an edit goes back to the expense: on a laptop its details sheet, which shows the change at once; on a phone (version 70)
       its place on its type's page, open, which shows it as soon as it is saved */
    const lap = !phone(), saying = c.photo ? "Saving, with the new receipt…" : "Saving…";
    if (lap) openExpense(row, saying); else { hide(); toast(saying); }
    const res = await save("saveExpense", out, change);
    if (res) {
      const said = res.again ? "That change was already saved." : "Saved." + (res.note ? " " + res.note : "");
      if (sheetKind === "expense" && xFor === row) openExpense(row, said); else toast(said);
    } else {
      const why_ = (sheetKind === "expense" && $("#err", dlg) && $("#err", dlg).textContent) || $("#toast").textContent;
      if (!dlg.open || sheetKind === "expense") { openCost(kept, why_); if (lap) sheetReturn = () => openExpense(row); }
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
  "mo-bar": el => { if (moT.moved) { moT.moved = false; return; } moPickBar(el.dataset.k); },
  "mo-unpick": () => { S.mo.pick = null; S.mo.all = false; keepFocus(moFill); focusQuietly($("[data-fid=mo-basis]") || $("[data-fid=mo-years]")); },
  "mo-door": el => {
    const to = el.dataset.to, p = S.mo.pick; if (!p) return;
    if (to === "cal") { S.ym = ixYm(p.ix); S.wst = null; S.backTo = null; go("clients"); return; }      /* Events: the Calendar on that month */
    moGo(to, {});
  },
  "mo-zoom": el => { if (el.getAttribute("aria-disabled") === "true") return; const z = S.mo.pick && S.mo.pick.year ? 2 : moZoom(); moZoomTo(Math.max(0, Math.min(moMax(), z + +el.dataset.by))); },
  "mo-far": () => moZoomTo(3),
  "mo-view": el => { S.mo.view = el.dataset.v; if (moLine() && S.mo.pick && S.mo.pick.year) S.mo.pick = null; keepFocus(moFill); },
  "mo-basis-open": () => openMoBasis(),
  "mo-basis": el => { S.mo.basis = el.dataset.b; S.mo.pick = null; hide(); keepFocus(moFill); },
  "mo-years": () => openMoYears(),
  "mo-year": el => {
    const y = +el.dataset.y; hide();
    S.mo.pick = y ? { key: "y" + y, year: y, from: y + "-01-01", to: y + "-12-31", name: String(y), ix: y * 12, end: y * 12 + 11 } : null; S.mo.all = false;
    keepFocus(moFill);
  },
  "mo-tile": el => {
    const to = el.dataset.to, m = S.mo, future = m.pick && m.pick.from > todayIso();
    const extra = to === "bank" || (to === "expenses" && future) ? { pick: null } : {};
    if (!phone() && (m.at === to || (to === "expenses" && m.at === "type" && el.closest(".mo-tiles")))) { moGo("home", {}); return; }      /* the same tile again: the front */
    moGo(to, extra);
  },
  "mo-gap": el => { const ix = +el.dataset.ix; Object.assign(S.mo, { zoom: phone() ? 1 : 2, off: null, view: "bars", pick: { key: "m" + ix, from: ixIso(ix), to: ixLast(ix), name: MONTHS[ixYm(ix)[1]] + " " + ixYm(ix)[0], ix, end: ix } }); keepFocus(moFill); scrollTo({ top: 0, behavior: lessMotion() ? "auto" : "smooth" }); },
  "mo-card": el => openMoCard(+el.dataset.row),
  "mo-log": el => { const row = +el.dataset.row, b = (S.data.bookings || []).find(x => x.row === row), f = b && moneyOf(b); openPayment(row, f && f.next ? f.next.amount || f.owing : null); },
  "mo-book": el => openClient(+el.dataset.row),
  "mo-by": el => { S.mo.by = el.dataset.by; S.mo.group = ""; keepFocus(moFill); },
  "mo-group": el => { S.mo.group = S.mo.group === el.dataset.g ? "" : el.dataset.g; keepFocus(moFill); },
  "mo-all": () => { S.mo.all = true; keepFocus(moFill); },
  "mo-type": el => moGo("type", { type: el.dataset.t }),
  "mo-x": el => {
    const x = expenseAt(+el.dataset.row); if (!x) return;
    if (!phone()) { openExpense(x.row); return; }
    moGo("type", { type: moType(x), open: x.row });
    const it = $("[data-fid=\"mi-" + x.row + "\"]"); if (it) { it.scrollIntoView({ block: "start" }); focusQuietly(it); }
  },
  "mo-item": el => {
    const row = +el.dataset.row; if (!phone()) { openExpense(row); return; }
    S.mo.open = S.mo.open === row ? 0 : row; xAsk = 0; keepFocus(moFill);
  },
  "mo-back": () => moBack(),
  "mo-add": () => openMoAdd(),
  "mo-bonds": () => openBonds(),
  "pay-pick": () => openPayPick(),
  "pay-for": el => { const row = +el.dataset.row, x = chaseList().find(c => c.b.row === row); openPayment(row, x ? chaseWhat(x).amount : null); },
  "cost-new": () => openCost(),
  "cost-pick": el => {
    const group = el.dataset.group, value = el.dataset.value;
    cost[group] = value;
    if (group === "usual") { const u = USUAL.find(x => x[0] === value); cost.type = u[1]; cost.what = u[0]; cost.auto.what = false; $("#c-what").value = u[0]; nameChanged(); $("#c-amount").focus(); }
    $$(".chip", dlg).forEach(c => c.setAttribute("aria-pressed", cost[c.dataset.group] === c.dataset.value));
  }
});
