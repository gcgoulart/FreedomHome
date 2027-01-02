/**
 * FreedomHome Iso-Pilot v2.2 Macro Hub Capturer (13.5 cm/px!)
 * - Matches exact architectural pixel scale of `style_anchor.png` (~138m per 1024x1024 tile!)
 * - Shares the EXACT geographic origin (-23.8069, -45.3989) & 35.264° orthographic matrix as District & Atlas!
 * - Framed over the iconic meeting of Centro Histórico de São Sebastião (colonial casarões + historic square)
 *   with Av. Dr. Altino Arantes, Calçadão / Rua da Praia promenade & waterfront intersection leading to Píer da Balsa!
 * - Captures: hub_raw_0_0.png, hub_raw_1_0.png, hub_height_0_0.png, hub_height_1_0.png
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

// Shared world origin (0.0 px drift across Atlas, District v2.1 & Macro Hub v2.2!)
const ORIGIN_LAT = -23.8069;
const ORIGIN_LON = -45.3989;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

const TILE_PX = 1024;
const METERS_PER_PX = 0.135; // 13.5 cm/px -> 138.24 m per tile (~276.5 m across the pair!)
const TILE_SPAN_M = TILE_PX * METERS_PER_PX;
const HEIGHT_MAX_M = 40.0;

// Center of the Macro Hub pair in shared camera meters:
// Centered right on the iconic junction where dense Centro Histórico colonial casarões (Tile A)
// meet Av. Dr. Altino Arantes, Calçadão / Rua da Praia promenade & avenue toward Píer da Balsa (Tile B)!
const HUB_CENTER_CAM_X = -196.0;
const HUB_CENTER_CAM_Y = 8.0;

// Convert hub center camera meters to world East/South meters (for sun & satellite centering)
const HUB_EAST = 0.5 * (HUB_CENTER_CAM_X * Math.SQRT2 + HUB_CENTER_CAM_Y * Math.sqrt(6));
const HUB_SOUTH = 0.5 * (HUB_CENTER_CAM_X * Math.SQRT2 - HUB_CENTER_CAM_Y * Math.sqrt(6));
const HUB_LAT = ORIGIN_LAT - HUB_SOUTH / M_PER_DEG_LAT;
const HUB_LON = ORIGIN_LON + HUB_EAST / M_PER_DEG_LON;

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
        headers: { "User-Agent": "FreedomHome-IsoPilot/2.2" }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return Buffer.from(await resp.arrayBuffer());
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

async function stitchHighResSatellite() {
  // Prefer Esri World Imagery z=19 (~0.27 m/px!) if available at São Sebastião; fallback to z=18
  let z = 19;
  try {
    const tx = lon2tileX(HUB_LON, 19);
    const ty = lat2tileY(HUB_LAT, 19);
    const testBuf = await fetchBuffer(
      `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/${ty}/${tx}`
    );
    const meta = await sharp(testBuf).metadata();
    if (!meta.width || testBuf.length < 3500) z = 18;
  } catch {
    z = 18;
  }

  const padLat = 0.0028;
  const padLon = 0.0031;
  const xMin = lon2tileX(HUB_LON - padLon, z);
  const xMax = lon2tileX(HUB_LON + padLon, z);
  const yMin = lat2tileY(HUB_LAT + padLat, z);
  const yMax = lat2tileY(HUB_LAT - padLat, z);

  const cols = xMax - xMin + 1;
  const rows = yMax - yMin + 1;
  console.log(`[hub-macro v2.2] Fetching Esri World Imagery z=${z} grid ${cols}x${rows} (${cols * rows} tiles)...`);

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

  const satPath = path.join(OUT_DIR, "hub_satellite_patch.png");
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

  console.log(`[hub-macro v2.2] Stitched high-res satellite patch (${cols * 256}x${rows * 256}, z=${z})`);
  return {
    satPath,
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
    return Number.isFinite(elev) ? Math.max(0, Math.min(18, elev)) : 0;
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
  const ql = `[out:json][timeout:25];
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
      ? Math.min(20, hRaw)
      : levels > 0
      ? Math.min(18, levels * 3.8)
      : 7.2 + (el.id % 3) * 2.1;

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
      isColonial: cLon < -45.3995,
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
          heightM: Math.max(6.2, Number(b.h || 7.5)),
          baseElevM: Number(sampleLatLon(c[0], c[1]).toFixed(2)),
          isColonial: c[1] < -45.3995,
          pts: b.pts.map(([lat, lon]) => {
            const m = latLonToMeters(lat, lon);
            return [Number(m.east.toFixed(2)), Number(m.south.toFixed(2))];
          })
        });
      }
    }
  }

  console.log(`[hub-macro v2.2] Loaded ${buildings.length} real aligned 3D buildings for 13.5 cm/px render`);
  return buildings;
}

async function main() {
  const { geoBounds, boundsM } = await stitchHighResSatellite();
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
      urlPath === "/hub_satellite_patch.png"
        ? path.join(OUT_DIR, "hub_satellite_patch.png")
        : path.join(ROOT, urlPath === "/" ? "renderer.html" : urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((r) => srv.listen(5195, "127.0.0.1", r));

  const chrome = spawn(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    [
      "--headless=new",
      "--remote-debugging-port=9237",
      `--user-data-dir=C:\\Users\\guilh\\AppData\\Local\\Temp\\fh-hub-v22-${Date.now()}`,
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
      const resp = await fetch("http://127.0.0.1:9237/json");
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
      console.error("[hub-macro v2.2] Exception:", JSON.stringify(msg.params.exceptionDetails));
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

  await send("Page.navigate", { url: "http://127.0.0.1:5195/" });
  for (let i = 0; i < 40; i++) {
    const r = await send("Runtime.evaluate", { expression: "Boolean(window.__rendererBooted)" });
    if (r?.result?.value === true) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  const payload = {
    boundsM,
    demGrid: { cols: dem.cols, rows: dem.rows, values: dem.values },
    buildings,
    satelliteUrl: "/hub_satellite_patch.png",
    metersPerPx: METERS_PER_PX,
    viewW: TILE_PX,
    viewH: TILE_PX,
    heightMaxMeters: HEIGHT_MAX_M,
    elevScale: 1.0,
    camDist: 420,
    shadowSpanM: 280,
    sunCenterM: { east: HUB_EAST, south: HUB_SOUTH },
    castShadows: true
  };
  await send("Runtime.evaluate", {
    expression: `window.__loadPilotScene(${JSON.stringify(payload)})`,
    awaitPromise: true
  });

  // Base world pixel scale stays 0.34 m/px so ALL layers (Atlas, District, Macro Hub) share exact worldPx!
  const BASE_MPP = 0.34;
  const tileWorldSpanPx = TILE_SPAN_M / BASE_MPP; // 406.5882 worldPx in shared 0.34 m/px world coords!

  const tilesSpec = [
    {
      x: 0,
      y: 0,
      label: "Hub Macro A • Centro Histórico (Casarões Coloniais)",
      camX: HUB_CENTER_CAM_X - TILE_SPAN_M * 0.5,
      camY: HUB_CENTER_CAM_Y
    },
    {
      x: 1,
      y: 0,
      label: "Hub Macro B • Av. Dr. Altino Arantes, Calçadão & Acesso ao Píer",
      camX: HUB_CENTER_CAM_X + TILE_SPAN_M * 0.5,
      camY: HUB_CENTER_CAM_Y
    }
  ];

  const hubTiles = [];
  for (const t of tilesSpec) {
    for (const pass of ["color", "height"]) {
      const res = await send("Runtime.evaluate", {
        expression: `window.__renderPilotTile(${t.camX}, ${t.camY}, "${pass}")`,
        returnByValue: true
      });
      const dataUrl = res?.result?.value;
      if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) {
        throw new Error(`Failed to render ${pass} for hub ${t.x}_${t.y}`);
      }
      const b64 = dataUrl.slice("data:image/png;base64,".length);
      const fileName = `hub_${pass === "color" ? "raw" : "height"}_${t.x}_${t.y}.png`;
      const outPath = path.join(OUT_DIR, fileName);
      fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
      console.log(`[hub-macro v2.2] Exported ${fileName} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }

    hubTiles.push({
      x: t.x,
      y: t.y,
      zoomLevel: "hub",
      metersPerPx: METERS_PER_PX,
      label: t.label,
      camCenterM: { x: Number(t.camX.toFixed(3)), y: Number(t.camY.toFixed(3)) },
      // Exact floating-point placement inside the shared 0.34 m/px world coordinate system!
      worldPixelRect: {
        x: Number(((t.camX - TILE_SPAN_M * 0.5) / BASE_MPP).toFixed(3)),
        y: Number((-(t.camY + TILE_SPAN_M * 0.5) / BASE_MPP).toFixed(3)),
        width: Number(tileWorldSpanPx.toFixed(3)),
        height: Number(tileWorldSpanPx.toFixed(3))
      },
      rawFile: `hub_raw_${t.x}_${t.y}.png`,
      heightFile: `hub_height_${t.x}_${t.y}.png`,
      paintedWebp: `/pilot-tiles/hub_painted_${t.x}_${t.y}.webp`,
      paintedHalfWebp: `/pilot-tiles/hub_painted_${t.x}_${t.y}_z1.webp`,
      emissiveWebp: `/pilot-tiles/hub_emissive_${t.x}_${t.y}.webp`,
      heightPublicPng: `/pilot-tiles/hub_height_${t.x}_${t.y}.png`
    });
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "hub-meta.json"),
    JSON.stringify(
      {
        zoomLevel: "hub",
        metersPerPx: METERS_PER_PX,
        tilePx: TILE_PX,
        hubCenterLatLon: { lat: Number(HUB_LAT.toFixed(6)), lon: Number(HUB_LON.toFixed(6)) },
        hubCenterCamM: { x: HUB_CENTER_CAM_X, y: HUB_CENTER_CAM_Y },
        tiles: hubTiles
      },
      null,
      2
    )
  );
  console.log("[hub-macro v2.2] Saved hub-meta.json cleanly!");

  ws.close();
  chrome.kill();
  srv.close();
}

main().catch((err) => {
  console.error("[hub-macro v2.2] FATAL:", err);
  process.exit(1);
});
