import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname);
const OUT_DIR = path.join(ROOT, "out");
const PUBLIC_PILOT_DIR = path.resolve(ROOT, "../../app/public/pilot-tiles");
const SRC_JPG = "C:\\Users\\guilh\\.gemini\\antigravity\\brain\\a6c83ef9-bcbf-4c51-88e6-043ee8b0ead7\\atlas_v22_1798497728942.jpg";

async function main() {
  const W = 1920;
  const H = 1080;
  const maskPath = path.join(OUT_DIR, "atlas_land_mask.png");

  // Dilate + softly feather the landmass mask by ~14px so the painted golden beaches, coastal surf foam
  // & shallow turquoise rim remain crisp while the open São Sebastião Channel & Atlantic Ocean fade smoothly
  // to alpha=0, letting PixiJS's live animated `water_tile.png` + coastal depth glow drive the sea!
  const maskBuf = await sharp(maskPath)
    .resize(W, H, { fit: "fill" })
    .greyscale()
    .blur(7)
    .linear(2.4, -30) // Keep interior 100% opaque (255), soft ~12px feathered transition over coastal shallows!
    .raw()
    .toBuffer();

  // Apply consistent subtle warm palette grade matching style_anchor & hub tiles
  const atlasRgb = await sharp(SRC_JPG)
    .resize(W, H, { fit: "fill" })
    .modulate({ brightness: 1.01, saturation: 1.05 })
    .recomb([
      [1.03, 0.02, 0.0],
      [0.01, 1.0, 0.0],
      [0.0, 0.01, 0.94]
    ])
    .removeAlpha()
    .raw()
    .toBuffer();

  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = atlasRgb[i * 3];
    rgba[i * 4 + 1] = atlasRgb[i * 3 + 1];
    rgba[i * 4 + 2] = atlasRgb[i * 3 + 2];
    rgba[i * 4 + 3] = maskBuf[i];
  }

  const outWebp = path.join(PUBLIC_PILOT_DIR, "atlas_region0.webp");
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 92, effort: 5 })
    .toFile(outWebp);

  // Also save preview composited over deep ocean #3B527D for quick visual check
  const compBuf = await sharp({
    create: { width: W, height: H, channels: 4, background: { r: 59, g: 82, b: 125, alpha: 1 } }
  })
    .composite([{ input: await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer() }])
    .png()
    .toBuffer();
  await sharp(compBuf).resize(1280, 720).png().toFile(path.join(OUT_DIR, "atlas_alpha_preview.png"));

  console.log(`[atlas v2.2] Exported alpha-masked Regional Atlas -> ${outWebp} (${(fs.statSync(outWebp).size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
