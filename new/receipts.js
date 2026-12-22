"use strict";
/* wmhb app, version 47: receipts. The receipt step on the add-an-expense sheet (money.js openCost): a photo, made small on the
   phone, read by Google through the script, and the boxes filled in for Aadil to check; the receipt's lines (items); the name it
   gets in Drive; and the details sheet each expense in Money > Expenses > Show all opens. Nothing is saved until Save expense. */

/* ---------- the receipt's name in Drive, and its tax year (the same rules as Code.gs: receiptName_, taxYear_) ---------- */
function receiptName(day, what, amount, ending) {
  const price = "$" + (Math.round(Number(amount) * 100) / 100).toFixed(2), end = ending || ".jpg";
  const room = 80 - String(day).length - price.length - end.length - 2;
  const clean = text => String(text || "").replace(/[\u0000-\u001f]+/g, " ").replace(/[\\/|]+/g, " ").replace(/[*?"<>]+/g, "").replace(/\s+/g, " ").trim();
  const fit = (text, most) => {
    if (text.length <= most) return text;
    const cut = text.slice(0, most + 1), at = cut.lastIndexOf(" ");
    return (at >= most / 2 ? cut.slice(0, at) : text.slice(0, most)).replace(/[\s,;:(&+-]+$/, "");
  };
  const words = clean(what).replace(/^[=+@\s-]+/, ""), shop = /^([^:]{1,40}):\s*(.+)$/.exec(words);
  let name;
  if (shop) {
    const head = fit(shop[1].trim(), room), left = room - head.length - 3;
    const rest = left >= 6 ? fit(shop[2].replace(/:/g, " ").replace(/\s+/g, " ").trim(), left) : "";
    name = rest ? head + " (" + rest + ")" : head;
  } else name = fit(words.replace(/:/g, " ").replace(/\s+/g, " "), room);
  return day + " " + (name || "Expense") + " " + price + end;
}
const taxYearOf = day => { const y = +String(day).slice(0, 4), m = +String(day).slice(5, 7), from = m >= 4 ? y : y - 1; return from + "-" + String(from + 1).slice(-2) + " tax year"; };
const receiptPlace = day => "08 Receipts › " + taxYearOf(day || todayIso());
const cents = n => (n < 0 ? "-$" : "$") + Math.abs(num(n)).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const longDay = iso => { if (!iso) return "No date"; const p = dParts(iso); return p.wd + " " + p.d + " " + p.mo + " " + p.y; };
const onceId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);      /* one save, sent again after a failure: the script makes it once */

/* ---------- reading a receipt's text ----------
   Google gives back the receipt's words as lines, the price sometimes on the same line as its item and sometimes on the next.
   From them: the shop, the total, the date and the item lines with their prices, each only when it is clear. */
const SHOPS = [["Bunnings", /bunnings/i], ["Mitre 10", /mitre\s*10/i], ["PlaceMakers", /place\s*makers/i], ["The Warehouse", /the\s+warehouse(?!\s+stationery)/i],
  ["Warehouse Stationery", /warehouse\s+stationery/i], ["Noel Leeming", /noel\s+leeming/i], ["JB Hi-Fi", /jb\s*hi[\s-]*fi/i], ["PB Tech", /pb\s*tech/i], ["Jaycar", /jaycar/i],
  ["Kmart", /k\s*mart/i], ["Briscoes", /briscoes/i], ["Spotlight", /spotlight/i], ["Repco", /repco/i], ["Supercheap Auto", /supercheap/i], ["Officeworks", /officeworks/i],
  ["Woolworths", /woolworths|countdown/i], ["New World", /new\s+world/i], ["Pak'nSave", /pak\s*'?\s*n\s*save/i], ["Z Energy", /\bz\s+energy\b/i], ["BP", /\bbp\b/i],
  ["Mobil", /\bmobil\b/i], ["Caltex", /caltex/i], ["Gull", /\bgull\b/i], ["Torpedo7", /torpedo\s*7/i], ["Harvey Norman", /harvey\s+norman/i], ["Animates", /animates/i]];
const NOT_ITEM = /\b(sub\s*-?total|total|gst|tax|vat|incl|excl|change|cash|eftpos|visa|master\s*card|amex|card|credit|debit|paid|payment|tendered|balance|rounding|round|savings?|you saved|discount|member|points|approved|auth|ref|terminal|acct|account|purchase|tip|surcharge|refund|due|amount|items?\s+sold|qty|number of items)\b/i;
const HEADER = /\b(tax\s+invoice|invoice|receipt|gst\s*(no|number|reg)|welcome|thank|store|branch|phone|ph\b|tel\b|fax|www\.|http|\.co\.nz|\.com|abn|customer|copy|cashier|operator|served|reg\b|trans|date|time)\b/i;
const MONTH_WORDS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
/** The last money amount in a line ("$14.98", "14.98", "1,250.00"), or null. A minus or CR makes it negative. */
function moneyIn(line) {
  const all = [...String(line).matchAll(/(-\s*)?\$?\s?(\d{1,3}(?:,\d{3})+|\d+)[.,](\d{2})(?![\d%])(\s*(?:-|CR\b))?/gi)];
  if (!all.length) return null;
  const m = all[all.length - 1], n = Number(m[2].replace(/,/g, "") + "." + m[3]);
  return { amount: m[1] || m[4] ? -n : n, at: m.index };
}
const priceOnly = line => /^[-\s$]*(\d{1,3}(?:,\d{3})+|\d+)[.,]\d{2}\s*(?:-|CR|[A-Z*#^]{1,2})?\s*$/i.test(line);
const lettersIn = line => (String(line).match(/[A-Za-z]/g) || []).length;
/** ALL CAPS words in sentence case ("DRILL BIT HSS 8MM" → "Drill bit hss 8MM"); words with digits keep their case. */
function niceWords(text) {
  const t = String(text).replace(/\s+/g, " ").trim();
  if (t !== t.toUpperCase() || !/[A-Z]{2}/.test(t)) return t;
  const out = t.split(" ").map(w => /\d/.test(w) ? w : w.toLowerCase()).join(" ");
  return out.charAt(0).toUpperCase() + out.slice(1);
}
/** An item's words, tidied: no stock codes, quantities or prices; at most 60 characters. */
function itemWords(label) {
  let t = String(label).replace(/\s+(\d+\s*)?@\s*\$?\d+[.,]\d{2}.*$/, "").replace(/\b\d+\s*[x@]\s*\$?\d+[.,]\d{2}\b/gi, "").replace(/\bqty\s*\d+\b/gi, "")
    .replace(/^\s*\d{5,}\s+/, "").replace(/\s+\d{5,}\s*$/, "").replace(/^\s*\d{1,2}\s*x\s+/i, "").replace(/\s+x\s*\d{1,2}\s*$/i, "").replace(/[$*#]+/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/[\s.,:;-]+$/, "");
  return niceWords(t).slice(0, 60);
}
/** A date in the text: day first, as NZ receipts write it; never in the future; the first that is a real day. */
function receiptDay(text, today) {
  const pick = [], real = (y, m, d) => { if (y < 100) y += 2000; const iso = isoOf(y, m, d), back = new Date(Date.UTC(y, m, d)); return back.getUTCMonth() === m && back.getUTCDate() === d && y >= 2000 && iso <= addDays(today, 1) ? iso : null; };
  for (const m of text.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) pick.push([m.index, real(+m[1], +m[2] - 1, +m[3])]);
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) pick.push([m.index, real(+m[3], +m[2] - 1, +m[1])]);
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?[\s,-]+(\d{4}|\d{2})\b/gi)) pick.push([m.index, real(+m[3], MONTH_WORDS[m[2].toLowerCase()], +m[1])]);
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi)) pick.push([m.index, real(+m[3], MONTH_WORDS[m[1].toLowerCase()], +m[2])]);
  const found = pick.filter(p => p[1]).sort((a, b) => a[0] - b[0]);
  return found.length ? found[0][1] : "";
}
/**
 * What a receipt's text says: {shop, what, total, date, items: [{what, amount}], read: true when it looks like a receipt}.
 * What is the shop, then its first two items ("Bunnings: M6 tnut zinc 20PK, Drill bit hss 8MM").
 */
function readReceiptText(text, today) {
  const lines = String(text || "").split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const pairs = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], own = moneyIn(line);
    if (own && lettersIn(line.slice(0, own.at)) >= 2) pairs.push({ i, label: line.slice(0, own.at).trim(), amount: own.amount });
    else if (lettersIn(line) >= 2 && i + 1 < lines.length && priceOnly(lines[i + 1])) { pairs.push({ i, label: line, amount: moneyIn(lines[i + 1]).amount }); i++; }
  }
  const totals = pairs.filter(p => /\b(grand\s+)?total\b|amount\s+due|balance\s+due|to\s+pay/i.test(p.label) && !/sub\s*-?\s*total|gst|tax|incl|excl|sav|discount|items?\b|qty/i.test(p.label) && p.amount > 0);
  const tenders = pairs.filter(p => /\b(eftpos|visa|master\s*card|amex|credit|debit|card|cash|paid)\b/i.test(p.label) && !/change|refund/i.test(p.label) && p.amount > 0);
  const totalAt = totals.length ? totals.reduce((a, b) => b.amount > a.amount ? b : a) : tenders.length ? tenders.reduce((a, b) => b.amount > a.amount ? b : a) : null;
  const end = totals.length ? Math.min(...totals.map(p => p.i)) : tenders.length ? Math.min(...tenders.map(p => p.i)) : lines.length;
  const items = pairs.filter(p => p.i < end && p.amount > 0 && !NOT_ITEM.test(p.label) && lettersIn(p.label) >= 2).map(p => ({ what: itemWords(p.label), amount: p.amount })).filter(x => lettersIn(x.what) >= 2).slice(0, 30);
  let total = totalAt ? totalAt.amount : null;
  if (total == null && items.length >= 2) total = Math.round(items.reduce((s, x) => s + x.amount, 0) * 100) / 100;
  const head = lines.slice(0, 8).join("\n"), known = SHOPS.find(s => s[1].test(head)) || SHOPS.find(s => s[1].test(lines.join("\n")));
  const first = lines.slice(0, 6).find(l => lettersIn(l) >= 3 && !HEADER.test(l) && !moneyIn(l) && !/\d{3,}/.test(l));
  const shop = known ? known[0] : first ? niceWords(first).split(" ").map(w => /\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ").slice(0, 40) : "";      /* a shop's name in title case */
  const read = total != null || items.length > 0;
  const short = w => w.length <= 28 ? w : w.slice(0, 29).replace(/\s+\S*$/, "");
  const what = !read ? "" : shop && items.length ? shop + ": " + items.slice(0, 2).map(x => short(x.what)).join(", ") : shop || items.slice(0, 2).map(x => short(x.what)).join(", ");
  return { shop: read ? shop : "", what, total, date: read ? receiptDay(lines.join("\n"), today || todayIso()) : "", items: read ? items : [], read };
}
/** The one line said once a receipt has been read: what was filled in, or why nothing was. */
function readWords(got, where) {
  if (where === "off") return "Reading receipts isn’t switched on in the script yet, so type the details in.";
  if (where === "failed") return "Couldn’t read the receipt just now, so type the details in.";
  if (!got || !got.read) return "Couldn’t find a receipt in that photo, so type the details in.";
  const parts = [got.shop ? "the shop" : "", got.total != null ? "the total" : "", got.date ? "the date" : "", got.items.length ? got.items.length + " item" + (got.items.length === 1 ? "" : "s") : ""].filter(Boolean);
  return "Read " + (parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0]) + " from the receipt. Check them before you save.";
}

/* ---------- the receipt step on the add-an-expense sheet ---------- */
const CAMERA = "<svg class=\"rc-cam\" width=\"34\" height=\"34\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 7.5h3l1.6-2.3h6.8L17 7.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1z\"/><circle cx=\"12\" cy=\"12.8\" r=\"3.6\"/></svg>";
const PAPER = "<svg class=\"rc-paper\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 2.8h12v18.4l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z\"/><path d=\"M9 7.5h6M9 11h6M9 14.5h4\"/></svg>";
const photoInput = id => "<input class=\"sr\" type=\"file\" id=\"" + id + "\" accept=\"image/*\">";
/** The Receipt block: one big button for a photo; once there is one, its preview, "✓ Receipt added", its Drive name and Retake. */
function receiptBlock() {
  const c = cost, said = c.reading ? "<p class=\"rc-said\" id=\"c-read\" role=\"status\"><span class=\"rc-spin\" aria-hidden=\"true\"></span>Reading the receipt…</p>"
    : "<p class=\"rc-said\" id=\"c-read\" role=\"status\">" + esc(c.readSaid || "") + "</p>";
  if (c.photoBusy) return "<div class=\"rc wm-card\"><span class=\"rc-thumb rc-blank\" aria-hidden=\"true\"></span><span class=\"rc-t\"><b>Getting the photo ready…</b></span></div>" + said;
  if (!c.photo && !c.receipt) {
    return "<label class=\"rc rc-take wm-card\" for=\"c-photo\">" + CAMERA + "<span class=\"rc-t\"><b>Take a photo of the receipt</b><span>or pick one from your photos</span></span>" + photoInput("c-photo") + "</label>" + said;
  }
  const name = costName(), thumb = c.photo ? "<img class=\"rc-thumb\" src=\"" + c.photo.preview + "\" alt=\"The receipt photo\">" : "<span class=\"rc-thumb rc-blank\" aria-hidden=\"true\">" + PAPER + "</span>";
  const where = c.photo ? (name ? "<span>Saves to Drive as</span><b class=\"rc-name\" id=\"c-name\">" + esc(name) + "</b>" : "<span id=\"c-name\">Named in Drive by the date, what it was and the amount</span>")
    : "<span>In Drive, in " + esc(receiptPlace(c.date)) + "</span>" + (name ? "<b class=\"rc-name\" id=\"c-name\">" + esc(name) + "</b>" : "");
  return "<div class=\"rc rc-has wm-card\">" + thumb + "<span class=\"rc-t\"><b class=\"rc-ok\">✓ Receipt added</b>" + where +
    "<label class=\"btn rc-again\" for=\"c-photo\">Retake" + photoInput("c-photo") + "</label></span></div>" + said;
}
/** The name the receipt will have in Drive, from the boxes; "" until what and the amount are filled in. */
function costName() {
  const what = txt(cost.what), amount = num(cost.amount);
  return what && amount > 0 ? receiptName(cost.date || todayIso(), what, amount, cost.photo || !cost.ending ? ".jpg" : cost.ending) : "";
}
function drawReceipt() { const box = $("#c-receipt", dlg); if (box && sheetKind === "cost") box.innerHTML = receiptBlock(); }
function nameChanged() { const el = $("#c-name", dlg); if (!el || sheetKind !== "cost") return; const name = costName(); if (!name || el.tagName !== "B") drawReceipt(); else el.textContent = name; }

/* the receipt's lines: each its words and price, editable and removable, and "Add an item" */
function itemsBlock() {
  const list = cost.items;
  return (list.length ? "<div class=\"rc-items\">" + list.map((x, i) => "<div class=\"rc-item\"><label class=\"sr\" for=\"c-iw" + i + "\">Item " + (i + 1) + "</label><input class=\"inp wm-card\" id=\"c-iw" + i + "\" data-item=\"" + i + "\" data-part=\"what\" type=\"text\" autocomplete=\"off\" value=\"" + esc(x.what) + "\" placeholder=\"What\">" +
    "<label class=\"sr\" for=\"c-ia" + i + "\">Price of item " + (i + 1) + " ($)</label><input class=\"inp wm-card rc-ip\" id=\"c-ia" + i + "\" data-item=\"" + i + "\" data-part=\"amount\" type=\"number\" inputmode=\"decimal\" min=\"0\" step=\"any\" value=\"" + esc(x.amount == null ? "" : x.amount) + "\" placeholder=\"$\">" +
    "<button class=\"rc-x\" type=\"button\" data-do=\"item-x\" data-item=\"" + i + "\" aria-label=\"Remove item " + (i + 1) + (txt(x.what) ? ", " + esc(txt(x.what)) : "") + "\">×</button></div>").join("") + "</div>" : "") +
    "<button class=\"linkbtn rc-add\" type=\"button\" data-do=\"item-add\" data-fid=\"item-add\">Add an item</button>";
}
function drawItems(focusAt) {
  const box = $("#c-items", dlg); if (!box || sheetKind !== "cost") return;
  box.innerHTML = itemsBlock();
  const go = focusAt == null ? null : $("#c-iw" + focusAt, dlg) || $("[data-do=item-add]", dlg);
  if (go) go.focus();
}
/** The boxes' values into cost, before anything is drawn again. */
function costRead() {
  if (sheetKind !== "cost" || !cost) return;
  const v = id => { const el = $("#" + id, dlg); return el ? el.value : null; };
  if (v("c-what") != null) cost.what = v("c-what");
  if (v("c-amount") != null) cost.amount = v("c-amount");
  if (v("c-date") != null) cost.date = v("c-date");
}

/** A photo chosen: made small (about 1600 px on its long side, a JPG), shown, then read. */
async function costPhoto(file) {
  const mine = cost; if (!mine) return;
  costRead(); mine.photoBusy = true; mine.readSaid = ""; drawReceipt();
  let blob, url;
  try { blob = await smallPhoto(file); url = await asDataUrl(blob); }
  catch (x) { mine.photoBusy = false; mine.readSaid = "That photo couldn’t be opened. Try another, or take a new one."; if (cost === mine) drawReceipt(); return; }
  mine.photoBusy = false;
  if (cost !== mine) return;
  mine.photo = { mime: "image/jpeg", data: url.split(",")[1], preview: url, name: String(file.name || "") };
  costRead(); costClearRead();                                         /* Retake: what the last photo filled in goes, so it can't pass for this one's */
  mine.reading = true; drawReceipt();
  const photo = mine.photo;
  let got = null, where = "";
  try { const res = await server("readReceipt", { mime: photo.mime, data: photo.data, name: photo.name }); if (res && res.off) where = "off"; else got = readReceiptText(res && res.text, todayIso()); }
  catch (x) { where = "failed"; }
  if (cost !== mine || mine.photo !== photo) return;                     /* retaken, or the sheet closed, while it was reading */
  mine.reading = false; mine.readSaid = readWords(got, where);
  if (sheetKind !== "cost") return;
  costRead();
  if (got && got.read) costFill(got);
  drawReceipt();
}
/** Empties the boxes the last reading filled in and nobody has typed in since (the date goes back to today). */
function costClearRead() {
  const c = cost, set = (key, id, value) => { if (!c.auto[key]) return; c[key] = value; const el = $("#" + id, dlg); if (el) el.value = value; };
  set("what", "c-what", ""); set("amount", "c-amount", "");
  if (c.auto.date && !c.row) set("date", "c-date", todayIso());
  if (c.auto.items) { c.items = []; c.auto.items = false; drawItems(); }
  c.auto.what = c.auto.amount = false;
}
/** Fills the boxes from a receipt that was read, for Aadil to check. A box he has typed in is left as it is; on an edit, only empty ones. */
function costFill(got) {
  const c = cost, edit = !!c.row, may = key => edit ? !txt(c[key]) : c.auto[key] || !txt(c[key]);
  const set = (key, id, value) => { if (value == null || value === "" || !may(key)) return; c[key] = String(value); c.auto[key] = true; const el = $("#" + id, dlg); if (el) el.value = c[key]; };
  set("what", "c-what", got.what);
  set("amount", "c-amount", got.total != null ? (Math.round(got.total * 100) / 100).toFixed(2) : "");
  if (got.date && (edit ? !c.date : c.auto.date)) { c.date = got.date; c.auto.date = true; const el = $("#c-date", dlg); if (el) el.value = got.date; }
  if (got.items.length && (!c.items.length || c.auto.items)) { c.items = got.items.map(x => ({ what: x.what, amount: x.amount == null ? null : x.amount.toFixed(2) })); c.auto.items = true; drawItems(); }
}

/* the sheet's typing: the Drive name follows the boxes, and a box typed in is his, so reading the receipt again leaves it */
dlg.addEventListener("input", e => {
  if (sheetKind !== "cost" || !cost) return;
  const el = e.target;
  if (el.id === "c-what") { cost.what = el.value; cost.auto.what = false; nameChanged(); }
  else if (el.id === "c-amount") { cost.amount = el.value; cost.auto.amount = false; nameChanged(); }
  else if (el.id === "c-date") { cost.date = el.value; cost.auto.date = false; nameChanged(); }
  else if (el.dataset.item != null) {
    const i = +el.dataset.item, x = cost.items[i]; if (!x) return;
    x[el.dataset.part] = el.dataset.part === "amount" ? (el.value === "" ? null : el.value) : el.value; cost.auto.items = false;
    const del = $("[data-do=item-x][data-item=\"" + i + "\"]", dlg); if (del && el.dataset.part === "what") del.setAttribute("aria-label", "Remove item " + (i + 1) + (txt(x.what) ? ", " + txt(x.what) : ""));
  }
});
dlg.addEventListener("change", e => {
  const el = e.target;
  if (el.id === "c-photo" && sheetKind === "cost") { const file = el.files && el.files[0]; el.value = ""; if (file) costPhoto(file); }
});
/* Add a receipt on an older expense (in place on a phone, or its sheet on a laptop): its Edit sheet, with the photo, read like a new one */
document.addEventListener("change", e => {
  const el = e.target; if (!el.classList || !el.classList.contains("xd-photo")) return;
  const file = el.files && el.files[0], x = expenseAt(+el.dataset.row), back = dlg.open && sheetKind === "expense"; el.value = "";
  if (file && x) { openCost(costOf(x)); if (back) sheetReturn = () => openExpense(x.row); costPhoto(file); }
});

/* ---------- an expense's details ----------
   Version 70: on a phone it opens in place on its type's page (Money > Expenses > a type, a tap on a thing bought); on a laptop
   in a sheet, as before. The same block in both: the receipt as a small picture that opens it in Drive, the shop, the date, who
   it was for, the product and notes, the receipt's items, then Edit and Remove (asked first). */
let xFor = 0, xAsk = 0;                 /* xAsk: the row whose Remove is being asked */
const expenseAt = row => (S.data && S.data.expenses || []).find(x => x.row === row) || null;
/** An expense as the add-an-expense sheet holds it, for Edit. */
function costOf(x) {
  return { row: x.row, was: { what: x.what, amount: x.amount, invoice: x.invoice || "", date: x.date }, what: x.what, amount: String(num(x.amount)), type: txt(x.type), invoice: txt(x.invoice),
    date: x.date || todayIso(), notes: txt(x.notes), product: txt(x.product), items: (x.items || []).map(i => ({ what: i.what, amount: i.amount })), receipt: x.receipt && x.receipt !== "pending" ? x.receipt : "", ending: ".jpg" };
}
/* The receipts' small pictures, asked for once a visit (row: { link, src }; src is null while it is on its way and "" when Drive
   has none). Only a picture comes back, never the receipt itself; a link that has changed asks again; a failed ask is tried again
   the next time the expense opens. Open the receipt shows at once, without waiting for it. */
const thumbs = {};
function askThumb(x) {
  const link = x.receipt, had = thumbs[x.row];
  if (!link || link === "pending" || x.row <= 0 || (had && had.link === link)) return;
  const t = thumbs[x.row] = { link, src: null };
  server("receiptThumb", { row: x.row, link }).then(out => {
    if (thumbs[x.row] !== t) return;
    const ok = !!out && /^image\/(png|jpeg|gif|webp)$/.test(out.mime || "") && /^[A-Za-z0-9+/]+={0,2}$/.test(out.data || "");
    t.src = ok ? "data:" + out.mime + ";base64," + out.data : "";
    $$("[data-thumb=\"" + x.row + "\"]").forEach(el => { el.innerHTML = thumbInner(x.row); });
  }).catch(() => { if (thumbs[x.row] === t) delete thumbs[x.row]; });
}
const thumbInner = row => { const t = thumbs[row]; return t && t.src ? "<img src=\"" + t.src + "\" alt=\"\">" : "<span class=\"xi-paper\" aria-hidden=\"true\">" + PAPER + "</span>"; };
/** The expense's block. said: what a save just said (in the sheet). */
function xItemHtml(x, said) {
  const s = moShop(x.what), items = x.items || [], words = x.what + ", " + cents(num(x.amount)), ask = xAsk === x.row, row = x.row;
  let pic = "";
  if (x.receipt === "pending") pic = "<span class=\"xi-pic xi-wait\" role=\"status\"><span class=\"xi-thumb\">" + thumbInner(0) + "</span><span>Saving the receipt to Drive…</span></span>";
  else if (x.receipt) { askThumb(x); pic = "<a class=\"xi-pic\" href=\"" + esc(x.receipt) + "\" target=\"_blank\" rel=\"noopener\" data-fid=\"xo-" + row + "\"><span class=\"xi-thumb\" data-thumb=\"" + row + "\">" + thumbInner(row) + "</span><span>Open the receipt</span></a>"; }
  else if (!x.removed && row > 0) pic = "<label class=\"xi-pic xi-add\" for=\"xd-photo-" + row + "\"><span class=\"xi-thumb\">" + CAMERA + "</span><span>Add a receipt</span><input class=\"sr xd-photo\" type=\"file\" id=\"xd-photo-" + row + "\" data-row=\"" + row + "\" accept=\"image/*\"></label>";
  const line = (k, v) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>";
  const info = "<dl class=\"xi-dl\">" + (s.shop ? line("Shop", esc(s.shop)) : "") + line("Date", esc(longDay(x.date))) +
    line("For", esc(x.invoice ? (txt(x.client) || "A client") + ", " + x.invoice : "The business")) +
    (txt(x.product) ? line("Product", esc(x.product)) : "") + (txt(x.notes) ? line("Notes", esc(x.notes)) : "") + "</dl>";
  const list = items.length ? "<div class=\"xi-items\">" + items.map(i => "<div class=\"xd-it\"><span>" + esc(i.what) + "</span><span>" + (i.amount != null ? cents(num(i.amount)) : "") + "</span></div>").join("") +
    "<div class=\"xd-it xi-tot\"><span>Total</span><b>" + cents(num(x.amount)) + "</b></div></div>" : "";
  const asking = ask ? "<div class=\"xd-ask\" role=\"group\" aria-labelledby=\"xd-q-" + row + "\"><p class=\"xd-q\" id=\"xd-q-" + row + "\">Remove " + esc(words) + "?</p><p class=\"xd-qs\">It stays on the tracker, marked removed, and counts for nothing. Its receipt stays in Drive.</p>" +
    "<div class=\"xd-qb\"><button class=\"btn line\" type=\"button\" data-do=\"xd-keep\" data-row=\"" + row + "\" data-fid=\"xd-keep-" + row + "\">Keep</button><button class=\"xd-yes\" type=\"button\" data-do=\"xd-yes\" data-row=\"" + row + "\" data-fid=\"xd-yes-" + row + "\">Remove</button></div></div>" : "";
  const acts = x.removed ? "<p class=\"xd-gone\">Removed " + esc(longDay(x.removed)) + ". It counts for nothing.</p>"
    : row > 0 ? "<div class=\"xd-acts\"><button class=\"btn line\" type=\"button\" data-do=\"xd-edit\" data-row=\"" + row + "\" data-fid=\"xd-edit-" + row + "\" aria-haspopup=\"dialog\">Edit</button><button class=\"btn line\" type=\"button\" data-do=\"xd-remove\" data-row=\"" + row + "\" data-fid=\"xd-remove-" + row + "\" aria-expanded=\"" + ask + "\">Remove</button></div>" : "";
  return "<div class=\"xi\"><div class=\"xi-top\">" + pic + info + "</div>" + list + acts + asking + (said != null ? "<p class=\"xd-said\" id=\"said\" role=\"status\">" + esc(said) + "</p><p class=\"err\" id=\"err\" role=\"alert\"></p>" : "") + "</div>";
}
function openExpense(row, said) {
  const x = expenseAt(row); if (!x) { hide(); return; }
  if (xFor !== row) xAsk = 0;
  xFor = row;
  show("expense", "<h2 id=\"dlg-title\" tabindex=\"-1\" class=\"tight xd-h\">" + esc(moShop(x.what).name) + "</h2><p class=\"sub\">" + esc(cents(num(x.amount)) + (txt(x.type) ? " · " + x.type : "")) + "</p>" + xItemHtml(x, said || ""));
  dlg.setAttribute("aria-label", "Expense: " + x.what);
}
SHEETS.expense = { sync() { if (xFor && expenseAt(xFor)) keepFocus(() => openExpense(xFor, $("#said", dlg) ? $("#said", dlg).textContent : "")); else hide(); } };
/** Draws the expense again where it is: its sheet, or its type's page. */
const xRedraw = row => { if (dlg.open && sheetKind === "expense" && xFor === row) openExpense(row); else keepFocus(moFill); };

Object.assign(TAPS, {
  "xd-edit": el => { const x = expenseAt(+el.dataset.row); if (!x) return; const row = x.row, back = dlg.open && sheetKind === "expense"; openCost(costOf(x)); if (back) sheetReturn = () => openExpense(row); },
  "xd-remove": el => { const row = +el.dataset.row; xAsk = xAsk === row ? 0 : row; xRedraw(row); const yes = $("[data-do=xd-yes][data-row=\"" + row + "\"]"); if (yes) yes.focus(); },
  "xd-keep": el => { const row = +el.dataset.row; xAsk = 0; xRedraw(row); focusQuietly($("[data-do=xd-remove][data-row=\"" + row + "\"]")); },
  "xd-yes": el => {
    const x = expenseAt(+el.dataset.row); xAsk = 0; if (!x) return;
    if (dlg.open && sheetKind === "expense") hide();
    removeEntries([{ tab: "Expenses", row: x.row, amount: x.amount, invoice: x.invoice || "", what: x.what }], "Removed: " + x.what + ", " + money(num(x.amount)) + ".");
  },
  "item-add": () => { costRead(); cost.items.push({ what: "", amount: null }); cost.auto.items = false; drawItems(cost.items.length - 1); },
  "item-x": el => { costRead(); const i = +el.dataset.item; cost.items.splice(i, 1); cost.auto.items = false; drawItems(Math.min(i, cost.items.length - 1) < 0 ? -1 : Math.min(i, cost.items.length - 1)); }
});
