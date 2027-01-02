/**
 * FreedomHome Iso-Pilot v2.2 Macro Hub Night Emissive Mask Baker (`13.5 cm/px`)
 * - Automatically detects every pixel-exact recessed colonial window across the entire
 *   2048x1024 Macro Hub mosaic (Tile A Centro Histórico casarões + Tile B waterfront colonial hall & pavilions!)
 * - Adds crisp warm incandescent amber antique streetlamps along Av. Dr. Altino Arantes,
 *   the Portuguese mosaic calçadão, historic cross-streets, waterfront park plaza & helipad corner beacons!
 * - Outputs: app/public/pilot-tiles/hub_emissive_0_0.webp & hub_emissive_1_0.webp (rendered in PixiJS 'add' blendMode)
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname);
const OUT_DIR = path.join(ROOT, "out");
const PUBLIC_PILOT_DIR = path.resolve(ROOT, "../../app/public/pilot-tiles");

const W = 2048;
const H = 1024;
const buf = new Float32Array(W * H * 3);

function addPx(x, y, r, g, b, a = 1) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const idx = (iy * W + ix) * 3;
  buf[idx] += r * a;
  buf[idx + 1] += g * a;
  buf[idx + 2] += b * a;
}

function addEllipticalGlow(cx, cy, rx, ry, r, g, b, intensity = 1, power = 2.1) {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    const dy2 = dy * dy;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const d2 = dx * dx + dy2;
      if (d2 >= 1) continue;
      const falloff = Math.pow(1 - Math.sqrt(d2), power) * intensity;
      const idx = (y * W + x) * 3;
      buf[idx] += r * falloff;
      buf[idx + 1] += g * falloff;
      buf[idx + 2] += b * falloff;
    }
  }
}

function addAntiqueLamp(cx, cy, radius = 58, intensity = 0.78) {
  // Warm antique lantern glow + foreshortened 2:1 warm amber light pool on asphalt/calçadão
  addEllipticalGlow(cx, cy + 6, radius, radius * 0.62, 242, 166, 90, intensity * 0.62, 2.2);
  addEllipticalGlow(cx, cy + 2, radius * 0.44, radius * 0.32, 255, 228, 158, intensity * 0.92, 1.8);
  addEllipticalGlow(cx, cy - 8, 6.5, 6.5, 255, 248, 218, intensity * 1.15, 1.4);
}

function addLampLine(p0, p1, count, radius = 56, intensity = 0.74) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    addAntiqueLamp(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, radius, intensity);
  }
}

function hash2d(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Pixel-exact macro colonial window detector tuned for 13.5 cm/px (larger crisp arched windows ~10..260 px each!).
 */
function detectAndLightMacroWindows(mosaicRaw, zones) {
  const getRgb = (x, y) => {
    const i = (y * W + x) * 3;
    return [mosaicRaw[i], mosaicRaw[i + 1], mosaicRaw[i + 2]];
  };

  let litCount = 0;
  for (const zone of zones) {
    const { x0, y0, x1, y1, litProb } = zone;
    const w = x1 - x0;
    const h = y1 - y0;
    const mask = new Uint8Array(w * h);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [r, g, b] = getRgb(x, y);
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        // Arched colonial window glass / shutters are cool dark-slate or warm dark-brown
        if (luma > 118 || luma < 16) continue;
        if (g - r > 14 && g > 70) continue; // skip bright green foliage

        // Check for warm cream stucco wall pixels framing the window within 7..13 px
        let creamHits = 0;
        const dirs = [
          [-8, 0], [8, 0], [-12, 0], [12, 0],
          [0, -9], [0, 9], [-7, -7], [7, 7], [-7, 7], [7, -7]
        ];
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const [nr, ng, nb] = getRgb(nx, ny);
          const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          if (nl >= (zone.minWallLuma ?? 152) && nl <= 246 && nr >= ng - 4 && nr >= nb + 6 && nr - nb <= 68) {
            creamHits++;
          }
        }
        if (creamHits < 4) continue;

        // Confirm terracotta roof strictly ABOVE the window (-52..-8 px) so sidewalk/curb pixels never trigger!
        let roofHit = false;
        for (let dy = -52; dy <= -8 && !roofHit; dy += 7) {
          for (let dx = -18; dx <= 18 && !roofHit; dx += 6) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const [nr, ng, nb] = getRgb(nx, ny);
            if (nr > 130 && nr - ng > 28 && nr - nb > 48) {
              roofHit = true;
            }
          }
        }
        if (!roofHit) continue;

        mask[(y - y0) * w + (x - x0)] = 1;
      }
    }

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);

    for (let ly = 0; ly < h; ly++) {
      for (let lx = 0; lx < w; lx++) {
        const start = ly * w + lx;
        if (!mask[start] || visited[start]) continue;

        let qh = 0;
        let qt = 0;
        queue[qt++] = start;
        visited[start] = 1;
        const pixels = [];
        while (qh < qt) {
          const cur = queue[qh++];
          const cy = Math.floor(cur / w);
          const cx = cur - cy * w;
          pixels.push([x0 + cx, y0 + cy]);
          for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const ni = ny * w + nx;
            if (mask[ni] && !visited[ni]) {
              visited[ni] = 1;
              queue[qt++] = ni;
            }
          }
        }

        // At 13.5 cm/px, crisp colonial windows are ~10..260 pixels
        if (pixels.length < 10 || pixels.length > 260) continue;

        let sumX = 0, sumY = 0;
        let minX = 99999, maxX = -1, minY = 99999, maxY = -1;
        for (const [px, py] of pixels) {
          sumX += px; sumY += py;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        if (maxX - minX + 1 > 28 || maxY - minY + 1 > 34) continue;

        const cx = sumX / pixels.length;
        const cy = sumY / pixels.length;
        if (hash2d(Math.round(cx / 8), Math.round(cy / 8)) > litProb) continue;

        const tone = hash2d(Math.round(cx), Math.round(cy));
        const wr = 255;
        const wg = tone < 0.33 ? 236 : tone < 0.7 ? 222 : 186;
        const wb = tone < 0.33 ? 174 : tone < 0.7 ? 142 : 96;

        for (const [px, py] of pixels) {
          addPx(px, py, wr, wg, wb, 0.96);
        }
        addEllipticalGlow(cx, cy + 3, 22, 16, 242, 166, 90, 0.36, 2.0);
        addEllipticalGlow(cx, cy, 9, 9, 255, 232, 168, 0.56, 1.6);
        litCount++;
      }
    }
  }
  return litCount;
}

async function main() {
  const tileAPath = path.join(PUBLIC_PILOT_DIR, "hub_painted_0_0.webp");
  const tileBPath = path.join(PUBLIC_PILOT_DIR, "hub_painted_1_0.webp");
  if (!fs.existsSync(tileAPath) || !fs.existsSync(tileBPath)) {
    throw new Error("Run hub-seam-and-export.mjs finalize first.");
  }

  const rawA = await sharp(tileAPath).removeAlpha().raw().toBuffer();
  const rawB = await sharp(tileBPath).removeAlpha().raw().toBuffer();
  const mosaicRaw = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    rawA.copy(mosaicRaw, y * W * 3, y * 1024 * 3, (y + 1) * 1024 * 3);
    rawB.copy(mosaicRaw, (y * W + 1024) * 3, y * 1024 * 3, (y + 1) * 1024 * 3);
  }

  // 1. Pixel-exact glowing arched colonial windows on EVERY casarão in Tile A & colonial hall/pavilions in Tile B!
  const litWindows = detectAndLightMacroWindows(mosaicRaw, [
    { x0: 10, y0: 8, x1: 990, y1: 815, litProb: 0.80, minWallLuma: 146 },       // Tile A Centro Histórico casarões (excluding lower grey bus depot)
    { x0: 1020, y0: 660, x1: 1275, y1: 945, litProb: 0.88, minWallLuma: 118 },  // Tile B lower-left colonial hall
    { x0: 1090, y0: 8, x1: 1480, y1: 130, litProb: 0.88, minWallLuma: 124 }     // Tile B top waterfront pavilions
  ]);

  // 2. Vintage Antique Streetlamps along Centro Histórico streets (Tile A)
  addLampLine([342, 130], [452, 468], 4, 54, 0.72);  // Central historic cross-street
  addLampLine([105, 424], [970, 354], 6, 56, 0.74);  // Main horizontal colonial street leading to Av. Altino Arantes!
  addLampLine([328, 125], [890, 96], 4, 52, 0.66);   // Upper historic street
  addLampLine([16, 480], [160, 960], 4, 52, 0.68);   // Left colonial avenue
  addAntiqueLamp(548, 780, 52, 0.66);                // Lower cross street

  // 3. Av. Dr. Altino Arantes & Portuguese Mosaic Calçadão (crossing seam into Tile B!)
  addLampLine([965, 22], [1560, 985], 10, 62, 0.8);  // Full diagonal waterfront avenue & calçadão!
  // Perpendicular waterfront promenade avenue across Tile B
  addLampLine([1335, 445], [1985, 365], 5, 58, 0.76);
  // Waterfront plaza kiosks & park circle
  addAntiqueLamp(1205, 86, 58, 0.78);
  addAntiqueLamp(1310, 68, 56, 0.74);
  addAntiqueLamp(1485, 558, 60, 0.78); // Park circle garden
  addAntiqueLamp(1590, 598, 48, 0.68); // Little stone canal footbridge!

  // 4. Helipad subtle amber corner beacons (Tile B lower-right)
  for (const [hx, hy] of [[1680, 695], [1915, 668], [1956, 804], [1725, 830]]) {
    addEllipticalGlow(hx, hy, 14, 9, 255, 185, 72, 0.62, 1.8);
    addEllipticalGlow(hx, hy, 3.5, 3.5, 255, 240, 180, 0.95, 1.3);
  }

  const outRgb = Buffer.alloc(W * H * 3);
  for (let i = 0; i < buf.length; i++) {
    outRgb[i] = Math.min(255, Math.max(0, Math.round(buf[i])));
  }

  const mosaicPng = await sharp(outRgb, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
  await sharp(mosaicPng)
    .extract({ left: 0, top: 0, width: 1024, height: 1024 })
    .webp({ quality: 90 })
    .toFile(path.join(PUBLIC_PILOT_DIR, "hub_emissive_0_0.webp"));
  await sharp(mosaicPng)
    .extract({ left: 1024, top: 0, width: 1024, height: 1024 })
    .webp({ quality: 90 })
    .toFile(path.join(PUBLIC_PILOT_DIR, "hub_emissive_1_0.webp"));

  // Save quick night preview
  const previewRaw = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const idx = i * 3;
    previewRaw[idx] = Math.min(255, Math.round(mosaicRaw[idx] * (0x50 / 255) + outRgb[idx] * 0.94));
    previewRaw[idx + 1] = Math.min(255, Math.round(mosaicRaw[idx + 1] * (0x67 / 255) + outRgb[idx + 1] * 0.94));
    previewRaw[idx + 2] = Math.min(255, Math.round(mosaicRaw[idx + 2] * (0x9c / 255) + outRgb[idx + 2] * 0.94));
  }
  await sharp(previewRaw, { raw: { width: W, height: H, channels: 3 } })
    .resize(1280, 640)
    .png()
    .toFile(path.join(OUT_DIR, "hub_emissive_night_preview.png"));

  console.log(JSON.stringify({ ok: true, litMacroWindows: litWindows }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
