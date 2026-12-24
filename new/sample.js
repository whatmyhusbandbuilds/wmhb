"use strict";
/* wmhb app: made-up sample data. It is only used until the back end address is filled in at the top of app.js
   (or when the page address ends in ?demo). Every name, number and amount here is invented. Nothing is saved.
   It answers the same calls as the real back end, in the same shape, so the screens can be built and checked against it. */
let demoDb = null;
/**
 * The sample designs' pictures, drawn here when the app first asks for them: made up, no real design is kept in the repo.
 * Ruby (version 33): a 16 by 9 screen and a sticker page shaped like the board, 700 × 1600 on white, its top row narrower than
 * the page and its bottom sticker a different width, so the scale and the placing can be told from the board. Charlotte: a
 * screen that isn't 16 by 9. Gives back {mime, data} (data as base64).
 */
function sampleDesign(kind, dateLine) {
  const size = { "ruby-screen": [1920, 1080], "ruby-sticker": [700, 1600], "charlotte-screen": [1600, 1200], "aroha-sticker": [700, 1600] }[kind];
  const c = document.createElement("canvas"); c.width = size[0]; c.height = size[1];
  const x = c.getContext("2d"), W = size[0], H = size[1], sage = "#4F5D44", gold = "#B8975A";
  const say = (words, font, px, y, colour, most) => { let n = px; do { x.font = font.replace("@", n + "px"); n -= 4; } while (x.measureText(words).width > (most || W * 0.9) && n > 10); x.fillStyle = colour; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(words, W / 2, y); };
  if (kind === "ruby-screen") {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#859676"); g.addColorStop(1, "#5E6F51"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgba(255,253,248,.12)"; x.beginPath(); x.moveTo(560, H); x.lineTo(560, 420); x.arc(960, 420, 400, Math.PI, 0); x.lineTo(1360, H); x.fill();
    say("Ruby & James", "italic 600 @ Georgia, serif", 150, 450, "#FFFDF8"); say("Leave us a video message", "500 @ Georgia, serif", 56, 600, "#FFFDF8"); say(dateLine, "500 @ Georgia, serif", 40, 690, "rgba(255,253,248,.85)");
  } else if (kind === "ruby-sticker") {
    /* the Canva page: the top sticker at the top, the bottom sticker at the bottom, white between where the screen and phone go */
    x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, W, H);
    say("Leave us a video message", "italic 600 @ Georgia, serif", 60, 150, sage, 470); x.fillStyle = gold; x.fillRect(W / 2 - 100, 192, 200, 5);
    say("Ruby & James", "italic 600 @ Georgia, serif", 90, 1300, sage, 380); x.fillStyle = gold; x.fillRect(W / 2 - 130, 1352, 260, 4); say(dateLine, "500 @ Georgia, serif", 40, 1395, sage, 240);
  } else if (kind === "aroha-sticker") {
    /* version 35: a small made-up brand mark above the wording (the case a narrower sticker width is for), then the bottom sticker */
    x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#1F5F6B"; x.beginPath(); x.arc(W / 2 - 52, 96, 22, 0, 7); x.fill(); x.font = "800 30px Georgia, serif"; x.textAlign = "left"; x.textBaseline = "middle"; x.fillText("SAMPLE CO", W / 2 - 22, 98);
    say("Leave a message for Aroha", "italic 600 @ Georgia, serif", 60, 205, "#1F5F6B", 520);
    say("Aroha’s 30th", "italic 600 @ Georgia, serif", 90, 1310, "#1F5F6B", 420); say(dateLine, "500 @ Georgia, serif", 40, 1395, "#1F5F6B", 260);
  } else if (kind === "charlotte-screen") {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#1F2A44"); g.addColorStop(1, "#33426B"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    [[220, 260], [1380, 220], [300, 940], [1290, 980], [800, 160], [760, 1060]].forEach(([cx, cy], n) => { x.fillStyle = n % 2 ? gold : "rgba(255,253,248,.7)"; x.beginPath(); x.arc(cx, cy, 22, 0, 7); x.fill(); });
    say("Charlotte’s 30th", "800 @ Georgia, serif", 190, 560, gold); say("Leave a message for her", "500 @ Georgia, serif", 64, 720, "#FFFDF8");
  }
  const mime = /screen/.test(kind) ? "image/jpeg" : "image/png";
  return { mime, data: c.toDataURL(mime, 0.9).split(",")[1] };
}
/* Version 47: what Drive's text reading gives back for the made-up receipt photos, line by line as Google gives it: a short
   hardware receipt (each price on the line under its item), a long supermarket-style one (the price on the item's line), a
   blurry photo, and a photo that isn't a receipt. Every shop, item, amount and number here is invented. */
const SAMPLE_RECEIPTS = {
  short: ["SAMPLE HARDWARE", "Sample Park store", "Ph 09 555 0100", "TAX INVOICE", "GST No. 123-456-789", "{day} 10:42", "M6 TNUT ZINC 20PK", "$14.98", "DRILL BIT HSS 8MM", "$13.30",
    "SUBTOTAL", "$28.28", "TOTAL", "$28.28", "GST INCLUDED IN TOTAL $3.69", "EFTPOS $28.28", "Thank you for shopping with us"].join("\n"),
  long: ["Sample Supplies Ltd", "12 Sample Street, Sampletown", "Tax invoice", "{day}", "Gaffer tape 48mm x 25m 12.99", "Cable ties 300mm 100pk 8.49", "AA batteries 8pk 14.99",
    "Velcro strips 2.79", "Extension lead 10m 29.00", "Power board 4 outlet 19.98", "Cleaning cloths 3pk 6.50", "Screen wipes 40pk 7.99", "Zip bags large 4.20", "Marker pens 4pk 5.49",
    "Duct tape silver 9.99", "Hook and loop ties 6.40", "Packing tape 3.75", "Bubble wrap 1m x 5m 11.00", "Storage tub 40L 16.99", "Light globe LED 6.99", "Fuse 10A 2pk 3.50", "Spray bottle 4.99",
    "Subtotal 196.02", "Total 196.02", "Includes GST 25.57", "Visa 196.02", "Items sold 18"].join("\n"),
  blurry: ["S MP E HA DW R", "T0T L", "2 .2 ", "~~ ,; ::", "Th nk y u"].join("\n"),
  none: ["Leave us a video message", "Ruby & James", "Thank you for coming"].join("\n")
};
/* version 56: a refusal comes after the usual wait, as every other answer does. Given in the same instant, it reached Add an
   enquiry's sheet before the sheet had finished closing, and the close then emptied it (the real script always takes a moment). */
function demoServer(fn, arg) {
  try { return demoAnswer(fn, arg); } catch (x) { return new Promise((yes, no) => setTimeout(() => no(x), 350)); }
}
function demoAnswer(fn, arg) {
  const t = todayIso(), at = n => addDays(t, n), long = iso => { const p = dParts(iso); return p.d + " " + MONTHS[p.m] + " " + p.y; };
  const ref = (letters, n) => letters + "-" + String(n).padStart(4, "0");
  const told = msg => { const x = new Error(msg); x.told = true; return x; };
  if (!demoDb) {
    const far = dParts(at(62));
    /* version 51: a day in the month k months from this one (day d, or its last day), so the year wall's months hold what they should whatever today is */
    const mon = (k, d) => { const t = dParts(todayIso()), n = t.y * 12 + t.m + k, y = Math.floor(n / 12), m = n - y * 12; return isoOf(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())); };
    const day = { hours: "3", powerPoint: "Yes", setupTime: "", startTime: "", runningIt: "", venueConfirmed: "", powerSorted: "", feePaid: "", bondPaid: "", designApproved: "", startSet: "", packed: "", packedItems: "", notes: "" };
    const design = { customBoard: "", board: "", screen: "", canva: "", stickerPrinted: "", names: "", line2: "", defaultWording: "", thanksWording: "", colours: "", notes: "", photos: "", madeOn: "" };
    const bk = (row, inv, client, date, type, venue, pkg, price, more) => Object.assign({
      row, id: ref("B", row - 4), invoice: ref("INV", inv), client, date, type, venue, suburb: "", region: "Auckland", pkg, customPrice: price, cancelled: "", notes: "", gotInTouch: "", handle: "", cancelReason: "", refund: "", refundSent: "", cancelledOn: "",
      phone: "", email: "", insta: "", source: "", referredBy: "", hostHours: 0, noPowerPoint: "", eventDay: Object.assign({}, day), videos: {}, designs: Object.assign({}, design, { files: { screen: "", sticker: "", top: "", bottom: "" } })      /* each its own: the design's file ids (version 33: the screen and the sticker page; version 32's top and bottom empty) */
    }, more || {});
    const on = (b, eventDay, designs) => { Object.assign(b.eventDay, eventDay || {}); Object.assign(b.designs, designs || {}); return b; };
    const eq = (row, name, contact, type, date, message, status, what, bookingId, gotInTouch, handle, lastReached) => ({ row, received: at(-row), name, contact, type, date, message, status, what: what || "", bookingId: bookingId || "", gotInTouch: gotInTouch || "", handle: handle || "", lastReached: lastReached || "", lostReason: "", closedOn: "", lostNote: "", action: "", closedUntil: "", earlier: "" });
    const line = (days, said) => dParts(at(days)).d + " " + dParts(at(days)).mo + ": " + said;      /* version 72: one of the Earlier actions */
    const pay = (days, inv, amount, what) => ({ date: at(days), invoice: ref("INV", inv), amount, what, note: "", removed: "" });
    const cost = (days, what, type, amount, inv, more) => Object.assign({ date: at(days), what, type, amount, invoice: inv ? ref("INV", inv) : "", notes: "", removed: "", receipt: "", items: [], product: "" }, more || {});
    demoDb = {
      bookings: [
        /* version 53: City Expo's videos went and its clips are cleared, so its Next step is Ask for review; Olivia's videos
           haven't gone (Send videos) */
        bk(5, 1, "City Expo", at(-25), "Expo / show", "Showgrounds", "Market hire", 250, { videos: { sent: at(-22), clipsOk: "Yes" } }),
        bk(6, 2, "Olivia", at(-10), "Birthday", "Golf Resort", "Celebration hire", 910),
        /* version 41: Charlotte's booking email went and her deposit is in, so You're booked is ready to make; Tane has paid in full and his is a draft */
        on(bk(7, 3, "Charlotte", at(17), "Birthday", "City Hotel", "Celebration hire", 1150, { emailDraft: "sampledraft3", emailThread: "samplethread3", invoiceSent: at(-14), email: "charlotte@example.com", gotInTouch: "Email", notes: "Surprise for her partner: keep it off Instagram until the night\nGuests from 7pm, speeches at 8" }), { venueConfirmed: "Yes" }, { names: "Charlotte's 30th", files: { screen: "sampledesignfile000101", sticker: "", top: "", bottom: "" } }),
        on(bk(8, 4, "Tane Rewi", at(11), "Birthday", "Community Hall", "Celebration hire", 910, { email: "tane@example.com", emailDraft: "sampledraft4", emailThread: "samplethread4", invoiceSent: at(-16), bookedDraft: "samplebooked1", phone: "021 555 0101", suburb: "Henderson", gotInTouch: "Text or call", handle: "021 555 0101" }), { hours: "4", setupTime: "2:00 PM", runningIt: "Sara", venueConfirmed: "Yes", feePaid: "Yes", bondPaid: "Yes", designApproved: "Yes" }, { screen: "Style 4: Arch", board: "Style 1: Classic" }),
        /* version 39: Ruby and Mele's totals are the tracker's formula, so the invoice's lines add up to them (Ruby $1,170 + a 2-hour host $100 = $1,270,
           Mele $900 + battery power $90 = $990, as before). Glow Studio is kept wrong on purpose: an $80 travel fee its total leaves out ($990 against $910) */
        on(bk(9, 5, "Ruby Carter", at(24), "Wedding", "Valley Estate", "Forever", 1170, { priced: true, hostHours: 2, insta: "@sample.ruby", gotInTouch: "Instagram", handle: "@sample.ruby", source: "Instagram",
          notes: "Sara is doing the board design on Instagram: sage and cream\nWants the board near the arch, not by the bar\nCheck power with the venue (10 m cord)" }), { hours: "6", setupTime: "2:30 PM", startTime: "4:00 PM", runningIt: "Aadil and Sara", venueConfirmed: "Yes", powerSorted: "Yes", feePaid: "Yes", startSet: "Yes" },
          { names: "Ruby & James", line2: long(at(24)), defaultWording: "Leave us a video message", thanksWording: "Thank you for your message", colours: "Sage, Cream, Gold", notes: "Garden wedding, soft and elegant. Loves the arch at the venue. No pink.", photos: "sample", madeOn: at(-2),
            files: { screen: "sampledesignfile000001", sticker: "sampledesignfile000004", top: "", bottom: "" } }),
        on(bk(10, 6, "Hannah Reid", at(108), "Wedding", "Waikato", "Forever", 1305, { region: "Hamilton", phone: "021 555 0123", gotInTouch: "Text or call", handle: "021 555 0123",
          notes: "From the enquiry. Venue: Waikato. About 120 guests, a long evening, and asked whether the host can stay for the speeches as well as the first dance." }), { hours: "6" }),
        /* version 49: Mele's booking email went 10 days ago and her deposit isn't in, so the 7 days her date was held have ended */
        on(bk(11, 7, "Mele", at(150), "Engagement party", "", "Celebration hire", 900, { priced: true, noPowerPoint: "Yes", email: "mele@example.com", invoiceSent: at(-10), gotInTouch: "TikTok", handle: "@sample.mele" })),
        on(bk(12, 8, "Glow Studio (Mia)", at(9), "Brand / corporate", "To confirm, likely their studio", "Corporate half day", 910, { travelFee: 80, phone: "09 555 0100", gotInTouch: "Messenger", handle: "sample.glowstudio",
          notes: "Brand colours on the board: black and gold\nInvoice the studio, not Mia" }), { runningIt: "Aadil" }),
        bk(13, 9, "Kiri", at(20), "Birthday", "", "Celebration hire", 450, { cancelled: "Yes", cancelReason: "Changed plans", refund: 0, cancelledOn: at(-1) }),
        on(bk(14, 10, "Aroha", at(30), "Birthday", "Beach Club", "Celebration hire", 910, { email: "aroha@example.com", emailDraft: "sampledraft1", emailThread: "samplethread1", phone: "021 555 0166", gotInTouch: "Instagram", handle: "@sample.aroha" }), {},
          { stickerWidth: 450, files: { screen: "", sticker: "sampledesignfile000201", top: "", bottom: "" } }),      /* version 35: a sticker page with a mark above the wording, at 450 mm */
        /* version 37: a second booking on Tane Rewi's day, so the guestbooks show: Tane (INV-0004) has A, Priya B */
        /* version 40: Aroha's booking email is a draft in Gmail; Priya's went yesterday, so her deposit is due tomorrow */
        bk(15, 11, "Priya", at(11), "Birthday", "Sports Club", "Celebration hire", 450, { emailDraft: "sampledraft2", emailThread: "samplethread2", invoiceSent: at(-1), phone: "021 555 0188", gotInTouch: "Text or call", handle: "021 555 0188" }),
        /* version 51, the year wall: something this week, its deposit late (close in, everything was due 48 hours after its email);
           a month six on with four things in it, two bookings and an enquiry on one day (one waiting with its date held, one with
           its deposit in) and one booked with its bond still to pay; a wedding more than 12 months out, one 22 months out, one
           past the 24 months the keys show, and a free event done before the last twelve months */
        bk(16, 12, "Moana", at(2), "Birthday", "Sample Hall", "Celebration hire", 450, { invoiceSent: at(-4), email: "moana@example.com", gotInTouch: "Email" }),
        bk(17, 13, "Ella and Noah", mon(6, 12), "Wedding", "Sample Estate", "Forever", 1170, { invoiceSent: at(-2), email: "ellanoah@example.com", gotInTouch: "Email" }),
        bk(18, 14, "Grace", mon(6, 12), "Birthday", "Sample Club", "Celebration hire", 910, { invoiceSent: at(-6), gotInTouch: "Instagram", handle: "@sample.grace" }),
        bk(19, 15, "Liam", mon(6, 26), "Engagement party", "Sample Rooftop", "Celebration hire", 910, { invoiceSent: at(-9), gotInTouch: "Text or call", handle: "021 555 0111" }),
        bk(20, 16, "Aria and Ben", mon(14, 20), "Wedding", "Sample Vineyard", "Forever", 1170, { invoiceSent: at(-30), gotInTouch: "Instagram", handle: "@sample.ariaben" }),
        bk(21, 17, "Kate and Wiremu", mon(22, 14), "Wedding", "Sample Gardens", "Forever", 1170, { invoiceSent: at(-14), gotInTouch: "Email", email: "katewiremu@example.com" }),
        bk(22, 18, "Isla", mon(27, 6), "Wedding", "Sample Lodge", "Forever", 1170, { invoiceSent: at(-8), gotInTouch: "Instagram", handle: "@sample.isla" }),
        bk(23, 0, "Sample Community Fair", mon(-14, 5), "Expo / show", "Sample Park", "Free event", 0, { invoice: "", videos: { sent: mon(-14, 8), clipsOk: "Yes", review: "Google review" } }),      /* version 53: the one review logged */
        /* version 52, what needs him: a wedding booked and paid with its bond due tomorrow and four things to do (the bond, start
           time, design and sticker); a balance due in 5 days; a bond gone late (with four to do, 12 days out); an event 10 days out
           with two things still to do; and one with nothing left */
        on(bk(24, 19, "Losa and Tom", at(29), "Wedding", "Sample Chapel", "Forever", 1170, { invoiceSent: at(-40), gotInTouch: "Email", email: "losatom@example.com" }), { venueConfirmed: "Yes" }),
        bk(25, 20, "Sina", at(19), "Birthday", "Sample Bowls Club", "Celebration hire", 910, { invoiceSent: at(-10), gotInTouch: "Instagram", handle: "@sample.sina" }),
        on(bk(26, 21, "Ana", at(12), "Birthday", "Sample Marae", "Celebration hire", 450, { invoiceSent: at(-30), gotInTouch: "Text or call", handle: "021 555 0144" }), { venueConfirmed: "Yes" }),
        on(bk(27, 22, "Tia", at(10), "Engagement party", "Sample Boathouse", "Celebration hire", 910, { invoiceSent: at(-25), gotInTouch: "Email", email: "tia@example.com" }), { venueConfirmed: "Yes", designApproved: "Yes" }),
        on(bk(28, 23, "Nikau", at(45), "Birthday", "Sample Hall", "Celebration hire", 910, { invoiceSent: at(-20), gotInTouch: "Instagram", handle: "@sample.nikau" }), { venueConfirmed: "Yes", setupTime: "5:00 PM", startTime: "6:00 PM", designApproved: "Yes" }, { stickerPrinted: "Yes" }),
        /* version 67: a cancelled booking with its refund still to send, for the Cancelled list's second card */
        bk(29, 24, "Pania and Leo", at(40), "Wedding", "Sample Garden Venue", "Forever", 1170, { cancelled: "Yes", cancelReason: "Price", refund: 350, cancelledOn: at(-5), gotInTouch: "Email", email: "panialeo@example.com" })
      ],
      enquiries: [
        eq(2, "Rangi", "Instagram @sample.rangi", "Wedding", "", "", "Cancelled", "Cancelled"),
        /* version 59: call notes on two open enquiries (Tane and Lani), the rest without, so both show */
        Object.assign(eq(3, "Tane", "Phone 021 555 0142", "Birthday", MONTHS[far.m] + " " + far.y, "Venue: Henderson", "Open"),
          { action: "Still picking a venue. Text him", notes: "Date: Month only, " + MONTHS[far.m] + " " + far.y + "\nTime: afternoon, about 2 to 5\nVenue: Henderson\nPackage: \nSetup/Power: in the garage, power point by the door\nOther notes: a surprise 40th. Text, don’t call." }),
        /* version 72, the action line: Jess, and Maia and Leo, have none; Lani's is a long one, with two before it; Ella Morgan (a month
           and no day) is closed with no date, Theo until a day; and Hana, closed until today, opened again by herself */
        Object.assign(eq(4, "Daniel Marsh", "Phone 022 555 0177", "Birthday", long(at(4)), "Venue: Rooftop Bar", "Open", "", "", "Website form"), { action: "Wants Forever. Send the invoice" }),
        Object.assign(eq(5, "Lani Tuala", "Phone 021 555 0190", "Wedding", long(at(10)), "Venue: Garden Venue", "Open", "", "", "", "", at(-5)),
          { action: "Call again, no answer Thursday. Her mum is paying, so send the prices to them both and ask about the marquee", earlier: line(-2, "Send prices tonight") + "\n" + line(-5, "Call after 5pm"),
            notes: "Date: " + fmt(at(10)) + " " + dParts(at(10)).y + "\nTime: ceremony 10 to 11:30, then reception 1 to 4. Same day.\nVenue: Garden Venue. Reception in the marquee next door.\nPackage: leaning Keepsake, wants the highlight reel\nSetup/Power: \nOther notes: Mum is paying. Send prices tonight." }),
        eq(6, "Jess", "Instagram, example only", "Birthday", long(at(17)), "", "Open"),
        /* version 42: two far out, so the Enquiries list shows months apart: one with a month and no day */
        Object.assign(eq(8, "Sione Fifita", "Phone 021 555 0133", "Wedding", long(at(125)), "Venue: Sample Lodge", "Open", "", "", "", "", at(-1)), { action: "Asking his partner. Call him back" }),
        Object.assign(eq(9, "Ella Morgan", "Instagram @sample.ella", "Birthday", MONTHS[dParts(at(245)).m] + " " + dParts(at(245)).y, "", "Closed"), { action: "Date not set. Ask again" }),
        eq(7, "Hannah Reid", "Phone 021 555 0123", "Wedding", long(at(108)), "Venue: Waikato", "Waiting on deposit", "Moved to bookings", "B-0006"),
        /* version 51: an enquiry on the day both guestbooks are out, six months on (the wall's red "!" for that month) */
        Object.assign(eq(10, "Hana", "Instagram @sample.hana", "Birthday", long(mon(6, 12)), "", "Closed"), { action: "Said to call today", closedUntil: at(0) }),
        /* version 53, the Dashboard's "Catch people earlier": three lost in the last 90 days, two of them for a date under 30 days from when they came in.
           Version 55: Mereana and Fetu were cancelled with a reason and keep the day (Closed on); Josh and Rangi are older rows with neither */
        Object.assign(eq(11, "Mereana", "Instagram @sample.mereana", "Birthday", long(at(-20)), "", "Cancelled", "Cancelled"), { received: at(-40), lostReason: "Too short notice", closedOn: at(-38) }),
        Object.assign(eq(12, "Josh", "Phone 021 555 0155", "Engagement party", long(at(-45)), "", "Cancelled", "Cancelled"), { received: at(-60) }),
        Object.assign(eq(13, "Fetu", "Instagram @sample.fetu", "Wedding", long(at(80)), "", "Cancelled", "Cancelled"), { received: at(-20), lostReason: "Price", closedOn: at(-15) }),
        /* version 58: today's website form, a phone number and no venue yet, so booking it must keep the number and say "To be confirmed" */
        Object.assign(eq(14, "Maia and Leo", "Phone 021 555 0172", "Wedding", long(mon(11, 6)), "Venue: Not sure yet", "Open", "", "", "Website form"), { received: at(0) }),
        Object.assign(eq(15, "Theo", "Phone 021 555 0136", "Engagement party", long(at(88)), "", "Closed"), { received: at(-6), action: "Waiting on their venue", closedUntil: at(40) }),
        /* a month and no day in December and in January, the year's two ends; Marama has been reached, with no action written since */
        Object.assign(eq(16, "Marama", "Instagram @sample.marama", "Birthday", MONTHS[11] + " " + dParts(todayIso()).y, "", "Open", "", "", "", "", at(-4)), { received: at(-5) }),
        Object.assign(eq(17, "Pita", "Instagram @sample.pita", "Engagement party", MONTHS[0] + " " + dParts(mon(11, 1)).y, "", "Open"), { received: at(-2), action: "Picking a day. Ask on Monday" }),
        /* version 73, as the enquiry page sends them: an email with a WhatsApp line, one from overseas, and one with only an email (an
           apostrophe and digits in it, so it must never read as a phone number) */
        Object.assign(eq(18, "Isla and Finn", "isla.finn@example.com", "Wedding", long(at(131)), "Venue: Sample Vineyard, Matakana\nWhatsApp: 021 555 0100\nAbout 80 guests", "Open", "", "", "Website form"), { received: at(-1) }),
        Object.assign(eq(19, "Zara Quinn", "zara.quinn@example.com", "Birthday", long(at(101)), "Venue: Not sure yet\nWhatsApp: +61 412 555 010\nAbout 50 guests", "Open", "", "", "Website form"), { received: at(-3) }),
        Object.assign(eq(20, "Sam O’Sample", "sam.o'sample19950412@example.com", "Engagement party", long(at(94)), "Venue: Sample Hall", "Open", "", "", "Website form"), { received: at(-4) })
      ],
      payments: [
        pay(-45, 5, 240, "Hire"), pay(-40, 2, 240, "Hire"), pay(-36, 1, 250, "Hire"), pay(-30, 4, 240, "Hire"),
        pay(-20, 2, 670, "Hire"), pay(-20, 2, 250, "Bond in"), pay(-12, 3, 240, "Hire"), pay(-9, 4, 670, "Hire"), pay(-9, 4, 250, "Bond in"),
        pay(-7, 6, 240, "Hire"),      /* version 44: Olivia's bond hasn't gone back yet, so her past day shows the red ! */ pay(-5, 5, 1030, "Hire"),
        /* version 51: Grace's deposit; Liam paid in full (no bond yet); the far weddings' deposits */
        pay(-4, 14, 240, "Hire"), pay(-8, 15, 240, "Hire"), pay(-3, 15, 670, "Hire"), pay(-28, 16, 240, "Hire"), pay(-12, 17, 240, "Hire"), pay(-6, 18, 240, "Hire"),
        /* version 52: Losa and Tom paid in full (no bond yet); Sina's deposit; Ana paid in full (no bond, and it was due); Tia and Nikau paid with their bonds in */
        pay(-35, 19, 240, "Hire"), pay(-3, 19, 930, "Hire"), pay(-9, 20, 240, "Hire"), pay(-28, 21, 240, "Hire"), pay(-5, 21, 210, "Hire"),
        pay(-24, 22, 240, "Hire"), pay(-6, 22, 670, "Hire"), pay(-6, 22, 250, "Bond in"), pay(-18, 23, 240, "Hire"), pay(-2, 23, 670, "Hire"), pay(-2, 23, 250, "Bond in")
      ],
      expenses: [
        cost(-60, "Cable box", "Equipment", 250), cost(-52, "Monitor arm", "Equipment", 95), cost(-38, "Host for the day", "Contractor", 240),
        cost(-31, "Speaker", "Equipment", 240), cost(-23, "Advertising", "Marketing", 155, 0, { product: "General" }), cost(-16, "Vintage phone", "Equipment", 180),
        cost(-10, "Board sticker, A2", "Running costs", 150, 2, { product: "Guestbook 1" }), cost(-5, "Website hosting", "Software", 45), cost(-5, "Cloud storage", "Software", 50),
        cost(-4, "Light easel", "Equipment", 445),
        /* version 47: receipts. Made-up links (no real Drive link is kept in the repo): one with its items, one for a client, and one
           whose link is in its Notes, as the tracker's drop saw was before the Receipt column */
        cost(-1, "Sample Hardware: M6 T-nuts, 8 mm drill bit", "Equipment", 28.28, 0, { receipt: "https://example.com/sample-receipts/t-nuts", notes: "For the board base",
          items: [{ what: "M6 T-nuts, pack of 20", amount: 14.98 }, { what: "8 mm drill bit", amount: 13.3 }] }),
        cost(-2, "Board sticker, A1", "Running costs", 28, 4, { receipt: "https://example.com/sample-receipts/sticker" }),
        cost(-3, "Drop saw", "Equipment", 160, 0, { notes: "Receipt: https://example.com/sample-receipts/drop-saw" })
      ],
      lists: {
        "Event type": ["Wedding", "Engagement party", "Birthday", "Anniversary", "Baby shower", "Other celebration", "Brand / corporate", "Expo / show", "Market / fair"],
        "Region": ["Auckland", "Hamilton", "Waikato (other)"], "How they found us": ["Instagram", "Referral", "Repeat client", "Website"], "Yes": ["Yes"],
        "Expense type": ["Equipment", "Running costs", "Marketing", "Software", "Contractor"], "Payment type": ["Hire", "Bond in", "Bond back"],
        "Got in touch by": ["Instagram", "Messenger", "WhatsApp", "TikTok", "Text or call", "Email", "Website form"],
        /* version 55: the lists the four new questions offer (version 56: the Review list as the real tracker's) */
        "Lost reason": ["Too short notice", "Went quiet", "Price", "Date already taken", "Chose someone else", "Other"],
        "Product": ["Guestbook 1", "Guestbook 2", "Photo booth", "General"],
        "Review": ["Google review", "Instagram", "Written testimonial", "Video testimonial", "None yet"],
        /* version 59: the lines the call notes open with */
        "Call notes": ["Date", "Time", "Venue", "Package", "Setup/Power", "Other notes"]
      },
      /* name, who it is for, price, hours, takes a bond, days before the event the balance is due, deposit */
      /* the Prices tab in tracker v3's shape (version 34, from the real tab's layout and wording), as it is after 9 Dec 2026
         (version 48): eleven packages in rows 6 to 16, Milestone in row 15 (a row inserted above Keepsake), a note straight after
         them (no empty row), the Extras table with its heading row in row 19, the booking terms from row 28. Every deposit is an
         amount ($400 for corporate), Celebration hire is 2 hours, Heirloom no longer includes battery power.
         [name, for, price, hours, bond, balance due (days before), deposit, extra hour price, the extras it includes (H to N)] */
      packs: [["Classic", "Weddings", 550, 3, "Yes", 28, "$200", 100], ["Forever", "Weddings", 795, 6, "Yes", 28, "$200", 100, ["Highlight reel", "Custom board"]],
        ["Heirloom", "Weddings", 1250, 8, "Yes", 28, "$200", 100, ["Highlight reel", "Custom board", "Host"]],
        ["Celebration hire", "Birthdays & celebrations", 450, 2, "Yes", 14, "$200", 100], ["Market hire", "Markets & fairs", 750, 4, "No", 14, "$200", 150, ["Host"]],
        ["Corporate half day", "Corporate (30% deposit)", 1450, 4, "No", 28, "$400", 180, ["Custom board", "Host"]],
        ["Corporate full day", "Corporate (30% deposit)", 2200, 8, "No", 28, "$400", 180, ["Highlight reel", "Custom board", "Host"]],
        ["Corporate full day+", "Corporate (30% deposit)", 2800, 8, "No", 28, "$400", 180, ["Highlight reel", "Custom board", "Host"]],
        ["Custom", "Anything else: type the price on the booking", "", "", "No", 14, "", "", ["Highlight reel", "Custom board", "No power point needed", "Second event", "Host", "Extra hour", "Extra day"]],
        ["Milestone", "Birthdays & celebrations", 995, 6, "Yes", 14, "$200", 100, ["Highlight reel", "Custom board", "Host"]],
        ["Keepsake", "Birthdays & celebrations", 650, 3, "Yes", 14, "$200", 100, ["Highlight reel", "Custom board"]]],
      /* the Extras table; version 48's Offered? column says No beside battery power ("No power point needed"), so a new booking can't pick it */
      extras: [["Extra", "Price", "Per", "Offered?"], ["Highlight reel", "$150", "each", ""], ["Custom board design & screen", "$120", "each", ""], ["No power point needed", "$90", "each", "No"],
        ["Second event (weddings)", "$450", "each", ""], ["Host", "$50", "per hour", ""], ["Extra hour (default)", "$100", "per hour", ""], ["Extra day (corporate)", "$1500", "per day", ""]],
      terms: [["Booking terms", ""], ["Term", "Amount"], ["Smallest deposit (marks Booked)", "$150"], ["Refundable bond", "$250"], ["Old 7-day terms (up to invoice no.)", "5"],
        ["Date held for (days)", "1"],      /* version 49: until the deposit is in, the date is held this many days after the booking email goes */
        ["The Deposit column is a reminder for invoicing. A booking shows as Booked once the smallest deposit above is in.", ""]],
      photos: {}, photoCount: 0,
      /* the sample designs (version 33): Ruby has both (the screen and a sticker page), Charlotte the screen only, the rest none.
         Pictures are drawn when asked for */
      /* each picture sits in its client's designs folder (row), as Aadil downloads the Canva pages there (version 36) */
      designFiles: { sampledesignfile000001: { draw: "ruby-screen", added: at(-3), row: 9, name: "Ruby screen.jpg" }, sampledesignfile000004: { draw: "ruby-sticker", added: at(-2), row: 9, name: "Ruby sticker page.png" },
        sampledesignfile000101: { draw: "charlotte-screen", added: at(-1), row: 7, name: "Charlotte screen.jpg" }, sampledesignfile000201: { draw: "aroha-sticker", added: at(-1), row: 14, name: "Aroha sticker page.png" },
        sampledesignfile000301: { draw: "ruby-screen", added: at(-4), row: 10, name: "Canva screen.jpg" }, sampledesignfile000302: { draw: "ruby-sticker", added: at(-1), row: 10, name: "Canva sticker page.png" } },
      designBoards: {}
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
  const PACKING = ["Top board", "Bottom board", "Base", "Laptop and charger", "Camera", "Monitor", "Light", "Vintage phone", "Speaker", "Cable box", "10 m extension cord"];      /* no table message cards (version 48) */
  const db = demoDb, of = (rows, inv, what) => rows.filter(p => !p.removed && p.invoice === inv && (!what || p.what === what)).reduce((s, p) => s + p.amount, 0);
  const next = list => Math.max(0, ...list) + 1;
  /* version 55 (audit finding 3), as typed_ in Code.gs: what is typed in the app is kept as the Phone box keeps it (a leading
     "+" stays), and a value starting with "=" is refused, as checkValue_ does */
  const typed = (v, most) => String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, most);
  const noFormula = (heading, v) => { if (String(v).charAt(0) === "=") throw told(heading + " cannot start with an equals sign."); return v; };
  /* Notes, one a line (version 30), as noteLines_ in Code.gs: each line kept as typed, empty lines dropped */
  const noteLines = v => noFormula("Notes", (Array.isArray(v) ? v.map(String) : String(v == null ? "" : v).split(/\r?\n/)).map(l => typed(l, 1000)).filter(Boolean).join("\n").slice(0, 5000).trim());
  /* version 55: a heading the tracker doesn't have yet (demoDb.missing, for checking) is left out of a save, and the answer says so */
  const skipped = [], hasHeading = h => !(db.missing || []).includes(h);
  const fromList = (name, v) => { if (v && !(db.lists[name] || []).includes(v)) throw told("\"" + v + "\" is not an option for " + name + " on the Settings tab."); return v; };      /* as the tracker's dropdowns: on the list, or empty */
  /* as closeWrites_ in Code.gs: a cancel keeps why and the day (with an Undo, the day it had), and the words typed with Other
     (version 66); any other status empties all three */
  const closeLost = (q, status, a) => {
    const cancelled = status === "Cancelled", back = a.keep && typeof a.closedOn === "string" && (a.closedOn === "" || /^\d{4}-\d{2}-\d{2}$/.test(a.closedOn));
    const reason = cancelled ? fromList("Lost reason", typed(a.reason, 120)) : "", closed = cancelled ? (back ? a.closedOn : t) : "";
    const note = cancelled ? noFormula("Lost reason note", typed(a.note, 200)) : "";
    if (hasHeading("Lost reason")) q.lostReason = reason; else if (reason) skipped.push("Lost reason");
    if (hasHeading("Closed on")) q.closedOn = closed; else if (closed) skipped.push("Closed on");
    if (hasHeading("Lost reason note")) q.lostNote = note; else if (note) skipped.push("Lost reason note");
    q.closedUntil = a.until || "";                                 /* version 72: only the label, and an Undo, send one */
  };
  /* the tracker's Deposit formula (version 20): up to INV-0008 the first $150; otherwise the package's Deposit words, or for
     Custom the deposit of the packages for the same kind of event; a share of the total is rounded to the nearest $50 */
  const price = b => b.priced ? formulaTotal(b) : num(b.customPrice) || num((db.packs.find(p => p[0] === b.pkg) || [])[2]);
  /* the tracker's Total formula (Money!O Package price, P Extras, Q Total), for a booking made through the "Client is keen" form
     (version 34): the custom price or the package's price; each extra ticked on Money whose cell in the package's row is empty, at
     its Extras price (rows named by how they start); host hours, extra days and extra hours likewise, extra hours at the package's
     own Extra hour price or the Extras "Extra hour" row; plus the travel fee, less the discount. The sample bookings before it
     keep their totals as they were written. */
  function formulaTotal(b) {
    const pk = db.packs.find(p => p[0] === b.pkg) || [], inc = re => (pk[8] || []).some(h => re.test(h)), at = re => { const x = db.extras.find((x, i) => i && re.test(x[0])); return x ? num(String(x[1]).replace(/[^\d.]/g, "")) : 0; };
    const ticked = (v, re) => v === "Yes" && !inc(re) ? at(re) : 0, per = (n, re, price) => inc(re) ? 0 : num(n) * price;
    return (b.customPrice !== "" && b.customPrice != null && num(b.customPrice) ? num(b.customPrice) : num(pk[2])) + ticked(b.highlight, /^highlight reel/i) + ticked(b.customBoard, /^custom board/i) + ticked(b.noPowerPoint, /^no power point/i) +
      ticked(b.secondEvent, /^second event/i) + per(b.hostHours, /^host\b/i, at(/^host\b/i)) + per(b.extraDays, /^extra days?\b/i, at(/^extra days?\b/i)) +
      per(b.extraHours, /^extra hours?\b/i, pk[7] !== "" && pk[7] != null ? num(pk[7]) : at(/^extra hours?\b/i)) + num(b.travelFee) - num(b.discount);
  }
  function formulaDeposit(b) {
    if (/^free event$/i.test(b.pkg || "")) return 0;                /* version 46: a free event has no deposit (the tracker change asked for) */
    if (+b.invoice.slice(4) <= 8) return Number(db.terms.find(t => /smallest deposit/i.test(t[0]))[1].replace(/[^\d.]/g, ""));
    let words = (db.packs.find(p => p[0] === b.pkg) || [])[6];
    if (!words) { const kind = kindOfType(b.type), same = db.packs.filter(p => p[6] && kind && kindOfPackage({ for: p[1] }) === kind).map(p => p[6]).filter((w, i, a) => a.indexOf(w) === i); words = same.length === 1 ? same[0] : ""; }
    const share = /(\d+)\s*%/.exec(words || "");
    return share ? Math.round(price(b) * share[1] / 100 / 50) * 50 : words ? firstNumber(words) : "";
  }
  /* the Status formula (version 20): Cancelled, Date needed, then the hire money: Booked once it is all in (Done after the event
     day), Deposit received once the deposit is in, otherwise Waiting on deposit */
  function formulaStatus(b) {
    const got = of(db.payments, b.invoice, "Hire"), total = price(b);
    return b.cancelled === "Yes" ? "Cancelled" : !b.date ? "Date needed" : /^free event$/i.test(b.pkg || "") ? (b.date < t ? "Done" : "Booked")      /* version 46: the tracker change asked for */
      : total > 0 && got >= total ? (b.date < t ? "Done" : "Booked")
      : got > 0 && got >= (num(formulaDeposit(b)) || 0) ? "Deposit received" : "Waiting on deposit";
  }

  /* ---------- the calls ---------- */
  /* for checking the screens (version 47): demoDb.fail[fn] = "net" (no answer) or a reason makes the next such call fail once;
     demoDb.slow[fn] = milliseconds makes each such call that much slower */
  if (db.fail && db.fail[fn]) { const why = db.fail[fn]; delete db.fail[fn]; return new Promise((yes, no) => setTimeout(() => no(why === "net" ? new Error("") : told(why)), 300)); }
  /* version 50: demoDb.lose[fn] = true makes the next such call save, then lose its answer on the way back (a dropped connection) */
  if (db.lose && db.lose[fn]) { delete db.lose[fn]; return demoServer(fn, arg).then(() => { throw new Error(""); }); }
  const wait = (db.slow && db.slow[fn]) || 0;
  if (wait) { const was = db.slow[fn]; delete db.slow[fn]; return new Promise(done => setTimeout(done, wait)).then(() => { const res = demoServer(fn, arg); db.slow = db.slow || {}; db.slow[fn] = was; return res; }); }
  /* version 59: an enquiry's call notes, as saveEnquiryNotes_ in Code.gs: only the Notes cell; when it no longer holds what the
     page last read (was), nothing is written and the answer is the cell's text. The answer has no data */
  if (fn === "saveEnquiryNotes") {
    const q = db.enquiries.find(x => x.row === arg.row); if (!q) throw told("That enquiry is no longer there. Press Refresh.");
    if (q.name !== arg.name) throw told("The enquiries have moved. Press Refresh and try again.");
    if (!hasHeading("Notes")) throw told("The Enquiries tab is missing its \"Notes\" heading. Nothing was changed. Tell Aadil.");
    const text = noteText(arg.notes), now = q.notes || "";
    if (text.length > NOTE_MOST) throw told("Notes can hold 5,000 characters at most, and these have " + text.length.toLocaleString("en-NZ") + ". Nothing was saved.");
    noFormula("Notes", text);
    const res = now === text ? { notes: text } : now !== String(arg.was == null ? "" : arg.was) ? { conflict: true, notes: now } : (q.notes = text, { notes: text });
    return new Promise(done => setTimeout(() => done(res), 350));
  }
  /* version 72: the action line, as saveAction_ in Code.gs: only what the line said before the visit, and what another phone wrote
     that this page hadn't seen, go to Earlier actions, newest first. The answer has no data */
  if (fn === "saveAction") {
    const q = db.enquiries.find(x => x.row === arg.row); if (!q) throw told("That enquiry is no longer there. Press Refresh.");
    if (q.name !== arg.name) throw told("The enquiries have moved. Press Refresh and try again.");
    const text = noFormula("Action", typed(arg.action, ACT_MOST)), now = q.action, other = [text, arg.was].concat(arg.mine).includes(now) ? "" : now;
    const line = said => dParts(t).d + " " + dParts(t).mo + ": " + said, lines = q.earlier.split("\n").filter(Boolean);
    if (text === arg.start && lines[0] === line(arg.start)) lines.shift();
    [arg.start, other].forEach(said => { if (said && said !== text && !lines.includes(line(said))) lines.unshift(line(said)); });
    q.action = text; q.earlier = lines.slice(0, 20).join("\n"); if (eqAgain(q)) Object.assign(q, { status: "Open", closedUntil: "" });
    const res = { action: text, earlier: q.earlier, status: q.status, closedUntil: q.closedUntil, other };
    return new Promise(done => setTimeout(() => done(res), 350));
  }
  /* version 68: Gmail's labels follow a save that changes a stage; the demo only notes it was asked */
  if (fn === "followGmail") { (db.followed = db.followed || []).push(arg); return new Promise(done => setTimeout(() => done({ ok: true }), 200)); }
  let id = "", invoice = "", row = 0, more = {};
  const SOURCES = db.lists["Got in touch by"];
  const enquirySource = q => { if (q.gotInTouch) return { source: q.gotInTouch, handle: q.handle };
    const insta = /^instagram\s+(@\S+)/i.exec(q.contact), phone = /^phone\s+([\d\s()+-]{7,})$/i.exec(q.contact);
    return insta ? { source: "Instagram", handle: insta[1] } : phone ? { source: "Text or call", handle: phone[1].trim() } : { source: "", handle: "" }; };
  const blank = { phone: "", email: "", insta: "", source: "", referredBy: "", suburb: "", region: "", pkg: "", customPrice: 0, cancelled: "", notes: "", gotInTouch: "", handle: "", cancelReason: "", refund: "", refundSent: "", hostHours: 0, noPowerPoint: "", eventDay: { hours: "3" }, videos: {}, designs: {} };
  const book = fields => { row = next(db.bookings.map(b => b.row)); id = ref("B", row - 4); invoice = ref("INV", next(db.bookings.map(b => +b.invoice.slice(4)))); const pk = db.packs.find(p => p[0] === fields.pkg), hours = pk && pk[3] !== "" ? pk[3] + num(fields.extraHours) : 3;      /* as the tracker's Event day Hours: the package's hours and any extra hours (version 48) */
    db.bookings.push(Object.assign({}, blank, { row, id, invoice, eventDay: { hours: String(hours) }, videos: {}, designs: {} }, fields)); };
  /* version 50: a save sent again with its once id is answered from the first time and writes nothing, as once_ in Code.gs does */
  const onceKey = arg && typeof arg.once === "string" && arg.once.length >= 8 ? arg.once : "", kept = onceKey && db.onceKept && db.onceKept[onceKey];
  if (kept) { id = kept.id; invoice = kept.invoice; row = kept.row; more = Object.assign({}, kept.more, { again: true }); }
  else if (fn === "setEnquiryStatus") {
    const q = db.enquiries.find(x => x.row === arg.row && x.name === arg.name); if (!q) throw told("That enquiry is no longer there. Press Refresh.");
    if (q.what === "Moved to bookings" || q.bookingId) throw told("This enquiry is already booking " + (q.bookingId || "on the Clients tab") + ". Change it on the Clients tab.");
    q.status = arg.status; q.what = arg.status === "Cancelled" ? "Cancelled" : ""; q.bookingId = "";
    closeLost(q, arg.status, arg);
    if (arg.status === "Waiting on deposit") {
      const from = enquirySource(q);
      book({ client: q.name, date: arg.eventDate || parseLoose(q.date) || "", phone: (/^Phone\s+(.+)/.exec(q.contact) || [])[1] || "", insta: (/^Instagram\s+(.+)/.exec(q.contact) || [])[1] || "", type: q.type, venue: ((/venue:\s*([^\n]+)/i.exec(q.message) || [])[1] || "").trim(), gotInTouch: from.source, handle: from.handle });
      q.what = "Moved to bookings"; q.bookingId = id;
    }
  } else if (fn === "reachedOut") {
    /* as reachedOut_ in Code.gs (version 44): today, or with restore, what was there before (Undo) */
    const q = db.enquiries.find(x => x.row === arg.row); if (!q) throw told("That enquiry is no longer there. Press Refresh.");
    if (q.name !== arg.name) throw told("The enquiries have moved. Press Refresh and try again.");
    const restoring = "restore" in arg, text = restoring ? String(arg.restore || "") : t;
    if (!restoring && (q.what || q.bookingId)) throw told("This enquiry is closed, so there is no one to follow up.");
    if (text && !/^\d{4}-\d{2}-\d{2}$/.test(text)) throw told("Last reached out needs a date.");
    more = { lastReached: text, was: q.lastReached || "" }; q.lastReached = text;
  } else if (fn === "addBooking") {
    const f = arg.fields || arg, q = arg.fields && arg.enquiry ? db.enquiries.find(x => x.row === arg.enquiry.row && x.name === arg.enquiry.name) : null;
    if (arg.fields && arg.enquiry && !q) throw told("The enquiries have moved. Press Refresh and try again.");
    if (q && (q.what === "Moved to bookings" || q.bookingId)) throw told("This enquiry is already booking " + (q.bookingId || "on the Clients tab") + ".");
    const free = !!(arg.fields && arg.free);                       /* version 46: as newBooking_ in Code.gs */
    if (free && Object.keys(f).some(k => ["Custom price", "Highlight reel", "Custom board and screen", "No power point", "Second event", "Host hours", "Extra hours", "Extra days", "Travel fee", "Discount"].includes(k) && String(f[k]).trim())) throw told("A free event has no price or extras.");
    if (free && f["Package"] && !/^free event$/i.test(f["Package"])) throw told("A free event has no package.");
    if (free && !f["Event date"]) throw told("A free event needs its date.");
    const hold = String(f.holdUntil || "").trim();                 /* version 69: the deposit's due day picked at Book, as addBooking_ */
    if (hold && (free || !/^\d{4}-\d{2}-\d{2}$/.test(hold))) throw told(free ? "A free event has no deposit to be due." : "Pick the day the deposit is due.");
    if (hold && /^\d{4}-\d{2}-\d{2}$/.test(f["Event date"] || "") && hold > f["Event date"]) throw told("The deposit can’t be due after the event.");
    fromList("How they found us", f["How they found us"]);
    if (f["Custom price"] && !/^custom$/i.test(f["Package"] || "")) throw told("A custom price is only for the Custom package.");
    const from = q ? enquirySource(q) : { source: "", handle: "" };
    const times = arg.fields && arg.times ? arg.times : {};
    Object.keys(times).forEach(k => { if (!["Setup time", "Start time"].includes(k)) throw told("\"" + k + "\" is not a time this app may change."); if (times[k] !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(times[k])) throw told(k + " needs a time."); });
    book({ client: f["Client name"], date: f["Event date"], phone: f["Phone"] || "", email: f["Email"] || "", insta: f["Instagram"] || "", source: f["How they found us"] || "", type: f["Event type"] || "", venue: f["Venue"] || "", suburb: f["Suburb"] || "", region: f["Region"] || "", pkg: f["Package"], customPrice: num(f["Custom price"]), notes: noteLines(f["Notes"]),
      gotInTouch: f["Got in touch by"] || from.source, handle: f["Handle or number"] || from.handle,
      /* version 34: the Money tab's extras, so its total is the tracker's own sum (formulaTotal), and the start time on Event day */
      priced: true, highlight: f["Highlight reel"] || "", customBoard: f["Custom board and screen"] || "", noPowerPoint: f["No power point"] || "", secondEvent: f["Second event"] || "",
      hostHours: num(f["Host hours"]), extraHours: num(f["Extra hours"]), extraDays: num(f["Extra days"]), travelFee: num(f["Travel fee"]), discount: num(f["Discount"]) });
    if (free) { const made = db.bookings[db.bookings.length - 1]; made.pkg = "Free event"; made.invoice = ""; made.priced = false; invoice = ""; }      /* no invoice number used */
    if (hold) db.bookings[db.bookings.length - 1].holdUntil = hold;
    if (times["Start time"]) { const tp = times["Start time"].split(":").map(Number); db.bookings[db.bookings.length - 1].eventDay.startTime = (tp[0] % 12 || 12) + ":" + String(tp[1]).padStart(2, "0") + (tp[0] < 12 ? " AM" : " PM"); }      /* as a sheet shows a time */
    if (q) { q.status = "Waiting on deposit"; q.what = "Moved to bookings"; q.bookingId = id; closeLost(q, q.status, {}); }
  } else if (fn === "createBookingDraft") {
    /* version 40: the draft in Gmail (here: remembered only); one per client, the old one deleted first when he says so. Never sent */
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    if (db.gmail === false) throw told("Gmail isn’t approved yet. Ask Claude chat for the two-minute steps.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email || "")) throw told("This booking has no email on the tracker. Add it in Details first.");
    if (b.emailDraft && !arg.replace) return new Promise(done => setTimeout(() => done({ exists: true, draft: b.emailDraft }), 350));
    db.drafts = db.drafts || [];
    if (b.emailDraft) db.drafts.push({ deleted: b.emailDraft });
    b.emailDraft = "sampledraft" + (100 + db.drafts.length); b.emailThread = "samplethread" + (100 + db.drafts.length);
    if (arg.by === 1 || arg.by === 2) b.emailBy = String(arg.by);      /* version 69: who signed it */
    db.drafts.push({ made: b.emailDraft, to: b.email, subject: arg.subject, by: arg.by, html: arg.html, plain: arg.plain, files: (arg.files || []).map(f => f.name) });
    more = { draft: b.emailDraft, thread: b.emailThread };
  } else if (fn === "createBookedDraft") {
    /* version 41: the You're booked draft: a reply in the booking email's thread once that went, or a new draft. Never sent */
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    if (db.gmail === false) throw told("Gmail isn’t approved yet. Ask Claude chat for the two-minute steps.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email || "")) throw told("This booking has no email on the tracker. Add it in Details first.");
    if (b.bookedDraft && !arg.replace) return new Promise(done => setTimeout(() => done({ exists: true, draft: b.bookedDraft }), 350));
    db.drafts = db.drafts || [];
    if (b.bookedDraft) db.drafts.push({ deleted: b.bookedDraft });
    const reply = !!(b.emailThread && b.invoiceSent);
    b.bookedDraft = "samplebooked" + (100 + db.drafts.length); b.bookedSent = "";
    db.drafts.push({ made: b.bookedDraft, reply, to: b.email, subject: arg.subject, html: arg.html, plain: arg.plain, files: (arg.files || []).map(f => f.name) });
    more = { draft: b.bookedDraft, thread: reply ? b.emailThread : "samplethreadbooked", reply };
  } else if (fn === "addEnquiry") {
    /* as addEnquiry_ in Code.gs (version 28): a new row at the bottom of Enquiries, Received today, Status Open */
    const f = arg.fields || arg, ALLOWED = ["Name", "Got in touch by", "Handle or number", "Event type", "Event date", "Message"];
    Object.keys(f).forEach(k => { if (!ALLOWED.includes(k)) throw told("\"" + k + "\" is not a column this app may change."); });
    if (!String(f["Name"] || "").trim()) throw told("An enquiry needs a name.");
    if (f["Got in touch by"] && !SOURCES.includes(f["Got in touch by"])) throw told("\"" + f["Got in touch by"] + "\" is not an option for Got in touch by on the Settings tab.");
    if (f["Event type"] && !db.lists["Event type"].includes(f["Event type"])) throw told("\"" + f["Event type"] + "\" is not an option for Event type on the Settings tab.");
    if (f["Event date"] && !/^\d{4}-\d{2}-\d{2}$/.test(f["Event date"])) throw told("Event date needs a date.");
    row = next(db.enquiries.map(q => q.row));
    db.enquiries.push({ row, received: t, name: String(f["Name"]).trim(), contact: "", type: f["Event type"] || "", date: f["Event date"] || "", message: String(f["Message"] || "").trim(), status: "Open", what: "", bookingId: "", lastReached: "", action: "", closedUntil: "", earlier: "",
      gotInTouch: f["Got in touch by"] || "", handle: noFormula("Handle or number", typed(f["Handle or number"], 80)) });
  } else if (fn === "readReceipt") {
    /* version 47: Drive's text reading, made up. Which text comes back goes by the photo's file name: "long", "blurry" and
       "not-a-receipt" (or "cat") give those; any other photo reads as a short hardware receipt dated yesterday */
    if (!/^image\/(jpeg|png|webp)$/.test(arg.mime || "")) throw told("That file is not a picture the app can use. Try a JPG or a PNG.");
    const n = String(arg.name || "").toLowerCase(), d = dParts(at(-1)), day = String(d.d).padStart(2, "0") + "/" + String(d.m + 1).padStart(2, "0") + "/" + d.y;
    let text = SAMPLE_RECEIPTS.short.replace("{day}", day);
    if (/long/.test(n)) text = SAMPLE_RECEIPTS.long.replace("{day}", d.d + " " + MO[d.m] + " " + d.y);
    else if (/blur/.test(n)) text = SAMPLE_RECEIPTS.blurry;
    else if (/not-a-receipt|cat/.test(n)) text = SAMPLE_RECEIPTS.none;
    return new Promise(done => setTimeout(() => done({ text }), 900));
  } else if (fn === "receiptThumb") {
    /* version 70: as receiptThumb_ in Code.gs, a small picture only for the link in that row's Receipt column (not one in its
       Notes), and none when Drive has none (here, the sticker's). Drawn here, made up: receipt paper with a few lines on it */
    const x = db.expenses[Number(arg.row) - 5];
    if (!x || !x.receipt || x.receipt === "pending" || x.receipt !== arg.link || /sticker/.test(x.receipt)) return new Promise(done => setTimeout(() => done(null), 500));
    const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = 120; c.height = 160;
    g.fillStyle = "#3A3B3F"; g.fillRect(0, 0, 120, 160); g.fillStyle = "#F4EFE2"; g.fillRect(18, 8, 84, 144);
    g.fillStyle = "#9C968A"; [24, 40, 50, 60, 70, 80, 96, 112, 128].forEach((y, k) => g.fillRect(28, y, k === 0 ? 64 : k % 3 === 2 ? 40 : 56, k === 0 ? 6 : 3));
    return new Promise(done => setTimeout(() => done({ mime: "image/png", data: c.toDataURL("image/png").split(",")[1] }), 700));
  } else if (fn === "addExpense" || fn === "saveExpense") {
    /* as addExpense_ and saveExpense_ in Code.gs (version 47): the date on the receipt, its items, and the photo kept in "Drive" */
    const date = String(arg.date || t), what = String(arg.what || "").trim(), items = (arg.items || []).filter(x => x && (String(x.what || "").trim() || x.amount != null)).map(x => ({ what: String(x.what || "").trim() || "Item", amount: x.amount == null || x.amount === "" ? null : num(x.amount) }));
    if (!what) throw told("An expense needs a few words on what it was.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw told("The date on the receipt needs to be a date.");
    if (!(num(arg.amount) > 0)) throw told("An expense needs an amount above zero.");
    if (!arg.type) throw told("An expense needs a type.");
    if (arg.invoice && !db.bookings.some(b => b.invoice === arg.invoice)) throw told("No booking has the invoice number " + arg.invoice + ". Press Refresh and try again.");
    if (arg.receipt && !/^image\/(jpeg|png|webp)$/.test(arg.receipt.mime || "")) throw told("That file is not a picture the app can use. Try a JPG or a PNG.");
    db.receiptCount = (db.receiptCount || 0) + 1;
    const link = arg.receipt ? "https://example.com/sample-receipts/new-" + db.receiptCount : "";
    const now = { date, what, type: arg.type, amount: num(arg.amount), invoice: arg.invoice || "", notes: String(arg.notes || ""), items };
    if ("product" in arg) { const product = fromList("Product", typed(arg.product, 60)); if (hasHeading("Product")) now.product = product; else if (product) skipped.push("Product"); }      /* version 55: only when the page sends it */
    if (fn === "addExpense") {
      db.expenses.push(Object.assign({ removed: "", receipt: link, product: "" }, now));
      row = 5 + db.expenses.length - 1; more = { rows: [row] };
    } else {
      const x = db.expenses[arg.row - 5], was = arg.was || {};
      if (!x || Math.abs(x.amount - num(was.amount)) > 0.004 || (x.invoice || "") !== (was.invoice || "") || x.what !== was.what) throw told("The Expenses tab has changed since the app read it. Press Refresh and try again.");
      if (x.removed) throw told("This expense has been removed, so it can’t be changed.");
      const inNotes = /(?:^|\s)Receipt:\s*(https?:\/\/\S+)/i.exec(x.notes || "");
      Object.assign(x, now, { receipt: link || x.receipt || (inNotes ? inNotes[1] : "") });
      row = arg.row; more = { note: "" };
    }
    if (arg.receipt) more.slower = 800;          /* a photo takes longer to send */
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
      if (arg.status && !["Open", "Closed", "Waiting on deposit", "Cancelled"].includes(arg.status)) throw told("\"" + arg.status + "\" is not an enquiry status on the Settings tab.");
      if (arg.status && (q.what === "Moved to bookings" || q.bookingId)) throw told("This enquiry is already booking " + (q.bookingId || "on the Clients tab") + ".");
      if (!arg.status && !arg.source) throw told("There is nothing to save.");
      if (arg.source) { q.gotInTouch = arg.source.source || ""; q.handle = noFormula("Handle or number", typed(arg.source.handle, 80)); }
      if (arg.status) {
        q.status = arg.status; q.what = arg.status === "Cancelled" ? "Cancelled" : ""; q.bookingId = "";
        closeLost(q, arg.status, { reason: arg.reason });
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
      /* version 67: a set back, and the Undo of one (a cancel with keep: the days as they were, '' for none), as saveClient_ */
      const keep = arg.cancel && arg.cancel.keep && typeof arg.cancel.keep === "object" ? arg.cancel.keep : null, realDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(ms(v)) && addDays(v, 0) === v;
      if (arg.cancel && arg.restore) throw told("A booking can be cancelled or set back, not both at once.");
      if (arg.cancel && !keep && !String(arg.cancel.reason || "").trim()) throw told("Say why the booking is cancelled.");
      if (keep && [keep.refundSent, keep.cancelledOn].some((v, i) => v && !realDay(v) && !(i === 0 && v === "Yes"))) throw told("The days to put back aren’t real days.");
      if (arg.restore && b.cancelled !== "Yes") throw told("It isn’t cancelled.");
      const hold = "holdUntil" in arg ? String(arg.holdUntil == null ? "" : arg.holdUntil).trim() : null;      /* version 49: Money "Hold until" */
      if (hold && !/^\d{4}-\d{2}-\d{2}$/.test(hold)) throw told("Pick the day to hold the date until.");
      /* the info sheet's Edit (version 30), checked as saveClient_ does */
      const DETAILS = { "Client name": "client", "Phone": "phone", "Email": "email", "Instagram": "insta", "Event type": "type", "Venue": "venue", "Suburb": "suburb", "Region": "region", "How they found us": "source", "Referred by": "referredBy" };
      const LISTED = { "Event type": "Event type", "Region": "Region", "How they found us": "How they found us" };
      const details = {};
      Object.keys(arg.details || {}).forEach(k => {
        if (!(k in DETAILS)) throw told("\"" + k + "\" is not a detail this app may change.");
        const v = typed(arg.details[k], k === "Client name" ? 80 : 120);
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
      const review = "review" in arg ? fromList("Review", typed(arg.review, 120)) : null;      /* version 55: did a review come in (the Videos tab) */
      if (review != null && !hasHeading("Review")) { if (review) skipped.push("Review"); }
      if (!removing.length && !(arg.payments || []).length && !arg.source && !("date" in arg) && !arg.cancel && !arg.restore && !("refundSent" in arg) && !Object.keys(details).length && !("notes" in arg) && !Object.keys(arg.times || {}).length && hold == null && review == null) throw told("There is nothing to save.");
      if (review != null && hasHeading("Review")) b.videos = Object.assign({}, b.videos, { review });
      removing.forEach(x => { x.removed = t; });
      (arg.payments || []).forEach(p => db.payments.push({ date: t, invoice: b.invoice, amount: num(p.amount), what: p.what, note: "", removed: "" }));
      more = { rows: (arg.payments || []).map((p, i) => 5 + db.payments.length - arg.payments.length + i) };
      if (arg.source) { b.gotInTouch = arg.source.source || ""; b.handle = noFormula("Handle or number", typed(arg.source.handle, 80)); }
      if ("date" in arg) b.date = arg.date;
      if (arg.cancel) {
        const on = keep ? keep.cancelledOn || "" : t;
        b.cancelled = "Yes"; b.cancelReason = String(arg.cancel.reason || "").trim(); b.refund = keep && arg.cancel.refund === "" ? "" : num(arg.cancel.refund); b.refundSent = keep ? keep.refundSent || "" : "";
        if (hasHeading("Cancelled on")) b.cancelledOn = on; else if (on) skipped.push("Cancelled on");
      }
      if (arg.restore) Object.assign(b, { cancelled: "", cancelReason: "", refund: "", refundSent: "" }, hasHeading("Cancelled on") ? { cancelledOn: "" } : {});
      if ("refundSent" in arg) b.refundSent = arg.refundSent ? t : "";
      if (hold != null) b.holdUntil = hold;
      Object.keys(details).forEach(k => { b[DETAILS[k]] = details[k]; });
      if ("notes" in arg) b.notes = noteLines(arg.notes || []);
      const shownTime = v => { if (!v) return ""; const p = v.split(":").map(Number); return (p[0] % 12 || 12) + ":" + String(p[1]).padStart(2, "0") + (p[0] < 12 ? " AM" : " PM"); };      /* as a sheet shows a time */
      if (arg.times && "Start time" in arg.times) b.eventDay.startTime = shownTime(arg.times["Start time"]);
      if (arg.times && "Setup time" in arg.times) b.eventDay.setupTime = shownTime(arg.times["Setup time"]);
    }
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
  } else if (fn === "setStickerWidth") {
    /* the client's sticker width (version 35), checked as Code.gs checks it */
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    const w = String(arg.width == null ? "" : arg.width).trim();
    if (!/^\d+$/.test(w) || +w < 50 || +w > 650) throw told("The sticker width needs to be a whole number of millimetres, from 50 to 650.");
    b.designs.stickerWidth = +w;
    return new Promise(done => setTimeout(() => done({ saved: true, width: +w }), 300));
  } else if (fn === "listDesignPictures" || fn === "linkDesignFile") {
    /* version 36: the pictures in the client's designs folder, newest first (the board pictures live apart here), and linking one */
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    const later = (value, ms) => new Promise(done => setTimeout(() => done(value), ms || 400)), files = db.designFiles;
    const mine = Object.keys(files).filter(id => files[id].row === b.row && !files[id].gone).sort((x, y) => files[y].added < files[x].added ? -1 : files[y].added > files[x].added ? 1 : 0);
    if (fn === "listDesignPictures") return later({ folder: "https://example.com/sample-designs/" + b.invoice, name: b.invoice.slice(-3) + ", " + b.client,
      pictures: mine.map(id => ({ id, name: files[id].name, added: files[id].added, thumb: sampleDesign(files[id].draw, long(b.date)).data })) }, 500);
    if (!["screen", "sticker"].includes(arg.part)) throw told("\"" + arg.part + "\" is not a part of the design.");
    if (!mine.includes(arg.file)) throw told("That picture is no longer in the client’s folder. Press Refresh and try again.");
    b.designs.files = Object.assign({ screen: "", sticker: "", top: "", bottom: "" }, b.designs.files, { [arg.part]: arg.file });
    return later({ id: arg.file, added: files[arg.file].added }, 400);
  } else if (fn === "getDesignFiles" || fn === "saveDesignBoard" || fn === "getDesignBoard") {
    /* the design (version 32), checked as Code.gs checks it; the pictures stay in memory */
    const b = db.bookings.find(x => x.row === arg.row && x.id === arg.id); if (!b) throw told("The bookings have moved. Press Refresh and try again.");
    const later = (value, ms) => new Promise(done => setTimeout(() => done(value), ms || 400));
    const PARTS = ["screen", "sticker", "top", "bottom"], VIEWS = ["front", "angle"], files = db.designFiles, mine = b.designs.files;      /* version 32's top and bottom too, as Code.gs */
    const gone = id => !files[id] || files[id].gone;
    if (fn === "getDesignFiles") {
      const out = {};
      (arg.parts && arg.parts.length ? arg.parts : PARTS).forEach(k => {
        if (!PARTS.includes(k)) throw told("\"" + k + "\" is not a part of the design.");
        const id = mine[k]; if (!id) { out[k] = null; return; }
        if (gone(id)) { out[k] = { id, gone: true }; return; }
        const f = files[id]; if (!f.data) Object.assign(f, sampleDesign(f.draw, long(b.date)));
        out[k] = { id, added: f.added, mime: f.mime, data: f.data };
      });
      return later({ files: out }, 600);
    }
    const boards = db.designBoards[b.row] || (db.designBoards[b.row] = {});
    if (fn === "saveDesignBoard") {
      if (!VIEWS.includes(arg.view)) throw told("\"" + arg.view + "\" is not a view of the board.");
      if (!/^[-\w,]{0,200}$/.test(arg.mark || "")) throw told("The board’s mark can only hold file ids.");
      boards[arg.view] = { mark: arg.mark, data: arg.data };
      return later({ id: "sampleboard" + b.row + arg.view, folder: b.invoice.slice(-3) + ", " + b.client }, 500);
    }
    const out = {}; (Array.isArray(arg.views) ? arg.views : VIEWS).forEach(v => { out[v] = boards[v] || null; });
    return later({ boards: out, gone: PARTS.filter(k => mine[k] && gone(mine[k])) }, 500);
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

  if (skipped.length) more.skipped = skipped;
  if (onceKey && !kept) { db.onceKept = db.onceKept || {}; db.onceKept[onceKey] = { id, row, invoice, more: Object.assign({}, more) }; }
  /* ---------- what the tracker's formulas would work out ---------- */
  /* Status and Deposit as formulaStatus and formulaDeposit above; removed payments don't count */
  const bookings = db.bookings.map(b => {
    const total = price(b), received = of(db.payments, b.invoice, "Hire"), cancelled = b.cancelled === "Yes";
    const status = formulaStatus(b);
    const owing = cancelled ? 0 : total - received;
    return Object.assign({}, b, {
      /* version 39: the Money tab's extras under the names the tracker's read gives them */
      highlightReel: b.highlightReel != null ? b.highlightReel : b.highlight || "", customDesign: b.customDesign != null ? b.customDesign : b.customBoard || "",
      status, total, received, owing, deposit: formulaDeposit(b), cancelledOn: hasHeading("Cancelled on") ? b.cancelledOn || "" : "", nextStep: status === "Waiting on deposit" ? "Get deposit" : status === "Deposit received" ? "Balance due"
        : status === "Done" ? (!txt((b.videos || {}).sent) ? "Send videos" : /^(none yet)?$/i.test(txt((b.videos || {}).review)) ? "Ask for review" : "") : "",      /* version 53: as the tracker's formula (the review question reads it); version 56: None yet as empty */
      bond: of(db.payments, b.invoice, "Bond back") ? "Returned" : of(db.payments, b.invoice, "Bond in") ? "Held" : "", costs: of(db.expenses, b.invoice)
    });
  });
  const who = inv => inv ? (db.bookings.find(b => b.invoice === inv) || {}).client || "" : "";
  const pays = db.payments.filter(p => !p.removed), costs = db.expenses.filter(x => !x.removed);
  const income = pays.filter(p => p.what === "Hire").reduce((s, p) => s + p.amount, 0), spent = costs.reduce((s, x) => s + x.amount, 0);
  const held = pays.reduce((s, p) => s + (p.what === "Bond in" ? p.amount : p.what === "Bond back" ? -p.amount : 0), 0);
  /* the Prices tab as it reads in tracker v3: packages with headings in row 5 (columns B to P), straight under them a note, the
     Extras title and table, an empty row, then the booking terms. Version 48: everything under the packages follows their count,
     so a package row added here moves the rest down, as inserting a row does in the tracker (n packages: the note in row 6 + n) */
  const n = db.packs.length, noteAt = 5 + n, extrasAt = noteAt + 2, termsAt = extrasAt + db.extras.length + 1;
  const prices = Array.from({ length: termsAt + db.terms.length + 1 }, () => Array(16).fill(""));
  prices[0][0] = "wmhb"; prices[0][1] = "Prices"; prices[1][0] = "Set once. Change only when prices change."; prices[3][1] = "Packages"; prices[3][7] = "Included in the package (✓)";
  prices[noteAt][1] = "Prices for bookings before 31 March 2027. If you put prices up, type the old price in Custom price on past bookings first, so their totals don't change."; prices[noteAt + 1][1] = "Extras";
  ["Package", "For", "Price", "Hours", "Bond?", "Extra hour price", "Highlight reel", "Custom board", "No power point needed", "Second event", "Host", "Extra hour", "Extra day", "Balance due (days before)", "Deposit"].forEach((h, i) => { prices[4][1 + i] = h; });
  db.packs.forEach((p, i) => { p.slice(0, 5).forEach((v, c) => { prices[5 + i][1 + c] = c === 2 && v !== "" ? "$" + v : String(v); }); prices[5 + i][14] = String(p[5]); prices[5 + i][15] = p[6];
    /* version 34: G Extra hour price, and the extras a package includes as ticks under their headings (H to N) */
    prices[5 + i][6] = p[7] ? "$" + p[7] : ""; (p[8] || []).forEach(h => { prices[5 + i][prices[4].indexOf(h)] = "✓"; }); });
  /* the Extras table (version 34), its headings (Extra, Price, Per, and since version 48 Offered?) in row 19 with eleven packages. Made-up prices */
  db.extras.forEach((line, i) => { line.forEach((v, c) => { prices[extrasAt + i][1 + c] = v; }); });
  db.terms.forEach((line, i) => { prices[termsAt + i][1] = line[0]; prices[termsAt + i][2] = line[1]; });      /* from row 28 with eleven packages: the smallest deposit in C30, the bond in C31, the old terms in C32 */

  const data = {
    readAt: Date.now(), today: t, bookings,
    enquiries: db.enquiries.map(q => { const { notes, action, closedUntil, earlier, ...rest } = q;      /* version 59: notes only with the heading; version 72: the action line, the same */
      return Object.assign(rest, hasHeading("Notes") ? { notes: notes || "" } : {}, hasHeading("Action") ? { action, closedUntil, earlier } : {}); }),
    payments: db.payments.map((p, i) => Object.assign({ row: 5 + i, client: who(p.invoice) }, p)),
    expenses: db.expenses.map((x, i) => { const m = !x.receipt && /(?:^|\s)Receipt:\s*(https?:\/\/\S+)/i.exec(x.notes || "");      /* version 47: a receipt link in the Notes counts, as Code.gs reads it */
      return Object.assign({ row: 5 + i, client: who(x.invoice) }, x, m ? { receipt: m[1], notes: x.notes.replace(m[0], " ").replace(/\s+/g, " ").trim() } : {}); }),
    reports: { income, expenses: spent, profit: income - spent, expected: bookings.reduce((s, b) => s + b.owing, 0), bondsHeld: held, bank: income - spent + held },
    lists: db.lists, packages: db.packs.map(p => ({ name: p[0], price: p[2] === "" ? null : p[2] })), prices, packing: PACKING, videosFolder: db.videosFolder || "",
    pay: db.pay || { bank: "Sample Bank", accountName: "Sample Name", accountNumber: "00-0000-0000000-00", signedBy: "Alex Sample", phone: "021 555 0100",
      signer2: "Jo Sample", signer2Phone: "021 555 0102" },      /* version 69: the Second signer rows */
    gmail: db.gmail !== false,                       /* version 40: Gmail approved (db.gmail = false shows the sheet before it is) */      /* version 39: made up; the real ones are only ever on the tracker's Settings tab */
    problems: []
  };
  /* the real back end takes a moment, and so does this one, so the screens can be checked the way they will really feel */
  const slower = more.slower || 0; delete more.slower;
  return new Promise(done => setTimeout(() => done(Object.assign({ id, row, invoice, data: copy(data) }, more)), 350 + slower));
}
