"use strict";
// Maakt icons/icon-16|32|48|128.png (blauw) en icon-*-groen.png (groen: eigen instellingen actief) (blauw afgerond vlak met een wit vinkje op een tablet). Geen afhankelijkheden:
//   node chrome-extensie/tools/maak-iconen.js
const fs = require("fs"), path = require("path"), zlib = require("zlib");
function crc(buf) { let c, crcv = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crcv ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcv = (crcv >>> 8) ^ c; } return (crcv ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// afstand tot een lijnstuk
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy); t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function render(size, bg) {
  const S = 4, N = size * S, buf = Buffer.alloc(size * size * 4);   // 4x supersampling
  const fg = [255, 255, 255];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const u = (x * S + sx + .5) / N, v = (y * S + sy + .5) / N;   // 0..1
      // afgerond vlak
      const rad = .22, cx = Math.min(Math.max(u, rad), 1 - rad), cy = Math.min(Math.max(v, rad), 1 - rad);
      if (Math.hypot(u - cx, v - cy) > rad) continue;
      let c = bg;
      // tablet: witte omtrek (afgerond rechthoek) met vinkje erin
      const tx0 = .2, tx1 = .8, ty0 = .16, ty1 = .84, tr = .07, lw = .045;
      const qx = Math.min(Math.max(u, tx0 + tr), tx1 - tr), qy = Math.min(Math.max(v, ty0 + tr), ty1 - tr);
      const dOut = Math.hypot(u - qx, v - qy) - tr;     // < 0 binnen de tablet
      const inFrame = dOut <= 0 && dOut > -lw;
      const dc = Math.min(segDist(u, v, .36, .5, .46, .6), segDist(u, v, .46, .6, .65, .38));
      if (inFrame || dc < .045) c = fg;
      r += c[0]; g += c[1]; b += c[2]; a += 255;
    }
    const n = S * S, o = (y * size + x) * 4;
    if (a) { buf[o] = Math.round(r / (a / 255)); buf[o + 1] = Math.round(g / (a / 255)); buf[o + 2] = Math.round(b / (a / 255)); buf[o + 3] = Math.round(a / n); }
  }
  return buf;
}
const dir = path.join(__dirname, "..", "icons");
fs.mkdirSync(dir, { recursive: true });
const BLAUW = [37, 99, 235], GROEN = [22, 163, 74];
for (const s of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(dir, "icon-" + s + ".png"), png(s, render(s, BLAUW)));
  fs.writeFileSync(path.join(dir, "icon-" + s + "-groen.png"), png(s, render(s, GROEN)));
}
console.log("iconen gemaakt in " + dir);
