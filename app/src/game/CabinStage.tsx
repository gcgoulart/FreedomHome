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
  BOX_ISO_POS,
  CABIN_H,
  CABIN_W,
  ITEM_DEFS,
  ItemId,
  isoToCabinPx,
  PLACEMENT_SLOTS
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
  boxRemaining: ItemId[];
  boxDismissed: boolean;
  holdingItem: ItemId | null;
  holdingFlipped: boolean;
  placedItems: PlacedItemState[];
  onTapBox: () => void;
  onTapSlot: (slotId: string) => void;
  onTapPlacedItem: (itemId: ItemId) => void;
}

// Window cutout bounds in cabin pixel coordinates (exact match with bake-phase0-sprites.mjs)
const WIN_U0 = 16;
const WIN_U1 = 54;
const WIN_Z0 = 28;
const WIN_Z1 = 56;

export function CabinStage(props: CabinStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const syncVisualsRef = useRef<(() => void) | null>(null);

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
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let initialized = false;
    let app: Application | null = null;
    let cleanupResize: (() => void) | null = null;

    // Enforce global Nearest-Neighbor crisp pixel rendering in PixiJS v8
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
      host.innerHTML = "";
      host.appendChild(app.canvas);

      // Load all baked hi-bit sprites
      const urls = [
        "/sprites/cabin_shell.png",
        "/sprites/cabin_led_glow.png",
        "/sprites/cabin_sunbeam.png",
        "/sprites/cabin_storm_refuge.png",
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

      // Root diorama container scaled by crisp integer factor (ZERO mixels!)
      const world = new Container();
      app.stage.addChild(world);

      // Subtle atmospheric backdrop card behind the floating Unpacking-style cutaway diorama
      const bgLayer = new Graphics();
      app.stage.addChildAt(bgLayer, 0);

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
      // Place landscape aligned cleanly behind the slanted window opening
      windowSprite.x = winTL.x - 16;
      windowSprite.y = winTL.y - 6;
      windowSprite.mask = windowMask;
      windowContainer.addChild(windowSprite);

      // Animated pixel raindrops sliding down glass in storm mode
      const rainLayer = new Graphics();
      rainLayer.mask = windowMask;
      windowContainer.addChild(rainLayer);

      const rainDrops = Array.from({ length: 28 }, (_, i) => ({
        x: winTL.x + ((i * 19) % 86),
        y: winTL.y + ((i * 13) % 62),
        speed: 24 + (i % 4) * 9,
        len: 4 + (i % 3) * 2
      }));

      world.addChild(windowContainer);

      // --- 2. Main Cabin Shell (wood floor, walls, bed, kitchen, stove, sink, table, shelf, fridge) ---
      const cabinShell = new Sprite(tex("/sprites/cabin_shell.png"));
      world.addChild(cabinShell);

      // --- 3. Contact Shadow Layer (multiply blend mode — items NEVER float!) ---
      const shadowLayer = new Container();
      world.addChild(shadowLayer);

      const boxShadow = new Sprite(tex("/sprites/shadow_box.png"));
      boxShadow.anchor.set(0.5, 0.5);
      boxShadow.blendMode = "multiply";
      boxShadow.alpha = 0.52;
      const boxPx = isoToCabinPx(BOX_ISO_POS.u, BOX_ISO_POS.v, BOX_ISO_POS.z);
      boxShadow.x = boxPx.x;
      boxShadow.y = boxPx.y + 5;
      shadowLayer.addChild(boxShadow);

      // --- 4. Valid Placement Slot Highlights (visible when holding an item) ---
      const slotLayer = new Container();
      world.addChild(slotLayer);

      const slotGraphicsMap = new Map<string, Graphics>();
      for (const slot of PLACEMENT_SLOTS) {
        const g = new Graphics();
        const pt = isoToCabinPx(slot.u, slot.v, slot.z);
        g.x = pt.x;
        g.y = pt.y;
        g.eventMode = "static";
        g.cursor = "pointer";
        g.on("pointertap", () => {
          propsRef.current.onTapSlot(slot.id);
        });
        slotLayer.addChild(g);
        slotGraphicsMap.set(slot.id, g);
      }

      // --- 5. Interactive Depth-Sorted Objects Layer (Cardboard Box + 3 Unpacked Items) ---
      const objectsLayer = new Container();
      objectsLayer.sortableChildren = true;
      world.addChild(objectsLayer);

      // Cardboard box on floor
      const boxSprite = new Sprite(tex("/sprites/box_closed.png"));
      boxSprite.anchor.set(0.5, 0.72);
      boxSprite.x = boxPx.x;
      boxSprite.y = boxPx.y;
      boxSprite.zIndex = BOX_ISO_POS.u + BOX_ISO_POS.v;
      boxSprite.eventMode = "static";
      boxSprite.cursor = "pointer";
      boxSprite.on("pointertap", () => {
        propsRef.current.onTapBox();
      });
      objectsLayer.addChild(boxSprite);

      // Item sprites + their multiply contact shadows
      const itemSprites = new Map<ItemId, Sprite>();
      const itemShadows = new Map<ItemId, Sprite>();
      for (const id of ["moka", "mug", "passport"] as ItemId[]) {
        const def = ITEM_DEFS[id];
        const sh = new Sprite(tex(def.shadowUrl));
        sh.anchor.set(0.5, 0.5);
        sh.blendMode = "multiply";
        sh.alpha = 0.55;
        sh.visible = false;
        shadowLayer.addChild(sh);
        itemShadows.set(id, sh);

        const sp = new Sprite(tex(def.spriteUrl));
        sp.anchor.set(def.anchorX, def.anchorY);
        sp.visible = false;
        sp.eventMode = "static";
        sp.cursor = "pointer";
        sp.on("pointertap", () => {
          propsRef.current.onTapPlacedItem(id);
        });
        objectsLayer.addChild(sp);
        itemSprites.set(id, sp);
      }

      // Pixel-art rising steam above Moka pot when placed on stove
      const steamLayer = new Graphics();
      steamLayer.zIndex = 500;
      objectsLayer.addChild(steamLayer);

      // --- 6. Atmospheric Lighting Overlays (Fullscreen multiply shade -> ZERO rectangular seam around diorama!) ---
      const shadeOverlay = new Graphics();
      shadeOverlay.blendMode = "multiply";
      app.stage.addChild(shadeOverlay);

      const glowContainer = new Container();
      app.stage.addChild(glowContainer);

      const sunbeamSprite = new Sprite(tex("/sprites/cabin_sunbeam.png"));
      sunbeamSprite.blendMode = "screen";
      sunbeamSprite.alpha = 0.56;
      glowContainer.addChild(sunbeamSprite);

      const ledGlowSprite = new Sprite(tex("/sprites/cabin_led_glow.png"));
      ledGlowSprite.blendMode = "screen";
      ledGlowSprite.alpha = 0.94;
      glowContainer.addChild(ledGlowSprite);

      // Pure pixel-art Bayer-dithered warm sanctuary glow for Storm Day (ZERO smooth vector ellipses!)
      const stormRefugeSprite = new Sprite(tex("/sprites/cabin_storm_refuge.png"));
      stormRefugeSprite.blendMode = "screen";
      stormRefugeSprite.alpha = 0.44;
      glowContainer.addChild(stormRefugeSprite);

      // --- Layout Helper: strict clean PHYSICAL integer pixel scale (fills S25+ AMOLED cleanly, ZERO mixels!) ---
      const updateLayout = () => {
        if (!app) return;
        const sw = app.screen.width;
        const sh = app.screen.height;
        const res = app.renderer.resolution;
        const isPortrait = sh > sw;

        const availW = sw - (isPortrait ? 10 : 20);
        const availH = sh - (isPortrait ? 136 : 86);

        // Snap to exact integer multiple of physical screen pixels so every pixel is razor sharp!
        const rawPhysScale = Math.min((availW * res) / CABIN_W, (availH * res) / CABIN_H);
        const intPhysScale = Math.max(1, Math.floor(rawPhysScale));
        const cssScale = intPhysScale / res;

        world.scale.set(cssScale);
        world.x = Math.round((sw - CABIN_W * cssScale) * res * 0.5) / res;
        world.y = Math.round(((sh - CABIN_H * cssScale) * 0.5 + (isPortrait ? -6 : 2)) * res) / res;

        glowContainer.scale.set(cssScale);
        glowContainer.x = world.x;
        glowContainer.y = world.y;

        // Seamless fullscreen backdrop + fullscreen multiply shade (zero rectangular border around diorama!)
        const mode = propsRef.current.atmosphere;
        const bgHex =
          mode === "sunset" ? PALETTE.selPlum : mode === "night" ? PALETTE.sky0 : PALETTE.selInk;
        bgLayer.clear().rect(0, 0, sw, sh).fill(bgHex);

        shadeOverlay.clear();
        if (mode === "sunset") {
          shadeOverlay.rect(0, 0, sw, sh).fill({ color: 0xf4dab4, alpha: 0.12 });
        } else if (mode === "night") {
          shadeOverlay.rect(0, 0, sw, sh).fill({ color: 0x3b527d, alpha: 0.48 });
        } else {
          shadeOverlay.rect(0, 0, sw, sh).fill({ color: 0x263659, alpha: 0.56 });
        }
      };

      const syncVisuals = () => {
        const p = propsRef.current;

        // 1. Window texture + atmosphere overlays
        windowSprite.texture = tex(`/sprites/window_coast_${p.atmosphere}.png`);

        if (p.atmosphere === "sunset") {
          sunbeamSprite.visible = true;
          sunbeamSprite.alpha = 0.56;
          ledGlowSprite.visible = false;
          stormRefugeSprite.visible = false;
        } else if (p.atmosphere === "night") {
          sunbeamSprite.visible = false;
          ledGlowSprite.visible = true;
          ledGlowSprite.alpha = 0.94;
          stormRefugeSprite.visible = false;
        } else {
          // Dia de tempestade: cool slate-blue storm light + cozy warm dithered LED sanctuary!
          sunbeamSprite.visible = false;
          ledGlowSprite.visible = true;
          ledGlowSprite.alpha = 0.96;
          stormRefugeSprite.visible = true;
          stormRefugeSprite.alpha = 0.44;
        }

        // 2. Cardboard box state
        const showBox = !p.boxDismissed;
        boxSprite.visible = showBox;
        boxShadow.visible = showBox;
        if (showBox) {
          boxSprite.texture = tex(p.boxRemaining.length === 3 ? "/sprites/box_closed.png" : "/sprites/box_open.png");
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

        // 4. Highlight valid isometric slots when holding an item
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
            // Crisp 2:1 isometric diamond target pad (no blurry vectors!)
            const r = 10;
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

      // --- 7. Subtle Pixel-Snapped Animation Loop (steam, storm raindrops, LED pulse, settle bounce) ---
      let elapsed = 0;
      app.ticker.add((ticker) => {
        const dt = ticker.deltaMS / 1000;
        elapsed += dt;
        const p = propsRef.current;

        // Gentle box invite pulse when closed & waiting
        if (!p.boxDismissed && p.boxRemaining.length > 0 && !p.holdingItem) {
          const bob = Math.sin(elapsed * 3.2) > 0.72 ? -1 : 0;
          boxSprite.y = boxPx.y + bob;
        } else {
          boxSprite.y = boxPx.y;
        }

        // Subtle LED warmth flicker at night & storm
        if (ledGlowSprite.visible) {
          ledGlowSprite.alpha = (p.atmosphere === "storm" ? 0.92 : 0.88) + Math.sin(elapsed * 4.5) * 0.06;
        }

        // Settle bounce animation for freshly placed items (pixel-snapped 2px drop!)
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

        // Pixel-art rising coffee steam when Moka pot is on the stove!
        steamLayer.clear();
        const mokaPlaced = p.placedItems.find((it) => it.id === "moka");
        if (mokaPlaced && mokaPlaced.slotId.startsWith("stove")) {
          const slot = PLACEMENT_SLOTS.find((s) => s.id === mokaPlaced.slotId);
          if (slot) {
            const pt = isoToCabinPx(slot.u, slot.v, slot.z);
            for (let i = 0; i < 4; i++) {
              const phase = (elapsed * 0.9 + i * 0.25) % 1;
              const sy = Math.round(pt.y - 24 - phase * 12);
              const sx = Math.round(pt.x - 1 + Math.sin(phase * 6 + i) * 2);
              const size = phase < 0.65 ? 2 : 1;
              const col = phase < 0.45 ? 0xfff9ee : 0xd1c8c4;
              steamLayer.rect(sx, sy, size, size).fill({ color: col, alpha: 0.78 * (1 - phase * 0.65) });
            }
          }
        }

        // Animated pixel raindrops sliding down panoramic window in Storm Day mode!
        rainLayer.clear();
        if (p.atmosphere === "storm") {
          for (const drop of rainDrops) {
            drop.y += drop.speed * dt;
            drop.x -= drop.speed * 0.16 * dt;
            if (drop.y > winBR.y + 8) {
              drop.y = winTL.y - 4;
              drop.x = winTL.x + Math.random() * 88;
            }
            const rx = Math.round(drop.x);
            const ry = Math.round(drop.y);
            // Crisp diagonal pixel rain streak + bright droplet head
            for (let k = 0; k < drop.len; k++) {
              rainLayer.rect(rx + Math.floor(k * 0.25), ry - k, 1, 1).fill({ color: 0xb4cbe0, alpha: 0.72 });
            }
            rainLayer.rect(rx, ry + 1, 1, 1).fill({ color: 0xe6eef7, alpha: 0.92 });
          }
        }

        // Subtle pulse on valid slot pads
        if (p.holdingItem) {
          slotLayer.alpha = 0.78 + Math.sin(elapsed * 5.2) * 0.22;
        } else {
          slotLayer.alpha = 1;
        }
      });

      const onResize = () => updateLayout();
      window.addEventListener("resize", onResize);
      cleanupResize = () => {
        window.removeEventListener("resize", onResize);
      };
    };

    init();

    return () => {
      disposed = true;
      syncVisualsRef.current = null;
      cleanupResize?.();
      if (app && initialized) {
        app.destroy(true, { children: true });
      }
    };
  }, []);

  return <div ref={hostRef} className="w-full h-full relative" />;
}
