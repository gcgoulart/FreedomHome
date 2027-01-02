import { Assets, Rectangle, Texture } from "pixi.js";

export type Direction8 = "E" | "SE" | "S" | "SW" | "W" | "NW" | "N" | "NE";

export interface VehicleSheetMetadata {
  id: string;
  image: string;
  frameWidth: number;
  frameHeight: number;
  anchorX: number;
  anchorY: number;
  directions: Direction8[];
}

export interface LoadedVehicleSheet {
  meta: VehicleSheetMetadata;
  textures: Record<Direction8, Texture>;
}

const DEFAULT_META: VehicleSheetMetadata = {
  id: "ducato-campervan-v1",
  image: "/assets/vehicles/motorhome-sheet.png",
  frameWidth: 40,
  frameHeight: 32,
  anchorX: 0.5,
  anchorY: 0.74,
  directions: ["E", "SE", "S", "SW", "W", "NW", "N", "NE"]
};

let cachedSheet: LoadedVehicleSheet | null = null;

/**
 * Loads the modular 8-direction vehicle spritesheet.
 * Future Fiat Ducato .glb isometric bakes only need to replace
 * `public/assets/vehicles/motorhome-sheet.png` + `.json`.
 */
export async function loadVehicleSheet(
  metaUrl = "/assets/vehicles/motorhome-sheet.json"
): Promise<LoadedVehicleSheet> {
  if (cachedSheet) return cachedSheet;

  let meta = DEFAULT_META;
  try {
    const resp = await fetch(metaUrl);
    if (resp.ok) {
      meta = (await resp.json()) as VehicleSheetMetadata;
    }
  } catch {
    meta = DEFAULT_META;
  }

  const baseTex = await Assets.load<Texture>(meta.image);
  baseTex.source.scaleMode = "nearest";

  const textures = {} as Record<Direction8, Texture>;
  meta.directions.forEach((dir, idx) => {
    const frame = new Rectangle(
      idx * meta.frameWidth,
      0,
      meta.frameWidth,
      meta.frameHeight
    );
    const subTex = new Texture({
      source: baseTex.source,
      frame
    });
    textures[dir] = subTex;
  });

  cachedSheet = { meta, textures };
  return cachedSheet;
}

/**
 * Maps a screen-space motion vector (dx, dy) in pixels to one of the 8 compass directions.
 * 0 deg = East (+dx), 90 deg = South (+dy).
 */
export function vectorToDirection8(dx: number, dy: number): Direction8 {
  const dirs: Direction8[] = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  if (Math.hypot(dx, dy) < 1e-5) return "SE";
  const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  const idx = Math.round(deg / 45) % 8;
  return dirs[idx];
}
