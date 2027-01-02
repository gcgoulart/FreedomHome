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

function addStreetLamp(cx, cy, radius = 34, intensity = 0.72) {
  // Tiny bright incandescent bulb core + foreshortened 2:1 warm asphalt light pool
  addEllipticalGlow(cx, cy, radius, radius * 0.62, 242, 166, 90, intensity * 0.65, 2.2);
  addEllipticalGlow(cx, cy, radius * 0.44, radius * 0.3, 255, 228, 158, intensity * 0.95, 1.8);
  addEllipticalGlow(cx, cy - 3, 4.5, 4.5, 255, 246, 212, intensity * 1.15, 1.4);
}

function addFloodlight(cx, cy, radius = 58, intensity = 0.85, warmWhite = false) {
  const cOuter = warmWhite ? [246, 212, 148] : [242, 166, 90];
  const cMid = warmWhite ? [255, 238, 192] : [255, 228, 158];
  addEllipticalGlow(cx, cy, radius, radius * 0.66, cOuter[0], cOuter[1], cOuter[2], intensity * 0.62, 2.0);
  addEllipticalGlow(cx, cy, radius * 0.48, radius * 0.34, cMid[0], cMid[1], cMid[2], intensity * 0.9, 1.7);
  addEllipticalGlow(cx, cy - 2, 6, 6, 255, 248, 220, intensity * 1.1, 1.3);
}

function addLampLine(p0, p1, count, radius = 34, intensity = 0.68) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = p0[0] + (p1[0] - p0[0]) * t;
    const y = p0[1] + (p1[1] - p0[1]) * t;
    addStreetLamp(x, y, radius, intensity);
  }
}

function hash2d(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Pixel-exact window detector for painted colonial facades (Centro Histórico + Terminal da Balsa).
 * Finds crisp dark recessed windows framed by warm sunlit cream stucco walls and terracotta roofs,
 * then illuminates ~74% of them with cozy amber incandescent pixels + subtle warm bounce spill!
 */
function detectAndLightPaintedWindows(mosaicRaw, zones) {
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

    // Step 1: mark candidate dark window pixels sitting right next to cream stucco walls
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const [r, g, b] = getRgb(x, y);
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        // Recessed colonial window interiors are dark warm-brown / dark slate
        if (luma > 96 || luma < 14) continue;
        // Skip green foliage shadows and bright blue water
        if (g - r > 12 || b - r > 18) continue;

        // Require warm cream stucco wall pixels on at least 2 sides within 4-7 px
        let creamHits = 0;
        const dirs = [
          [-5, 0], [5, 0], [0, -5], [0, 5],
          [-7, 0], [7, 0], [-4, -4], [4, 4]
        ];
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const [nr, ng, nb] = getRgb(nx, ny);
          const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
          // Cream / beige colonial facade wall (warm, light, low saturation)
          if (nl >= 148 && nl <= 245 && nr >= ng - 5 && nr >= nb + 6 && nr - nb <= 62) {
            creamHits++;
          }
        }
        if (creamHits < 3) continue;

        // Also check for nearby terracotta roof pixel within 24 px above/around (confirms building!)
        let roofHit = false;
        for (let dy = -26; dy <= 6 && !roofHit; dy += 5) {
          for (let dx = -16; dx <= 16 && !roofHit; dx += 5) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const [nr, ng, nb] = getRgb(nx, ny);
            if (nr > 135 && nr - ng > 26 && nr - nb > 46) {
              roofHit = true;
            }
          }
        }
        if (!roofHit) continue;

        mask[(y - y0) * w + (x - x0)] = 1;
      }
    }

    // Step 2: connected-component cluster filtering (reject stray 1-2px noise and giant dark blobs)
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
          const nbs = [
            [cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]
          ];
          for (const [nx, ny] of nbs) {
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const ni = ny * w + nx;
            if (mask[ni] && !visited[ni]) {
              visited[ni] = 1;
              queue[qt++] = ni;
            }
          }
        }

        // Crisp colonial windows in 1024px tile are ~4 to 75 pixels each
        if (pixels.length < 4 || pixels.length > 78) continue;

        let sumX = 0;
        let sumY = 0;
        let minX = 99999;
        let maxX = -1;
        let minY = 99999;
        let maxY = -1;
        for (const [px, py] of pixels) {
          sumX += px;
          sumY += py;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bw > 16 || bh > 16) continue;

        const cx = sumX / pixels.length;
        const cy = sumY / pixels.length;

        // Natural lived-in occupancy: light ~74% of detected windows with warm tone variation
        const rnd = hash2d(Math.round(cx / 4), Math.round(cy / 4));
        if (rnd > litProb) continue;

        const tone = hash2d(Math.round(cx), Math.round(cy));
        const wr = 255;
        const wg = tone < 0.33 ? 236 : tone < 0.7 ? 222 : 186;
        const wb = tone < 0.33 ? 174 : tone < 0.7 ? 142 : 96;

        // Illuminate exact window pixels crisply
        for (const [px, py] of pixels) {
          addPx(px, py, wr, wg, wb, 0.96);
        }
        // Soft warm golden spill onto wall frame & sidewalk below
        addEllipticalGlow(cx, cy + 1.5, 13, 10, 242, 166, 90, 0.34, 2.0);
        addEllipticalGlow(cx, cy, 5.5, 5.5, 255, 232, 168, 0.55, 1.6);
        litCount++;
      }
    }
  }

  return litCount;
}

async function main() {
  const tileAPath = path.join(PUBLIC_PILOT_DIR, "painted_0_0.webp");
  const tileBPath = path.join(PUBLIC_PILOT_DIR, "painted_1_0.webp");
  if (!fs.existsSync(tileAPath) || !fs.existsSync(tileBPath)) {
    throw new Error("Run seam-and-export.mjs finalize first so painted_0_0.webp & painted_1_0.webp exist.");
  }

  // Load both final sliced WebP tiles into a single 2048x1024 RGB array
  const rawA = await sharp(tileAPath).removeAlpha().raw().toBuffer();
  const rawB = await sharp(tileBPath).removeAlpha().raw().toBuffer();
  const mosaicRaw = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    rawA.copy(mosaicRaw, y * W * 3, y * 1024 * 3, (y + 1) * 1024 * 3);
    rawB.copy(mosaicRaw, (y * W + 1024) * 3, y * 1024 * 3, (y + 1) * 1024 * 3);
  }

  // 1. Pixel-exact glowing windows on all painted Centro Histórico colonial buildings & Terminal da Balsa!
  const litWindows = detectAndLightPaintedWindows(mosaicRaw, [
    { x0: 8, y0: 10, x1: 590, y1: 825, litProb: 0.78 },      // Centro Histórico casarões (Tile A)
    { x0: 1735, y0: 632, x1: 1842, y1: 716, litProb: 0.92 }  // Terminal da Balsa building (Tile B)
  ]);

  // 2. Av. Dr. Altino Arantes (diagonal waterfront avenue cutting through Centro Histórico, Tile A)
  addLampLine([228, 22], [692, 756], 13, 38, 0.68);

  // 3. Centro Histórico inner streets & historic plaza (Tile A)
  addLampLine([46, 20], [186, 755], 10, 32, 0.56);
  addLampLine([188, 444], [462, 422], 5, 32, 0.58);
  addLampLine([54, 754], [218, 758], 3, 30, 0.55);
  // Warm plaza & church courtyard glow
  addFloodlight(340, 412, 48, 0.48);
  addFloodlight(328, 515, 42, 0.44);
  addFloodlight(472, 608, 42, 0.46);
  // Small fountain/park triangle bottom-left
  addStreetLamp(218, 822, 34, 0.6);

  // 4. Main Horizontal Waterfront Avenue (Tile A -> seamlessly across x=1024 seam -> Tile B!)
  addLampLine([230, 766], [1024, 766], 11, 38, 0.72);
  addLampLine([1088, 764], [1638, 758], 8, 38, 0.72);
  // Curving ferry approach road up to Terminal da Balsa (Tile B)
  addStreetLamp(1686, 728, 38, 0.75);
  addStreetLamp(1708, 676, 38, 0.75);
  addStreetLamp(1736, 636, 38, 0.76);
  addStreetLamp(1795, 620, 40, 0.78);
  addStreetLamp(1862, 622, 42, 0.8);

  // 5. Diagonal waterfront park road, Rua da Praia promenade, Playground, Courts & Gazebo (Tile A -> Tile B)
  addLampLine([578, 464], [912, 404], 5, 32, 0.56);
  addLampLine([946, 362], [1024, 305], 2, 32, 0.56);
  addLampLine([1066, 290], [1222, 266], 3, 34, 0.62);
  addLampLine([1288, 224], [1292, 152], 2, 34, 0.62);
  addLampLine([1238, 122], [1038, 78], 4, 34, 0.62);
  addLampLine([986, 62], [860, 12], 3, 34, 0.6);

  // Cozy Park Gazebo (Tile B top-left) + Park Pavilion & Playground (Tile A top)
  addFloodlight(1128, 80, 46, 0.84);  // Gazebo warm roof/interior lantern!
  addStreetLamp(618, 128, 38, 0.62);  // Playground center
  addStreetLamp(460, 108, 36, 0.64);  // Park kiosk
  addStreetLamp(480, 212, 38, 0.54);  // Parking lot central lamp
  addStreetLamp(832, 155, 36, 0.64);  // Park clubhouse

  // Sports courts warm stadium floodlights (Tile A right)
  addFloodlight(878, 266, 54, 0.64, true);
  addFloodlight(932, 232, 48, 0.58, true);

  // Helipad subtle amber corner beacons right on the concrete H pad corners (Tile A lower-right)
  for (const [hx, hy] of [[698, 558], [794, 540], [815, 598], [720, 616]]) {
    addEllipticalGlow(hx, hy, 8, 5, 255, 185, 72, 0.58, 1.8);
    addEllipticalGlow(hx, hy, 2.5, 2.5, 255, 240, 180, 0.9, 1.3);
  }

  // 6. Port Warehouse Loading Bay Floodlights (Tile A & Tile B bottom)
  for (let x = 310; x <= 930; x += 124) {
    addEllipticalGlow(x, 976, 36, 18, 242, 166, 90, 0.42, 2.1);
    addEllipticalGlow(x, 972, 9, 6, 255, 232, 165, 0.62, 1.6);
  }
  for (let x = 1070; x <= 1540; x += 94) {
    addEllipticalGlow(x, 882, 30, 15, 242, 166, 90, 0.42, 2.1);
    addEllipticalGlow(x, 980, 32, 16, 242, 166, 90, 0.42, 2.1);
  }

  // 7. PÍER DA BALSA — Bright, Lively Maritime Night Illumination (Tile B right!)
  // Terminal porch & passenger courtyard
  addFloodlight(1778, 674, 56, 0.88);
  addFloodlight(1816, 706, 48, 0.76);
  addFloodlight(1852, 668, 48, 0.78);
  // Pier boarding ramp floodlight towers
  addFloodlight(1914, 622, 68, 0.96, true);
  addFloodlight(1972, 616, 62, 0.92, true);
  addFloodlight(1884, 688, 56, 0.86);
  // Warm lights on the 4 painted docked ferries (decks, cabins & navigation lamps)
  // Upper white passenger ferry
  addFloodlight(1974, 562, 46, 0.92, true);
  addEllipticalGlow(1996, 568, 24, 15, 255, 232, 168, 0.85, 1.8);
  // Left car ferry
  addFloodlight(1856, 738, 44, 0.76);
  addStreetLamp(1836, 788, 32, 0.78);
  // Middle car ferry
  addFloodlight(1920, 708, 46, 0.8);
  addStreetLamp(1908, 760, 32, 0.78);
  // Right car ferry
  addFloodlight(1954, 766, 48, 0.82);
  addStreetLamp(1930, 818, 34, 0.8);
  // Subtle warm shimmer reflected on dark cove water around docked ferries
  addEllipticalGlow(1880, 825, 95, 42, 242, 166, 90, 0.2, 2.2);
  addEllipticalGlow(1955, 845, 75, 34, 242, 166, 90, 0.18, 2.2);

  // Cozy wooden fishing hut & tiny piers in southern cove (Tile B bottom-right)
  addStreetLamp(1744, 864, 34, 0.82);
  addStreetLamp(1786, 836, 26, 0.68);
  addStreetLamp(1792, 900, 26, 0.68);
  addStreetLamp(1646, 956, 30, 0.6);

  // Clamp float buffer into 8-bit RGB (pure black 0,0,0 stays transparent in PixiJS 'add' blendMode!)
  const outRgb = Buffer.alloc(W * H * 3);
  for (let i = 0; i < buf.length; i++) {
    outRgb[i] = Math.min(255, Math.max(0, Math.round(buf[i])));
  }

  // Slice into emissive_0_0.webp and emissive_1_0.webp
  const mosaicSharp = sharp(outRgb, { raw: { width: W, height: H, channels: 3 } });
  const mosaicPng = await mosaicSharp.png().toBuffer();

  await sharp(mosaicPng)
    .extract({ left: 0, top: 0, width: 1024, height: 1024 })
    .webp({ quality: 90 })
    .toFile(path.join(PUBLIC_PILOT_DIR, "emissive_0_0.webp"));

  await sharp(mosaicPng)
    .extract({ left: 1024, top: 0, width: 1024, height: 1024 })
    .webp({ quality: 90 })
    .toFile(path.join(PUBLIC_PILOT_DIR, "emissive_1_0.webp"));

  // Save a simulated night composite preview to inspect exact alignment right away!
  const previewRaw = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const idx = i * 3;
    // Simulate night tint (0x50679c) + additive emissive!
    const nr = mosaicRaw[idx] * (0x50 / 255) + outRgb[idx] * 0.94;
    const ng = mosaicRaw[idx + 1] * (0x67 / 255) + outRgb[idx + 1] * 0.94;
    const nb = mosaicRaw[idx + 2] * (0x9c / 255) + outRgb[idx + 2] * 0.94;
    previewRaw[idx] = Math.min(255, Math.round(nr));
    previewRaw[idx + 1] = Math.min(255, Math.round(ng));
    previewRaw[idx + 2] = Math.min(255, Math.round(nb));
  }
  await sharp(previewRaw, { raw: { width: W, height: H, channels: 3 } })
    .resize(1280, 640)
    .png()
    .toFile(path.join(OUT_DIR, "emissive_night_preview.png"));

  console.log(
    JSON.stringify(
      {
        ok: true,
        litColonialWindows: litWindows,
        emissiveA: path.join(PUBLIC_PILOT_DIR, "emissive_0_0.webp"),
        emissiveB: path.join(PUBLIC_PILOT_DIR, "emissive_1_0.webp"),
        preview: path.join(OUT_DIR, "emissive_night_preview.png")
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
