import { useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import osmRaw from "./data/region0-osm.json";
import passportRaw from "./data/passport-region0.json";
import { foley } from "./audio/foleyAudio";
import {
  AtmosphereMode,
  ITEM_DEFS,
  ItemId,
  PLACEMENT_SLOTS
} from "./game/cabinConfig";
import { CabinStage } from "./game/CabinStage";
import { MapStage } from "./game/MapStage";
import { VaultDrawer } from "./components/VaultDrawer";
import { DestinationSheet } from "./components/DestinationSheet";
import { KitchenRitualSheet, type KitchenTab } from "./components/KitchenRitualSheet";
import { FuelPumpModal } from "./components/FuelPumpModal";
import { StormShelterCard } from "./components/StormShelterCard";
import { useGameStore, type ActiveTab, type AtmosphereSelection } from "./store/useGameStore";
import {
  fetchLiveWeather,
  getOfflineFallbackWeather,
  type LiveWeatherSnapshot
} from "./services/weatherService";
import {
  planRouteToStamp,
  validatePlannedRoute,
  type RouteValidationIssue
} from "./services/routingService";
import {
  evaluateTripAtUtc,
  formatBrl,
  formatDurationPt
} from "./services/travelClock";
import type {
  OsmRegionSnapshot,
  PassportRegionData,
  PassportStamp,
  PlannedRoute
} from "./types/game";

const osmData = osmRaw as unknown as OsmRegionSnapshot;
const passportData = passportRaw as PassportRegionData;

interface QueryBootConfig {
  tab: ActiveTab | null;
  atmosphere: AtmosphereSelection | null;
  unpacked: boolean;
  focus: "overview" | "van" | "pilot" | "pier" | "hub" | undefined;
  hubId: string | undefined;
  zoom: number | undefined;
  demo:
    | "route"
    | "vault"
    | "pilot"
    | "hub"
    | "vila"
    | "castelhanos"
    | "phase2-weather"
    | "phase2-kitchen"
    | "phase2-pump"
    | "phase2-storm"
    | null;
}

function parseBootQuery(): QueryBootConfig {
  if (typeof window === "undefined") {
    return { tab: null, atmosphere: null, unpacked: false, focus: undefined, hubId: undefined, zoom: undefined, demo: null };
  }
  const params = new URLSearchParams(window.location.search);
  const tabP = params.get("tab");
  const atmoP = params.get("atmosphere");
  const focusP = params.get("focus");
  const hubP = params.get("hub");
  const zoomP = params.get("zoom");
  const demoP = params.get("demo");
  return {
    tab: tabP === "map" || tabP === "cabin" ? tabP : null,
    atmosphere:
      atmoP === "live" || atmoP === "sunset" || atmoP === "night" || atmoP === "storm"
        ? atmoP
        : null,
    unpacked: params.get("state") === "unpacked",
    focus:
      focusP === "overview" ||
      focusP === "van" ||
      focusP === "pilot" ||
      focusP === "pier" ||
      focusP === "hub"
        ? focusP
        : undefined,
    hubId: hubP || undefined,
    zoom: zoomP ? parseFloat(zoomP) : undefined,
    demo:
      demoP === "route" ||
      demoP === "vault" ||
      demoP === "pilot" ||
      demoP === "hub" ||
      demoP === "vila" ||
      demoP === "castelhanos" ||
      demoP === "phase2-weather" ||
      demoP === "phase2-kitchen" ||
      demoP === "phase2-pump" ||
      demoP === "phase2-storm"
        ? demoP
        : null
  };
}

export function App() {
  const boot = useMemo(() => parseBootQuery(), []);

  const {
    activeTab,
    atmosphereSelection,
    atmosphere,
    audioMuted,
    boxRemaining,
    boxDismissed,
    placedItems,
    batteryPercent,
    waterPercent,
    solarKitInstalled,
    pantryPortions,
    comfortBuffUntilUtc,
    stormShelter,
    roadBalanceBrl,
    workshopBalanceBrl,
    fuelPercent,
    mechanicalPercent,
    offroadKitInstalled,
    vanLocation,
    vanHeadingVec,
    collectedStampIds,
    activeTrip,
    lastArrivalBanner,
    setActiveTab,
    setAtmosphereSelection,
    setAtmosphere,
    toggleAudioMuted,
    setCabinState,
    resetCabinDemo,
    applySolarTick,
    endStormShelter,
    startTrip,
    syncTripWithUtcNow,
    devAdvanceTripMinutes,
    devCompleteActiveTrip,
    toggleDevOffroadKit,
    dismissArrivalBanner
  } = useGameStore();

  const [holdingItem, setHoldingItem] = useState<ItemId | null>(null);
  const [holdingFlipped, setHoldingFlipped] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(false);
  const [kitchenTab, setKitchenTab] = useState<KitchenTab>("moka");
  const [kitchenBrewPreview, setKitchenBrewPreview] = useState<"idle" | "brewing" | "ready">("idle");
  const [stoveHeating, setStoveHeating] = useState(false);
  const [fuelPumpOpen, setFuelPumpOpen] = useState(false);
  const [fuelPumpPreviewBrl, setFuelPumpPreviewBrl] = useState(0);
  const [liveWeather, setLiveWeather] = useState<LiveWeatherSnapshot>(() =>
    getOfflineFallbackWeather(vanLocation.lat, vanLocation.lon, vanLocation.name, solarKitInstalled)
  );
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [tiltShiftEnabled, setTiltShiftEnabled] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [resetZoomSignal, setResetZoomSignal] = useState(0);
  const [centerVanSignal, setCenterVanSignal] = useState(0);
  const [overviewSignal, setOverviewSignal] = useState(0);
  const [pilotFocusSignal, setPilotFocusSignal] = useState(0);
  const [hubFocusReq, setHubFocusReq] = useState<{ hubId: string; seq: number }>({
    hubId: boot.hubId ?? "centro-ss",
    seq: 0
  });

  // Selected destination & planned route state on Map
  const [selectedStamp, setSelectedStamp] = useState<PassportStamp | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [plannedRoute, setPlannedRoute] = useState<PlannedRoute | null>(null);

  // 1-second UI ticker for live UTC trip countdown (works seamlessly across Map & Cabin!)
  const [nowUtc, setNowUtc] = useState(() => Date.now());
  const [statusHint, setStatusHint] = useState<string>(
    "Toque na caixa de papelão no piso para desembalar."
  );

  // Configure Android native immersive StatusBar via Capacitor on Galaxy S25 Plus
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: "#182138" }).catch(() => {});
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    }
  }, []);

  // Apply URL query overrides on boot (for clean visual verification & testing)
  useEffect(() => {
    const store = useGameStore.getState();
    if (boot.tab) store.setActiveTab(boot.tab);
    if (boot.atmosphere) store.setAtmosphereSelection(boot.atmosphere);
    if (boot.unpacked) {
      store.setCabinState({
        boxRemaining: [],
        boxDismissed: true,
        placedItems: [
          { id: "moka", slotId: "stove-left", flipped: false, placedAtMs: 0 },
          { id: "mug", slotId: "table-left", flipped: false, placedAtMs: 0 },
          { id: "passport", slotId: "table-right", flipped: false, placedAtMs: 0 }
        ]
      });
      setStatusHint("Itens encaixados! Toque na moka para passar café ou no passaporte.");
    }

    if (boot.demo === "phase2-weather") {
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 350, "Reserva de emergência");
      }
      store.setActiveTab("cabin");
      store.setAtmosphereSelection("live");
      store.setCabinState({
        boxRemaining: [],
        boxDismissed: true,
        placedItems: [
          { id: "moka", slotId: "stove-left", flipped: false, placedAtMs: 0 },
          { id: "mug", slotId: "table-left", flipped: false, placedAtMs: 0 },
          { id: "passport", slotId: "table-right", flipped: false, placedAtMs: 0 }
        ]
      });
      setStatusHint("Clima ao vivo conectado via Open-Meteo • energia solar ativa.");
    } else if (boot.demo === "phase2-kitchen") {
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 350, "Reserva de emergência");
      }
      store.setActiveTab("cabin");
      store.setAtmosphereSelection("sunset");
      store.setCabinState({
        boxRemaining: [],
        boxDismissed: true,
        placedItems: [
          { id: "moka", slotId: "stove-left", flipped: false, placedAtMs: 0 },
          { id: "mug", slotId: "table-left", flipped: false, placedAtMs: 0 },
          { id: "passport", slotId: "table-right", flipped: false, placedAtMs: 0 }
        ]
      });
      setKitchenTab("cook");
      setKitchenBrewPreview("brewing");
      setStoveHeating(true);
      setKitchenOpen(true);
      setStatusHint("Fogão aceso: cozinhar na van custa R$ 15,00/prato (economia de R$ 55,00).");
    } else if (boot.demo === "phase2-pump") {
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 350, "Reserva de emergência");
      }
      useGameStore.setState({ fuelPercent: 62 });
      store.setActiveTab("map");
      store.setAtmosphereSelection("sunset");
      setFuelPumpPreviewBrl(18.75);
      setFuelPumpOpen(true);
    } else if (boot.demo === "phase2-storm") {
      if (store.workshopBalanceBrl < 300) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 450, "Reserva de emergência");
      }
      store.setActiveTab("cabin");
      store.setCabinState({
        boxRemaining: [],
        boxDismissed: true,
        placedItems: [
          { id: "moka", slotId: "stove-left", flipped: false, placedAtMs: 0 },
          { id: "mug", slotId: "table-left", flipped: false, placedAtMs: 0 },
          { id: "passport", slotId: "table-right", flipped: false, placedAtMs: 0 }
        ]
      });
      store.recordReserveWithdrawal(180, "Imprevisto real coberto pela reserva");
      setStatusHint("Abrigo ativado — luzes quentes acesas e tudo seguro na van.");
    } else if (boot.demo === "vault") {
      if (store.transactions.length === 0) {
        store.recordDeposit("motorhome", 250, "Aporte semanal Motorhome");
        store.recordDeposit("reserve", 300, "Reserva de Emergência");
        store.recordDeposit("yield", 42.5, "Rendimento Tesouro Selic");
      }
      setVaultOpen(true);
    } else if (boot.demo === "vila") {
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 200, "Reserva oficina");
      }
      useGameStore.setState({
        vanLocation: {
          name: "Vila de Ilhabela • Rua Dr. Carvalho",
          lat: -23.77858,
          lon: -45.35865,
          zone: "island"
        },
        vanHeadingVec: [0.65, 0.76]
      });
    } else if (boot.demo === "castelhanos") {
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 200, "Reserva oficina");
      }
      useGameStore.setState({
        vanLocation: {
          name: "Baía de Castelhanos • Chegada Off-Road",
          lat: -23.85942,
          lon: -45.28935,
          zone: "island"
        },
        vanHeadingVec: [0.92, 0.38]
      });
    } else if (boot.demo === "hub") {
      // Seed realistic Cofre balance & place motorhome right on Av. Dr. Altino Arantes inside the 13.5 cm/px Macro Hub!
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 200, "Reserva oficina");
      }
      useGameStore.setState({
        vanLocation: {
          name: "Centro Histórico • Av. Dr. Altino Arantes",
          lat: -23.805621,
          lon: -45.399895,
          zone: "mainland"
        },
        vanHeadingVec: [0.52, 0.85]
      });
    } else if (boot.demo === "pilot") {
      // Seed realistic Cofre balance & position van cleanly on the painted waterfront avenue toward Píer da Balsa!
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 200, "Reserva oficina");
      }
      useGameStore.setState({
        vanLocation: {
          name: "Av. Dr. Altino Arantes • Orla",
          lat: -23.80815,
          lon: -45.39969,
          zone: "mainland"
        },
        vanHeadingVec: [1, 0]
      });
    } else if (boot.demo === "route") {
      // Seed realistic active trip along Centro Histórico -> Orla / Píer for close-up verification
      if (store.roadBalanceBrl < 150) {
        store.recordDeposit("motorhome", 250, "Aporte estrada");
        store.recordDeposit("reserve", 200, "Reserva oficina");
      }
      const balsaStamp = passportData.stamps.find((s) => s.id === "balsa");
      if (balsaStamp && !store.activeTrip) {
        planRouteToStamp(osmData, store.vanLocation, balsaStamp).then((route) => {
          const st = useGameStore.getState();
          st.startTrip(route);
          // Shift start time slightly so the van is visibly moving mid-route along the waterfront!
          const cur = useGameStore.getState().activeTrip;
          if (cur) {
            useGameStore.setState({
              activeTrip: {
                ...cur,
                startTimeUtc: Date.now() - Math.round(cur.totalDurationMs * 0.42)
              }
            });
            useGameStore.getState().syncTripWithUtcNow(Date.now());
            setCenterVanSignal((n) => n + 1);
          }
        });
      }
    }
  }, [boot]);

  // --- Phase 2: Open-Meteo Live Weather Sync (20-min cache, offline-first) & Solar Battery Ticker ---
  useEffect(() => {
    let active = true;
    const cityLabel = vanLocation.zone === "island" ? "Ilhabela" : "São Sebastião";
    fetchLiveWeather(vanLocation.lat, vanLocation.lon, cityLabel, solarKitInstalled).then((snap) => {
      if (!active) return;
      setLiveWeather(snap);
      const st = useGameStore.getState();
      if (st.atmosphereSelection === "live" && !st.stormShelter?.active) {
        st.setAtmosphere(snap.mappedAtmosphere);
      }
    });
    return () => {
      active = false;
    };
  }, [vanLocation.lat, vanLocation.lon, vanLocation.zone, solarKitInstalled]);

  // Apply live weather atmosphere whenever switching back to "Ao vivo"
  useEffect(() => {
    if (stormShelter?.active) {
      if (atmosphere !== "storm") setAtmosphere("storm");
      return;
    }
    if (atmosphereSelection === "live") {
      setAtmosphere(liveWeather.mappedAtmosphere);
    }
  }, [atmosphereSelection, liveWeather.mappedAtmosphere, stormShelter?.active, atmosphere, setAtmosphere]);

  // Gentle real-time solar charging / night drain (ticks every 30s!)
  useEffect(() => {
    const id = window.setInterval(() => {
      const rate = stormShelter?.active ? -2.4 : liveWeather.solarChargeRatePerHour;
      applySolarTick(rate, 30 / 3600);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [liveWeather.solarChargeRatePerHour, stormShelter?.active, applySolarTick]);

  // Sync audio mute & gentle cabin roof rain loop during Storm Day / live coastal rain
  useEffect(() => {
    foley.setMuted(audioMuted);
  }, [audioMuted]);

  const effectiveIsRaining =
    Boolean(stormShelter?.active) ||
    atmosphere === "storm" ||
    (atmosphereSelection === "live" && liveWeather.isRaining);

  useEffect(() => {
    if (!audioMuted && activeTab === "cabin" && effectiveIsRaining) {
      foley.startRainLoop();
    } else {
      foley.stopRainLoop();
    }
    return () => foley.stopRainLoop();
  }, [audioMuted, activeTab, effectiveIsRaining]);

  // Real-time UTC clock sync on mount, window focus, and 1-second tick while traveling
  useEffect(() => {
    syncTripWithUtcNow(Date.now());
    const onVis = () => {
      if (document.visibilityState === "visible") {
        const t = Date.now();
        setNowUtc(t);
        syncTripWithUtcNow(t);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowUtc(t);
      if (useGameStore.getState().activeTrip) {
        syncTripWithUtcNow(t);
      }
    }, 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(id);
    };
  }, [syncTripWithUtcNow]);

  // Compute live trip snapshot
  const tripSnapshot = useMemo(() => {
    if (!activeTrip) return null;
    return evaluateTripAtUtc(activeTrip, nowUtc);
  }, [activeTrip, nowUtc]);

  // Select destination stamp on map -> plan route asynchronously (OSRM + offline local graph fallback)
  const handleSelectStamp = async (stamp: PassportStamp) => {
    foley.playPageFlip();
    setSelectedStamp(stamp);
    setPlannedRoute(null);
    const dist = Math.hypot(stamp.lat - vanLocation.lat, stamp.lon - vanLocation.lon);
    if (dist < 0.0012) {
      setLoadingRoute(false);
      return;
    }
    setLoadingRoute(true);
    try {
      const route = await planRouteToStamp(osmData, vanLocation, stamp);
      setPlannedRoute(route);
    } finally {
      setLoadingRoute(false);
    }
  };

  const routeIssues: RouteValidationIssue[] = useMemo(() => {
    if (!plannedRoute) return [];
    return validatePlannedRoute(plannedRoute, {
      roadBalanceBrl,
      fuelPercent,
      mechanicalPercent,
      offroadKitInstalled
    });
  }, [plannedRoute, roadBalanceBrl, fuelPercent, mechanicalPercent, offroadKitInstalled]);

  const handleStartSelectedTrip = () => {
    if (!plannedRoute || routeIssues.length > 0) return;
    foley.playMetalPlace();
    const res = startTrip(plannedRoute);
    if (res.ok) {
      setSelectedStamp(null);
      setPlannedRoute(null);
      setCenterVanSignal((n) => n + 1);
    }
  };

  // --- Phase 0.5 Cabin Unpacking Handlers ---
  const handleTapBox = () => {
    if (holdingItem) {
      setStatusHint(`Encaixe primeiro: ${ITEM_DEFS[holdingItem].name}.`);
      return;
    }
    if (boxRemaining.length > 0) {
      const [nextItem, ...rest] = boxRemaining;
      foley.playCardboardOpen();
      setCabinState({ boxRemaining: rest });
      setHoldingItem(nextItem);
      setHoldingFlipped(false);
      const def = ITEM_DEFS[nextItem];
      setStatusHint(
        `Segurando ${def.name} — toque em um ponto iluminado (${def.subtitle.toLowerCase()}).`
      );
    } else {
      foley.playCardboardOpen();
      setCabinState({ boxDismissed: true });
      setStatusHint("Caixa guardada! Toque no caderno de passaporte para ver os 10 selos.");
    }
  };

  const handleTapSlot = (slotId: string) => {
    if (!holdingItem) return;
    const slot = PLACEMENT_SLOTS.find((s) => s.id === slotId);
    if (!slot || !slot.allowedItems.includes(holdingItem)) return;
    if (placedItems.some((p) => p.slotId === slotId)) return;

    const def = ITEM_DEFS[holdingItem];
    if (def.foleyKind === "metal") foley.playMetalPlace();
    else if (def.foleyKind === "ceramic") foley.playCeramicPlace();
    else foley.playPaperPlace();

    setCabinState({
      placedItems: [
        ...placedItems.filter((p) => p.id !== holdingItem),
        { id: holdingItem, slotId, flipped: holdingFlipped, placedAtMs: performance.now() }
      ]
    });

    const itemName = def.name;
    const remainingCount = boxRemaining.length;
    setHoldingItem(null);
    setHoldingFlipped(false);

    if (holdingItem === "moka" && slot.surface === "stove") {
      setStatusHint("Cafeteira Moka no fogão! Chama azul acesa e café soltando vapor.");
    } else if (remainingCount > 0) {
      setStatusHint(`${itemName} encaixado em ${slot.label}. Restam ${remainingCount} itens na caixa.`);
    } else if (!boxDismissed) {
      setStatusHint(`${itemName} encaixado! Toque na caixa vazia para guardar.`);
    } else {
      setStatusHint(`${itemName} movido para ${slot.label}.`);
    }
  };

  const handleTapPlacedItem = (itemId: ItemId) => {
    if (holdingItem) return;
    if (itemId === "passport") {
      foley.playPageFlip();
      setPassportOpen(true);
      return;
    }
    if (itemId === "moka") {
      const existing = placedItems.find((p) => p.id === "moka");
      if (existing?.slotId.startsWith("stove")) {
        foley.playMetalPlace();
        setKitchenTab("moka");
        setKitchenBrewPreview("idle");
        setKitchenOpen(true);
        return;
      }
    }
    const existing = placedItems.find((p) => p.id === itemId);
    setCabinState({ placedItems: placedItems.filter((p) => p.id !== itemId) });
    setHoldingItem(itemId);
    setHoldingFlipped(existing?.flipped ?? false);
    foley.playPaperPlace();
    setStatusHint(`Reposicionando ${ITEM_DEFS[itemId].name}. Toque em um ponto iluminado.`);
  };

  const handleResetCabin = () => {
    foley.playCardboardOpen();
    resetCabinDemo();
    setHoldingItem(null);
    setHoldingFlipped(false);
    setPassportOpen(false);
    setStatusHint("Toque na caixa de papelão no piso para desembalar os itens.");
  };

  const collectedSet = useMemo(() => new Set(collectedStampIds), [collectedStampIds]);
  const passportIsPlaced = placedItems.some((p) => p.id === "passport");
  const comfortActive = Boolean(comfortBuffUntilUtc && comfortBuffUntilUtc > nowUtc);

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#1B1926] font-sans select-none">
      {/* Main Interactive Stage: Seamless 1-Tap Switch between Map and Cabin */}
      {activeTab === "map" ? (
        <MapStage
          atmosphere={atmosphere}
          isRaining={effectiveIsRaining}
          vanLat={vanLocation.lat}
          vanLon={vanLocation.lon}
          vanHeadingVec={vanHeadingVec}
          activeTrip={activeTrip}
          previewRoute={plannedRoute}
          collectedStampIds={collectedStampIds}
          selectedStampId={selectedStamp?.id ?? null}
          offroadKitInstalled={offroadKitInstalled}
          tiltShiftEnabled={tiltShiftEnabled}
          centerVanSignal={centerVanSignal}
          overviewSignal={overviewSignal}
          pilotFocusSignal={pilotFocusSignal}
          hubFocusReq={hubFocusReq}
          initialFocus={boot.focus}
          initialHubId={boot.hubId}
          initialZoom={boot.zoom}
          onSelectStamp={handleSelectStamp}
        />
      ) : (
        <CabinStage
          atmosphere={atmosphere}
          isRaining={effectiveIsRaining}
          stoveHeating={stoveHeating}
          comfortActive={comfortActive}
          boxRemaining={boxRemaining}
          boxDismissed={boxDismissed}
          holdingItem={holdingItem}
          holdingFlipped={holdingFlipped}
          placedItems={placedItems}
          resetZoomSignal={resetZoomSignal}
          onZoomChange={setZoomLevel}
          onTapBox={handleTapBox}
          onTapSlot={handleTapSlot}
          onTapPlacedItem={handleTapPlacedItem}
        />
      )}

      {/* Top Responsive HUD Bar (19.5:9 Portrait + Landscape Safe Area) */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 pb-1">
        {/* Left: Vault Financial Pill + Discreet Open-Meteo Weather & Solar/Water Badge */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-[#8E6244]/75 bg-[#262835]/92 px-3 py-1.5 shadow-md hover:border-[#F9BE59]"
          >
            <span className="h-2 w-2 rounded-full bg-[#F9BE59]" />
            <span className="text-xs font-bold text-[#FFF9EE]">Cofre</span>
            <span className="text-[11px] font-mono font-semibold text-[#FFE18B]">
              {formatBrl(roadBalanceBrl)}
            </span>
            <span className="text-[#758096]">|</span>
            <span className="text-[11px] font-mono font-semibold text-[#B4CBE0]">
              {formatBrl(workshopBalanceBrl)}
            </span>
            <span className="hidden sm:inline-block rounded bg-[#1B1926]/80 px-1.5 py-0.5 text-[10px] text-[#E8DFD5]">
              ⛽ {Math.round(fuelPercent)}% • 🔧 {Math.round(mechanicalPercent)}%
            </span>
          </button>

          {/* Discreet Live Open-Meteo Weather + Battery / Solar + Water Pill */}
          <div className="flex items-center gap-1.5 rounded-xl border border-[#5876A3]/55 bg-[#262835]/90 px-2.5 py-1.5 text-[10px] text-[#F5EFE4] shadow-md">
            <span className="font-bold text-[#FFE18B]">
              {liveWeather.icon} {liveWeather.temperatureC}°C
            </span>
            <span className="hidden md:inline text-[#D1C8C4]">
              {liveWeather.locationLabel} • {liveWeather.conditionLabel}
            </span>
            <span className="text-[#758096]">|</span>
            <span
              className={`font-semibold ${
                liveWeather.solarChargeRatePerHour > 0 ? "text-[#85B06B]" : "text-[#B4CBE0]"
              }`}
              title={`Geração líquida: ${liveWeather.solarChargeRatePerHour > 0 ? "+" : ""}${liveWeather.solarChargeRatePerHour}%/h`}
            >
              ⚡ {Math.round(batteryPercent)}%
              {liveWeather.solarChargeRatePerHour > 0 ? " ☀️" : ""}
            </span>
            <span className="font-semibold text-[#82A2C9]">💧 {Math.round(waterPercent)}%</span>
          </div>

          {comfortActive && (
            <span className="rounded-xl border border-[#85B06B]/60 bg-[#1F332E]/90 px-2 py-1 text-[10px] font-bold text-[#B3CF86] shadow">
              ☕ Conforto +
            </span>
          )}

          {stormShelter?.active && (
            <span className="rounded-xl border border-[#82A2C9]/65 bg-[#182138]/92 px-2.5 py-1 text-[10px] font-semibold text-[#FFE18B] shadow">
              ⛈️ Abrigo seguro ativo
            </span>
          )}
        </div>

        {/* Center: Active Real-Time UTC Trip Progress Pill (visible in BOTH Map and Cabin!) */}
        {activeTrip && tripSnapshot && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[#F9BE59]/75 bg-[#262835]/94 px-3 py-1.5 shadow-lg">
            <div className="min-w-[140px]">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold text-[#FFE18B] truncate max-w-[135px]">
                  🚐 {activeTrip.destinationPoint.name}
                </span>
                <span className="font-mono text-[#FFF9EE]">
                  {formatDurationPt(tripSnapshot.remainingMs)}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1B1926]">
                <div
                  className="h-full rounded-full bg-[#F9BE59] transition-all"
                  style={{ width: `${Math.round(tripSnapshot.fraction * 100)}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[9px] text-[#D1C8C4]">
                <span>{tripSnapshot.activeLegLabel}</span>
                <span>
                  {tripSnapshot.distanceTraveledKm.toFixed(1)}/{activeTrip.totalDistanceKm.toFixed(1)} km
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => devAdvanceTripMinutes(15)}
              title="Avançar +15 min no relógio UTC (modo dev/teste)"
              className="rounded-lg bg-[#3A2D39] px-2 py-1 text-[10px] font-bold text-[#FFE18B] hover:bg-[#4F3527]"
            >
              +15m
            </button>
          </div>
        )}

        {/* Right: Synchronized Atmosphere Selector (Ao vivo Open-Meteo + Presets) & Discreet Audio Mute */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-xl border border-[#758096]/45 bg-[#262835]/90 p-1 shadow-md">
            {(
              [
                ["live", "Ao vivo"],
                ["sunset", "Pôr do sol"],
                ["night", "Noite"],
                ["storm", "Tempestade"]
              ] as const
            ).map(([mode, label]) => {
              const active = !stormShelter?.active && atmosphereSelection === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (stormShelter?.active && mode !== "storm") endStormShelter();
                    setAtmosphereSelection(mode);
                  }}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-[#EB9438] text-[#1B1926]"
                      : "text-[#D1C8C4] hover:bg-[#3A2D39]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={toggleAudioMuted}
            title={audioMuted ? "Ativar som tátil" : "Silenciar som tátil"}
            className="rounded-xl border border-[#758096]/45 bg-[#262835]/90 px-2 py-1.5 text-xs shadow-md hover:border-[#F9BE59]"
          >
            {audioMuted ? "🔇" : "🔊"}
          </button>
        </div>
      </header>

      {/* Arrival Celebration Banner */}
      {lastArrivalBanner && (
        <div className="pointer-events-auto absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl border border-[#F9BE59] bg-[#2E283B]/96 px-4 py-2 text-xs font-bold text-[#FFF9EE] shadow-xl">
          <span>✨ {lastArrivalBanner}</span>
          <button
            type="button"
            onClick={dismissArrivalBanner}
            className="rounded bg-[#EB9438] px-2 py-0.5 text-[10px] text-[#1B1926]"
          >
            OK
          </button>
        </div>
      )}

      {/* Clean Mobile HUD Floating Controls: ONLY Centralizar van + discreet Gear Tools button! */}
      {activeTab === "map" && (
        <div className="pointer-events-auto absolute right-3 top-14 z-20 flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFuelPumpPreviewBrl(0);
                setFuelPumpOpen(true);
              }}
              title="Abrir Bomba de Diesel Tátil"
              className="rounded-xl border border-[#EB9438]/65 bg-[#262835]/90 px-2.5 py-1.5 text-[11px] font-semibold text-[#FFE18B] shadow-md hover:border-[#F9BE59]"
            >
              ⛽ Posto
            </button>
            <button
              type="button"
              onClick={() => setCenterVanSignal((n) => n + 1)}
              className="rounded-xl border border-[#8E6244]/70 bg-[#262835]/90 px-3 py-1.5 text-[11px] font-semibold text-[#FFF9EE] shadow-md hover:border-[#F9BE59]"
            >
              🎯 Centralizar van
            </button>
            <button
              type="button"
              onClick={() => setDevPanelOpen((v) => !v)}
              title="Ferramentas de câmera e teste"
              aria-label="Ferramentas de câmera e teste"
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold shadow-md transition-colors ${
                devPanelOpen
                  ? "border-[#F9BE59] bg-[#3A2D39] text-[#FFE18B]"
                  : "border-[#758096]/50 bg-[#262835]/88 text-[#D1C8C4] hover:border-[#F9BE59]"
              }`}
            >
              ⚙️
            </button>
          </div>

          {devPanelOpen && (
            <div className="rounded-xl border border-[#8E6244]/70 bg-[#262835]/96 p-2.5 text-[10px] text-[#E8DFD5] shadow-xl space-y-1.5 w-48">
              <p className="font-bold uppercase tracking-wider text-[#F9BE59]">Polos & Câmera</p>
              <button
                type="button"
                onClick={() => {
                  setOverviewSignal((n) => n + 1);
                  setDevPanelOpen(false);
                }}
                className="w-full rounded bg-[#1B1926]/85 py-1 text-left px-2 font-semibold text-[#E8DFD5] hover:bg-[#3A2D39]"
              >
                🗺️ Atlas regional
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubFocusReq((prev) => ({ hubId: "centro-ss", seq: prev.seq + 1 }));
                  setDevPanelOpen(false);
                }}
                className="w-full rounded bg-[#1B1926]/85 py-1 text-left px-2 font-semibold text-[#FFE18B] hover:bg-[#3A2D39]"
              >
                🏛️ Polo 1 • Centro Histórico
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubFocusReq((prev) => ({ hubId: "vila-ib", seq: prev.seq + 1 }));
                  setDevPanelOpen(false);
                }}
                className="w-full rounded bg-[#1B1926]/85 py-1 text-left px-2 font-semibold text-[#FFE18B] hover:bg-[#3A2D39]"
              >
                ⛵ Polo 2 • Vila de Ilhabela
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubFocusReq((prev) => ({ hubId: "castelhanos", seq: prev.seq + 1 }));
                  setDevPanelOpen(false);
                }}
                className="w-full rounded bg-[#1B1926]/85 py-1 text-left px-2 font-semibold text-[#FFE18B] hover:bg-[#3A2D39]"
              >
                🏝️ Polo 4 • Baía de Castelhanos
              </button>
              <button
                type="button"
                onClick={() => {
                  setPilotFocusSignal((n) => n + 1);
                  setDevPanelOpen(false);
                }}
                className="w-full rounded bg-[#1B1926]/85 py-1 text-left px-2 font-semibold text-[#D1C8C4] hover:bg-[#3A2D39]"
              >
                🎨 Orla & Píer da Balsa
              </button>
              <button
                type="button"
                onClick={() => setTiltShiftEnabled((v) => !v)}
                className="w-full rounded bg-[#1B1926]/85 py-1 text-left px-2 font-semibold text-[#B4CBE0] hover:bg-[#3A2D39]"
              >
                📷 Tilt-shift: {tiltShiftEnabled ? "ON" : "OFF"}
              </button>

              <p className="pt-1 border-t border-[#525A6E]/40 font-bold uppercase tracking-wider text-[#F9BE59]">
                Atalhos Dev
              </p>
              <button
                type="button"
                disabled={!activeTrip}
                onClick={() => devAdvanceTripMinutes(15)}
                className="w-full rounded bg-[#3A2D39] py-1 font-semibold text-[#FFE18B] disabled:opacity-40"
              >
                +15 min no relógio UTC
              </button>
              <button
                type="button"
                disabled={!activeTrip}
                onClick={() => devCompleteActiveTrip()}
                className="w-full rounded bg-[#5F8E5B] py-1 font-semibold text-[#FFF9EE] disabled:opacity-40"
              >
                Concluir viagem agora
              </button>
              <button
                type="button"
                onClick={toggleDevOffroadKit}
                className="w-full rounded bg-[#525A6E] py-1 font-semibold text-[#FFF9EE]"
              >
                Kit Off-road: {offroadKitInstalled ? "ON" : "OFF"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Destination Route Planning Sheet (Map Tab) */}
      {activeTab === "map" && (
        <DestinationSheet
          stamp={selectedStamp}
          collected={selectedStamp ? collectedSet.has(selectedStamp.id) : false}
          loadingRoute={loadingRoute}
          plannedRoute={plannedRoute}
          issues={routeIssues}
          isTraveling={Boolean(activeTrip)}
          onStartTrip={handleStartSelectedTrip}
          onOpenVault={() => setVaultOpen(true)}
          onClose={() => {
            setSelectedStamp(null);
            setPlannedRoute(null);
          }}
        />
      )}

      {/* Bottom Unified Navigation Bar: Map ↔ Cabin + Contextual One-Hand Controls */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-center gap-2 px-3 pb-2">
        {/* 1-Tap Map ↔ Cabin Switcher */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-[#8E6244]/70 bg-[#262835]/94 p-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              foley.playPageFlip();
              setActiveTab("map");
            }}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
              activeTab === "map"
                ? "bg-[#EB9438] text-[#1B1926]"
                : "text-[#D1C8C4] hover:bg-[#3A2D39]"
            }`}
          >
            🗺️ Mapa
          </button>
          <button
            type="button"
            onClick={() => {
              foley.playPageFlip();
              setActiveTab("cabin");
            }}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
              activeTab === "cabin"
                ? "bg-[#EB9438] text-[#1B1926]"
                : "text-[#D1C8C4] hover:bg-[#3A2D39]"
            }`}
          >
            🚐 Cabine
          </button>
          <button
            type="button"
            onClick={() => {
              foley.playPageFlip();
              setPassportOpen(true);
            }}
            className="rounded-lg bg-[#CE7056]/90 px-2.5 py-1 text-xs font-bold text-[#FFF9EE]"
          >
            📔 {collectedStampIds.length}/10
          </button>
        </div>

        {/* Cabin Contextual One-Hand Controls (Moka Coffee, Kitchen, Fuel Pump & Unpack hints) */}
        {activeTab === "cabin" && (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#8E6244]/55 bg-[#262835]/92 px-2.5 py-1.5 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setKitchenTab("moka");
                setKitchenBrewPreview("idle");
                setKitchenOpen(true);
              }}
              className="rounded-lg bg-[#3A2D39] px-2 py-1 text-[11px] font-bold text-[#FFE18B] hover:bg-[#4F3527]"
            >
              ☕ Café
            </button>
            <button
              type="button"
              onClick={() => {
                setKitchenTab("cook");
                setKitchenBrewPreview("idle");
                setKitchenOpen(true);
              }}
              className="rounded-lg bg-[#3A2D39] px-2 py-1 text-[11px] font-bold text-[#B3CF86] hover:bg-[#4F3527]"
            >
              🍳 Cozinha ({pantryPortions})
            </button>
            <button
              type="button"
              onClick={() => {
                setFuelPumpPreviewBrl(0);
                setFuelPumpOpen(true);
              }}
              className="rounded-lg bg-[#3A2D39] px-2 py-1 text-[11px] font-bold text-[#F9BE59] hover:bg-[#4F3527]"
            >
              ⛽ Bomba
            </button>

            <span className="hidden lg:inline text-[11px] text-[#F5EFE4] whitespace-nowrap pl-1">
              {statusHint}
            </span>

            {zoomLevel > 1.05 && (
              <button
                type="button"
                onClick={() => setResetZoomSignal((n) => n + 1)}
                className="rounded-lg border border-[#F9BE59]/50 bg-[#3A2D39] px-2 py-0.5 text-[11px] font-semibold text-[#FFE18B]"
              >
                {zoomLevel.toFixed(1)}× • Resetar
              </button>
            )}

            {holdingItem && (
              <button
                type="button"
                onClick={() => {
                  foley.playPageFlip();
                  setHoldingFlipped((f) => !f);
                }}
                className="rounded-lg bg-[#525A6E] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFF9EE]"
              >
                Girar
              </button>
            )}

            {passportIsPlaced && !holdingItem && (
              <button
                type="button"
                onClick={() => {
                  foley.playPageFlip();
                  setPassportOpen(true);
                }}
                className="rounded-lg bg-[#CE7056] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFF9EE]"
              >
                Passaporte
              </button>
            )}

            {placedItems.length > 0 && !holdingItem && (
              <button
                type="button"
                onClick={handleResetCabin}
                className="rounded-lg border border-[#758096]/50 px-2 py-0.5 text-[11px] font-medium text-[#D1C8C4]"
              >
                Reembalar
              </button>
            )}
          </div>
        )}
      </footer>

      {/* Phase 2 Cozy Cabin Kitchen & Moka Ritual Sheet */}
      {activeTab === "cabin" && (
        <KitchenRitualSheet
          open={kitchenOpen}
          initialTab={kitchenTab}
          initialBrewState={kitchenBrewPreview}
          onClose={() => setKitchenOpen(false)}
          onStoveHeatChange={setStoveHeating}
          onStatusMessage={setStatusHint}
        />
      )}

      {/* Phase 2 Tactile Hold-to-Pump Diesel Dispenser Modal */}
      <FuelPumpModal
        open={fuelPumpOpen}
        initialPreviewBrl={fuelPumpPreviewBrl}
        onClose={() => setFuelPumpOpen(false)}
        onStatusMessage={setStatusHint}
      />

      {/* Phase 2 Anti-Punishment Storm Shelter Sanctuary Card */}
      {stormShelter?.active && (
        <StormShelterCard
          shelter={stormShelter}
          tripPaused={activeTrip?.status === "sheltered"}
          onEndShelter={() => {
            foley.playPageFlip();
            endStormShelter();
            setStatusHint("Abrigo encerrado com calma. Clima normal retomado!");
          }}
        />
      )}

      {/* Financial Vault Drawer (1:1 BRL Offline-First) */}
      <VaultDrawer
        open={vaultOpen}
        onClose={() => setVaultOpen(false)}
        onOpenFuelPump={() => {
          setFuelPumpPreviewBrl(0);
          setFuelPumpOpen(true);
        }}
      />

      {/* Passport Modal: 10 Real Stamps of São Sebastião ↔ Ilhabela */}
      {passportOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#1B1926]/75 p-4"
          onClick={() => setPassportOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border-2 border-[#8E6244] bg-[#F5EFE4] p-4 text-[#462A24] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#D1C8C4] pb-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#AE5241]">
                  Passaporte de Estrada • {passportData.stateName}
                </p>
                <h2 className="text-base font-bold text-[#462A24]">
                  {passportData.regionName} ({collectedStampIds.length} de 10 selos)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPassportOpen(false)}
                className="rounded-lg bg-[#E8DFD5] px-2.5 py-1 text-xs font-bold text-[#462A24]"
              >
                Fechar
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {passportData.stamps.map((stamp) => {
                const collected = collectedSet.has(stamp.id);
                return (
                  <button
                    key={stamp.id}
                    type="button"
                    onClick={() => {
                      setPassportOpen(false);
                      setActiveTab("map");
                      handleSelectStamp(stamp);
                    }}
                    className={`text-left rounded-xl border p-2.5 transition-colors ${
                      collected
                        ? "border-[#B0805B] bg-[#FFF9EE]"
                        : "border-dashed border-[#B0A9B0] bg-[#E8DFD5]/65 hover:bg-[#FFF9EE]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: collected ? stamp.accent : "#B0A9B0" }}
                      />
                      <span className="text-[10px] font-semibold text-[#6E4A34]">
                        {stamp.city}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#462A24]">{stamp.name}</p>
                    <p className="mt-0.5 text-[10px] leading-snug text-[#6E4A34]">{stamp.note}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
