import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const palettePath = path.join(ROOT, "palette.json");
const paletteData = JSON.parse(fs.readFileSync(palettePath, "utf8"));

const masterColors = new Set(
  Object.values(paletteData.groups)
    .flat()
    .map((hex) => hex.toUpperCase())
);

function parsePng(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = "89504e470d0a1a0a";
  if (buf.subarray(0, 8).toString("hex") !== sig) {
    throw new Error("Not a valid PNG signature");
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buf.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }

  const result = { width, height, bitDepth, colorType, hasPureBlack: false, offPaletteCount: 0, totalOpaquePixels: 0 };
  if (bitDepth === 8 && (colorType === 6 || colorType === 2)) {
    const bpp = colorType === 6 ? 4 : 3;
    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    const stride = width * bpp;
    const prev = Buffer.alloc(stride);
    const cur = Buffer.alloc(stride);

    let pos = 0;
    for (let y = 0; y < height; y++) {
      const filter = raw[pos++];
      for (let x = 0; x < stride; x++) {
        const val = raw[pos++];
        const a = x >= bpp ? cur[x - bpp] : 0;
        const b = prev[x];
        const c = x >= bpp ? prev[x - bpp] : 0;
        let recon = val;
        if (filter === 1) recon = (val + a) & 0xff;
        else if (filter === 2) recon = (val + b) & 0xff;
        else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
        else if (filter === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          recon = (val + pr) & 0xff;
        }
        cur[x] = recon;
      }

      for (let px = 0; px < width; px++) {
        const i = px * bpp;
        const r = cur[i];
        const g = cur[i + 1];
        const b = cur[i + 2];
        const a = bpp === 4 ? cur[i + 3] : 255;
        if (a < 16) continue;
        result.totalOpaquePixels++;
        const hex = `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
        if (hex === "#000000") result.hasPureBlack = true;
        if (!masterColors.has(hex)) result.offPaletteCount++;
      }
      cur.copy(prev);
    }
  }
  return result;
}

const targetDirs = process.argv[2]
  ? [process.argv[2]]
  : [
      path.resolve(ROOT, "../app/public/sprites"),
      path.resolve(ROOT, "../app/public/assets/vehicles")
    ];

console.log(`[asset-pipeline] Master palette loaded: ${masterColors.size} locked colors (forbid #000000).`);
let issues = 0;
let checked = 0;

for (const targetDir of targetDirs) {
  if (!fs.existsSync(targetDir)) continue;
  const pngs = fs.readdirSync(targetDir).filter((f) => f.toLowerCase().endsWith(".png"));
  for (const file of pngs) {
    const full = path.join(targetDir, file);
    const info = parsePng(full);
    const ok = !info.hasPureBlack && info.offPaletteCount === 0 && info.width % 2 === 0;
    console.log(` - ${file}: ${info.width}x${info.height}, opaque=${info.totalOpaquePixels}, pureBlack=${info.hasPureBlack}, offPalette=${info.offPaletteCount} -> ${ok ? "PASS" : "WARN"}`);
    if (!ok) issues++;
    checked++;
  }
}
console.log(`[asset-pipeline] Checked ${checked} sprites, issues=${issues}.`);
process.exit(issues > 0 ? 1 : 0);
