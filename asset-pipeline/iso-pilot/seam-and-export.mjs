/**
 * FreedomHome Iso-Pilot v2.1 Seam Harmonizer, Whole-Mosaic Stitcher & WebP Pyramid Exporter
 * Fixes v2 vertical seam defect:
 *  1. Equalizes global exposure/color balance between Tile A and Tile B BEFORE red-mask seam generation.
 *  2. Leaves a generous 320px free central band (x=352..672) with red mask ONLY on outer borders.
 *  3. Composites the repainted 320px strip onto the FULL 2048x1024 mosaic with symmetric 128px cosine
 *     alpha feather ONLY on the outer edges of the strip (alpha = 1.0 continuously across x=50%!).
 *  4. Applies warm color grading to the ENTIRE 2048x1024 mosaic as ONE image, and ONLY THEN slices
 *     into painted_0_0.webp and painted_1_0.webp (zero per-tile filtering after slicing!).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(ROOT, "out");
const PUBLIC_PILOT_DIR = path.resolve(ROOT, "../../app/public/pilot-tiles");
const APP_DATA_DIR = path.resolve(ROOT, "../../app/src/data");
const SHOTS_DIR = path.resolve(ROOT, "../../screenshots");

fs.mkdirSync(PUBLIC_PILOT_DIR, { recursive: true });
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const TILE = 1024;
const HALF = 512;
const MOSAIC_W = TILE * 2; // 2048
const BAND_W = 320; // Generous 320px free central strip (x=352..672 in 1024 seam crop)
const BAND_X0 = HALF - BAND_W / 2; // 352
const OUTER_FEATHER = 128; // Symmetric 128px feather ONLY on the outer left/right edges of the 320px band!

/**
 * Harmonizes exposure & RGB white balance between Tile A (right 256px strip) and Tile B (left 256px strip)
 * BEFORE red-mask seam creation, shifting both smoothly toward their shared midpoint!
 */
function harmonizeTileBuffers(rawA, rawB) {
  const sampleW = 192;
  const meanA = [0, 0, 0];
  const meanB = [0, 0, 0];
  let count = 0;

  for (let y = 0; y < TILE; y++) {
    for (let dx = 0; dx < sampleW; dx++) {
      const idxA = (y * TILE + (TILE - 1 - dx)) * 4;
      const idxB = (y * TILE + dx) * 4;
      for (let c = 0; c < 3; c++) {
        meanA[c] += rawA[idxA + c];
        meanB[c] += rawB[idxB + c];
      }
      count++;
    }
  }
  for (let c = 0; c < 3; c++) {
    meanA[c] /= count;
    meanB[c] /= count;
  }

  const target = [0, 1, 2].map((c) => 0.5 * (meanA[c] + meanB[c]));
  const gainA = [0, 1, 2].map((c) => Math.max(0.88, Math.min(1.12, target[c] / Math.max(1, meanA[c]))));
  const gainB = [0, 1, 2].map((c) => Math.max(0.88, Math.min(1.12, target[c] / Math.max(1, meanB[c]))));

  console.log(
    `[iso-pilot v2.1] Pre-seam harmonization gains: A=${gainA.map((v) => v.toFixed(3)).join(",")} B=${gainB.map((v) => v.toFixed(3)).join(",")}`
  );

  const outA = Buffer.from(rawA);
  const outB = Buffer.from(rawB);
  for (let i = 0; i < outA.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      outA[i + c] = Math.max(0, Math.min(255, Math.round(outA[i + c] * gainA[c])));
      outB[i + c] = Math.max(0, Math.min(255, Math.round(outB[i + c] * gainB[c])));
    }
    outA[i + 3] = 255;
    outB[i + 3] = 255;
  }
  return { outA, outB };
}

async function prepareSeam() {
  const pA = path.join(OUT_DIR, "painted_0_0.png");
  const pB = path.join(OUT_DIR, "painted_1_0.png");
  if (!fs.existsSync(pA) || !fs.existsSync(pB)) {
    throw new Error("Missing painted_0_0.png or painted_1_0.png in iso-pilot/out/");
  }

  const { data: rawA } = await sharp(pA).resize(TILE, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: rawB } = await sharp(pB).resize(TILE, TILE, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  // 1. Pre-equalize brightness & color balance BEFORE building the seam strip!
  const { outA, outB } = harmonizeTileBuffers(rawA, rawB);

  const bufA = await sharp(outA, { raw: { width: TILE, height: TILE, channels: 4 } }).png().toBuffer();
  const bufB = await sharp(outB, { raw: { width: TILE, height: TILE, channels: 4 } }).png().toBuffer();

  // Save pre-harmonized full 2048x1024 mosaic so finalize composites directly onto it!
  const mosaicPath = path.join(OUT_DIR, "mosaic_pre_seam.png");
  await sharp({
    create: { width: MOSAIC_W, height: TILE, channels: 4, background: { r: 27, g: 25, b: 38, alpha: 1 } }
  })
    .composite([
      { input: bufA, left: 0, top: 0 },
      { input: bufB, left: TILE, top: 0 }
    ])
    .png()
    .toFile(mosaicPath);

  // Extract central 1024x1024 seam crop (x = 512..1536 of mosaic -> join sits at x = 512)
  const seamUnmasked = await sharp(mosaicPath)
    .extract({ left: HALF, top: 0, width: TILE, height: TILE })
    .png()
    .toBuffer();

  fs.writeFileSync(path.join(OUT_DIR, "seam_unmasked.png"), seamUnmasked);

  // Also create a soft 36px pre-bridged seam input (no sharp 1px cliff at x=512 to confuse the model!)
  const { data: seamRaw } = await sharp(seamUnmasked).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bridged = Buffer.from(seamRaw);
  const bridgeR = 20;
  for (let y = 0; y < TILE; y++) {
    for (let dx = -bridgeR; dx <= bridgeR; dx++) {
      const x = HALF + dx;
      const t = (dx + bridgeR) / (2 * bridgeR); // 0 on left -> 1 on right
      const w = 0.5 - 0.5 * Math.cos(t * Math.PI);
      const srcL = (y * TILE + (HALF - bridgeR - 1)) * 4;
      const srcR = (y * TILE + (HALF + bridgeR + 1)) * 4;
      const dst = (y * TILE + x) * 4;
      const blendStrength = Math.sin(t * Math.PI) * 0.65; // soft dissolve only right on the 1px cut
      for (let c = 0; c < 3; c++) {
        const interp = seamRaw[srcL + c] * (1 - w) + seamRaw[srcR + c] * w;
        bridged[dst + c] = Math.round(seamRaw[dst + c] * (1 - blendStrength) + interp * blendStrength);
      }
    }
  }
  const bridgedBuf = await sharp(bridged, { raw: { width: TILE, height: TILE, channels: 4 } }).png().toBuffer();

  // Translucent red mask ONLY on outer left [0..352] and outer right [672..1024] -> generous 320px free central band!
  const maskSvg = Buffer.from(
    `<svg width="${TILE}" height="${TILE}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${BAND_X0}" height="${TILE}" fill="rgba(230,28,28,0.62)"/>
      <rect x="${BAND_X0 + BAND_W}" y="0" width="${TILE - (BAND_X0 + BAND_W)}" height="${TILE}" fill="rgba(230,28,28,0.62)"/>
    </svg>`
  );

  const maskedPath = path.join(OUT_DIR, "seam_masked.png");
  await sharp(bridgedBuf)
    .composite([{ input: maskSvg, left: 0, top: 0 }])
    .png()
    .toFile(maskedPath);

  console.log(
    `[iso-pilot v2.1] Saved pre-harmonized mosaic + 320px red-masked seam -> ${maskedPath} (free x=${BAND_X0}..${BAND_X0 + BAND_W})`
  );
}

async function finalize() {
  const mosaicPath = path.join(OUT_DIR, "mosaic_pre_seam.png");
  const pSeam = path.join(OUT_DIR, "seam_repainted.png");
  const pRawA = path.join(OUT_DIR, "raw_0_0.png");
  const pAnchor = path.join(OUT_DIR, "style_anchor.png");

  if (!fs.existsSync(mosaicPath) || !fs.existsSync(pSeam)) {
    throw new Error("Missing mosaic_pre_seam.png or seam_repainted.png in iso-pilot/out/");
  }

  const { data: mosaic } = await sharp(mosaicPath)
    .resize(MOSAIC_W, TILE, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data: rawSeam } = await sharp(pSeam)
    .resize(TILE, TILE, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Harmonize the repainted strip's global brightness/color slightly against the mosaic at the outer band edges
  // so the 128px outer feather blends invisibly with ZERO halo!
  const meanMos = [0, 0, 0];
  const meanRep = [0, 0, 0];
  let cnt = 0;
  for (let y = 0; y < TILE; y++) {
    for (const sx of [BAND_X0 + 8, BAND_X0 + 24, BAND_X0 + BAND_W - 24, BAND_X0 + BAND_W - 8]) {
      const mx = HALF + sx;
      const mIdx = (y * MOSAIC_W + mx) * 4;
      const rIdx = (y * TILE + sx) * 4;
      for (let c = 0; c < 3; c++) {
        meanMos[c] += mosaic[mIdx + c];
        meanRep[c] += rawSeam[rIdx + c];
      }
      cnt++;
    }
  }
  const repGain = [0, 1, 2].map((c) =>
    Math.max(0.9, Math.min(1.1, meanMos[c] / Math.max(1, meanRep[c])))
  );

  // Composite the 320px repainted band onto the FULL 2048x1024 mosaic!
  // Symmetric 128px cosine feather ONLY on the outer edges [BAND_X0 .. BAND_X0+128] and [BAND_X0+BAND_W-128 .. BAND_X0+BAND_W].
  // The central 64px across x = 512 (mosaic x = 1024) has alpha = 1.0 (NEVER cut at x = 50%!)
  const finalMosaic = Buffer.from(mosaic);
  for (let y = 0; y < TILE; y++) {
    for (let dx = 0; dx < BAND_W; dx++) {
      const sx = BAND_X0 + dx;
      const mx = HALF + sx; // mosaic x in [864 .. 1184], centered on mosaic x = 1024!

      let alpha = 1.0;
      if (dx < OUTER_FEATHER) {
        const t = dx / OUTER_FEATHER;
        alpha = 0.5 - 0.5 * Math.cos(t * Math.PI);
      } else if (dx >= BAND_W - OUTER_FEATHER) {
        const t = (BAND_W - 1 - dx) / OUTER_FEATHER;
        alpha = 0.5 - 0.5 * Math.cos(t * Math.PI);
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

  // Apply ONE single reproducible warm color grade to the ENTIRE 2048x1024 mosaic BEFORE slicing!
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

  fs.writeFileSync(path.join(OUT_DIR, "mosaic_final.png"), gradedMosaicBuf);

  // ONLY NOW slice the 100% continuous graded mosaic back into Tile A and Tile B (ZERO per-tile filter after slicing!)
  const finalAWebp = path.join(PUBLIC_PILOT_DIR, "painted_0_0.webp");
  const finalAZ1Webp = path.join(PUBLIC_PILOT_DIR, "painted_0_0_z1.webp");
  const finalBWebp = path.join(PUBLIC_PILOT_DIR, "painted_1_0.webp");
  const finalBZ1Webp = path.join(PUBLIC_PILOT_DIR, "painted_1_0_z1.webp");

  const tileABuf = await sharp(gradedMosaicBuf)
    .extract({ left: 0, top: 0, width: TILE, height: TILE })
    .png()
    .toBuffer();
  const tileBBuf = await sharp(gradedMosaicBuf)
    .extract({ left: TILE, top: 0, width: TILE, height: TILE })
    .png()
    .toBuffer();

  await sharp(tileABuf).webp({ quality: 93, effort: 5 }).toFile(finalAWebp);
  await sharp(tileABuf).resize(512, 512, { kernel: sharp.kernel.nearest }).webp({ quality: 90 }).toFile(finalAZ1Webp);

  await sharp(tileBBuf).webp({ quality: 93, effort: 5 }).toFile(finalBWebp);
  await sharp(tileBBuf).resize(512, 512, { kernel: sharp.kernel.nearest }).webp({ quality: 90 }).toFile(finalBZ1Webp);

  // Sync heightmaps & manifest
  fs.copyFileSync(path.join(OUT_DIR, "height_0_0.png"), path.join(PUBLIC_PILOT_DIR, "height_0_0.png"));
  fs.copyFileSync(path.join(OUT_DIR, "height_1_0.png"), path.join(PUBLIC_PILOT_DIR, "height_1_0.png"));
  fs.copyFileSync(path.join(OUT_DIR, "pilot-manifest.json"), path.join(PUBLIC_PILOT_DIR, "pilot-manifest.json"));
  fs.copyFileSync(path.join(OUT_DIR, "pilot-manifest.json"), path.join(APP_DATA_DIR, "pilot-manifest.json"));

  // Update Triptych (style_anchor + raw_0_0 + final sliced painted_0_0.webp)
  const panelSize = 620;
  const imgAnchor = await sharp(fs.existsSync(pAnchor) ? pAnchor : pRawA)
    .resize(panelSize, panelSize, { kernel: sharp.kernel.nearest })
    .png()
    .toBuffer();
  const imgRaw = await sharp(pRawA).resize(panelSize, panelSize).png().toBuffer();
  const imgPainted = await sharp(finalAWebp)
    .resize(panelSize, panelSize, { kernel: sharp.kernel.nearest })
    .png()
    .toBuffer();
  const triptychW = panelSize * 3 + 64;
  const triptychH = panelSize + 64;
  const labelSvg = Buffer.from(
    `<svg width="${triptychW}" height="${triptychH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${triptychW}" height="${triptychH}" fill="#1B1926"/>
      <text x="${16 + panelSize / 2}" y="32" text-anchor="middle" fill="#E59573" font-family="sans-serif" font-size="18" font-weight="700">1. style_anchor.png (Referência Hi-Bit)</text>
      <text x="${32 + panelSize * 1.5}" y="32" text-anchor="middle" fill="#F5EFE4" font-family="sans-serif" font-size="18" font-weight="700">2. raw_0_0.png (Isométrico 35.26° + 3D + Sombras)</text>
      <text x="${48 + panelSize * 2.5}" y="32" text-anchor="middle" fill="#FFE18B" font-family="sans-serif" font-size="18" font-weight="700">3. painted_0_0.webp (Hi-Bit Pixel Art • Pistas Limpas)</text>
    </svg>`
  );
  await sharp(labelSvg)
    .composite([
      { input: imgAnchor, left: 16, top: 46 },
      { input: imgRaw, left: 32 + panelSize, top: 46 },
      { input: imgPainted, left: 48 + panelSize * 2, top: 46 }
    ])
    .png()
    .toFile(path.join(SHOTS_DIR, "pilot_compare_raw_vs_painted_A.png"));

  // Proof 1 (v2.1): Honest 200% zoom directly from the FINAL SLICED painted_0_0.webp + painted_1_0.webp!
  // Centered vertically over the diagonal blue creek, sandy yard, lower waterfront avenue AND warehouse roofs (y=300..812)
  const cropA = await sharp(finalAWebp).extract({ left: TILE - 320, top: 300, width: 320, height: 512 }).toBuffer();
  const cropB = await sharp(finalBWebp).extract({ left: 0, top: 300, width: 320, height: 512 }).toBuffer();
  const seamRawBuf = await sharp({
    create: { width: 640, height: 512, channels: 4, background: { r: 27, g: 25, b: 38, alpha: 1 } }
  })
    .composite([
      { input: cropA, left: 0, top: 0 },
      { input: cropB, left: 320, top: 0 }
    ])
    .png()
    .toBuffer();
  const seamZoom200 = await sharp(seamRawBuf)
    .resize(1280, 1024, { kernel: sharp.kernel.nearest })
    .png()
    .toBuffer();

  const seamHeaderSvg = Buffer.from(
    `<svg width="1280" height="1064" xmlns="http://www.w3.org/2000/svg">
      <rect width="1280" height="1064" fill="#1B1926"/>
      <text x="640" y="27" text-anchor="middle" fill="#FFE18B" font-family="sans-serif" font-size="18" font-weight="700">Zoom 200% exatamente na emenda (x = 50%) • Mosaico contínuo + Feather 128 px nas bordas externas</text>
      <polygon points="640,36 633,44 647,44" fill="#EB9438"/>
    </svg>`
  );
  await sharp(seamHeaderSvg)
    .composite([{ input: seamZoom200, left: 0, top: 40 }])
    .png()
    .toFile(path.join(SHOTS_DIR, "pilot_seam_zoom.png"));

  console.log(`[iso-pilot v2.1] Whole-mosaic WebP pyramid & 200% seam proof exported cleanly!`);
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
  console.log("Usage: node seam-and-export.mjs [prepare-seam|finalize]");
}
