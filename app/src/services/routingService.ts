import economyRaw from "../data/economy.config.json";
import type {
  EconomyConfig,
  LatLon,
  OsmRegionSnapshot,
  PassportStamp,
  PlannedRoute,
  RouteLeg,
  ZoneKind
} from "../types/game";
import { haversineKm, polylineLengthKm } from "./travelClock";

const economy = economyRaw as EconomyConfig;

interface OsrmLegResult {
  polyline: LatLon[];
  distanceKm: number;
  durationMs: number;
}

/**
 * Queries free public OSRM driving endpoint (R$ 0,00, no API key required).
 * Returns null if offline/rate-limited so we fall back seamlessly to the local OSM road graph.
 */
async function fetchOsrmSegment(from: LatLon, to: LatLon): Promise<OsrmLegResult | null> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: Array<[number, number]> };
      }>;
    };
    const route = data.routes?.[0];
    if (!route || !route.geometry?.coordinates?.length) return null;
    const polyline: LatLon[] = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    return {
      polyline,
      distanceKm: Math.max(0.1, route.distance / 1000),
      durationMs: Math.max(15000, Math.round(route.duration * 1000))
    };
  } catch {
    return null;
  }
}

/**
 * Offline Dijkstra road-graph fallback over the local `region0-osm.json` road network.
 * Guarantees realistic street-following routes even with zero internet connection on mobile!
 */
function routeOnLocalOsmGraph(
  osm: OsmRegionSnapshot,
  from: LatLon,
  to: LatLon,
  allowOffroad: boolean
): OsrmLegResult {
  // Build lightweight spatial graph from OSM road vertices
  const nodeKey = (pt: LatLon) => `${Math.round(pt[0] * 4000)},${Math.round(pt[1] * 4000)}`;
  const nodes = new Map<string, LatLon>();
  const adj = new Map<string, Array<{ to: string; cost: number }>>();

  const addEdge = (aKey: string, bKey: string, cost: number) => {
    let listA = adj.get(aKey);
    if (!listA) {
      listA = [];
      adj.set(aKey, listA);
    }
    listA.push({ to: bKey, cost });
  };

  for (const road of osm.roads) {
    if (road.offroad && !allowOffroad) continue;
    const weightFactor = road.cls === "primary" ? 0.85 : road.cls === "secondary" ? 1.0 : road.offroad ? 1.5 : 1.15;
    for (let i = 0; i < road.pts.length; i++) {
      const k = nodeKey(road.pts[i]);
      if (!nodes.has(k)) nodes.set(k, road.pts[i]);
      if (i > 0) {
        const prevK = nodeKey(road.pts[i - 1]);
        if (prevK !== k) {
          const d = haversineKm(road.pts[i - 1], road.pts[i]) * weightFactor;
          addEdge(prevK, k, d);
          addEdge(k, prevK, d);
        }
      }
    }
  }

  // Find closest graph nodes to `from` and `to`
  let startKey: string | null = null;
  let endKey: string | null = null;
  let bestStart = Infinity;
  let bestEnd = Infinity;
  for (const [k, pt] of nodes) {
    const ds = haversineKm(from, pt);
    if (ds < bestStart) {
      bestStart = ds;
      startKey = k;
    }
    const de = haversineKm(to, pt);
    if (de < bestEnd) {
      bestEnd = de;
      endKey = k;
    }
  }

  if (!startKey || !endKey || startKey === endKey) {
    const dist = Math.max(0.2, haversineKm(from, to));
    return {
      polyline: [from, to],
      distanceKm: dist,
      durationMs: Math.max(20000, Math.round((dist / 38) * 3600 * 1000))
    };
  }

  // Run bounded A* search
  const targetPt = nodes.get(endKey)!;
  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, string>();
  const open: Array<{ k: string; f: number }> = [{ k: startKey, f: haversineKm(nodes.get(startKey)!, targetPt) }];
  const closed = new Set<string>();

  let found = false;
  let guard = 0;
  while (open.length > 0 && guard < 18000) {
    guard++;
    // Pop lowest f
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    if (cur.k === endKey) {
      found = true;
      break;
    }
    if (closed.has(cur.k)) continue;
    closed.add(cur.k);

    const curG = gScore.get(cur.k) ?? Infinity;
    for (const edge of adj.get(cur.k) ?? []) {
      if (closed.has(edge.to)) continue;
      const tentative = curG + edge.cost;
      if (tentative < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, cur.k);
        gScore.set(edge.to, tentative);
        const h = haversineKm(nodes.get(edge.to)!, targetPt) * 0.85;
        open.push({ k: edge.to, f: tentative + h });
      }
    }
  }

  if (found) {
    const poly: LatLon[] = [to];
    let cur: string | undefined = endKey;
    while (cur) {
      poly.push(nodes.get(cur)!);
      cur = cameFrom.get(cur);
    }
    poly.push(from);
    poly.reverse();
    const dist = Math.max(0.2, polylineLengthKm(poly));
    const avgKmh = allowOffroad ? 28 : 42;
    return {
      polyline: poly,
      distanceKm: dist,
      durationMs: Math.max(25000, Math.round((dist / avgKmh) * 3600 * 1000))
    };
  }

  // Last-resort smooth coastal interpolation if disconnected sub-graph
  const dist = Math.max(0.2, haversineKm(from, to) * 1.25);
  return {
    polyline: [from, [(from[0] + to[0]) * 0.5, (from[1] + to[1]) * 0.5], to],
    distanceKm: dist,
    durationMs: Math.max(25000, Math.round((dist / 36) * 3600 * 1000))
  };
}

async function computeRoadLeg(
  osm: OsmRegionSnapshot,
  from: LatLon,
  to: LatLon,
  label: string,
  kind: "road" | "offroad"
): Promise<{ leg: RouteLeg; source: "osrm" | "local-graph" }> {
  const osrm = await fetchOsrmSegment(from, to);
  if (osrm) {
    return {
      leg: {
        kind,
        label,
        polyline: osrm.polyline,
        distanceKm: osrm.distanceKm,
        durationMs: osrm.durationMs
      },
      source: "osrm"
    };
  }
  const local = routeOnLocalOsmGraph(osm, from, to, kind === "offroad");
  return {
    leg: {
      kind,
      label,
      polyline: local.polyline,
      distanceKm: local.distanceKm,
      durationMs: local.durationMs
    },
    source: "local-graph"
  };
}

export interface RouteValidationIssue {
  code: "castelhanos_offroad" | "castelhanos_health" | "ferry_health" | "ferry_balance" | "insufficient_fuel";
  title: string;
  detail: string;
}

export function validatePlannedRoute(
  route: PlannedRoute,
  state: {
    roadBalanceBrl: number;
    fuelPercent: number;
    mechanicalPercent: number;
    offroadKitInstalled: boolean;
  }
): RouteValidationIssue[] {
  const issues: RouteValidationIssue[] = [];

  if (route.destinationPoint.requiresOffroad) {
    if (!state.offroadKitInstalled) {
      issues.push({
        code: "castelhanos_offroad",
        title: "Kit Off-road completo obrigatório",
        detail: "A estrada de terra do Parque Estadual até Castelhanos exige suspensão elevada, pneus AT e kit off-road instalado."
      });
    }
    if (state.mechanicalPercent < economy.mechanical.minHealthForCastelhanosPercent) {
      issues.push({
        code: "castelhanos_health",
        title: `Saúde Mecânica ≥ ${economy.mechanical.minHealthForCastelhanosPercent}%`,
        detail: `Sua mecânica atual está em ${Math.round(state.mechanicalPercent)}%. Faça uma revisão no Cofre antes de encarar a trilha.`
      });
    }
  }

  if (route.includesFerry) {
    if (state.mechanicalPercent < economy.mechanical.minHealthForFerryPercent) {
      issues.push({
        code: "ferry_health",
        title: `Saúde Mecânica ≥ ${economy.mechanical.minHealthForFerryPercent}% para a balsa`,
        detail: `Para embarcar na travessia São Sebastião ↔ Ilhabela com segurança, mantenha a mecânica em pelo menos ${economy.mechanical.minHealthForFerryPercent}% (atual: ${Math.round(state.mechanicalPercent)}%).`
      });
    }
    if (state.roadBalanceBrl < route.ferryCostBrl) {
      issues.push({
        code: "ferry_balance",
        title: `Saldo de Estrada insuficiente para a balsa (R$ ${route.ferryCostBrl.toFixed(2).replace(".", ",")})`,
        detail: "Registre um aporte no Fundo do Motorhome no Cofre para custear a tarifa realista da balsa."
      });
    }
  }

  if (state.fuelPercent < Math.max(2, route.estimatedFuelPercent)) {
    issues.push({
      code: "insufficient_fuel",
      title: "Combustível insuficiente no tanque",
      detail: `Esta viagem consome cerca de ${route.estimatedFuelPercent.toFixed(1)}% do tanque (${route.roadDistanceKm.toFixed(1)} km). Abasteça no Cofre antes de partir.`
    });
  }

  return issues;
}

/**
 * Plans a full real-world route from current van location to a destination stamp,
 * automatically splitting mainland ↔ island trips into land leg + ferry crossing + land leg!
 */
export async function planRouteToStamp(
  osm: OsmRegionSnapshot,
  origin: { name: string; lat: number; lon: number; zone: ZoneKind },
  destination: PassportStamp
): Promise<PlannedRoute> {
  const fromPt: LatLon = [origin.lat, origin.lon];
  const toPt: LatLon = [destination.lat, destination.lon];
  const pierMain: LatLon = [economy.ferry.pierMainland.lat, economy.ferry.pierMainland.lon];
  const pierIsl: LatLon = [economy.ferry.pierIsland.lat, economy.ferry.pierIsland.lon];

  const includesFerry = origin.zone !== destination.zone;
  const legs: RouteLeg[] = [];
  let source: "osrm" | "local-graph" = "osrm";

  if (!includesFerry) {
    const legKind = destination.requiresOffroad ? "offroad" : "road";
    const res = await computeRoadLeg(
      osm,
      fromPt,
      toPt,
      destination.requiresOffroad ? "Estrada de Castelhanos (terra)" : "Trecho rodoviário",
      legKind
    );
    legs.push(res.leg);
    source = res.source;
  } else {
    const startPier = origin.zone === "mainland" ? pierMain : pierIsl;
    const endPier = destination.zone === "island" ? pierIsl : pierMain;
    const ferryPoly =
      origin.zone === "mainland"
        ? osm.ferryRoute
        : [...osm.ferryRoute].reverse();

    // Leg 1: origin -> departure pier
    if (haversineKm(fromPt, startPier) > 0.18) {
      const l1 = await computeRoadLeg(osm, fromPt, startPier, "Acesso ao píer da balsa", "road");
      legs.push(l1.leg);
      if (l1.source === "local-graph") source = "local-graph";
    }

    // Leg 2: Ferry crossing across São Sebastião Channel
    const ferryDist = Math.max(2.9, polylineLengthKm(ferryPoly));
    legs.push({
      kind: "ferry",
      label: "Travessia da Balsa (Canal)",
      polyline: ferryPoly,
      distanceKm: ferryDist,
      durationMs: economy.ferry.crossingDurationMinutes * 60 * 1000
    });

    // Leg 3: arrival pier -> destination
    if (haversineKm(endPier, toPt) > 0.18) {
      const l3Kind = destination.requiresOffroad ? "offroad" : "road";
      const l3 = await computeRoadLeg(
        osm,
        endPier,
        toPt,
        destination.requiresOffroad ? "Estrada de Castelhanos (terra)" : "Trecho na ilha",
        l3Kind
      );
      legs.push(l3.leg);
      if (l3.source === "local-graph") source = "local-graph";
    }
  }

  const routePolyline: LatLon[] = [];
  let totalDistanceKm = 0;
  let roadDistanceKm = 0;
  let offroadDistanceKm = 0;
  let totalDurationMs = 0;

  for (const leg of legs) {
    totalDistanceKm += leg.distanceKm;
    totalDurationMs += leg.durationMs;
    if (leg.kind === "road") roadDistanceKm += leg.distanceKm;
    if (leg.kind === "offroad") {
      roadDistanceKm += leg.distanceKm;
      offroadDistanceKm += leg.distanceKm;
    }
    for (let i = 0; i < leg.polyline.length; i++) {
      if (routePolyline.length > 0 && i === 0) continue;
      routePolyline.push(leg.polyline[i]);
    }
  }

  const ferryCostBrl = includesFerry ? economy.ferry.saoSebastiaoIlhabelaFareBrl : 0;
  const estimatedFuelCostBrl = Number((roadDistanceKm * economy.fuel.costPerKmBrl).toFixed(2));
  const estimatedFuelPercent = (roadDistanceKm / economy.fuel.fullTankRangeKm) * 100;
  const estimatedMechanicalWear =
    (roadDistanceKm - offroadDistanceKm) * economy.mechanical.wearPercentPerKmRoad +
    offroadDistanceKm * economy.mechanical.wearPercentPerKmOffroad;

  return {
    departurePoint: origin,
    destinationPoint: {
      id: destination.id,
      name: destination.name,
      lat: destination.lat,
      lon: destination.lon,
      zone: destination.zone,
      requiresOffroad: destination.requiresOffroad
    },
    routePolyline,
    legs,
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    roadDistanceKm: Number(roadDistanceKm.toFixed(2)),
    offroadDistanceKm: Number(offroadDistanceKm.toFixed(2)),
    totalDurationMs,
    includesFerry,
    ferryCostBrl,
    estimatedFuelCostBrl,
    estimatedFuelPercent: Number(estimatedFuelPercent.toFixed(1)),
    estimatedMechanicalWear: Number(estimatedMechanicalWear.toFixed(1)),
    source
  };
}
