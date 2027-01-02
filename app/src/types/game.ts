export type LatLon = [number, number]; // [lat, lon]

export type ZoneKind = "mainland" | "island";

export interface PassportStamp {
  id: string;
  name: string;
  city: "São Sebastião" | "Ilhabela" | "Canal";
  zone: ZoneKind;
  lat: number;
  lon: number;
  collectedByDefault: boolean;
  accent: string;
  note: string;
  requiresFerryFromMainland: boolean;
  requiresOffroad: boolean;
  minMechanicalPercent: number;
}

export interface PassportRegionData {
  regionId: string;
  regionName: string;
  stateName: string;
  stamps: PassportStamp[];
}

export interface EconomyConfig {
  currency: "BRL";
  locale: "pt-BR";
  conversionRateRealToGame: number;
  initialState: {
    roadBalanceBrl: number;
    workshopBalanceBrl: number;
    fuelPercent: number;
    mechanicalPercent: number;
    offroadKitInstalled: boolean;
    yieldProgressBrl: number;
    surpriseBoxesEarned: number;
  };
  fuel: {
    costPerKmBrl: number;
    fullTankRangeKm: number;
    fullTankCostBrl: number;
    reserveAlertPercent: number;
  };
  mechanical: {
    wearPercentPerKmRoad: number;
    wearPercentPerKmOffroad: number;
    maintenanceCostPerPercentBrl: number;
    minHealthForFerryPercent: number;
    minHealthForCastelhanosPercent: number;
  };
  ferry: {
    saoSebastiaoIlhabelaFareBrl: number;
    crossingDurationMinutes: number;
    pierMainland: { name: string; lat: number; lon: number };
    pierIsland: { name: string; lat: number; lon: number };
  };
  yields: {
    surpriseBoxTargetBrl: number;
  };
}

export interface OsmRoad {
  id: number;
  cls: "primary" | "secondary" | "local" | "offroad";
  name: string;
  offroad: boolean;
  pts: LatLon[];
}

export interface OsmBuilding {
  id: number;
  h: number;
  pts: LatLon[];
}

export interface OsmRegionSnapshot {
  meta: {
    regionId: string;
    source: string;
    fetchedAtUtc: string;
    bbox: { south: number; west: number; north: number; east: number };
    counts: {
      landmasses: number;
      beaches: number;
      parks: number;
      roads: number;
      offroadSegments: number;
      buildings: number;
    };
  };
  ferryRoute: LatLon[];
  landmasses: Array<{ kind: "island" | "mainland"; pts: LatLon[] }>;
  beaches: Array<{ name: string; pts: LatLon[]; closed: boolean }>;
  parks: Array<{ name: string; pts: LatLon[] }>;
  forestClusters: LatLon[];
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  anchors: Array<{
    id: string;
    name: string;
    lat: number;
    lon: number;
    zone: ZoneKind;
    requiresOffroad: boolean;
  }>;
}

export type RouteLegKind = "road" | "ferry" | "offroad";

export interface RouteLeg {
  kind: RouteLegKind;
  label: string;
  polyline: LatLon[];
  distanceKm: number;
  durationMs: number;
}

export interface PlannedRoute {
  departurePoint: { name: string; lat: number; lon: number; zone: ZoneKind };
  destinationPoint: {
    id: string;
    name: string;
    lat: number;
    lon: number;
    zone: ZoneKind;
    requiresOffroad: boolean;
  };
  routePolyline: LatLon[];
  legs: RouteLeg[];
  totalDistanceKm: number;
  roadDistanceKm: number;
  offroadDistanceKm: number;
  totalDurationMs: number;
  includesFerry: boolean;
  ferryCostBrl: number;
  estimatedFuelCostBrl: number;
  estimatedFuelPercent: number;
  estimatedMechanicalWear: number;
  source: "osrm" | "local-graph";
}

export interface ActiveTrip {
  id: string;
  routePolyline: LatLon[];
  legs: RouteLeg[];
  startTimeUtc: number;
  totalDurationMs: number;
  totalDistanceKm: number;
  roadDistanceKm: number;
  offroadDistanceKm: number;
  includesFerry: boolean;
  ferryCostBrl: number;
  status: "traveling" | "sheltered" | "arrived";
  pausedAtUtc?: number;
  departurePoint: { name: string; lat: number; lon: number; zone: ZoneKind };
  destinationPoint: {
    id: string;
    name: string;
    lat: number;
    lon: number;
    zone: ZoneKind;
  };
  /** Tracks how much distance has already been billed for fuel/wear so repeated ticks stay exact */
  appliedDistanceKm: number;
}

export interface StormShelterState {
  active: boolean;
  triggeredAtUtc: number;
  amountBrl: number;
  note: string;
}

export type TransactionKind =
  | "deposit_motorhome"
  | "deposit_reserve"
  | "deposit_yield"
  | "withdraw_reserve"
  | "spend_fuel"
  | "spend_ferry"
  | "spend_maintenance"
  | "spend_groceries"
  | "spend_eat_out"
  | "spend_camping";

export interface VaultTransaction {
  id: string;
  timestampUtc: number;
  kind: TransactionKind;
  amountBrl: number;
  note: string;
}
