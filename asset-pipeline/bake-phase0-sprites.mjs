/**
 * FreedomHome Phase 0.5 Hi-Bit Pixel Art Sprite Baker
 * Generates crisp, Unpacking-grade pixel-buffer PNGs locked to asset-pipeline/palette.json.
 * - Authentic elongated Fiat Ducato 2015 campervan cutaway (~2.35:1 total, ~1.8:1 living)
 * - Cream/off-white exterior sheet metal, trim pinstripe, rounded roof bevel & driver cab zone
 * - Clean continuous wood planks (ZERO procedural dot noise / dirty dithering)
 * - Soft material-matched selective outlines (sel-out 1-2 shades darker, ZERO #000000)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(ROOT, "../app/public/sprites");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove legacy noisy Bayer-dithered lighting overlays if present (replaced by real PixiJS layered lighting)
for (const legacy of ["cabin_led_glow.png", "cabin_sunbeam.png", "cabin_storm_refuge.png"]) {
  const p = path.join(OUT_DIR, legacy);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

// Locked Master Palette (59 colors, ZERO #000000)
const C = {
  selInk: "#1B1926",
  selSlate: "#262835",
  selPlum: "#2E283B",
  selWarmPlum: "#3A2D39",
  selWood: "#462A24",
  selUmber: "#2A241E",

  wood0: "#4F3527",
  wood1: "#6E4A34",
  wood2: "#8E6244",
  wood3: "#B0805B",
  wood4: "#CFA074",
  wood5: "#E6BE91",
  wood6: "#F4DAB4",

  oak0: "#473429",
  oak1: "#604838",
  oak2: "#7B5E48",
  oak3: "#97775D",
  oak4: "#B49478",

  cream0: "#8B8591",
  cream1: "#B0A9B0",
  cream2: "#D1C8C4",
  cream3: "#E8DFD5",
  cream4: "#F5EFE4",
  cream5: "#FFF9EE",

  terra0: "#592727",
  terra1: "#843A33",
  terra2: "#AE5241",
  terra3: "#CE7056",
  terra4: "#E59573",
  terra5: "#F4BD9A",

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

  sky0: "#182138",
  sky1: "#263659",
  sky2: "#3B527D",
  sky3: "#5876A3",
  sky4: "#82A2C9",
  sky5: "#B4CBE0",

  amber0: "#9E4B23",
  amber1: "#CC6D2B",
  amber2: "#EB9438",
  amber3: "#F9BE59",
  amber4: "#FFE18B",
  amber5: "#FFF5C7",

  box0: "#5A4230",
  box1: "#7D5E43",
  box2: "#A47F5B",
  box3: "#C5A078",
  box4: "#DEC09B"
};

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

function hexToRgba(hex, alpha = 255) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

function ditherPick(x, y, t, lowColor, highColor) {
  const b = (BAYER4[y & 3][x & 3] + 0.5) / 16;
  return t > b ? highColor : lowColor;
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
    if (a === 255 || this.data[idx + 3] === 0) {
      this.data[idx] = r;
      this.data[idx + 1] = g;
      this.data[idx + 2] = b;
      this.data[idx + 3] = a;
    } else {
      const sa = a / 255;
      const da = this.data[idx + 3] / 255;
      const outA = sa + da * (1 - sa);
      this.data[idx] = Math.round((r * sa + this.data[idx] * da * (1 - sa)) / outA);
      this.data[idx + 1] = Math.round((g * sa + this.data[idx + 1] * da * (1 - sa)) / outA);
      this.data[idx + 2] = Math.round((b * sa + this.data[idx + 2] * da * (1 - sa)) / outA);
      this.data[idx + 3] = Math.round(outA * 255);
    }
  }

  clear(x, y) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const idx = (iy * this.w + ix) * 4;
    this.data[idx] = 0;
    this.data[idx + 1] = 0;
    this.data[idx + 2] = 0;
    this.data[idx + 3] = 0;
  }

  getHex(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const idx = (y * this.w + x) * 4;
    if (this.data[idx + 3] <= 20) return null;
    const r = this.data[idx].toString(16).padStart(2, "0");
    const g = this.data[idx + 1].toString(16).padStart(2, "0");
    const b = this.data[idx + 2].toString(16).padStart(2, "0");
    return `#${r}${g}${b}`.toUpperCase();
  }

  fillRect(x, y, w, h, colorOrFn) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const c = typeof colorOrFn === "function" ? colorOrFn(x + dx, y + dy, dx, dy) : colorOrFn;
        if (c) this.set(x + dx, y + dy, c);
      }
    }
  }

  line(x0, y0, x1, y1, hex) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      this.set(x0, y0, hex);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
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

  clearPoly(points) {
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
          this.clear(x, y);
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

  /** Smart per-pixel colored sel-out: picks outline color based on adjacent material! */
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
          const hex =
            typeof outlineColorOrFn === "function"
              ? outlineColorOrFn(neighbor, x, y)
              : outlineColorOrFn;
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

  savePng(fileName) {
    const outPath = path.join(OUT_DIR, fileName);
    const png = encodePng(this.w, this.h, this.data);
    fs.writeFileSync(outPath, png);
    return outPath;
  }
}

// Minimal pure-Node PNG encoder with CRC32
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

// ---------------------------------------------------------------------------
// Unified 2:1 Isometric Coordinate System — Elongated Ducato 2015 Campervan
// Living space: U in [0..68] (1.8:1), Driver cab: U in [68..90], Total U=90, V=38 (2.37:1!)
// Fits tightly in 292x204 px -> crisp 4x scale on S25+ 1950x900 & 3x on 900x1950!
// ---------------------------------------------------------------------------
const CABIN_W = 292;
const CABIN_H = 204;
const OX = 90;
const OY = 62;

function iso(u, v, z = 0) {
  return [OX + (u - v) * 2, OY + (u + v) - z];
}

function drawIsoBox(cv, u0, v0, z0, du, dv, dz, styles) {
  const u1 = u0 + du;
  const v1 = v0 + dv;
  const z1 = z0 + dz;

  if (styles.top) {
    const pTop = [iso(u0, v0, z1), iso(u1, v0, z1), iso(u1, v1, z1), iso(u0, v1, z1)];
    cv.fillPoly(pTop, (x, y) => {
      const dx = (x - OX) * 0.5;
      const dy = y - OY + z1;
      const u = (dy + dx) * 0.5;
      const v = (dy - dx) * 0.5;
      return typeof styles.top === "function" ? styles.top(x, y, u - u0, v - v0, du, dv) : styles.top;
    });
  }

  if (styles.left) {
    const pLeft = [iso(u0, v1, z1), iso(u1, v1, z1), iso(u1, v1, z0), iso(u0, v1, z0)];
    cv.fillPoly(pLeft, (x, y) => {
      const u = v1 + (x - OX) * 0.5;
      const z = OY + u + v1 - y;
      return typeof styles.left === "function" ? styles.left(x, y, u - u0, z - z0, du, dz) : styles.left;
    });
  }

  if (styles.right) {
    const pRight = [iso(u1, v0, z1), iso(u1, v1, z1), iso(u1, v1, z0), iso(u1, v0, z0)];
    cv.fillPoly(pRight, (x, y) => {
      const v = u1 - (x - OX) * 0.5;
      const z = OY + u1 + v - y;
      return typeof styles.right === "function" ? styles.right(x, y, v - v0, z - z0, dv, dz) : styles.right;
    });
  }

  // Soft selective colored edges (NEVER harsh near-black outlines on light materials!)
  if (styles.outline) {
    const o = styles.outline;
    const oTop = styles.topOutline || o;
    const p001 = iso(u0, v0, z1), p101 = iso(u1, v0, z1), p111 = iso(u1, v1, z1), p011 = iso(u0, v1, z1);
    const p100 = iso(u1, v0, z0), p110 = iso(u1, v1, z0), p010 = iso(u0, v1, z0);
    cv.line(...p001, ...p101, oTop);
    cv.line(...p001, ...p011, oTop);
    cv.line(...p011, ...p010, o);
    cv.line(...p101, ...p100, o);
    cv.line(...p010, ...p110, o);
    cv.line(...p110, ...p100, o);
    if (styles.innerEdge) {
      cv.line(...p011, ...p111, styles.innerEdge);
      cv.line(...p101, ...p111, styles.innerEdge);
      cv.line(...p111, ...p110, styles.innerEdge);
    }
  }

  if (styles.highlight) {
    const h = styles.highlight;
    const p101 = iso(u1, v0, z1), p111 = iso(u1, v1, z1), p011 = iso(u0, v1, z1);
    cv.line(p011[0] + 1, p011[1], p111[0] - 1, p111[1], h);
    cv.line(p101[0] - 1, p101[1], p111[0] + 1, p111[1], h);
    cv.set(p111[0], p111[1], h);
  }
}

// ============================================================================
// 1. BAKE CAMPERVAN CABIN SHELL + BUILT-IN FURNITURE + DRIVER CAB ZONE
// ============================================================================
function bakeCabin() {
  const cv = new PixelCanvas(CABIN_W, CABIN_H);
  const U_LIVING = 68;
  const U_TOTAL = 90;
  const V = 38;
  const WALL_H = 48;
  const WALL_T = 3.5;
  const FLOOR_T = 6;

  // --- 1A. EXTERIOR VAN CHASSIS & CREAM SHEET-METAL ROCKER PANEL (under-floor cutaway) ---
  drawIsoBox(cv, -WALL_T, -WALL_T, -FLOOR_T, U_TOTAL + WALL_T + 2, V + WALL_T + 0.5, FLOOR_T, {
    top: C.oak1,
    left: (x, y, u, z) => {
      // Subtle rear & front wheel-well arches on lower van skirt!
      const relU = u - WALL_T;
      const rearDist = Math.hypot((relU - 14) / 6.5, (z + 0.5) / 4.2);
      const frontDist = Math.hypot((relU - 78) / 6.5, (z + 0.5) / 4.2);
      if (rearDist < 0.85 || frontDist < 0.85) return C.selSlate;
      if (rearDist < 1.08 || frontDist < 1.08) return C.metal1;
      // Lower dark rocker panel + cream van body + warm terracotta pinstripe!
      if (z < 1.6) return C.metal0;
      if (z >= 2.2 && z < 3.2) return C.terra3; // signature campervan pinstripe!
      return z >= 4.8 ? C.cream4 : C.cream3;
    },
    right: (x, y, v, z) => {
      if (z < 1.6) return C.selSlate;
      if (z >= 2.2 && z < 3.2) return C.terra2;
      return C.cream2;
    },
    outline: C.metal0,
    topOutline: C.cream0
  });

  // --- 1B. CLEAN CONTINUOUS OAK PLANK FLOOR (Living cabin u = 0..70, ZERO speckle noise!) ---
  const plankTones = [C.oak2, C.oak3, C.oak2, C.oak3, C.oak2, C.oak1, C.oak3, C.oak2, C.oak3, C.oak2];
  drawIsoBox(cv, 0, 0, 0, U_LIVING + 2, V, 0, {
    top: (x, y, u, v) => {
      // Soft ambient occlusion right along rear & back-right walls
      if (u < 1.2 || v < 1.2) return C.oak1;
      const plankW = 3.8;
      const plankIdx = Math.floor(v / plankW);
      const inPlankV = v - plankIdx * plankW;
      const jointShift = (plankIdx * 13) % 24;
      const inPlankU = (u + jointShift) % 24;
      // Subtle clean plank seams (no harsh black lines)
      if (inPlankV < 0.48 || inPlankU < 0.52) return C.oak1;
      // Clean thin top-edge highlight next to seam
      const base = plankTones[plankIdx % plankTones.length];
      if (inPlankV < 1.05 && base !== C.oak1) return base === C.oak3 ? C.oak4 : C.oak3;
      // One subtle continuous lengthwise grain line near plank center (clean, never dotted)
      if (Math.abs(inPlankV - 2.3) < 0.35 && inPlankU > 4 && inPlankU < 17) {
        return base === C.oak3 ? C.oak2 : C.oak3;
      }
      return base;
    }
  });

  // --- 1C. DRIVER CAB FLOOR (u = 70..90, clean ribbed automotive rubber floor mat) ---
  drawIsoBox(cv, U_LIVING + 2, 0, 0, U_TOTAL - U_LIVING - 2, V, 0, {
    top: (x, y, u, v) => {
      if (u < 0.8) return C.metal3; // brushed aluminum step threshold strip!
      // Clean ribbed automotive floor mats on driver & passenger sides
      const inLeftMat = u > 3 && u < 16 && v > 3 && v < 16;
      const inRightMat = u > 3 && u < 16 && v > 22 && v < 35;
      if (inLeftMat || inRightMat) {
        return Math.floor(u) % 2 === 0 ? C.metal0 : C.metal1;
      }
      return C.metal1;
    }
  });

  // --- 1D. COZY WOVEN STRIPED RUG (clean Unpacking weave, soft terracotta edge) ---
  drawIsoBox(cv, 26, 16, 0, 22, 14, 1, {
    top: (x, y, u, v, du, dv) => {
      // Short cream fringe at ends
      if (u < 1.1 || u > du - 1.1) return Math.floor(v) % 2 === 0 ? C.cream4 : C.oak2;
      // Terracotta woven border
      if (v < 1.3 || v > dv - 1.3 || u < 2.3 || u > du - 2.3) return C.terra2;
      // Clean geometric woven bands
      const band = Math.floor(u - 2.3) % 6;
      if (band === 0 || band === 1) return C.terra3;
      if (band === 3) return C.amber3;
      return C.cream4;
    },
    left: C.terra1,
    right: C.terra1
  });

  // --- 2A. BACK-RIGHT WALL (v = -WALL_T..0, u = -WALL_T..U_LIVING+4) + ROUNDED CAMPER ROOF ---
  const WIN_U0 = 26, WIN_U1 = 55, WIN_Z0 = 23, WIN_Z1 = 40;
  // Main vertical wall (z = 0..43)
  drawIsoBox(cv, -WALL_T, -WALL_T, 0, U_LIVING + WALL_T + 4, WALL_T, 43, {
    top: C.cream3,
    left: (x, y, u, z) => {
      const relU = u - WALL_T;
      if (relU >= WIN_U0 && relU <= WIN_U1 && z >= WIN_Z0 && z <= WIN_Z1) return null;
      if (relU < 0) return C.cream3; // outer sheet metal corner
      if (z < 2.2) return C.wood2; // clean wood baseboard
      // Upper horizontal Freijo wood slats (z = 36..43) — clean, zero noise!
      if (z >= 36) {
        const slat = Math.floor(z) % 3;
        return slat === 0 ? C.wood3 : slat === 2 ? C.wood5 : C.wood4;
      }
      // Clean matte cream MDF wall with subtle vertical panel joints
      const joint = Math.floor(relU) % 10;
      if (joint === 0) return C.cream3;
      if (z < 20) return C.cream3; // soft subtle depth behind counter
      return C.cream4;
    },
    right: (x, y, v, z) => {
      // Cutaway cross-section at cab B-pillar: cream outer bodywork + warm pinstripe + wood interior!
      if (v < 1.3) {
        if (z >= 15 && z < 17) return C.terra3;
        return C.cream4;
      }
      return C.cream2;
    },
    outline: C.cream0,
    topOutline: C.cream1
  });

  // Rounded campervan upper roof curve along back-right wall (z = 43..48, stepping gently inward)
  drawIsoBox(cv, -WALL_T + 1, -WALL_T + 1, 43, U_LIVING + WALL_T + 3, WALL_T - 0.5, 3, {
    top: (x, y, u, v) => (v < 1 ? C.cream5 : C.cream4),
    left: (x, y, u, z) => (z < 1 ? C.wood3 : C.wood5),
    right: C.cream3,
    outline: C.cream0
  });
  drawIsoBox(cv, -WALL_T + 2, -WALL_T + 2, 46, U_LIVING + WALL_T + 2, WALL_T - 1.2, 2, {
    top: C.cream5,
    left: C.wood4,
    right: C.cream4,
    outline: C.cream1,
    highlight: C.cream5
  });

  // Clear exact window opening to transparent so live São Sebastião ↔ Ilhabela scene shines through
  const winPoly = [
    iso(WIN_U0, 0, WIN_Z1),
    iso(WIN_U1, 0, WIN_Z1),
    iso(WIN_U1, 0, WIN_Z0),
    iso(WIN_U0, 0, WIN_Z0)
  ];
  cv.clearPoly(winPoly);

  // Clean campervan aluminum awning window frame + Freijo wood sill + soft linen curtains
  const wf0 = iso(WIN_U0, 0, WIN_Z1);
  const wf1 = iso(WIN_U1, 0, WIN_Z1);
  const wf2 = iso(WIN_U1, 0, WIN_Z0);
  const wf3 = iso(WIN_U0, 0, WIN_Z0);
  cv.line(...wf0, ...wf1, C.metal1);
  cv.line(...wf1, ...wf2, C.metal1);
  cv.line(...wf2, ...wf3, C.wood2);
  cv.line(...wf3, ...wf0, C.metal1);
  // Subtle recessed inner jamb
  cv.line(wf0[0], wf0[1] + 1, wf1[0], wf1[1] + 1, C.metal2);
  cv.line(wf0[0] + 1, wf0[1] + 1, wf3[0] + 1, wf3[1] - 1, C.metal3);
  // Clean center mullion bar
  const midU = Math.floor((WIN_U0 + WIN_U1) * 0.5);
  cv.line(...iso(midU, 0, WIN_Z1 - 1), ...iso(midU, 0, WIN_Z0 + 1), C.metal1);
  cv.line(iso(midU, 0, WIN_Z1 - 1)[0] + 1, iso(midU, 0, WIN_Z1 - 1)[1], iso(midU, 0, WIN_Z0 + 1)[0] + 1, iso(midU, 0, WIN_Z0 + 1)[1], C.metal3);
  // Wooden window sill with crisp top highlight
  drawIsoBox(cv, WIN_U0 - 1, 0, WIN_Z0 - 1.5, (WIN_U1 - WIN_U0) + 2, 1.8, 1.5, {
    top: C.wood5,
    left: C.wood3,
    right: C.wood2,
    outline: C.wood1,
    highlight: C.wood6
  });
  // Soft pulled-back cream linen curtains with terracotta tie-backs
  for (const cu of [WIN_U0, WIN_U1 - 3.5]) {
    drawIsoBox(cv, cu, 0, WIN_Z0 + 0.5, 3.5, 1, WIN_Z1 - WIN_Z0 - 1, {
      left: (x, y, u, z) => {
        if (Math.abs(z - 7) < 1.2) return C.terra3;
        const fold = Math.sin(u * 2.3 + z * 0.12);
        return fold > 0.25 ? C.cream5 : fold > -0.25 ? C.cream4 : C.cream2;
      },
      outline: C.cream0
    });
  }

  // --- 2B. BACK-LEFT REAR WALL (u = -WALL_T..0, v = 0..V) — Cream van outer shell + Wood headboard ---
  drawIsoBox(cv, -WALL_T, 0, 0, WALL_T, V, 43, {
    top: C.cream4,
    right: (x, y, v, z) => {
      if (z < 2.2) return C.wood2;
      // Upper wood trim band matching back-right wall
      if (z >= 36) {
        const slat = Math.floor(z) % 3;
        return slat === 0 ? C.wood2 : C.wood4;
      }
      // Clean vertical Freijo wood headboard paneling behind bed (v = 4..34, z = 15..35)
      if (v >= 4 && v <= 34 && z >= 15 && z <= 35) {
        const slat = Math.floor(v) % 3;
        return slat === 0 ? C.wood2 : slat === 2 ? C.wood5 : C.wood4;
      }
      const panel = Math.floor(v) % 9;
      return panel === 0 ? C.cream2 : C.cream3;
    },
    left: (x, y, u, z) => {
      // Exterior campervan rear sheet-metal face (cream off-white + horizontal body trim!)
      if (z >= 15 && z < 17) return C.terra3; // matching exterior trim molding
      if (z >= 17 && z < 18) return C.cream2;
      return u < 1.2 ? C.cream4 : C.cream3;
    },
    outline: C.cream0,
    topOutline: C.cream1
  });
  // Rounded rear upper roof curve (z = 43..48)
  drawIsoBox(cv, -WALL_T + 1, 0, 43, WALL_T - 0.5, V, 3, {
    top: C.cream4,
    right: C.wood3,
    left: C.cream4,
    outline: C.cream0
  });
  drawIsoBox(cv, -WALL_T + 2, 0, 46, WALL_T - 1.2, V, 2, {
    top: C.cream5,
    right: C.wood4,
    left: C.cream5,
    outline: C.cream1,
    highlight: C.cream5
  });
  // Small cozy warm reading sconce lamp mounted on rear headboard wall!
  drawIsoBox(cv, 0, 17, 29, 2, 3, 3, {
    top: C.wood4,
    left: C.amber4,
    right: C.amber3,
    outline: C.wood1
  });

  // --- 3. TRANSVERSE REAR CAMPER BED (u = 1..20, v = 1..37, z = 0..16) ---
  // Wooden under-bed garage storage base with 2 clean recessed drawers
  drawIsoBox(cv, 1, 1, 0, 19, 36, 9, {
    top: C.wood3,
    left: (x, y, u, z) => (z < 1.6 ? C.wood1 : C.wood3),
    right: (x, y, v, z) => {
      if (z < 1.6) return C.wood1; // toe-kick
      // Two neat under-bed storage drawer fronts (v = 4..17 and v = 20..33)
      const inD1 = v > 4 && v < 17 && z > 2.2 && z < 7.6;
      const inD2 = v > 20 && v < 33 && z > 2.2 && z < 7.6;
      if (inD1 || inD2) {
        const edge = (inD1 && (v < 5 || v > 16)) || (inD2 && (v < 21 || v > 32)) || z < 3 || z > 6.8;
        if (edge) return C.wood1;
        // Subtle brushed pull handle
        if (((inD1 && Math.abs(v - 10.5) < 1.8) || (inD2 && Math.abs(v - 26.5) < 1.8)) && Math.abs(z - 5.4) < 0.7) {
          return C.metal3;
        }
        return C.wood3;
      }
      return C.wood2;
    },
    outline: C.wood1
  });

  // Plush mattress with crisp cream linen sheet + organic draped terracotta throw blanket!
  drawIsoBox(cv, 1, 1, 9, 19, 36, 6.5, {
    top: (x, y, u, v, du, dv) => {
      // Organic undulating fold boundary for terracotta throw blanket across foot of bed (u ~ 10..19)
      const blanketStart = 9.5 + Math.sin(v * 0.24) * 1.4 + Math.cos(v * 0.55) * 0.5;
      if (u > blanketStart) {
        const rel = u - blanketStart;
        if (rel < 1.1) return C.terra1; // soft tucked fold shadow
        if (rel < 2.0) return C.terra4; // lit top fold lip!
        // Organic diagonal drape folds
        const fold = Math.sin(v * 0.34 - u * 0.22);
        if (u > du - 1.2) return C.terra4; // top-edge highlight on foot edge
        if (fold > 0.38) return C.terra4;
        if (fold < -0.4) return C.terra2;
        return C.terra3;
      }
      // Clean cream linen sheet with gentle organic creases (NO harsh noise)
      const crease = Math.sin(u * 0.4 + v * 0.22);
      if (u < 1.2 || v < 1.2) return C.cream3;
      return crease > 0.45 ? C.cream5 : crease < -0.55 ? C.cream3 : C.cream4;
    },
    left: (x, y, u, z) => {
      const blanketStart = 9.5 + Math.sin(36 * 0.24) * 1.4;
      if (u > blanketStart) return z > 4 ? C.terra3 : z > 1.8 ? C.terra2 : C.terra1;
      return z > 4.2 ? C.cream4 : C.cream3;
    },
    right: (x, y, v, z) => {
      // Terracotta blanket draped softly over the front mattress side with organic scalloped hem!
      const hemZ = 1.6 + Math.sin(v * 0.35) * 0.8;
      if (z < hemZ) return C.cream2;
      const fold = Math.sin(v * 0.34);
      return fold > 0.25 ? C.terra3 : fold < -0.3 ? C.terra1 : C.terra2;
    },
    outline: C.cream0,
    topOutline: C.cream1
  });
  // Soft terracotta sel-out only along the blanket's draped edge (so blanket has warm terracotta outline!)
  cv.line(...iso(20, 1, 15.5), ...iso(20, 37, 15.5), C.terra4);
  cv.line(...iso(20, 1, 9.2), ...iso(20, 37, 9.2), C.terra1);

  // Two plump rounded pillows leaning against rear headboard (smooth rounded silhouette, soft sel-out!)
  for (const [pv, pLit, pMain, pShd, pOut] of [
    [4, C.cream5, C.cream4, C.cream2, C.cream0],
    [19, C.terra5, C.terra4, C.terra2, C.terra1]
  ]) {
    // Soft underside shadow directly on sheet
    drawIsoBox(cv, 2.2, pv + 0.4, 15.5, 6.2, 11.4, 0, { top: C.cream2 });
    // Soft rounded pillow body (clean elliptical puff without sharp box corner overhang)
    drawIsoBox(cv, 2, pv, 15.5, 5.8, 11.4, 4.2, {
      top: (x, y, u, v, du, dv) => {
        const d = Math.hypot((u - du * 0.5) / (du * 0.52), (v - dv * 0.5) / (dv * 0.52));
        if (d > 1.0) return null;
        if (d > 0.88) return pOut;
        return d < 0.48 ? pLit : d < 0.78 ? pMain : pShd;
      },
      left: (x, y, u, z, du, dz) => {
        if ((u < 0.6 || u > du - 0.6) && z > dz - 1.2) return null;
        if (u < 0.7 || u > du - 0.7 || z < 0.7) return pOut;
        return z > 2.2 ? pMain : pShd;
      },
      right: (x, y, v, z, dv, dz) => {
        if ((v < 0.6 || v > dv - 0.6) && z > dz - 1.2) return null;
        if (v < 0.7 || v > dv - 0.7 || z < 0.7) return pOut;
        return z > 2.4 ? pMain : pShd;
      }
    });
  }

  // --- 4. KITCHEN COUNTER + BUILT-IN COMPACT FRIGOBAR (u = 22..64, v = 1..13.5, z = 0..21) ---
  // Subtle contact shadow on oak floor along kitchen base
  drawIsoBox(cv, 22, 13.5, 0, 42, 1.5, 0, { top: C.oak1 });

  // Lower cabinet & built-in campervan mini-fridge body (z = 0..19)
  drawIsoBox(cv, 22, 1, 0, 42, 12.5, 19, {
    top: C.cream3,
    left: (x, y, u, z) => {
      if (z < 1.8) return C.wood1; // warm wood recessed toe-kick

      // BAY 1 (u = 0..12): BUILT-IN COMPACT CAMPERVAN FRIDGE (Frigobar embutido sob a bancada!)
      if (u < 12) {
        if (u < 0.8 || u > 11.2 || z > 18.2) return C.cream1; // recessed frame
        // Top ventilation louver strip of campervan 12V fridge
        if (z > 16.4 && z < 17.6 && Math.floor(u) % 2 === 0) return C.metal2;
        // Freezer inner line
        if (Math.abs(z - 13.5) < 0.55) return C.cream1;
        // Sleek brushed metallic vertical handle on right side of fridge door
        if (u > 9.4 && u < 10.4 && z > 7.5 && z < 12.8) return C.metal3;
        // 4 Charming tiny colorful travel magnets on the built-in camper fridge!
        if (u >= 2.2 && u <= 3.8 && z >= 10.2 && z <= 12.2) return C.terra3;
        if (u >= 4.6 && u <= 6.2 && z >= 10.8 && z <= 12.4) return C.sky3;
        if (u >= 2.8 && u <= 4.4 && z >= 6.4 && z <= 8.2) return C.moss4;
        if (u >= 5.5 && u <= 7.0 && z >= 7.0 && z <= 8.6) return C.amber3;
        // Subtle metallic-cream door sheen
        return u < 2.2 ? C.cream5 : C.cream4;
      }

      // BAYS 2 & 3 (u = 12..42): Matte Cream Shaker Cabinets + Top Cutlery Drawer
      const relU = u - 12;
      const bayW = 15;
      const inBay = relU % bayW;
      // Outer seam between bays
      if (inBay < 0.7 || inBay > bayW - 0.7 || z > 18.2) return C.cream1;
      // Top cutlery drawer (z = 13.5..17.6)
      if (z >= 13.2) {
        if (z < 14.0 || z > 17.5 || inBay < 1.4 || inBay > bayW - 1.4) return C.cream2;
        if (inBay > 6 && inBay < 9 && z >= 15.2 && z <= 16.0) return C.wood3; // subtle wood/brass pull
        return C.cream4;
      }
      // Lower shaker cabinet door (z = 2.6..12.6)
      if (z < 2.6 || z > 12.6) return C.cream1;
      // Recessed shaker bevel (lit bottom-right lip, shaded top-left groove)
      if (inBay < 1.9 || z > 11.4) return C.cream2;
      if (inBay > bayW - 1.9 || z < 3.6) return C.cream5;
      // Subtle small door knob
      if (inBay > 11 && inBay < 12.4 && z >= 9.6 && z <= 10.8) return C.wood3;
      return C.cream4;
    },
    right: (x, y, v, z) => (z < 1.8 ? C.wood1 : C.cream2),
    outline: C.cream0,
    topOutline: C.cream1
  });

  // Clean continuous Freijó butcher-block countertop (z = 19..21.5, ZERO random noise!)
  drawIsoBox(cv, 21.5, 1, 19, 43, 13.5, 2.5, {
    top: (x, y, u, v, du, dv) => {
      // Crisp top-edge highlight on front & right beveled rims!
      if (v > dv - 0.9 || u > du - 0.9) return C.wood6;
      if (v < 0.7 || u < 0.7) return C.wood3;
      // Clean continuous wood butcher-block strips (no speckle!)
      const strip = Math.floor(v / 2.2);
      const inS = v - strip * 2.2;
      if (inS < 0.35) return C.wood3;
      return strip % 2 === 0 ? C.wood5 : C.wood4;
    },
    left: (x, y, u, z) => (z >= 1.6 ? C.wood5 : z >= 0.7 ? C.wood3 : C.wood2),
    right: (x, y, v, z) => (z >= 1.6 ? C.wood4 : C.wood2),
    outline: C.wood1,
    highlight: C.wood6
  });

  // 2-Burner Cooktop Stove (u = 31..45, v = 2.8..11.8, z = 21.5..22.5)
  drawIsoBox(cv, 31, 2.8, 21.5, 14, 9, 1, {
    top: (x, y, u, v, du, dv) => {
      if (u < 0.7 || u > du - 0.7 || v < 0.7 || v > dv - 0.7) return C.metal3; // soft brushed rim
      const d1 = Math.hypot(u - 4.2, v - 4.5);
      const d2 = Math.hypot(u - 9.8, v - 4.5);
      if (d1 < 1.0 || d2 < 1.0) return C.metal2; // burner cap
      if ((d1 >= 1.9 && d1 <= 2.6) || (d2 >= 1.9 && d2 <= 2.6)) return C.metal0; // grate ring
      if ((Math.abs(u - 4.2) < 0.5 && d1 < 2.9) || (Math.abs(v - 4.5) < 0.5 && d1 < 2.9)) return C.metal0;
      if ((Math.abs(u - 9.8) < 0.5 && d2 < 2.9) || (Math.abs(v - 4.5) < 0.5 && d2 < 2.9)) return C.metal0;
      if (v > 7.6 && (Math.abs(u - 4.2) < 0.8 || Math.abs(u - 9.8) < 0.8)) return C.metal4; // knobs
      return C.metal1;
    },
    left: C.metal0,
    right: C.metal0
  });

  // Brushed Inox Sink (u = 50..60, v = 2.8..11.2, z = 21.5, soft metallic sel-out!)
  drawIsoBox(cv, 50, 2.8, 21.5, 10, 8.4, 0, {
    top: (x, y, u, v, du, dv) => {
      // Soft outer rim highlight
      if (u > du - 0.9 || v > dv - 0.9) return C.metal4;
      if (u < 0.9 || v < 0.9) return C.metal3;
      // Recessed inner shadow walls
      if (u < 2.0 || v < 2.0) return C.metal1;
      // Subtle drain
      if (Math.hypot(u - 5.2, v - 4.3) < 1.1) return C.metal0;
      // Clean brushed diagonal sheen (no noisy checkerboard!)
      return Math.abs((u - v) - 1.2) < 1.2 ? C.metal4 : C.metal3;
    }
  });
  // Sleek curved gooseneck faucet above sink
  const fBase = iso(55, 2.0, 21.5);
  cv.line(fBase[0], fBase[1], fBase[0], fBase[1] - 8, C.metal2);
  cv.line(fBase[0] + 1, fBase[1], fBase[0] + 1, fBase[1] - 8, C.metal5);
  cv.line(fBase[0], fBase[1] - 9, fBase[0] - 3, fBase[1] - 7, C.metal4);
  cv.line(fBase[0] - 3, fBase[1] - 7, fBase[0] - 3, fBase[1] - 4, C.metal3);
  cv.set(fBase[0] - 3, fBase[1] - 8, C.metal5);

  // Tiny potted succulent on right counter corner (u = 61..64, v = 2..5, z = 21.5)
  drawIsoBox(cv, 61, 2, 21.5, 3, 3, 4, {
    top: C.wood1,
    left: C.terra3,
    right: C.terra2,
    outline: C.terra1
  });
  const pTop = iso(62.5, 3.5, 26.5);
  cv.fillEllipse(pTop[0], pTop[1], 4, 3, (x, y, nx, ny) => (ny < -0.15 ? C.moss4 : nx < 0 ? C.moss3 : C.moss2));
  cv.set(pTop[0] - 1, pTop[1] - 2, C.moss5);
  cv.set(pTop[0] + 1, pTop[1] - 1, C.moss5);

  // --- 5. FLOATING UPPER SHELF WITH CLEARLY VISIBLE SUPPORT BRACKETS (u = 56..68, v = 0..5.5, z = 34..36) ---
  // Soft cast shadow on wall under shelf
  drawIsoBox(cv, 56, 0, 32, 12, 1, 2, { left: C.cream2 });
  // Clearly visible L-shaped metal brackets supporting the shelf!
  for (const bu of [58, 66]) {
    const bWallTop = iso(bu, 0.5, 34);
    const bWallBot = iso(bu, 0.5, 29.5);
    const bOut = iso(bu, 4.8, 34);
    // Vertical wall plate + diagonal brace + horizontal support arm
    cv.line(...bWallTop, ...bWallBot, C.metal1);
    cv.line(bWallTop[0] + 1, bWallTop[1], bWallBot[0] + 1, bWallBot[1], C.metal3);
    cv.line(...bWallBot, ...bOut, C.metal1);
    cv.line(bWallBot[0], bWallBot[1] - 1, bOut[0], bOut[1] - 1, C.metal3);
  }
  drawIsoBox(cv, 56, 0, 34, 12, 5.5, 2, {
    top: (x, y, u, v, du, dv) => (v > dv - 0.9 || u > du - 0.9 ? C.wood6 : v < 2.6 ? C.wood4 : C.wood5),
    left: (x, y, u, z) => (z >= 1 ? C.wood4 : C.wood2),
    right: C.wood2,
    outline: C.wood1,
    highlight: C.wood6
  });

  // --- 6. UPHOLSTERED STOOL + CAMPERVAN DINETTE TABLE (u = 44..66, v = 22..36) ---
  // Cozy moss-green stool on bed side of table (drawn BEFORE table for crisp iso depth)
  drawIsoBox(cv, 43, 27, 0, 6.5, 6.5, 9, {
    top: (x, y, u, v, du, dv) => (Math.hypot(u - du * 0.5, v - dv * 0.5) < 2.2 ? C.moss4 : C.moss3),
    left: (x, y, u, z) => (z > 5.5 ? C.moss2 : (u < 1.3 || u > 5.2 ? C.wood3 : null)),
    right: (x, y, v, z) => (z > 5.5 ? C.moss1 : (v < 1.3 || v > 5.2 ? C.wood2 : null)),
    outline: C.wood1,
    topOutline: C.moss1
  });

  // Dinette / Work Table (u = 51..66, v = 21..35, z = 0..18)
  drawIsoBox(cv, 53, 23, 0, 12, 10, 0, { top: C.oak1 }); // soft floor shadow
  drawIsoBox(cv, 56, 26, 0, 6, 6, 1, { top: C.metal2, left: C.metal1, right: C.metal0, outline: C.metal0 }); // base plate
  drawIsoBox(cv, 58, 28, 1, 2.5, 2.5, 14.5, { top: C.metal3, left: C.metal2, right: C.metal1, outline: C.metal0 }); // pedestal
  // Clean Freijó wood tabletop (continuous planks, ZERO noise, crisp top-edge highlight!)
  drawIsoBox(cv, 51, 21, 15.5, 15, 14, 2.5, {
    top: (x, y, u, v, du, dv) => {
      if (u > du - 0.9 || v > dv - 0.9) return C.wood6; // crisp lit top-edge highlight
      const plank = Math.floor(v / 3.5);
      const inP = v - plank * 3.5;
      if (inP < 0.42) return C.wood3;
      return plank % 2 === 0 ? C.wood5 : C.wood4;
    },
    left: (x, y, u, z) => (z >= 1.6 ? C.wood5 : z >= 0.7 ? C.wood3 : C.wood2),
    right: (x, y, v, z) => (z >= 1.6 ? C.wood4 : C.wood2),
    outline: C.wood1,
    highlight: C.wood6
  });

  // --- 7. UNMISTAKABLE MOTORHOME DRIVER CAB ZONE (u = 70..92, v = 0..38) ---
  // 7A. Driver-side cab wall + side window (v = -WALL_T..0, u = 70..89, z = 0..42)
  drawIsoBox(cv, 70, -WALL_T, 0, 19, WALL_T, 42, {
    top: C.cream4,
    left: (x, y, u, z) => {
      // Cab door side window pane (u = 3..16, z = 20..38) with sky reflection!
      if (u >= 3 && u <= 16 && z >= 20 && z <= 38) {
        if (u < 3.8 || u > 15.2 || z < 20.8 || z > 37.2) return C.metal1; // rubber trim
        // Clean diagonal glass reflection gleam
        if (Math.abs((u - 3) - (38 - z) * 0.65) < 1.3) return C.metal5;
        return z > 30 ? C.sky4 : C.sky3;
      }
      // Door panel below window
      if (z > 12 && z < 15 && u > 5 && u < 13) return C.metal2; // interior door armrest
      return C.metal1;
    },
    right: (x, y, v, z) => (v < 1.4 ? C.cream4 : C.metal1),
    outline: C.cream0
  });
  // Sloped cab roof header tapering neatly toward windshield top
  drawIsoBox(cv, 70, -WALL_T + 1.5, 42, 16, WALL_T - 1, 3, {
    top: C.cream5,
    left: C.cream3,
    right: C.cream3,
    outline: C.cream0
  });

  // 7B. TWO SWIVEL FRONT CAPTAIN SEATS (turned toward the living cabin / dinette!)
  // Driver seat (v = 4..14, u = 71.5..79) & Passenger seat (v = 23..33, u = 71.5..79)
  for (const sv of [4, 23]) {
    // Swivel metal pedestal base
    drawIsoBox(cv, 73.5, sv + 2.5, 0, 4, 5, 5, {
      top: C.metal1,
      left: C.metal0,
      right: C.selSlate,
      outline: C.selSlate
    });
    // Seat cushion (swiveled toward living cabin!)
    drawIsoBox(cv, 71.5, sv, 5, 7.2, 10, 4, {
      top: (x, y, u, v, du, dv) => {
        if (v < 1.8 || v > dv - 1.8) return C.metal2;
        if (u < 1.2) return C.metal3;
        return C.metal1;
      },
      left: C.metal0,
      right: C.metal0,
      outline: C.selSlate,
      topOutline: C.metal2
    });
    // Seat armrests
    drawIsoBox(cv, 72.5, sv - 0.8, 10, 5.2, 1.4, 2, {
      top: C.metal2,
      left: C.metal1,
      right: C.metal0,
      outline: C.selSlate
    });
    drawIsoBox(cv, 72.5, sv + 9.4, 10, 5.2, 1.4, 2, {
      top: C.metal2,
      left: C.metal1,
      right: C.metal0,
      outline: C.selSlate
    });
    // Contoured backrest (giving generous visual space to see the steering wheel & dash!)
    drawIsoBox(cv, 76.6, sv + 0.5, 9, 2.8, 9, 12.5, {
      top: C.metal2,
      left: C.metal1,
      right: (x, y, v, z) => (v > 1.5 && v < 7.5 && z > 2 && z < 10.5 ? C.metal1 : C.metal0),
      outline: C.selSlate,
      topOutline: C.metal3
    });
    // Headrest
    drawIsoBox(cv, 76.8, sv + 2.2, 21.5, 2.4, 5.6, 4.2, {
      top: C.metal3,
      left: C.metal2,
      right: C.metal1,
      outline: C.selSlate,
      topOutline: C.metal3
    });
  }

  // 7C. FIAT DUCATO DASHBOARD CONSOLE (u = 83..90, v = 1..37, z = 10..21)
  // Lower footwell knee panel
  drawIsoBox(cv, 85, 1, 0, 5, 36, 11, {
    top: C.metal0,
    left: C.selSlate,
    right: C.selSlate,
    outline: C.selSlate
  });
  // Main sculpted dashboard top & front console
  drawIsoBox(cv, 83, 1, 11, 7, 36, 10, {
    top: (x, y, u, v) => {
      if (v > 4 && v < 15 && u > 1.5 && u < 5.5) return C.metal2; // instrument binnacle
      if (u > 5.2 && Math.floor(v) % 3 === 0) return C.selSlate; // windshield defroster vents
      return u < 1.2 ? C.metal2 : C.metal1;
    },
    left: (x, y, u, z) => (z > 8 ? C.metal2 : C.metal0),
    right: (x, y, v, z) => (z < 2 ? C.metal1 : C.cream4),
    outline: C.metal0,
    topOutline: C.metal3
  });
  // Instrument cluster hood + glowing speedo & center multimedia screen!
  drawIsoBox(cv, 83.8, 4.5, 21, 4.2, 10, 2.8, {
    top: C.metal2,
    left: C.metal1,
    right: C.metal0,
    outline: C.selSlate
  });
  const dial1 = iso(83.2, 7.5, 20.5);
  const dial2 = iso(83.2, 11, 20.5);
  const radio = iso(83.2, 19, 17.5);
  cv.fillRect(dial1[0] - 1, dial1[1] - 1, 2, 2, C.amber3);
  cv.fillRect(dial2[0] - 1, dial2[1] - 1, 2, 2, C.sky4);
  cv.fillRect(radio[0] - 2, radio[1] - 1, 4, 3, C.sky3);
  cv.set(radio[0] - 1, radio[1] - 1, C.sky5);

  // 7D. CUTAWAY WINDSHIELD (A-pillar + sleek low cutaway glass strip so dashboard & steering wheel stay 100% VISIBLE!)
  // Far-side A-pillar & upper windshield corner (v = 0..11) + low windshield base strip across front nose (v = 0..37)
  const wsBL = iso(90, 0, 21);
  const wsBR = iso(90, 36, 21);
  const wsCutR = iso(89.2, 36, 25); // low cutaway front-glass edge so driver cab is wide open!
  const wsCutMid = iso(88.2, 14, 27);
  const wsTopIn = iso(85.5, 7, 39);
  const wsTL = iso(85, 0, 42);
  cv.fillPoly([wsTL, wsTopIn, wsCutMid, wsCutR, wsBR, wsBL], (x, y) => {
    const diag = (x - wsBL[0]) + (y - wsTL[1]) * 0.7;
    if (Math.abs(diag - 14) < 1.8 || Math.abs(diag - 26) < 1.2) return C.metal5;
    return y < wsTL[1] + 15 ? C.sky4 : C.sky3;
  });
  // Clean cream A-pillar & dark rubber windshield trim
  cv.line(...wsTL, ...wsBL, C.cream4);
  cv.line(wsTL[0] - 1, wsTL[1], wsBL[0] - 1, wsBL[1], C.metal1);
  cv.line(...wsBL, ...wsBR, C.metal1);
  cv.line(...wsTL, ...wsTopIn, C.metal3);
  cv.line(...wsTopIn, ...wsCutMid, C.metal4);
  cv.line(...wsCutMid, ...wsCutR, C.metal4);
  cv.line(...wsCutR, ...wsBR, C.metal2);

  // 7E. UNMISTAKABLE STEERING WHEEL (drawn cleanly in front of dash, 100% unobstructed!)
  const swC = iso(81.5, 10, 24.5);
  const swDash = iso(84.2, 10, 21);
  cv.line(swC[0], swC[1], swDash[0], swDash[1], C.metal0);
  cv.line(swC[0], swC[1] - 1, swDash[0], swDash[1] - 1, C.metal2);
  // Crisp angled steering wheel ring (high-contrast metallic top rim + dark grip)
  for (let a = 0; a < 48; a++) {
    const rad = (a / 48) * Math.PI * 2;
    const wx = Math.round(swC[0] + Math.cos(rad) * 5.2);
    const wy = Math.round(swC[1] + Math.sin(rad) * 6.4);
    const isTop = Math.sin(rad) < -0.15;
    cv.set(wx, wy, isTop ? C.metal4 : C.selSlate);
    cv.set(wx + 1, wy, isTop ? C.metal3 : C.metal0);
  }
  // Center horn boss & 3 steering wheel spokes
  cv.fillRect(swC[0] - 1, swC[1] - 1, 3, 3, C.metal2);
  cv.set(swC[0], swC[1], C.metal4);
  cv.line(swC[0] - 4, swC[1], swC[0] + 4, swC[1], C.metal1);
  cv.line(swC[0], swC[1] + 1, swC[0], swC[1] + 6, C.metal1);

  // Sloped Cream Van Front Nose / Hood Lip (u = 90..93, v = 0..38, z = 0..13)
  drawIsoBox(cv, 90, 0, 0, 2.8, 38, 13, {
    top: (x, y, u, v) => (u > 1.8 ? C.cream5 : C.cream4),
    left: (x, y, u, z) => (z < 2 ? C.metal0 : z >= 2.2 && z < 3.2 ? C.terra3 : C.cream3),
    right: (x, y, v, z) => {
      if (z < 3.2) return C.metal1; // front bumper
      if ((v >= 2 && v <= 7 || v >= 31 && v <= 36) && z >= 6.5 && z <= 10.5) {
        return z >= 9 ? C.amber5 : C.metal5; // van headlights!
      }
      if (v >= 11 && v <= 27 && z >= 5.5 && z <= 9.5) {
        return Math.floor(z) % 2 === 0 ? C.selSlate : C.metal1; // Ducato front grille!
      }
      return C.cream3;
    },
    outline: C.cream0,
    highlight: C.cream5
  });

  // --- 8. DELICATE FAIRY LIGHT WIRE ALONG UPPER BACK WALL (off bulbs baked cleanly) ---
  // Clean thin 1px dark wire draped in gentle catenary sag across the living cabin!
  const wireIso = [
    [6, 0.5, 42],
    [16, 0.5, 40],
    [26, 0.5, 41.5],
    [36, 0.5, 39.5],
    [46, 0.5, 41.5],
    [56, 0.5, 39.5],
    [66, 0.5, 42]
  ];
  const wirePoints = wireIso.map(([u, v, z]) => iso(u, v, z));
  for (let i = 0; i < wirePoints.length - 1; i++) {
    const [x0, y0] = wirePoints[i];
    const [x1, y1] = wirePoints[i + 1];
    const mx = Math.round((x0 + x1) * 0.5);
    const my = Math.round((y0 + y1) * 0.5) + 1; // gentle catenary sag
    cv.line(x0, y0, mx, my, C.wood0);
    cv.line(mx, my, x1, y1, C.wood0);
  }
  // Tiny crisp glass bulbs (off state: subtle cream glass)
  for (const [bx, by] of wirePoints) {
    cv.set(bx, by + 1, C.cream3);
    cv.set(bx + 1, by + 1, C.cream4);
    cv.set(bx, by + 2, C.cream2);
    cv.set(bx + 1, by + 2, C.cream3);
  }

  cv.savePng("cabin_shell.png");
  return { wirePoints, winPoly };
}

// ============================================================================
// 2. BAKE PANORAMIC WINDOW BACKDROPS (São Sebastião ↔ Ilhabela coast in 3 atmospheres)
// ============================================================================
function bakeWindowScenes() {
  const W = 96;
  const H = 64;

  for (const mode of ["sunset", "night", "storm"]) {
    const cv = new PixelCanvas(W, H);

    // 1. Clean atmospheric sky bands (gentle clean pixel art bands, no harsh dirty noise!)
    for (let y = 0; y < 34; y++) {
      const t = y / 33;
      for (let x = 0; x < W; x++) {
        let col;
        if (mode === "sunset") {
          if (t < 0.28) col = C.sky2;
          else if (t < 0.44) col = ditherPick(x, y, (t - 0.28) / 0.16, C.sky2, C.terra3);
          else if (t < 0.65) col = C.terra3;
          else if (t < 0.80) col = C.amber2;
          else col = C.amber3;
        } else if (mode === "night") {
          col = t < 0.45 ? C.sky0 : t < 0.78 ? C.sky1 : C.sky2;
        } else {
          col = t < 0.42 ? C.sky0 : t < 0.75 ? C.sky1 : C.sky2;
        }
        cv.set(x, y, col);
      }
    }

    // 2. Sun / Moon / Stars / Storm clouds
    if (mode === "sunset") {
      cv.fillEllipse(52, 22, 7, 7, (x, y, nx, ny) => (Math.hypot(nx, ny) < 0.62 ? C.amber5 : C.amber4));
      cv.fillEllipse(22, 13, 13, 2.5, (x, y, nx, ny) => (ny < 0 ? C.amber4 : C.terra3));
      cv.fillEllipse(76, 11, 12, 2.5, (x, y, nx, ny) => (ny < 0 ? C.amber4 : C.terra3));
    } else if (mode === "night") {
      const stars = [[10,6],[22,11],[36,7],[48,14],[60,6],[74,10],[86,13],[30,18],[68,16],[88,6]];
      for (const [sx, sy] of stars) cv.set(sx, sy, (sx + sy) % 2 === 0 ? C.amber5 : C.sky5);
      cv.fillEllipse(70, 13, 5, 5, C.amber5);
      cv.fillEllipse(72, 11, 4.2, 4.2, C.sky0);
    } else {
      cv.fillEllipse(22, 10, 20, 6, (x, y, nx, ny) => (ny > 0.25 ? C.selSlate : C.sky1));
      cv.fillEllipse(58, 12, 24, 7, (x, y, nx, ny) => (ny > 0.25 ? C.sky0 : C.sky2));
      cv.fillEllipse(84, 9, 16, 5, (x, y, nx, ny) => (ny > 0.25 ? C.selSlate : C.sky1));
    }

    // 3. Ilhabela mountain silhouette (Morro do Baepi & Atlantic forest)
    for (let x = 0; x < W; x++) {
      const farH = 30 - Math.round(
        10 * Math.exp(-Math.pow((x - 32) / 20, 2)) +
        13 * Math.exp(-Math.pow((x - 74) / 24, 2)) +
        3 * Math.sin(x * 0.12)
      );
      const farCol = mode === "sunset" ? C.selWarmPlum : C.sky1;
      for (let y = farH; y < 38; y++) cv.set(x, y, farCol);

      const midH = 35 - Math.round(
        8 * Math.exp(-Math.pow((x - 18) / 16, 2)) +
        9 * Math.exp(-Math.pow((x - 50) / 18, 2)) +
        6 * Math.exp(-Math.pow((x - 84) / 14, 2))
      );
      const midCol = mode === "sunset" ? C.moss1 : C.moss0;
      const midHi = mode === "sunset" ? C.moss2 : C.moss1;
      for (let y = midH; y < 38; y++) {
        cv.set(x, y, y < midH + 2 && x % 3 !== 0 ? midHi : midCol);
      }

      // Warm distant village lights along Ilhabela shore at night/storm
      if (mode !== "sunset" && x > 10 && x < 88 && (x * 17) % 13 === 0) {
        cv.set(x, 37, C.amber4);
      }
    }

    // 4. São Sebastião Channel Water (clean horizontal pixel ripples!)
    for (let y = 38; y < H; y++) {
      const wt = (y - 38) / (H - 38);
      const span = 4 + Math.sin(y * 0.8) * 2 + wt * 6;
      for (let x = 0; x < W; x++) {
        let col;
        if (mode === "sunset") {
          const sunRefl = y % 2 === 0 && Math.abs(x - 52) < span && (x + y) % 3 !== 0;
          col = sunRefl ? (wt < 0.4 ? C.amber5 : C.amber3) : (wt < 0.45 ? C.sky2 : C.sky1);
        } else if (mode === "night") {
          const moonRefl = y % 2 === 0 && Math.abs(x - 70) < span * 0.55 && (x + y) % 2 === 0;
          col = moonRefl ? C.amber4 : (wt < 0.5 ? C.sky1 : C.sky0);
        } else {
          const wave = y % 3 === 0 && ((x + y * 5) % 11 < 3);
          col = wave ? C.sky3 : (wt < 0.5 ? C.sky1 : C.selSlate);
        }
        cv.set(x, y, col);
      }
    }

    // 5. Little São Sebastião ↔ Ilhabela ferry crossing the channel
    const fx = 34, fy = 44;
    cv.fillRect(fx, fy + 2, 11, 2, C.cream2);
    cv.fillRect(fx + 2, fy, 7, 2, mode === "night" ? C.cream1 : C.cream4);
    cv.set(fx + 3, fy + 1, C.amber4);
    cv.set(fx + 6, fy + 1, C.amber4);
    cv.line(fx - 2, fy + 4, fx + 12, fy + 4, mode === "sunset" ? C.amber3 : C.sky4);

    cv.savePng(`window_coast_${mode}.png`);
  }
}

// ============================================================================
// 3. BAKE CARDBOARD UNPACKING BOX (Clean smooth faces, warm box0 sel-out!)
// ============================================================================
function bakeCardboardBox() {
  for (const open of [false, true]) {
    const cv = new PixelCanvas(44, 40);
    const bx = 22, by = 13;
    const bIso = (u, v, z) => [bx + (u - v) * 2, by + (u + v) - z];

    const du = 8, dv = 8, dz = 11.5;
    // Front-left face (clean cardboard + tiny shipping label, ZERO speckle noise!)
    cv.fillPoly([bIso(0, dv, dz), bIso(du, dv, dz), bIso(du, dv, 0), bIso(0, dv, 0)], (x, y) => {
      if (x >= 11 && x <= 17 && y >= 20 && y <= 24) {
        return y === 21 && x % 2 === 0 ? C.box0 : C.cream4;
      }
      return y < 18 ? C.box3 : C.box2;
    });

    // Front-right face (slightly cooler shade)
    cv.fillPoly([bIso(du, 0, dz), bIso(du, dv, dz), bIso(du, dv, 0), bIso(du, 0, 0)], (x, y) => {
      return y < 18 ? C.box2 : C.box1;
    });

    if (!open) {
      cv.fillPoly([bIso(0, 0, dz), bIso(du, 0, dz), bIso(du, dv, dz), bIso(0, dv, dz)], (x, y) => {
        const dx = (x - bx) * 0.5;
        const dy = y - by + dz;
        const v = (dy - dx) * 0.5;
        if (Math.abs(v - dv * 0.5) < 1.0) return C.cream3; // crisp packing tape!
        if (Math.abs(v - dv * 0.5) < 1.45) return C.box2;
        return C.box3;
      });
    } else {
      cv.fillPoly([bIso(0, 0, dz), bIso(du, 0, dz), bIso(du, dv, dz), bIso(0, dv, dz)], C.box0);
      cv.fillPoly([bIso(0, 0, dz), bIso(du, 0, dz), bIso(du, -3.5, dz + 2.5), bIso(0, -3.5, dz + 2.5)], C.box4);
      cv.fillPoly([bIso(0, dv, dz), bIso(du, dv, dz), bIso(du, dv + 3.5, dz - 1), bIso(0, dv + 3.5, dz - 1)], C.box3);
      cv.fillPoly([bIso(0, 0, dz), bIso(0, dv, dz), bIso(-2.8, dv, dz + 2), bIso(-2.8, 0, dz + 2)], C.box3);
      cv.fillPoly([bIso(du, 0, dz), bIso(du, dv, dz), bIso(du + 2.8, dv, dz + 1), bIso(du + 2.8, 0, dz + 1)], C.box2);
    }

    // Top-edge highlights & warm cardboard sel-out
    cv.line(...bIso(0, dv, dz), ...bIso(du, dv, dz), C.box4);
    cv.line(...bIso(du, 0, dz), ...bIso(du, dv, dz), C.box4);
    cv.line(...bIso(du, dv, dz), ...bIso(du, dv, 0), C.box3);
    cv.applySelOut(C.box0);
    cv.savePng(open ? "box_open.png" : "box_closed.png");
  }
}

// ============================================================================
// 4. BAKE 3 REFINED HI-BIT UNPACKABLE ITEMS (Smart sel-out + realistic scale!)
// ============================================================================
function bakeItemMoka() {
  // 24x26 px — Faceted Italian Moka Pot with clean metallic sel-out
  const cv = new PixelCanvas(24, 26);
  const cx = 11;

  // Lower octagonal water chamber (y = 15..22)
  for (let y = 15; y <= 22; y++) {
    const t = (y - 15) / 7;
    const halfW = Math.round(3.1 + t * 1.6);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const nx = dx / Math.max(1, halfW);
      let col;
      if (nx < -0.45) col = C.metal2;
      else if (nx < -0.05) col = C.metal4;
      else if (nx < 0.22) col = C.metal5;
      else if (nx < 0.58) col = C.metal3;
      else col = C.metal1;
      if (y === 22) col = C.metal1;
      cv.set(cx + dx, y, col);
    }
  }
  // Tiny brass pressure safety valve
  cv.fillRect(cx + 2, 18, 2, 2, C.amber3);
  cv.set(cx + 2, 18, C.amber5);

  // Waist seam (y = 13..14)
  for (let dx = -3; dx <= 3; dx++) {
    cv.set(cx + dx, 13, C.metal1);
    cv.set(cx + dx, 14, dx < 1 ? C.metal4 : C.metal2);
  }

  // Upper octagonal coffee chamber (y = 7..12)
  for (let y = 7; y <= 12; y++) {
    const t = (12 - y) / 5;
    const halfW = Math.round(3.1 + t * 1.4);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const nx = dx / Math.max(1, halfW);
      let col;
      if (nx < -0.45) col = C.metal2;
      else if (nx < -0.05) col = C.metal4;
      else if (nx < 0.22) col = C.metal5;
      else if (nx < 0.58) col = C.metal3;
      else col = C.metal1;
      if (y === 7) col = C.metal5;
      cv.set(cx + dx, y, col);
    }
  }

  // Pouring spout
  cv.fillPoly([[cx - 6, 8], [cx - 4, 7], [cx - 4, 10], [cx - 5, 9]], (x, y) => (y < 9 ? C.metal5 : C.metal3));

  // Beveled pyramid lid + bakelite knob
  for (let y = 5; y <= 6; y++) {
    const hw = 2 + (y - 4) * 1.4;
    for (let dx = -Math.round(hw); dx <= Math.round(hw); dx++) {
      cv.set(cx + dx, y, dx < 0 ? C.metal4 : C.metal2);
    }
  }
  cv.fillRect(cx - 1, 2, 3, 3, C.metal0);
  cv.set(cx - 1, 2, C.metal2);

  // Curved bakelite handle
  cv.line(cx + 4, 8, cx + 7, 8, C.metal0);
  cv.line(cx + 7, 8, cx + 8, 12, C.metal0);
  cv.line(cx + 8, 12, cx + 6, 16, C.metal0);
  cv.line(cx + 6, 16, cx + 4, 16, C.metal0);
  cv.line(cx + 5, 9, cx + 6, 9, C.metal2);

  // Smart sel-out: steel uses metal1/metal0, dark handle uses selSlate
  cv.applySelOut((neighbor) => (neighbor === C.metal0 ? C.selSlate : C.metal0));
  cv.savePng("item_moka.png");
}

function bakeItemMug() {
  // 22x22 px — Handcrafted ceramic mug with soft material-matched sel-out!
  const cv = new PixelCanvas(22, 22);
  const cx = 9;

  for (let y = 7; y <= 17; y++) {
    const hw = y === 17 ? 3 : 4;
    for (let dx = -hw; dx <= hw; dx++) {
      const nx = dx / 4;
      let col;
      if (y >= 12 && y <= 15) {
        col = nx < -0.3 ? C.terra4 : nx < 0.3 ? C.terra3 : C.terra2;
      } else if (y >= 16) {
        col = nx < 0 ? C.wood4 : C.wood3;
      } else {
        col = nx < -0.45 ? C.cream4 : nx < 0.1 ? C.cream5 : nx < 0.55 ? C.cream4 : C.cream3;
      }
      cv.set(cx + dx, y, col);
    }
  }

  // Rim ellipse + warm coffee inside
  cv.fillEllipse(cx, 7, 4.2, 2.1, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d > 0.7) return ny > 0 ? C.cream5 : C.cream3;
    return nx < -0.1 ? C.wood2 : C.wood0;
  });

  // Ceramic D-handle
  cv.line(cx + 4, 9, cx + 7, 9, C.cream4);
  cv.line(cx + 7, 9, cx + 8, 12, C.cream3);
  cv.line(cx + 8, 12, cx + 6, 14, C.cream2);
  cv.line(cx + 6, 14, cx + 4, 14, C.cream2);
  cv.set(cx + 6, 10, C.cream5);

  // Smart material-matched sel-out (cream0 for cream, terra1 for terracotta, wood1 for stoneware!)
  cv.applySelOut((neighbor) => {
    if (neighbor === C.terra4 || neighbor === C.terra3 || neighbor === C.terra2) return C.terra1;
    if (neighbor === C.wood4 || neighbor === C.wood3) return C.wood1;
    return C.cream0;
  });
  cv.savePng("item_mug.png");
}

function bakeItemPassport() {
  // 22x16 px — Realistic slim travel passport notebook (SMALLER and THINNER than the ceramic mug!)
  const cv = new PixelCanvas(22, 16);
  const px = 11, py = 5;
  const pIso = (u, v, z) => [px + (u - v) * 2, py + (u + v) - z];

  const du = 4.2, dv = 3.2, dz = 1.4;

  // Slim stacked cream pages (just 1-2px realistic notebook thickness!)
  cv.fillPoly([pIso(0, dv, dz), pIso(du, dv, dz), pIso(du, dv, 0), pIso(0, dv, 0)], C.cream3);
  cv.fillPoly([pIso(du, 0, dz), pIso(du, dv, dz), pIso(du, dv, 0), pIso(du, 0, 0)], C.cream2);

  // Clean terracotta leather top cover (NO speckle noise!)
  cv.fillPoly([pIso(0, 0, dz), pIso(du, 0, dz), pIso(du, dv, dz), pIso(0, dv, dz)], (x, y) => {
    const dx = (x - px) * 0.5;
    const dy = y - py + dz;
    const u = (dy + dx) * 0.5;
    const v = (dy - dx) * 0.5;
    if (u < 0.85) return C.terra2; // spine crease
    if (u > 3.2 && u < 3.65) return C.amber3; // thin elastic closure band
    // Tiny gold embossed compass cross
    const cu = u - 2.0, cvv = v - 1.6;
    if ((Math.abs(cu) < 0.35 && Math.abs(cvv) < 0.9) || (Math.abs(cvv) < 0.35 && Math.abs(cu) < 0.9)) {
      return C.amber4;
    }
    return C.terra3;
  });

  // Top-edge highlight + tiny bookmark ribbon
  cv.line(...pIso(0, 0, dz), ...pIso(du, 0, dz), C.terra4);
  const rib = pIso(du - 0.5, dv, 0.6);
  cv.set(rib[0], rib[1] + 1, C.amber3);
  cv.set(rib[0] + 1, rib[1] + 2, C.amber2);

  // Warm terracotta sel-out (1-2 shades darker, never black!)
  cv.applySelOut((neighbor) => (neighbor === C.cream3 || neighbor === C.cream2 ? C.cream0 : C.terra1));
  cv.savePng("item_passport.png");
}

// ============================================================================
// 5. BAKE CLEAN CONTACT SHADOWS (Crisp isometric footprint for box + soft ovals for items)
// ============================================================================
function bakeShadows() {
  const specs = [
    ["shadow_small.png", 18, 10, 7.2, 3.6],
    ["shadow_medium.png", 22, 12, 9.2, 4.6]
  ];
  for (const [name, w, h, rx, ry] of specs) {
    const cv = new PixelCanvas(w, h);
    cv.fillEllipse(w / 2, h / 2, rx, ry, (x, y, nx, ny) => {
      const d = Math.hypot(nx, ny);
      return d < 0.72 ? C.selPlum : C.cream0;
    });
    cv.savePng(name);
  }

  // Crisp 2:1 isometric footprint shadow directly matching cardboard box base (eliminates floating feel!)
  const boxSh = new PixelCanvas(44, 24);
  const cx = 22;
  const cy = 12;
  const outer = [
    [cx, cy - 10],
    [cx + 19, cy],
    [cx, cy + 10],
    [cx - 19, cy]
  ];
  const inner = [
    [cx, cy - 8],
    [cx + 16, cy],
    [cx, cy + 8],
    [cx - 16, cy]
  ];
  boxSh.fillPoly(outer, C.cream0);
  boxSh.fillPoly(inner, C.selPlum);
  boxSh.savePng("shadow_box.png");
}

// Execute Phase 0.5 sprite bake
const { wirePoints } = bakeCabin();
bakeWindowScenes();
bakeCardboardBox();
bakeItemMoka();
bakeItemMug();
bakeItemPassport();
bakeShadows();

console.log(`[bake-phase0.5] Baked 12 crisp hi-bit sprites into ${OUT_DIR}`);
console.log(`[bake-phase0.5] Wire bulb coordinates:`, JSON.stringify(wirePoints));
