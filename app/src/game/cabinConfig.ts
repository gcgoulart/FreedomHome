export type AtmosphereMode = "sunset" | "night" | "storm";
export type ItemId = "moka" | "mug" | "passport";
export type SurfaceKind = "stove" | "counter" | "table" | "shelf";

// Exact shared 2:1 isometric projection constants matching asset-pipeline/bake-phase0-sprites.mjs
export const CABIN_W = 360;
export const CABIN_H = 236;
export const ISO_OX = 154;
export const ISO_OY = 86;

export function isoToCabinPx(u: number, v: number, z = 0): { x: number; y: number } {
  return {
    x: Math.round(ISO_OX + (u - v) * 2),
    y: Math.round(ISO_OY + (u + v) - z)
  };
}

export interface PlacementSlot {
  id: string;
  label: string;
  surface: SurfaceKind;
  u: number;
  v: number;
  z: number;
  radiusPx: number;
  allowedItems: ItemId[];
}

export interface ItemDefinition {
  id: ItemId;
  name: string;
  subtitle: string;
  spriteUrl: string;
  shadowUrl: string;
  anchorX: number;
  anchorY: number;
  foleyKind: "metal" | "ceramic" | "paper";
  defaultSlotId: string;
}

export const ITEM_DEFS: Record<ItemId, ItemDefinition> = {
  moka: {
    id: "moka",
    name: "Cafeteira Moka",
    subtitle: "Encaixa no fogão (com vapor) ou na bancada",
    spriteUrl: "/sprites/item_moka.png",
    shadowUrl: "/sprites/shadow_small.png",
    anchorX: 0.47,
    anchorY: 0.90,
    foleyKind: "metal",
    defaultSlotId: "stove-left"
  },
  mug: {
    id: "mug",
    name: "Caneca de Cerâmica",
    subtitle: "Encaixa na mesa, na bancada ou na prateleira",
    spriteUrl: "/sprites/item_mug.png",
    shadowUrl: "/sprites/shadow_small.png",
    anchorX: 0.44,
    anchorY: 0.88,
    foleyKind: "ceramic",
    defaultSlotId: "table-left"
  },
  passport: {
    id: "passport",
    name: "Caderno de Passaporte",
    subtitle: "Encaixa na mesa ou prateleira • toque para ver selos",
    spriteUrl: "/sprites/item_passport.png",
    shadowUrl: "/sprites/shadow_medium.png",
    anchorX: 0.50,
    anchorY: 0.78,
    foleyKind: "paper",
    defaultSlotId: "table-right"
  }
};

export const UNPACK_ORDER: ItemId[] = ["moka", "mug", "passport"];

export const PLACEMENT_SLOTS: PlacementSlot[] = [
  // 2-Burner Cooktop Stove (Moka steams when placed here!)
  { id: "stove-left", label: "Fogão (boca esq.)", surface: "stove", u: 22.8, v: 8.5, z: 24, radiusPx: 14, allowedItems: ["moka"] },
  { id: "stove-right", label: "Fogão (boca dir.)", surface: "stove", u: 29.2, v: 8.5, z: 24, radiusPx: 14, allowedItems: ["moka"] },

  // Kitchen Freijo Countertop
  { id: "counter-mid", label: "Bancada", surface: "counter", u: 38.2, v: 8.8, z: 23, radiusPx: 14, allowedItems: ["moka", "mug"] },

  // Dining / Work Table
  { id: "table-left", label: "Mesa (lado esq.)", surface: "table", u: 57.5, v: 35.5, z: 20, radiusPx: 16, allowedItems: ["mug", "passport"] },
  { id: "table-right", label: "Mesa (lado dir.)", surface: "table", u: 65.5, v: 32.5, z: 20, radiusPx: 16, allowedItems: ["mug", "passport"] },

  // Floating Upper Shelf
  { id: "shelf-left", label: "Prateleira (esq.)", surface: "shelf", u: 61.0, v: 3.8, z: 46, radiusPx: 13, allowedItems: ["mug", "passport"] },
  { id: "shelf-right", label: "Prateleira (dir.)", surface: "shelf", u: 68.5, v: 3.8, z: 46, radiusPx: 13, allowedItems: ["mug", "passport"] }
];

export const BOX_ISO_POS = { u: 34, v: 26, z: 0 };

// 10 Stamps Preview for São Sebastião ↔ Ilhabela (Estado Zero)
export interface StampPreview {
  id: string;
  name: string;
  city: "São Sebastião" | "Ilhabela" | "Canal";
  collected: boolean;
  accent: string;
  note: string;
}

export const INITIAL_REGION_STAMPS: StampPreview[] = [
  { id: "centro-ss", name: "Centro Histórico", city: "São Sebastião", collected: true, accent: "#CE7056", note: "Casarões coloniais e café na praça" },
  { id: "balsa", name: "Travessia da Balsa", city: "Canal", collected: true, accent: "#5876A3", note: "Brisa do canal rumo à ilha" },
  { id: "vila-ib", name: "Vila de Ilhabela", city: "Ilhabela", collected: false, accent: "#EB9438", note: "Píer, lojinhas e pôr do sol" },
  { id: "baepi", name: "Mirante do Baepi", city: "Ilhabela", collected: false, accent: "#5F8E5B", note: "Vista panorâmica do canal inteiro" },
  { id: "maresias", name: "Praia de Maresias", city: "São Sebastião", collected: false, accent: "#82A2C9", note: "Orla longa e boa estrutura de apoio" },
  { id: "juquehy", name: "Praia de Juquehy", city: "São Sebastião", collected: false, accent: "#F9BE59", note: "Fim de tarde calmo perto da areia" },
  { id: "curral", name: "Praia do Curral", city: "Ilhabela", collected: false, accent: "#E59573", note: "Entardecer dourado voltado para o continente" },
  { id: "toca", name: "Cachoeira da Toca", city: "Ilhabela", collected: false, accent: "#85B06B", note: "Mata Atlântica e engenho tradicional" },
  { id: "castelhanos", name: "Baía de Castelhanos", city: "Ilhabela", collected: false, accent: "#426B4D", note: "Estrada de terra (requer suspensão)" },
  { id: "ponta-canas", name: "Farol Ponta das Canas", city: "Ilhabela", collected: false, accent: "#AE5241", note: "Norte da ilha com mar aberto" }
];
