"use strict";
/* wmhb app: a client's design (version 32, Aadil's brief; version 33: one sticker page). One Design tile on the booking's card
   opens one sheet with three pages:
   - Add: the two pictures, the screen and the sticker (one page with the top and bottom sticker on it, read by the app: see
     "reading the sticker page"). Each saves by itself to the client's folder in 07 Client Designs (saveDesignFile); nothing
     is held for a Confirm.
   - The board: the pictures on the board's two photos, Front and Angle, drawn here with the drawing kit in art.js.
   - Edit uploads: the Add page again, to swap a picture out. There is no remove.
   Where the pictures come from (Aadil's 4.3):
   - This device keeps every picture it uploads or fetches, and the two board pictures it draws, in IndexedDB ("the device
     store"), so the board opens at once every time after the first.
   - The phone that uploads also saves the two finished board pictures to the client's folder, marked with the file ids
     they were drawn from (saveDesignBoard). Another phone fetches those (getDesignBoard); if their mark doesn't match the
     booking's ids, it fetches the pictures (getDesignFiles), draws the board itself and saves fresh ones.
   - In the background, after the app opens, the boards of the coming events are fetched a few at a time, soonest first,
     and never while something is saving.
   - A picture deleted in Drive, sitting in the Drive bin or no longer shared is "gone" (the back end says so when it is
     asked): this device remembers it, its row says to add it again, it doesn't count, and the board is drawn without it. */

/* version 33: the screen and the sticker page. Version 32's top and bottom sticker files are left alone (and not counted) */
const DS_PARTS = [["screen", "Screen", "1920 × 1080"], ["sticker", "Sticker", "One page with the top and bottom sticker"]];
const DS_KEYS = DS_PARTS.map(p => p[0]), DS_VIEWS = ["front", "angle"];
const DS_PART_NAME = { screen: "Screen", sticker: "Sticker" };
/* A file is kept as it was chosen when it is a PNG or a JPG of 10 MB or less (and, for the screen, no wider than 1920);
   otherwise it is shrunk first: the screen to 1920 wide as a JPG, a sticker to 2400 wide as a PNG so its see-through parts
   stay. 10 MB is about 14,000,000 characters once encoded, the most Code.gs takes. */
const DS_MOST = 10 * 1024 * 1024, DS_SCREEN_W = 1920, DS_STICKER_W = [2400, 1800, 1200];
const DS_NOT_A_PICTURE = "That file is not a picture the app can use. Try a PNG or a JPG.";
const DS_GONE_LINE = "This picture is no longer in Drive. Add it again.";
const DS_PALETTE = '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.7 1.7-1.7h2.2A4.3 4.3 0 0 0 21 10.4C21 6.6 17 3.5 12 3.5z"/><circle cx="7.4" cy="11.3" r="1.1"/><circle cx="9.6" cy="7.4" r="1.1"/><circle cx="14.2" cy="7.2" r="1.1"/>';
const DS_VIEW_KEY = "wmhb2-design-view";

/* ---------- this device's store: IndexedDB, or memory where there is none (and in the demo, so nothing is kept) ---------- */
const dsStore = (() => {
  const mem = new Map(); let open = null;
  const base = () => {
    if (DEMO || typeof indexedDB === "undefined") return Promise.resolve(null);
    return open || (open = new Promise(done => {
      try { const r = indexedDB.open("wmhb2-design", 1); r.onupgradeneeded = () => r.result.createObjectStore("pics"); r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null); }
      catch (x) { done(null); }
    }));
  };
  /* one request in its own transaction; undefined when there is no store or it failed */
  const run = async (mode, ask) => {
    const db = await base(); if (!db) return undefined;
    return new Promise(done => {
      try { const t = db.transaction("pics", mode), q = ask(t.objectStore("pics")); t.oncomplete = () => done(q.result === undefined ? null : q.result); t.onerror = t.onabort = () => done(undefined); }
      catch (x) { done(undefined); }
    });
  };
  return {
    async get(key) { if (mem.has(key)) return mem.get(key); return (await run("readonly", s => s.get(key))) || null; },
    async put(key, value) { if ((await run("readwrite", s => s.put(value, key))) === undefined) mem.set(key, value); else mem.delete(key); },
    async del(key) { mem.delete(key); await run("readwrite", s => s.delete(key)); },
    async keys() { return ((await run("readonly", s => s.getAllKeys())) || []).concat(Array.from(mem.keys())); }
  };
})();

/* ---------- what a booking has ---------- */
/* this session's addresses for the pictures: boards by "<booking id>:<view>" {mark, url}, files by id {url, added} */
const dsBoards = new Map(), dsInfo = new Map();
/* file ids this device has been told are no longer in Drive (kept on the device, so it still knows after a restart) */
const dsGone = new Set();
const dsGoneReady = dsStore.get("gone").then(list => { (Array.isArray(list) ? list : []).forEach(id => dsGone.add(id)); if (dsGone.size && S.data) refresh(); }).catch(() => {});
const dsFilesOf = b => (b && b.designs && b.designs.files) || {};
/** A booking by its row; null while there is no data (a job that outlives a reload of the data never throws). */
const dsAt = row => S.data ? eventAt(row) : null;
/** The booking's file ids (the screen and the sticker page), "" for none and for one that is gone. */
const dsLive = b => { const f = dsFilesOf(b), out = {}; DS_KEYS.forEach(k => { const id = txt(f[k]); out[k] = id && !dsGone.has(id) ? id : ""; }); return out; };
const dsGoneParts = b => { const f = dsFilesOf(b); return DS_KEYS.filter(k => txt(f[k]) && dsGone.has(txt(f[k]))); };
/** How many of the pictures are in (0 to 2). Version 31's data has none; version 32's top and bottom stickers don't count. */
const dsCount = b => { const l = dsLive(b); return DS_KEYS.filter(k => l[k]).length; };
/** The mark of the design: the ids it is drawn from, joined ("" for each one not in), and the sticker width when it isn't the
    usual 650 mm (version 35), so a board drawn at another width is drawn again. */
const dsMark = b => { const l = dsLive(b), w = dsWidth(b); return DS_KEYS.map(k => l[k]).join(",") + (w !== DS_WIDTH.most ? ",w" + w : ""); };
const dsBoardUrl = (b, view) => { const kept = b && dsBoards.get(b.id + ":" + view); return kept && kept.mark === dsMark(b) ? kept.url : ""; };
const dsReady = b => DS_VIEWS.every(v => dsBoardUrl(b, v));
async function dsKeepGone(ids, back) {
  let changed = false;
  ids.forEach(id => { if (id && !dsGone.has(id)) { dsGone.add(id); changed = true; } });
  (back || []).forEach(id => { if (dsGone.delete(id)) changed = true; });      /* back in Drive (taken out of the bin) */
  if (changed) { await dsStore.put("gone", Array.from(dsGone)); dsAfterChange(); }
  return changed;
}
/** Something this device knows about the designs changed: the card, the checklist and the sheet follow. */
function dsAfterChange() { if (S.data) refresh(); }

/* ---------- putting the pictures on the board (Aadil's section 3) ---------- */
const dsImage = async blob => { const url = URL.createObjectURL(blob); try { return await loadImage(url); } finally { URL.revokeObjectURL(url); } };
const dsBlob = (canvas, type, q) => new Promise((yes, no) => canvas.toBlob(blob => blob ? yes(blob) : no(new Error("")), type, q));
/** A picture drawn onto a canvas w × h, from the part of it given by sx, sy, sw, sh (all of it if left out). */
function dsCanvas(img, w, h, crop) {
  const c = canvasOf(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), x = c.getContext("2d"), r = crop || [0, 0, img.naturalWidth, img.naturalHeight];
  x.imageSmoothingQuality = "high"; x.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, c.width, c.height);
  return c;
}
/* ---------- reading the sticker page (version 33) ----------
   One page shaped like the board (Aadil, 2 Dec 2026): the top sticker at the top, the bottom sticker at the bottom, the gap for
   the screen and the phone between. The app finds the lettering and splits the page at the widest gap; what it measured on the
   page (in page pixels) is worked out once per file and kept with it on the device. Placing it on the board (dsPlace) uses the
   client's sticker width (version 35, 650 mm unless set): the top sticker, edge to edge, is that wide, which sets the scale for
   the whole page (nothing is stretched); the top of its first row sits 50 mm below the frame's top inside edge and the bottom
   of the bottom sticker's last row 50 mm above its bottom inside edge; the top sticker's box is centred across. */
const DS_READ_V = 4, DS_READ_W = 1200;          /* 2: lettering running along an edge, not touching it; scattered single pixels. 3: the page's own measurements only (version 35). 4: the background from the edges, not the corners (version 38) */
/* The sticker width, in whole millimetres (version 35, Aadil): 650 unless the client's is set, never more, at least 50. */
const DS_WIDTH = { most: 650, least: 50 };
const dsWidthOk = v => /^\d+$/.test(String(v)) && +v >= DS_WIDTH.least && +v <= DS_WIDTH.most;
/** The booking's sticker width: the tracker's "Sticker width (mm)", or 650 when it is empty (or the script doesn't send it). */
const dsWidth = b => { const v = b && b.designs ? txt(b.designs.stickerWidth) : ""; return dsWidthOk(v) ? +v : DS_WIDTH.most; };
const DS_NO_LETTERING = "Couldn’t find the lettering on the sticker page. Use a page with a plain white or see-through background.";
/** A part of a picture as pixels, drawn at w × h. */
function dsPixels(img, crop, w, h) {
  const c = canvasOf(w, h), x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high"; x.drawImage(img, crop[0], crop[1], crop[2], crop[3], 0, 0, w, h);
  try { return x.getImageData(0, 0, w, h); } finally { freeCanvas(c); }
}
/**
 * The page's background, from thin strips along its four edges, each cut into 12 pieces (version 38): null when see-through,
 * its colour when most of the pieces agree, "busy" when they don't (a photo or a pattern). A page cropped right to its lettering
 * has letters on its edges here and there, even filling a corner, but most of its edges are still the background; version 33
 * took the four corners and needed all of them to agree, so a letter in one corner made such a page read as busy.
 */
const DS_BG_PIECES = 12;
function dsPageBg(d, w, h) {
  const t = Math.max(1, Math.round(Math.min(w, h) * 0.01)), n = DS_BG_PIECES, means = [];
  let clear = 0, all = 0;
  const piece = (x0, y0, x1, y1) => {
    const m = [0, 0, 0]; let k = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; all++; if (d[i + 3] < 32) { clear++; continue; } m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; k++; }
    if (k) means.push(m.map(v => v / k));
  };
  for (let s = 0; s < n; s++) {
    const xa = Math.floor(w * s / n), xb = Math.max(xa + 1, Math.floor(w * (s + 1) / n)), ya = Math.floor(h * s / n), yb = Math.max(ya + 1, Math.floor(h * (s + 1) / n));
    piece(xa, 0, xb, t); piece(xa, h - t, xb, h); piece(0, ya, t, yb); piece(w - t, ya, w, yb);      /* top, bottom, left, right */
  }
  if (clear > all * 0.6 || !means.length) return null;
  const mid = [0, 1, 2].map(c => means.map(m => m[c]).sort((a, b) => a - b)[Math.floor(means.length / 2)]);
  const near = means.filter(m => Math.max(...m.map((v, c) => Math.abs(v - mid[c]))) <= 40);
  if (near.length * 2 <= means.length) return "busy";                       /* half or more of the edges disagree */
  return [0, 1, 2].map(c => Math.round(near.map(m => m[c]).sort((a, b) => a - b)[Math.floor(near.length / 2)]));      /* the middle one: a piece with a little lettering in it doesn't shade it */
}
/** Is the pixel at i lettering? Not see-through, and clearly not the background (a JPG's noise allowed for). */
const dsInk = bg => bg ? (d, i) => d[i + 3] >= 64 && Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2])) > 48 : (d, i) => d[i + 3] >= 64;
/**
 * The lettering's box at full size inside rows y0 to y1 of the page (whole width): {l, r, t, b} in page pixels (r and b just
 * past the last lettering pixel), or null. A speck off to one side (a little lettering far from the rest) is left out.
 */
function dsBox(img, bg, y0, y1) {
  const W = img.naturalWidth; y0 = Math.max(0, y0); y1 = Math.min(img.naturalHeight, y1); if (y1 <= y0) return null;
  const px = dsPixels(img, [0, y0, W, y1 - y0], W, y1 - y0), d = px.data, ink = dsInk(bg), h = y1 - y0, cols = new Uint32Array(W);
  let t = -1, b = -1, total = 0;
  for (let y = 0; y < h; y++) { let any = false; for (let x = 0; x < W; x++) if (ink(d, (y * W + x) * 4)) { cols[x]++; any = true; total++; } if (any) { if (t < 0) t = y; b = y; } }
  if (!total) return null;
  /* runs of columns with lettering, far gaps between them; a run that is only a speck doesn't count */
  const gap = Math.max(2, Math.round(W * 0.02)), runs = [];
  for (let x = 0; x < W; x++) { if (!cols[x]) continue; const last = runs[runs.length - 1]; if (last && x - last.r <= gap) { last.r = x + 1; last.ink += cols[x]; } else runs.push({ l: x, r: x + 1, ink: cols[x] }); }
  const kept = runs.filter(r => r.ink >= total * 0.005 || r.r - r.l >= W * 0.01);
  if (!kept.length) return null;
  return { l: kept[0].l, r: kept[kept.length - 1].r, t: y0 + t, b: y0 + b + 1 };
}
/**
 * Reads a sticker page. Gives back what was measured on the page itself, kept with the file (version 35: no millimetres here,
 * so a new sticker width never needs the page read again):
 * {v, w, h (the page in px), rowTop (the top of the first row), base ("top", or "bottom" when the page has no top sticker),
 * top and bottom ({x0, y0, x1, y1} in page px; null when not there), bg (the background colour, null when see-through),
 * none (true: no lettering found)}.
 */
async function dsReadSticker(blob) {
  const img = await dsImage(blob), W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, DS_READ_W / W);
  const none = { v: DS_READ_V, w: W, h: H, none: true, top: null, bottom: null, over: [] };
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), d = dsPixels(img, [0, 0, W, H], w, h).data;
  const bg = dsPageBg(d, w, h); if (bg === "busy") return none;
  const ink = dsInk(bg), cnt = new Uint32Array(h), ey = Math.max(1, Math.round(h * 0.005)), ex = Math.max(1, Math.round(w * 0.005));
  const along = [new Uint8Array(w), new Uint8Array(w), new Uint8Array(h), new Uint8Array(h)];      /* top, bottom, left, right: where along each edge's thin strip there is lettering */
  let total = 0, alone = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (!ink(d, i)) continue;
    cnt[y]++; total++;
    if (y < ey) along[0][x] = 1; if (y >= h - ey) along[1][x] = 1; if (x < ex) along[2][y] = 1; if (x >= w - ex) along[3][y] = 1;
    if (!(x > 0 && ink(d, i - 4)) && !(x < w - 1 && ink(d, i + 4)) && !(y > 0 && ink(d, i - 4 * w)) && !(y < h - 1 && ink(d, i + 4 * w))) alone++;      /* no lettering next to it */
  }
  /* a photo, a pattern or noise (which can average out in the reading copy, so the corners agree): the "lettering" covers more
     than a third of the page, or it runs along all four edges (more than a quarter of each edge's length), or more than a third of
     it is single pixels on their own (noise shrunk so far that only a few scattered pixels stand out; lettering's strokes always
     join up). A page cropped right to its lettering only touches its edges here and there, so it still reads. */
  const runs = along.map(a => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i]; return n > a.length / 4; });
  if (total > w * h / 3 || runs.every(Boolean) || alone > total / 3) return none;
  /* bands of rows with lettering (a tiny gap inside a row, such as an i's dot, is closed up) */
  const close = Math.max(1, Math.round(h * 0.004)), bands = [];
  for (let y = 0; y < h; y++) { if (!cnt[y]) continue; const last = bands[bands.length - 1]; if (last && y - last.y1 <= close) { last.y1 = y + 1; last.ink += cnt[y]; } else bands.push({ y0: y, y1: y + 1, ink: cnt[y] }); }
  const real = bands.filter(b => b.ink >= Math.max(4, w * h * 0.00002));     /* specks aren't lettering */
  if (!real.length) return none;
  /* the widest gap splits the page, when it is wide enough to be the screen and the phone's; one block alone goes by where it sits */
  let at = -1, widest = 0;
  for (let i = 1; i < real.length; i++) { const g = real[i].y0 - real[i - 1].y1; if (g > widest) { widest = g; at = i; } }
  let tops = real, bots = [];
  if (at < 0 || widest < h * 0.12) { if ((real[0].y0 + real[real.length - 1].y1) / 2 >= h / 2) { bots = real; tops = []; } }
  else { tops = real.slice(0, at); bots = real.slice(at); }
  const full = (b0, b1) => dsBox(img, bg, Math.floor(b0.y0 / k) - 1, Math.ceil(b1.y1 / k) + 1);
  /* the first row: the first band of words (a speck or hairline under 1% of the page's height is skipped) */
  const firstRow = group => group.find(b => b.y1 - b.y0 >= h * 0.01) || group[0];
  const base = tops.length ? "top" : "bottom", row = full(firstRow(tops.length ? tops : bots), firstRow(tops.length ? tops : bots));
  if (!row || row.r - row.l < 2) return none;
  const part = group => { if (!group.length) return null; const box = full(group[0], group[group.length - 1]); return box && { x0: box.l, y0: box.t, x1: box.r, y1: box.b }; };
  const info = { v: DS_READ_V, w: W, h: H, none: false, rowTop: row.t, base, top: part(tops), bottom: part(bots), bg };
  const edge = info[base]; if (!edge || edge.x1 - edge.x0 < 2) return none;
  return info;
}
/**
 * The page placed at a sticker width (mm): the top sticker, edge to edge, that wide (with no top sticker, the bottom one), which
 * sets the scale; that sticker's box centred across. Gives back the reading with scale (mm per page px), cx (the page x put on
 * the board's middle), the width, each sticker's w and h in mm, and over (what won't fit at this width).
 */
function dsPlace(read, width) {
  if (!read || read.none) return read;
  const edge = read[read.base], scale = width / (edge.x1 - edge.x0), mm = v => Math.round(v * scale * 10) / 10;
  const sized = p => p && Object.assign({}, p, { w: mm(p.x1 - p.x0), h: mm(p.y1 - p.y0) });
  const placed = Object.assign({}, read, { width, scale, cx: (edge.x0 + edge.x1) / 2, top: sized(read.top), bottom: sized(read.bottom) });
  placed.over = dsOver(placed);
  return placed;
}
/** What won't fit at this scale, worst first: a sticker wider or taller than its limit (650 × 200 mm, 650 × 430 mm), or
    running past the frame's inside edge. To the nearest 5 mm. */
function dsOver(info) {
  const out = [], r5 = v => Math.round(v / 5) * 5, s = info.scale * MM, X = px => STICKER_X + (px - info.cx) * s;
  for (const which of ["top", "bottom"]) {
    const p = info[which], lim = STICKERS[which]; if (!p) continue;
    if (p.w > lim.w + 1) out.push([p.w - lim.w, "At this size the " + which + " sticker is " + r5(p.w) + " mm wide. The most it can be is " + lim.w + " mm."]);
    if (p.h > lim.h + 1) out.push([p.h - lim.h, "At this size the " + which + " sticker is " + r5(p.h) + " mm tall. The most it can be is " + lim.h + " mm."]);
    if (p.w <= lim.w + 1) {
      const left = (FRAME.x - X(p.x0)) / MM, right = (X(p.x1) - FRAME.x - FRAME.w) / MM;
      if (left > 1) out.push([left, "At this size the " + which + " sticker runs " + r5(left) + " mm past the frame’s left edge."]);
      if (right > 1) out.push([right, "At this size the " + which + " sticker runs " + r5(right) + " mm past the frame’s right edge."]);
    }
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]);
}
/** The lines that tell him about the sticker page, under the board and in the Sticker row: none, or what won't fit. */
const dsStickerLines = info => !info ? [] : info.none ? [DS_NO_LETTERING] : (info.base === "bottom" ? ["No top sticker on this page, so the bottom sticker is set to " + info.width + " mm wide."] : []).concat(info.over);
/** "Top 650 × 140 mm, bottom 520 × 300 mm". */
const dsStickerSizes = info => { if (!info || info.none) return ""; const r5 = v => Math.round(v / 5) * 5, one = (name, p) => p ? name + " " + r5(p.w) + " × " + r5(p.h) + " mm" : "";
  return [one("Top", info.top), one(info.top ? "bottom" : "Bottom", info.bottom)].filter(Boolean).join(", "); };
/** Lifts a plain background off a sticker picture, so only its lettering goes on the board (a pale page doesn't tint it). */
function dsClear(canvas, bg) {
  if (!bg) return;
  const x = canvas.getContext("2d"), p = x.getImageData(0, 0, canvas.width, canvas.height), d = p.data;
  for (let i = 0; i < d.length; i += 4) {
    const diff = Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
    if (diff < 64) d[i + 3] = Math.round(d[i + 3] * Math.max(0, (diff - 24) / 40));
  }
  x.putImageData(p, 0, 0);
}
/** The two stickers on the ink layer of one view: each part of the page to its place, in board-plane units. */
async function dsDrawSticker(ictx, view, blob, info, k) {
  if (!blob || !info || info.none) return;
  const img = await dsImage(blob), s = info.scale * MM, X = px => STICKER_X + (px - info.cx) * s;
  for (const which of ["top", "bottom"]) {
    const p = info[which]; if (!p) continue;
    const Y = which === "top" ? py => FRAME.y + STICKERS.top.start * MM + (py - info.rowTop) * s : py => FRAME.y + FRAME.h - STICKERS.bottom.start * MM + (py - p.y1) * s;
    const x0 = Math.max(0, p.x0 - 2), y0 = Math.max(0, p.y0 - 2), cw = Math.min(info.w, p.x1 + 2) - x0, ch = Math.min(info.h, p.y1 + 2) - y0;
    const flat = dsCanvas(img, Math.min(cw, Math.ceil(cw * s * k * 1.6)), Math.min(ch, Math.ceil(ch * s * k * 1.6)), [x0, y0, cw, ch]);
    dsClear(flat, info.bg);
    warp(ictx, flat, cw, ch, (x, y) => { const px = X(x0 + x), py = Y(y0 + y); return (view === "angle" ? through(M_ANGLE, px, py) : [px, py]).map(v => v * k); });
    freeCanvas(flat);
  }
}
/** What was measured on a sticker file this device has (worked out once, then kept with the file). */
async function dsStickerInfo(id) {
  const f = await dsFileHere(id); if (!f) return null;
  if (f.sticker && f.sticker.v === DS_READ_V) return f.sticker;
  let info; try { info = await dsReadSticker(f.blob); } catch (x) { info = { v: DS_READ_V, none: true, over: [] }; }
  f.sticker = info;
  const kept = await dsStore.get("file:" + id); if (kept) await dsStore.put("file:" + id, Object.assign({}, kept, { sticker: info }));
  return info;
}
/** What was measured on the booking's sticker, if this device has worked it out (no waiting), placed at its sticker width. */
const dsStickerKnown = b => { const id = dsLive(b).sticker, f = id && dsInfo.get(id); return f && f.sticker && f.sticker.v === DS_READ_V ? dsPlace(f.sticker, dsWidth(b)) : null; };

/**
 * One view of the board, BOARD_PX (1080 × 1800): the photo; the screen picture on its screen (a picture that isn't 16 by 9
 * covers it from its centre); the sticker page's two stickers, each at its starting point at the scale its first row sets
 * (sticker = what was measured on the page). The stickers are drawn onto the photo with multiply, as the opened board is
 * (print), so the lettering takes the board's shading. A part not in is left off (the photo's own screen shows).
 * blobs = {screen, sticker}.
 */
async function dsDrawBoard(view, blobs, sticker) {
  const W = BOARD_PX[0], H = BOARD_PX[1], k = W / PLANE[0], canvas = canvasOf(W, H), ctx = canvas.getContext("2d");
  ctx.drawImage(await boardPhoto(view), 0, 0, W, H);
  if (blobs.screen) {
    const img = await dsImage(blobs.screen), iw = img.naturalWidth, ih = img.naturalHeight, wide = iw / ih > 16 / 9;
    const crop = wide ? [(iw - ih * 16 / 9) / 2, 0, ih * 16 / 9, ih] : [0, (ih - iw * 9 / 16) / 2, iw, iw * 9 / 16];
    const flat = dsCanvas(img, 800, 450, crop);                        /* about twice its size on the board */
    warp(ctx, flat, 640, 360, (x, y) => through(M_SCREEN[view], x, y).map(v => v * k)); freeCanvas(flat);
  }
  const ink = canvasOf(W, H), ictx = ink.getContext("2d");
  await dsDrawSticker(ictx, view, blobs.sticker, sticker, k);
  ctx.globalCompositeOperation = "multiply"; ctx.drawImage(ink, 0, 0); ctx.globalCompositeOperation = "source-over"; freeCanvas(ink);
  try { return await dsBlob(canvas, "image/jpeg", 0.88); } finally { freeCanvas(canvas); }
}

/* ---------- getting the board onto this device ---------- */
async function dsKeepBoard(bid, view, mark, blob) {
  await dsStore.put("board:" + bid + ":" + view, { mark, blob });
  const was = dsBoards.get(bid + ":" + view); if (was) URL.revokeObjectURL(was.url);
  dsBoards.set(bid + ":" + view, { mark, url: URL.createObjectURL(blob), blob });
}
async function dsKeepFile(id, blob, added, sticker) {
  await dsStore.put("file:" + id, { blob, added: added || "", sticker: sticker || null });
  const was = dsInfo.get(id); if (was && was.url) URL.revokeObjectURL(was.url);
  dsInfo.set(id, { url: URL.createObjectURL(blob), added: added || "", blob, sticker: sticker || null });
}
/** A picture this device has: from this session, or from the device store. null if it hasn't. */
async function dsFileHere(id) {
  const now = dsInfo.get(id); if (now && now.blob) return now;
  const kept = await dsStore.get("file:" + id); if (!kept || !kept.blob) return null;
  dsInfo.set(id, { url: URL.createObjectURL(kept.blob), added: kept.added || "", blob: kept.blob, sticker: kept.sticker || null });
  return dsInfo.get(id);
}
const photoOf = (data, mime) => photoBlob(data, mime || "image/png");
/** Fetches the pictures this device hasn't got (for the parts given), one part per call so no answer carries more than one
    picture of up to 10 MB, and notes any that are gone. The ones that came are kept even if another fails; then it throws. */
async function dsFetchFiles(row, bid, parts) {
  const gone = [], back = []; let failed = null;
  for (const k of parts) {
    try {
      const f = ((await server("getDesignFiles", { row, id: bid, parts: [k] })).files || {})[k]; if (!f) continue;
      if (f.gone) { gone.push(f.id); continue; }
      back.push(f.id); await dsKeepFile(f.id, photoOf(f.data, f.mime), f.added);
    } catch (x) { failed = failed || x; }
  }
  await dsKeepGone(gone, back);
  if (failed) throw failed;
}
/** The live pictures of a booking on this device: {blobs, missing (parts this device hasn't got)}. */
async function dsPartsHere(b) {
  const live = dsLive(b), blobs = {}, missing = [];
  for (const k of DS_KEYS) { if (!live[k]) continue; const f = await dsFileHere(live[k]); if (f) blobs[k] = f.blob; else missing.push(k); }
  return { blobs, missing };
}
/** Draws both views from the pictures (fetching any this device hasn't got) and keeps them. Gives back the mark drawn. */
async function dsDrawHere(row) {
  let b = dsAt(row); if (!b) throw new Error("");
  let parts = await dsPartsHere(b);
  if (parts.missing.length) { await dsFetchFiles(row, b.id, parts.missing); b = dsAt(row); if (!b) throw new Error(""); parts = await dsPartsHere(b); if (parts.missing.length) throw new Error(""); }
  const mark = dsMark(b), bid = b.id, sticker = parts.blobs.sticker ? dsPlace(await dsStickerInfo(dsLive(b).sticker), dsWidth(b)) : null;
  for (const v of DS_VIEWS) await dsKeepBoard(bid, v, mark, await dsDrawBoard(v, parts.blobs, sticker));
  return { bid, mark };
}
/** Saves the two board pictures this device drew to the client's folder, for other phones. Quiet if it can't. */
const dsJobs = new Map();
/**
 * Makes sure this device has both board pictures of the booking's design (Aadil's 4.3): from this session, the device store,
 * the board pictures in Drive (if their mark matches and no part is gone), or else drawn here from the pictures, with
 * fresh board pictures saved for the other phones. One job per design at a time.
 */
function dsLoad(row) {
  const b = dsAt(row); if (!b || !dsCount(b)) return Promise.resolve(false);
  if (dsReady(b)) return Promise.resolve(true);
  const key = b.id + "|" + dsMark(b); if (dsJobs.has(key)) return dsJobs.get(key);
  const job = (async () => {
    await dsGoneReady;
    let now = dsAt(row); if (!now) return false;
    const bid = now.id, mark = dsMark(now);
    const kept = await Promise.all(DS_VIEWS.map(v => dsStore.get("board:" + bid + ":" + v)));
    if (kept.every(x => x && x.mark === mark && x.blob)) { for (let i = 0; i < DS_VIEWS.length; i++) await dsKeepBoard(bid, DS_VIEWS[i], mark, kept[i].blob); return true; }
    const here = await dsPartsHere(now);
    if (!here.missing.length) { await dsDrawHere(row); return true; }       /* every picture is on this device: drawn here, at once */
    const res = await server("getDesignBoard", { row, id: bid, views: [] });      /* version 36: only which pictures are gone; the board is drawn here */
    const f = dsFilesOf(now), gone = (res.gone || []).map(k => txt(f[k])).filter(Boolean), back = DS_KEYS.filter(k => txt(f[k]) && !(res.gone || []).includes(k)).map(k => txt(f[k]));
    await dsKeepGone(gone, back);
    now = dsAt(row); if (!now || !dsCount(now)) return false;
    await dsDrawHere(row);                                                  /* version 36: nothing is saved to Drive unless he taps Upload to Drive */
    return true;
  })();
  dsJobs.set(key, job);
  job.then(() => dsJobs.delete(key), () => dsJobs.delete(key));
  return job;
}
/** Asks Drive which of the booking's pictures are gone (no pictures are sent). Quiet if it can't. */
async function dsCheckGone(row) {
  const b = dsAt(row); if (!b || !DS_KEYS.some(k => txt(dsFilesOf(b)[k]))) return;
  try {
    const res = await server("getDesignBoard", { row, id: b.id, views: [] }), now = dsAt(row); if (!now) return;
    const f = dsFilesOf(now), parts = res.gone || [];
    await dsKeepGone(parts.map(k => txt(f[k])).filter(Boolean), DS_KEYS.filter(k => txt(f[k]) && !parts.includes(k)).map(k => txt(f[k])));
  } catch (x) { /* offline: what this device knows stands */ }
}

/* ---------- the background: the coming events' boards, a few at a time, soonest first ---------- */
let dsSoonTimer = 0, dsRunning = 0;
const dsTried = new Set();                 /* designs (id|mark) already tried this session, so a failure isn't tried over and over */
function dsSoon() { if (!dsWarmed) dsWarm(); clearTimeout(dsSoonTimer); dsSoonTimer = setTimeout(dsBackground, 2500); }
let dsWarmed = false;
/** Once, as soon as there is data: the boards this device keeps, read from its own store (no internet), so the card and the
    sheet show them at once after the app restarts. */
async function dsWarm() {
  if (dsWarmed || !S.data) return; dsWarmed = true;
  await dsGoneReady;
  for (const b of (S.data && S.data.bookings) || []) {
    if (!dsCount(b) || dsReady(b)) continue;
    const mark = dsMark(b);
    for (const v of DS_VIEWS) {
      const kept = await dsStore.get("board:" + b.id + ":" + v);
      if (kept && kept.mark === mark && kept.blob && !dsBoards.has(b.id + ":" + v)) dsBoards.set(b.id + ":" + v, { mark, url: URL.createObjectURL(kept.blob), blob: kept.blob });
    }
  }
}
function dsBackground() {
  if (!S.data || document.visibilityState === "hidden") return;
  if (saving) { dsSoon(); return; }                                         /* never alongside a save */
  const today = todayIso(), queue = (S.data.bookings || []).filter(b => { const f = moneyOf(b); return !f.cancelled && f.date && f.date >= today && dsCount(b) && !dsReady(b) && !dsTried.has(b.id + "|" + dsMark(b)); })
    .sort((a, b) => (moneyOf(a).date < moneyOf(b).date ? -1 : 1));
  while (dsRunning < 2 && queue.length) {
    const b = queue.shift(), row = b.row; dsTried.add(b.id + "|" + dsMark(b)); dsRunning++;
    dsLoad(row).then(ok => { if (ok) dsArrived(row); }).catch(() => {}).then(() => { dsRunning--; setTimeout(dsBackground, 300); });
  }
  if (!dsRunning && !queue.length) dsTidy();
}
let dsTidied = false;
/** Once a session: drops pictures this device keeps for designs that have changed or bookings that are gone. */
async function dsTidy() {
  if (dsTidied || !S.data) return; dsTidied = true;
  const ids = new Set(), books = new Set();
  (S.data.bookings || []).forEach(b => { books.add(b.id); DS_KEYS.forEach(k => { const id = txt(dsFilesOf(b)[k]); if (id) ids.add(id); }); });
  for (const key of await dsStore.keys()) {
    const p = String(key).split(":");
    if ((p[0] === "file" && !ids.has(p[1])) || (p[0] === "board" && !books.has(p[1]))) await dsStore.del(key);
  }
  const keep = Array.from(dsGone).filter(id => ids.has(id));
  if (keep.length !== dsGone.size) { dsGone.clear(); keep.forEach(id => dsGone.add(id)); await dsStore.put("gone", keep); }
}
/** A board arrived on this device: the open card's tile follows, and the open sheet (unless sheet = false). */
function dsArrived(row, sheet) {
  const b = dsAt(row); if (!b) return;
  if (fc && fc.row === row && fc.item && fc.item.booking) dsTileIn(b);
  if (sheet !== false && sheetKind === "design" && ds && ds.row === row) keepFocus(dsDraw);
}

/* ---------- the card's Design tile (layout C) ---------- */
/** The tile: the board (angle) with "Design" along a dark fade; on the glass a palette while this device hasn't got the
    picture yet, or a plus and "Add the design" before anything is uploaded. "Design, 1 of 2" while one is missing. */
function designTile(b) {
  const n = dsCount(b), all = DS_KEYS.length, url = n ? dsBoardUrl(b, "angle") : "", words = !n ? "Add the design" : n < all ? "Design, " + n + " of " + all : "Design";
  return "<button type=\"button\" class=\"fact fdes" + (url ? " pic" : "") + "\" data-act=\"design\" data-fid=\"fc-design\" data-st=\"" + n + (url ? "p" : "") + "\" aria-label=\"" + esc(words + ", " + b.client) + "\">" +
    (url ? "<img alt=\"\" src=\"" + url + "\"><span class=\"fdw\">" + words + "</span>" : cardIcon(n ? DS_PALETTE : CARD_ICONS.add, 26) + "<span class=\"fdg\">" + words + "</span>") + "</button>";
}
/** The card opened: if this device hasn't got the board yet, it is fetched, and fades in when it arrives. The card never waits. */
function dsCardOpened(b) {
  if (!dsCount(b) || dsBoardUrl(b, "angle")) return;
  const row = b.row; dsLoad(row).then(ok => { if (ok) dsArrived(row); }).catch(() => {});
}
/** The tile, brought up to date where it is (the picture fades in over 200 ms; no fade with reduced motion). */
function dsTileIn(b) {
  const old = fc && $(".fact[data-act=design]", fc.ov); if (!old) return;
  const fresh = designTile(b), st = /data-st="([^"]*)"/.exec(fresh)[1]; if (old.dataset.st === st) return;
  const had = document.activeElement === old, pic = /p$/.test(st) && !/p$/.test(old.dataset.st || "");
  old.outerHTML = fresh;
  const now = $(".fact[data-act=design]", fc.ov);
  if (pic && !fcReduced()) { const img = $("img", now); img.classList.add("fdin"); requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("on"))); }
  if (had) focusQuietly(now);
}

/* ---------- the Design sheet ---------- */
let ds = null;                                  /* {row, page: "add" | "board" | "edit", err, fail (the mark that couldn't be loaded)} */
const dsPend = new Map();                       /* "<row>:<part>" → {url}: a picture chosen and still saving */
let dsView = (() => { try { return localStorage.getItem(DS_VIEW_KEY) === "front" ? "front" : "angle"; } catch (x) { return "angle"; } })();
let dsInput = null;
/** The file chooser: one input, kept across the sheet's redraws so a picture chosen while it redraws still arrives. No
    capture, so the photo library and Files both show. */
function dsChooser() {
  if (!dsInput) {
    dsInput = document.createElement("input");
    Object.assign(dsInput, { type: "file", accept: "image/png,image/jpeg,image/webp", id: "ds-file" });
    dsInput.className = "ds-file"; dsInput.setAttribute("aria-hidden", "true"); dsInput.tabIndex = -1;      /* out of sight, not display:none: an older iPhone won't open a hidden one */
    dsInput.addEventListener("change", () => { const file = dsInput.files && dsInput.files[0], part = dsInput.dataset.part, row = +dsInput.dataset.row; dsInput.value = ""; if (file && part && row) dsChoose(row, part, file); });
  }
  return dsInput;
}
/** Opens the Design sheet: on Add before anything is uploaded, otherwise on the board. */
function openDesign(row, page) {
  const b = dsAt(row); if (!b) return;
  ds = { row, page: page || (dsCount(b) ? "board" : "add"), err: "", fail: "" };
  dsDraw(); focusQuietly($("#dlg-title", dlg));
  dsCheckGone(row);
}
/** Another page of the sheet, focus on its heading. */
function dsGo(page) {
  if (!ds) return; ds.page = page; ds.err = "";
  const said = $("#said", dlg); if (said) said.textContent = "";               /* "Saved the picture…" belongs to the page it was said on */
  dsDraw(); focusQuietly($("#dlg-title", dlg)); dlg.scrollTop = 0;
}
function dsDraw() {
  const b = ds && dsAt(ds.row); if (!b) { hide(); return; }
  const board = ds.page === "board";
  const said = sheetKind === "design" && $("#said", dlg) ? $("#said", dlg).textContent : "";
  if (dlg.open && sheetKind === "design" && ds.drawn !== ds.page) swapNext = true;      /* version 52: another page of the Design sheet cross-fades in place */
  ds.drawn = ds.page;
  show("design", ds.page === "pick" ? dsPickHtml(b) : board ? dsBoardHtml(b) : dsAddHtml(b, ds.page === "edit"), "dssheet" + (board && !phone() ? " wide" : ""));
  dlg.setAttribute("aria-label", ds.page === "pick" ? dsPickTitle() : board ? "Design, " + b.client : ds.page === "edit" ? "Edit uploads" : "Design");
  const slot = $("#said", dlg); if (slot && said) slot.textContent = said;
  if (ds.page === "pick") { if (!ds.pics && !ds.loading) dsPickLoad(ds.row); }
  else if (board) dsBoardFill(b); else dsThumbsFill(b);
}
const dsHead = (title, sub, pill) => "<div class=\"ci-h ds-h\"><div class=\"t\"><h2 id=\"dlg-title\" tabindex=\"-1\" data-fid=\"ds-title\">" + title + "</h2><p class=\"ci-s\"><span>" + sub + "</span></p></div>" + (pill || "") + "</div>";
const dsWho = b => esc(b.client) + (txt(b.invoice) ? ", <b>" + esc(b.invoice) + "</b>" : "");
/** The Add page (edit = the Edit uploads page). */
function dsAddHtml(b, edit) {
  const n = dsCount(b);
  return dsHead(edit ? "Edit uploads" : "Design", dsWho(b), edit ? "<button class=\"ci-pill\" type=\"button\" data-do=\"ds-board\" data-fid=\"ds-done\">Done</button>" : "") +
    "<p class=\"ds-lede\">" + (edit ? "Pick a different picture to swap one out." : "Pick the two pictures from the client’s folder in Drive. The board then shows them in 3D.") + "</p>" +
    "<div class=\"ds-slots\">" + DS_PARTS.map(p => dsSlot(b, p)).join("") + "</div>" + dsWidthHtml(b) +
    "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(ds.err) + "</p>" +
    "<p class=\"ds-note ds-tip\">Download the Canva pages into this client’s folder in 07 Client Designs, then pick them here.</p>" +
    "<p class=\"said\" id=\"said\" role=\"status\"></p>" +
    "<button class=\"btn big ds-go\" type=\"button\" data-do=\"ds-board\" data-fid=\"ds-show\"" + (n ? "" : " disabled") + ">Show on the board</button>";
}
/** One of the two rows: the whole row is one button that opens the phone's picture chooser. The Sticker row also says, once
    its page is read, the two stickers' sizes and anything that won't fit. */
function dsSlot(b, p) {
  const part = p[0], id = dsLive(b)[part], gone = dsGoneParts(b).includes(part), pend = dsPend.get(b.row + ":" + part), info = id ? dsInfo.get(id) : null;
  const has = !!(id || pend), url = pend ? pend.url : info ? info.url : "";
  const hint = pend ? "Saving…" : id ? (info && info.added ? "Added " + day_(info.added) : p[2]) : gone ? DS_GONE_LINE : p[2];
  const pill = has ? "Replace" : gone ? "Add again" : "Choose";
  const read = part === "sticker" && id && !pend ? dsStickerKnown(b) : null, sizes = dsStickerSizes(read), lines = dsStickerLines(read);
  return "<button type=\"button\" class=\"ds-slot wm-card" + (gone && !pend ? " gone" : "") + "\" data-do=\"ds-pick\" data-part=\"" + part + "\" data-fid=\"ds-pick-" + part + "\"" + (pend ? " aria-disabled=\"true\"" : "") +
    " aria-label=\"" + esc([p[1], sizes, hint].filter(Boolean).concat(lines, [pill]).join(". ").replace(/\.\./g, ".")) + "\">" +
    "<span class=\"ds-th" + (has ? (part === "screen" ? "" : " light") + (url ? "" : " wait") : " none") + "\" aria-hidden=\"true\">" + (url ? "<img alt=\"\" src=\"" + url + "\">" : has ? "" : cardIcon(CARD_ICONS.add, 22)) + "</span>" +
    "<span class=\"ds-tx\" aria-hidden=\"true\"><b>" + p[1] + "</b>" + (sizes ? "<span class=\"ds-size\">" + esc(sizes) + "</span>" : "") + "<span>" + esc(hint) + "</span>" + lines.map(l => "<span class=\"ds-warn\">" + esc(l) + "</span>").join("") + "</span><span class=\"ds-pill\" aria-hidden=\"true\">" + pill + "</span></button>";
}
/** The rows' little pictures: from this device, or fetched from Drive for the ones it hasn't got (another phone's uploads);
    and what was measured on the sticker page, worked out once. */
async function dsThumbsFill(b) {
  const row = b.row, live = dsLive(b), want = DS_KEYS.filter(k => live[k] && !(dsInfo.get(live[k]) || {}).url), read = live.sticker && !dsStickerKnown(b);
  if (!want.length && !read) return;
  const fetch = [];
  for (const k of want) if (!(await dsFileHere(live[k]))) fetch.push(k);
  if (fetch.length) { try { await dsFetchFiles(row, b.id, fetch); } catch (x) { /* the rows keep their words; the board says if it can't load */ } }
  if (read && (await dsFileHere(live.sticker))) await dsStickerInfo(live.sticker);
  /* drawn again only if something came in, so this never goes round in a circle */
  const now = dsAt(row);
  if (sheetKind === "design" && ds && ds.row === row && ds.page !== "board" && (want.some(k => (dsInfo.get(live[k]) || {}).url) || (read && now && dsStickerKnown(now)))) keepFocus(dsDraw);
}
/** The board page. On a laptop Front and Angle sit side by side, with no switch. */
function dsBoardHtml(b) {
  const live = dsLive(b), gone = dsGoneParts(b), off = DS_PARTS.filter(p => !live[p[0]] && !gone.includes(p[0])).map(p => p[1]);
  const lose = DS_PARTS.filter(p => gone.includes(p[0])).map(p => p[1]), sayAll = names => listAnd(names.map((n, i) => i ? n.toLowerCase() : n));
  const missing = (off.length ? sayAll(off) + " not added yet." : "") + (lose.length ? (off.length ? " " : "") + sayAll(lose) + (lose.length > 1 ? " are" : " is") + " no longer in Drive." : "");
  const what = [esc(txt(b.type)), txt(b.invoice) ? "<b>" + esc(b.invoice) + "</b>" : ""].filter(Boolean).join(", ");
  const views = phone() ? [dsView] : DS_VIEWS, ready = views.every(v => dsBoardUrl(b, v)), failed = !ready && ds.fail === dsMark(b);
  return dsHead(esc(b.client), what, "<button class=\"ci-pill\" type=\"button\" data-do=\"ds-edit\" data-fid=\"ds-edit\">" + ciIcon(CI_ICON.edit, 15) + "Edit uploads</button>") +
    (phone() ? "<div class=\"ds-seg wm-track\" role=\"group\" aria-label=\"View of the board\">" + DS_VIEWS.map(v => "<button type=\"button\" class=\"wm-seg\" data-do=\"ds-view\" data-view=\"" + v + "\" data-fid=\"ds-view-" + v + "\" aria-pressed=\"" + (v === dsView) + "\">" + (v === "front" ? "Front" : "Angle") + "</button>").join("") + "</div>" : "") +
    "<div class=\"ds-boards\">" + views.map(v => { const url = dsBoardUrl(b, v);
      return "<figure class=\"ds-fig\"><img class=\"ds-board\" id=\"ds-board-" + v + "\" src=\"" + (url || "assets/board-" + v + ".jpg") + "\" alt=\"" + esc(url ? b.client + "’s board, " + v + " view, with the design on it" : "The board, " + v + " view, before the design is on it") + "\">" +
        (phone() ? "" : "<figcaption>" + (v === "front" ? "Front" : "Angle") + "</figcaption>") + "</figure>"; }).join("") + "</div>" +
    (!dsCount(b) ? "<p class=\"ds-wait\" id=\"ds-wait\" role=\"status\"></p>" : failed ? "<p class=\"ds-wait ds-fail\" id=\"ds-wait\">Couldn’t load the design. Check the internet and try again.</p><button class=\"btn line ds-retry\" type=\"button\" data-do=\"ds-retry\" data-fid=\"ds-retry\">Try again</button>"
      : "<p class=\"ds-wait\" id=\"ds-wait\" role=\"status\">" + (ready ? "" : "Putting the design on…") + "</p>") +
    dsStickerLines(dsStickerKnown(b)).map(l => "<p class=\"ds-warn\">" + esc(l) + "</p>").join("") +
    (missing ? "<button type=\"button\" class=\"ds-miss\" data-do=\"ds-edit\" data-fid=\"ds-miss\">" + esc(missing) + "</button>" : "") +
    "<p class=\"err\" id=\"err\" role=\"alert\"></p><p class=\"said\" id=\"said\" role=\"status\"></p>" +
    "<div class=\"ds-two\"><button class=\"btn big ds-up\" type=\"button\" data-do=\"ds-upload\" data-fid=\"ds-upload\"" + (ready && !dsUploading ? "" : " disabled") + ">Upload to Drive</button>" +
    "<button class=\"btn big ds-dl\" type=\"button\" data-do=\"ds-download\" data-fid=\"ds-download\"" + (ready ? "" : " disabled") + ">" + (views.length > 1 ? "Download pictures" : "Download picture") + "</button></div>";
}
/** The board page wants a picture this device hasn't got yet: it is made or fetched, then the page is drawn again. */
function dsBoardFill(b) {
  dsStickerFill(b);
  const views = phone() ? [dsView] : DS_VIEWS; if (!dsCount(b) || views.every(v => dsBoardUrl(b, v)) || ds.fail === dsMark(b)) return;
  const row = b.row, mark = dsMark(b);
  /* drawn again once it is there. If nothing changed (the same design, still not there), it says it couldn't load
     instead of trying again and again; a design that changed meanwhile (a picture found gone) is tried afresh */
  const after = () => {
    dsArrived(row, false);
    if (!(sheetKind === "design" && ds && ds.row === row)) return;
    const now = dsAt(row); if (now && dsMark(now) === mark && !views.every(v => dsBoardUrl(now, v))) ds.fail = mark;
    if (ds.page === "board") keepFocus(dsDraw);
  };
  dsLoad(row).then(after, after);
}

/** The board page says what was measured on the sticker page. A phone that has the board pictures from Drive but not the page
    fetches the page once, quietly, and reads it. */
const dsStickerTried = new Set();
async function dsStickerFill(b) {
  const id = dsLive(b).sticker, row = b.row; if (!id || dsStickerKnown(b) || dsStickerTried.has(id)) return;
  dsStickerTried.add(id);
  try { if (!(await dsFileHere(id))) await dsFetchFiles(row, b.id, ["sticker"]); if (await dsFileHere(id)) await dsStickerInfo(id); } catch (x) { dsStickerTried.delete(id); return; }
  const now = dsAt(row); if (now && dsStickerKnown(now) && sheetKind === "design" && ds && ds.row === row && ds.page === "board") keepFocus(dsDraw);
}

/* ---------- choosing a picture ---------- */
/** The picture to send: the file itself when it is small enough, or a smaller copy (see DS_MOST). Throws if it isn't a picture. */
async function dsPrepare(part, file) {
  const type = String(file.type || "").toLowerCase();
  if (type && !/^image\/(png|jpeg|webp)$/.test(type)) throw new Error(DS_NOT_A_PICTURE);
  let img; try { img = await dsImage(file); } catch (x) { throw new Error(DS_NOT_A_PICTURE); }
  const w = img.naturalWidth, h = img.naturalHeight; if (!w || !h) throw new Error(DS_NOT_A_PICTURE);
  if ((type === "image/png" || type === "image/jpeg") && file.size <= DS_MOST && (part !== "screen" || w <= DS_SCREEN_W)) return { blob: file, mime: type };
  if (part === "screen") {
    const k = Math.min(1, DS_SCREEN_W / w), c = dsCanvas(img, w * k, h * k);
    try { const blob = await dsBlob(c, "image/jpeg", 0.9); if (blob.size <= DS_MOST) return { blob, mime: "image/jpeg" }; } finally { freeCanvas(c); }
  } else {
    for (const most of DS_STICKER_W) {
      const k = Math.min(1, most / w), c = dsCanvas(img, w * k, h * k);
      try { const blob = await dsBlob(c, "image/png"); if (blob.size <= DS_MOST) return { blob, mime: "image/png" }; } finally { freeCanvas(c); }
    }
  }
  throw new Error("That picture is too big. Try a smaller one.");
}
/**
 * A picture chosen for a part: it shows in its row at once with "Saving…", then saves by itself (nothing is held for a
 * Confirm). If it fails, the row goes back to what it was and the reason shows under the rows (a toast if the sheet has
 * closed). Once saved, this device keeps it, the board is drawn again and its two pictures are saved for the other phones.
 */
async function dsChoose(row, part, file) {
  const b = dsAt(row); if (!b) return;
  const key = row + ":" + part, name = DS_PART_NAME[part];
  if (dsPend.has(key)) return;
  let pic;
  try { pic = await dsPrepare(part, file); }
  catch (x) { dsSay(row, x.message || DS_NOT_A_PICTURE); return; }
  const pend = { url: URL.createObjectURL(pic.blob) }; dsPend.set(key, pend);
  if (ds && ds.row === row) ds.err = "";
  dsRedraw(row);
  saving++;
  try {
    let read = null;                                                         /* a sticker page is read once, here, and kept with the file */
    if (part === "sticker") { try { read = await dsReadSticker(pic.blob); } catch (x) { read = { v: DS_READ_V, none: true, over: [] }; } }
    const res = await server("saveDesignFile", { row, id: b.id, part, mime: pic.mime, data: (await asDataUrl(pic.blob)).split(",")[1] });
    await dsKeepFile(res.id, pic.blob, res.added, read);
    const now = dsAt(row);
    if (now) { const was = txt(dsFilesOf(now)[part]); designOf(now).files = Object.assign({ screen: "", sticker: "" }, dsFilesOf(now), { [part]: res.id }); if (was && was !== res.id) { dsStore.del("file:" + was); dsInfo.delete(was); } }
    if (newest || answers) mixed = true;                                     /* an answer read before this landed would undo it */
    dsPend.delete(key); URL.revokeObjectURL(pend.url);
    refresh();
    dsBoardsAgain(row);
  } catch (x) {
    dsPend.delete(key); URL.revokeObjectURL(pend.url); dsRedraw(row);
    dsSay(row, "The " + name.toLowerCase() + " didn’t save. " + why(x), b.client);
  } finally { saving--; settle(); }
}
/** A reason under the rows while the sheet is open on that client; otherwise a toast that names the client. */
function dsSay(row, words, client) {
  if (sheetKind === "design" && ds && ds.row === row && ds.page !== "board") { ds.err = words; const slot = $("#err", dlg); if (slot) { slot.textContent = words; const ok = $("#said", dlg); if (ok) ok.textContent = ""; } return; }
  toast(client ? client + ": " + words.charAt(0).toLowerCase() + words.slice(1) : words);
}
function dsRedraw(row) { if (sheetKind === "design" && ds && ds.row === row) keepFocus(dsDraw); }
const dsAfterUpload = {};
/** After an upload: the board drawn again from the pictures and saved for the other phones, one at a time per client (the
    newest set wins: a draw that is overtaken by another upload goes round once more). */
function dsBoardsAgain(row) {
  const job = dsAfterUpload[row] || (dsAfterUpload[row] = { on: false, again: false });
  if (job.on) { job.again = true; return; }
  job.on = true;
  (async () => {
    do {
      job.again = false;
      if (DS_KEYS.some(k => dsPend.has(row + ":" + k))) continue;            /* another of its pictures is still saving: that one draws */
      const b = dsAt(row); if (!b || !dsCount(b)) break;
      try { await dsDrawHere(row); dsArrived(row); }
      catch (x) { if (sheetKind === "design" && ds && ds.row === row && ds.page === "board") { ds.fail = dsMark(dsAt(row) || b); keepFocus(dsDraw); } }
    } while (job.again);
    job.on = false;
  })();
}

/* ---------- the download: the view showing (both on a laptop), 1080 × 1800, through the share sheet or the downloads ---------- */
async function dsDownload(el) {
  const b = ds && dsAt(ds.row); if (!b || el.disabled) return;
  const views = phone() ? [dsView] : DS_VIEWS, stem = fileSafe([b.invoice, withoutBrackets(b.client)].filter(Boolean).join(" ")) + ", board ";
  const files = views.map(v => ({ v, kept: dsBoards.get(b.id + ":" + v) })).filter(x => x.kept && x.kept.mark === dsMark(b)).map(x => ({ name: stem + x.v + ".jpg", blob: x.kept.blob }));
  if (!files.length) return;
  const how = await handOver(files);
  if (how === "saved") toast(files.length > 1 ? "Saved the 2 pictures to your downloads." : "Saved the picture to your downloads.");
  else if (how === "blocked") say(files.length > 1 ? "The pictures didn’t save. Try again." : "The picture didn’t save. Try again.");
}

/* ---------- taps ---------- */
Object.assign(TAPS, {
  "ds-open": el => {                         /* the checklist's why sheet: Open the design; closing it goes back there */
    const row = +el.dataset.row, whyBack = sheetReturn; openDesign(row);
    sheetReturn = () => { openWhy(row, "design", true); sheetReturn = whyBack; };
  },
  "ds-pick": el => {                         /* version 36: the pictures in the client's folder, not the phone's own */
    if (!ds || el.getAttribute("aria-disabled") === "true") return;
    ds.back = ds.page; ds.part = el.dataset.part; ds.pics = null; ds.loading = false; dsGo("pick");
  },
  "ds-pick-back": () => { if (ds) { ds.pics = null; dsGo(ds.back || "add"); } },
  "ds-pick-again": () => { if (ds) { ds.pics = null; ds.err = ""; ds.loading = false; dsDraw(); } },
  "ds-use": el => dsUse(el.dataset.file),
  "ds-upload": el => dsUpload(el),
  "ds-board": el => { if (!el.disabled) dsGo("board"); },
  "ds-edit": () => dsGo("edit"),
  "ds-view": el => {
    const v = el.dataset.view; if (v === dsView || !ds) return;
    dsView = v; try { localStorage.setItem(DS_VIEW_KEY, v); } catch (x) { /* remembered for this session only */ }
    keepFocus(dsDraw);
  },
  "ds-retry": () => { if (!ds) return; ds.fail = ""; dsTried.clear(); dsDraw(); focusQuietly($("#dlg-title", dlg)); },
  "ds-download": el => dsDownload(el)
});
SHEETS.design = {
  sync() { if (ds && dsAt(ds.row)) keepFocus(dsDraw); else hide(); },
  /* closed (a swipe down, the dark layer, Escape, the back gesture): back on the card's Design tile if the card is out */
  closed() { ds = null; if (fc && fc.phase === "open") focusQuietly($(".fact[data-act=design]", fc.ov)); }
};

/* ---------- the sticker width (version 35) ----------
   A box under the Sticker row on Add and Edit uploads: whole millimetres, 650 at most, 50 at least. A good number saves by
   itself when he leaves the box or presses Done; one out of range stays as typed, with a warning, and nothing is saved; an
   empty box or one that isn't a whole number goes back to the saved width. The size line and the board follow at once. */
let dsTyped = null;                              /* {row, text}: what is in the box but not saved (kept across the sheet's redraws) */
const DS_WIDTH_WORDS = { most: "650 mm is the most.", least: "50 mm is the least.", hint: "The top sticker, edge to edge. 650 mm at most.", saving: "Saving the width…",
  old: "The sticker width can’t be saved yet: the tracker’s script needs updating. The board uses 650 mm." };
/** What the box says about what is typed: too wide, too narrow, or nothing. */
const dsWidthWarn = text => /^\d+$/.test(text) ? (+text > DS_WIDTH.most ? DS_WIDTH_WORDS.most : +text < DS_WIDTH.least ? DS_WIDTH_WORDS.least : "") : "";
let dsWidthNote = { row: 0, words: "" };         /* the line under the box while a width saves, or why it didn't */
function dsWidthHtml(b) {
  const typed = dsTyped && dsTyped.row === b.row ? dsTyped.text : String(dsWidth(b)), warn = dsWidthWarn(typed), note = dsWidthNote.row === b.row ? dsWidthNote.words : "";
  return "<div class=\"fld ds-width\"><label for=\"ds-width\">Sticker width<span class=\"sr\"> in millimetres</span></label>" +
    "<div class=\"ds-wbox\"><input class=\"inp wm-card\" id=\"ds-width\" data-fid=\"ds-width\" type=\"text\" inputmode=\"numeric\" pattern=\"[0-9]*\" enterkeyhint=\"done\" autocomplete=\"off\" maxlength=\"6\" value=\"" + esc(typed) + "\" aria-describedby=\"ds-whint ds-wwarn ds-wnote\"" + (warn ? " aria-invalid=\"true\"" : "") + "><span class=\"ds-mm\" aria-hidden=\"true\">mm</span></div>" +
    "<small id=\"ds-whint\">" + DS_WIDTH_WORDS.hint + "</small>" +
    "<p class=\"ds-warn ds-wwarn\" id=\"ds-wwarn\" role=\"alert\">" + esc(warn) + "</p><p class=\"ds-wnote\" id=\"ds-wnote\" role=\"status\">" + esc(note) + "</p></div>";
}
/* as he types: what is in the box is kept, and a number out of range says so at once */
dlg.addEventListener("input", e => {
  if (sheetKind !== "design" || !ds || e.target.id !== "ds-width") return;
  const text = e.target.value.trim(); dsTyped = { row: ds.row, text: e.target.value };
  const w = $("#ds-wwarn", dlg), words = dsWidthWarn(text); if (w && w.textContent !== words) w.textContent = words;
  if (words) e.target.setAttribute("aria-invalid", "true"); else e.target.removeAttribute("aria-invalid");
});
/* leaving the box, or Done on the keypad: a good number saves; one out of range stays; anything else goes back */
dlg.addEventListener("change", e => { if (sheetKind === "design" && ds && e.target.id === "ds-width") dsWidthLeave(e.target); });
dlg.addEventListener("keydown", e => { if (sheetKind === "design" && ds && e.target.id === "ds-width" && e.key === "Enter") { e.preventDefault(); e.target.blur(); dsWidthLeave(e.target); } });
dlg.addEventListener("focusout", e => { if (sheetKind === "design" && ds && e.target.id === "ds-width") dsWidthLeave(e.target); });
function dsWidthLeave(input) {
  const row = ds.row, b = dsAt(row); if (!b) return;
  const text = input.value.trim();
  if (dsWidthWarn(text)) { dsTyped = { row, text: input.value }; return; }                         /* out of range: stays as typed, nothing saved */
  if (!dsWidthOk(text)) { dsTyped = null; input.value = String(dsWidth(b)); input.removeAttribute("aria-invalid"); const w = $("#ds-wwarn", dlg); if (w) w.textContent = ""; return; }     /* empty, or not a whole number: back to the saved width */
  if (+text === dsWidth(b) && !(dsWidthNote.row === row && dsWidthNote.failed)) { dsTyped = null; input.value = text; return; }
  dsSaveWidth(row, +text);
}
/** Saves the client's sticker width. The size line and the board follow at once; if it doesn't save, they go back, the box
    keeps what he typed and says why, and leaving it again tries again. */
async function dsSaveWidth(row, width) {
  const b = dsAt(row); if (!b) return;
  const id = b.id, typed = String(width);
  dsTyped = null; dsWidthNote = { row, words: DS_WIDTH_WORDS.saving };
  const ok = await saveLatest("width:" + id, "setStickerWidth", { row, id, width }, width,
    () => { const x = dsAt(row); return x ? txt(x.designs.stickerWidth) : ""; },
    v => { const x = dsAt(row); if (x) designOf(x).stickerWidth = v === "" ? "" : v; });
  const now = dsAt(row); if (!now) return;
  if (ok) { dsWidthNote = { row, words: "" }; if (dsWidth(now) === width) dsBoardsAgain(row); }
  else if (ok === false) {
    const said = $("#err", dlg), words = said && said.textContent ? said.textContent : "";
    dsTyped = { row, text: typed };
    dsWidthNote = { row, failed: true, words: /Unknown request/i.test(words) ? DS_WIDTH_WORDS.old : words.replace(/^That didn’t save\. /, "The sticker width didn’t save. ") };
    if (said) said.textContent = "";
  }
  dsRedraw(row);
}

/* ---------- version 36: picking the screen and sticker from the client's Drive folder, and Upload to Drive ----------
   Aadil downloads the Canva pages into the client's folder in 07 Client Designs; the app lists the pictures there and links the
   one he taps (no upload, copy or rename). The board is saved to that folder only when he taps Upload to Drive. */
const dsPickTitle = () => ds && ds.part === "sticker" ? "Choose the sticker" : "Choose the screen";
function dsPickHtml(b) {
  const sub = dsWho(b), back = "<button class=\"ci-pill\" type=\"button\" data-do=\"ds-pick-back\" data-fid=\"ds-pick-back\">Back</button>", r = ds.pics, used = txt(dsLive(b)[ds.part]);
  let body;
  if (ds.loadErr) body = "<p class=\"ds-wait ds-fail\" role=\"status\">" + esc(ds.loadErr) + "</p><button class=\"btn line\" type=\"button\" data-do=\"ds-pick-again\" data-fid=\"ds-pick-again\">Try again</button>";
  else if (!r) body = "<p class=\"ds-wait\" role=\"status\">Looking in Drive…</p>";
  else if (!r.pictures.length) body = "<p class=\"ds-empty\">No pictures in " + esc(withoutBrackets(b.client)) + "’s folder yet. Download the Canva pages into it, then come back.</p>" +
      (r.folder ? "<a class=\"ds-open\" href=\"" + esc(r.folder) + "\" target=\"_blank\" rel=\"noopener\" data-fid=\"ds-open-folder\">Open " + esc(r.name || "the folder") + " in Drive</a>" : "") +
      "<button class=\"btn line ds-again\" type=\"button\" data-do=\"ds-pick-again\" data-fid=\"ds-pick-refresh\">Refresh</button>";
  else body = "<p class=\"ds-lede\">In " + esc(r.name) + ", newest first. Tap one to use it.</p><div class=\"ds-pics\">" + r.pictures.map(pc =>
      "<button type=\"button\" class=\"ds-pic wm-card\" data-do=\"ds-use\" data-file=\"" + esc(pc.id) + "\" data-fid=\"ds-use-" + esc(pc.id) + "\"" + (ds.using ? " aria-disabled=\"true\"" : "") + ">" +
      "<span class=\"ds-pth\" aria-hidden=\"true\">" + (pc.thumb ? "<img alt=\"\" src=\"data:image/png;base64," + pc.thumb + "\">" : "") + "</span>" +
      "<span class=\"ds-ptx\"><b>" + esc(pc.name) + "</b><span>" + (ds.using === pc.id ? "Saving…" : "Added " + esc(day_(pc.added)) + (pc.id === used ? ", in use" : "")) + "</span></span></button>").join("") + "</div>" +
      "<button class=\"btn line ds-again\" type=\"button\" data-do=\"ds-pick-again\" data-fid=\"ds-pick-refresh\">Refresh</button>";
  return dsHead(dsPickTitle(), sub, back) + body + "<p class=\"err\" id=\"err\" role=\"alert\">" + esc(ds.err || "") + "</p>";
}
async function dsPickLoad(row) {
  const b = dsAt(row); if (!b || !ds) return;
  ds.loading = true; ds.loadErr = "";
  try { const res = await server("listDesignPictures", { row, id: b.id }); if (ds && ds.row === row && ds.page === "pick") { ds.pics = res; ds.loading = false; keepFocus(dsDraw); } }
  catch (x) { if (ds && ds.row === row && ds.page === "pick") { ds.loading = false; ds.loadErr = "Couldn’t look in Drive. " + why(x); keepFocus(dsDraw); } }
}
/** Links the picture he tapped as the part: its link goes under "Screen file" or "Sticker file". Nothing is uploaded. */
async function dsUse(fileId) {
  if (!ds || ds.using) return;
  const row = ds.row, part = ds.part, b = dsAt(row); if (!b) return;
  ds.using = fileId; ds.err = ""; keepFocus(dsDraw); saving++;
  try {
    const res = await server("linkDesignFile", { row, id: b.id, part, file: fileId });
    const now = dsAt(row);
    if (now) { designOf(now).files = Object.assign({ screen: "", sticker: "" }, dsFilesOf(now), { [part]: res.id }); dsGone.delete(res.id); }
    if (newest || answers) mixed = true;
    if (ds && ds.row === row) { ds.using = ""; ds.pics = null; ds.page = ds.back || "add"; }
    refresh(); if (ds && ds.row === row) { dsDraw(); focusQuietly($("#dlg-title", dlg)); }
  } catch (x) {
    if (ds && ds.row === row) { ds.using = ""; ds.err = "That picture didn’t link. " + why(x); keepFocus(dsDraw); }
  } finally { saving--; settle(); }
}
let dsUploading = false;
/** Upload to Drive: the picture of the view on screen (both on a laptop) saved in the client's folder. */
async function dsUpload(el) {
  const b = ds && dsAt(ds.row); if (!b || el.disabled || dsUploading) return;
  const row = b.row, views = phone() ? [dsView] : DS_VIEWS, mark = dsMark(b);
  const kept = views.map(v => ({ v, kept: dsBoards.get(b.id + ":" + v) })).filter(x => x.kept && x.kept.mark === mark);
  if (!kept.length) return;
  const said = $("#said", dlg), err = $("#err", dlg);
  dsUploading = true; el.disabled = true; if (err) err.textContent = ""; if (said) said.textContent = "Uploading…";
  try {
    let folder = "";
    for (const x of kept) { const res = await server("saveDesignBoard", { row, id: b.id, view: x.v, mark, data: (await asDataUrl(x.kept.blob)).split(",")[1] }); folder = res && res.folder || folder; }
    dsUploading = false;
    const s2 = sheetKind === "design" && ds && ds.row === row ? $("#said", dlg) : null; if (s2) s2.textContent = "Saved to Drive" + (folder ? " in " + folder : "") + ".";
  } catch (x) {
    dsUploading = false;
    const e2 = sheetKind === "design" && ds && ds.row === row ? $("#err", dlg) : null; if (e2) { e2.textContent = "The board didn’t upload. " + why(x); const s3 = $("#said", dlg); if (s3) s3.textContent = ""; }
  }
  const btn = $("[data-fid=ds-upload]", dlg); if (btn) btn.disabled = false;
}
