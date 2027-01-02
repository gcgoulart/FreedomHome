import type { AtmosphereMode } from "../game/cabinConfig";

export interface LiveWeatherSnapshot {
  lat: number;
  lon: number;
  locationLabel: string;
  temperatureC: number;
  weatherCode: number;
  cloudCoverPercent: number;
  windKmh: number;
  isDay: boolean;
  conditionLabel: string;
  icon: string;
  mappedAtmosphere: AtmosphereMode;
  isRaining: boolean;
  solarChargeRatePerHour: number; // +%/h charging or -%/h net cabin drain
  fetchedAtUtc: number;
  source: "open-meteo" | "cache" | "offline-fallback";
}

const CACHE_KEY = "freedomhome-openmeteo-cache-v1";
const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes offline-first cache

export function describeWmoCode(
  code: number,
  isDay: boolean,
  cloudCover: number
): { label: string; icon: string; atmosphere: AtmosphereMode; isRaining: boolean } {
  if (code >= 95) {
    return { label: "Tempestade costeira", icon: "⛈️", atmosphere: "storm", isRaining: true };
  }
  if (code >= 80 || (code >= 61 && code <= 67)) {
    return { label: "Chuva no litoral", icon: "🌧️", atmosphere: "storm", isRaining: true };
  }
  if (code >= 51 && code <= 57) {
    return { label: "Garoa marítima", icon: "🌦️", atmosphere: isDay ? "storm" : "night", isRaining: true };
  }
  if (!isDay) {
    return {
      label: cloudCover > 65 ? "Noite nublada" : "Noite estrelada",
      icon: cloudCover > 65 ? "☁️" : "🌙",
      atmosphere: "night",
      isRaining: false
    };
  }
  if (code >= 45 && code <= 48) {
    return { label: "Neblina na serra", icon: "🌫️", atmosphere: "sunset", isRaining: false };
  }
  if (code === 3 || cloudCover >= 78) {
    return { label: "Nublado", icon: "☁️", atmosphere: "sunset", isRaining: false };
  }
  if (code === 2 || cloudCover >= 35) {
    return { label: "Sol entre nuvens", icon: "⛅", atmosphere: "sunset", isRaining: false };
  }
  return { label: "Sol no litoral", icon: "☀️", atmosphere: "sunset", isRaining: false };
}

export function computeSolarRatePerHour(
  isDay: boolean,
  cloudCover: number,
  isRaining: boolean,
  solarKitInstalled: boolean
): number {
  const cabinDraw = 2.6; // fridge + interior electronics %/h
  if (!isDay) return -cabinDraw;
  const sunFactor = Math.max(0.08, (1 - cloudCover / 120) * (isRaining ? 0.25 : 1));
  const peakSolarInput = solarKitInstalled ? 14.5 : 7.2; // Base roof panel vs future upgraded Kit Solar
  return Number((peakSolarInput * sunFactor - cabinDraw).toFixed(1));
}

export function readCachedWeather(): LiveWeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LiveWeatherSnapshot;
  } catch {
    return null;
  }
}

export function getOfflineFallbackWeather(
  lat: number,
  lon: number,
  locationLabel: string,
  solarKitInstalled = false
): LiveWeatherSnapshot {
  const hour = new Date().getHours();
  const isDay = hour >= 6 && hour < 18;
  const cloudCover = 28;
  const desc = describeWmoCode(isDay ? 1 : 0, isDay, cloudCover);
  return {
    lat,
    lon,
    locationLabel,
    temperatureC: isDay ? 26 : 21,
    weatherCode: isDay ? 1 : 0,
    cloudCoverPercent: cloudCover,
    windKmh: 11,
    isDay,
    conditionLabel: desc.label,
    icon: desc.icon,
    mappedAtmosphere: desc.atmosphere,
    isRaining: desc.isRaining,
    solarChargeRatePerHour: computeSolarRatePerHour(isDay, cloudCover, false, solarKitInstalled),
    fetchedAtUtc: Date.now(),
    source: "offline-fallback"
  };
}

/**
 * Queries Open-Meteo (free, no API key, R$ 0,00) for current coastal weather at (lat, lon).
 * Uses 20-minute offline-first localStorage cache to minimize network traffic & battery use.
 */
export async function fetchLiveWeather(
  lat: number,
  lon: number,
  locationLabel: string,
  solarKitInstalled = false,
  forceRefresh = false
): Promise<LiveWeatherSnapshot> {
  const cached = readCachedWeather();
  if (
    !forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAtUtc < CACHE_TTL_MS &&
    Math.hypot(cached.lat - lat, cached.lon - lon) < 0.08
  ) {
    return {
      ...cached,
      locationLabel,
      solarChargeRatePerHour: computeSolarRatePerHour(
        cached.isDay,
        cached.cloudCoverPercent,
        cached.isRaining,
        solarKitInstalled
      ),
      source: "cache"
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,is_day&timezone=auto`;
    const resp = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        weather_code?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
        is_day?: number;
      };
    };
    const cur = data.current;
    if (!cur) throw new Error("Missing current block");

    const temperatureC = Math.round(cur.temperature_2m ?? 25);
    const weatherCode = cur.weather_code ?? 1;
    const cloudCoverPercent = Math.round(cur.cloud_cover ?? 25);
    const windKmh = Math.round(cur.wind_speed_10m ?? 10);
    const isDay = (cur.is_day ?? 1) === 1;
    const desc = describeWmoCode(weatherCode, isDay, cloudCoverPercent);

    const snapshot: LiveWeatherSnapshot = {
      lat,
      lon,
      locationLabel,
      temperatureC,
      weatherCode,
      cloudCoverPercent,
      windKmh,
      isDay,
      conditionLabel: desc.label,
      icon: desc.icon,
      mappedAtmosphere: desc.atmosphere,
      isRaining: desc.isRaining,
      solarChargeRatePerHour: computeSolarRatePerHour(
        isDay,
        cloudCoverPercent,
        desc.isRaining,
        solarKitInstalled
      ),
      fetchedAtUtc: Date.now(),
      source: "open-meteo"
    };

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    } catch {}
    return snapshot;
  } catch {
    if (cached) {
      return { ...cached, locationLabel, source: "cache" };
    }
    return getOfflineFallbackWeather(lat, lon, locationLabel, solarKitInstalled);
  }
}
