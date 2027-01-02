/**
 * FreedomHome Phase 1 Offline-First OSM Snapshot Fetcher (Region 0: São Sebastião ↔ Ilhabela)
 * Queries OpenStreetMap Overpass API with mirror fallback, chunked requests, and Douglas-Peucker
 * simplification to produce a compact, fast local dataset at `app/src/data/region0-osm.json`.
 * Monthly recurring cost: R$ 0,00.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.resolve(ROOT, "../app/src/data/region0-osm.json");
const PASSPORT_FILE = path.resolve(ROOT, "../app/src/data/passport-region0.json");

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter"
];

// Full Region 0 bounding box: Juquehy/Maresias (Costa Sul) -> Centro São Sebastião -> entire Ilhabela
const BBOX = {
  south: -23.94,
  west: -45.665,
  north: -23.705,
  east: -45.245
};

// Urban focus boxes for high-detail buildings & local streets
const URBAN_BOXES = [
  { name: "ss-centro-orla", s: -23.822, w: -45.415, n: -23.794, e: -45.390 },
  { name: "ilhabela-barra-vila", s: -23.824, w: -45.374, n: -23.768, e: -45.344 },
  { name: "ilhabela-curral", s: -23.854, w: -45.436, n: -23.835, e: -45.412 },
  { name: "maresias", s: -23.800, w: -45.575, n: -23.784, e: -45.548 },
  { name: "juquehy", s: -23.774, w: -45.646, n: -23.758, e: -45.622 }
];

function roundCoord(v) {
  return Math.round(v * 100000) / 100000;
}

// Douglas-Peucker polyline simplification (in degrees)
function perpDist(pt, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq));
  return Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
}

function simplify(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxD = 0;
  let idx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDist(pts[i], pts[0], pts[end]);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplify(pts.slice(0, idx + 1), eps);
    const right = simplify(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[end]];
}

async function queryOverpass(ql, label) {
  let lastErr = null;
  for (let attempt = 0; attempt < OVERPASS_MIRRORS.length * 2; attempt++) {
    const url = OVERPASS_MIRRORS[attempt % OVERPASS_MIRRORS.length];
    try {
      console.log(`[fetch-region0] Querying "${label}" via ${url} (try ${attempt + 1})...`);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 35000);
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "FreedomHome-AssetPipeline/1.0"
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
      }
      const json = await resp.json();
      console.log(`[fetch-region0] "${label}" OK -> ${json.elements?.length ?? 0} elements`);
      return json.elements ?? [];
    } catch (err) {
      lastErr = err;
      console.warn(`[fetch-region0] Mirror failed for "${label}": ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error(`All Overpass mirrors failed for "${label}": ${lastErr?.message}`);
}

function extractGeometry(el) {
  if (!Array.isArray(el.geometry)) return [];
  return el.geometry.map((g) => [roundCoord(g.lat), roundCoord(g.lon)]);
}

/** Stitches connected OSM coastline ways into continuous chains */
function stitchWays(ways) {
  const keyOf = (pt) => `${pt[0].toFixed(5)},${pt[1].toFixed(5)}`;
  const remaining = ways.filter((w) => w.length >= 2).map((w) => [...w]);
  const chains = [];

  while (remaining.length > 0) {
    const chain = remaining.shift();
    let changed = true;
    while (changed) {
      changed = false;
      const headKey = keyOf(chain[0]);
      const tailKey = keyOf(chain[chain.length - 1]);
      for (let i = 0; i < remaining.length; i++) {
        const w = remaining[i];
        const wHead = keyOf(w[0]);
        const wTail = keyOf(w[w.length - 1]);
        if (tailKey === wHead) {
          chain.push(...w.slice(1));
          remaining.splice(i, 1);
          changed = true;
          break;
        } else if (headKey === wTail) {
          chain.unshift(...w.slice(0, -1));
          remaining.splice(i, 1);
          changed = true;
          break;
        } else if (tailKey === wTail) {
          chain.push(...w.slice(0, -1).reverse());
          remaining.splice(i, 1);
          changed = true;
          break;
        } else if (headKey === wHead) {
          chain.unshift(...w.slice(1).reverse());
          remaining.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    chains.push(chain);
  }
  return chains;
}

function isClosed(pts) {
  if (pts.length < 4) return false;
  const a = pts[0];
  const b = pts[pts.length - 1];
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.0012;
}

function polyArea(pts) {
  let area = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    area += (pts[j][1] + pts[i][1]) * (pts[j][0] - pts[i][0]);
  }
  return Math.abs(area * 0.5);
}

async function main() {
  const passport = JSON.parse(fs.readFileSync(PASSPORT_FILE, "utf8"));
  const bb = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;

  // 1. Coastline (expanded slightly south/east so Ilhabela island is a 100% closed OSM ring!), Beaches, Parks & Ferry
  const coastBb = `${BBOX.south - 0.045},${BBOX.west},${BBOX.north + 0.01},${BBOX.east + 0.04}`;
  const envQl = `[out:json][timeout:30];
(
  way["natural"="coastline"](${coastBb});
  way["natural"="beach"](${bb});
  way["leisure"="park"](${bb});
  way["route"="ferry"](${bb});
);
out geom;`;
  const envEls = await queryOverpass(envQl, "coastline+beaches+ferry");

  const rawCoastWays = [];
  const beaches = [];
  const parks = [];
  const ferryWays = [];

  for (const el of envEls) {
    const pts = extractGeometry(el);
    if (pts.length < 2) continue;
    const tags = el.tags || {};
    if (tags.natural === "coastline") {
      rawCoastWays.push(pts);
    } else if (tags.natural === "beach") {
      const s = simplify(pts, 0.00025);
      if (s.length >= 2) beaches.push({ name: tags.name || "", pts: s, closed: isClosed(s) });
    } else if (tags.leisure === "park") {
      const s = simplify(pts, 0.0003);
      if (s.length >= 3) parks.push({ name: tags.name || "", pts: s });
    } else if (tags.route === "ferry") {
      ferryWays.push(simplify(pts, 0.0002));
    }
  }

  // Stitch coastlines cleanly:
  // - Closed rings = Ilhabela main island + smaller islets (NEVER close open island pieces across the channel!)
  // - The single longest open chain touching the western/northern bbox = São Sebastião mainland coast!
  const stitchedCoast = stitchWays(rawCoastWays);
  const landmasses = [];
  const openChains = [];

  for (const chain of stitchedCoast) {
    if (isClosed(chain)) {
      const s = simplify(chain, 0.00045);
      if (s.length >= 4 && polyArea(s) > 0.00001) {
        landmasses.push({ kind: "island", pts: s });
      }
    } else if (chain.length >= 15) {
      openChains.push(chain);
    }
  }

  // Sort open chains by length; keep only the authentic mainland shoreline (west -> north)
  openChains.sort((a, b) => b.length - a.length);
  for (const chain of openChains) {
    const s = simplify(chain, 0.0005);
    const ordered = s[0][1] <= s[s.length - 1][1] ? s : [...s].reverse();
    const minLon = Math.min(...ordered.map((p) => p[1]));
    const maxLat = Math.max(...ordered.map((p) => p[0]));
    // Only close as mainland if it actually runs along the continental north/west shore (west of -45.45)
    if (minLon < -45.48 && maxLat > -23.76) {
      const closedMainland = [
        ...ordered,
        [BBOX.north + 0.05, ordered[ordered.length - 1][1]],
        [BBOX.north + 0.05, BBOX.west - 0.05],
        [ordered[0][0], BBOX.west - 0.05],
        ordered[0]
      ];
      landmasses.push({ kind: "mainland", pts: closedMainland });
      break;
    }
  }

  // 2. Main Roads + Castelhanos Off-road Track (full region)
  const mainRoadsQl = `[out:json][timeout:30];
(
  way["highway"~"^(trunk|primary|secondary|tertiary)$"](${bb});
  way["highway"~"^(track|unclassified)$"]["name"~"Castelhanos",i](${bb});
  way["highway"="track"](-23.88,-45.37,-23.80,-45.27);
);
out geom;`;
  const mainRoadEls = await queryOverpass(mainRoadsQl, "main-roads+castelhanos");

  // 3. Urban Local Streets & Buildings (chunked across urban cores so JSON stays crisp & lightweight)
  const urbanRoads = [];
  const buildings = [];

  for (const ub of URBAN_BOXES) {
    const ubb = `${ub.s},${ub.w},${ub.n},${ub.e}`;
    const uQl = `[out:json][timeout:25];
(
  way["highway"~"^(residential|living_street|unclassified|service)$"]["service"!="driveway"]["service"!="parking_aisle"](${ubb});
  way["building"](${ubb});
);
out geom;`;
    const uEls = await queryOverpass(uQl, `urban:${ub.name}`);
    let bCount = 0;
    const bLimit = ub.name.includes("centro") || ub.name.includes("vila") ? 420 : 180;

    for (const el of uEls) {
      const tags = el.tags || {};
      const pts = extractGeometry(el);
      if (pts.length < 2) continue;

      if (tags.highway) {
        const s = simplify(pts, 0.00018);
        if (s.length >= 2) {
          urbanRoads.push({
            id: el.id,
            cls: "local",
            name: tags.name || "",
            offroad: false,
            pts: s
          });
        }
      } else if (tags.building && pts.length >= 4 && bCount < bLimit) {
        const s = simplify(pts, 0.00004);
        if (s.length >= 4 && s.length <= 12) {
          const levels = parseFloat(tags["building:levels"] || "0");
          const hRaw = parseFloat((tags.height || "").replace(/[^\d.]/g, ""));
          const heightM = !Number.isNaN(hRaw) && hRaw > 2
            ? Math.min(28, Math.round(hRaw))
            : levels > 0
            ? Math.min(24, Math.round(levels * 3.4))
            : (el.id % 3 === 0 ? 7 : el.id % 3 === 1 ? 5 : 9);
          buildings.push({
            id: el.id,
            h: heightM,
            pts: s.slice(0, -1) // omit duplicate closing vertex to save space
          });
          bCount++;
        }
      }
    }
  }

  // Classify main roads & mark Estrada de Castelhanos explicitly as offroad: true
  const roads = [];
  const seenRoadIds = new Set();
  for (const el of mainRoadEls) {
    if (seenRoadIds.has(el.id)) continue;
    seenRoadIds.add(el.id);
    const tags = el.tags || {};
    const pts = simplify(extractGeometry(el), 0.00022);
    if (pts.length < 2) continue;

    const name = tags.name || "";
    const surface = (tags.surface || "").toLowerCase();
    const isCastelhanos =
      /castelhanos/i.test(name) ||
      tags.highway === "track" ||
      surface === "unpaved" ||
      surface === "dirt" ||
      surface === "mud" ||
      surface === "gravel";

    const cls = isCastelhanos
      ? "offroad"
      : tags.highway === "trunk" || tags.highway === "primary"
      ? "primary"
      : "secondary";

    roads.push({
      id: el.id,
      cls,
      name,
      offroad: isCastelhanos,
      pts
    });
  }
  for (const r of urbanRoads) {
    if (!seenRoadIds.has(r.id)) {
      seenRoadIds.add(r.id);
      roads.push(r);
    }
  }

  // Ensure canonical ferry crossing polyline exists
  const ferryRoute =
    ferryWays.find((w) => w.length >= 2) || [
      [-23.8124, -45.3982],
      [-23.8136, -45.3831],
      [-23.8147, -45.3679]
    ];

  // Curated Atlantic Forest (Mata Atlântica) canopy cluster seeds on Ilhabela & Serra do Mar hills
  // (placed cleanly inside real forested zones of Parque Estadual de Ilhabela & Serra do Mar)
  const forestClusters = [
    // Parque Estadual de Ilhabela (interior mountain forest)
    [-23.792, -45.332], [-23.804, -45.324], [-23.816, -45.316], [-23.828, -45.330],
    [-23.840, -45.342], [-23.852, -45.356], [-23.835, -45.368], [-23.802, -45.346],
    [-23.776, -45.335], [-23.758, -45.344], [-23.744, -45.348], [-23.855, -45.318],
    [-23.868, -45.332], [-23.878, -45.358], [-23.865, -45.388], [-23.848, -45.398],
    [-23.824, -45.348], [-23.790, -45.350], [-23.812, -45.335], [-23.842, -45.315],
    [-23.872, -45.308], [-23.888, -45.340], [-23.896, -45.365], [-23.830, -45.310],
    // Serra do Mar slopes behind São Sebastião, Maresias & Juquehy
    [-23.788, -45.424], [-23.772, -45.448], [-23.782, -45.475], [-23.768, -45.512],
    [-23.764, -45.548], [-23.758, -45.588], [-23.746, -45.622], [-23.802, -45.445],
    [-23.796, -45.492], [-23.778, -45.535], [-23.752, -45.565], [-23.742, -45.485]
  ];

  const snapshot = {
    meta: {
      regionId: "region0-ss-ilhabela",
      source: "OpenStreetMap Overpass API (real geographic snapshot)",
      fetchedAtUtc: new Date().toISOString(),
      bbox: BBOX,
      counts: {
        landmasses: landmasses.length,
        beaches: beaches.length,
        parks: parks.length,
        roads: roads.length,
        offroadSegments: roads.filter((r) => r.offroad).length,
        buildings: buildings.length
      }
    },
    ferryRoute,
    landmasses,
    beaches,
    parks,
    forestClusters,
    roads,
    buildings,
    anchors: passport.stamps.map((s) => ({
      id: s.id,
      name: s.name,
      lat: s.lat,
      lon: s.lon,
      zone: s.zone,
      requiresOffroad: s.requiresOffroad
    }))
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const jsonText = JSON.stringify(snapshot);
  fs.writeFileSync(OUT_FILE, jsonText, "utf8");
  const sizeKb = (Buffer.byteLength(jsonText, "utf8") / 1024).toFixed(1);
  console.log(`[fetch-region0] Saved ${OUT_FILE} (${sizeKb} KB)`);
  console.log(`[fetch-region0] Summary:`, JSON.stringify(snapshot.meta.counts));
}

main().catch((err) => {
  console.error("[fetch-region0] FATAL:", err);
  process.exit(1);
});
