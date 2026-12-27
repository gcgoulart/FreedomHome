/**
 * FreedomHome Locked Hi-Bit Master Palette (60 colors).
 * Strict art rules:
 * - ZERO pure black (#000000); use sel-out dark tones (#462A24, #262835, #1B1926).
 * - Hue-shifted lighting: warm cream/amber highlights, cool slate/plum shadows.
 */
export const PALETTE = {
  // Selective outlines (never #000000)
  selInk: "#1B1926",
  selSlate: "#262835",
  selPlum: "#2E283B",
  selWarmPlum: "#3A2D39",
  selWood: "#462A24",
  selUmber: "#2A241E",

  // Freijo wood & slatted walls/ceiling
  wood0: "#4F3527",
  wood1: "#6E4A34",
  wood2: "#8E6244",
  wood3: "#B0805B",
  wood4: "#CFA074",
  wood5: "#E6BE91",
  wood6: "#F4DAB4",

  // Oak floor planks
  oak0: "#473429",
  oak1: "#604838",
  oak2: "#7B5E48",
  oak3: "#97775D",
  oak4: "#B49478",

  // Matte white MDF / ceramics / bedding
  cream0: "#8B8591",
  cream1: "#B0A9B0",
  cream2: "#D1C8C4",
  cream3: "#E8DFD5",
  cream4: "#F5EFE4",
  cream5: "#FFF9EE",

  // Terracotta / blanket / passport cover / brick accents
  terra0: "#592727",
  terra1: "#843A33",
  terra2: "#AE5241",
  terra3: "#CE7056",
  terra4: "#E59573",
  terra5: "#F4BD9A",

  // Moss green / indoor plants / Ilhabela Atlantic forest
  moss0: "#1F332E",
  moss1: "#2D4C3E",
  moss2: "#426B4D",
  moss3: "#5F8E5B",
  moss4: "#85B06B",
  moss5: "#B3CF86",

  // Brushed inox / moka pot / stove / window frame
  metal0: "#363B4B",
  metal1: "#525A6E",
  metal2: "#758096",
  metal3: "#9AA6BA",
  metal4: "#C3CEDE",
  metal5: "#E6EEF7",

  // Twilight / storm / Sao Sebastiao channel sea
  sky0: "#182138",
  sky1: "#263659",
  sky2: "#3B527D",
  sky3: "#5876A3",
  sky4: "#82A2C9",
  sky5: "#B4CBE0",

  // Warm 3000K LED & Golden Hour sunset glow
  amber0: "#9E4B23",
  amber1: "#CC6D2B",
  amber2: "#EB9438",
  amber3: "#F9BE59",
  amber4: "#FFE18B",
  amber5: "#FFF5C7",

  // Unpacking cardboard box
  box0: "#5A4230",
  box1: "#7D5E43",
  box2: "#A47F5B",
  box3: "#C5A078",
  box4: "#DEC09B"
} as const;
