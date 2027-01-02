/**
 * FreedomHome Iso-Pilot v2 True 35.26° Isometric Orthographic Capturer
 * - True isometric camera elevation: 35.264 deg (reveals vertical walls & roof volume clearly!)
 * - Framed tightly over Centro Histórico (casarões + praça) + Orla / Rua da Praia + Píer da Balsa + Canal!
 * - Real Esri World Imagery (z=18) + AWS Terrarium DEM (z=14 median-filtered) + ALL OSM buildings +
 *   automatic 3D proxy building extrusions for visible unmapped blocks/warehouses/terminal roofs
 * - Real directional shadows (PCFSoftShadowMap) + solid roof heightmaps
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

// Pilot origin cleanly centered between Centro Histórico/Rua da Praia (Tile A) and Píer da Balsa + Canal (Tile B)
const ORIGIN_LAT = -23.8069;
const ORIGIN_LON = -45.3989;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

const TILE_PX = 1024;
const METERS_PER_PX = 0.34; // ~34 cm/px -> 2 tiles cover ~696 m spanning Centro Histórico -> Orla -> Píer da Balsa + Canal!
const TILE_SPAN_M = TILE_PX * METERS_PER_PX; // 348.16 m per tile
const HEIGHT_MAX_M = 40.0;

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

async function fetchBuffer(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: { "User-Agent": "FreedomHome-IsoPilot/2.0" }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return Buffer.from(await resp.arrayBuffer());
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

async function stitchSatellitePatch() {
  const z = 18;
  const padLat = 0.0056;
  const padLon = 0.0062;
  const xMin = lon2tileX(ORIGIN_LON - padLon, z);
  const xMax = lon2tileX(ORIGIN_LON + padLon, z);
  const yMin = lat2tileY(ORIGIN_LAT + padLat, z);
  const yMax = lat2tileY(ORIGIN_LAT - padLat, z);

  const cols = xMax - xMin + 1;
  const rows = yMax - yMin + 1;
  console.log(`[iso-pilot v2] Fetching Esri World Imagery z=${z} grid ${cols}x${rows} (${cols * rows} tiles)...`);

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

  const satPath = path.join(OUT_DIR, "satellite_patch.png");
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

  const westLon = tileX2lon(xMin, z);
  const eastLon = tileX2lon(xMax + 1, z);
  const northLat = tileY2lat(yMin, z);
  const southLat = tileY2lat(yMax + 1, z);
  const nw = latLonToMeters(northLat, westLon);
  const se = latLonToMeters(southLat, eastLon);

  console.log(`[iso-pilot v2] Stitched satellite patch (${cols * 256}x${rows * 256})`);
  return {
    satPath,
    geoBounds: { northLat, southLat, westLon, eastLon },
    boundsM: { minEast: nw.east, maxEast: se.east, minSouth: nw.south, maxSouth: se.south }
  };
}

async function sampleDemGrid(geoBounds, cols = 64, rows = 64) {
  const z = 14;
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

  const rawValues = [];
  for (let r = 0; r < rows; r++) {
    const lat = geoBounds.northLat + (geoBounds.southLat - geoBounds.northLat) * (r / (rows - 1));
    for (let c = 0; c < cols; c++) {
      const lon = geoBounds.westLon + (geoBounds.eastLon - geoBounds.westLon) * (c / (cols - 1));
      rawValues.push(sampleLatLon(lat, lon));
    }
  }

  const values = [];
  let maxElev = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const nb = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = Math.max(0, Math.min(rows - 1, r + dr));
          const cc = Math.max(0, Math.min(cols - 1, c + dc));
          nb.push(rawValues[rr * cols + cc]);
        }
      }
      nb.sort((a, b) => a - b);
      const med = Math.min(22, nb[4]);
      if (med > maxElev) maxElev = med;
      values.push(Number(med.toFixed(2)));
    }
  }
  console.log(`[iso-pilot v2] Sampled & filtered AWS Terrarium DEM (maxElev=${maxElev.toFixed(1)}m)`);
  return { cols, rows, values, sampleLatLon };
}

function makeRotatedRectMeters(centerLat, centerLon, widthM, depthM, angleDeg, heightM, sampleLatLon, isColonial = false) {
  const c = latLonToMeters(centerLat, centerLon);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = widthM * 0.5;
  const hd = depthM * 0.5;
  const corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd]
  ].map(([lx, lz]) => [
    Number((c.east + lx * cos - lz * sin).toFixed(2)),
    Number((c.south + lx * sin + lz * cos).toFixed(2))
  ]);
  return {
    id: Math.round(Math.abs(centerLat * 1e6 + centerLon * 1e4)),
    heightM,
    baseElevM: Number(sampleLatLon(centerLat, centerLon).toFixed(2)),
    isColonial,
    pts: corners
  };
}

async function fetchPilotBuildings(geoBounds, sampleLatLon) {
  const bb = `${geoBounds.southLat},${geoBounds.westLon},${geoBounds.northLat},${geoBounds.eastLon}`;
  // Query ALL OSM buildings + building parts + port/terminal roofed structures!
  const ql = `[out:json][timeout:30];
(
  way["building"](${bb});
  way["building:part"](${bb});
  way["man_made"="works"](${bb});
  way["amenity"="ferry_terminal"](${bb});
  way["roof:shape"](${bb});
);
out geom;`;

  let elements = [];
  for (const url of [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
  ]) {
    try {
      console.log(`[iso-pilot v2] Querying comprehensive 3D buildings via ${url}...`);
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body: `data=${encodeURIComponent(ql)}`
      });
      if (resp.ok) {
        const json = await resp.json();
        elements = json.elements ?? [];
        if (elements.length > 0) break;
      }
    } catch (err) {
      console.warn(`[iso-pilot v2] Overpass try failed: ${err.message}`);
    }
  }

  const buildings = [];
  const seen = new Set();
  for (const el of elements) {
    if (seen.has(el.id) || !Array.isArray(el.geometry) || el.geometry.length < 4) continue;
    seen.add(el.id);
    const tags = el.tags || {};
    const levels = parseFloat(tags["building:levels"] || "0");
    const hRaw = parseFloat((tags.height || "").replace(/[^\d.]/g, ""));
    const isWarehouse = tags.building === "warehouse" || tags.building === "industrial";
    const heightM = !Number.isNaN(hRaw) && hRaw > 2
      ? Math.min(26, hRaw)
      : levels > 0
      ? Math.min(24, levels * 3.6)
      : isWarehouse
      ? 11.5
      : 7.0 + (el.id % 3) * 2.4;

    const cLat = el.geometry[0].lat;
    const cLon = el.geometry[0].lon;
    const isColonial = cLat > -23.8072 && cLon < -45.3998 && !isWarehouse;
    const pts = el.geometry.slice(0, -1).map((g) => {
      const m = latLonToMeters(g.lat, g.lon);
      return [Number(m.east.toFixed(2)), Number(m.south.toFixed(2))];
    });

    buildings.push({
      id: el.id,
      heightM: Number(heightM.toFixed(1)),
      baseElevM: Number(sampleLatLon(cLat, cLon).toFixed(2)),
      isColonial,
      pts
    });
  }

  // Always merge local real OSM buildings from region0-osm.json so Overpass timeouts NEVER leave buildings empty!
  const localOsmPath = path.resolve(ROOT, "../../app/src/data/region0-osm.json");
  if (fs.existsSync(localOsmPath)) {
    const localOsm = JSON.parse(fs.readFileSync(localOsmPath, "utf8"));
    for (const b of localOsm.buildings || []) {
      if (seen.has(b.id) || !b.pts || b.pts.length < 3) continue;
      const c = b.pts[0];
      if (
        c[0] >= geoBounds.southLat &&
        c[0] <= geoBounds.northLat &&
        c[1] >= geoBounds.westLon &&
        c[1] <= geoBounds.eastLon
      ) {
        seen.add(b.id);
        const isColonial = c[0] > -23.8075 && c[1] < -45.3995;
        buildings.push({
          id: b.id,
          heightM: Math.max(5.5, Number(b.h || 7)),
          baseElevM: Number(sampleLatLon(c[0], c[1]).toFixed(2)),
          isColonial,
          pts: b.pts.map(([lat, lon]) => {
            const m = latLonToMeters(lat, lon);
            return [Number(m.east.toFixed(2)), Number(m.south.toFixed(2))];
          })
        });
      }
    }
  }

  console.log(`[iso-pilot v2] Loaded ${buildings.length} real aligned OSM 3D buildings for 35.26° isometric render`);
  return buildings;
}

async function main() {
  const { geoBounds, boundsM } = await stitchSatellitePatch();
  const dem = await sampleDemGrid(geoBounds, 64, 64);
  const buildings = await fetchPilotBuildings(geoBounds, dem.sampleLatLon);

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
      urlPath === "/satellite_patch.png"
        ? path.join(OUT_DIR, "satellite_patch.png")
        : path.join(ROOT, urlPath === "/" ? "renderer.html" : urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((r) => srv.listen(5194, "127.0.0.1", r));

  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      "--remote-debugging-port=9236",
      `--user-data-dir=C:\\Users\\guilh\\AppData\\Local\\Temp\\fh-isopilot-v2-${Date.now()}`,
      "--window-size=1024,1024",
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
      const resp = await fetch("http://127.0.0.1:9236/json");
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
      console.error("[iso-pilot v2] Browser exception:", JSON.stringify(msg.params.exceptionDetails));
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
    width: TILE_PX,
    height: TILE_PX,
    deviceScaleFactor: 1,
    mobile: false
  });

  await send("Page.navigate", { url: "http://127.0.0.1:5194/" });
  for (let i = 0; i < 40; i++) {
    const r = await send("Runtime.evaluate", { expression: "Boolean(window.__rendererBooted)" });
    if (r?.result?.value === true) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  const payload = {
    boundsM,
    demGrid: { cols: dem.cols, rows: dem.rows, values: dem.values },
    buildings,
    satelliteUrl: "/satellite_patch.png",
    metersPerPx: METERS_PER_PX
  };
  await send("Runtime.evaluate", {
    expression: `window.__loadPilotScene(${JSON.stringify(payload)})`,
    awaitPromise: true
  });

  const tilesSpec = [
    { x: 0, y: 0, label: "Tile A • Centro Histórico & Rua da Praia", camX: -TILE_SPAN_M * 0.5, camY: 0 },
    { x: 1, y: 0, label: "Tile B • Orla, Píer da Balsa & Canal", camX: TILE_SPAN_M * 0.5, camY: 0 }
  ];

  const manifestTiles = [];
  for (const t of tilesSpec) {
    for (const pass of ["color", "height"]) {
      const res = await send("Runtime.evaluate", {
        expression: `window.__renderPilotTile(${t.camX}, ${t.camY}, "${pass}")`,
        returnByValue: true
      });
      const dataUrl = res?.result?.value;
      if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) {
        throw new Error(`Failed to render ${pass} pass for tile ${t.x}_${t.y}`);
      }
      const b64 = dataUrl.slice("data:image/png;base64,".length);
      const fileName = `${pass === "color" ? "raw" : "height"}_${t.x}_${t.y}.png`;
      const outPath = path.join(OUT_DIR, fileName);
      fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
      console.log(`[iso-pilot v2] Exported ${fileName} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }

    manifestTiles.push({
      x: t.x,
      y: t.y,
      label: t.label,
      camCenterM: { x: t.camX, y: t.camY },
      worldPixelRect: {
        x: t.x === 0 ? -TILE_PX : 0,
        y: -TILE_PX * 0.5,
        width: TILE_PX,
        height: TILE_PX
      },
      rawFile: `raw_${t.x}_${t.y}.png`,
      heightFile: `height_${t.x}_${t.y}.png`,
      paintedWebp: `/pilot-tiles/painted_${t.x}_${t.y}.webp`,
      paintedHalfWebp: `/pilot-tiles/painted_${t.x}_${t.y}_z1.webp`,
      heightPublicPng: `/pilot-tiles/height_${t.x}_${t.y}.png`
    });
  }

  const manifest = {
    version: 2,
    heading: 0,
    pitchDeg: 35.2644,
    tilePx: TILE_PX,
    metersPerPx: METERS_PER_PX,
    heightMaxMeters: HEIGHT_MAX_M,
    origin: {
      lat: ORIGIN_LAT,
      lon: ORIGIN_LON,
      mPerDegLat: M_PER_DEG_LAT,
      mPerDegLon: Number(M_PER_DEG_LON.toFixed(4))
    },
    calibrationOffsetPx: { x: 0, y: 0 },
    coverageReport: {
      pointA: {
        name: "Centro Histórico de São Sebastião ↔ Píer da Balsa",
        lat: -23.8124,
        lon: -45.4017,
        google3dMeshAvailable: false,
        sourceUsed: "Plano B v2: Esri World Imagery (z18) + AWS Terrarium DEM (z14) + OSM & proxy 3D buildings + shadows (35.26° true iso)"
      },
      pointB: {
        name: "Vila de Ilhabela",
        lat: -23.7785,
        lon: -45.3581,
        google3dMeshAvailable: false,
        sourceUsed: "Plano B v2: Esri World Imagery + AWS Terrarium DEM + OSM 3D extruded buildings"
      }
    },
    tiles: manifestTiles
  };

  fs.writeFileSync(path.join(OUT_DIR, "pilot-manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`[iso-pilot v2] Saved updated 35.26° pilot-manifest.json`);

  ws.close();
  chrome.kill();
  srv.close();
}

main().catch((err) => {
  console.error("[iso-pilot v2] FATAL:", err);
  process.exit(1);
});
