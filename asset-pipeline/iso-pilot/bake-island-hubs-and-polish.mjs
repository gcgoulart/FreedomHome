/**
 * FreedomHome v2.3 Asset Finalizer:
 *  1. Polish #2: Subtle sandstone/beach-plaza grain on the flat sandy Praça de Eventos in Polo 1 (untouched seam!)
 *  2. Night Emissive Masks for Polo 2 (Vila de Ilhabela — colonial windows, antique plaza/calçadão lamps & pier reflection!)
 *  3. Night Emissive Masks for Polo 4 (Baía de Castelhanos — sparse intimate caiçara lanterns & subtle campfire!)
 *  4. Unified Multi-Hub `pilot-manifest.json` (centro-ss + vila-ib + castelhanos, plug-and-play ready for curral!)
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname);
const OUT_DIR = path.join(ROOT, "out");
const PUBLIC_PILOT_DIR = path.resolve(ROOT, "../../app/public/pilot-tiles");
const APP_DATA_DIR = path.resolve(ROOT, "../../app/src/data");

const W = 2048;
const H = 1024;

function hash2d(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeLightCanvas() {
  const buf = new Float32Array(W * H * 3);
  const addPx = (x, y, r, g, b, a = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const idx = (iy * W + ix) * 3;
    buf[idx] += r * a;
    buf[idx + 1] += g * a;
    buf[idx + 2] += b * a;
  };
  const addEllipticalGlow = (cx, cy, rx, ry, r, g, b, intensity = 1, power = 2.1) => {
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
  };
  const addAntiqueLamp = (cx, cy, radius = 54, intensity = 0.78) => {
    addEllipticalGlow(cx, cy + 5, radius, radius * 0.62, 242, 166, 90, intensity * 0.62, 2.2);
    addEllipticalGlow(cx, cy + 2, radius * 0.44, radius * 0.32, 255, 228, 158, intensity * 0.92, 1.8);
    addEllipticalGlow(cx, cy - 7, 6, 6, 255, 248, 218, intensity * 1.12, 1.4);
  };
  const addLampLine = (p0, p1, count, radius = 54, intensity = 0.74) => {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      addAntiqueLamp(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, radius, intensity);
    }
  };
  return { buf, addPx, addEllipticalGlow, addAntiqueLamp, addLampLine };
}

function detectColonialWindows(mosaicRaw, light, zones) {
  const getRgb = (x, y) => {
    const i = (y * W + x) * 3;
    return [mosaicRaw[i], mosaicRaw[i + 1], mosaicRaw[i + 2]];
  };
  let litCount = 0;
  for (const zone of zones) {
    const { x0, y0, x1, y1, litProb, minWallLuma = 135 } = zone;
    const w = x1 - x0;
    const h = y1 - y0;
    const mask = new Uint8Array(w * h);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [r, g, b] = getRgb(x, y);
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma > 118 || luma < 16) continue;
        if (g - r > 14 && g > 70) continue;

        let creamHits = 0;
        for (const [dx, dy] of [[-8, 0], [8, 0], [-12, 0], [12, 0], [0, -9], [0, 9], [-7, -7], [7, 7]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const [nr, ng, nb] = getRgb(nx, ny);
          const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          if (nl >= minWallLuma && nl <= 246 && nr >= ng - 4 && nr >= nb + 6 && nr - nb <= 68) {
            creamHits++;
          }
        }
        if (creamHits < 3) continue;

        let roofHit = false;
        for (let dy = -52; dy <= -8 && !roofHit; dy += 7) {
          for (let dx = -18; dx <= 18 && !roofHit; dx += 6) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const [nr, ng, nb] = getRgb(nx, ny);
            if (nr > 128 && nr - ng > 26 && nr - nb > 44) roofHit = true;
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
        let qh = 0, qt = 0;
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
        if (pixels.length < 9 || pixels.length > 260) continue;
        let sx = 0, sy = 0, minX = 99999, maxX = -1, minY = 99999, maxY = -1;
        for (const [px, py] of pixels) {
          sx += px; sy += py;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        if (maxX - minX + 1 > 28 || maxY - minY + 1 > 34) continue;
        const cx = sx / pixels.length;
        const cy = sy / pixels.length;
        if (hash2d(Math.round(cx / 8), Math.round(cy / 8)) > litProb) continue;

        const tone = hash2d(Math.round(cx), Math.round(cy));
        const wr = 255;
        const wg = tone < 0.35 ? 236 : tone < 0.72 ? 222 : 186;
        const wb = tone < 0.35 ? 174 : tone < 0.72 ? 142 : 96;
        for (const [px, py] of pixels) light.addPx(px, py, wr, wg, wb, 0.96);
        light.addEllipticalGlow(cx, cy + 3, 22, 16, 242, 166, 90, 0.34, 2.0);
        light.addEllipticalGlow(cx, cy, 8.5, 8.5, 255, 232, 168, 0.54, 1.6);
        litCount++;
      }
    }
  }
  return litCount;
}

async function saveEmissivePair(hubId, buf) {
  const outRgb = Buffer.alloc(W * H * 3);
  for (let i = 0; i < buf.length; i++) outRgb[i] = Math.min(255, Math.max(0, Math.round(buf[i])));
  const mosaicPng = await sharp(outRgb, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
  await sharp(mosaicPng)
    .extract({ left: 0, top: 0, width: 1024, height: 1024 })
    .webp({ quality: 88 })
    .toFile(path.join(PUBLIC_PILOT_DIR, `${hubId}_emissive_0_0.webp`));
  await sharp(mosaicPng)
    .extract({ left: 1024, top: 0, width: 1024, height: 1024 })
    .webp({ quality: 88 })
    .toFile(path.join(PUBLIC_PILOT_DIR, `${hubId}_emissive_1_0.webp`));
}

/**
 * Polish #2: Subtle warm sandy stone-grain & coastal event-plaza paving texture inside the large flat
 * sandy lot in Polo 1 Tile B (x=1220..1920, y=50..380 -> safely away from x=1024 approved seam!).
 */
async function polishPolo1Plaza() {
  const tileBPath = path.join(PUBLIC_PILOT_DIR, "hub_painted_1_0.webp");
  const srcBytes = fs.readFileSync(tileBPath);
  const { data } = await sharp(srcBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  // Detect ONLY the flat beige/sand plaza pixels inside Tile B upper-right [x: 195..930, y: 35..385]
  // leaving buildings, red bike lane, palm trees & left seam untouched!
  for (let y = 35; y <= 385; y++) {
    for (let x = 195; x <= 930; x++) {
      const idx = (y * 1024 + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      // Strict warm sand-lot color match (high R/G, moderate B, low contrast)
      if (r < 192 || r > 246 || g < 164 || g > 224 || b < 110 || b > 176) continue;
      if (r - g > 38 || g - b < 24 || g - b > 68) continue;

      // Subtle isometric 2:1 sandstone paver / coastal sand ripple + fine organic grain
      const isoU = Math.floor((x + y * 2) / 14);
      const isoV = Math.floor((x - y * 2 + 4000) / 14);
      const cellTone = (hash2d(isoU, isoV) - 0.5) * 9;
      const fineGrain = (hash2d(Math.floor(x / 2), Math.floor(y / 2)) - 0.5) * 7;
      // Subtle circular plaza compass paver ring around center of Praça de Eventos (x=420, y=235)
      const distC = Math.hypot((x - 420) * 0.85, (y - 235) * 1.45);
      const ringBoost =
        Math.abs(distC - 58) < 2.8 || Math.abs(distC - 96) < 2.4 ? -11 : 0;

      const delta = cellTone + fineGrain + ringBoost;
      data[idx] = Math.max(0, Math.min(255, Math.round(r + delta)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g + delta * 0.92)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b + delta * 0.82)));
    }
  }

  const outBuf = await sharp(data, { raw: { width: 1024, height: 1024, channels: 4 } }).png().toBuffer();
  await sharp(outBuf).webp({ quality: 93, effort: 5 }).toFile(tileBPath);
  await sharp(outBuf)
    .resize(512, 512, { kernel: sharp.kernel.nearest })
    .webp({ quality: 90 })
    .toFile(path.join(PUBLIC_PILOT_DIR, "hub_painted_1_0_z1.webp"));
  console.log("[polish] Added subtle sandstone paving & organic coastal grain to Polo 1 Praça de Eventos (seam untouched!)");
}

async function bakeVilaEmissive() {
  const rawA = await sharp(path.join(PUBLIC_PILOT_DIR, "vila-ib_painted_0_0.webp")).removeAlpha().raw().toBuffer();
  const rawB = await sharp(path.join(PUBLIC_PILOT_DIR, "vila-ib_painted_1_0.webp")).removeAlpha().raw().toBuffer();
  const mosaicRaw = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    rawA.copy(mosaicRaw, y * W * 3, y * 1024 * 3, (y + 1) * 1024 * 3);
    rawB.copy(mosaicRaw, (y * W + 1024) * 3, y * 1024 * 3, (y + 1) * 1024 * 3);
  }
  const light = makeLightCanvas();

  // 1. Pixel-exact glowing colonial windows across Vila de Ilhabela (Rua Dr. Carvalho + Praça da Matriz + colonial cafés!)
  const litWin = detectColonialWindows(mosaicRaw, light, [
    { x0: 90, y0: 8, x1: 1015, y1: 560, litProb: 0.82, minWallLuma: 132 },
    { x0: 1028, y0: 10, x1: 2030, y1: 940, litProb: 0.80, minWallLuma: 128 }
  ]);

  // 2. Vintage streetlamps along waterfront avenue, calçadão & Praça Coronel Julião
  light.addLampLine([180, 120], [560, 520], 5, 56, 0.78);   // Waterfront street along Rua Dr. Carvalho
  light.addLampLine([580, 535], [1000, 395], 4, 54, 0.76);  // Cross street into Praça da Matriz
  light.addLampLine([1090, 360], [1485, 225], 5, 58, 0.80); // Praça Coronel Julião promenade
  light.addLampLine([1115, 390], [1430, 745], 5, 56, 0.76); // Lower waterfront road toward southern shore
  light.addLampLine([1500, 810], [1985, 965], 4, 54, 0.74); // Calçadão continuing southeast
  // Cozy warm pergola & outdoor café lights along the waterfront terrace
  light.addAntiqueLamp(305, 435, 62, 0.88);
  light.addAntiqueLamp(385, 470, 58, 0.82);
  // PÍER DA VILA — warm vintage pier lamps + gentle golden reflection on the channel water below!
  light.addAntiqueLamp(290, 510, 54, 0.88);
  light.addAntiqueLamp(200, 565, 58, 0.92);
  light.addAntiqueLamp(145, 600, 48, 0.84);
  light.addEllipticalGlow(215, 620, 95, 46, 242, 166, 90, 0.28, 2.2); // Water reflection around moored wooden boats!
  // Warm plaza courtyard floodlight in front of colonial colonnade (Tile B)
  light.addEllipticalGlow(1735, 285, 76, 48, 255, 224, 148, 0.44, 2.1);

  await saveEmissivePair("vila-ib", light.buf);
  console.log(`[emissive:vila-ib] Baked night emissive masks cleanly (${litWin} lit colonial windows + pier/plaza lamps)`);
}

async function bakeCastelhanosEmissive() {
  const light = makeLightCanvas();
  // Intimate, sparse wild-expedition night illumination (NO urban streetlamps!)
  // Cozy warm lanterns on the few rustic caiçara cottages tucked behind the beach (Tile A)
  light.addAntiqueLamp(138, 632, 42, 0.76);
  light.addAntiqueLamp(395, 695, 46, 0.80);
  light.addAntiqueLamp(482, 745, 38, 0.72);
  light.addEllipticalGlow(148, 628, 14, 10, 255, 224, 142, 0.75, 1.7);
  light.addEllipticalGlow(392, 688, 16, 11, 255, 224, 142, 0.78, 1.7);

  // One intimate warm beach campfire glow near the rustic hut & trees (Tile B left-center)
  light.addEllipticalGlow(1135, 845, 58, 36, 235, 126, 56, 0.62, 2.0);
  light.addEllipticalGlow(1135, 842, 22, 15, 255, 212, 118, 0.92, 1.6);
  light.addEllipticalGlow(1135, 840, 7, 7, 255, 244, 198, 1.1, 1.3);

  // Warm veranda lantern on the two little caiçara cottages by the stream (Tile B)
  light.addAntiqueLamp(1522, 792, 44, 0.78);
  light.addAntiqueLamp(1642, 975, 36, 0.66);

  // One tiny warm anchor lantern on the wooden fishing boat anchored out in the bay (Tile B upper-right)
  light.addEllipticalGlow(1716, 298, 28, 18, 242, 166, 90, 0.42, 2.0);
  light.addEllipticalGlow(1716, 296, 6, 6, 255, 240, 184, 0.95, 1.4);

  await saveEmissivePair("castelhanos", light.buf);
  console.log("[emissive:castelhanos] Baked sparse intimate wild-expedition night emissives (cottages + campfire + boat lantern)");
}

function updateUnifiedManifest() {
  const manifestPath = path.join(OUT_DIR, "pilot-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const hub1Meta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "hub-meta.json"), "utf8"));
  const vilaMeta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "vila-ib-meta.json"), "utf8"));
  const castMeta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "castelhanos-meta.json"), "utf8"));

  const hubs = [
    {
      id: "centro-ss",
      name: "Centro Histórico • São Sebastião",
      zoomLevel: "hub",
      metersPerPx: hub1Meta.metersPerPx,
      centerLatLon: hub1Meta.hubCenterLatLon,
      tiles: hub1Meta.tiles
    },
    {
      id: vilaMeta.id,
      name: vilaMeta.name,
      zoomLevel: "hub",
      metersPerPx: vilaMeta.metersPerPx,
      centerLatLon: vilaMeta.hubCenterLatLon,
      tiles: vilaMeta.tiles
    },
    {
      id: castMeta.id,
      name: castMeta.name,
      zoomLevel: "hub",
      metersPerPx: castMeta.metersPerPx,
      centerLatLon: castMeta.hubCenterLatLon,
      tiles: castMeta.tiles
    }
  ];

  manifest.version = 4;
  manifest.hubs = hubs;
  manifest.hubTiles = hub1Meta.tiles; // backward compat

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  fs.copyFileSync(manifestPath, path.join(PUBLIC_PILOT_DIR, "pilot-manifest.json"));
  fs.copyFileSync(manifestPath, path.join(APP_DATA_DIR, "pilot-manifest.json"));
  console.log(`[manifest] Registered ${hubs.length} Macro Hubs cleanly in pilot-manifest.json (centro-ss, vila-ib, castelhanos)!`);
}

async function main() {
  await polishPolo1Plaza();
  await bakeVilaEmissive();
  await bakeCastelhanosEmissive();
  updateUnifiedManifest();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
