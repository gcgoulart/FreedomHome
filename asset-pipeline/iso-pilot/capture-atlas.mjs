/**
 * FreedomHome Iso-Pilot v2.2 Regional Atlas Capturer (`zoom_level: "atlas"`)
 * - Captures São Sebastião (Centro + Serra do Mar + Maresias coast) + Canal de São Sebastião + ENTIRE Ilhabela
 *   in ONE seamless 1920x1080 orthographic 35.264° (`heading: 0`) panoramic render sharing the EXACT world matrix!
 * - Real Esri World Imagery (z=12) + Real AWS Terrarium DEM (z=10, 1.85x sculpted mountain relief for Pico do Baepi & Serra!)
 * - Also rasterizes an exact aligned landmass alpha mask (`atlas_land_mask.png`) from `region0-osm.json`
 *   so after `image-generator` paints the illustrated Atlas, the channel & ocean remain 100% controlled
 *   by the live animated procedural pixel-art sea (`water_tile.png` + coastal depth glow)!
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import sharp from "sharp";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(ROOT, "out");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Exact shared world origin!
const ORIGIN_LAT = -23.8069;
const ORIGIN_LON = -45.3989;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
const BASE_MPP = 0.34;
const INV_SQRT6 = 1 / Math.sqrt(6);

const ATLAS_W = 1920;
const ATLAS_H = 1080;
// Covers 36.48 km x 20.52 km -> Maresias (-12.9km) -> São Sebastião Centro & Balsa -> Canal -> ENTIRE Ilhabela (+23.5km)!
const ATLAS_MPP = 19.0;
const ATLAS_CAM_X = 5200; // meters: spans [-13040 .. +23440]
const ATLAS_CAM_Y = 300;  // meters: spans [-9960 .. +10560]

const ATLAS_SPAN_X = ATLAS_W * ATLAS_MPP;
const ATLAS_SPAN_Y = ATLAS_H * ATLAS_MPP;

function lon2tileX(lon, z) {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, z));
}
function lat2tileY(lat, z) {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z)
  );
}
function tileX2lon(x, z) {
  return (x / Math.pow(2, z)) * 360 - 180;
}
function tileY2lat(y, z) {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
function latLonToMeters(lat, lon) {
  return {
    east: (lon - ORIGIN_LON) * M_PER_DEG_LON,
    south: -(lat - ORIGIN_LAT) * M_PER_DEG_LAT
  };
}
function latLonToAtlasPx(lat, lon) {
  const { east, south } = latLonToMeters(lat, lon);
  const camX = (east + south) * Math.SQRT1_2;
  const camY = (east - south) * INV_SQRT6;
  return {
    x: (camX - (ATLAS_CAM_X - ATLAS_SPAN_X * 0.5)) / ATLAS_MPP,
    y: ((ATLAS_CAM_Y + ATLAS_SPAN_Y * 0.5) - camY) / ATLAS_MPP
  };
}

async function fetchBuffer(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: { "User-Agent": "FreedomHome-IsoAtlas/2.2" }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return Buffer.from(await resp.arrayBuffer());
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

async function stitchAtlasSatellite() {
  const z = 12;
  // Geographic box wide enough to cover all 4 corners of the rotated 45° isometric 36.5 x 20.5 km viewport!
  const northLat = -23.62;
  const southLat = -24.06;
  const westLon = -45.66;
  const eastLon = -45.14;

  const xMin = lon2tileX(westLon, z);
  const xMax = lon2tileX(eastLon, z);
  const yMin = lat2tileY(northLat, z);
  const yMax = lat2tileY(southLat, z);
  const cols = xMax - xMin + 1;
  const rows = yMax - yMin + 1;
  console.log(`[atlas v2.2] Fetching Esri World Imagery z=${z} grid ${cols}x${rows} (${cols * rows} tiles)...`);

  const composites = [];
  for (let ty = yMin; ty <= yMax; ty++) {
    for (let tx = xMin; tx <= xMax; tx++) {
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      const buf = await fetchBuffer(url);
      composites.push({
        input: buf,
        left: (tx - xMin) * 256,
        top: (ty - yMin) * 256
      });
    }
  }

  const satPath = path.join(OUT_DIR, "atlas_satellite_patch.png");
  await sharp({
    create: {
      width: cols * 256,
      height: rows * 256,
      channels: 4,
      background: { r: 59, g: 82, b: 125, alpha: 1 }
    }
  })
    .composite(composites)
    .png()
    .toFile(satPath);

  const wLon = tileX2lon(xMin, z);
  const eLon = tileX2lon(xMax + 1, z);
  const nLat = tileY2lat(yMin, z);
  const sLat = tileY2lat(yMax + 1, z);
  const nw = latLonToMeters(nLat, wLon);
  const se = latLonToMeters(sLat, eLon);

  console.log(`[atlas v2.2] Stitched regional satellite (${cols * 256}x${rows * 256})`);
  return {
    satPath,
    geoBounds: { northLat: nLat, southLat: sLat, westLon: wLon, eastLon: eLon },
    boundsM: { minEast: nw.east, maxEast: se.east, minSouth: nw.south, maxSouth: se.south }
  };
}

async function sampleRegionalDem(geoBounds, cols = 128, rows = 128) {
  const z = 10;
  const xMin = lon2tileX(geoBounds.westLon, z);
  const xMax = lon2tileX(geoBounds.eastLon, z);
  const yMin = lat2tileY(geoBounds.northLat, z);
  const yMax = lat2tileY(geoBounds.southLat, z);

  const tileCache = new Map();
  for (let ty = yMin; ty <= yMax; ty++) {
    for (let tx = xMin; tx <= xMax; tx++) {
      const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
      try {
        const buf = await fetchBuffer(url);
        const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        tileCache.set(`${tx},${ty}`, { data, w: info.width, h: info.height });
      } catch {}
    }
  }

  const sampleLatLon = (lat, lon) => {
    const n = Math.pow(2, z);
    const fx = ((lon + 180) / 360) * n;
    const rad = (lat * Math.PI) / 180;
    const fy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
    const tx = Math.floor(fx);
    const ty = Math.floor(fy);
    const tile = tileCache.get(`${tx},${ty}`);
    if (!tile) return 0;
    const px = Math.max(0, Math.min(tile.w - 1, Math.floor((fx - tx) * tile.w)));
    const py = Math.max(0, Math.min(tile.h - 1, Math.floor((fy - ty) * tile.h)));
    const idx = (py * tile.w + px) * 4;
    const elev = tile.data[idx] * 256 + tile.data[idx + 1] + tile.data[idx + 2] / 256 - 32768;
    return Number.isFinite(elev) ? Math.max(0, elev) : 0;
  };

  const values = [];
  let maxE = 0;
  for (let r = 0; r < rows; r++) {
    const lat = geoBounds.northLat + (geoBounds.southLat - geoBounds.northLat) * (r / (rows - 1));
    for (let c = 0; c < cols; c++) {
      const lon = geoBounds.westLon + (geoBounds.eastLon - geoBounds.westLon) * (c / (cols - 1));
      const e = sampleLatLon(lat, lon);
      if (e > maxE) maxE = e;
      values.push(Number(e.toFixed(1)));
    }
  }
  console.log(`[atlas v2.2] Sampled AWS Terrarium DEM z=${z} (maxPeak=${maxE.toFixed(0)}m, Pico de São Sebastião / Baepi!)`);
  return { cols, rows, values };
}

/**
 * Generates an exact aligned SVG -> PNG landmass alpha mask directly from `region0-osm.json`
 * so the painted Atlas cleanly cuts out the São Sebastião Channel & Atlantic Ocean to transparent alpha!
 */
async function buildLandMaskPng() {
  const osmPath = path.resolve(ROOT, "../../app/src/data/region0-osm.json");
  const osm = JSON.parse(fs.readFileSync(osmPath, "utf8"));
  const polys = [];
  for (const lm of osm.landmasses || []) {
    if (!lm.pts || lm.pts.length < 3) continue;
    const ptsStr = lm.pts
      .map(([lat, lon]) => {
        const p = latLonToAtlasPx(lat, lon);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
    polys.push(`<polygon points="${ptsStr}" fill="#ffffff" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" />`);
  }

  const svg = Buffer.from(
    `<svg width="${ATLAS_W}" height="${ATLAS_H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${ATLAS_W}" height="${ATLAS_H}" fill="#000000"/>
      ${polys.join("\n")}
    </svg>`
  );

  // Soft 1.8px coastal anti-alias feather so the illustrated shoreline sits harmoniously on the pixel-art sea!
  const maskPath = path.join(OUT_DIR, "atlas_land_mask.png");
  await sharp(svg).blur(1.2).png().toFile(maskPath);
  console.log(`[atlas v2.2] Built exact OSM landmass alpha mask -> ${maskPath}`);
  return maskPath;
}

async function main() {
  const { geoBounds, boundsM } = await stitchAtlasSatellite();
  const dem = await sampleRegionalDem(geoBounds, 128, 128);
  await buildLandMaskPng();

  const mime = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".png": "image/png",
    ".json": "application/json"
  };
  const srv = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    const filePath =
      urlPath === "/atlas_satellite_patch.png"
        ? path.join(OUT_DIR, "atlas_satellite_patch.png")
        : path.join(ROOT, urlPath === "/" ? "renderer.html" : urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((r) => srv.listen(5196, "127.0.0.1", r));

  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      "--remote-debugging-port=9238",
      `--user-data-dir=C:\\Users\\guilh\\AppData\\Local\\Temp\\fh-atlas-v22-${Date.now()}`,
      `--window-size=${ATLAS_W},${ATLAS_H}`,
      "--force-device-scale-factor=1",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  let wsUrl;
  for (let i = 0; i < 60; i++) {
    try {
      const resp = await fetch("http://127.0.0.1:9238/json");
      const list = await resp.json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 1;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === "Runtime.exceptionThrown") {
      console.error("[atlas v2.2] Exception:", JSON.stringify(msg.params.exceptionDetails));
    }
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result || msg.error);
      pending.delete(msg.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const myId = id++;
      pending.set(myId, resolve);
      ws.send(JSON.stringify({ id: myId, method, params }));
    });

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: ATLAS_W,
    height: ATLAS_H,
    deviceScaleFactor: 1,
    mobile: false
  });

  await send("Page.navigate", { url: "http://127.0.0.1:5196/" });
  for (let i = 0; i < 40; i++) {
    const r = await send("Runtime.evaluate", { expression: "Boolean(window.__rendererBooted)" });
    if (r?.result?.value === true) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  const centerEast = 0.5 * (ATLAS_CAM_X * Math.SQRT2 + ATLAS_CAM_Y * Math.sqrt(6));
  const centerSouth = 0.5 * (ATLAS_CAM_X * Math.SQRT2 - ATLAS_CAM_Y * Math.sqrt(6));

  const payload = {
    boundsM,
    demGrid: { cols: dem.cols, rows: dem.rows, values: dem.values },
    buildings: [],
    satelliteUrl: "/atlas_satellite_patch.png",
    metersPerPx: ATLAS_MPP,
    viewW: ATLAS_W,
    viewH: ATLAS_H,
    heightMaxMeters: 1500,
    elevScale: 1.75, // Subtle sculpted relief so Ilhabela's Pico do Baepi & Serra do Mar pop in 3D isometric!
    camDist: 28000,
    shadowSpanM: 26000,
    sunCenterM: { east: centerEast, south: centerSouth },
    castShadows: false
  };
  await send("Runtime.evaluate", {
    expression: `window.__loadPilotScene(${JSON.stringify(payload)})`,
    awaitPromise: true
  });

  const res = await send("Runtime.evaluate", {
    expression: `window.__renderPilotTile(${ATLAS_CAM_X}, ${ATLAS_CAM_Y}, "color")`,
    returnByValue: true
  });
  const dataUrl = res?.result?.value;
  if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) {
    throw new Error("Failed to render raw regional atlas");
  }
  const rawAtlasPath = path.join(OUT_DIR, "atlas_raw.png");
  fs.writeFileSync(rawAtlasPath, Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64"));
  console.log(`[atlas v2.2] Exported atlas_raw.png (${(fs.statSync(rawAtlasPath).size / 1024).toFixed(1)} KB)`);

  const atlasMeta = {
    zoomLevel: "atlas",
    widthPx: ATLAS_W,
    heightPx: ATLAS_H,
    metersPerPx: ATLAS_MPP,
    camCenterM: { x: ATLAS_CAM_X, y: ATLAS_CAM_Y },
    worldPixelRect: {
      x: Number(((ATLAS_CAM_X - ATLAS_SPAN_X * 0.5) / BASE_MPP).toFixed(2)),
      y: Number((-(ATLAS_CAM_Y + ATLAS_SPAN_Y * 0.5) / BASE_MPP).toFixed(2)),
      width: Number((ATLAS_SPAN_X / BASE_MPP).toFixed(2)),
      height: Number((ATLAS_SPAN_Y / BASE_MPP).toFixed(2))
    },
    atlasWebp: "/pilot-tiles/atlas_region0.webp"
  };

  fs.writeFileSync(path.join(OUT_DIR, "atlas-meta.json"), JSON.stringify(atlasMeta, null, 2));
  console.log("[atlas v2.2] Saved atlas-meta.json cleanly!");

  ws.close();
  chrome.kill();
  srv.close();
}

main().catch((err) => {
  console.error("[atlas v2.2] FATAL:", err);
  process.exit(1);
});
