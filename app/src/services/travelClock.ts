import type { ActiveTrip, LatLon, RouteLegKind } from "../types/game";

export function haversineKm(a: LatLon, b: LatLon): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function polylineLengthKm(pts: LatLon[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += haversineKm(pts[i - 1], pts[i]);
  }
  return total;
}

export function interpolatePolyline(
  pts: LatLon[],
  fraction: number
): { lat: number; lon: number; nextLat: number; nextLon: number } {
  if (pts.length === 0) return { lat: -23.8047, lon: -45.4018, nextLat: -23.8047, nextLon: -45.4018 };
  if (pts.length === 1 || fraction <= 0) {
    const n = pts[Math.min(1, pts.length - 1)];
    return { lat: pts[0][0], lon: pts[0][1], nextLat: n[0], nextLon: n[1] };
  }
  if (fraction >= 1) {
    const prev = pts[pts.length - 2];
    const last = pts[pts.length - 1];
    return { lat: last[0], lon: last[1], nextLat: last[0] + (last[0] - prev[0]), nextLon: last[1] + (last[1] - prev[1]) };
  }

  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversineKm(pts[i - 1], pts[i]);
    segLens.push(d);
    total += d;
  }
  if (total <= 1e-6) {
    return { lat: pts[0][0], lon: pts[0][1], nextLat: pts[pts.length - 1][0], nextLon: pts[pts.length - 1][1] };
  }

  let target = fraction * total;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (target <= len || i === segLens.length - 1) {
      const t = len > 1e-8 ? Math.max(0, Math.min(1, target / len)) : 0;
      const a = pts[i];
      const b = pts[i + 1];
      return {
        lat: a[0] + (b[0] - a[0]) * t,
        lon: a[1] + (b[1] - a[1]) * t,
        nextLat: b[0],
        nextLon: b[1]
      };
    }
    target -= len;
  }

  const last = pts[pts.length - 1];
  return { lat: last[0], lon: last[1], nextLat: last[0], nextLon: last[1] };
}

export interface TripProgressSnapshot {
  fraction: number;
  elapsedMs: number;
  remainingMs: number;
  distanceTraveledKm: number;
  position: LatLon;
  lookAhead: LatLon;
  activeLegKind: RouteLegKind;
  activeLegLabel: string;
  arrived: boolean;
}

/**
 * Pure UTC travel clock computation: works identically whether the app stayed open
 * or was closed for hours (zero background battery drain).
 */
export function evaluateTripAtUtc(trip: ActiveTrip, nowUtcMs: number): TripProgressSnapshot {
  const elapsedMs = Math.max(0, nowUtcMs - trip.startTimeUtc);
  const totalMs = Math.max(1000, trip.totalDurationMs);
  const fraction = Math.max(0, Math.min(1, elapsedMs / totalMs));
  const arrived = fraction >= 1;
  const remainingMs = Math.max(0, totalMs - elapsedMs);

  // Locate active leg by cumulative UTC duration
  let accMs = 0;
  let activeLeg = trip.legs[trip.legs.length - 1];
  let legFraction = 1;
  let distanceTraveledKm = trip.totalDistanceKm;

  if (!arrived && trip.legs.length > 0) {
    let distBefore = 0;
    for (const leg of trip.legs) {
      const legDur = Math.max(1, leg.durationMs);
      if (elapsedMs <= accMs + legDur) {
        activeLeg = leg;
        legFraction = Math.max(0, Math.min(1, (elapsedMs - accMs) / legDur));
        distanceTraveledKm = distBefore + leg.distanceKm * legFraction;
        break;
      }
      accMs += legDur;
      distBefore += leg.distanceKm;
    }
  } else if (trip.legs.length === 0) {
    distanceTraveledKm = trip.totalDistanceKm * fraction;
  }

  const poly = activeLeg?.polyline?.length ? activeLeg.polyline : trip.routePolyline;
  const interp = interpolatePolyline(poly, arrived ? 1 : legFraction);

  return {
    fraction,
    elapsedMs,
    remainingMs,
    distanceTraveledKm,
    position: [interp.lat, interp.lon],
    lookAhead: [interp.nextLat, interp.nextLon],
    activeLegKind: activeLeg?.kind ?? "road",
    activeLegLabel: activeLeg?.label ?? "Estrada",
    arrived
  };
}

export function formatDurationPt(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${mins.toString().padStart(2, "0")}min`;
  if (mins > 0) return `${mins} min`;
  return `${secs}s`;
}

export function formatBrl(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}
