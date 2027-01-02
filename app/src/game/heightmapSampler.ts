import { Texture } from "pixi.js";
import type { PilotTileEntry } from "./pilotProjection";

export interface LoadedHeightBuffer {
  tile: PilotTileEntry;
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface OccluderEntry {
  tile: PilotTileEntry;
  texture: Texture;
}

export interface TileGroupFake3d {
  buffers: LoadedHeightBuffer[];
  occluderTextures: OccluderEntry[];
  sampleHeightMeters: (worldX: number, worldY: number) => number;
  dispose: () => void;
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

/**
 * On-demand lazy loader for a single hub/district group's Fake 3D heightmaps & occluder textures (`height >= 4.2m`).
 * Includes `dispose()` so off-screen hubs release GPU texture memory cleanly on mobile!
 */
export async function loadTileGroupFake3d(
  tiles: PilotTileEntry[],
  heightMaxMeters: number
): Promise<TileGroupFake3d> {
  const buffers: LoadedHeightBuffer[] = [];
  const occluderTextures: OccluderEntry[] = [];
  const thresholdByte = Math.round((4.2 / heightMaxMeters) * 255);

  for (const tile of tiles) {
    try {
      const [hImg, pImg] = await Promise.all([
        loadHtmlImage(tile.heightPublicPng),
        loadHtmlImage(tile.paintedWebp)
      ]);
      const w = hImg.width;
      const h = hImg.height;
      const hCanvas = document.createElement("canvas");
      hCanvas.width = w;
      hCanvas.height = h;
      const hCtx = hCanvas.getContext("2d")!;
      hCtx.drawImage(hImg, 0, 0);
      const hData = hCtx.getImageData(0, 0, w, h).data;
      buffers.push({ tile, width: w, height: h, data: hData });

      const occCanvas = document.createElement("canvas");
      occCanvas.width = w;
      occCanvas.height = h;
      const occCtx = occCanvas.getContext("2d")!;
      occCtx.drawImage(pImg, 0, 0, w, h);
      const occImgData = occCtx.getImageData(0, 0, w, h);
      const occ = occImgData.data;

      for (let i = 0; i < occ.length; i += 4) {
        if (hData[i] < thresholdByte) {
          occ[i + 3] = 0;
        }
      }
      occCtx.putImageData(occImgData, 0, 0);
      const occTex = Texture.from(occCanvas);
      occTex.source.scaleMode = "nearest";
      occluderTextures.push({ tile, texture: occTex });
    } catch {
      // Gracefully continue if an optional tile asset is unavailable
    }
  }

  const sampleHeightMeters = (worldX: number, worldY: number): number => {
    for (const buf of buffers) {
      const r = buf.tile.worldPixelRect;
      if (worldX >= r.x && worldX < r.x + r.width && worldY >= r.y && worldY < r.y + r.height) {
        const px = Math.max(0, Math.min(buf.width - 1, Math.floor(((worldX - r.x) / r.width) * buf.width)));
        const py = Math.max(0, Math.min(buf.height - 1, Math.floor(((worldY - r.y) / r.height) * buf.height)));
        const byte = buf.data[(py * buf.width + px) * 4];
        return (byte / 255) * heightMaxMeters;
      }
    }
    return 0;
  };

  const dispose = () => {
    for (const entry of occluderTextures) {
      entry.texture.destroy(true);
    }
    occluderTextures.length = 0;
    buffers.length = 0;
  };

  return { buffers, occluderTextures, sampleHeightMeters, dispose };
}
