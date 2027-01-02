import { useEffect, useRef } from "react";
import {
  Application,
  Assets,
  Container,
  Graphics,
  Sprite,
  Texture,
  TextureStyle
} from "pixi.js";
import {
  AtmosphereMode,
  BED_SCONCE_ISO,
  BOX_ISO_POS,
  CABIN_H,
  CABIN_W,
  FAIRY_BULBS_ISO,
  ITEM_DEFS,
  ItemId,
  isoToCabinPx,
  PLACEMENT_SLOTS,
  WIN_U0,
  WIN_U1,
  WIN_Z0,
  WIN_Z1
} from "./cabinConfig";
import { PALETTE } from "../palette/masterPalette";

export interface PlacedItemState {
  id: ItemId;
  slotId: string;
  flipped: boolean;
  placedAtMs: number;
}

interface CabinStageProps {
  atmosphere: AtmosphereMode;
  isRaining?: boolean;
  stoveHeating?: boolean;
  comfortActive?: boolean;
  boxRemaining: ItemId[];
  boxDismissed: boolean;
  holdingItem: ItemId | null;
  holdingFlipped: boolean;
  placedItems: PlacedItemState[];
  resetZoomSignal: number;
  onZoomChange?: (zoom: number) => void;
  onTapBox: () => void;
  onTapSlot: (slotId: string) => void;
  onTapPlacedItem: (itemId: ItemId) => void;
}

/** Creates a smooth linear-filtered radial glow texture for PixiJS `add` light halos */
function createRadialGlowTexture(
  size: number,
  stops: Array<[number, string]>
): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = Texture.from(canvas);
  tex.source.scaleMode = "linear";
  return tex;
}

/**
 * Creates a smooth linear-filtered multiply shadow lightmap for Night & Storm modes.
 * Base fill is the cool ambient shadow color; warm radial cutouts carve clean soft pools
 * around the fairy lights, bed reading sconce, and (in storm mode) the cozy cabin interior.
 */
function createMultiplyLightmapTexture(mode: "night" | "storm"): {
  texture: Texture;
  ambientHex: number;
} {
  const scale = 2;
  const w = CABIN_W * scale;
  const h = CABIN_H * scale;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  // Ambient shadow base color (multiplies scene cleanly without muddying lit pools)
  const ambR = mode === "night" ? 90 : 73;
  const ambG = mode === "night" ? 111 : 94;
  const ambB = mode === "night" ? 158 : 140;
  const ambientCss = `rgb(${ambR}, ${ambG}, ${ambB})`;
  const ambientZeroCss = `rgba(${ambR}, ${ambG}, ${ambB}, 0)`;
  const ambientHex = (ambR << 16) | (ambG << 8) | ambB;
  ctx.fillStyle = ambientCss;
  ctx.fillRect(0, 0, w, h);

  // Soft warm light cutouts painted with 'lighter' so lit pools reveal true warm wood colors
  ctx.globalCompositeOperation = "lighter";

  const paintWarmPool = (cx: number, cy: number, radius: number, r: number, g: number, b: number, peak: number) => {
    const grad = ctx.createRadialGradient(
      cx * scale,
      cy * scale,
      0,
      cx * scale,
      cy * scale,
      radius * scale
    );
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${peak})`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${peak * 0.45})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx * scale, cy * scale, radius * scale, 0, Math.PI * 2);
    ctx.fill();
  };

  // Soft warm illumination pools under each fairy light bulb along the upper wall
  for (const [u, v, z] of FAIRY_BULBS_ISO) {
    const pt = isoToCabinPx(u, v, z);
    paintWarmPool(pt.x, pt.y + 8, 34, 155, 118, 72, mode === "storm" ? 0.62 : 0.48);
  }

  // Warm pool from the rear bed reading sconce
  const sconce = isoToCabinPx(...BED_SCONCE_ISO);
  paintWarmPool(sconce.x + 2, sconce.y + 6, 36, 150, 112, 68, mode === "storm" ? 0.54 : 0.45);

  // Gentle cozy cabin sanctuary cutout (keeps dinette & living floor warm and inviting!)
  const midCabin = isoToCabinPx(44, 18, 12);
  paintWarmPool(midCabin.x, midCabin.y, 72, 145, 108, 62, mode === "storm" ? 0.62 : 0.34);

  // Fade outer 10px cleanly to exact ambient RGB (same RGB -> ZERO dark edge band!)
  ctx.globalCompositeOperation = "source-over";
  const edgeFade = 10 * scale;
  const topG = ctx.createLinearGradient(0, 0, 0, edgeFade);
  topG.addColorStop(0, ambientCss);
  topG.addColorStop(1, ambientZeroCss);
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, edgeFade);

  const botG = ctx.createLinearGradient(0, h, 0, h - edgeFade);
  botG.addColorStop(0, ambientCss);
  botG.addColorStop(1, ambientZeroCss);
  ctx.fillStyle = botG;
  ctx.fillRect(0, h - edgeFade, w, edgeFade);

  const leftG = ctx.createLinearGradient(0, 0, edgeFade, 0);
  leftG.addColorStop(0, ambientCss);
  leftG.addColorStop(1, ambientZeroCss);
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, edgeFade, h);

  const rightG = ctx.createLinearGradient(w, 0, w - edgeFade, 0);
  rightG.addColorStop(0, ambientCss);
  rightG.addColorStop(1, ambientZeroCss);
  ctx.fillStyle = rightG;
  ctx.fillRect(w - edgeFade, 0, edgeFade, h);

  const texture = Texture.from(canvas);
  texture.source.scaleMode = "linear";
  return { texture, ambientHex };
}

/** Creates a clean smooth translucent golden-hour sunbeam streaming from the panoramic window */
function createSunbeamTexture(): Texture {
  const scale = 2;
  const w = CABIN_W * scale;
  const h = CABIN_H * scale;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const p0 = isoToCabinPx(WIN_U0 + 1, 0, WIN_Z1 - 2);
  const p1 = isoToCabinPx(WIN_U1 - 1, 0, WIN_Z1 - 2);
  const p2 = isoToCabinPx(WIN_U1 + 5, 31, 0);
  const p3 = isoToCabinPx(WIN_U0 + 2, 31, 0);

  ctx.save();
  ctx.filter = "blur(3px)";
  ctx.beginPath();
  ctx.moveTo(p0.x * scale, p0.y * scale);
  ctx.lineTo(p1.x * scale, p1.y * scale);
  ctx.lineTo(p2.x * scale, p2.y * scale);
  ctx.lineTo(p3.x * scale, p3.y * scale);
  ctx.closePath();

  const grad = ctx.createLinearGradient(
    ((p0.x + p1.x) * 0.5) * scale,
    ((p0.y + p1.y) * 0.5) * scale,
    ((p2.x + p3.x) * 0.5) * scale,
    ((p2.y + p3.y) * 0.5) * scale
  );
  grad.addColorStop(0, "rgba(255, 232, 165, 0.44)");
  grad.addColorStop(0.55, "rgba(249, 190, 89, 0.22)");
  grad.addColorStop(1, "rgba(235, 148, 56, 0.0)");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  const texture = Texture.from(canvas);
  texture.source.scaleMode = "linear";
  return texture;
}

export function CabinStage(props: CabinStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const syncVisualsRef = useRef<(() => void) | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncVisualsRef.current?.();
  }, [
    props.atmosphere,
    props.boxRemaining,
    props.boxDismissed,
    props.holdingItem,
    props.holdingFlipped,
    props.placedItems
  ]);

  useEffect(() => {
    if (props.resetZoomSignal > 0) {
      resetViewRef.current?.();
    }
  }, [props.resetZoomSignal]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let initialized = false;
    let app: Application | null = null;
    let cleanupListeners: (() => void) | null = null;

    // Enforce global Nearest-Neighbor crisp pixel rendering for all hi-bit sprites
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
        backgroundColor: PALETTE.selInk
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

      // Load crisp Phase 0.5 hi-bit sprites
      const urls = [
        "/sprites/cabin_shell.png",
        "/sprites/window_coast_sunset.png",
        "/sprites/window_coast_night.png",
        "/sprites/window_coast_storm.png",
        "/sprites/box_closed.png",
        "/sprites/box_open.png",
        "/sprites/item_moka.png",
        "/sprites/item_mug.png",
        "/sprites/item_passport.png",
        "/sprites/shadow_small.png",
        "/sprites/shadow_medium.png",
        "/sprites/shadow_box.png"
      ];
      await Assets.load(urls);
      if (disposed) return;

      const tex = (url: string): Texture => {
        const t = Assets.get<Texture>(url);
        t.source.scaleMode = "nearest";
        return t;
      };

      // Dynamic smooth lighting textures (linear-filtered ONLY on real PixiJS light layers!)
      const warmHaloTex = createRadialGlowTexture(64, [
        [0, "rgba(255, 245, 199, 0.92)"],
        [0.24, "rgba(255, 225, 139, 0.52)"],
        [0.58, "rgba(235, 148, 56, 0.16)"],
        [1, "rgba(235, 148, 56, 0.0)"]
      ]);
      const blueFlameHaloTex = createRadialGlowTexture(48, [
        [0, "rgba(230, 238, 247, 0.9)"],
        [0.35, "rgba(130, 162, 201, 0.45)"],
        [1, "rgba(88, 118, 163, 0.0)"]
      ]);
      const sunbeamTex = createSunbeamTexture();
      const nightLightmap = createMultiplyLightmapTexture("night");
      const stormLightmap = createMultiplyLightmapTexture("storm");

      // Background backdrop layer
      const bgLayer = new Graphics();
      app.stage.addChild(bgLayer);

      // Root diorama container (crisp integer scale at default zoom, supports smooth pinch/pan!)
      const world = new Container();
      app.stage.addChild(world);

      // --- 1. Panoramic Window Layer (behind cabin cutout) ---
      const windowContainer = new Container();
      const winTL = isoToCabinPx(WIN_U0, 0, WIN_Z1);
      const winTR = isoToCabinPx(WIN_U1, 0, WIN_Z1);
      const winBR = isoToCabinPx(WIN_U1, 0, WIN_Z0);
      const winBL = isoToCabinPx(WIN_U0, 0, WIN_Z0);

      const windowMask = new Graphics();
      windowMask
        .poly([winTL.x, winTL.y, winTR.x, winTR.y, winBR.x, winBR.y, winBL.x, winBL.y])
        .fill(0xffffff);
      windowContainer.addChild(windowMask);

      const windowSprite = new Sprite(tex("/sprites/window_coast_sunset.png"));
      windowSprite.x = winTL.x - 12;
      windowSprite.y = winTL.y - 6;
      windowSprite.mask = windowMask;
      windowContainer.addChild(windowSprite);

      // Animated diagonal pixel raindrops on panoramic window in Storm Day mode
      const rainLayer = new Graphics();
      rainLayer.mask = windowMask;
      windowContainer.addChild(rainLayer);

      const rainDrops = Array.from({ length: 24 }, (_, i) => ({
        x: winTL.x + ((i * 17) % 68),
        y: winTL.y + ((i * 11) % 48),
        speed: 22 + (i % 4) * 8,
        len: 4 + (i % 3) * 2
      }));

      world.addChild(windowContainer);

      // --- 2. Main Campervan Shell (elongated Ducato cutaway + furniture + driver cab!) ---
      const cabinShell = new Sprite(tex("/sprites/cabin_shell.png"));
      world.addChild(cabinShell);

      // --- 3. Contact Shadow Layer (multiply blend mode — items sit solidly on surfaces) ---
      const shadowLayer = new Container();
      world.addChild(shadowLayer);

      const boxShadow = new Sprite(tex("/sprites/shadow_box.png"));
      boxShadow.anchor.set(0.5, 0.5);
      boxShadow.blendMode = "multiply";
      boxShadow.alpha = 0.68;
      const boxPx = isoToCabinPx(BOX_ISO_POS.u, BOX_ISO_POS.v, BOX_ISO_POS.z);
      boxShadow.x = boxPx.x;
      boxShadow.y = boxPx.y + 1;
      shadowLayer.addChild(boxShadow);

      // --- 4. Valid Placement Slot Highlights (visible when holding an item) ---
      const slotLayer = new Container();
      world.addChild(slotLayer);

      // Track whether pointer dragged so pan gestures NEVER trigger accidental taps
      let dragMoved = false;

      const slotGraphicsMap = new Map<string, Graphics>();
      for (const slot of PLACEMENT_SLOTS) {
        const g = new Graphics();
        const pt = isoToCabinPx(slot.u, slot.v, slot.z);
        g.x = pt.x;
        g.y = pt.y;
        g.eventMode = "static";
        g.cursor = "pointer";
        g.on("pointertap", () => {
          if (dragMoved) return;
          propsRef.current.onTapSlot(slot.id);
        });
        slotLayer.addChild(g);
        slotGraphicsMap.set(slot.id, g);
      }

      // --- 5. Interactive Depth-Sorted Objects Layer (Box + Unpacked Items + Stove Blue Flame + Steam) ---
      const objectsLayer = new Container();
      objectsLayer.sortableChildren = true;
      world.addChild(objectsLayer);

      // Cardboard unpacking box
      const boxSprite = new Sprite(tex("/sprites/box_closed.png"));
      boxSprite.anchor.set(0.5, 0.72);
      boxSprite.x = boxPx.x;
      boxSprite.y = boxPx.y;
      boxSprite.zIndex = BOX_ISO_POS.u + BOX_ISO_POS.v;
      boxSprite.eventMode = "static";
      boxSprite.cursor = "pointer";
      boxSprite.on("pointertap", () => {
        if (dragMoved) return;
        propsRef.current.onTapBox();
      });
      objectsLayer.addChild(boxSprite);

      // Clean blue stove gas flame pixels beneath Moka pot when brewing!
      const stoveFlameLayer = new Graphics();
      stoveFlameLayer.zIndex = 50; // sits right beneath moka pot base on stove
      objectsLayer.addChild(stoveFlameLayer);

      // Item sprites + their soft multiply contact shadows
      const itemSprites = new Map<ItemId, Sprite>();
      const itemShadows = new Map<ItemId, Sprite>();
      for (const id of ["moka", "mug", "passport"] as ItemId[]) {
        const def = ITEM_DEFS[id];
        const sh = new Sprite(tex(def.shadowUrl));
        sh.anchor.set(0.5, 0.5);
        sh.blendMode = "multiply";
        sh.alpha = 0.42;
        sh.visible = false;
        shadowLayer.addChild(sh);
        itemShadows.set(id, sh);

        const sp = new Sprite(tex(def.spriteUrl));
        sp.anchor.set(def.anchorX, def.anchorY);
        sp.visible = false;
        sp.eventMode = "static";
        sp.cursor = "pointer";
        sp.on("pointertap", () => {
          if (dragMoved) return;
          propsRef.current.onTapPlacedItem(id);
        });
        objectsLayer.addChild(sp);
        itemSprites.set(id, sp);
      }

      // Crisp pixel-art rising steam above Moka pot when placed on stove
      const steamLayer = new Graphics();
      steamLayer.zIndex = 500;
      objectsLayer.addChild(steamLayer);

      // --- 6. Real Layered PixiJS Lighting (NO dirty Bayer dithering!) ---
      // 6A. Seamless Night/Storm Multiply Shadow Layer with soft warm light cutouts!
      const shadowOuterTop = new Graphics();
      const shadowOuterBottom = new Graphics();
      const shadowOuterLeft = new Graphics();
      const shadowOuterRight = new Graphics();
      for (const g of [shadowOuterTop, shadowOuterBottom, shadowOuterLeft, shadowOuterRight]) {
        g.blendMode = "multiply";
        app.stage.addChild(g);
      }

      const lightmapSprite = new Sprite(nightLightmap.texture);
      lightmapSprite.blendMode = "multiply";
      lightmapSprite.width = CABIN_W;
      lightmapSprite.height = CABIN_H;
      app.stage.addChild(lightmapSprite);

      // 6B. Additive (`add`) Light Glow Container (synced to world transform!)
      const addGlowContainer = new Container();
      app.stage.addChild(addGlowContainer);

      // Smooth golden-hour sunbeam (sunset mode)
      const sunbeamSprite = new Sprite(sunbeamTex);
      sunbeamSprite.blendMode = "add";
      sunbeamSprite.width = CABIN_W;
      sunbeamSprite.height = CABIN_H;
      sunbeamSprite.alpha = 0.68;
      addGlowContainer.addChild(sunbeamSprite);

      // Crisp glowing pixel bulbs on top of the wire (in Night & Storm modes)
      const litBulbsLayer = new Graphics();
      addGlowContainer.addChild(litBulbsLayer);

      // Soft radial warm 3000K `add` halos centered on each crisp LED bulb (low opacity!)
      const ledHaloSprites: Array<{ sprite: Sprite; phase: number }> = [];
      FAIRY_BULBS_ISO.forEach(([u, v, z], idx) => {
        const pt = isoToCabinPx(u, v, z);
        const halo = new Sprite(warmHaloTex);
        halo.anchor.set(0.5, 0.5);
        halo.blendMode = "add";
        halo.x = pt.x + 0.5;
        halo.y = pt.y + 1.5;
        halo.width = 24;
        halo.height = 24;
        halo.alpha = 0.24;
        addGlowContainer.addChild(halo);
        ledHaloSprites.push({ sprite: halo, phase: idx * 0.9 });
      });

      // Subtle warm glow halo on rear bed reading sconce
      const sconcePt = isoToCabinPx(...BED_SCONCE_ISO);
      const sconceHalo = new Sprite(warmHaloTex);
      sconceHalo.anchor.set(0.5, 0.5);
      sconceHalo.blendMode = "add";
      sconceHalo.x = sconcePt.x + 1;
      sconceHalo.y = sconcePt.y + 1;
      sconceHalo.width = 26;
      sconceHalo.height = 26;
      sconceHalo.alpha = 0.22;
      addGlowContainer.addChild(sconceHalo);

      // Subtle clean blue `add` halo right at stove burner when Moka pot is brewing
      const stoveBlueHalo = new Sprite(blueFlameHaloTex);
      stoveBlueHalo.anchor.set(0.5, 0.5);
      stoveBlueHalo.blendMode = "add";
      stoveBlueHalo.width = 16;
      stoveBlueHalo.height = 10;
      stoveBlueHalo.alpha = 0.22;
      stoveBlueHalo.visible = false;
      addGlowContainer.addChild(stoveBlueHalo);

      // --- 7. Framing (75-80% usable mobile viewport fill) + Smooth Pinch-to-Zoom & Pan ---
      let userZoom = 1;
      let panX = 0;
      let panY = 0;
      let baseCssScale = 1;

      const clampPan = () => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        const curScale = baseCssScale * userZoom;
        const contentW = CABIN_W * curScale;
        const contentH = CABIN_H * curScale;
        const maxPanX = Math.max(0, (contentW - sw * 0.55) * 0.55);
        const maxPanY = Math.max(0, (contentH - sh * 0.55) * 0.55);
        panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
        panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
      };

      const updateLayout = () => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        const res = app.renderer.resolution;
        const isPortrait = sh > sw;

        // Generous usable area so the elongated campervan occupies ~75-85% of viewport cleanly!
        const availW = sw - (isPortrait ? 12 : 24);
        const availH = sh - (isPortrait ? 104 : 68);

        // Crisp integer physical pixel scale at base zoom (zero mixels on S25+ AMOLED!)
        const rawPhysScale = Math.min((availW * res) / CABIN_W, (availH * res) / CABIN_H);
        const intPhysScale = Math.max(1, Math.floor(rawPhysScale));
        baseCssScale = intPhysScale / res;

        clampPan();
        const cssScale = baseCssScale * userZoom;

        const worldW = CABIN_W * cssScale;
        const worldH = CABIN_H * cssScale;
        const wx = Math.round(((sw - worldW) * 0.5 + panX) * res) / res;
        const wy = Math.round(((sh - worldH) * 0.5 + (isPortrait ? -4 : 2) + panY) * res) / res;

        world.scale.set(cssScale);
        world.x = wx;
        world.y = wy;

        addGlowContainer.scale.set(cssScale);
        addGlowContainer.x = wx;
        addGlowContainer.y = wy;

        // Seamless backdrop
        const mode = propsRef.current.atmosphere;
        const bgHex =
          mode === "sunset" ? PALETTE.selPlum : mode === "night" ? PALETTE.sky0 : PALETTE.selInk;
        bgLayer.clear().rect(0, 0, sw, sh).fill(bgHex);

        // Seamless Multiply Lightmap + 4 exact non-overlapping outer ambient strips!
        shadowOuterTop.clear();
        shadowOuterBottom.clear();
        shadowOuterLeft.clear();
        shadowOuterRight.clear();

        if (mode === "sunset") {
          lightmapSprite.visible = false;
          // Very light warm golden-hour ambient unification across canvas
          shadowOuterTop.rect(0, 0, sw, sh).fill({ color: 0xfae3be, alpha: 0.08 });
        } else {
          const lm = mode === "night" ? nightLightmap : stormLightmap;
          lightmapSprite.texture = lm.texture;
          lightmapSprite.visible = true;

          // Snap lightmap rect to exact integer CSS pixels so the 4 outer strips meet with ZERO seam
          const lx = Math.round(wx);
          const ly = Math.round(wy);
          const lw = Math.round(worldW);
          const lh = Math.round(worldH);
          lightmapSprite.x = lx;
          lightmapSprite.y = ly;
          lightmapSprite.width = lw;
          lightmapSprite.height = lh;

          const amb = lm.ambientHex;
          if (ly > 0) shadowOuterTop.rect(0, 0, sw, ly).fill(amb);
          if (ly + lh < sh) shadowOuterBottom.rect(0, ly + lh, sw, sh - (ly + lh)).fill(amb);
          const midY = Math.max(0, ly);
          const midH = Math.max(0, Math.min(sh, ly + lh) - midY);
          if (midH > 0) {
            if (lx > 0) shadowOuterLeft.rect(0, midY, lx, midH).fill(amb);
            if (lx + lw < sw) shadowOuterRight.rect(lx + lw, midY, sw - (lx + lw), midH).fill(amb);
          }
        }
      };

      resetViewRef.current = () => {
        userZoom = 1;
        panX = 0;
        panY = 0;
        propsRef.current.onZoomChange?.(1);
        updateLayout();
      };

      // Pointer Events for smooth Pinch-to-Zoom & 1-Finger Drag/Pan on Galaxy S25 Plus + Wheel on Desktop
      const activePointers = new Map<number, { x: number; y: number }>();
      let pinchStartDist = 0;
      let pinchStartZoom = 1;
      let dragStartX = 0;
      let dragStartY = 0;
      let panStartX = 0;
      let panStartY = 0;
      let lastTapTime = 0;

      const onPointerDown = (e: PointerEvent) => {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size === 1) {
          dragMoved = false;
          dragStartX = e.clientX;
          dragStartY = e.clientY;
          panStartX = panX;
          panStartY = panY;
        } else if (activePointers.size === 2) {
          dragMoved = true;
          const pts = Array.from(activePointers.values());
          pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchStartZoom = userZoom;
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (activePointers.size === 2 && pinchStartDist > 10) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const nextZoom = Math.max(1, Math.min(2.2, pinchStartZoom * (dist / pinchStartDist)));
          userZoom = nextZoom;
          if (userZoom <= 1.01) {
            userZoom = 1;
            panX = 0;
            panY = 0;
          }
          propsRef.current.onZoomChange?.(userZoom);
          updateLayout();
        } else if (activePointers.size === 1 && userZoom > 1.02) {
          const dx = e.clientX - dragStartX;
          const dy = e.clientY - dragStartY;
          if (Math.hypot(dx, dy) > 8) {
            dragMoved = true;
          }
          if (dragMoved) {
            panX = panStartX + dx;
            panY = panStartY + dy;
            updateLayout();
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0 && !dragMoved) {
          // Double-tap empty area resets zoom smoothly when zoomed in
          const now = performance.now();
          if (userZoom > 1.05 && now - lastTapTime < 280) {
            resetViewRef.current?.();
          }
          lastTapTime = now;
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        userZoom = Math.max(1, Math.min(2.2, userZoom * factor));
        if (userZoom <= 1.02) {
          userZoom = 1;
          panX = 0;
          panY = 0;
        }
        propsRef.current.onZoomChange?.(userZoom);
        updateLayout();
      };

      const canvasEl = app.canvas;
      canvasEl.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
      canvasEl.addEventListener("wheel", onWheel, { passive: false });

      const syncVisuals = () => {
        const p = propsRef.current;

        // 1. Window texture + real layered lighting visibility
        windowSprite.texture = tex(`/sprites/window_coast_${p.atmosphere}.png`);

        const lightsOn = p.atmosphere !== "sunset";
        sunbeamSprite.visible = p.atmosphere === "sunset";
        litBulbsLayer.clear();
        if (lightsOn) {
          // Crisp tiny glowing pixel bulbs right under the thin wire!
          for (const [u, v, z] of FAIRY_BULBS_ISO) {
            const pt = isoToCabinPx(u, v, z);
            litBulbsLayer.rect(pt.x, pt.y + 1, 2, 2).fill(0xfff5c7);
          }
          // Glowing bed reading sconce pixel
          litBulbsLayer.rect(sconcePt.x - 1, sconcePt.y, 2, 2).fill(0xffe18b);
        }

        for (const h of ledHaloSprites) {
          h.sprite.visible = lightsOn;
        }
        sconceHalo.visible = lightsOn;

        // 2. Cardboard box state
        const showBox = !p.boxDismissed;
        boxSprite.visible = showBox;
        boxShadow.visible = showBox;
        if (showBox) {
          boxSprite.texture = tex(
            p.boxRemaining.length === 3 ? "/sprites/box_closed.png" : "/sprites/box_open.png"
          );
        }

        // 3. Placed items & their multiply contact shadows
        for (const id of ["moka", "mug", "passport"] as ItemId[]) {
          const sp = itemSprites.get(id)!;
          const sh = itemShadows.get(id)!;
          const placed = p.placedItems.find((it) => it.id === id);
          if (!placed) {
            sp.visible = false;
            sh.visible = false;
            continue;
          }
          const slot = PLACEMENT_SLOTS.find((s) => s.id === placed.slotId);
          if (!slot) continue;
          const pt = isoToCabinPx(slot.u, slot.v, slot.z);

          sp.visible = true;
          sp.x = pt.x;
          sp.y = pt.y;
          sp.scale.x = placed.flipped ? -1 : 1;
          sp.zIndex = slot.u + slot.v + slot.z * 0.2 + 5;

          sh.visible = true;
          sh.x = pt.x;
          sh.y = pt.y + 1;
        }

        // 4. Valid isometric placement diamond highlights when holding an item
        const occupied = new Set(p.placedItems.map((it) => it.slotId));
        for (const slot of PLACEMENT_SLOTS) {
          const g = slotGraphicsMap.get(slot.id)!;
          g.clear();
          const canPlace =
            p.holdingItem !== null &&
            slot.allowedItems.includes(p.holdingItem) &&
            !occupied.has(slot.id);

          g.visible = canPlace;
          g.eventMode = canPlace ? "static" : "none";
          if (canPlace) {
            const r = 9;
            g.poly([0, -r * 0.5, r, 0, 0, r * 0.5, -r, 0])
              .fill({ color: 0xffe18b, alpha: 0.34 })
              .stroke({ color: 0xfff5c7, width: 1, alpha: 0.95 });
          }
        }

        updateLayout();
      };

      syncVisualsRef.current = syncVisuals;
      syncVisuals();
      (window as unknown as { __freedomHomeReady?: boolean }).__freedomHomeReady = true;

      // --- 8. Subtle Pixel-Snapped Animation Loop (blue gas flame, steam, rain, gentle LED breathe) ---
      let elapsed = 0;
      app.ticker.add((ticker) => {
        const dt = ticker.deltaMS / 1000;
        elapsed += dt;
        const p = propsRef.current;

        // Gentle box invite bob when closed & waiting
        if (!p.boxDismissed && p.boxRemaining.length > 0 && !p.holdingItem) {
          const bob = Math.sin(elapsed * 3.2) > 0.72 ? -1 : 0;
          boxSprite.y = boxPx.y + bob;
        } else {
          boxSprite.y = boxPx.y;
        }

        // Soft organic breathing on LED `add` halos (low opacity, extra warm sanctuary in Storm Day!)
        if (p.atmosphere !== "sunset") {
          const baseAlpha = p.atmosphere === "storm" ? 0.32 : 0.22;
          for (const h of ledHaloSprites) {
            h.sprite.alpha = baseAlpha + Math.sin(elapsed * 2.6 + h.phase) * 0.03;
          }
          sconceHalo.alpha = baseAlpha - 0.02 + Math.sin(elapsed * 2.1) * 0.02;
        }

        // Pixel-snapped settle bounce for freshly placed items
        const nowMs = performance.now();
        for (const placed of p.placedItems) {
          const sp = itemSprites.get(placed.id);
          const slot = PLACEMENT_SLOTS.find((s) => s.id === placed.slotId);
          if (!sp || !slot) continue;
          const pt = isoToCabinPx(slot.u, slot.v, slot.z);
          const age = (nowMs - placed.placedAtMs) / 1000;
          if (age < 0.22) {
            const lift = Math.round(Math.sin((age / 0.22) * Math.PI) * 3);
            sp.y = pt.y - lift;
          } else {
            sp.y = pt.y;
          }
        }

        // Clean BLUE gas flame under Moka pot / active stove + rising pixel-art steam!
        stoveFlameLayer.clear();
        steamLayer.clear();
        const mokaPlaced = p.placedItems.find((it) => it.id === "moka");
        const mokaOnStove = mokaPlaced && mokaPlaced.slotId.startsWith("stove");
        const showBurner = Boolean(mokaOnStove || p.stoveHeating);
        if (showBurner) {
          const slot = PLACEMENT_SLOTS.find((s) => s.id === (mokaOnStove ? mokaPlaced!.slotId : "stove-left"));
          if (slot) {
            const pt = isoToCabinPx(slot.u, slot.v, slot.z);
            stoveFlameLayer.zIndex = slot.u + slot.v + slot.z * 0.2 + 4;

            const flicker = Math.sin(elapsed * (p.stoveHeating ? 24 : 18)) > 0 ? 1 : 0;
            const flameOffsets = [
              [-5, 0],
              [-3, 1],
              [-1, 2],
              [1, 2],
              [3, 1],
              [5, 0]
            ];
            flameOffsets.forEach(([ox, oy], idx) => {
              const fy = pt.y + oy - ((idx + flicker) % 2);
              stoveFlameLayer.rect(pt.x + ox, fy + 1, 1, 1).fill(0x5876a3);
              stoveFlameLayer.rect(pt.x + ox, fy, 1, 1).fill(0x82a2c9);
              stoveFlameLayer.rect(pt.x + ox, fy - 1, 1, 1).fill(idx % 2 === 0 ? 0xe6eef7 : 0xb4cbe0);
              if (p.stoveHeating && idx >= 1 && idx <= 4) {
                stoveFlameLayer.rect(pt.x + ox, fy - 2, 1, 1).fill(0xe6eef7);
              }
            });

            stoveBlueHalo.visible = true;
            stoveBlueHalo.x = pt.x;
            stoveBlueHalo.y = pt.y + 1;
            stoveBlueHalo.alpha = (p.stoveHeating ? 0.44 : 0.22) + Math.sin(elapsed * 14) * 0.04;

            const steamCount = p.stoveHeating ? 7 : 4;
            for (let i = 0; i < steamCount; i++) {
              const phase = (elapsed * (p.stoveHeating ? 1.05 : 0.85) + i / steamCount) % 1;
              const sy = Math.round(pt.y - (mokaOnStove ? 23 : 11) - phase * (p.stoveHeating ? 18 : 11));
              const sx = Math.round(pt.x - 1 + Math.sin(phase * 5.2 + i) * 2.6);
              const size = phase < 0.7 ? 2 : 1;
              const alpha = (p.stoveHeating ? 0.92 : 0.72) * (1 - phase * 0.55);
              if (p.stoveHeating) {
                steamLayer
                  .rect(sx + 1, sy + 1, size, size)
                  .fill({ color: 0x82a2c9, alpha: alpha * 0.35 });
              }
              const col = phase < 0.5 ? 0xfff9ee : 0xd1c8c4;
              steamLayer
                .rect(sx, sy, size, size)
                .fill({ color: col, alpha });
            }
          }
        } else {
          stoveBlueHalo.visible = false;
        }

        // Gentle cozy rising steam over ceramic mug when freshly brewed ("Conforto +")
        if (p.comfortActive) {
          const mugPlaced = p.placedItems.find((it) => it.id === "mug");
          const mugSlot = mugPlaced ? PLACEMENT_SLOTS.find((s) => s.id === mugPlaced.slotId) : null;
          if (mugSlot) {
            const mpt = isoToCabinPx(mugSlot.u, mugSlot.v, mugSlot.z);
            for (let i = 0; i < 3; i++) {
              const phase = (elapsed * 0.75 + i * 0.33) % 1;
              const sy = Math.round(mpt.y - 14 - phase * 9);
              const sx = Math.round(mpt.x + Math.sin(phase * 5 + i) * 1.4);
              steamLayer
                .rect(sx, sy, 1, 1)
                .fill({ color: 0xfff5c7, alpha: 0.78 * (1 - phase * 0.7) });
            }
          }
        }

        // Animated diagonal pixel raindrops on panoramic window in Storm Day OR live coastal rain!
        rainLayer.clear();
        if (p.atmosphere === "storm" || p.isRaining) {
          for (const drop of rainDrops) {
            drop.y += drop.speed * dt;
            drop.x -= drop.speed * 0.16 * dt;
            if (drop.y > winBR.y + 6) {
              drop.y = winTL.y - 4;
              drop.x = winTL.x + Math.random() * 68;
            }
            const rx = Math.round(drop.x);
            const ry = Math.round(drop.y);
            for (let k = 0; k < drop.len; k++) {
              rainLayer
                .rect(rx + Math.floor(k * 0.25), ry - k, 1, 1)
                .fill({ color: 0xb4cbe0, alpha: 0.85 });
            }
            rainLayer.rect(rx, ry + 1, 1, 1).fill({ color: 0xe6eef7, alpha: 0.96 });
          }
        }

        // Subtle pulse on valid slot pads while holding an item
        slotLayer.alpha = p.holdingItem ? 0.78 + Math.sin(elapsed * 5.2) * 0.22 : 1;
      });

      const onResize = () => updateLayout();
      window.addEventListener("resize", onResize);
      cleanupListeners = () => {
        window.removeEventListener("resize", onResize);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        canvasEl.removeEventListener("wheel", onWheel);
      };
    };

    init();

    return () => {
      disposed = true;
      syncVisualsRef.current = null;
      resetViewRef.current = null;
      cleanupListeners?.();
      if (app && initialized) {
        app.destroy(true, { children: true });
      }
    };
  }, []);

  return <div ref={hostRef} className="w-full h-full relative" />;
}
