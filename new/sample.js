"use strict";
/* wmhb app: made-up sample data. It is only used until the back end address is filled in at the top of app.js
   (or when the page address ends in ?demo). Every name, number and amount here is invented. Nothing is saved.
   It answers the same calls as the real back end, in the same shape, so the screens can be built and checked against it. */
let demoDb = null;
function demoServer(fn, arg) {
  const t = todayIso(), at = n => addDays(t, n), long = iso => { const p = dParts(iso); return p.d + " " + MONTHS[p.m] + " " + p.y; };
  const ref = (letters, n) => letters + "-" + String(n).padStart(4, "0");
  const told = msg => { const x = new Error(msg); x.told = true; return x; };
  if (!demoDb) {
    const far = dParts(at(62));
    const day = { hours: "3", powerPoint: "Yes", setupTime: "", startTime: "", runningIt: "", venueConfirmed: "", powerSorted: "", feePaid: "", bondPaid: "", designApproved: "", startSet: "", packed: "", packedItems: "", notes: "" };
    const design = { customBoard: "", board: "", screen: "", canva: "", stickerPrinted: "", names: "", line2: "", defaultWording: "", thanksWording: "", colours: "", notes: "", photos: "", madeOn: "" };
    const bk = (row, inv, client, date, type, venue, pkg, price, more) => Object.assign({
      row, id: ref("B", row - 4), invoice: ref("INV", inv), client, date, type, venue, suburb: "", region: "Auckland", pkg, customPrice: price, cancelled: "", notes: "", gotInTouch: "", handle: "", cancelReason: "", refund: "", refundSent: "",
      phone: "", email: "", insta: "", source: "", referredBy: "", hostHours: 0, noPowerPoint: "", eventDay: Object.assign({}, day), videos: {}, designs: Object.assign({}, design)
    }, more || {});
    const on = (b, eventDay, designs) => { Object.assign(b.eventDay, eventDay || {}); Object.assign(b.designs, designs || {}); return b; };
    const eq = (row, name, contact, type, date, message, status, what, bookingId, gotInTouch, handle) => ({ row, received: at(-row), name, contact, type, date, message, status, what: what || "", bookingId: bookingId || "", gotInTouch: gotInTouch || "", handle: handle || "" });
    const pay = (days, inv, amount, what) => ({ date: at(days), invoice: ref("INV", inv), amount, what, note: "", removed: "" });
    const cost = (days, what, type, amount, inv) => ({ date: at(days), what, type, amount, invoice: inv ? ref("INV", inv) : "", notes: "", removed: "" });
    demoDb = {
      bookings: [
        bk(5, 1, "City Expo", at(-25), "Expo / show", "Showgrounds", "Market hire", 250),
        bk(6, 2, "Olivia", at(-10), "Birthday", "Golf Resort", "Celebration hire", 910),
        on(bk(7, 3, "Charlotte", at(17), "Birthday", "City Hotel", "Celebration hire", 1150, { email: "charlotte@example.com", gotInTouch: "Email", notes: "Surprise for her partner: keep it off Instagram until the night\nGuests from 7pm, speeches at 8" }), { venueConfirmed: "Yes" }, { names: "Charlotte's 30th" }),
        on(bk(8, 4, "Tane Rewi", at(11), "Birthday", "Community Hall", "Celebration hire", 910, { phone: "021 555 0101", suburb: "Henderson", gotInTouch: "Text or call", handle: "021 555 0101" }), { hours: "4", setupTime: "2:00 PM", runningIt: "Sara", venueConfirmed: "Yes", feePaid: "Yes", bondPaid: "Yes", designApproved: "Yes" }, { screen: "Style 4: Arch", board: "Style 1: Classic" }),
        on(bk(9, 5, "Ruby Carter", at(24), "Wedding", "Valley Estate", "Forever", 1270, { hostHours: 2, insta: "@sample.ruby", gotInTouch: "Instagram", handle: "@sample.ruby", source: "Instagram",
          notes: "Sara is doing the board design on Instagram: sage and cream\nWants the board near the arch, not by the bar\nCheck power with the venue (10 m cord)" }), { hours: "6", setupTime: "2:30 PM", startTime: "4:00 PM", runningIt: "Aadil and Sara", venueConfirmed: "Yes", powerSorted: "Yes", feePaid: "Yes", startSet: "Yes" },
          { names: "Ruby & James", line2: long(at(24)), defaultWording: "Leave us a video message", thanksWording: "Thank you for your message", colours: "Sage, Cream, Gold", notes: "Garden wedding, soft and elegant. Loves the arch at the venue. No pink.", photos: "sample", madeOn: at(-2) }),
        on(bk(10, 6, "Hannah Reid", at(108), "Wedding", "Waikato", "Forever", 1305, { region: "Hamilton", phone: "021 555 0123", gotInTouch: "Text or call", handle: "021 555 0123",
          notes: "From the enquiry. Venue: Waikato. About 120 guests, a long evening, and asked whether the host can stay for the speeches as well as the first dance." }), { hours: "6" }),
        on(bk(11, 7, "Mele", at(150), "Engagement party", "", "Celebration hire", 990, { noPowerPoint: "Yes", email: "mele@example.com", gotInTouch: "TikTok", handle: "@sample.mele" })),
        on(bk(12, 8, "Glow Studio (Mia)", at(9), "Brand / corporate", "To confirm, likely their studio", "Corporate hire", 910, { phone: "09 555 0100", gotInTouch: "Messenger", handle: "sample.glowstudio",
          notes: "Brand colours on the board: black and gold\nInvoice the studio, not Mia" }), { runningIt: "Aadil" }),
        bk(13, 9, "Kiri", at(20), "Birthday", "", "Celebration hire", 450, { cancelled: "Yes", cancelReason: "Changed plans", refund: 0 }),
        bk(14, 10, "Aroha", at(30), "Birthday", "Beach Club", "Celebration hire", 910, { phone: "021 555 0166", gotInTouch: "Instagram", handle: "@sample.aroha" })
      ],
      enquiries: [
        eq(2, "Rangi", "Instagram @sample.rangi", "Wedding", "", "", "Cancelled", "Cancelled"),
        eq(3, "Tane", "Phone 021 555 0142", "Birthday", MONTHS[far.m] + " " + far.y, "Venue: Henderson", "New"),
        eq(4, "Daniel Marsh", "Phone 022 555 0177", "Birthday", long(at(4)), "Venue: Rooftop Bar", "New", "", "", "Website form"),
        eq(5, "Lani Tuala", "Phone 021 555 0190", "Wedding", long(at(10)), "Venue: Garden Venue", "Waiting on response"),
        eq(6, "Jess", "Instagram, example only", "Birthday", long(at(17)), "", "New"),
        eq(7, "Hannah Reid", "Phone 021 555 0123", "Wedding", long(at(108)), "Venue: Waikato", "Waiting on deposit", "Moved to bookings", "B-0006")
      ],
      payments: [
        pay(-45, 5, 240, "Hire"), pay(-40, 2, 240, "Hire"), pay(-36, 1, 250, "Hire"), pay(-30, 4, 240, "Hire"),
        pay(-20, 2, 670, "Hire"), pay(-20, 2, 250, "Bond in"), pay(-12, 3, 240, "Hire"), pay(-9, 4, 670, "Hire"), pay(-9, 4, 250, "Bond in"),
        pay(-8, 2, 250, "Bond back"), pay(-7, 6, 240, "Hire"), pay(-5, 5, 1030, "Hire")
      ],
      expenses: [
        cost(-60, "Cable box", "Equipment", 250), cost(-52, "Monitor arm", "Equipment", 95), cost(-38, "Host for the day", "Contractor", 240),
        cost(-31, "Speaker", "Equipment", 240), cost(-23, "Advertising", "Marketing", 155), cost(-16, "Vintage phone", "Equipment", 180),
        cost(-10, "Board sticker, A2", "Running costs", 150, 2), cost(-5, "Website hosting", "Software", 45), cost(-5, "Cloud storage", "Software", 50),
        cost(-4, "Light easel", "Equipment", 445)
      ],
      lists: {
        "Event type": ["Wedding", "Engagement party", "Birthday", "Anniversary", "Baby shower", "Other celebration", "Brand / corporate", "Expo / show", "Market / fair"],
        "Region": ["Auckland", "Hamilton", "Waikato (other)"], "How they found us": ["Instagram", "Referral", "Repeat client"], "Yes": ["Yes"],
        "Expense type": ["Equipment", "Running costs", "Marketing", "Software", "Contractor"], "Payment type": ["Hire", "Bond in", "Bond back"],
        "Got in touch by": ["Instagram", "Messenger", "WhatsApp", "TikTok", "Text or call", "Email", "Website form"]
      },
      /* name, who it is for, price, hours, takes a bond, days before the event the balance is due, deposit */
      packs: [["Classic", "Weddings", 550, 3, "Yes", 28, "30% of the total"], ["Forever", "Weddings", 795, 6, "Yes", 28, "30% of the total"],
        ["Celebration hire", "Birthdays & celebrations", 450, 3, "Yes", 14, "$200"], ["Corporate hire", "Corporate (30% deposit)", 900, 4, "Yes", 28, "30% of the total"],
        ["Market hire", "Markets & fairs", 250, 4, "No", 14, "$150"], ["Custom", "Anything", "", "", "Yes", 14, ""]],
      terms: [["Booking terms", ""], ["Smallest deposit that marks Booked", "$150"], ["Refundable bond", "$250"], ["Old 7-day terms up to invoice no.", "5"]],
      photos: {}, photoCount: 0
    };
    /* made-up folder addresses for the Videos tab (no real Drive link is kept in the repo). Glow Studio has none of its own yet, so it opens the main folder. */
    demoDb.bookings.forEach(b => { if (b.row !== 12) b.videos.folder = "https://example.com/sample-videos/" + b.invoice; });
    demoDb.videosFolder = "https://example.com/sample-videos/all-clients";
    /* two stand-in "photos" for one client's brief, drawn here: no real photo is kept in the repo */
    demoDb.photos[9] = [["#8A9A7B", "#B8975A"], ["#B8975A", "#8A9A7B"]].map((pair, n) => {
      const c = document.createElement("canvas"); c.width = c.height = 480;
      const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 480, 480);
      g.addColorStop(0, pair[0]); g.addColorStop(1, pair[1]); x.fillStyle = g; x.fillRect(0, 0, 480, 480);
      x.fillStyle = "rgba(255,253,248,.35)"; x.beginPath(); x.arc(240, 260, 106, 0, 7); x.fill();
      return { id: "sample-photo-" + (++demoDb.photoCount), name: "Sample photo " + (n + 1) + ".jpg", mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.8).split(",")[1] };
    });
  }
  const PACKING = ["Top board", "Bottom board", "Base", "Laptop and charger", "Camera", "Monitor", "Light", "Vintage phone", "Speaker", "Cable box", "10 m extension cord", "Table message cards"];
  const db = demoDb, of = (rows, inv, what) => rows.filter(p => !p.removed && p.invoice === inv && (!what || p.what === what)).reduce((s, p) => s + p.amount, 0);
  const next = list => Math.max(0, ...list) + 1;
  /* Notes, one a line (version 30), as noteLines_ in Code.gs: each line tidied, empty lines dropped */
  const noteLines = v => (Array.isArray(v) ? v.map(String) : String(v == null ? "" : v).split(/\r?\n/)).map(l => l.replace(/[\u0000-\u001f]+/g, " ").replace(/^[=+@\s-]+/, "").trim().slice(0, 1000)).filter(Boolean).join("\n").slice(0, 5000).trim();
  /* the tracker's Deposit formula (version 20): up to INV-0008 the first $150; otherwise the package's Deposit words, or for
     Custom the deposit of the packages for the same kind of event; a share of the total is rounded to the nearest $50 */
  const price = b => num(b.customPrice) || num((db.packs.find(p => p[0] === b.pkg) || [])[2]);
  function formulaDeposit(b) {
    if (+b.invoice.slice(4) <= 8) return Number(db.terms[1][1].replace(/[^\d.]/g, ""));
    let words = (db.packs.find(p => p[0] === b.pkg) || [])[6];
    if (!words) { const kind = kindOfType(b.type), same = db.packs.filter(p => p[6] && kind && kindOfPackage({ for: p[1] }) === kind).map(p => p[6]).filter((w, i, a) => a.indexOf(w) === i); words = same.length === 1 ? same[0] : ""; }
    const share = /(\d+)\s*%/.exec(words || "");
    return share ? Math.round(price(b) * share[1] / 100 / 50) * 50 : words ? firstNumber(words) : "";
  }
  /* the Status formula (version 20): Cancelled, Date needed, then the hire money: Booked once it is all in (Done after the event
     day), Deposit received once the deposit is in, otherwise Waiting on deposit */
  function formulaStatus(b) {
    const got = of(db.payments, b.invoice, "Hire"), total = price(b);
    return b.cancelled === "Yes" ? "Cancelled" : !b.date ? "Date needed" : total > 0 && got >= total ? (b.date < t ? "Done" : "Booked")
      : got > 0 && got >= (num(formulaDeposit(b)) || 0) ? "Deposit received" : "Waiting on deposit";
  }

  /* ---------- the calls ---------- */
  let id = "", invoice = "", row = 0, more = {};
  const SOURCES = db.lists["Got in touch by"];
  const enquirySource = q => { if (q.gotInTouch) return { source: q.gotInTouch, handle: q.handle };
    const insta = /^instagram\s+(@\S+)/i.exec(q.contact), phone = /^phone\s+([\d\s()+-]{7,})$/i.exec(q.contact);
    return insta ? { source: "Instagram", handle: insta[1] } : phone ? { source: "Text or call", handle: phone[1].trim() } : { source: "", handle: "" }; };
  const blank = { phone: "", email: "", insta: "", source: "", referredBy: "", suburb: "", region: "", pkg: "", customPrice: 0, cancelled: "", notes: "", gotInTouch: "", handle: "", cancelReason: "", refund: "", refundSent: "", hostHours: 0, noPowerPoint: "", eventDay: { hours: "3" }, videos: {}, designs: {} };
  const book = fields => { row = next(db.bookings.map(b => b.row)); id = ref("B", row - 4); invoice = ref("INV", next(db.bookings.map(b => +b.invoice.slice(4)))); db.bookings.push(Object.assign({}, blank, { row, id, invoice, eventDay: { hours: "3" }, videos: {}, designs: {} }, fields)); };
  if (fn === "setEnquiryStatus") {
    const q = db.enquiries.find(x => x.row === arg.row && x.name === arg.name); if (!q) throw told("That enquiry is no longer there. Press Refresh.");
    if (q.what === "Moved to bookings" || q.bookingId) throw told("This enquiry is already booking " + (q.bookingId || "on the Clients tab") + ". Change it on the Clients tab.");
    q.status = arg.status; q.what = arg.status === "Cancelled" ? "Cancelled" : ""; q.bookingId = "";
    if (arg.status === "Waiting on deposit") {
      const from = enquirySource(q);
      book({ client: q.name, date: arg.eventDate || parseLoose(q.date) || "", phone: (/^Phone\s+(.+)/.exec(q.contact) || [])[1] || "", insta: (/^Instagram\s+(.+)/.exec(q.contact) || [])[1] || "", type: q.type, venue: ((/venue:\s*([^\n]+)/i.exec(q.message) || [])[1] || "").trim(), gotInTouch: from.source, handle: from.handle });
      q.what = "Moved to bookings"; q.bookingId = id;
    }
  } else if (fn === "addBooking") {
    const f = arg.fields || arg, q = arg.fields && arg.enquiry ? db.enquiries.find(x => x.row === arg.enquiry.row && x.name === arg.enquiry.name) : null;
    if (arg.fields && arg.enquiry && !q) throw told("The enquiries have moved. Press Refresh and try again.");
    if (q && (q.what === "Moved to bookings" || q.bookingId)) throw told("This enquiry is already booking " + (q.bookingId || "on the Clients tab") + ".");
    if (f["Custom price"] && !/^custom$/i.test(f["Package"] || "")) throw told("A custom price is only for the Custom package.");
    const from = q ? enquirySource(q) : { source: "", handle: "" };
    book({ client: f["Client name"], date: f["Event date"], phone: f["Phone"] || "", email: f["Email"] || "", insta: f["Instagram"] || "", source: f["How they found us"] || "", type: f["Event type"] || "", venue: f["Venue"] || "", suburb: f["Suburb"] || "", region: f["Region"] || "", pkg: f["Package"], customPrice: num(f["Custom price"]), notes: noteLines(f["Notes"]),
      gotInTouch: f["Got in touch by"] || from.source, handle: f["Handle or number"] || from.handle });
    if (q) { q.status = "Waiting on deposit"; q.what = "Moved to bookings"; q.bookingId = id; }
  } else if (fn === "addEnquiry") {
    /* as addEnquiry_ in Code.gs (version 28): a new row at the bottom of Enquiries, Received today, Status New */
    const f = arg.fields || arg, ALLOWED = ["Name", "Got in touch by", "Handle or number", "Event type", "Event date", "Message"];
    Object.keys(f).forEach(k => { if (!ALLOWED.includes(k)) throw told("\"" + k + "\" is not a column this app may change."); });
    if (!String(f["Name"] || "").trim()) throw told("An enquiry needs a name.");
    if (f["Got in touch by"] && !SOURCES.includes(f["Got in touch by"])) throw told("\"" + f["Got in touch by"] + "\" is not an option for Got in touch by on the Settings tab.");
    if (f["Event type"] && !db.lists["Event type"].includes(f["Event type"])) throw told("\"" + f["Event type"] + "\" is not an option for Event type on the Settings tab.");
    if (f["Event date"] && !/^\d{4}-\d{2}-\d{2}$/.test(f["Event date"])) throw told("Event date needs a date.");
    row = next(db.enquiries.map(q => q.row));
    db.enquiries.push({ row, received: t, name: String(f["Name"]).trim(), contact: "", type: f["Event type"] || "", date: f["Event date"] || "", message: String(f["Message"] || "").trim(), status: "New", what: "", bookingId: "",
      gotInTouch: f["Got in touch by"] || "", handle: String(f["Handle or number"] || "").trim().replace(/^[=+@\s-]+/, "") });
  } else if (fn === "addPayment") {
    if (!db.bookings.some(b => b.invoice === arg.invoice)) throw told("No booking has the invoice number " + arg.invoice + ". Press Refresh and try again.");
    arg.payments.forEach(p => db.payments.push({ date: t, invoice: arg.invoice, amount: num(p.amount), what: p.what, note: p.note || "", removed: "" }));
    more = { rows: arg.payments.map((p, i) => 5 + db.payments.length - arg.payments.length + i) };
  } else if (fn === "addExpense") {
    db.expenses.push({ date: t, what: arg.what, type: arg.type, amount: num(arg.amount), invoice: arg.invoice || "", notes: arg.notes || "", removed: "" });
    more = { rows: [5 + db.expenses.length - 1] };
  } else if (fn === "removeEntries") {
    const found = (arg.entries || []).map(e => {
      const list = e.tab === "Payments" ? db.payments : e.tab === "Expenses" ? db.expenses : null; if (!list) throw told("Only payments and expenses can be removed.");
      const x = list[e.row - 5];
      if (!x || Math.abs(x.amount - num(e.amount)) > 0.004 || (x.invoice || "") !== (e.invoice || "") || x.what !== e.what) throw told("The " + e.tab + " tab has changed since the app read it. Press Refresh and try again.");
      return x;
    });
    found.forEach(x => { x.removed = arg.restore ? "" : t; });
  } else if (fn === "saveClient") {
    /* everything checked first, then all of it at once, as saveClient_ in Code.gs */
    if (arg.source && arg.source.source && !SOURCES.includes(arg.source.source)) throw told("\"" + arg.source.source + "\" is not an option for Got in touch by on the Settings tab.");
    if (arg.kind === "enquiry") {
      const q = db.enquiries.find(x => x.row === arg.row && x.name === arg.name); if (!q) throw told("The enquiries have moved. Press Refresh and try again.");
      if (arg.status && !["New", "Waiting on response", "Waiting on deposit", "Cancelled"].includes(arg.status)) throw told("\"" + arg.status + "\" is not an enquiry status on the Settings tab.");
      if (arg.status && (q.what === "Moved to bookings" || q.bookingId)) throw told("This enquiry is already booking " + (q.bookingId || "on the Clients tab") + ".");
      if (!arg.status && !arg.source) throw told("There is nothing to save.");
      if (arg.source) { q.gotInTouch = arg.source.source || ""; q.handle = String(arg.source.handle || "").trim(); }
      if (arg.status) {
        q.status = arg.status; q.what = arg.status === "Cancelled" ? "Cancelled" : ""; q.bookingId = "";
        if (arg.status === "Waiting on deposit") {
          const from = enquirySource(q);
          book({ client: q.name, date: arg.eventDate || parseLoose(q.date) || "", phone: (/^Phone\s+(.+)/.exec(q.contact) || [])[1] || "", insta: (/^Instagram\s+(.+)/.exec(q.contact) || [])[1] || "", type: q.type, venue: ((/venue:\s*([^\n]+)/i.exec(q.message) || [])[1] || "").trim(), gotInTouch: from.source, handle: from.handle });
          q.what = "Moved to bookings"; q.bookingId = id;
        }
      }
    } else {
      const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b || b.invoice !== arg.invoice) throw told("The bookings have moved. Press Refresh and try again.");
      const removing = (arg.remove || []).map(e => {
        const x = db.payments[e.row - 5];
        if (e.tab !== "Payments" || e.invoice !== b.invoice) throw told("Only this booking’s own payments can be removed here.");
        if (!x || x.removed || Math.abs(x.amount - num(e.amount)) > 0.004 || x.invoice !== e.invoice || x.what !== e.what) throw told("The Payments tab has changed since the app read it. Press Refresh and try again.");
        return x;
      });
      (arg.payments || []).forEach(p => { if (!(num(p.amount) > 0)) throw told("A payment needs an amount above zero."); });
      if ("date" in arg && !/^\d{4}-\d{2}-\d{2}$/.test(arg.date || "")) throw told("Pick the new event date.");
      if (arg.cancel && !String(arg.cancel.reason || "").trim()) throw told("Say why the booking is cancelled.");
      /* the info sheet's Edit (version 30), checked as saveClient_ does */
      const DETAILS = { "Client name": "client", "Phone": "phone", "Email": "email", "Instagram": "insta", "Event type": "type", "Venue": "venue", "Suburb": "suburb", "Region": "region", "How they found us": "source", "Referred by": "referredBy" };
      const LISTED = { "Event type": "Event type", "Region": "Region", "How they found us": "How they found us" };
      const details = {};
      Object.keys(arg.details || {}).forEach(k => {
        if (!(k in DETAILS)) throw told("\"" + k + "\" is not a detail this app may change.");
        const v = String(arg.details[k] == null ? "" : arg.details[k]).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, k === "Client name" ? 80 : 120);
        if (k === "Client name" && !v) throw told("A booking needs a client name.");
        if (k === "Email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw told("That email doesn’t look right.");
        if (v.charAt(0) === "=") throw told(k + " cannot start with an equals sign.");
        if (v && LISTED[k] && !(db.lists[LISTED[k]] || []).includes(v)) throw told("\"" + v + "\" is not an option for " + k + " on the Settings tab.");
        details[k] = v;
      });
      Object.keys(arg.times || {}).forEach(k => {
        if (k !== "Setup time" && k !== "Start time") throw told("\"" + k + "\" is not a time this app may change.");
        if (arg.times[k] !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(arg.times[k])) throw told(k + " needs a time.");
      });
      if (!removing.length && !(arg.payments || []).length && !arg.source && !("date" in arg) && !arg.cancel && !("refundSent" in arg) && !Object.keys(details).length && !("notes" in arg) && !Object.keys(arg.times || {}).length) throw told("There is nothing to save.");
      removing.forEach(x => { x.removed = t; });
      (arg.payments || []).forEach(p => db.payments.push({ date: t, invoice: b.invoice, amount: num(p.amount), what: p.what, note: "", removed: "" }));
      more = { rows: (arg.payments || []).map((p, i) => 5 + db.payments.length - arg.payments.length + i) };
      if (arg.source) { b.gotInTouch = arg.source.source || ""; b.handle = String(arg.source.handle || "").trim(); }
      if ("date" in arg) b.date = arg.date;
      if (arg.cancel) { b.cancelled = "Yes"; b.cancelReason = String(arg.cancel.reason).trim(); b.refund = num(arg.cancel.refund); b.refundSent = ""; }
      if ("refundSent" in arg) b.refundSent = arg.refundSent ? t : "";
      Object.keys(details).forEach(k => { b[DETAILS[k]] = details[k]; });
      if ("notes" in arg) b.notes = noteLines(arg.notes || []);
      const shownTime = v => { if (!v) return ""; const p = v.split(":").map(Number); return (p[0] % 12 || 12) + ":" + String(p[1]).padStart(2, "0") + (p[0] < 12 ? " AM" : " PM"); };      /* as a sheet shows a time */
      if (arg.times && "Start time" in arg.times) b.eventDay.startTime = shownTime(arg.times["Start time"]);
      if (arg.times && "Setup time" in arg.times) b.eventDay.setupTime = shownTime(arg.times["Setup time"]);
    }
  } else if (fn === "setContact") {
    if (arg.source && !SOURCES.includes(arg.source)) throw told("\"" + arg.source + "\" is not an option for Got in touch by on the Settings tab.");
    const x = arg.kind === "enquiry" ? db.enquiries.find(q => q.row === arg.row && q.name === arg.name) : db.bookings.find(b => b.row === arg.row && b.id === arg.id);
    if (!x) throw told(arg.kind === "enquiry" ? "The enquiries have moved. Press Refresh and try again." : "The bookings have moved. Press Refresh and try again.");
    x.gotInTouch = arg.source || ""; x.handle = String(arg.handle || "").trim();
    return new Promise(done => setTimeout(() => done({ saved: true }), 350));
  } else if (fn === "saveBrief" || fn === "setDesignPick" || fn === "addBriefPhoto" || fn === "getBriefPhotos") {
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    const later = (value, ms) => new Promise(done => setTimeout(() => done(value), ms || 350));
    if (fn === "saveBrief") {
      Object.keys(arg.brief || {}).forEach(k => { b.designs[k] = Array.isArray(arg.brief[k]) ? arg.brief[k].join(", ") : arg.brief[k]; });
      if (arg.generated) b.designs.madeOn = t;
      return later({ saved: true });
    }
    if (fn === "setDesignPick") { ["screen", "board"].forEach(k => { if (k in arg) b.designs[k] = arg[k]; }); return later({ saved: true }); }
    const photos = db.photos[b.row] || (db.photos[b.row] = []);
    if (fn === "addBriefPhoto") { photos.unshift({ id: "sample-photo-" + (++db.photoCount), name: arg.name, mime: arg.mime, data: arg.data }); b.designs.photos = "sample"; return later({ photo: { id: photos[0].id, name: photos[0].name }, folder: "sample" }, 600); }
    return later({ photos: photos.slice(0, 12) }, 500);
  } else if (fn === "setEventDay" || fn === "setPacking") {
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    /* a sheet shows a saved time its own way, in capitals */
    const shown = v => { if (!v) return ""; const p = v.split(":").map(Number); return (p[0] % 12 || 12) + ":" + String(p[1]).padStart(2, "0") + (p[0] < 12 ? " AM" : " PM"); };
    if (fn === "setPacking") { const items = PACKING.filter(i => arg.items.includes(i)); b.eventDay.packedItems = items.join(", "); b.eventDay.packed = items.length === PACKING.length ? "Yes" : ""; }
    else if (arg.field === "Sticker printed") { if (arg.value !== "" && arg.value !== "Yes" && !/^\d{4}-\d{2}-\d{2}$/.test(arg.value)) throw told("Sticker printed can only be the day it was ticked, Yes or empty."); b.designs.stickerPrinted = arg.value; }
    else { const NAMES = { "Setup time": "setupTime", "Start time": "startTime", "Who is running it": "runningIt", "Venue confirmed": "venueConfirmed", "Power sorted": "powerSorted", "Fee paid in full": "feePaid", "Bond paid": "bondPaid", "Board design approved": "designApproved", "Start time set": "startSet" }, name = Object.prototype.hasOwnProperty.call(NAMES, arg.field) ? NAMES[arg.field] : "";     /* own names only, as has_() in Code.gs */
      if (!name) throw told("\"" + arg.field + "\" is not a column this app may change.");
      if (/time$/.test(arg.field) && arg.value !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(arg.value)) throw told(arg.field + " needs a time.");      /* as checkValue_ in Code.gs: "HH:MM" only */
      if (!/time$/.test(arg.field) && arg.field !== "Who is running it" && arg.value !== "" && arg.value !== "Yes" && !/^\d{4}-\d{2}-\d{2}$/.test(arg.value)) throw told(arg.field + " can only be the day it was ticked, Yes or empty.");
      b.eventDay[name] = /time$/.test(arg.field) ? shown(arg.value) : arg.value; }
    return new Promise(done => setTimeout(() => done({ saved: true }), 350));
  }

  /* ---------- what the tracker's formulas would work out ---------- */
  /* Status and Deposit as formulaStatus and formulaDeposit above; removed payments don't count */
  const bookings = db.bookings.map(b => {
    const total = price(b), received = of(db.payments, b.invoice, "Hire"), cancelled = b.cancelled === "Yes";
    const status = formulaStatus(b);
    const owing = cancelled ? 0 : total - received;
    return Object.assign({}, b, {
      status, total, received, owing, deposit: formulaDeposit(b), nextStep: status === "Waiting on deposit" ? "Get deposit" : status === "Deposit received" ? "Balance due" : "",
      bond: of(db.payments, b.invoice, "Bond back") ? "Returned" : of(db.payments, b.invoice, "Bond in") ? "Held" : "", costs: of(db.expenses, b.invoice)
    });
  });
  const who = inv => inv ? (db.bookings.find(b => b.invoice === inv) || {}).client || "" : "";
  const pays = db.payments.filter(p => !p.removed), costs = db.expenses.filter(x => !x.removed);
  const income = pays.filter(p => p.what === "Hire").reduce((s, p) => s + p.amount, 0), spent = costs.reduce((s, x) => s + x.amount, 0);
  const held = pays.reduce((s, p) => s + (p.what === "Bond in" ? p.amount : p.what === "Bond back" ? -p.amount : 0), 0);
  /* the Prices tab as it reads in tracker v3: packages with headings in row 5 (columns B to P), booking terms in rows 28 to 31 */
  const prices = Array.from({ length: 31 }, () => Array(16).fill(""));
  ["Package", "For", "Price", "Hours", "Bond?", "Extra hour price", "Highlight reel", "Custom board", "No power point needed", "Second event", "Host", "Extra hour", "Extra day", "Balance due (days before)", "Deposit"].forEach((h, i) => { prices[4][1 + i] = h; });
  db.packs.forEach((p, i) => { p.slice(0, 5).forEach((v, c) => { prices[5 + i][1 + c] = c === 2 && v !== "" ? "$" + v : String(v); }); prices[5 + i][14] = String(p[5]); prices[5 + i][15] = p[6]; });
  db.terms.forEach((line, i) => { prices[27 + i][1] = line[0]; prices[27 + i][2] = line[1]; });

  const data = {
    readAt: Date.now(), today: t, bookings, enquiries: db.enquiries,
    payments: db.payments.map((p, i) => Object.assign({ row: 5 + i, client: who(p.invoice) }, p)),
    expenses: db.expenses.map((x, i) => Object.assign({ row: 5 + i, client: who(x.invoice) }, x)),
    reports: { income, expenses: spent, profit: income - spent, expected: bookings.reduce((s, b) => s + b.owing, 0), bondsHeld: held, bank: income - spent + held },
    lists: db.lists, packages: db.packs.map(p => ({ name: p[0], price: p[2] === "" ? null : p[2] })), prices, packing: PACKING, videosFolder: db.videosFolder || "", problems: []
  };
  /* the real back end takes a moment, and so does this one, so the screens can be checked the way they will really feel */
  return new Promise(done => setTimeout(() => done(Object.assign({ id, row, invoice, data: copy(data) }, more)), 350));
}
