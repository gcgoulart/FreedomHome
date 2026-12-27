/**
 * FreedomHome Phase 0 Hi-Bit Pixel Art Sprite Baker
 * Generates crisp, hand-crafted pixel-buffer PNGs locked to asset-pipeline/palette.json.
 * - Strict 2:1 isometric projection (dx=2, dy=1)
 * - ZERO pure black (#000000); selective colored outlines (sel-out)
 * - Wood grain, plank seams, edge bevels, Bayer 4x4 dithering, metallic speculars, fabric folds
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(ROOT, "../app/public/sprites");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Locked Master Palette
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

function hash2(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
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

  isOpaque(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.data[(y * this.w + x) * 4 + 3] > 20;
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
    let minY = this.h, maxY = 0;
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

  /** Adds a crisp 1px selective colored outline around opaque pixels */
  applySelOut(outlineHex) {
    const copy = new Uint8Array(this.data);
    const isOp = (x, y) => {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
      return copy[(y * this.w + x) * 4 + 3] > 20;
    };
    const [r, g, b] = hexToRgba(outlineHex, 255);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (isOp(x, y)) continue;
        if (isOp(x - 1, y) || isOp(x + 1, y) || isOp(x, y - 1) || isOp(x, y + 1)) {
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0; // filter None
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
// Unified 2:1 Isometric Coordinate System for the Ducato Cutaway Diorama
// Cabin logical footprint: U in [0..144] (front-right to back-left along wall),
//                          V in [0..92]  (width across van),
//                          Z in [0..76]  (height)
// Screen formula (exact 2:1 ratio):
//   sx = OX + (u - v)
//   sy = OY + (u + v) * 0.5 - z
// Wait: for exact integer 2:1 steps (dx=2, dy=1 per unit):
//   sx = OX + (u - v) * 2
//   sy = OY + (u + v) - z
// Let's use grid units where 1 unit = 2px horizontal, 1px vertical!
// Cabin size in grid units: U = 78 (length ~156px wide), V = 52 (width ~104px), Z = 72px height!
// Total diorama bounding box: width ~ 300px, height ~ 220px -> fits 360x236 crisp canvas!
// ---------------------------------------------------------------------------
const CABIN_W = 360;
const CABIN_H = 236;
const OX = 154; // Top-back corner X
const OY = 86;  // Top-back floor corner Y

function iso(u, v, z = 0) {
  return [OX + (u - v) * 2, OY + (u + v) - z];
}

function drawIsoBox(cv, u0, v0, z0, du, dv, dz, styles) {
  const u1 = u0 + du;
  const v1 = v0 + dv;
  const z1 = z0 + dz;

  // Top face (z = z1)
  if (styles.top) {
    const pTop = [iso(u0, v0, z1), iso(u1, v0, z1), iso(u1, v1, z1), iso(u0, v1, z1)];
    cv.fillPoly(pTop, (x, y) => {
      // Inverse map screen (x,y) on plane z=z1 back to (u,v) for crisp wood/tile textures!
      const dx = (x - OX) * 0.5;
      const dy = y - OY + z1;
      const u = (dy + dx) * 0.5;
      const v = (dy - dx) * 0.5;
      return typeof styles.top === "function" ? styles.top(x, y, u - u0, v - v0, du, dv) : styles.top;
    });
  }

  // Left-front face (u = u1? No: visible front-left face is v = v1, visible front-right face is u = u1)
  // Let's verify: iso(u, v) -> increasing u moves down-right (+2x, +1y). Increasing v moves down-left (-2x, +1y).
  // So front-left face is at v = v1 (from u0 to u1), facing down-left!
  // And front-right face is at u = u1 (from v0 to v1), facing down-right!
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

  // Selective colored outline & crisp edge highlights
  if (styles.outline) {
    const o = styles.outline;
    const p001 = iso(u0, v0, z1), p101 = iso(u1, v0, z1), p111 = iso(u1, v1, z1), p011 = iso(u0, v1, z1);
    const p100 = iso(u1, v0, z0), p110 = iso(u1, v1, z0), p010 = iso(u0, v1, z0);
    cv.line(...p001, ...p101, o);
    cv.line(...p001, ...p011, o);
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
    const p001 = iso(u0, v0, z1), p101 = iso(u1, v0, z1), p111 = iso(u1, v1, z1), p011 = iso(u0, v1, z1);
    cv.line(p011[0] + 1, p011[1], p111[0] - 1, p111[1], h);
    cv.line(p101[0] - 1, p101[1], p111[0] + 1, p111[1], h);
    cv.set(p111[0], p111[1], h);
    // Avoid unused warning
    void p001;
  }
}

function ditherPick(x, y, t, lowColor, highColor) {
  const b = (BAYER4[y & 3][x & 3] + 0.5) / 16;
  return t > b ? highColor : lowColor;
}

// ============================================================================
// 1. BAKE CABIN SHELL + BUILT-IN FURNITURE (Hi-Bit Unpacking Cutaway of Ducato 2015)
// ============================================================================
function bakeCabin() {
  const cv = new PixelCanvas(CABIN_W, CABIN_H);
  const U = 76; // Length of Ducato living space
  const V = 48; // Width of Ducato living space
  const WALL_H = 68;
  const WALL_T = 3;
  const FLOOR_T = 7;

  // --- Exterior hull base (under-floor cutaway thickness) ---
  drawIsoBox(cv, -WALL_T, -WALL_T, -FLOOR_T, U + WALL_T, V + WALL_T, FLOOR_T, {
    top: C.oak0,
    left: (x, y, u, z) => (z < 2 ? C.selSlate : z < 4 ? C.metal0 : C.metal1),
    right: (x, y, v, z) => (z < 2 ? C.selInk : z < 4 ? C.selSlate : C.metal0),
    outline: C.selInk
  });

  // --- Oak plank floor with realistic grain, staggered plank seams & wall AO ---
  drawIsoBox(cv, 0, 0, 0, U, V, 0, {
    top: (x, y, u, v) => {
      // Ambient occlusion along the two back walls (u=0 and v=0)
      if (u < 1.8 || v < 1.8) return C.oak0;
      const plankIdx = Math.floor(v / 5);
      const inPlankV = v - plankIdx * 5;
      const jointShift = (plankIdx * 17) % 24;
      const inPlankU = (u + jointShift) % 24;
      // Plank seams
      if (inPlankV < 0.55 || inPlankU < 0.6) return C.oak0;
      // Subtle bevel highlight right after seam
      if (inPlankV < 1.15) return plankIdx % 2 === 0 ? C.oak3 : C.oak4;
      // Wood grain along U
      const grain = Math.sin(u * 0.28 + plankIdx * 3.1) * 0.5 + hash2(Math.floor(u * 0.4), plankIdx * 7 + Math.floor(inPlankV));
      const baseTone = (plankIdx % 3 === 0) ? 0.12 : (plankIdx % 3 === 1 ? 0 : -0.1);
      const val = grain * 0.55 + baseTone;
      // Soft corner AO
      const ao = (u < 5 || v < 5) ? -0.18 : 0;
      const f = val + ao;
      if (f > 0.68) return C.oak4;
      if (f > 0.35) return C.oak3;
      if (f > 0.08) return C.oak2;
      return C.oak1;
    }
  });

  // --- Cozy woven striped rug in the walkway center ---
  drawIsoBox(cv, 22, 16, 0, 26, 16, 1, {
    top: (x, y, u, v, du, dv) => {
      // Fringe on ends
      if (u < 1.2 || u > du - 1.2) return ((Math.floor(v) % 2) === 0) ? C.cream3 : C.oak2;
      // Border
      if (v < 1.3 || v > dv - 1.3 || u < 2.4 || u > du - 2.4) return C.terra1;
      // Woven stripe pattern
      const stripe = Math.floor(u) % 6;
      const weave = ((Math.floor(u) + Math.floor(v)) & 1) === 0;
      if (stripe === 0 || stripe === 1) return weave ? C.terra3 : C.terra2;
      if (stripe === 3) return weave ? C.amber3 : C.wood4;
      return weave ? C.cream3 : C.cream2;
    },
    left: C.terra0,
    right: C.terra0
  });

  // --- Back-right wall (v = 0, u = 0..U) — Kitchen & Panoramic Window Wall ---
  // Slatted freijo wood panels + matte cream upper trim + crisp panoramic window cutout!
  const WIN_U0 = 16, WIN_U1 = 54, WIN_Z0 = 28, WIN_Z1 = 56;
  drawIsoBox(cv, -WALL_T, -WALL_T, 0, U + WALL_T, WALL_T, WALL_H, {
    top: (x, y, u, v) => (v < 1 ? C.cream3 : C.wood4),
    left: (x, y, u, z) => {
      const relU = u - WALL_T;
      // Window opening (leave transparent for live parallax Ilhabela view!)
      if (relU >= WIN_U0 && relU <= WIN_U1 && z >= WIN_Z0 && z <= WIN_Z1) return null;
      // Outer shell edge at left end
      if (relU < 0) return C.metal2;
      // Baseboard trim
      if (z < 3) return C.wood0;
      // Horizontal Freijo slatted wood panels (signature of Guilherme's Ducato 2015!)
      if (z > 58) {
        const slat = Math.floor(z) % 4;
        if (slat === 0) return C.wood1;
        return slat === 3 ? C.wood5 : C.wood4;
      }
      // Matte cream MDF upper wall with gentle vertical tongue-and-groove joints
      const panel = Math.floor(relU) % 8;
      if (panel === 0) return C.cream2;
      if (z < 24) return C.cream2; // subtle shade behind counter
      const n = hash2(Math.floor(relU), Math.floor(z * 0.5));
      return n > 0.7 ? C.cream4 : C.cream3;
    },
    right: (x, y, v, z) => (z % 4 === 0 ? C.metal1 : C.metal2),
    outline: C.selWood
  });

  // Clear exact window opening to transparent alpha so live window scene shines through cleanly
  const winPoly = [
    iso(WIN_U0, 0, WIN_Z1),
    iso(WIN_U1, 0, WIN_Z1),
    iso(WIN_U1, 0, WIN_Z0),
    iso(WIN_U0, 0, WIN_Z0)
  ];
  // Clear pixels inside window polygon
  {
    let minY = CABIN_H, maxY = 0;
    for (const [, y] of winPoly) {
      if (y < minY) minY = Math.floor(y);
      if (y > maxY) maxY = Math.ceil(y);
    }
    for (let y = minY; y <= maxY; y++) {
      const nodes = [];
      for (let i = 0, j = winPoly.length - 1; i < winPoly.length; j = i++) {
        const [xi, yi] = winPoly[i];
        const [xj, yj] = winPoly[j];
        if ((yi <= y && yj > y) || (yj <= y && yi > y)) {
          nodes.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
        }
      }
      nodes.sort((a, b) => a - b);
      for (let k = 0; k < nodes.length; k += 2) {
        if (k + 1 >= nodes.length) break;
        for (let x = Math.ceil(nodes[k]); x <= Math.floor(nodes[k + 1]); x++) {
          cv.clear(x, y);
        }
      }
    }
  }

  // Crisp beveled window frame + wooden sill + cozy folded linen curtains on window sides
  const wf0 = iso(WIN_U0, 0, WIN_Z1);
  const wf1 = iso(WIN_U1, 0, WIN_Z1);
  const wf2 = iso(WIN_U1, 0, WIN_Z0);
  const wf3 = iso(WIN_U0, 0, WIN_Z0);
  // Outer metal frame
  cv.line(...wf0, ...wf1, C.selSlate);
  cv.line(...wf1, ...wf2, C.selSlate);
  cv.line(...wf2, ...wf3, C.wood1);
  cv.line(...wf3, ...wf0, C.selSlate);
  // Inner recessed window jamb (gives real wall depth!)
  cv.line(wf0[0], wf0[1] + 1, wf1[0], wf1[1] + 1, C.metal1);
  cv.line(wf0[0] + 1, wf0[1] + 1, wf3[0] + 1, wf3[1] - 1, C.metal2);
  // Wooden window sill
  drawIsoBox(cv, WIN_U0 - 1, 0, WIN_Z0 - 2, (WIN_U1 - WIN_U0) + 2, 2, 2, {
    top: (x, y, u) => (Math.floor(u) % 5 === 0 ? C.wood5 : C.wood4),
    left: C.wood2,
    right: C.wood1,
    outline: C.selWood,
    highlight: C.wood6
  });
  // Center window mullion bar (subtle)
  const midU = Math.floor((WIN_U0 + WIN_U1) * 0.5);
  cv.line(...iso(midU, 0, WIN_Z1 - 1), ...iso(midU, 0, WIN_Z0 + 1), C.metal0);
  cv.line(iso(midU, 0, WIN_Z1 - 1)[0] + 1, iso(midU, 0, WIN_Z1 - 1)[1], iso(midU, 0, WIN_Z0 + 1)[0] + 1, iso(midU, 0, WIN_Z0 + 1)[1], C.metal3);

  // Cozy linen curtains pulled back on left & right of window
  for (const cu of [WIN_U0, WIN_U1 - 4]) {
    drawIsoBox(cv, cu, 0, WIN_Z0 + 1, 4, 1, WIN_Z1 - WIN_Z0 - 2, {
      left: (x, y, u, z) => {
        const fold = Math.sin(u * 2.1 + z * 0.08);
        if (Math.abs(z - 10) < 1.5) return C.terra2; // tie-back strap!
        return fold > 0.2 ? C.cream4 : fold > -0.3 ? C.cream3 : C.cream1;
      },
      outline: C.selWarmPlum
    });
  }

  // --- Back-left wall (u = 0, v = 0..V) — Bed Headboard & Compact Fridge Wall ---
  drawIsoBox(cv, -WALL_T, 0, 0, WALL_T, V, WALL_H, {
    top: (x, y, u) => (u < 1 ? C.cream2 : C.wood3),
    right: (x, y, v, z) => {
      if (z < 3) return C.wood0;
      // Vertical Freijo wood slats on back wall (signature cozy camper detail)
      const slat = Math.floor(v) % 3;
      if (z > 54) {
        return slat === 0 ? C.wood1 : C.wood3;
      }
      if (v > 26 && v < 44 && z > 18 && z < 52) {
        // Framed accent paneling above bed
        if (slat === 0) return C.wood1;
        return hash2(Math.floor(v), Math.floor(z * 0.3)) > 0.65 ? C.wood4 : C.wood3;
      }
      return slat === 0 ? C.cream1 : C.cream2;
    },
    left: (x, y, u, z) => (z % 4 === 0 ? C.metal0 : C.metal1),
    outline: C.selWood
  });

  // --- COMPACT FRIDGE WITH COLORFUL FRIDGE MAGNETS (tucked near back-left corner, u=0..12, v=1..14) ---
  drawIsoBox(cv, 1, 2, 0, 12, 13, 38, {
    top: (x, y, u, v) => (u < 1 || v < 1 ? C.cream3 : C.cream4),
    left: (x, y, u, z) => {
      if (z === 24) return C.cream0; // freezer seam
      return u < 1 ? C.cream2 : C.cream3;
    },
    right: (x, y, v, z) => {
      if (z === 24) return C.metal1; // freezer door gap
      if (v > 9.5 && v < 11.2 && ((z > 27 && z < 34) || (z > 13 && z < 21))) return C.metal3; // brushed handles
      // Tiny colorful travel magnets already hinting at São Sebastião / Ilhabela!
      if (v >= 3 && v <= 5 && z >= 28 && z <= 31) return C.terra3;
      if (v >= 6 && v <= 8 && z >= 29 && z <= 32) return C.sky3;
      if (v >= 4 && v <= 6 && z >= 16 && z <= 19) return C.moss4;
      if (v >= 7 && v <= 8 && z >= 14 && z <= 16) return C.amber3;
      return v < 1.2 ? C.cream2 : C.cream1;
    },
    outline: C.selSlate,
    highlight: C.cream5
  });

  // --- KITCHEN COUNTER + SINK + 2-BURNER STOVE (along v = 0..16, u = 14..60, z = 0..22) ---
  // Contact shadow on floor under kitchen counter
  drawIsoBox(cv, 14, 15, 0, 48, 2, 0, { top: C.oak0 });

  // Matte white cabinet body with 3 doors + handles
  drawIsoBox(cv, 14, 1, 0, 47, 15, 20, {
    top: C.cream3,
    left: (x, y, u, z) => {
      if (z < 2) return C.selWood; // recessed toe-kick
      // 3 cabinet doors
      const doorW = 15.5;
      const inDoor = u % doorW;
      if (inDoor < 0.8 || inDoor > doorW - 0.8 || z < 3.2 || z > 18.5) return C.cream1;
      // Recessed shaker bevel
      if (inDoor < 1.8 || inDoor > doorW - 1.8 || z < 4.4 || z > 17.3) return C.cream2;
      // Small inox handle near top of each door
      if (inDoor > 6 && inDoor < 10 && z >= 15 && z <= 16) return C.metal2;
      return C.cream4;
    },
    right: (x, y, v, z) => (z < 2 ? C.selWood : C.cream1),
    outline: C.selWood
  });

  // Thick butcher-block Freijo wood countertop (z = 20..23)
  drawIsoBox(cv, 13, 1, 20, 49, 16, 3, {
    top: (x, y, u, v) => {
      const strip = Math.floor(v / 2.5);
      const grain = hash2(Math.floor(u * 0.5), strip * 5);
      if (v < 0.7 || u < 0.7) return C.wood2;
      if (v > 15.1 || u > 48.1) return C.wood6; // front crisp edge bevel!
      if (grain > 0.72) return C.wood5;
      if (grain > 0.35) return C.wood4;
      return C.wood3;
    },
    left: (x, y, u, z) => (z === 2 ? C.wood5 : z === 1 ? C.wood3 : C.wood1),
    right: (x, y, v, z) => (z === 2 ? C.wood4 : C.wood2),
    outline: C.selWood,
    highlight: C.wood6
  });

  // --- Brushed Inox Sink (u = 43..57, v = 3..13, z = 23) ---
  drawIsoBox(cv, 43, 3, 23, 14, 10, 0, {
    top: (x, y, u, v, du, dv) => {
      if (u < 1.2 || u > du - 1.2 || v < 1.2 || v > dv - 1.2) return C.metal4; // metallic rim
      if (u < 2.2 || v < 2.2) return C.metal1; // recessed shadow inner wall
      if (Math.hypot(u - 7, v - 5) < 1.3) return C.selSlate; // drain
      return ((Math.floor(u + v) & 1) === 0) ? C.metal3 : C.metal2;
    }
  });
  // Curved gooseneck faucet above sink
  const fBase = iso(50, 2, 23);
  cv.line(fBase[0], fBase[1], fBase[0], fBase[1] - 9, C.metal3);
  cv.line(fBase[0] + 1, fBase[1], fBase[0] + 1, fBase[1] - 9, C.metal5);
  cv.line(fBase[0], fBase[1] - 10, fBase[0] - 4, fBase[1] - 8, C.metal4);
  cv.line(fBase[0] - 4, fBase[1] - 8, fBase[0] - 4, fBase[1] - 5, C.metal3);
  cv.set(fBase[0] - 5, fBase[1] - 9, C.metal5);

  // --- 2-Burner Cooktop Stove (u = 18..34, v = 3..14, z = 23..24) ---
  drawIsoBox(cv, 18, 3, 23, 16, 11, 1, {
    top: (x, y, u, v, du, dv) => {
      if (u < 0.9 || u > du - 0.9 || v < 0.9 || v > dv - 0.9) return C.metal3; // chrome bezel
      // Left burner (u=5, v=5.5) & Right burner (u=11.5, v=5.5)
      const d1 = Math.hypot(u - 4.8, v - 5.5);
      const d2 = Math.hypot(u - 11.2, v - 5.5);
      if (d1 < 1.2 || d2 < 1.2) return C.metal2; // brass/steel burner cap
      if ((d1 >= 2.2 && d1 <= 3.1) || (d2 >= 2.2 && d2 <= 3.1)) return C.selSlate; // cast iron grate ring
      // Cross grate bars
      if ((Math.abs(u - 4.8) < 0.6 && d1 < 3.4) || (Math.abs(v - 5.5) < 0.6 && d1 < 3.4)) return C.metal0;
      if ((Math.abs(u - 11.2) < 0.6 && d2 < 3.4) || (Math.abs(v - 5.5) < 0.6 && d2 < 3.4)) return C.metal0;
      // Front control knobs
      if (v > 9.3 && (Math.abs(u - 4.8) < 0.9 || Math.abs(u - 11.2) < 0.9)) return C.metal4;
      return C.metal1; // tempered dark glass surface
    },
    left: C.selSlate,
    right: C.selInk
  });

  // --- UPPER FLOATING SHELF on clear wall to the right of panoramic window (u = 56..73, v = 0..7, z = 44..46) ---
  // Subtle wall shadow right beneath shelf
  drawIsoBox(cv, 56, 0, 42, 17, 1, 2, { left: C.cream1 });
  // Metal brackets
  for (const bu of [59, 70]) {
    const b0 = iso(bu, 1, 44);
    const b1 = iso(bu, 5, 44);
    const b2 = iso(bu, 1, 40);
    cv.line(...b0, ...b2, C.metal1);
    cv.line(...b1, ...b2, C.metal2);
  }
  drawIsoBox(cv, 56, 0, 44, 17, 7, 2, {
    top: (x, y, u, v) => (v > 6.1 ? C.wood6 : hash2(Math.floor(u), Math.floor(v)) > 0.55 ? C.wood5 : C.wood4),
    left: (x, y, u, z) => (z === 1 ? C.wood3 : C.wood1),
    right: C.wood1,
    outline: C.selWood,
    highlight: C.wood6
  });

  // --- COZY BED / LOUNGE BENCH (along back-left u = 1..20, v = 18..46, z = 0..17) ---
  // Wooden bed base frame
  drawIsoBox(cv, 1, 18, 0, 19, 28, 10, {
    top: C.wood2,
    left: (x, y, u, z) => (z < 2 ? C.wood0 : Math.floor(u) % 6 === 0 ? C.wood1 : C.wood3),
    right: (x, y, v, z) => {
      if (z < 2) return C.wood0;
      // Storage drawer front under bed!
      if (v > 4 && v < 24 && z > 3 && z < 8) {
        if (Math.abs(v - 14) < 2 && z === 6) return C.metal3; // drawer handle
        return C.wood2;
      }
      return C.wood1;
    },
    outline: C.selWood
  });

  // Plush mattress with folded cream linen sheet + terracotta woven throw blanket!
  drawIsoBox(cv, 1, 18, 10, 19, 28, 7, {
    top: (x, y, u, v, du, dv) => {
      // Terracotta woven throw blanket draped over foot of bed (v = 14..27)
      if (v > 14.5) {
        const fold = Math.sin(u * 0.45 + v * 0.35);
        const weave = ((Math.floor(u) + Math.floor(v)) & 1) === 0;
        if (v < 15.6) return C.terra1; // soft fold edge
        if (v > 26.5) return weave ? C.terra5 : C.terra2; // trim
        if (fold > 0.35) return weave ? C.terra4 : C.terra3;
        if (fold < -0.35) return weave ? C.terra2 : C.terra1;
        return weave ? C.terra3 : C.terra2;
      }
      // Cream sheet with subtle organic wrinkles
      const crease = Math.sin(u * 0.35 - v * 0.25);
      if (u < 1.5 || v < 1.5) return C.cream2;
      return crease > 0.4 ? C.cream5 : crease < -0.4 ? C.cream3 : C.cream4;
    },
    left: (x, y, u, z) => (z > 4 ? C.terra3 : z > 2 ? C.terra2 : C.terra1), // blanket draped over foot edge
    right: (x, y, v, z) => {
      if (v > 14.5) return z > 4 ? C.terra2 : C.terra1;
      return z > 4 ? C.cream3 : C.cream2;
    },
    outline: C.selWarmPlum,
    highlight: C.cream5
  });

  // Two plump pillows leaning against headboard (u = 2..8, v = 20..30 and v = 31..41)
  for (const [pv, pMain, pLit, pShd] of [
    [20, C.cream4, C.cream5, C.cream2],
    [32, C.terra4, C.terra5, C.terra2]
  ]) {
    drawIsoBox(cv, 2, pv, 17, 6, 10, 5, {
      top: (x, y, u, v) => {
        const d = Math.hypot((u - 3) / 3.2, (v - 5) / 5.2);
        return d < 0.55 ? pLit : d < 0.85 ? pMain : pShd;
      },
      left: pShd,
      right: pMain,
      outline: C.selWarmPlum
    });
  }

  // Small upholstered stool placed cleanly to the left of the dining table (drawn BEFORE table for crisp iso depth!)
  drawIsoBox(cv, 42, 34, 0, 7, 7, 10, {
    top: (x, y, u, v) => (Math.hypot(u - 3.5, v - 3.5) < 2.2 ? C.moss4 : C.moss3),
    left: (x, y, u, z) => (z > 6 ? C.moss2 : (u < 1.5 || u > 5.5 ? C.wood2 : null)),
    right: (x, y, v, z) => (z > 6 ? C.moss1 : (v < 1.5 || v > 5.5 ? C.wood1 : null)),
    outline: C.selWood
  });

  // --- DINING / WORK TABLE (front-right cozy corner u = 52..72, v = 26..44, z = 0..19) ---
  // Soft contact shadow on floor under table
  drawIsoBox(cv, 54, 28, 0, 16, 14, 0, { top: C.oak0 });
  // Central sturdy dark metal pedestal leg
  drawIsoBox(cv, 60, 34, 0, 4, 4, 17, {
    top: C.metal2,
    left: C.metal1,
    right: C.metal0,
    outline: C.selSlate
  });
  // Base plate
  drawIsoBox(cv, 58, 32, 0, 8, 8, 1, { top: C.metal1, left: C.metal0, right: C.selSlate, outline: C.selInk });
  // Thick Freijo tabletop with rich wood grain & crisp highlight
  drawIsoBox(cv, 52, 26, 17, 20, 18, 3, {
    top: (x, y, u, v, du, dv) => {
      const plank = Math.floor(v / 3.6);
      const inP = v - plank * 3.6;
      if (inP < 0.45) return C.wood2;
      if (u > du - 1.0 || v > dv - 1.0) return C.wood6;
      const grain = hash2(Math.floor(u * 0.6), plank * 11);
      return grain > 0.68 ? C.wood5 : grain > 0.3 ? C.wood4 : C.wood3;
    },
    left: (x, y, u, z) => (z === 2 ? C.wood5 : z === 1 ? C.wood3 : C.wood1),
    right: (x, y, v, z) => (z === 2 ? C.wood4 : C.wood2),
    outline: C.selWood,
    highlight: C.wood6
  });

  // --- Small potted trailing plant permanently sitting on the far left window sill edge for life! ---
  const potU = 56, potV = 2, potZ = 23;
  drawIsoBox(cv, potU, potV, potZ, 4, 4, 5, {
    top: C.wood0,
    left: C.terra3,
    right: C.terra2,
    outline: C.selWood
  });
  const pTop = iso(potU + 2, potV + 2, potZ + 7);
  cv.fillEllipse(pTop[0], pTop[1], 5, 4, (x, y, nx, ny) => {
    if (ny < -0.2) return C.moss4;
    return nx < 0 ? C.moss3 : C.moss2;
  });
  cv.set(pTop[0] - 2, pTop[1] - 2, C.moss5);
  cv.set(pTop[0] + 1, pTop[1] - 3, C.moss5);

  // --- Ceiling fairy LED string wire along upper back walls (off state baked on shell) ---
  const wirePoints = [
    iso(4, 1, 64), iso(14, 1, 61), iso(26, 1, 63), iso(38, 1, 60),
    iso(50, 1, 63), iso(62, 1, 60), iso(72, 1, 64)
  ];
  for (let i = 0; i < wirePoints.length - 1; i++) {
    cv.line(...wirePoints[i], ...wirePoints[i + 1], C.selWarmPlum);
  }
  for (const [bx, by] of wirePoints) {
    cv.fillRect(bx - 1, by + 1, 2, 2, C.cream3);
  }

  cv.savePng("cabin_shell.png");
  return { wirePoints, winPoly };
}

// ============================================================================
// 2. BAKE LIVE LED GLOW OVERLAY (warm 3000K fairy lights + under-cabinet glow)
// ============================================================================
function bakeLedOverlay(wirePoints) {
  const cv = new PixelCanvas(CABIN_W, CABIN_H);

  // Fairy light bulbs with crisp pixel-dithered amber halos
  for (const [bx, by] of wirePoints) {
    cv.fillEllipse(bx, by + 2, 11, 11, (x, y, nx, ny) => {
      const d = Math.hypot(nx, ny);
      if (d < 0.22) return C.amber5;
      if (d < 0.45) return ditherPick(x, y, 1 - (d - 0.22) / 0.23, C.amber3, C.amber4);
      if (d < 0.78) return ditherPick(x, y, 1 - (d - 0.45) / 0.33, null, C.amber2);
      return ditherPick(x, y, 0.25 * (1 - d), null, C.amber1);
    });
    cv.fillRect(bx - 1, by + 1, 2, 2, C.amber5);
  }

  // Warm under-shelf light pool over stove/countertop
  const pool = iso(28, 8, 23);
  cv.fillEllipse(pool[0], pool[1], 32, 16, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d > 1) return null;
    return ditherPick(x, y, (1 - d) * 0.45, null, d < 0.45 ? C.amber3 : C.amber2);
  });

  cv.savePng("cabin_led_glow.png");
}

// ============================================================================
// 3. BAKE GOLDEN HOUR SUNBEAM OVERLAY (oblique sunlight through window onto oak floor)
// ============================================================================
function bakeSunbeamOverlay() {
  const cv = new PixelCanvas(CABIN_W, CABIN_H);
  // Crisp golden-hour sunlight streaming obliquely through the panoramic window across floor, rug & box!
  const beamPoly = [
    iso(16, 0, 52),
    iso(53, 0, 52),
    iso(60, 38, 0),
    iso(18, 38, 0)
  ];
  cv.fillPoly(beamPoly, (x, y) => {
    // Only illuminate interior region (below window sill / across counter & oak floor)
    const t = Math.max(0, Math.min(1, 1 - (y - 68) / 145));
    const strength = 0.22 + t * 0.45;
    return ditherPick(x, y, strength, null, t > 0.48 ? C.amber4 : C.amber3);
  });
  cv.savePng("cabin_sunbeam.png");
}

function bakeStormRefugeOverlay() {
  const cv = new PixelCanvas(CABIN_W, CABIN_H);
  // Pure pixel-art Bayer-dithered warm sanctuary glow inside the van during Storm Day (ZERO smooth vectors!)
  const center = iso(38, 22, 16);
  cv.fillEllipse(center[0], center[1], 92, 54, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d > 1) return null;
    const strength = (1 - d) * 0.42;
    return ditherPick(x, y, strength, null, d < 0.45 ? C.amber3 : C.amber2);
  });
  cv.savePng("cabin_storm_refuge.png");
}

// ============================================================================
// 4. BAKE PANORAMIC WINDOW BACKDROPS (São Sebastião ↔ Ilhabela coast in 3 atmospheres)
// ============================================================================
function bakeWindowScenes() {
  const W = 128;
  const H = 80;

  for (const mode of ["sunset", "night", "storm"]) {
    const cv = new PixelCanvas(W, H);

    // 1. Sky gradient with crisp Bayer 4x4 pixel dithering
    for (let y = 0; y < 44; y++) {
      const t = y / 43;
      for (let x = 0; x < W; x++) {
        let col;
        if (mode === "sunset") {
          if (t < 0.35) col = ditherPick(x, y, t / 0.35, C.sky2, C.sky3);
          else if (t < 0.65) col = ditherPick(x, y, (t - 0.35) / 0.3, C.terra3, C.amber2);
          else col = ditherPick(x, y, (t - 0.65) / 0.35, C.amber3, C.amber4);
        } else if (mode === "night") {
          if (t < 0.55) col = ditherPick(x, y, t / 0.55, C.sky0, C.sky1);
          else col = ditherPick(x, y, (t - 0.55) / 0.45, C.sky1, C.sky2);
        } else {
          // Storm sky: deep slate blue & cool brooding clouds
          const cloud = Math.sin(x * 0.08 + y * 0.14) * 0.5 + 0.5;
          col = ditherPick(x, y, t * 0.6 + cloud * 0.35, C.sky0, C.sky2);
        }
        cv.set(x, y, col);
      }
    }

    // 2. Sun / Moon / Stars / Storm clouds
    if (mode === "sunset") {
      // Glowing low sun poised just above the Ilhabela mountain saddle
      cv.fillEllipse(68, 27, 9, 9, (x, y, nx, ny) => {
        const d = Math.hypot(nx, ny);
        return d < 0.6 ? C.amber5 : C.amber4;
      });
      // Soft layered horizon clouds
      cv.fillEllipse(30, 16, 16, 3, (x, y, nx, ny) => (ny < 0 ? C.amber4 : C.terra3));
      cv.fillEllipse(40, 18, 12, 2.5, (x, y, nx, ny) => (ny < 0 ? C.amber3 : C.terra2));
      cv.fillEllipse(102, 13, 15, 3, (x, y, nx, ny) => (ny < 0 ? C.amber4 : C.terra3));
    } else if (mode === "night") {
      // Crisp twinkling stars & crescent moon
      const stars = [[14,8],[29,14],[47,9],[62,18],[76,7],[95,12],[112,16],[38,23],[85,20],[118,8],[22,26]];
      for (const [sx, sy] of stars) cv.set(sx, sy, (sx + sy) % 2 === 0 ? C.amber5 : C.sky5);
      cv.fillEllipse(92, 16, 6, 6, C.amber5);
      cv.fillEllipse(95, 14, 5, 5, C.sky0);
    } else {
      // Layered heavy rain clouds
      cv.fillEllipse(28, 12, 26, 8, (x, y, nx, ny) => (ny > 0.2 ? C.selSlate : C.sky1));
      cv.fillEllipse(76, 15, 32, 9, (x, y, nx, ny) => (ny > 0.2 ? C.sky0 : C.sky2));
      cv.fillEllipse(112, 11, 22, 7, (x, y, nx, ny) => (ny > 0.2 ? C.selSlate : C.sky1));
    }

    // 3. Ilhabela mountain silhouette (Pico de São Sebastião / Morro do Baepi in layered depth)
    for (let x = 0; x < W; x++) {
      // Far mountain ridge
      const farH = 38 - Math.round(
        13 * Math.exp(-Math.pow((x - 42) / 26, 2)) +
        17 * Math.exp(-Math.pow((x - 96) / 30, 2)) +
        5 * Math.sin(x * 0.11)
      );
      const farCol = mode === "sunset" ? C.selWarmPlum : mode === "night" ? C.sky1 : C.sky1;
      for (let y = farH; y < 48; y++) cv.set(x, y, farCol);

      // Mid Atlantic forest slopes of Ilhabela
      const midH = 44 - Math.round(
        10 * Math.exp(-Math.pow((x - 24) / 20, 2)) +
        12 * Math.exp(-Math.pow((x - 66) / 24, 2)) +
        8 * Math.exp(-Math.pow((x - 110) / 18, 2))
      );
      const midCol = mode === "sunset" ? C.moss1 : mode === "night" ? C.moss0 : C.moss0;
      const midHi = mode === "sunset" ? C.moss2 : C.moss1;
      for (let y = midH; y < 49; y++) {
        cv.set(x, y, y < midH + 2 && x % 3 !== 0 ? midHi : midCol);
      }

      // Coastal village warm tiny lights at Ilhabela base at night/storm!
      if (mode !== "sunset" && x > 14 && x < 116 && hash2(x, 47) > 0.86) {
        cv.set(x, 47, C.amber4);
      }
    }

    // 4. São Sebastião Channel Water (y = 48..79) with organic horizontal ripples
    for (let y = 48; y < H; y++) {
      const wt = (y - 48) / (H - 48);
      const shimmerSpan = 5 + Math.sin(y * 0.9) * 3 + wt * 8;
      for (let x = 0; x < W; x++) {
        let col;
        if (mode === "sunset") {
          const isRippleRow = (y % 2 === 0);
          const sunRefl = isRippleRow && Math.abs(x - 68) < shimmerSpan && hash2(Math.floor(x / 3), y) > 0.35;
          col = sunRefl ? (wt < 0.38 ? C.amber5 : C.amber3) : ditherPick(x, y, wt, C.sky2, C.sky1);
        } else if (mode === "night") {
          const isRippleRow = (y % 2 === 0);
          const moonRefl = isRippleRow && Math.abs(x - 92) < (shimmerSpan * 0.6) && hash2(Math.floor(x / 2), y) > 0.45;
          col = moonRefl ? C.amber4 : ditherPick(x, y, wt, C.sky1, C.sky0);
        } else {
          const wave = (y % 3 === 0) && hash2(Math.floor(x / 4), y) > 0.78;
          col = wave ? C.sky3 : ditherPick(x, y, wt, C.sky1, C.selSlate);
        }
        cv.set(x, y, col);
      }
    }

    // 5. Little São Sebastião ↔ Ilhabela ferry silhouette crossing the channel!
    const fx = 46, fy = 55;
    cv.fillRect(fx, fy + 2, 13, 2, C.cream2);
    cv.fillRect(fx + 2, fy, 8, 2, mode === "night" ? C.cream1 : C.cream4);
    cv.set(fx + 3, fy + 1, C.amber4);
    cv.set(fx + 7, fy + 1, C.amber4);
    cv.line(fx - 3, fy + 4, fx + 14, fy + 4, mode === "sunset" ? C.amber3 : C.sky4); // wake

    cv.savePng(`window_coast_${mode}.png`);
  }
}

// ============================================================================
// 5. BAKE CARDBOARD UNPACKING BOX (Closed & Open, 48x44 px, 2:1 Iso)
// ============================================================================
function bakeCardboardBox() {
  for (const open of [false, true]) {
    const cv = new PixelCanvas(48, 44);
    const bx = 24, by = 14;
    const bIso = (u, v, z) => [bx + (u - v) * 2, by + (u + v) - z];

    // Helper box on local canvas
    const drawLocalFace = (pts, fn) => cv.fillPoly(pts, fn);

    const du = 9, dv = 9, dz = 13;
    // Left face (front-left)
    drawLocalFace([bIso(0, dv, dz), bIso(du, dv, dz), bIso(du, dv, 0), bIso(0, dv, 0)], (x, y) => {
      // Shipping label on left face
      if (x >= 12 && x <= 19 && y >= 22 && y <= 26) {
        return y === 23 && x % 2 === 0 ? C.selWood : C.cream4;
      }
      return hash2(x, y) > 0.78 ? C.box3 : C.box2;
    });

    // Right face (front-right, slightly cooler shadow)
    drawLocalFace([bIso(du, 0, dz), bIso(du, dv, dz), bIso(du, dv, 0), bIso(du, 0, 0)], (x, y) => {
      return hash2(x, y) > 0.8 ? C.box2 : C.box1;
    });

    if (!open) {
      // Closed top flaps + packing tape down the center seam
      drawLocalFace([bIso(0, 0, dz), bIso(du, 0, dz), bIso(du, dv, dz), bIso(0, dv, dz)], (x, y) => {
        const dx = (x - bx) * 0.5;
        const dy = y - by + dz;
        const u = (dy + dx) * 0.5;
        const v = (dy - dx) * 0.5;
        if (Math.abs(v - dv * 0.5) < 1.1) return C.cream2; // packing tape!
        if (Math.abs(v - dv * 0.5) < 1.6) return C.box2;
        return hash2(x, y) > 0.72 ? C.box4 : C.box3;
      });
    } else {
      // Open dark interior
      drawLocalFace([bIso(0, 0, dz), bIso(du, 0, dz), bIso(du, dv, dz), bIso(0, dv, dz)], (x, y) => {
        return (x + y) % 3 === 0 ? C.box0 : C.selWood;
      });
      // Open folded flaps sticking outwards!
      drawLocalFace([bIso(0, 0, dz), bIso(du, 0, dz), bIso(du, -4, dz + 3), bIso(0, -4, dz + 3)], C.box4);
      drawLocalFace([bIso(0, dv, dz), bIso(du, dv, dz), bIso(du, dv + 4, dz - 1), bIso(0, dv + 4, dz - 1)], C.box3);
      drawLocalFace([bIso(0, 0, dz), bIso(0, dv, dz), bIso(-3, dv, dz + 2), bIso(-3, 0, dz + 2)], C.box3);
      drawLocalFace([bIso(du, 0, dz), bIso(du, dv, dz), bIso(du + 3, dv, dz + 1), bIso(du + 3, 0, dz + 1)], C.box2);
    }

    // Crisp edge highlights & sel-out
    cv.line(...bIso(0, dv, dz), ...bIso(du, dv, dz), C.box4);
    cv.line(...bIso(du, 0, dz), ...bIso(du, dv, dz), C.box4);
    cv.line(...bIso(du, dv, dz), ...bIso(du, dv, 0), C.box3);
    cv.applySelOut(C.selWood);
    cv.savePng(open ? "box_open.png" : "box_closed.png");
  }
}

// ============================================================================
// 6. BAKE 3 HI-BIT UNPACKABLE ITEMS (28x28 to 38x38 px, rich detail, zero #000000!)
// ============================================================================
function bakeItemMoka() {
  // 26x28 px — Proportionally refined faceted Italian Moka Pot with brushed aluminum speculars & brass valve
  const cv = new PixelCanvas(26, 28);
  const cx = 12;

  // Lower octagonal water chamber (y = 16..24)
  for (let y = 16; y <= 24; y++) {
    const t = (y - 16) / 8;
    const halfW = Math.round(3.4 + t * 1.8);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const nx = dx / Math.max(1, halfW);
      let col;
      if (nx < -0.5) col = C.metal1;
      else if (nx < -0.05) col = C.metal4;
      else if (nx < 0.18) col = C.metal5;
      else if (nx < 0.55) col = C.metal3;
      else col = C.metal1;
      if (y === 24) col = C.metal0;
      cv.set(cx + dx, y, col);
    }
  }
  // Tiny brass pressure safety valve
  cv.fillRect(cx + 2, 19, 2, 2, C.amber3);
  cv.set(cx + 2, 19, C.amber5);

  // Narrow waist seam (y = 14..15)
  for (let dx = -3; dx <= 3; dx++) {
    cv.set(cx + dx, 14, C.metal0);
    cv.set(cx + dx, 15, dx < 1 ? C.metal4 : C.metal1);
  }

  // Upper octagonal coffee chamber (y = 7..13)
  for (let y = 7; y <= 13; y++) {
    const t = (13 - y) / 6;
    const halfW = Math.round(3.4 + t * 1.6);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const nx = dx / Math.max(1, halfW);
      let col;
      if (nx < -0.5) col = C.metal2;
      else if (nx < -0.08) col = C.metal4;
      else if (nx < 0.18) col = C.metal5;
      else if (nx < 0.55) col = C.metal3;
      else col = C.metal1;
      if (y === 7) col = C.metal5;
      cv.set(cx + dx, y, col);
    }
  }

  // Pouring spout on left
  cv.fillPoly([[cx - 7, 8], [cx - 4, 7], [cx - 4, 11], [cx - 6, 9]], (x, y) => (y < 9 ? C.metal5 : C.metal3));

  // Beveled pyramid lid (y = 5..6) + bakelite knob (y = 2..4)
  for (let y = 5; y <= 6; y++) {
    const hw = 2 + (y - 4) * 1.6;
    for (let dx = -Math.round(hw); dx <= Math.round(hw); dx++) {
      cv.set(cx + dx, y, dx < 0 ? C.metal4 : C.metal2);
    }
  }
  cv.fillRect(cx - 1, 2, 3, 3, C.selSlate);
  cv.set(cx - 1, 2, C.metal2);

  // Curved bakelite handle on right
  cv.line(cx + 4, 8, cx + 8, 8, C.selSlate);
  cv.line(cx + 8, 8, cx + 9, 12, C.selSlate);
  cv.line(cx + 9, 12, cx + 7, 17, C.selSlate);
  cv.line(cx + 7, 17, cx + 4, 17, C.selSlate);
  cv.line(cx + 5, 9, cx + 7, 9, C.metal1);
  cv.line(cx + 7, 9, cx + 8, 12, C.metal0);

  cv.applySelOut(C.selSlate);
  cv.savePng("item_moka.png");
}

function bakeItemMug() {
  // 24x24 px — Proportionally refined handcrafted ceramic mug with terracotta glazed band & hot coffee
  const cv = new PixelCanvas(24, 24);
  const cx = 10;

  // Mug cylindrical body (y = 8..19)
  for (let y = 8; y <= 19; y++) {
    const hw = y === 19 ? 4 : 5;
    for (let dx = -hw; dx <= hw; dx++) {
      const nx = dx / 5;
      let col;
      if (y >= 13 && y <= 16) {
        if (nx < -0.35) col = C.terra4;
        else if (nx < 0.25) col = C.terra3;
        else col = C.terra1;
      } else if (y >= 17) {
        col = nx < 0 ? C.wood4 : C.wood2;
      } else {
        if (nx < -0.55) col = C.cream3;
        else if (nx < -0.15) col = C.cream5;
        else if (nx < 0.45) col = C.cream4;
        else col = C.cream2;
      }
      cv.set(cx + dx, y, col);
    }
  }

  // Rim ellipse + warm dark coffee inside
  cv.fillEllipse(cx, 8, 5.1, 2.5, (x, y, nx, ny) => {
    const d = Math.hypot(nx, ny);
    if (d > 0.72) return ny > 0 ? C.cream5 : C.cream3;
    if (nx < -0.15 && ny < 0.1) return C.wood2;
    return C.selWood;
  });

  // Ceramic D-handle on right
  cv.line(cx + 5, 10, cx + 8, 10, C.cream4);
  cv.line(cx + 8, 10, cx + 9, 13, C.cream3);
  cv.line(cx + 9, 13, cx + 7, 16, C.cream2);
  cv.line(cx + 7, 16, cx + 5, 16, C.cream2);
  cv.line(cx + 6, 11, cx + 7, 11, C.cream5);

  cv.applySelOut(C.selWood);
  cv.savePng("item_mug.png");
}

function bakeItemPassport() {
  // 32x26 px — Proportionally refined leather Travel Passport Notebook in 2:1 isometric angle
  const cv = new PixelCanvas(32, 26);
  const px = 15, py = 6;
  const pIso = (u, v, z) => [px + (u - v) * 2, py + (u + v) - z];

  const du = 6.5, dv = 5, dz = 3;

  // Stacked cream paper pages
  cv.fillPoly([pIso(0, dv, dz), pIso(du, dv, dz), pIso(du, dv, 0), pIso(0, dv, 0)], (x, y) =>
    y % 2 === 0 ? C.cream4 : C.cream2
  );
  cv.fillPoly([pIso(du, 0, dz), pIso(du, dv, dz), pIso(du, dv, 0), pIso(du, 0, 0)], (x, y) =>
    y % 2 === 0 ? C.cream3 : C.cream1
  );

  // Bottom leather cover lip
  cv.line(...pIso(0, dv, 0), ...pIso(du, dv, 0), C.terra0);
  cv.line(...pIso(du, 0, 0), ...pIso(du, dv, 0), C.terra0);

  // Top terracotta leather cover (z = dz)
  cv.fillPoly([pIso(0, 0, dz), pIso(du, 0, dz), pIso(du, dv, dz), pIso(0, dv, dz)], (x, y) => {
    const dx = (x - px) * 0.5;
    const dy = y - py + dz;
    const u = (dy + dx) * 0.5;
    const v = (dy - dx) * 0.5;
    if (u < 1.2) return C.terra1;
    if (u > 5.0 && u < 5.7) return C.amber3; // elastic band
    const cu = u - 3.2, cvv = v - 2.5;
    if ((Math.abs(cu) < 0.42 && Math.abs(cvv) < 1.25) || (Math.abs(cvv) < 0.42 && Math.abs(cu) < 1.25)) {
      return C.amber4; // gold embossed compass star
    }
    return hash2(x, y) > 0.72 ? C.terra3 : C.terra2;
  });

  // Bookmark ribbon
  const rib = pIso(du - 0.8, dv, 1);
  cv.line(rib[0], rib[1], rib[0] + 1, rib[1] + 3, C.amber2);
  cv.set(rib[0] + 1, rib[1] + 4, C.amber3);

  cv.line(...pIso(0, 0, dz), ...pIso(du, 0, dz), C.terra4);
  cv.line(...pIso(0, 0, dz), ...pIso(0, dv, dz), C.terra4);

  cv.applySelOut(C.selWood);
  cv.savePng("item_passport.png");
}

// ============================================================================
// 7. BAKE SOFT CONTACT SHADOWS (for Multiply layer under items & box)
// ============================================================================
function bakeShadows() {
  // Neutral cool-plum shadow sprites (used with blendMode = 'multiply' in PixiJS)
  const specs = [
    ["shadow_small.png", 20, 12, 8.5, 4.2],
    ["shadow_medium.png", 28, 16, 12, 6.0],
    ["shadow_box.png", 44, 24, 20, 10]
  ];
  for (const [name, w, h, rx, ry] of specs) {
    const cv = new PixelCanvas(w, h);
    cv.fillEllipse(w / 2, h / 2, rx, ry, (x, y, nx, ny) => {
      const d = Math.hypot(nx, ny);
      if (d < 0.65) return C.selPlum;
      return ditherPick(x, y, 1 - (d - 0.65) / 0.35, null, C.cream0);
    });
    cv.savePng(name);
  }
}

// Execute full Phase 0 sprite bake
const { wirePoints } = bakeCabin();
bakeLedOverlay(wirePoints);
bakeSunbeamOverlay();
bakeStormRefugeOverlay();
bakeWindowScenes();
bakeCardboardBox();
bakeItemMoka();
bakeItemMug();
bakeItemPassport();
bakeShadows();

console.log(`[bake-phase0] Baked 15 hi-bit pixel art sprites into ${OUT_DIR}`);
