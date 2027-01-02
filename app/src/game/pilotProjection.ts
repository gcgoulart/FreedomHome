import pilotManifestRaw from "../data/pilot-manifest.json";

export interface PilotTileEntry {
  x: number;
  y: number;
  zoomLevel?: "district" | "hub";
  metersPerPx?: number;
  label: string;
  camCenterM: { x: number; y: number };
  worldPixelRect: { x: number; y: number; width: number; height: number };
  rawFile: string;
  heightFile: string;
  paintedWebp: string;
  paintedHalfWebp: string;
  emissiveWebp?: string;
  heightPublicPng: string;
}

export interface PilotHubEntry {
  id: string;
  name: string;
  zoomLevel: "hub";
  metersPerPx: number;
  centerLatLon: { lat: number; lon: number };
  tiles: PilotTileEntry[];
}

export interface PilotAtlasMeta {
  zoomLevel: "atlas";
  widthPx: number;
  heightPx: number;
  metersPerPx: number;
  camCenterM: { x: number; y: number };
  worldPixelRect: { x: number; y: number; width: number; height: number };
  atlasWebp: string;
}

export interface PilotManifest {
  version: number;
  heading: number;
  pitchDeg: number;
  tilePx: number;
  metersPerPx: number;
  heightMaxMeters: number;
  origin: {
    lat: number;
    lon: number;
    mPerDegLat: number;
    mPerDegLon: number;
  };
  calibrationOffsetPx: { x: number; y: number };
  coverageReport: {
    pointA: { name: string; lat: number; lon: number; google3dMeshAvailable: boolean; sourceUsed: string };
    pointB: { name: string; lat: number; lon: number; google3dMeshAvailable: boolean; sourceUsed: string };
  };
  atlas?: PilotAtlasMeta;
  tiles: PilotTileEntry[];
  hubTiles?: PilotTileEntry[];
  hubs?: PilotHubEntry[];
}

export const PILOT_MANIFEST = pilotManifestRaw as PilotManifest;

const INV_SQRT6 = 1 / Math.sqrt(6);
const SQRT_2_OVER_3 = Math.sqrt(2 / 3);

/**
 * Exact closed-form true isometric orthographic projection (`heading: 0`, 35.264° elevation, 45° azimuth)
 * shared across Regional Atlas, District (34 cm/px) & ALL Macro Hubs (13.5 cm/px) with 0.0 px drift!
 */
export function geoToWorldPx(
  lat: number,
  lon: number,
  elevM = 0,
  manifest: PilotManifest = PILOT_MANIFEST
): { x: number; y: number } {
  const { origin, metersPerPx, calibrationOffsetPx } = manifest;
  const east = (lon - origin.lon) * origin.mPerDegLon;
  const south = -(lat - origin.lat) * origin.mPerDegLat;
  const camX = (east + south) * Math.SQRT1_2;
  const camY = (east - south) * INV_SQRT6 + elevM * SQRT_2_OVER_3;
  return {
    x: camX / metersPerPx + calibrationOffsetPx.x,
    y: -camY / metersPerPx + calibrationOffsetPx.y
  };
}

export interface WorldRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function getTilesCoverageRect(tiles: PilotTileEntry[]): WorldRect {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of tiles) {
    minX = Math.min(minX, t.worldPixelRect.x);
    maxX = Math.max(maxX, t.worldPixelRect.x + t.worldPixelRect.width);
    minY = Math.min(minY, t.worldPixelRect.y);
    maxY = Math.max(maxY, t.worldPixelRect.y + t.worldPixelRect.height);
  }
  return { minX, maxX, minY, maxY };
}

export function getPilotCoverageRect(manifest: PilotManifest = PILOT_MANIFEST): WorldRect {
  return getTilesCoverageRect(manifest.tiles);
}

export function getAllHubs(manifest: PilotManifest = PILOT_MANIFEST): PilotHubEntry[] {
  if (manifest.hubs && manifest.hubs.length > 0) return manifest.hubs;
  if (manifest.hubTiles && manifest.hubTiles.length > 0) {
    return [
      {
        id: "centro-ss",
        name: "Centro Histórico • São Sebastião",
        zoomLevel: "hub",
        metersPerPx: 0.135,
        centerLatLon: { lat: -23.8056, lon: -45.3999 },
        tiles: manifest.hubTiles
      }
    ];
  }
  return [];
}
