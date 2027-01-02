import { useEffect, useRef } from "react";
import {
  Application,
  Assets,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
  Texture,
  TextureStyle
} from "pixi.js";
import osmRaw from "../data/region0-osm.json";
import passportRaw from "../data/passport-region0.json";
import type { AtmosphereMode } from "./cabinConfig";
import { PALETTE } from "../palette/masterPalette";
import type {
  ActiveTrip,
  OsmRegionSnapshot,
  PassportRegionData,
  PassportStamp,
  PlannedRoute
} from "../types/game";
import {
  loadVehicleSheet,
  vectorToDirection8,
  type LoadedVehicleSheet
} from "./vehicles/vehicleSheet";
import {
  geoToWorldPx,
  getAllHubs,
  getPilotCoverageRect,
  getTilesCoverageRect,
  PILOT_MANIFEST,
  type PilotHubEntry,
  type PilotTileEntry,
  type WorldRect
} from "./pilotProjection";
import {
  loadTileGroupFake3d,
  type TileGroupFake3d
} from "./heightmapSampler";
import { evaluateTripAtUtc } from "../services/travelClock";

const osmData = osmRaw as unknown as OsmRegionSnapshot;
const passportData = passportRaw as PassportRegionData;

function hexNum(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createRadialGlowTexture(size: number, stops: Array<[number, string]>): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = Texture.from(canvas);
  tex.source.scaleMode = "linear";
  return tex;
}

function createHeadlightConeTexture(w: number, h: number): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const cy = h * 0.5;

  const drawBeam = (originY: number, spreadY: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(4, originY - 2);
    ctx.lineTo(w - 2, originY - spreadY);
    ctx.lineTo(w - 2, originY + spreadY);
    ctx.lineTo(4, originY + 2);
    ctx.closePath();
    const grad = ctx.createLinearGradient(4, originY, w - 2, originY);
    grad.addColorStop(0.0, "rgba(255, 244, 198, 0.95)");
    grad.addColorStop(0.28, "rgba(255, 228, 158, 0.65)");
    grad.addColorStop(0.68, "rgba(242, 166, 90, 0.24)");
    grad.addColorStop(1.0, "rgba(242, 166, 90, 0.0)");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  };

  drawBeam(cy - 4.5, h * 0.34);
  drawBeam(cy + 4.5, h * 0.34);

  const core = ctx.createRadialGradient(8, cy, 0, 8, cy, 14);
  core.addColorStop(0, "rgba(255, 248, 220, 0.95)");
  core.addColorStop(0.5, "rgba(255, 228, 158, 0.45)");
  core.addColorStop(1, "rgba(242, 166, 90, 0.0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 24, h);

  const tex = Texture.from(canvas);
  tex.source.scaleMode = "linear";
  return tex;
}

interface LazyTileBundle {
  id: string;
  rect: WorldRect;
  urls: string[];
  state: "unloaded" | "loading" | "loaded";
  tilesContainer: Container;
  occluderContainer: Container;
  emissiveContainer: Container;
  sprites: Array<{ tile: PilotTileEntry; sprite: Sprite; fullTex: Texture; halfTex: Texture }>;
  occluderSprites: Sprite[];
  fake3d: TileGroupFake3d | null;
}

interface MapStageProps {
  atmosphere: AtmosphereMode;
  isRaining?: boolean;
  vanLat: number;
  vanLon: number;
  vanHeadingVec: [number, number];
  activeTrip: ActiveTrip | null;
  previewRoute: PlannedRoute | null;
  collectedStampIds: string[];
  selectedStampId: string | null;
  offroadKitInstalled: boolean;
  tiltShiftEnabled: boolean;
  centerVanSignal: number;
  overviewSignal: number;
  pilotFocusSignal: number;
  hubFocusReq: { hubId: string; seq: number };
  initialFocus?: "overview" | "van" | "pilot" | "pier" | "hub";
  initialHubId?: string;
  initialZoom?: number;
  onSelectStamp: (stamp: PassportStamp) => void;
}

export function MapStage(props: MapStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const rebuildThemeRef = useRef<(() => void) | null>(null);
  const syncDynamicRef = useRef<(() => void) | null>(null);
  const centerOnVanRef = useRef<((zoom?: number) => void) | null>(null);
  const fitOverviewRef = useRef<(() => void) | null>(null);
  const focusPilotRef = useRef<((zoom?: number) => void) | null>(null);
  const focusHubRef = useRef<((hubId?: string, zoom?: number) => void) | null>(null);

  useEffect(() => {
    rebuildThemeRef.current?.();
  }, [props.atmosphere, props.offroadKitInstalled]);

  useEffect(() => {
    syncDynamicRef.current?.();
  }, [
    props.vanLat,
    props.vanLon,
    props.vanHeadingVec,
    props.activeTrip,
    props.previewRoute,
    props.collectedStampIds,
    props.selectedStampId,
    props.offroadKitInstalled
  ]);

  useEffect(() => {
    if (props.centerVanSignal > 0) centerOnVanRef.current?.(2.25);
  }, [props.centerVanSignal]);

  useEffect(() => {
    if (props.overviewSignal > 0) fitOverviewRef.current?.();
  }, [props.overviewSignal]);

  useEffect(() => {
    if (props.pilotFocusSignal > 0) focusPilotRef.current?.(1.0);
  }, [props.pilotFocusSignal]);

  useEffect(() => {
    if (props.hubFocusReq.seq > 0) focusHubRef.current?.(props.hubFocusReq.hubId);
  }, [props.hubFocusReq]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let initialized = false;
    let app: Application | null = null;
    let cleanupListeners: (() => void) | null = null;

    TextureStyle.defaultOptions.scaleMode = "nearest";

    const init = async () => {
      const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
      app = new Application();
      await app.init({
        resizeTo: host,
        antialias: false,
        roundPixels: true,
        resolution: dpr,
        autoDensity: true,
        preference: "webgl",
        preserveDrawingBuffer: true,
        backgroundColor: PALETTE.sky2
      });
      initialized = true;
      if (disposed) {
        app.destroy(true);
        return;
      }

      app.canvas.style.width = "100%";
      app.canvas.style.height = "100%";
      app.canvas.style.display = "block";
      app.canvas.style.touchAction = "none";
      host.innerHTML = "";
      host.appendChild(app.canvas);

      // --- Startup loads ONLY lightweight sprites + Regional Atlas! Macro Hubs load ON-DEMAND via viewport culling! ---
      const atlasUrls = PILOT_MANIFEST.atlas ? [PILOT_MANIFEST.atlas.atlasWebp] : [];
      const [, vehicleSheet]: [unknown, LoadedVehicleSheet] = await Promise.all([
        Assets.load([
          "/sprites/map_ferry.png",
          "/sprites/map_tree_a.png",
          "/sprites/map_tree_b.png",
          "/sprites/shadow_small.png",
          ...atlasUrls
        ]),
        loadVehicleSheet()
      ]);
      if (disposed) return;

      const tex = (url: string): Texture => {
        const t = Assets.get<Texture>(url);
        t.source.scaleMode = "nearest";
        return t;
      };

      const warmLampTex = createRadialGlowTexture(48, [
        [0, "rgba(255, 241, 184, 0.92)"],
        [0.35, "rgba(249, 190, 89, 0.42)"],
        [1, "rgba(235, 148, 56, 0.0)"]
      ]);
      const headlightConeTex = createHeadlightConeTexture(110, 60);

      // --- Layer 0: Organic Multi-Phase Procedural Pixel-Art Ocean (jittered wavelets, ZERO grid alignment!) ---
      const oceanBgLayer = new Graphics();
      const oceanWavesLayer = new Graphics();
      const wavelets = Array.from({ length: 165 }, (_, i) => ({
        // Golden-ratio quasirandom scatter + jitter -> organic distribution with zero repeating rows/columns!
        u: (i * 0.6180339887 + hash1(i * 13.7) * 0.14) % 1,
        v: (i / 165 + hash1(i * 29.3) * 0.04) % 1,
        len: 7 + Math.round(hash1(i * 7.1) * 16),
        thick: hash1(i * 19.9) > 0.72 ? 2 : 1.5,
        baseAlpha: 0.16 + hash1(i * 41.3) * 0.28,
        speed: 0.45 + hash1(i * 53.1) * 0.95,
        drift: 3.5 + hash1(i * 71.7) * 5.5,
        phase: hash1(i * 97.3) * Math.PI * 2,
        bright: hash1(i * 113.1) > 0.62
      }));
      app.stage.addChild(oceanBgLayer, oceanWavesLayer);

      // --- World Container (orthographic locked heading: 0, exact shared lat/lon projection!) ---
      const world = new Container();
      app.stage.addChild(world);

      const coastalDepthLayer = new Graphics();
      const regionalContainer = new Container();
      const terrainLayer = new Graphics();
      const roadsLayer = new Graphics();
      const ferryLaneLayer = new Graphics();
      const buildingsLayer = new Graphics();
      const nightWindowsLayer = new Graphics();
      const forestLayer = new Container();
      regionalContainer.addChild(terrainLayer, buildingsLayer, nightWindowsLayer, forestLayer);

      // Tier 1: Regional Illustrated Atlas (`atlas_region0.webp`, alpha-cut ocean!)
      const atlasLayer = new Container();
      let atlasSprite: Sprite | null = null;
      if (PILOT_MANIFEST.atlas) {
        const at = PILOT_MANIFEST.atlas;
        atlasSprite = new Sprite(tex(at.atlasWebp));
        atlasSprite.x = at.worldPixelRect.x;
        atlasSprite.y = at.worldPixelRect.y;
        atlasSprite.width = at.worldPixelRect.width;
        atlasSprite.height = at.worldPixelRect.height;
        atlasLayer.addChild(atlasSprite);
      }

      // Tier 2 (District v2.1) & Tier 3 (ALL Macro Hubs v2.2/v2.3) Lazy-Loaded GPU Layer Roots!
      const districtTilesRoot = new Container();
      const hubsTilesRoot = new Container();
      const routeLayer = new Graphics();
      const lifeLayer = new Container();
      const actorLayer = new Container();
      const districtOccluderRoot = new Container();
      const hubsOccluderRoot = new Container();
      const districtEmissiveRoot = new Container();
      const hubsEmissiveRoot = new Container();
      const offroadBadgeLayer = new Container();
      const screenMarkersLayer = new Container();

      world.addChild(
        coastalDepthLayer,
        regionalContainer,
        atlasLayer,
        roadsLayer,
        ferryLaneLayer,
        districtTilesRoot,
        hubsTilesRoot,
        routeLayer,
        lifeLayer,
        actorLayer,
        districtOccluderRoot,
        hubsOccluderRoot,
        districtEmissiveRoot,
        hubsEmissiveRoot,
        offroadBadgeLayer
      );

      const stormRainLayer = new Graphics();
      const sunsetWarmWash = new Graphics();
      sunsetWarmWash.blendMode = "add";
      app.stage.addChild(sunsetWarmWash, stormRainLayer, screenMarkersLayer);

      // --- Lazy-Load Bundle Registry (District + ALL Registered Macro Hubs!) ---
      const pilotRect = getPilotCoverageRect(PILOT_MANIFEST);
      const allHubs: PilotHubEntry[] = getAllHubs(PILOT_MANIFEST);
      const hasAtlas = Boolean(PILOT_MANIFEST.atlas);

      let currentTileTint = 0xfff5e6;
      let currentNightStrength = 0;

      const createBundle = (
        id: string,
        tiles: PilotTileEntry[],
        tRoot: Container,
        oRoot: Container,
        eRoot: Container
      ): LazyTileBundle => {
        const tilesContainer = new Container();
        const occluderContainer = new Container();
        const emissiveContainer = new Container();
        tilesContainer.visible = false;
        occluderContainer.visible = false;
        emissiveContainer.visible = false;
        tRoot.addChild(tilesContainer);
        oRoot.addChild(occluderContainer);
        eRoot.addChild(emissiveContainer);
        const urls = tiles.flatMap((t) => [
          t.paintedWebp,
          t.paintedHalfWebp,
          t.emissiveWebp ?? `/pilot-tiles/emissive_${t.x}_${t.y}.webp`
        ]);
        return {
          id,
          rect: getTilesCoverageRect(tiles),
          urls,
          state: "unloaded",
          tilesContainer,
          occluderContainer,
          emissiveContainer,
          sprites: [],
          occluderSprites: [],
          fake3d: null
        };
      };

      const districtBundle = createBundle(
        "district",
        PILOT_MANIFEST.tiles,
        districtTilesRoot,
        districtOccluderRoot,
        districtEmissiveRoot
      );

      const hubBundles = new Map<string, { hub: PilotHubEntry; bundle: LazyTileBundle }>();
      for (const hub of allHubs) {
        hubBundles.set(hub.id, {
          hub,
          bundle: createBundle(hub.id, hub.tiles, hubsTilesRoot, hubsOccluderRoot, hubsEmissiveRoot)
        });
      }

      const loadBundleAsync = async (bundle: LazyTileBundle, tiles: PilotTileEntry[]): Promise<void> => {
        if (bundle.state !== "unloaded") return;
        bundle.state = "loading";
        try {
          const [, fake3d] = await Promise.all([
            Assets.load(bundle.urls),
            loadTileGroupFake3d(tiles, PILOT_MANIFEST.heightMaxMeters)
          ]);
          if (disposed || bundle.state !== "loading") {
            fake3d.dispose();
            return;
          }

          bundle.sprites = [];
          bundle.occluderSprites = [];
          for (const tile of tiles) {
            const fullTex = tex(tile.paintedWebp);
            const halfTex = tex(tile.paintedHalfWebp);
            const sp = new Sprite(fullTex);
            sp.x = tile.worldPixelRect.x;
            sp.y = tile.worldPixelRect.y;
            sp.width = tile.worldPixelRect.width;
            sp.height = tile.worldPixelRect.height;
            sp.tint = currentTileTint;
            bundle.tilesContainer.addChild(sp);
            bundle.sprites.push({ tile, sprite: sp, fullTex, halfTex });

            const emUrl = tile.emissiveWebp ?? `/pilot-tiles/emissive_${tile.x}_${tile.y}.webp`;
            const emSp = new Sprite(tex(emUrl));
            emSp.blendMode = "add";
            emSp.x = tile.worldPixelRect.x;
            emSp.y = tile.worldPixelRect.y;
            emSp.width = tile.worldPixelRect.width;
            emSp.height = tile.worldPixelRect.height;
            bundle.emissiveContainer.addChild(emSp);
          }

          for (const entry of fake3d.occluderTextures) {
            const sp = new Sprite(entry.texture);
            sp.x = entry.tile.worldPixelRect.x;
            sp.y = entry.tile.worldPixelRect.y;
            sp.width = entry.tile.worldPixelRect.width;
            sp.height = entry.tile.worldPixelRect.height;
            sp.tint = currentTileTint;
            bundle.occluderContainer.addChild(sp);
            bundle.occluderSprites.push(sp);
          }

          bundle.fake3d = fake3d;
          bundle.state = "loaded";
          applySemanticZoomRef?.();
        } catch {
          bundle.state = "unloaded";
        }
      };

      const unloadBundle = (bundle: LazyTileBundle) => {
        if (bundle.state !== "loaded") return;
        bundle.state = "unloaded";
        bundle.tilesContainer.visible = false;
        bundle.occluderContainer.visible = false;
        bundle.emissiveContainer.visible = false;
        bundle.tilesContainer.removeChildren().forEach((c) => c.destroy());
        bundle.occluderContainer.removeChildren().forEach((c) => c.destroy());
        bundle.emissiveContainer.removeChildren().forEach((c) => c.destroy());
        bundle.sprites = [];
        bundle.occluderSprites = [];
        bundle.fake3d?.dispose();
        bundle.fake3d = null;
        // Release GPU WebP textures when hub is culled off-screen!
        Assets.unload(bundle.urls).catch(() => {});
      };

      const sampleLoadedHeightMeters = (worldX: number, worldY: number): number => {
        for (const { bundle } of hubBundles.values()) {
          if (bundle.state === "loaded" && bundle.fake3d) {
            const r = bundle.rect;
            if (worldX >= r.minX && worldX <= r.maxX && worldY >= r.minY && worldY <= r.maxY) {
              return bundle.fake3d.sampleHeightMeters(worldX, worldY);
            }
          }
        }
        if (districtBundle.state === "loaded" && districtBundle.fake3d) {
          return districtBundle.fake3d.sampleHeightMeters(worldX, worldY);
        }
        return 0;
      };

      // Pre-project regional OSM geometry using the EXACT shared orthographic matrix!
      const isInsidePilot = (x: number, y: number, pad = 20) =>
        x >= pilotRect.minX - pad &&
        x <= pilotRect.maxX + pad &&
        y >= pilotRect.minY - pad &&
        y <= pilotRect.maxY + pad;
      const isInsideAtlas = (x: number, y: number) => {
        if (!PILOT_MANIFEST.atlas) return false;
        const r = PILOT_MANIFEST.atlas.worldPixelRect;
        return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
      };

      const projectedLand = osmData.landmasses.map((lm) => ({
        kind: lm.kind,
        flat: lm.pts.flatMap(([lat, lon]) => {
          const p = geoToWorldPx(lat, lon);
          return [p.x, p.y];
        })
      }));
      const projectedBeaches = osmData.beaches.map((b) => ({
        closed: b.closed,
        pts: b.pts.map(([lat, lon]) => geoToWorldPx(lat, lon))
      }));
      const projectedParks = osmData.parks.map((pk) =>
        pk.pts.flatMap(([lat, lon]) => {
          const p = geoToWorldPx(lat, lon);
          return [p.x, p.y];
        })
      );
      const projectedRoads = osmData.roads
        .map((r) => ({
          cls: r.cls,
          offroad: r.offroad,
          pts: r.pts.map(([lat, lon]) => geoToWorldPx(lat, lon))
        }))
        .filter((r) => !r.pts.every((p) => isInsidePilot(p.x, p.y, -10)));
      const projectedBuildings = osmData.buildings
        .map((b) => {
          const pts = b.pts.map(([lat, lon]) => geoToWorldPx(lat, lon));
          let cx = 0;
          let cy = 0;
          for (const p of pts) {
            cx += p.x;
            cy += p.y;
          }
          cx /= pts.length;
          cy /= pts.length;
          return { id: b.id, pts, cx, cy, heightPx: Math.max(8, Math.min(34, Math.round(b.h * 2.2))) };
        })
        .filter((b) => !isInsidePilot(b.cx, b.cy, 25) && !isInsideAtlas(b.cx, b.cy))
        .sort((a, b) => a.cy - b.cy);
      const projectedFerry = osmData.ferryRoute.map(([lat, lon]) => geoToWorldPx(lat, lon));

      const treeSprites: Sprite[] = [];
      osmData.forestClusters.forEach(([lat, lon], idx) => {
        const pt = geoToWorldPx(lat, lon);
        if (isInsidePilot(pt.x, pt.y, 45) || isInsideAtlas(pt.x, pt.y)) return;
        const sp = new Sprite(tex(idx % 2 === 0 ? "/sprites/map_tree_a.png" : "/sprites/map_tree_b.png"));
        sp.anchor.set(0.5, 0.85);
        sp.x = Math.round(pt.x);
        sp.y = Math.round(pt.y);
        sp.scale.set(3.8);
        forestLayer.addChild(sp);
        treeSprites.push(sp);
      });

      // --- Life on the Map (District waterfront avenue cars + open-water boats) ---
      const ambientCars = [
        {
          pts: [{ x: -690, y: 256 }, { x: -160, y: 256 }, { x: 480, y: 254 }],
          color: hexNum(PALETTE.terra3),
          speed: 0.055,
          phase: 0.14,
          container: new Container(),
          body: new Graphics(),
          headlight: new Sprite(headlightConeTex)
        },
        {
          pts: [{ x: 520, y: 249 }, { x: -160, y: 250 }, { x: -720, y: 250 }],
          color: hexNum(PALETTE.cream5),
          speed: 0.048,
          phase: 0.68,
          container: new Container(),
          body: new Graphics(),
          headlight: new Sprite(headlightConeTex)
        }
      ];
      for (const car of ambientCars) {
        car.headlight.anchor.set(0.06, 0.5);
        car.headlight.blendMode = "add";
        car.headlight.width = 40;
        car.headlight.height = 22;
        car.headlight.x = 5;
        car.headlight.alpha = 0.72;
        car.body.roundRect(-6, -3.5, 12, 7, 2).fill(car.color).stroke({ color: hexNum(PALETTE.selSlate), width: 1 });
        car.body.rect(-2, -2, 4, 4).fill(hexNum(PALETTE.sky3));
        car.container.addChild(car.headlight, car.body);
        lifeLayer.addChild(car.container);
      }

      const ambientBoats = [
        {
          base: { x: 830, y: -150 },
          rx: 42,
          ry: 18,
          speed: 0.15,
          phase: 0.4,
          container: new Container(),
          hull: new Graphics(),
          navLight: new Sprite(warmLampTex)
        },
        {
          base: { x: 465, y: -42 },
          rx: 32,
          ry: 14,
          speed: 0.18,
          phase: 2.1,
          container: new Container(),
          hull: new Graphics(),
          navLight: new Sprite(warmLampTex)
        }
      ];
      for (const boat of ambientBoats) {
        boat.hull
          .ellipse(0, 3, 10, 4)
          .fill({ color: hexNum(PALETTE.sky5), alpha: 0.45 })
          .poly([-8, 0, 8, 0, 5, 4, -6, 4])
          .fill(hexNum(PALETTE.cream5))
          .stroke({ color: hexNum(PALETTE.sky1), width: 1 })
          .poly([0, -9, 5, -1, 0, -1])
          .fill(hexNum(PALETTE.amber4));
        boat.navLight.anchor.set(0.5, 0.5);
        boat.navLight.blendMode = "add";
        boat.navLight.width = 22;
        boat.navLight.height = 22;
        boat.navLight.y = -2;
        boat.navLight.alpha = 0.78;
        boat.container.addChild(boat.hull, boat.navLight);
        lifeLayer.addChild(boat.container);
      }

      // Dynamic Ferry Sprite (strictly open-channel crossing only — ZERO pier overlap!)
      const ferrySprite = new Sprite(tex("/sprites/map_ferry.png"));
      ferrySprite.anchor.set(0.5, 0.6);
      ferrySprite.visible = false;
      const ferryNavLight = new Sprite(warmLampTex);
      ferryNavLight.anchor.set(0.5, 0.5);
      ferryNavLight.blendMode = "add";
      ferryNavLight.width = 48;
      ferryNavLight.height = 36;
      ferryNavLight.alpha = 0.85;
      ferryNavLight.visible = false;
      actorLayer.addChild(ferrySprite, ferryNavLight);

      // Motorhome (Modular 8-dir sheet) + Fake 3D shadow + Night Conical Headlights & Taillights
      const vanShadow = new Sprite(tex("/sprites/shadow_small.png"));
      vanShadow.anchor.set(0.5, 0.5);
      vanShadow.blendMode = "multiply";
      vanShadow.alpha = 0.62;
      actorLayer.addChild(vanShadow);

      const vanHeadlights = new Sprite(headlightConeTex);
      vanHeadlights.anchor.set(0.06, 0.5);
      vanHeadlights.blendMode = "add";
      vanHeadlights.alpha = 0.92;
      vanHeadlights.visible = false;
      actorLayer.addChild(vanHeadlights);

      const vanTaillights = new Graphics();
      vanTaillights
        .circle(0, -4.5, 3.2)
        .fill({ color: hexNum(PALETTE.terra4), alpha: 0.45 })
        .circle(0, 4.5, 3.2)
        .fill({ color: hexNum(PALETTE.terra4), alpha: 0.45 })
        .circle(0, -4.5, 1.5)
        .fill(hexNum(PALETTE.terra4))
        .circle(0, 4.5, 1.5)
        .fill(hexNum(PALETTE.terra4));
      vanTaillights.blendMode = "add";
      vanTaillights.visible = false;
      actorLayer.addChild(vanTaillights);

      const vanSprite = new Sprite(vehicleSheet.textures.SE);
      vanSprite.anchor.set(vehicleSheet.meta.anchorX, vehicleSheet.meta.anchorY);
      actorLayer.addChild(vanSprite);

      // Castelhanos Off-road visual lock badge
      const castelhanosGatePt = geoToWorldPx(-23.833, -45.326);
      const offroadBadge = new Container();
      offroadBadge.x = castelhanosGatePt.x;
      offroadBadge.y = castelhanosGatePt.y;
      const offroadBadgeBg = new Graphics();
      offroadBadgeBg
        .roundRect(-48, -11, 96, 22, 6)
        .fill({ color: hexNum(PALETTE.selWood), alpha: 0.92 })
        .stroke({ color: hexNum(PALETTE.amber3), width: 1.5 });
      const offroadBadgeLabel = new Text({
        text: "🔒 Off-road 90%",
        style: new TextStyle({
          fontFamily: "system-ui, sans-serif",
          fontSize: 10,
          fontWeight: "700",
          fill: PALETTE.amber4
        })
      });
      offroadBadgeLabel.anchor.set(0.5, 0.5);
      offroadBadge.addChild(offroadBadgeBg, offroadBadgeLabel);
      offroadBadgeLayer.addChild(offroadBadge);

      // Screen-Space Clamped & De-Overlapped Passport Markers
      let dragMoved = false;
      interface MarkerEntry {
        stamp: PassportStamp;
        worldPt: { x: number; y: number };
        container: Container;
        pinG: Graphics;
        labelContainer: Container;
        labelBg: Graphics;
        labelText: Text;
      }
      const markerEntries: MarkerEntry[] = [];
      for (const stamp of passportData.stamps) {
        const worldPt = geoToWorldPx(stamp.lat, stamp.lon);
        const c = new Container();
        c.eventMode = "static";
        c.cursor = "pointer";
        c.on("pointertap", () => {
          if (dragMoved) return;
          propsRef.current.onSelectStamp(stamp);
        });
        const pinG = new Graphics();
        const labelContainer = new Container();
        const labelBg = new Graphics();
        const labelText = new Text({
          text: stamp.name,
          style: new TextStyle({
            fontFamily: "system-ui, sans-serif",
            fontSize: 10,
            fontWeight: "700",
            fill: PALETTE.cream5
          })
        });
        labelText.anchor.set(0.5, 0.5);
        labelContainer.addChild(labelBg, labelText);
        c.addChild(pinG, labelContainer);
        screenMarkersLayer.addChild(c);
        markerEntries.push({ stamp, worldPt, container: c, pinG, labelContainer, labelBg, labelText });
      }

      let applySemanticZoomRef: (() => void) | null = null;

      // --- Synchronized Atmosphere Styling ---
      const rebuildTheme = () => {
        const mode = propsRef.current.atmosphere;
        const isNight = mode === "night";
        const isStorm = mode === "storm";

        // 1. Deep coastal ocean backdrop
        oceanBgLayer.clear();
        const seaCol = isNight ? hexNum(PALETTE.sky0) : isStorm ? hexNum(PALETTE.sky1) : hexNum(PALETTE.sky2);
        oceanBgLayer.rect(0, 0, app!.screen.width, app!.screen.height).fill(seaCol);

        // 2. Unified tint across Atlas, loaded District & ALL loaded Macro Hubs + sprites
        const tileTint = isNight ? 0x50679c : isStorm ? 0x677fa6 : 0xfff5e6;
        const spriteTint = isNight ? 0x6880b5 : isStorm ? 0x7c92b8 : 0xfff7eb;
        currentTileTint = tileTint;
        if (atlasSprite) atlasSprite.tint = tileTint;
        for (const p of districtBundle.sprites) p.sprite.tint = tileTint;
        for (const o of districtBundle.occluderSprites) o.tint = tileTint;
        for (const { bundle } of hubBundles.values()) {
          for (const h of bundle.sprites) h.sprite.tint = tileTint;
          for (const ho of bundle.occluderSprites) ho.tint = tileTint;
        }

        vanSprite.tint = spriteTint;
        ferrySprite.tint = spriteTint;
        for (const car of ambientCars) {
          car.body.tint = spriteTint;
          car.headlight.visible = isNight || isStorm;
        }
        for (const boat of ambientBoats) {
          boat.hull.tint = spriteTint;
          boat.navLight.visible = isNight || isStorm;
        }

        const lightsOn = isNight || isStorm;
        currentNightStrength = isNight ? 0.96 : isStorm ? 0.72 : 0;
        vanHeadlights.visible = lightsOn && vanSprite.visible;
        vanHeadlights.alpha = isNight ? 0.94 : 0.68;
        vanTaillights.visible = lightsOn && vanSprite.visible;
        ferryNavLight.visible = lightsOn && ferrySprite.visible;
        applySemanticZoomRef?.();

        sunsetWarmWash.clear();
        if (mode === "sunset") {
          sunsetWarmWash
            .rect(0, 0, app!.screen.width, app!.screen.height)
            .fill({ color: 0xf9be59, alpha: 0.045 });
        }

        // 3. Coastal turquoise shallows glow behind alpha-cut Regional Atlas
        coastalDepthLayer.clear();
        terrainLayer.clear();
        const depthGlowCol = isNight ? hexNum(PALETTE.sky2) : isStorm ? hexNum(PALETTE.sky3) : hexNum(PALETTE.sky4);
        const cliffCol = isNight ? hexNum(PALETTE.selSlate) : isStorm ? hexNum(PALETTE.sky0) : hexNum(PALETTE.wood1);
        const landCol = isNight ? hexNum(PALETTE.moss0) : isStorm ? hexNum(PALETTE.moss1) : hexNum(PALETTE.moss3);
        const shoreCol = isNight ? hexNum(PALETTE.oak1) : isStorm ? hexNum(PALETTE.oak2) : hexNum(PALETTE.wood5);

        for (const lm of projectedLand) {
          if (lm.flat.length < 6) continue;
          coastalDepthLayer.poly(lm.flat).stroke({ color: depthGlowCol, width: 950, alpha: 0.16, join: "round" });
          coastalDepthLayer.poly(lm.flat).stroke({ color: depthGlowCol, width: 320, alpha: 0.28, join: "round" });
          if (!hasAtlas) {
            const shifted = lm.flat.map((val, i) => (i % 2 === 1 ? val + 24 : val));
            terrainLayer.poly(shifted).fill(cliffCol);
            terrainLayer.poly(lm.flat).fill(landCol).stroke({ color: shoreCol, width: 10, join: "round" });
          }
        }
        if (!hasAtlas) {
          const parkCol = isNight ? hexNum(PALETTE.selInk) : hexNum(PALETTE.moss2);
          for (const flat of projectedParks) {
            if (flat.length >= 6) terrainLayer.poly(flat).fill({ color: parkCol, alpha: 0.7 });
          }
          const sandCol = isNight ? hexNum(PALETTE.oak2) : isStorm ? hexNum(PALETTE.oak3) : hexNum(PALETTE.wood6);
          for (const b of projectedBeaches) {
            if (b.pts.length < 2) continue;
            if (b.closed && b.pts.length >= 3) {
              terrainLayer.poly(b.pts.flatMap((p) => [p.x, p.y])).fill(sandCol);
            } else {
              terrainLayer.moveTo(b.pts[0].x, b.pts[0].y);
              for (let i = 1; i < b.pts.length; i++) terrainLayer.lineTo(b.pts[i].x, b.pts[i].y);
              terrainLayer.stroke({ color: sandCol, width: 14, cap: "round", join: "round" });
            }
          }
        }

        const treeTint = isNight ? 0x5c7299 : isStorm ? 0x7b92b5 : 0xffffff;
        for (const sp of treeSprites) sp.tint = treeTint;

        // 4. Clean Regional Highways & Castelhanos Off-Road Dirt Trail over Atlas
        roadsLayer.clear();
        const asphaltMain = isNight ? hexNum(PALETTE.metal1) : hexNum(PALETTE.cream3);
        const asphaltBorder = isNight ? hexNum(PALETTE.selInk) : hexNum(PALETTE.selSlate);
        const dirtCol = isNight ? hexNum(PALETTE.wood2) : hexNum(PALETTE.terra4);
        const dirtEdge = isNight ? hexNum(PALETTE.selWood) : hexNum(PALETTE.wood0);
        for (const cls of ["secondary", "offroad", "primary"] as const) {
          for (const road of projectedRoads) {
            if (road.cls !== cls || road.pts.length < 2) continue;
            const w = cls === "primary" ? 96 : cls === "offroad" ? 86 : 64;
            roadsLayer.moveTo(road.pts[0].x, road.pts[0].y);
            for (let i = 1; i < road.pts.length; i++) roadsLayer.lineTo(road.pts[i].x, road.pts[i].y);
            roadsLayer.stroke({ color: cls === "offroad" ? dirtEdge : asphaltBorder, width: w + 38, alpha: 0.45, cap: "round", join: "round" });
            roadsLayer.moveTo(road.pts[0].x, road.pts[0].y);
            for (let i = 1; i < road.pts.length; i++) roadsLayer.lineTo(road.pts[i].x, road.pts[i].y);
            roadsLayer.stroke({ color: cls === "offroad" ? dirtCol : asphaltMain, width: w, alpha: cls === "offroad" ? 0.85 : 0.72, cap: "round", join: "round" });
          }
        }

        // 5. Dashed Ferry Lane across São Sebastião Channel
        ferryLaneLayer.clear();
        if (projectedFerry.length >= 2) {
          const a = projectedFerry[0];
          const b = projectedFerry[projectedFerry.length - 1];
          const steps = 16;
          for (let i = 0; i < steps; i += 2) {
            const t0 = i / steps;
            const t1 = Math.min(1, (i + 1) / steps);
            ferryLaneLayer
              .moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0)
              .lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1)
              .stroke({ color: isNight ? hexNum(PALETTE.amber4) : hexNum(PALETTE.cream5), width: 110, alpha: 0.72 });
          }
        }

        buildingsLayer.clear();
        nightWindowsLayer.clear();
        for (const b of projectedBuildings) {
          const pts = b.pts;
          if (pts.length < 3) continue;
          const h = b.heightPx;
          buildingsLayer.poly(pts.flatMap((p) => [p.x, p.y - h])).fill(hexNum(PALETTE.terra3));
        }

        offroadBadge.visible = !propsRef.current.offroadKitInstalled;
      };

      // --- Camera State + Multi-Hub Semantic Zoom + Viewport Lazy Loading & Culling ---
      const MIN_ZOOM = 0.015;
      let camX = 0;
      let camY = 0;
      let camZoom = 2.35;

      const distToRect = (x: number, y: number, r: WorldRect) => {
        const dx = Math.max(r.minX - x, 0, x - r.maxX);
        const dy = Math.max(r.minY - y, 0, y - r.maxY);
        return Math.hypot(dx, dy);
      };

      const rectsIntersect = (a: WorldRect, b: WorldRect, pad = 0) =>
        a.minX - pad <= b.maxX && a.maxX + pad >= b.minX && a.minY - pad <= b.maxY && a.maxY + pad >= b.minY;

      // Soft max-zoom limit: unlocks 2.95x near ANY registered Macro Hub, 1.95x over District, 0.072x on raw Atlas mountains!
      const getMaxZoomAt = (cx: number, cy: number): number => {
        let best = 0.072;
        const dDistrict = distToRect(cx, cy, pilotRect);
        const distWeight = 1 - smoothstep(260, 1400, dDistrict);
        best = Math.max(best, 0.072 + (1.95 - 0.072) * distWeight);
        for (const { bundle } of hubBundles.values()) {
          const dHub = distToRect(cx, cy, bundle.rect);
          const hubWeight = 1 - smoothstep(220, 900, dHub);
          best = Math.max(best, 0.072 + (2.95 - 0.072) * hubWeight);
        }
        return best;
      };

      const applySemanticZoom = () => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        const viewRect: WorldRect = {
          minX: camX - (sw * 0.5) / camZoom,
          maxX: camX + (sw * 0.5) / camZoom,
          minY: camY - (sh * 0.5) / camZoom,
          maxY: camY + (sh * 0.5) / camZoom
        };

        // 1. Lazy-load / cull District (34 cm/px)
        const districtInView = rectsIntersect(districtBundle.rect, viewRect, 500);
        const districtAlpha = smoothstep(0.18, 0.46, camZoom);
        if (camZoom >= 0.14 && districtInView) {
          if (districtBundle.state === "unloaded") {
            void loadBundleAsync(districtBundle, PILOT_MANIFEST.tiles);
          }
        } else if (camZoom < 0.09 || !rectsIntersect(districtBundle.rect, viewRect, 3200)) {
          unloadBundle(districtBundle);
        }

        // 2. Lazy-load / cull ALL registered Macro Hubs (13.5 cm/px)
        let maxHubAlpha = 0;
        let centroHubAlpha = 0;
        for (const { hub, bundle } of hubBundles.values()) {
          const inView = rectsIntersect(bundle.rect, viewRect, 450);
          // Island hubs without a district intermediary crossfade smoothly directly from Regional Atlas!
          const isCentro = hub.id === "centro-ss";
          const alpha = isCentro ? smoothstep(0.85, 1.45, camZoom) : smoothstep(0.35, 0.95, camZoom);

          if (camZoom >= 0.16 && inView) {
            if (bundle.state === "unloaded") {
              void loadBundleAsync(bundle, hub.tiles);
            }
          } else if (camZoom < 0.10 || !rectsIntersect(bundle.rect, viewRect, 2800)) {
            unloadBundle(bundle);
          }

          if (bundle.state === "loaded") {
            bundle.tilesContainer.visible = alpha > 0.01 && inView;
            bundle.tilesContainer.alpha = alpha;
            bundle.occluderContainer.visible = alpha > 0.02 && inView;
            bundle.occluderContainer.alpha = alpha;
            bundle.emissiveContainer.visible = currentNightStrength > 0.01 && alpha > 0.02 && inView;
            bundle.emissiveContainer.alpha = currentNightStrength * alpha;
            for (const hs of bundle.sprites) {
              const targetTex = camZoom < 1.35 ? hs.halfTex : hs.fullTex;
              if (hs.sprite.texture !== targetTex) hs.sprite.texture = targetTex;
            }
            if (inView) {
              maxHubAlpha = Math.max(maxHubAlpha, alpha);
              if (isCentro) centroHubAlpha = alpha;
            }
          }
        }

        if (districtBundle.state === "loaded") {
          districtBundle.tilesContainer.visible = districtAlpha > 0.01 && districtInView;
          districtBundle.tilesContainer.alpha = districtAlpha;
          districtBundle.occluderContainer.visible = districtAlpha > 0.02 && centroHubAlpha < 0.98 && districtInView;
          districtBundle.occluderContainer.alpha = districtAlpha * (1 - centroHubAlpha);
          districtBundle.emissiveContainer.visible = currentNightStrength > 0.01 && districtAlpha > 0.02 && districtInView;
          districtBundle.emissiveContainer.alpha = currentNightStrength * districtAlpha * (1 - centroHubAlpha * 0.92);
          for (const ps of districtBundle.sprites) {
            const targetTex = camZoom < 0.45 ? ps.halfTex : ps.fullTex;
            if (ps.sprite.texture !== targetTex) ps.sprite.texture = targetTex;
          }
        }

        // Regional roads & ferry dashed line fade smoothly away as high-res tiles fade in!
        const tileCoverageAlpha = Math.max(districtAlpha, maxHubAlpha);
        const atlasOverlayAlpha = 1 - smoothstep(0.12, 0.38, Math.max(camZoom, tileCoverageAlpha));
        roadsLayer.visible = atlasOverlayAlpha > 0.02;
        roadsLayer.alpha = atlasOverlayAlpha;
        ferryLaneLayer.visible = atlasOverlayAlpha > 0.02;
        ferryLaneLayer.alpha = atlasOverlayAlpha;

        lifeLayer.visible = districtInView && camZoom >= 0.32 && centroHubAlpha < 0.85;
      };
      applySemanticZoomRef = applySemanticZoom;

      const applyCamera = () => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        const maxZ = getMaxZoomAt(camX, camY);
        camZoom = Math.max(MIN_ZOOM, Math.min(maxZ, camZoom));

        world.scale.set(camZoom);
        world.x = Math.round(sw * 0.5 - camX * camZoom);
        world.y = Math.round(sh * 0.5 - camY * camZoom);

        applySemanticZoom();

        // Screen-space clamped & vertically de-collided passport markers
        const padX = 14;
        const padTop = 58;
        const padBot = 58;
        const placedBoxes: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
        for (const m of markerEntries) {
          const sx = world.x + m.worldPt.x * camZoom;
          const sy = world.y + m.worldPt.y * camZoom;
          const inView = sx >= -40 && sx <= sw + 40 && sy >= -40 && sy <= sh + 40;
          m.container.visible = inView;
          if (!inView) continue;

          m.container.x = Math.round(sx);
          m.container.y = Math.round(sy);

          const showLabel = camZoom >= 0.012 || propsRef.current.selectedStampId === m.stamp.id;
          m.labelContainer.visible = showLabel;
          if (showLabel) {
            const halfW = Math.max(26, (m.labelText.width + 14) * 0.5);
            const clampedAbsX = Math.max(padX + halfW, Math.min(sw - padX - halfW, sx));
            let absY = Math.max(padTop + 12, Math.min(sh - padBot - 12, sy - 24));
            for (let tries = 0; tries < 4; tries++) {
              const hit = placedBoxes.find(
                (b) => clampedAbsX - halfW - 4 < b.x1 && clampedAbsX + halfW + 4 > b.x0 && absY - 10 < b.y1 && absY + 10 > b.y0
              );
              if (!hit) break;
              absY = absY <= hit.y0 + 9 ? Math.max(padTop + 12, hit.y0 - 11) : Math.min(sh - padBot - 12, hit.y1 + 11);
            }
            placedBoxes.push({ x0: clampedAbsX - halfW, x1: clampedAbsX + halfW, y0: absY - 9, y1: absY + 9 });
            m.labelContainer.x = Math.round(clampedAbsX - sx);
            m.labelContainer.y = Math.round(absY - sy);
          }
        }

        offroadBadge.scale.set(Math.max(0.75, Math.min(58, 1 / camZoom)));

        const vanScale = Math.max(0.56, Math.min(48, 1.38 / Math.pow(camZoom, 0.88)));
        vanSprite.scale.set(vanScale);
        vanShadow.scale.set(vanScale * 1.18);
        vanHeadlights.scale.set(vanScale * 0.78);
        vanTaillights.scale.set(vanScale * 0.78);
        ferrySprite.scale.set(Math.max(0.95, Math.min(42, 1.3 / Math.pow(camZoom, 0.85))));
      };

      const fitOverview = () => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        if (PILOT_MANIFEST.atlas) {
          const r = PILOT_MANIFEST.atlas.worldPixelRect;
          camX = r.x + r.width * 0.5;
          camY = r.y + r.height * 0.5;
          camZoom = Math.max(MIN_ZOOM, Math.min(0.065, Math.max(sw / r.width, sh / r.height)));
        } else {
          const focusPt = geoToWorldPx(-23.816, -45.392);
          camX = focusPt.x;
          camY = focusPt.y;
          camZoom = Math.max(0.08, Math.min(0.22, sw / 10800));
        }
        applyCamera();
      };

      const focusPilot = (targetZoom?: number) => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        camX = 0;
        camY = 20;
        camZoom = targetZoom ?? Math.max(0.62, Math.min(1.15, Math.max(sw / 2048, sh / 1024)));
        applyCamera();
      };

      const focusHub = (hubId = "centro-ss", targetZoom?: number) => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        const entry = hubBundles.get(hubId) ?? hubBundles.get("centro-ss") ?? Array.from(hubBundles.values())[0];
        if (entry) {
          const r = entry.bundle.rect;
          camX = (r.minX + r.maxX) * 0.5;
          camY = (r.minY + r.maxY) * 0.5;
          const spanW = r.maxX - r.minX;
          const spanH = r.maxY - r.minY;
          camZoom = targetZoom ?? Math.max(1.85, Math.min(2.75, Math.max(sw / spanW, sh / spanH)));
        } else {
          camX = -576;
          camY = -23;
          camZoom = targetZoom ?? 2.35;
        }
        applyCamera();
      };

      const focusPier = (targetZoom?: number) => {
        if (!app) return;
        camX = 485;
        camY = 190;
        camZoom = targetZoom ?? 1.82;
        applyCamera();
      };

      const centerOnVan = (targetZoom?: number) => {
        const p = propsRef.current;
        let lat = p.vanLat;
        let lon = p.vanLon;
        if (p.activeTrip && p.activeTrip.status === "traveling") {
          const snap = evaluateTripAtUtc(p.activeTrip, Date.now());
          lat = snap.position[0];
          lon = snap.position[1];
        }
        const pt = geoToWorldPx(lat, lon);
        camX = pt.x;
        camY = pt.y;
        if (targetZoom !== undefined) {
          camZoom = Math.max(MIN_ZOOM, Math.min(getMaxZoomAt(camX, camY), targetZoom));
        }
        applyCamera();
      };

      centerOnVanRef.current = centerOnVan;
      fitOverviewRef.current = fitOverview;
      focusPilotRef.current = focusPilot;
      focusHubRef.current = focusHub;

      const placeVanAt = (lat: number, lon: number, dirDx: number, dirDy: number) => {
        const pt = geoToWorldPx(lat, lon);
        const hGround = sampleLoadedHeightMeters(pt.x, pt.y);
        const liftPx = Math.min(10, Math.round(hGround * 0.45));
        vanSprite.x = Math.round(pt.x);
        vanSprite.y = Math.round(pt.y - liftPx);
        vanShadow.x = Math.round(pt.x + 3);
        vanShadow.y = Math.round(pt.y + 4 - liftPx * 0.7);
        const dir = vectorToDirection8(dirDx, dirDy);
        vanSprite.texture = vehicleSheet.textures[dir];

        const headingAng = Math.atan2(dirDy, dirDx);
        const bumperDist = Math.max(7, 10 * vanSprite.scale.x);
        vanHeadlights.x = Math.round(vanSprite.x + Math.cos(headingAng) * bumperDist);
        vanHeadlights.y = Math.round(vanSprite.y + Math.sin(headingAng) * (bumperDist * 0.72) - 2);
        vanHeadlights.rotation = headingAng;

        vanTaillights.x = Math.round(vanSprite.x - Math.cos(headingAng) * bumperDist);
        vanTaillights.y = Math.round(vanSprite.y - Math.sin(headingAng) * (bumperDist * 0.72) - 2);
        vanTaillights.rotation = headingAng;
      };

      const syncDynamic = () => {
        const p = propsRef.current;

        routeLayer.clear();
        const routeLegs = p.activeTrip?.legs ?? p.previewRoute?.legs ?? [];
        const isPreview = !p.activeTrip && Boolean(p.previewRoute);
        for (const leg of routeLegs) {
          if (leg.polyline.length < 2) continue;
          const pts = leg.polyline.map(([lat, lon]) => geoToWorldPx(lat, lon));
          const strokeCol =
            leg.kind === "ferry"
              ? hexNum(PALETTE.sky5)
              : leg.kind === "offroad"
              ? hexNum(PALETTE.terra4)
              : hexNum(PALETTE.amber3);
          routeLayer.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) routeLayer.lineTo(pts[i].x, pts[i].y);
          routeLayer.stroke({ color: hexNum(PALETTE.selInk), width: isPreview ? 10 : 12, alpha: isPreview ? 0.55 : 0.8, cap: "round", join: "round" });
          routeLayer.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) routeLayer.lineTo(pts[i].x, pts[i].y);
          routeLayer.stroke({ color: strokeCol, width: isPreview ? 5 : 6.5, alpha: isPreview ? 0.82 : 0.96, cap: "round", join: "round" });
        }

        const collectedSet = new Set(p.collectedStampIds);
        for (const m of markerEntries) {
          const isCollected = collectedSet.has(m.stamp.id);
          const isSelected = p.selectedStampId === m.stamp.id;
          const isLocked = m.stamp.requiresOffroad && !p.offroadKitInstalled;
          m.pinG.clear();
          const pinColor = isLocked ? hexNum(PALETTE.wood2) : isCollected ? hexNum(PALETTE.amber3) : hexNum(m.stamp.accent);
          const rimColor = isSelected ? hexNum(PALETTE.cream5) : hexNum(PALETTE.selInk);
          m.pinG.circle(0, 0, 4).fill({ color: hexNum(PALETTE.selPlum), alpha: 0.45 });
          m.pinG.poly([0, -2, 7, -11, 0, -17, -7, -11]).fill(pinColor).stroke({ color: rimColor, width: isSelected ? 2 : 1.3 });
          m.pinG.circle(0, -11, isSelected ? 2.8 : 2.1).fill(hexNum(PALETTE.cream5));

          const txtW = Math.max(52, m.labelText.width + 14);
          m.labelBg.clear();
          m.labelBg
            .roundRect(-txtW * 0.5, -8, txtW, 16, 5)
            .fill({ color: isSelected ? hexNum(PALETTE.amber1) : hexNum(PALETTE.selSlate), alpha: 0.92 })
            .stroke({ color: isCollected ? hexNum(PALETTE.amber3) : hexNum(PALETTE.wood3), width: 1 });
        }

        placeVanAt(p.vanLat, p.vanLon, p.vanHeadingVec[0], p.vanHeadingVec[1]);
        offroadBadge.visible = !p.offroadKitInstalled;
        applyCamera();
      };

      rebuildThemeRef.current = rebuildTheme;
      syncDynamicRef.current = syncDynamic;

      rebuildTheme();
      syncDynamic();
      if (propsRef.current.initialFocus === "van") {
        centerOnVan(propsRef.current.initialZoom ?? 2.35);
      } else if (propsRef.current.initialFocus === "hub") {
        focusHub(propsRef.current.initialHubId ?? "centro-ss", propsRef.current.initialZoom);
      } else if (propsRef.current.initialFocus === "pier") {
        focusPier(propsRef.current.initialZoom ?? 1.82);
      } else if (propsRef.current.initialFocus === "pilot") {
        focusPilot(propsRef.current.initialZoom);
      } else if (propsRef.current.initialFocus === "overview") {
        fitOverview();
        if (propsRef.current.initialZoom) {
          camZoom = propsRef.current.initialZoom;
          applyCamera();
        }
      } else {
        focusHub(propsRef.current.initialHubId ?? "centro-ss", propsRef.current.initialZoom);
      }

      // If booting directly into a specific hub or district, await its on-demand lazy load before signalling ready!
      if (propsRef.current.initialFocus === "hub" || !propsRef.current.initialFocus) {
        const targetEntry = hubBundles.get(propsRef.current.initialHubId ?? "centro-ss");
        if (targetEntry && targetEntry.bundle.state !== "loaded") {
          await loadBundleAsync(targetEntry.bundle, targetEntry.hub.tiles);
          syncDynamic();
        }
      } else if (propsRef.current.initialFocus === "pilot" || propsRef.current.initialFocus === "pier") {
        if (districtBundle.state !== "loaded") {
          await loadBundleAsync(districtBundle, PILOT_MANIFEST.tiles);
          syncDynamic();
        }
      }

      // --- Pointer Pan + Pinch-to-Zoom + Wheel Zoom ---
      const activePointers = new Map<number, { x: number; y: number }>();
      let dragStartX = 0;
      let dragStartY = 0;
      let camStartX = 0;
      let camStartY = 0;
      let pinchStartDist = 0;
      let pinchStartZoom = 1;

      const onPointerDown = (e: PointerEvent) => {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size === 1) {
          dragMoved = false;
          dragStartX = e.clientX;
          dragStartY = e.clientY;
          camStartX = camX;
          camStartY = camY;
        } else if (activePointers.size === 2) {
          dragMoved = true;
          const pts = Array.from(activePointers.values());
          pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchStartZoom = camZoom;
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size === 2 && pinchStartDist > 10) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          camZoom = Math.max(MIN_ZOOM, Math.min(getMaxZoomAt(camX, camY), pinchStartZoom * (dist / pinchStartDist)));
          applyCamera();
        } else if (activePointers.size === 1) {
          const dx = e.clientX - dragStartX;
          const dy = e.clientY - dragStartY;
          if (Math.hypot(dx, dy) > 6) dragMoved = true;
          if (dragMoved) {
            camX = camStartX - dx / camZoom;
            camY = camStartY - dy / camZoom;
            applyCamera();
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.16 : 0.86;
        camZoom = Math.max(MIN_ZOOM, Math.min(getMaxZoomAt(camX, camY), camZoom * factor));
        applyCamera();
      };

      const canvasEl = app.canvas;
      canvasEl.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
      canvasEl.addEventListener("wheel", onWheel, { passive: false });

      const onResize = () => {
        rebuildTheme();
        applyCamera();
      };
      window.addEventListener("resize", onResize);

      cleanupListeners = () => {
        window.removeEventListener("resize", onResize);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        canvasEl.removeEventListener("wheel", onWheel);
      };

      const rainDrops = Array.from({ length: 48 }, (_, i) => ({
        x: (i * 97) % 1950,
        y: (i * 53) % 900,
        speed: 380 + (i % 4) * 70
      }));

      let elapsed = 0;
      app.ticker.add((ticker) => {
        const dt = ticker.deltaMS / 1000;
        elapsed += dt;
        const p = propsRef.current;
        const sw = app!.screen.width;
        const sh = app!.screen.height;
        const isNight = p.atmosphere === "night";
        const isStorm = p.atmosphere === "storm";

        // 1. Organic Multi-Phase Jittered Pixel-Art Ocean Wavelets (ZERO regular grid!)
        oceanWavesLayer.clear();
        const waveLightCol = isNight ? hexNum(PALETTE.sky3) : isStorm ? hexNum(PALETTE.sky4) : hexNum(PALETTE.sky5);
        const waveMidCol = isNight ? hexNum(PALETTE.sky2) : isStorm ? hexNum(PALETTE.sky3) : hexNum(PALETTE.sky4);
        const panOffsetX = world.x * 0.22;
        const panOffsetY = world.y * 0.22;

        for (let i = 0; i < wavelets.length; i++) {
          const w = wavelets[i];
          const sway = Math.sin(elapsed * w.speed + w.phase);
          const wx = (((w.u * sw + panOffsetX + elapsed * w.drift + sway * 5) % sw) + sw) % sw;
          const wy = (((w.v * sh + panOffsetY + Math.cos(elapsed * w.speed * 0.65 + w.phase) * 2.5) % sh) + sh) % sh;
          const dynLen = Math.max(4, Math.round(w.len * (0.78 + 0.28 * sway)));
          const alpha = w.baseAlpha * (0.68 + 0.32 * Math.sin(elapsed * w.speed * 1.15 + w.phase + 1.1));
          oceanWavesLayer
            .rect(Math.round(wx), Math.round(wy), dynLen, w.thick)
            .fill({ color: w.bright ? waveLightCol : waveMidCol, alpha });
          // Subtle secondary crest step pixel on larger wavelets
          if (w.bright && dynLen >= 13) {
            oceanWavesLayer
              .rect(Math.round(wx + 3), Math.round(wy - 1.5), Math.round(dynLen * 0.45), 1)
              .fill({ color: waveLightCol, alpha: alpha * 0.6 });
          }
        }

        // 2. Dynamic Ferry & UTC Van motion
        const lightsOn = isNight || isStorm;
        let activeFerryCrossing = false;
        if (p.activeTrip && p.activeTrip.status === "traveling") {
          const snap = evaluateTripAtUtc(p.activeTrip, Date.now());
          const curPt = geoToWorldPx(snap.position[0], snap.position[1]);
          const nextPt = geoToWorldPx(snap.lookAhead[0], snap.lookAhead[1]);
          if (snap.activeLegKind === "ferry") {
            activeFerryCrossing = true;
            ferrySprite.visible = true;
            ferrySprite.x = Math.round(curPt.x);
            ferrySprite.y = Math.round(curPt.y);
            ferryNavLight.visible = lightsOn;
            ferryNavLight.x = ferrySprite.x;
            ferryNavLight.y = ferrySprite.y - 4;
            vanSprite.visible = false;
            vanShadow.visible = false;
            vanHeadlights.visible = false;
            vanTaillights.visible = false;
          } else {
            vanSprite.visible = true;
            vanShadow.visible = true;
            vanHeadlights.visible = lightsOn;
            vanTaillights.visible = lightsOn;
            placeVanAt(snap.position[0], snap.position[1], nextPt.x - curPt.x, nextPt.y - curPt.y);
          }
        } else {
          vanSprite.visible = true;
          vanShadow.visible = true;
          vanHeadlights.visible = lightsOn;
          vanTaillights.visible = lightsOn;
        }
        if (!activeFerryCrossing) {
          if (camZoom < 0.14 && projectedFerry.length >= 2) {
            const a = projectedFerry[0];
            const b = projectedFerry[projectedFerry.length - 1];
            const t = 0.25 + 0.5 * (0.5 - 0.5 * Math.cos(elapsed * 0.2));
            ferrySprite.visible = true;
            ferrySprite.x = Math.round(a.x + (b.x - a.x) * t);
            ferrySprite.y = Math.round(a.y + (b.y - a.y) * t);
            ferryNavLight.visible = lightsOn;
            ferryNavLight.x = ferrySprite.x;
            ferryNavLight.y = ferrySprite.y;
          } else {
            ferrySprite.visible = false;
            ferryNavLight.visible = false;
          }
        }

        // 3. Ambient District Traffic & Boats
        if (lifeLayer.visible) {
          for (const car of ambientCars) {
            const u = (elapsed * car.speed + car.phase) % 1;
            const seg = u < 0.5 ? 0 : 1;
            const localT = seg === 0 ? u * 2 : (u - 0.5) * 2;
            const a = car.pts[seg];
            const b = car.pts[seg + 1];
            car.container.x = Math.round(a.x + (b.x - a.x) * localT);
            car.container.y = Math.round(a.y + (b.y - a.y) * localT);
            car.container.rotation = Math.atan2(b.y - a.y, b.x - a.x);
          }
          for (const boat of ambientBoats) {
            const ang = elapsed * boat.speed + boat.phase;
            boat.container.x = Math.round(boat.base.x + Math.cos(ang) * boat.rx);
            boat.container.y = Math.round(boat.base.y + Math.sin(ang) * boat.ry);
          }
        }

        // 4. Storm / Live coastal rain overlay
        stormRainLayer.clear();
        if (isStorm || p.isRaining) {
          for (const drop of rainDrops) {
            drop.y += drop.speed * dt;
            drop.x -= drop.speed * 0.18 * dt;
            if (drop.y > sh) {
              drop.y = -12;
              drop.x = Math.random() * sw;
            }
            if (drop.x < 0) drop.x += sw;
            stormRainLayer
              .moveTo(drop.x, drop.y)
              .lineTo(drop.x + 2, drop.y - 10)
              .stroke({ color: hexNum(PALETTE.sky5), width: 1.2, alpha: 0.45 });
          }
        }
      });

      (window as unknown as { __freedomHomeReady?: boolean }).__freedomHomeReady = true;
    };

    init();

    return () => {
      disposed = true;
      rebuildThemeRef.current = null;
      syncDynamicRef.current = null;
      centerOnVanRef.current = null;
      fitOverviewRef.current = null;
      focusPilotRef.current = null;
      focusHubRef.current = null;
      cleanupListeners?.();
      if (app && initialized) {
        app.destroy(true, { children: true });
      }
    };
  }, []);

  return (
    <div className="w-full h-full relative">
      <div ref={hostRef} className="w-full h-full relative" />
      {props.tiltShiftEnabled && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[16%] z-10 backdrop-blur-[2px]"
            style={{
              maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.9), rgba(0,0,0,0))",
              WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.9), rgba(0,0,0,0))"
            }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[16%] z-10 backdrop-blur-[2px]"
            style={{
              maskImage: "linear-gradient(to top, rgba(0,0,0,0.9), rgba(0,0,0,0))",
              WebkitMaskImage: "linear-gradient(to top, rgba(0,0,0,0.9), rgba(0,0,0,0))"
            }}
          />
        </>
      )}
    </div>
  );
}
