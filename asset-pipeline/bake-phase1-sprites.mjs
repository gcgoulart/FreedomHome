/**
 * FreedomHome Phase 1 Hi-Bit Map & Modular Vehicle Sprite Baker
 * Generates:
 *  - app/public/assets/vehicles/motorhome-sheet.png (8-direction modular Ducato campervan sheet, 320x32)
 *  - app/public/assets/vehicles/motorhome-sheet.json (metadata contract for future .glb Ducato bake swap)
 *  - app/public/sprites/map_ferry.png (44x28 São Sebastião ↔ Ilhabela pixel-art ferry)
 *  - app/public/sprites/map_tree_a.png (20x24 Atlantic forest tree cluster A)
 *  - app/public/sprites/map_tree_b.png (24x26 Atlantic forest tree cluster B)
 * 100% locked to asset-pipeline/palette.json (ZERO #000000).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SPRITES_DIR = path.resolve(ROOT, "../app/public/sprites");
const VEHICLES_DIR = path.resolve(ROOT, "../app/public/assets/vehicles");
fs.mkdirSync(SPRITES_DIR, { recursive: true });
fs.mkdirSync(VEHICLES_DIR, { recursive: true });

const C = {
  selInk: "#1B1926",
  selSlate: "#262835",
  selPlum: "#2E283B",
  selWood: "#462A24",
  wood1: "#6E4A34",
  wood2: "#8E6244",
  wood4: "#CFA074",
  cream0: "#8B8591",
  cream1: "#B0A9B0",
  cream2: "#D1C8C4",
  cream3: "#E8DFD5",
  cream4: "#F5EFE4",
  cream5: "#FFF9EE",
  terra1: "#843A33",
  terra2: "#AE5241",
  terra3: "#CE7056",
  terra4: "#E59573",
  moss0: "#1F332E",
  moss1: "#2D4C3E",
  moss2: "#426B4D",
  moss3: "#5F8E5B",
  moss4: "#85B06B",
  moss5: "#B3CF86",
  metal0: "#363B4B",
  metal1: "#525A6E",
  metal2: "#758096",
  metal3: "#9AA6BA",
  metal4: "#C3CEDE",
  metal5: "#E6EEF7",
  sky1: "#263659",
  sky2: "#3B527D",
  sky3: "#5876A3",
  sky4: "#82A2C9",
  sky5: "#B4CBE0",
  amber2: "#EB9438",
  amber3: "#F9BE59",
  amber4: "#FFE18B",
  amber5: "#FFF5C7"
};

function hexToRgba(hex, alpha = 255) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

class PixelCanvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  set(x, y, hex, alpha = 255) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const [r, g, b, a] = hexToRgba(hex, alpha);
    const idx = (iy * this.w + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = a;
  }

  fillRect(x, y, w, h, colorOrFn) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const c = typeof colorOrFn === "function" ? colorOrFn(x + dx, y + dy, dx, dy) : colorOrFn;
        if (c) this.set(x + dx, y + dy, c);
      }
    }
  }

  fillPoly(points, colorOrFn) {
    let minY = this.h;
    let maxY = 0;
    for (const [, y] of points) {
      if (y < minY) minY = Math.floor(y);
      if (y > maxY) maxY = Math.ceil(y);
    }
    minY = Math.max(0, minY);
    maxY = Math.min(this.h - 1, maxY);
    for (let y = minY; y <= maxY; y++) {
      const nodes = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi <= y && yj > y) || (yj <= y && yi > y)) {
          nodes.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
        }
      }
      nodes.sort((a, b) => a - b);
      for (let k = 0; k < nodes.length; k += 2) {
        if (k + 1 >= nodes.length) break;
        const xStart = Math.max(0, Math.ceil(nodes[k]));
        const xEnd = Math.min(this.w - 1, Math.floor(nodes[k + 1]));
        for (let x = xStart; x <= xEnd; x++) {
          const c = typeof colorOrFn === "function" ? colorOrFn(x, y) : colorOrFn;
          if (c) this.set(x, y, c);
        }
      }
    }
  }

  fillEllipse(cx, cy, rx, ry, colorOrFn) {
    const x0 = Math.max(0, Math.floor(cx - rx - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx + 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + ry + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) {
          const c = typeof colorOrFn === "function" ? colorOrFn(x, y, nx, ny) : colorOrFn;
          if (c) this.set(x, y, c);
        }
      }
    }
  }

  applySelOut(outlineColorOrFn) {
    const copy = new Uint8Array(this.data);
    const getCopyHex = (x, y) => {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
      const idx = (y * this.w + x) * 4;
      if (copy[idx + 3] <= 20) return null;
      return `#${copy[idx].toString(16).padStart(2, "0")}${copy[idx + 1].toString(16).padStart(2, "0")}${copy[idx + 2].toString(16).padStart(2, "0")}`.toUpperCase();
    };
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (getCopyHex(x, y)) continue;
        const neighbor =
          getCopyHex(x, y + 1) ||
          getCopyHex(x, y - 1) ||
          getCopyHex(x + 1, y) ||
          getCopyHex(x - 1, y);
        if (neighbor) {
          const hex = typeof outlineColorOrFn === "function" ? outlineColorOrFn(neighbor) : outlineColorOrFn;
          const [r, g, b] = hexToRgba(hex, 255);
          const idx = (y * this.w + x) * 4;
          this.data[idx] = r;
          this.data[idx + 1] = g;
          this.data[idx + 2] = b;
          this.data[idx + 3] = 255;
        }
      }
    }
  }

  blit(src, dstX, dstY) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const sIdx = (y * src.w + x) * 4;
        if (src.data[sIdx + 3] === 0) continue;
        const tx = dstX + x;
        const ty = dstY + y;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const dIdx = (ty * this.w + tx) * 4;
        this.data[dIdx] = src.data[sIdx];
        this.data[dIdx + 1] = src.data[sIdx + 1];
        this.data[dIdx + 2] = src.data[sIdx + 2];
        this.data[dIdx + 3] = src.data[sIdx + 3];
      }
    }
  }

  savePng(fullPath) {
    const png = encodePng(this.w, this.h, this.data);
    fs.writeFileSync(fullPath, png);
  }
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (1 + w * 4) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

// ============================================================================
// 1. BAKE 8-DIRECTION MODULAR MOTORHOME SPRITESHEET (Voxel-projected Ducato 2015!)
// Directions in screen-space order: E, SE, S, SW, W, NW, N, NE (0..315 deg step 45)
// ============================================================================
function bakeMotorhomeSheet() {
  const FW = 40;
  const FH = 32;
  const DIRS = [
    { name: "E", angleDeg: 0 },
    { name: "SE", angleDeg: 45 },
    { name: "S", angleDeg: 90 },
    { name: "SW", angleDeg: 135 },
    { name: "W", angleDeg: 180 },
    { name: "NW", angleDeg: 225 },
    { name: "N", angleDeg: 270 },
    { name: "NE", angleDeg: 315 }
  ];

  // Build clean 3D voxel model of Guilherme's Fiat Ducato 2015 Campervan!
  // Local coords: L (length) in [-9..+9] (+L is front nose), W (width) in [-4..+4], Z (height) in [0..9]
  const voxels = [];
  for (let l = -9; l <= 9; l++) {
    for (let w = -4; w <= 4; w++) {
      for (let z = 0; z <= 9; z++) {
        const isWheel =
          z <= 2 &&
          Math.abs(w) >= 3 &&
          ((l >= -6 && l <= -4) || (l >= 4 && l <= 6));
        if (isWheel) {
          voxels.push({ l, w, z, col: z === 1 && (l === -5 || l === 5) ? C.metal3 : C.selSlate });
          continue;
        }
        if (z === 0) continue; // ground clearance!

        // Tapered Ducato hood & sloped windshield at front (l >= 6)
        if (l >= 8 && z >= 6) continue;
        if (l === 7 && z >= 8) continue;
        // Rounded high-roof bevel (z = 9 slightly inset)
        if (z === 9 && (Math.abs(w) === 4 || l <= -9 || l >= 6)) continue;

        let col = C.cream4;

        // Roof features (z = 9): 2 dark-blue solar panels + white climatizador dome!
        if (z === 9) {
          if (l >= -7 && l <= -1 && Math.abs(w) <= 2) col = C.sky1; // dual 500W solar panels
          else if (l >= 1 && l <= 3 && Math.abs(w) <= 1) col = C.cream5; // roof climatizador
          else col = C.cream5;
        } else if (z === 1) {
          // Lower rocker panel / bumpers
          col = C.metal1;
        } else if (z === 2 && l < 8) {
          // Signature warm terracotta campervan pinstripe along sides & rear!
          col = Math.abs(w) === 4 || l === -9 ? C.terra3 : C.cream3;
        } else if (l >= 6 && l <= 7 && z >= 5 && z <= 7 && Math.abs(w) <= 3) {
          // Sloped front windshield glass!
          col = w < 0 ? C.sky4 : C.sky3;
        } else if (l === 9 && z >= 2 && z <= 3) {
          // Front headlights & Ducato grille
          col = Math.abs(w) >= 3 ? C.amber5 : C.metal0;
        } else if (l === -9 && z >= 3 && z <= 4 && Math.abs(w) >= 3) {
          // Rear taillights
          col = C.terra2;
        } else if (Math.abs(w) === 4 && z >= 5 && z <= 7 && ((l >= -4 && l <= 1) || (l >= 4 && l <= 6))) {
          // Side living panoramic window & cab door window
          col = z === 7 ? C.sky4 : C.sky2;
        } else if (z >= 8) {
          col = C.cream5;
        } else if (w > 0) {
          col = C.cream3;
        }

        voxels.push({ l, w, z, col });
      }
    }
  }

  const sheet = new PixelCanvas(FW * DIRS.length, FH);

  DIRS.forEach((dir, idx) => {
    const frame = new PixelCanvas(FW, FH);
    const rad = (dir.angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    // 2:1 isometric projection of rotated van voxels with depth buffer
    const projected = [];
    for (const v of voxels) {
      // Rotate local (l, w) by screen heading angle in world plane
      const rx = v.l * cos - v.w * sin;
      const ry = v.l * sin + v.w * cos;
      // 2:1 isometric camera projection: screen X = rx, screen Y = ry * 0.5 - z
      const sx = Math.round(FW * 0.5 + rx * 1.15);
      const sy = Math.round(FH * 0.72 + ry * 0.58 - v.z * 1.05);
      const depth = ry * 10 + v.z * 2;
      projected.push({ sx, sy, depth, col: v.col, z: v.z, ry });
    }
    projected.sort((a, b) => a.depth - b.depth);

    for (const p of projected) {
      // Shade slightly on camera-away / lower surfaces for crisp 3D volume
      let col = p.col;
      if (col === C.cream4 && p.ry < -2 && p.z < 8) col = C.cream3;
      frame.set(p.sx, p.sy, col);
      frame.set(p.sx + 1, p.sy, col);
    }

    // Soft material-matched sel-out (cream0/metal0, never #000000!)
    frame.applySelOut((neighbor) =>
      neighbor === C.selSlate || neighbor === C.metal0 || neighbor === C.sky1
        ? C.selSlate
        : C.metal1
    );

    sheet.blit(frame, idx * FW, 0);
  });

  const pngPath = path.join(VEHICLES_DIR, "motorhome-sheet.png");
  sheet.savePng(pngPath);

  const metaPath = path.join(VEHICLES_DIR, "motorhome-sheet.json");
  fs.writeFileSync(
    metaPath,
    JSON.stringify(
      {
        id: "ducato-campervan-v1",
        image: "/assets/vehicles/motorhome-sheet.png",
        frameWidth: FW,
        frameHeight: FH,
        anchorX: 0.5,
        anchorY: 0.74,
        directions: DIRS.map((d) => d.name),
        note: "Modular 8-direction vehicle sheet contract — drop-in replaceable by future Fiat Ducato .glb isometric bake."
      },
      null,
      2
    )
  );
  console.log(`[bake-phase1] Baked 8-direction vehicle sheet -> ${pngPath}`);
}

// ============================================================================
// 2. BAKE PIXEL-ART FERRY (Balsa São Sebastião ↔ Ilhabela, 44x28 px)
// ============================================================================
function bakeFerry() {
  const cv = new PixelCanvas(44, 28);
  const cx = 22;
  const cy = 15;
  const iso = (u, v, z) => [cx + (u - v) * 2, cy + (u + v) - z];

  // White foam wake under hull
  cv.fillEllipse(cx, cy + 5, 16, 7, C.sky5);
  // Dark hull sides
  cv.fillPoly([iso(-6, 3, 2), iso(6, 3, 2), iso(6, 3, 0), iso(-6, 3, 0)], C.terra2);
  cv.fillPoly([iso(6, -3, 2), iso(6, 3, 2), iso(6, 3, 0), iso(6, -3, 0)], C.terra1);
  // Wide car deck
  cv.fillPoly([iso(-6, -3, 2), iso(6, -3, 2), iso(6, 3, 2), iso(-6, 3, 2)], C.cream3);
  // Loading ramps on both ends
  cv.fillPoly([iso(-8, -2, 1.5), iso(-6, -2, 2), iso(-6, 2, 2), iso(-8, 2, 1.5)], C.metal2);
  cv.fillPoly([iso(6, -2, 2), iso(8, -2, 1.5), iso(8, 2, 1.5), iso(6, 2, 2)], C.metal2);
  // Side bridge superstructure + amber navigation windows
  cv.fillPoly([iso(-3, -3, 7), iso(3, -3, 7), iso(3, -1.5, 7), iso(-3, -1.5, 7)], C.cream5);
  cv.fillPoly([iso(-3, -1.5, 7), iso(3, -1.5, 7), iso(3, -1.5, 2), iso(-3, -1.5, 2)], (x, y) =>
    y < 11 ? C.sky4 : C.cream4
  );
  // Tiny parked vehicles on deck
  cv.fillRect(cx - 2, cy - 1, 4, 2, C.sky3);
  cv.fillRect(cx + 3, cy + 1, 4, 2, C.amber3);

  cv.applySelOut(C.sky1);
  cv.savePng(path.join(SPRITES_DIR, "map_ferry.png"));
  console.log(`[bake-phase1] Baked map_ferry.png`);
}

// ============================================================================
// 3. BAKE ATLANTIC FOREST HI-BIT TREE CLUSTERS (Mata Atlântica)
// ============================================================================
function bakeTrees() {
  // Tree Cluster A (20x24)
  const a = new PixelCanvas(20, 24);
  a.fillRect(9, 16, 2, 5, C.wood1);
  a.fillEllipse(10, 12, 7, 6, (x, y, nx, ny) => (ny < -0.25 ? C.moss4 : ny < 0.2 ? C.moss3 : C.moss1));
  a.fillEllipse(7, 9, 4.5, 4, (x, y, nx, ny) => (ny < -0.15 ? C.moss5 : C.moss4));
  a.fillEllipse(13, 11, 4, 3.5, (x, y, nx, ny) => (ny < 0 ? C.moss3 : C.moss2));
  a.applySelOut(C.moss0);
  a.savePng(path.join(SPRITES_DIR, "map_tree_a.png"));

  // Tree Cluster B (24x26 — denser Mata Atlântica canopy)
  const b = new PixelCanvas(24, 26);
  b.fillRect(8, 18, 2, 5, C.wood1);
  b.fillRect(14, 17, 2, 5, C.wood2);
  b.fillEllipse(12, 13, 9, 6.5, (x, y, nx, ny) => (ny < -0.2 ? C.moss3 : ny < 0.3 ? C.moss2 : C.moss1));
  b.fillEllipse(8, 10, 5, 4.2, (x, y, nx, ny) => (ny < -0.15 ? C.moss5 : C.moss4));
  b.fillEllipse(15, 9, 5, 4, (x, y, nx, ny) => (ny < -0.1 ? C.moss4 : C.moss3));
  b.applySelOut(C.moss0);
  b.savePng(path.join(SPRITES_DIR, "map_tree_b.png"));
  console.log(`[bake-phase1] Baked map_tree_a.png & map_tree_b.png`);
}

// ============================================================================
// 4. BAKE REPEATABLE PIXEL-ART SEA / WAVE TEXTURE (64x64, locked palette)
// ============================================================================
function bakeWaterTile() {
  const cv = new PixelCanvas(64, 64);
  // Base coastal channel water (tinted dynamically in PixiJS for Sunset / Night / Storm)
  cv.fillRect(0, 0, 64, 64, C.sky2);
  // Subtle crisp horizontal pixel wave ripples & highlights (seamless wrap!)
  const ripples = [
    [4, 6, 10, C.sky3], [28, 12, 12, C.sky3], [48, 8, 8, C.sky4],
    [12, 22, 14, C.sky1], [38, 26, 10, C.sky3], [54, 20, 8, C.sky3],
    [6, 36, 12, C.sky4], [24, 40, 14, C.sky3], [46, 38, 12, C.sky1],
    [14, 52, 10, C.sky3], [36, 56, 14, C.sky4], [52, 50, 9, C.sky3]
  ];
  for (const [rx, ry, len, col] of ripples) {
    for (let dx = 0; dx < len; dx++) {
      cv.set((rx + dx) % 64, ry, col);
      if (col === C.sky4 && dx > 2 && dx < len - 2) {
        cv.set((rx + dx) % 64, (ry + 1) % 64, C.sky3);
      }
    }
  }
  cv.savePng(path.join(SPRITES_DIR, "water_tile.png"));
  console.log(`[bake-phase1] Baked water_tile.png (64x64 seamless sea tile)`);
}

bakeMotorhomeSheet();
bakeFerry();
bakeTrees();
bakeWaterTile();
