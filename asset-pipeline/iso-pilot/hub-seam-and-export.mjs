/**
 * FreedomHome Iso-Pilot v2.2 Macro Hub Seam Stitcher & WebP Pyramid Exporter
 * Preserves 100% of the approved v2.1 continuous seam architecture:
 *   1. Pre-equalize global brightness/color between hub_painted_0_0 & hub_painted_1_0 BEFORE red-masking.
 *   2. Composite full 2048x1024 mosaic with generous 320px unmasked central band (x=352..672).
 *   3. Apply repainted 320px band onto FULL 2048x1024 mosaic using symmetric 128px cosine feather ONLY on outer edges.
 *   4. Apply ONE warm palette color grade to the whole 2048x1024 mosaic BEFORE slicing into final WebP tiles.
 *   5. Export Proof 1 (`style_anchor.png` side-by-side with `hub_painted_0_0.webp`) and Proof 2 (200% zoom at x=50%).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname);
const OUT_DIR = path.join(ROOT, "out");
const PUBLIC_PILOT_DIR = path.resolve(ROOT, "../../app/public/pilot-tiles");
const APP_DATA_DIR = path.resolve(ROOT, "../../app/src/data");
const SHOTS_DIR = path.resolve(ROOT, "../../screenshots");

const TILE = 1024;
const HALF = 512;
const MOSAIC_W = 2048;
const BAND_W = 320;
const BAND_X0 = HALF - BAND_W / 2; // 352..672
const OUTER_FEATHER = 128;

function harmonizeTileBuffers(bufA, bufB) {
  const meanA = [0, 0, 0];
  const meanB = [0, 0, 0];
  const count = TILE * TILE;
  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    meanA[0] += bufA[idx];
    meanA[1] += bufA[idx + 1];
    meanA[2] += bufA[idx + 2];
    meanB[0] += bufB[idx];
    meanB[1] += bufB[idx + 1];
    meanB[2] += bufB[idx + 2];
  }
  const target = [0, 1, 2].map((c) => (meanA[c] + meanB[c]) / (2 * count));
  const gainA = [0, 1, 2].map((c) => Math.max(0.88, Math.min(1.14, target[c] / Math.max(1, meanA[c] / count))));
  const gainB = [0, 1, 2].map((c) => Math.max(0.88, Math.min(1.14, target[c] / Math.max(1, meanB[c] / count))));

  const outA = Buffer.allocUnsafe(bufA.length);
  const outB = Buffer.allocUnsafe(bufB.length);
  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    for (let c = 0; c < 3; c++) {
      outA[idx + c] = Math.min(255, Math.max(0, Math.round(bufA[idx + c] * gainA[c])));
      outB[idx + c] = Math.min(255, Math.max(0, Math.round(bufB[idx + c] * gainB[c])));
    }
    outA[idx + 3] = 255;
    outB[idx + 3] = 255;
  }
  console.log(
    `[hub-seam v2.2] Pre-equalized Hub A & B gains: A=(${gainA.map((v) => v.toFixed(3)).join(",")}) B=(${gainB.map((v) => v.toFixed(3)).join(",")})`
  );
  return { outA, outB };
}

async function prepareSeam() {
  const pA = path.join(OUT_DIR, "hub_painted_0_0.png");
  const pB = path.join(OUT_DIR, "hub_painted_1_0.png");
  if (!fs.existsSync(pA) || !fs.existsSync(pB)) {
    throw new Error("Missing hub_painted_0_0.png or hub_painted_1_0.png in out/");
  }

  const { data: rawA } = await sharp(pA).resize(TILE, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: rawB } = await sharp(pB).resize(TILE, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { outA, outB } = harmonizeTileBuffers(rawA, rawB);

  const mosaic = Buffer.allocUnsafe(MOSAIC_W * TILE * 4);
  for (let y = 0; y < TILE; y++) {
    outA.copy(mosaic, y * MOSAIC_W * 4, y * TILE * 4, (y + 1) * TILE * 4);
    outB.copy(mosaic, (y * MOSAIC_W + TILE) * 4, y * TILE * 4, (y + 1) * TILE * 4);
  }
  await sharp(mosaic, { raw: { width: MOSAIC_W, height: TILE, channels: 4 } })
    .png()
    .toFile(path.join(OUT_DIR, "hub_mosaic_pre_seam.png"));

  const seamCrop = Buffer.allocUnsafe(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) {
    mosaic.copy(seamCrop, y * TILE * 4, (y * MOSAIC_W + HALF) * 4, (y * MOSAIC_W + HALF + TILE) * 4);
  }
  // Soft 16px horizontal pre-bridge across x=512 inside seam_masked so generator sees clean continuity cues
  const bridgeHalf = 16;
  for (let y = 0; y < TILE; y++) {
    for (let dx = -bridgeHalf; dx <= bridgeHalf; dx++) {
      const x = HALF + dx;
      const t = (dx + bridgeHalf) / (bridgeHalf * 2);
      const lIdx = (y * TILE + (HALF - bridgeHalf - 1)) * 4;
      const rIdx = (y * TILE + (HALF + bridgeHalf + 1)) * 4;
      const dst = (y * TILE + x) * 4;
      const mix = 0.25 * (1 - Math.abs(dx) / bridgeHalf);
      for (let c = 0; c < 3; c++) {
        const interp = seamCrop[lIdx + c] * (1 - t) + seamCrop[rIdx + c] * t;
        seamCrop[dst + c] = Math.round(seamCrop[dst + c] * (1 - mix) + interp * mix);
      }
    }
  }

  const maskSvg = Buffer.from(
    `<svg width="${TILE}" height="${TILE}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${BAND_X0}" height="${TILE}" fill="rgba(220, 28, 28, 0.62)"/>
      <rect x="${BAND_X0 + BAND_W}" y="0" width="${TILE - (BAND_X0 + BAND_W)}" height="${TILE}" fill="rgba(220, 28, 28, 0.62)"/>
    </svg>`
  );

  await sharp(seamCrop, { raw: { width: TILE, height: TILE, channels: 4 } })
    .composite([{ input: maskSvg, left: 0, top: 0 }])
    .png()
    .toFile(path.join(OUT_DIR, "hub_seam_masked.png"));

  console.log(`[hub-seam v2.2] Prepared hub_mosaic_pre_seam.png & hub_seam_masked.png (free band ${BAND_W}px: x=${BAND_X0}..${BAND_X0 + BAND_W})`);
}

async function finalize() {
  const mosaicPath = path.join(OUT_DIR, "hub_mosaic_pre_seam.png");
  const pSeam = path.join(OUT_DIR, "hub_seam_repainted.png");
  const pAnchor = path.join(OUT_DIR, "style_anchor.png");

  if (!fs.existsSync(mosaicPath) || !fs.existsSync(pSeam)) {
    throw new Error("Missing hub_mosaic_pre_seam.png or hub_seam_repainted.png in out/");
  }

  const { data: mosaic } = await sharp(mosaicPath).resize(MOSAIC_W, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: rawSeam } = await sharp(pSeam).resize(TILE, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  // Match global gain of repainted strip to mosaic at outer edges of the 320px band
  const meanMos = [0, 0, 0];
  const meanRep = [0, 0, 0];
  for (let y = 0; y < TILE; y++) {
    for (const sx of [BAND_X0 + 8, BAND_X0 + 24, BAND_X0 + BAND_W - 24, BAND_X0 + BAND_W - 8]) {
      const mx = HALF + sx;
      const mIdx = (y * MOSAIC_W + mx) * 4;
      const rIdx = (y * TILE + sx) * 4;
      for (let c = 0; c < 3; c++) {
        meanMos[c] += mosaic[mIdx + c];
        meanRep[c] += rawSeam[rIdx + c];
      }
    }
  }
  const repGain = [0, 1, 2].map((c) => Math.max(0.9, Math.min(1.1, meanMos[c] / Math.max(1, meanRep[c]))));

  // Blend repainted 320px band onto FULL 2048x1024 mosaic with symmetric 128px cosine feather ONLY on outer edges!
  const finalMosaic = Buffer.from(mosaic);
  for (let y = 0; y < TILE; y++) {
    for (let dx = 0; dx < BAND_W; dx++) {
      const sx = BAND_X0 + dx;
      const mx = HALF + sx;
      let alpha = 1.0;
      if (dx < OUTER_FEATHER) {
        alpha = 0.5 - 0.5 * Math.cos((dx / OUTER_FEATHER) * Math.PI);
      } else if (dx >= BAND_W - OUTER_FEATHER) {
        alpha = 0.5 - 0.5 * Math.cos(((BAND_W - 1 - dx) / OUTER_FEATHER) * Math.PI);
      }
      const mIdx = (y * MOSAIC_W + mx) * 4;
      const rIdx = (y * TILE + sx) * 4;
      for (let c = 0; c < 3; c++) {
        const repVal = Math.max(0, Math.min(255, rawSeam[rIdx + c] * repGain[c]));
        finalMosaic[mIdx + c] = Math.round(finalMosaic[mIdx + c] * (1 - alpha) + repVal * alpha);
      }
      finalMosaic[mIdx + 3] = 255;
    }
  }

  // ONE single reproducible warm color grade on the ENTIRE 2048x1024 mosaic BEFORE slicing!
  const gradedMosaicBuf = await sharp(finalMosaic, {
    raw: { width: MOSAIC_W, height: TILE, channels: 4 }
  })
    .modulate({ brightness: 1.01, saturation: 1.04, hue: 0 })
    .recomb([
      [1.04, 0.02, 0.0],
      [0.01, 1.0, 0.0],
      [0.0, 0.01, 0.93]
    ])
    .linear(1.03, -3)
    .png()
    .toBuffer();

  fs.writeFileSync(path.join(OUT_DIR, "hub_mosaic_final.png"), gradedMosaicBuf);

  // ONLY NOW slice into final WebP tiles (ZERO per-tile filter after slicing!)
  const tileABuf = await sharp(gradedMosaicBuf).extract({ left: 0, top: 0, width: TILE, height: TILE }).png().toBuffer();
  const tileBBuf = await sharp(gradedMosaicBuf).extract({ left: TILE, top: 0, width: TILE, height: TILE }).png().toBuffer();

  const finalAWebp = path.join(PUBLIC_PILOT_DIR, "hub_painted_0_0.webp");
  const finalAZ1Webp = path.join(PUBLIC_PILOT_DIR, "hub_painted_0_0_z1.webp");
  const finalBWebp = path.join(PUBLIC_PILOT_DIR, "hub_painted_1_0.webp");
  const finalBZ1Webp = path.join(PUBLIC_PILOT_DIR, "hub_painted_1_0_z1.webp");

  await sharp(tileABuf).webp({ quality: 93, effort: 5 }).toFile(finalAWebp);
  await sharp(tileABuf).resize(512, 512, { kernel: sharp.kernel.nearest }).webp({ quality: 90 }).toFile(finalAZ1Webp);
  await sharp(tileBBuf).webp({ quality: 93, effort: 5 }).toFile(finalBWebp);
  await sharp(tileBBuf).resize(512, 512, { kernel: sharp.kernel.nearest }).webp({ quality: 90 }).toFile(finalBZ1Webp);

  // Copy macro heightmaps to public/pilot-tiles
  fs.copyFileSync(path.join(OUT_DIR, "hub_height_0_0.png"), path.join(PUBLIC_PILOT_DIR, "hub_height_0_0.png"));
  fs.copyFileSync(path.join(OUT_DIR, "hub_height_1_0.png"), path.join(PUBLIC_PILOT_DIR, "hub_height_1_0.png"));

  // Merge hub-meta.json & atlas-meta.json into unified pilot-manifest.json (preserving v2.1 district tiles too!)
  const manifestPath = path.join(OUT_DIR, "pilot-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const hubMeta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "hub-meta.json"), "utf8"));
  const atlasMeta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "atlas-meta.json"), "utf8"));
  manifest.version = 3;
  manifest.atlas = atlasMeta;
  manifest.hubTiles = hubMeta.tiles;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  fs.copyFileSync(manifestPath, path.join(PUBLIC_PILOT_DIR, "pilot-manifest.json"));
  fs.copyFileSync(manifestPath, path.join(APP_DATA_DIR, "pilot-manifest.json"));

  // PROOF 1 (v2.2): style_anchor.png side-by-side with new macro hub_painted_0_0.webp (13.5 cm/px)!
  const panelSize = 860;
  const imgAnchor = await sharp(pAnchor).resize(panelSize, panelSize, { kernel: sharp.kernel.nearest }).png().toBuffer();
  const imgHubA = await sharp(finalAWebp).resize(panelSize, panelSize, { kernel: sharp.kernel.nearest }).png().toBuffer();
  const cmpW = panelSize * 2 + 48;
  const cmpH = panelSize + 64;
  const cmpSvg = Buffer.from(
    `<svg width="${cmpW}" height="${cmpH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${cmpW}" height="${cmpH}" fill="#1B1926"/>
      <text x="${16 + panelSize / 2}" y="34" text-anchor="middle" fill="#E59573" font-family="sans-serif" font-size="22" font-weight="700">Referência: style_anchor.png (Bíblia Visual Hi-Bit)</text>
      <text x="${32 + panelSize * 1.5}" y="34" text-anchor="middle" fill="#FFE18B" font-family="sans-serif" font-size="22" font-weight="700">Novo Bloco Macro: hub_painted_0_0.webp (13,5 cm/px • Centro Histórico)</text>
    </svg>`
  );
  await sharp(cmpSvg)
    .composite([
      { input: imgAnchor, left: 16, top: 48 },
      { input: imgHubA, left: 32 + panelSize, top: 48 }
    ])
    .png()
    .toFile(path.join(SHOTS_DIR, "v22_style_anchor_vs_hub_A.png"));

  // PROOF 2 (v2.2): Honest 200% zoom directly from the FINAL SLICED hub_painted_0_0.webp + hub_painted_1_0.webp at x=50%!
  const cropA = await sharp(finalAWebp).extract({ left: TILE - 320, top: 240, width: 320, height: 512 }).toBuffer();
  const cropB = await sharp(finalBWebp).extract({ left: 0, top: 240, width: 320, height: 512 }).toBuffer();
  const seamRawBuf = await sharp({
    create: { width: 640, height: 512, channels: 4, background: { r: 27, g: 25, b: 38, alpha: 1 } }
  })
    .composite([
      { input: cropA, left: 0, top: 0 },
      { input: cropB, left: 320, top: 0 }
    ])
    .png()
    .toBuffer();
  const seamZoom200 = await sharp(seamRawBuf).resize(1280, 1024, { kernel: sharp.kernel.nearest }).png().toBuffer();

  const seamHeaderSvg = Buffer.from(
    `<svg width="1280" height="1064" xmlns="http://www.w3.org/2000/svg">
      <rect width="1280" height="1064" fill="#1B1926"/>
      <text x="640" y="27" text-anchor="middle" fill="#FFE18B" font-family="sans-serif" font-size="18" font-weight="700">Zoom 200% na emenda Macro v2.2 (x = 50% • 13,5 cm/px) • Mosaico contínuo + Feather 128 px</text>
      <polygon points="640,36 633,44 647,44" fill="#EB9438"/>
    </svg>`
  );
  await sharp(seamHeaderSvg)
    .composite([{ input: seamZoom200, left: 0, top: 40 }])
    .png()
    .toFile(path.join(SHOTS_DIR, "v22_hub_seam_zoom.png"));

  console.log("[hub-seam v2.2] Finalized Macro Hub WebP pyramid, unified pilot-manifest.json & Proofs 1-2!");
}

const cmd = process.argv[2];
if (cmd === "prepare-seam") {
  prepareSeam().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else if (cmd === "finalize") {
  finalize().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  console.log("Usage: node hub-seam-and-export.mjs [prepare-seam|finalize]");
}
