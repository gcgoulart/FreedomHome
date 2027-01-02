/**
 * FreedomHome Generic Macro Hub Seam Stitcher & WebP Exporter (v2.3)
 * Usage: node generic-hub-seam.mjs <hubId> <prepare-seam|finalize>
 * Strictly preserves the approved v2.1/v2.2 continuous seam algorithm:
 *   1. Pre-equalize global brightness/color between Tile A & Tile B BEFORE red-masking.
 *   2. Build 1024x1024 seam crop with 320px free central band (x=352..672).
 *   3. Blend repainted 320px band onto FULL 2048x1024 mosaic with symmetric 128px cosine feather ONLY on outer edges.
 *   4. Apply ONE warm palette color grade to the whole 2048x1024 mosaic BEFORE slicing into final WebP tiles.
 *   5. Export honest 200% seam zoom proof directly from final sliced WebP files!
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname);
const OUT_DIR = path.join(ROOT, "out");
const PUBLIC_PILOT_DIR = path.resolve(ROOT, "../../app/public/pilot-tiles");
const SHOTS_DIR = path.resolve(ROOT, "../../screenshots");

const hubId = process.argv[2];
const cmd = process.argv[3];
if (!hubId || !["prepare-seam", "finalize"].includes(cmd)) {
  console.error("Usage: node generic-hub-seam.mjs <hubId> <prepare-seam|finalize>");
  process.exit(1);
}

const TILE = 1024;
const HALF = 512;
const MOSAIC_W = 2048;
const BAND_W = 320;
const BAND_X0 = HALF - BAND_W / 2;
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
  // Gentle bounded pre-equalization so ocean/land split tiles don't get over-shifted!
  const gainA = [0, 1, 2].map((c) => Math.max(0.92, Math.min(1.08, target[c] / Math.max(1, meanA[c] / count))));
  const gainB = [0, 1, 2].map((c) => Math.max(0.92, Math.min(1.08, target[c] / Math.max(1, meanB[c] / count))));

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
    `[seam:${hubId}] Pre-equalized gains: A=(${gainA.map((v) => v.toFixed(3)).join(",")}) B=(${gainB.map((v) => v.toFixed(3)).join(",")})`
  );
  return { outA, outB };
}

async function prepareSeam() {
  const pA = path.join(OUT_DIR, `${hubId}_painted_0_0.png`);
  const pB = path.join(OUT_DIR, `${hubId}_painted_1_0.png`);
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
    .toFile(path.join(OUT_DIR, `${hubId}_mosaic_pre_seam.png`));

  const seamCrop = Buffer.allocUnsafe(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) {
    mosaic.copy(seamCrop, y * TILE * 4, (y * MOSAIC_W + HALF) * 4, (y * MOSAIC_W + HALF + TILE) * 4);
  }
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
    .toFile(path.join(OUT_DIR, `${hubId}_seam_masked.png`));

  console.log(`[seam:${hubId}] Prepared ${hubId}_seam_masked.png (free band ${BAND_W}px)`);
}

async function finalize() {
  const mosaicPath = path.join(OUT_DIR, `${hubId}_mosaic_pre_seam.png`);
  const pSeam = path.join(OUT_DIR, `${hubId}_seam_repainted.png`);

  const { data: mosaic } = await sharp(mosaicPath).resize(MOSAIC_W, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: rawSeam } = await sharp(pSeam).resize(TILE, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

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

  fs.writeFileSync(path.join(OUT_DIR, `${hubId}_mosaic_final.png`), gradedMosaicBuf);

  const tileABuf = await sharp(gradedMosaicBuf).extract({ left: 0, top: 0, width: TILE, height: TILE }).png().toBuffer();
  const tileBBuf = await sharp(gradedMosaicBuf).extract({ left: TILE, top: 0, width: TILE, height: TILE }).png().toBuffer();

  const finalAWebp = path.join(PUBLIC_PILOT_DIR, `${hubId}_painted_0_0.webp`);
  const finalAZ1Webp = path.join(PUBLIC_PILOT_DIR, `${hubId}_painted_0_0_z1.webp`);
  const finalBWebp = path.join(PUBLIC_PILOT_DIR, `${hubId}_painted_1_0.webp`);
  const finalBZ1Webp = path.join(PUBLIC_PILOT_DIR, `${hubId}_painted_1_0_z1.webp`);

  await sharp(tileABuf).webp({ quality: 92, effort: 5 }).toFile(finalAWebp);
  await sharp(tileABuf).resize(512, 512, { kernel: sharp.kernel.nearest }).webp({ quality: 88 }).toFile(finalAZ1Webp);
  await sharp(tileBBuf).webp({ quality: 92, effort: 5 }).toFile(finalBWebp);
  await sharp(tileBBuf).resize(512, 512, { kernel: sharp.kernel.nearest }).webp({ quality: 88 }).toFile(finalBZ1Webp);

  fs.copyFileSync(path.join(OUT_DIR, `${hubId}_height_0_0.png`), path.join(PUBLIC_PILOT_DIR, `${hubId}_height_0_0.png`));
  fs.copyFileSync(path.join(OUT_DIR, `${hubId}_height_1_0.png`), path.join(PUBLIC_PILOT_DIR, `${hubId}_height_1_0.png`));

  // Honest 200% zoom directly from final sliced WebP files at x=50%!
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
      <text x="640" y="27" text-anchor="middle" fill="#FFE18B" font-family="sans-serif" font-size="18" font-weight="700">Zoom 200% na emenda (${hubId} • x = 50% • 13,5 cm/px) • Mosaico contínuo + Feather 128 px</text>
      <polygon points="640,36 633,44 647,44" fill="#EB9438"/>
    </svg>`
  );
  await sharp(seamHeaderSvg)
    .composite([{ input: seamZoom200, left: 0, top: 40 }])
    .png()
    .toFile(path.join(SHOTS_DIR, `v23_${hubId}_seam_zoom.png`));

  console.log(`[seam:${hubId}] Finalized WebP pyramid & 200% seam proof -> v23_${hubId}_seam_zoom.png!`);
}

if (cmd === "prepare-seam") {
  prepareSeam().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  finalize().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
