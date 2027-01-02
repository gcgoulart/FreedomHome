/**
 * FreedomHome Parameterized Macro Hub Capturer (`13.5 cm/px`, true 35.264° isometric, heading: 0)
 * Usage: node capture-hub.mjs <hubId> [httpPort] [cdpPort]
 * Supported hubs: vila-ib, curral, castelhanos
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

// Exact shared world origin across ALL hubs, District & Regional Atlas (0.0 px drift!)
const ORIGIN_LAT = -23.8069;
const ORIGIN_LON = -45.3989;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
const BASE_MPP = 0.34;
const INV_SQRT6 = 1 / Math.sqrt(6);

const TILE_PX = 1024;
const METERS_PER_PX = 0.135; // 13.5 cm/px -> 138.24 m per tile (~276.5 m across the pair!)
const TILE_SPAN_M = TILE_PX * METERS_PER_PX;
const HEIGHT_MAX_M = 40.0;

const HUB_PRESETS = {
  "vila-ib": {
    id: "vila-ib",
    name: "Polo 2 • Vila de Ilhabela",
    centerLat: -23.77875,
    centerLon: -45.35855,
    tileALabel: "Vila de Ilhabela A • Píer da Vila & Calçadão da Orla",
    tileBLabel: "Vila de Ilhabela B • Praça da Matriz & Casarões Coloniais",
    isColonialHub: true
  },
  curral: {
    id: "curral",
    name: "Polo 3 • Praia do Curral",
    centerLat: -23.86945,
    centerLon: -45.43395,
    tileALabel: "Praia do Curral A • Areia, Arrebentação & Quiosques",
    tileBLabel: "Praia do Curral B • Avenida Costeira & Encosta Mata Atlântica",
    isColonialHub: false
  },
  castelhanos: {
    id: "castelhanos",
    name: "Polo 4 • Baía de Castelhanos",
    centerLat: -23.85925,
    centerLon: -45.28845,
    tileALabel: "Castelhanos A • Chegada Off-Road & Casinhas Caiçaras",
    tileBLabel: "Castelhanos B • Praia Preservada, Barcos & Baía",
    isColonialHub: false
  }
};

const hubId = process.argv[2];
const HTTP_PORT = Number(process.argv[3] || 5197);
const CDP_PORT = Number(process.argv[4] || 9239);
const preset = HUB_PRESETS[hubId];
if (!preset) {
  console.error("Usage: node capture-hub.mjs <vila-ib|curral|castelhanos> [httpPort] [cdpPort]");
  process.exit(1);
}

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
function latLonToCamM(lat, lon) {
  const { east, south } = latLonToMeters(lat, lon);
  return {
    camX: (east + south) * Math.SQRT1_2,
    camY: (east - south) * INV_SQRT6,
    east,
    south
  };
}

async function fetchBuffer(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: { "User-Agent": "FreedomHome-IsoHub/2.3" }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return Buffer.from(await resp.arrayBuffer());
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

async function stitchSatellite(centerLat, centerLon) {
  let z = 18;
  // Test z=18 availability; fallback to z=17 if tile is blank/tiny
  try {
    const testBuf = await fetchBuffer(
      `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/${lat2tileY(centerLat, 18)}/${lon2tileX(centerLon, 18)}`
    );
    if (testBuf.length < 2500) z = 17;
  } catch {
    z = 17;
  }

  const padLat = 0.0028;
  const padLon = 0.0031;
  const xMin = lon2tileX(centerLon - padLon, z);
  const xMax = lon2tileX(centerLon + padLon, z);
  const yMin = lat2tileY(centerLat + padLat, z);
  const yMax = lat2tileY(centerLat - padLat, z);

  const cols = xMax - xMin + 1;
  const rows = yMax - yMin + 1;
  console.log(`[hub:${hubId}] Fetching Esri World Imagery z=${z} grid ${cols}x${rows} (${cols * rows} tiles)...`);

  const composites = [];
  for (let ty = yMin; ty <= yMax; ty++) {
    for (let tx = xMin; tx <= xMax; tx++) {
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      const buf = await fetchBuffer(url);
      composites.push({ input: buf, left: (tx - xMin) * 256, top: (ty - yMin) * 256 });
    }
  }

  const satFileName = `${hubId}_satellite_patch.png`;
  const satPath = path.join(OUT_DIR, satFileName);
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

  return {
    satFileName,
    geoBounds: { northLat, southLat, westLon, eastLon },
    boundsM: { minEast: nw.east, maxEast: se.east, minSouth: nw.south, maxSouth: se.south }
  };
}

async function sampleDemGrid(geoBounds, cols = 48, rows = 48) {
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
    return Number.isFinite(elev) ? Math.max(0, Math.min(34, elev)) : 0;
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
      values.push(Number(nb[4].toFixed(2)));
    }
  }
  return { cols, rows, values, sampleLatLon };
}

async function fetchHubBuildings(geoBounds, sampleLatLon) {
  const bb = `${geoBounds.southLat},${geoBounds.westLon},${geoBounds.northLat},${geoBounds.eastLon}`;
  const ql = `[out:json][timeout:20];
(
  way["building"](${bb});
  way["building:part"](${bb});
);
out geom;`;

  let elements = [];
  for (const url of [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
  ]) {
    try {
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
    } catch {}
  }

  const buildings = [];
  const seen = new Set();
  for (const el of elements) {
    if (seen.has(el.id) || !Array.isArray(el.geometry) || el.geometry.length < 4) continue;
    seen.add(el.id);
    const tags = el.tags || {};
    const levels = parseFloat(tags["building:levels"] || "0");
    const hRaw = parseFloat((tags.height || "").replace(/[^\d.]/g, ""));
    const heightM = !Number.isNaN(hRaw) && hRaw > 2
      ? Math.min(18, hRaw)
      : levels > 0
      ? Math.min(16, levels * 3.6)
      : preset.isColonialHub
      ? 6.8 + (el.id % 3) * 2.0
      : 4.8 + (el.id % 2) * 1.8;

    const cLat = el.geometry[0].lat;
    const cLon = el.geometry[0].lon;
    const pts = el.geometry.slice(0, -1).map((g) => {
      const m = latLonToMeters(g.lat, g.lon);
      return [Number(m.east.toFixed(2)), Number(m.south.toFixed(2))];
    });

    buildings.push({
      id: el.id,
      heightM: Number(heightM.toFixed(1)),
      baseElevM: Number(sampleLatLon(cLat, cLon).toFixed(2)),
      isColonial: true,
      pts
    });
  }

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
        buildings.push({
          id: b.id,
          heightM: Math.max(5.0, Number(b.h || 6.5)),
          baseElevM: Number(sampleLatLon(c[0], c[1]).toFixed(2)),
          isColonial: true,
          pts: b.pts.map(([lat, lon]) => {
            const m = latLonToMeters(lat, lon);
            return [Number(m.east.toFixed(2)), Number(m.south.toFixed(2))];
          })
        });
      }
    }
  }

  console.log(`[hub:${hubId}] Loaded ${buildings.length} real aligned 3D buildings`);
  return buildings;
}

async function main() {
  const center = latLonToCamM(preset.centerLat, preset.centerLon);
  const { satFileName, geoBounds, boundsM } = await stitchSatellite(preset.centerLat, preset.centerLon);
  const dem = await sampleDemGrid(geoBounds, 48, 48);
  const buildings = await fetchHubBuildings(geoBounds, dem.sampleLatLon);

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
      urlPath === `/${satFileName}`
        ? path.join(OUT_DIR, satFileName)
        : path.join(ROOT, urlPath === "/" ? "renderer.html" : urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((r) => srv.listen(HTTP_PORT, "127.0.0.1", r));

  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=C:\\Users\\guilh\\AppData\\Local\\Temp\\fh-hub-${hubId}-${Date.now()}`,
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
      const resp = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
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

  await send("Page.navigate", { url: `http://127.0.0.1:${HTTP_PORT}/` });
  for (let i = 0; i < 40; i++) {
    const r = await send("Runtime.evaluate", { expression: "Boolean(window.__rendererBooted)" });
    if (r?.result?.value === true) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  const payload = {
    boundsM,
    demGrid: { cols: dem.cols, rows: dem.rows, values: dem.values },
    buildings,
    satelliteUrl: `/${satFileName}`,
    metersPerPx: METERS_PER_PX,
    viewW: TILE_PX,
    viewH: TILE_PX,
    heightMaxMeters: HEIGHT_MAX_M,
    elevScale: 0.7, // Gentle realistic hillside slope without distorting street alignment!
    camDist: 460,
    shadowSpanM: 320,
    sunCenterM: { east: center.east, south: center.south },
    castShadows: true
  };
  await send("Runtime.evaluate", {
    expression: `window.__loadPilotScene(${JSON.stringify(payload)})`,
    awaitPromise: true
  });

  const tileWorldSpanPx = TILE_SPAN_M / BASE_MPP;
  const tilesSpec = [
    { x: 0, y: 0, label: preset.tileALabel, camX: center.camX - TILE_SPAN_M * 0.5, camY: center.camY },
    { x: 1, y: 0, label: preset.tileBLabel, camX: center.camX + TILE_SPAN_M * 0.5, camY: center.camY }
  ];

  const tiles = [];
  for (const t of tilesSpec) {
    for (const pass of ["color", "height"]) {
      const res = await send("Runtime.evaluate", {
        expression: `window.__renderPilotTile(${t.camX}, ${t.camY}, "${pass}")`,
        returnByValue: true
      });
      const dataUrl = res?.result?.value;
      if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) {
        throw new Error(`Failed to render ${pass} for ${hubId} ${t.x}_${t.y}`);
      }
      const b64 = dataUrl.slice("data:image/png;base64,".length);
      const fileName = `${hubId}_${pass === "color" ? "raw" : "height"}_${t.x}_${t.y}.png`;
      const outPath = path.join(OUT_DIR, fileName);
      fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
      console.log(`[hub:${hubId}] Exported ${fileName} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }

    tiles.push({
      x: t.x,
      y: t.y,
      zoomLevel: "hub",
      metersPerPx: METERS_PER_PX,
      label: t.label,
      camCenterM: { x: Number(t.camX.toFixed(3)), y: Number(t.camY.toFixed(3)) },
      worldPixelRect: {
        x: Number(((t.camX - TILE_SPAN_M * 0.5) / BASE_MPP).toFixed(3)),
        y: Number((-(t.camY + TILE_SPAN_M * 0.5) / BASE_MPP).toFixed(3)),
        width: Number(tileWorldSpanPx.toFixed(3)),
        height: Number(tileWorldSpanPx.toFixed(3))
      },
      rawFile: `${hubId}_raw_${t.x}_${t.y}.png`,
      heightFile: `${hubId}_height_${t.x}_${t.y}.png`,
      paintedWebp: `/pilot-tiles/${hubId}_painted_${t.x}_${t.y}.webp`,
      paintedHalfWebp: `/pilot-tiles/${hubId}_painted_${t.x}_${t.y}_z1.webp`,
      emissiveWebp: `/pilot-tiles/${hubId}_emissive_${t.x}_${t.y}.webp`,
      heightPublicPng: `/pilot-tiles/${hubId}_height_${t.x}_${t.y}.png`
    });
  }

  fs.writeFileSync(
    path.join(OUT_DIR, `${hubId}-meta.json`),
    JSON.stringify(
      {
        id: preset.id,
        name: preset.name,
        zoomLevel: "hub",
        metersPerPx: METERS_PER_PX,
        tilePx: TILE_PX,
        hubCenterLatLon: { lat: preset.centerLat, lon: preset.centerLon },
        hubCenterCamM: { x: Number(center.camX.toFixed(3)), y: Number(center.camY.toFixed(3)) },
        tiles
      },
      null,
      2
    )
  );
  console.log(`[hub:${hubId}] Saved ${hubId}-meta.json cleanly!`);

  ws.close();
  chrome.kill();
  srv.close();
}

main().catch((err) => {
  console.error(`[hub:${hubId}] FATAL:`, err);
  process.exit(1);
});
