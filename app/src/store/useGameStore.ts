import { create } from "zustand";
import { persist } from "zustand/middleware";
import economyRaw from "../data/economy.config.json";
import passportRaw from "../data/passport-region0.json";
import type { AtmosphereMode, ItemId } from "../game/cabinConfig";
import { UNPACK_ORDER } from "../game/cabinConfig";
import type { PlacedItemState } from "../game/CabinStage";
import type {
  ActiveTrip,
  EconomyConfig,
  LatLon,
  PassportRegionData,
  PlannedRoute,
  StormShelterState,
  VaultTransaction,
  ZoneKind
} from "../types/game";
import { evaluateTripAtUtc } from "../services/travelClock";

const economy = economyRaw as EconomyConfig;
const passportData = passportRaw as PassportRegionData;

const defaultStamp = passportData.stamps[0];
const defaultCollectedIds = passportData.stamps
  .filter((s) => s.collectedByDefault)
  .map((s) => s.id);

export type ActiveTab = "map" | "cabin";
export type AtmosphereSelection = "live" | AtmosphereMode;

export interface FreedomHomeState {
  // Navigation & synchronized atmosphere (Ao vivo Open-Meteo OR manual preset!)
  activeTab: ActiveTab;
  atmosphereSelection: AtmosphereSelection;
  atmosphere: AtmosphereMode;
  audioMuted: boolean;

  // Cabin Phase 0.5 state
  boxRemaining: ItemId[];
  boxDismissed: boolean;
  placedItems: PlacedItemState[];

  // Phase 2 Van Utilities & Cozy Routine state
  batteryPercent: number;
  waterPercent: number;
  solarKitInstalled: boolean;
  pantryPortions: number;
  wellnessPercent: number;
  comfortBuffUntilUtc: number | null;
  totalCookingSavingsBrl: number;
  stormShelter: StormShelterState | null;

  // Financial Vault 1:1 BRL (offline-first)
  roadBalanceBrl: number;
  workshopBalanceBrl: number;
  yieldProgressBrl: number;
  surpriseBoxesEarned: number;
  fuelPercent: number;
  mechanicalPercent: number;
  offroadKitInstalled: boolean;
  transactions: VaultTransaction[];

  // World position, stamps & real-time UTC trip
  vanLocation: {
    name: string;
    lat: number;
    lon: number;
    zone: ZoneKind;
  };
  vanHeadingVec: [number, number];
  collectedStampIds: string[];
  activeTrip: ActiveTrip | null;
  lastArrivalBanner: string | null;

  // Actions
  setActiveTab: (tab: ActiveTab) => void;
  setAtmosphereSelection: (sel: AtmosphereSelection) => void;
  setAtmosphere: (mode: AtmosphereMode) => void;
  toggleAudioMuted: () => void;
  setCabinState: (patch: {
    boxRemaining?: ItemId[];
    boxDismissed?: boolean;
    placedItems?: PlacedItemState[];
  }) => void;
  resetCabinDemo: () => void;

  // Phase 2 Solar, Routine & Storm Shelter actions
  applySolarTick: (ratePerHour: number, elapsedHours: number) => void;
  buyGroceriesPack: () => { ok: boolean; message: string };
  cookHomeMeal: (recipeName: string) => { ok: boolean; message: string };
  eatOutQuick: () => { ok: boolean; message: string };
  serveMokaCoffee: () => { ok: boolean; message: string };
  campingStop: () => { ok: boolean; message: string };
  endStormShelter: () => void;

  // Vault actions (exact 1:1 BRL)
  recordDeposit: (
    target: "motorhome" | "reserve" | "yield",
    amountBrl: number,
    note?: string
  ) => void;
  recordReserveWithdrawal: (amountBrl: number, note?: string) => void;
  refuelPartialBrl: (amountBrl: number) => { ok: boolean; spentBrl: number; kmAdded: number; message: string };
  refuelTank: () => { ok: boolean; message: string };
  performMaintenance: () => { ok: boolean; message: string };

  // Trip actions (real UTC clock)
  startTrip: (route: PlannedRoute) => { ok: boolean; message: string };
  syncTripWithUtcNow: (nowUtcMs?: number) => void;
  devAdvanceTripMinutes: (minutes: number) => void;
  devCompleteActiveTrip: () => void;
  toggleDevOffroadKit: () => void;
  dismissArrivalBanner: () => void;

  // Offline-first JSON backup Export / Import
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => { ok: boolean; message: string };
}

function makeTx(
  kind: VaultTransaction["kind"],
  amountBrl: number,
  note: string
): VaultTransaction {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampUtc: Date.now(),
    kind,
    amountBrl: Number(amountBrl.toFixed(2)),
    note
  };
}

export const useGameStore = create<FreedomHomeState>()(
  persist(
    (set, get) => ({
      activeTab: "map",
      atmosphereSelection: "live",
      atmosphere: "sunset",
      audioMuted: false,

      boxRemaining: [...UNPACK_ORDER],
      boxDismissed: false,
      placedItems: [],

      batteryPercent: 84,
      waterPercent: 78,
      solarKitInstalled: false,
      pantryPortions: 3,
      wellnessPercent: 76,
      comfortBuffUntilUtc: null,
      totalCookingSavingsBrl: 0,
      stormShelter: null,

      roadBalanceBrl: economy.initialState.roadBalanceBrl,
      workshopBalanceBrl: economy.initialState.workshopBalanceBrl,
      yieldProgressBrl: economy.initialState.yieldProgressBrl,
      surpriseBoxesEarned: economy.initialState.surpriseBoxesEarned,
      fuelPercent: economy.initialState.fuelPercent,
      mechanicalPercent: economy.initialState.mechanicalPercent,
      offroadKitInstalled: economy.initialState.offroadKitInstalled,
      transactions: [],

      vanLocation: {
        name: defaultStamp.name,
        lat: defaultStamp.lat,
        lon: defaultStamp.lon,
        zone: defaultStamp.zone
      },
      vanHeadingVec: [1, 0.5],
      collectedStampIds: defaultCollectedIds,
      activeTrip: null,
      lastArrivalBanner: null,

      setActiveTab: (tab) => set({ activeTab: tab }),
      setAtmosphereSelection: (sel) =>
        set((s) => ({
          atmosphereSelection: sel,
          atmosphere: sel === "live" ? s.atmosphere : sel
        })),
      setAtmosphere: (mode) => set({ atmosphere: mode }),
      toggleAudioMuted: () => set((s) => ({ audioMuted: !s.audioMuted })),
      setCabinState: (patch) => set((s) => ({ ...s, ...patch })),
      resetCabinDemo: () =>
        set({
          boxRemaining: [...UNPACK_ORDER],
          boxDismissed: false,
          placedItems: []
        }),

      applySolarTick: (ratePerHour, elapsedHours) => {
        if (!Number.isFinite(ratePerHour) || elapsedHours <= 0) return;
        set((s) => {
          const nextBat = Math.max(8, Math.min(100, Number((s.batteryPercent + ratePerHour * elapsedHours).toFixed(2))));
          return nextBat !== s.batteryPercent ? { batteryPercent: nextBat } : s;
        });
      },

      buyGroceriesPack: () => {
        const s = get();
        const cost = 45;
        if (s.roadBalanceBrl < cost) {
          return {
            ok: false,
            message: "Saldo de Estrada insuficiente para compras de mercado (R$ 45,00)."
          };
        }
        set({
          roadBalanceBrl: Number((s.roadBalanceBrl - cost).toFixed(2)),
          pantryPortions: s.pantryPortions + 3,
          transactions: [
            makeTx("spend_groceries", -cost, "Compras de mercado (+3 refeições • R$ 15/prato)"),
            ...s.transactions
          ].slice(0, 60)
        });
        return {
          ok: true,
          message: "Despensa abastecida! +3 porções caseiras (R$ 15,00/prato vs R$ 70,00 fora)."
        };
      },

      cookHomeMeal: (recipeName) => {
        const s = get();
        if (s.pantryPortions < 1) {
          return { ok: false, message: "Despensa vazia. Compre um pacote de mercado (R$ 45,00)." };
        }
        const savedVsEatingOut = 55; // R$ 70 eating out - R$ 15 home portion
        const nextWellness = Math.min(100, Math.round(s.wellnessPercent + 28));
        const nextWater = Math.max(5, Math.round(s.waterPercent - 4));
        set({
          pantryPortions: s.pantryPortions - 1,
          wellnessPercent: nextWellness,
          waterPercent: nextWater,
          totalCookingSavingsBrl: Number((s.totalCookingSavingsBrl + savedVsEatingOut).toFixed(2))
        });
        return {
          ok: true,
          message: `${recipeName} pronto! Energia ${nextWellness}% • você economizou R$ 55,00 vs comer fora.`
        };
      },

      eatOutQuick: () => {
        const s = get();
        const cost = 70;
        if (s.roadBalanceBrl < cost) {
          return { ok: false, message: "Saldo de Estrada insuficiente para comer fora (R$ 70,00)." };
        }
        const nextWellness = Math.min(100, Math.round(s.wellnessPercent + 32));
        set({
          roadBalanceBrl: Number((s.roadBalanceBrl - cost).toFixed(2)),
          wellnessPercent: nextWellness,
          transactions: [
            makeTx("spend_eat_out", -cost, "Refeição fora na estrada"),
            ...s.transactions
          ].slice(0, 60)
        });
        return {
          ok: true,
          message: `Refeição fora registrada (-R$ 70,00). Energia restaurada para ${nextWellness}%.`
        };
      },

      serveMokaCoffee: () => {
        const s = get();
        const nextWellness = Math.min(100, Math.round(s.wellnessPercent + 14));
        const nextWater = Math.max(5, Math.round(s.waterPercent - 2));
        set({
          wellnessPercent: nextWellness,
          waterPercent: nextWater,
          comfortBuffUntilUtc: Date.now() + 30 * 60 * 1000
        });
        return {
          ok: true,
          message: `Café servido na caneca! Conforto + ativo na cabine (Energia ${nextWellness}%).`
        };
      },

      campingStop: () => {
        const s = get();
        const cost = 85;
        if (s.roadBalanceBrl < cost) {
          return { ok: false, message: "Saldo de Estrada insuficiente para pernoite em camping (R$ 85,00)." };
        }
        set({
          roadBalanceBrl: Number((s.roadBalanceBrl - cost).toFixed(2)),
          batteryPercent: 100,
          waterPercent: 100,
          wellnessPercent: Math.min(100, Math.round(s.wellnessPercent + 15)),
          transactions: [
            makeTx("spend_camping", -cost, "Parada em camping (Bateria 100% + Água 100%)"),
            ...s.transactions
          ].slice(0, 60)
        });
        return {
          ok: true,
          message: "Pernoite em camping concluído! Bateria e caixa d'água em 100% (-R$ 85,00)."
        };
      },

      recordDeposit: (target, amountBrl, note) => {
        const clean = Math.round(Math.max(0, amountBrl) * 100) / 100;
        if (clean <= 0) return;

        set((s) => {
          if (target === "motorhome") {
            return {
              roadBalanceBrl: Number((s.roadBalanceBrl + clean).toFixed(2)),
              transactions: [
                makeTx("deposit_motorhome", clean, note?.trim() || "Aporte Fundo do Motorhome"),
                ...s.transactions
              ].slice(0, 60)
            };
          }
          if (target === "reserve") {
            return {
              workshopBalanceBrl: Number((s.workshopBalanceBrl + clean).toFixed(2)),
              transactions: [
                makeTx("deposit_reserve", clean, note?.trim() || "Aporte Reserva de Emergência"),
                ...s.transactions
              ].slice(0, 60)
            };
          }
          const targetBrl = economy.yields.surpriseBoxTargetBrl;
          const nextYieldTotal = s.yieldProgressBrl + clean;
          const newBoxes = Math.floor(nextYieldTotal / targetBrl);
          const remainder = Number((nextYieldTotal % targetBrl).toFixed(2));
          return {
            roadBalanceBrl: Number((s.roadBalanceBrl + clean).toFixed(2)),
            yieldProgressBrl: remainder,
            surpriseBoxesEarned: s.surpriseBoxesEarned + newBoxes,
            transactions: [
              makeTx(
                "deposit_yield",
                clean,
                note?.trim() ||
                  (newBoxes > 0
                    ? `Rendimentos (+${newBoxes} Caixa Surpresa!)`
                    : "Rendimentos (Juros compostos)")
              ),
              ...s.transactions
            ].slice(0, 60)
          };
        });
      },

      recordReserveWithdrawal: (amountBrl, note) => {
        const clean = Math.round(Math.max(0, amountBrl) * 100) / 100;
        if (clean <= 0) return;
        const now = Date.now();
        set((s) => {
          // Safely pause any active trip at shelter without losing a single meter of progress!
          let nextTrip = s.activeTrip;
          if (nextTrip && nextTrip.status === "traveling") {
            nextTrip = { ...nextTrip, status: "sheltered", pausedAtUtc: now };
          }
          return {
            workshopBalanceBrl: Number(Math.max(0, s.workshopBalanceBrl - clean).toFixed(2)),
            // Anti-punishment "Dia de tempestade": ZERO broken parts, ZERO lost items, ZERO lost stamps!
            atmosphere: "storm",
            activeTrip: nextTrip,
            stormShelter: {
              active: true,
              triggeredAtUtc: now,
              amountBrl: clean,
              note: note?.trim() || "Imprevisto real coberto pela reserva"
            },
            transactions: [
              makeTx(
                "withdraw_reserve",
                -clean,
                note?.trim() || "Uso da reserva • Abrigo seguro ativado"
              ),
              ...s.transactions
            ].slice(0, 60)
          };
        });
      },

      endStormShelter: () => {
        const now = Date.now();
        set((s) => {
          let nextTrip = s.activeTrip;
          if (nextTrip && nextTrip.status === "sheltered") {
            const pausedDuration = nextTrip.pausedAtUtc ? Math.max(0, now - nextTrip.pausedAtUtc) : 0;
            nextTrip = {
              ...nextTrip,
              status: "traveling",
              startTimeUtc: nextTrip.startTimeUtc + pausedDuration,
              pausedAtUtc: undefined
            };
          }
          return {
            stormShelter: null,
            activeTrip: nextTrip,
            atmosphere: s.atmosphereSelection === "live" ? "sunset" : s.atmosphereSelection
          };
        });
      },

      refuelPartialBrl: (amountBrl) => {
        const s = get();
        const missingPct = Math.max(0, 100 - s.fuelPercent);
        if (missingPct < 0.2) {
          return { ok: false, spentBrl: 0, kmAdded: 0, message: "O tanque já está cheio (100%)." };
        }
        const missingKm = (missingPct / 100) * economy.fuel.fullTankRangeKm;
        const maxMissingCost = Number((missingKm * economy.fuel.costPerKmBrl).toFixed(2));
        const spend = Number(Math.min(amountBrl, s.roadBalanceBrl, maxMissingCost).toFixed(2));
        if (spend < 0.5) {
          return {
            ok: false,
            spentBrl: 0,
            kmAdded: 0,
            message: "Saldo de Estrada insuficiente para abastecer."
          };
        }
        const kmAdded = spend / economy.fuel.costPerKmBrl;
        const pctAdded = (kmAdded / economy.fuel.fullTankRangeKm) * 100;
        const nextFuel = Math.min(100, Number((s.fuelPercent + pctAdded).toFixed(1)));
        set({
          roadBalanceBrl: Number((s.roadBalanceBrl - spend).toFixed(2)),
          fuelPercent: nextFuel,
          transactions: [
            makeTx("spend_fuel", -spend, `Diesel na bomba (+${Math.round(kmAdded)} km)`),
            ...s.transactions
          ].slice(0, 60)
        });
        return {
          ok: true,
          spentBrl: spend,
          kmAdded,
          message: `Abastecido R$ ${spend.toFixed(2).replace(".", ",")} (+${Math.round(kmAdded)} km • Tanque ${Math.round(nextFuel)}%).`
        };
      },

      refuelTank: () => {
        const s = get();
        const missingPct = Math.max(0, 100 - s.fuelPercent);
        const missingCost = ((missingPct / 100) * economy.fuel.fullTankRangeKm) * economy.fuel.costPerKmBrl;
        const res = get().refuelPartialBrl(missingCost);
        return { ok: res.ok, message: res.message };
      },

      performMaintenance: () => {
        const s = get();
        const missingPct = Math.max(0, 100 - s.mechanicalPercent);
        if (missingPct < 0.5) {
          return { ok: false, message: "Saúde mecânica já está em 100%." };
        }
        const fullCost = Number((missingPct * economy.mechanical.maintenanceCostPerPercentBrl).toFixed(2));
        if (s.workshopBalanceBrl < 1) {
          return {
            ok: false,
            message: "Saldo de Oficina insuficiente. Registre um aporte na Reserva de Emergência."
          };
        }
        const spend = Math.min(s.workshopBalanceBrl, fullCost);
        const pctAdded = spend / economy.mechanical.maintenanceCostPerPercentBrl;
        const nextHealth = Math.min(100, Number((s.mechanicalPercent + pctAdded).toFixed(1)));

        set({
          workshopBalanceBrl: Number((s.workshopBalanceBrl - spend).toFixed(2)),
          mechanicalPercent: nextHealth,
          transactions: [
            makeTx("spend_maintenance", -spend, `Revisão preventiva (+${Math.round(pctAdded)}% saúde)`),
            ...s.transactions
          ].slice(0, 60)
        });
        return {
          ok: true,
          message: `Revisão concluída: saúde mecânica em ${Math.round(nextHealth)}%.`
        };
      },

      startTrip: (route) => {
        const s = get();
        const ferryCost = route.includesFerry ? route.ferryCostBrl : 0;
        if (ferryCost > 0 && s.roadBalanceBrl < ferryCost) {
          return { ok: false, message: "Saldo de Estrada insuficiente para pagar a balsa." };
        }

        const trip: ActiveTrip = {
          id: `trip-${Date.now()}`,
          routePolyline: route.routePolyline,
          legs: route.legs,
          startTimeUtc: Date.now(),
          totalDurationMs: route.totalDurationMs,
          totalDistanceKm: route.totalDistanceKm,
          roadDistanceKm: route.roadDistanceKm,
          offroadDistanceKm: route.offroadDistanceKm,
          includesFerry: route.includesFerry,
          ferryCostBrl: ferryCost,
          status: "traveling",
          departurePoint: route.departurePoint,
          destinationPoint: {
            id: route.destinationPoint.id,
            name: route.destinationPoint.name,
            lat: route.destinationPoint.lat,
            lon: route.destinationPoint.lon,
            zone: route.destinationPoint.zone
          },
          appliedDistanceKm: 0
        };

        const nextTx =
          ferryCost > 0
            ? [
                makeTx("spend_ferry", -ferryCost, "Tarifa Balsa São Sebastião ↔ Ilhabela"),
                ...s.transactions
              ].slice(0, 60)
            : s.transactions;

        set({
          activeTrip: trip,
          roadBalanceBrl: Number((s.roadBalanceBrl - ferryCost).toFixed(2)),
          transactions: nextTx,
          lastArrivalBanner: null
        });
        return { ok: true, message: `Viagem iniciada rumo a ${route.destinationPoint.name}!` };
      },

      syncTripWithUtcNow: (nowUtcMs = Date.now()) => {
        const s = get();
        const trip = s.activeTrip;
        if (!trip || trip.status !== "traveling") return;

        const snap = evaluateTripAtUtc(trip, nowUtcMs);
        const deltaDistKm = Math.max(0, snap.distanceTraveledKm - trip.appliedDistanceKm);
        const roadRatio = trip.totalDistanceKm > 0.01 ? trip.roadDistanceKm / trip.totalDistanceKm : 1;
        const offroadRatio = trip.totalDistanceKm > 0.01 ? trip.offroadDistanceKm / trip.totalDistanceKm : 0;

        const deltaRoadKm = deltaDistKm * roadRatio;
        const deltaOffroadKm = deltaDistKm * offroadRatio;
        const fuelDrop = (deltaRoadKm / economy.fuel.fullTankRangeKm) * 100;
        const wearDrop =
          (deltaRoadKm - deltaOffroadKm) * economy.mechanical.wearPercentPerKmRoad +
          deltaOffroadKm * economy.mechanical.wearPercentPerKmOffroad;

        const nextFuel = Math.max(0, Number((s.fuelPercent - fuelDrop).toFixed(2)));
        const nextHealth = Math.max(15, Number((s.mechanicalPercent - wearDrop).toFixed(2)));

        const dx = snap.lookAhead[1] - snap.position[1];
        const dy = -(snap.lookAhead[0] - snap.position[0]);

        if (snap.arrived) {
          const destId = trip.destinationPoint.id;
          const alreadyHas = s.collectedStampIds.includes(destId);
          const nextStamps = alreadyHas ? s.collectedStampIds : [...s.collectedStampIds, destId];
          set({
            activeTrip: null,
            fuelPercent: nextFuel,
            mechanicalPercent: nextHealth,
            vanLocation: {
              name: trip.destinationPoint.name,
              lat: trip.destinationPoint.lat,
              lon: trip.destinationPoint.lon,
              zone: trip.destinationPoint.zone
            },
            collectedStampIds: nextStamps,
            lastArrivalBanner: alreadyHas
              ? `Você chegou em ${trip.destinationPoint.name}!`
              : `Novo selo desbloqueado: ${trip.destinationPoint.name}!`
          });
        } else if (deltaDistKm > 0.005) {
          set({
            fuelPercent: nextFuel,
            mechanicalPercent: nextHealth,
            vanLocation: {
              ...s.vanLocation,
              lat: snap.position[0],
              lon: snap.position[1]
            },
            vanHeadingVec: Math.hypot(dx, dy) > 1e-7 ? [dx, dy] : s.vanHeadingVec,
            activeTrip: {
              ...trip,
              appliedDistanceKm: snap.distanceTraveledKm
            }
          });
        }
      },

      devAdvanceTripMinutes: (minutes) => {
        const s = get();
        if (!s.activeTrip || s.activeTrip.status !== "traveling") return;
        const shiftMs = minutes * 60 * 1000;
        set({
          activeTrip: {
            ...s.activeTrip,
            startTimeUtc: s.activeTrip.startTimeUtc - shiftMs
          }
        });
        get().syncTripWithUtcNow(Date.now());
      },

      devCompleteActiveTrip: () => {
        const s = get();
        if (!s.activeTrip || s.activeTrip.status !== "traveling") return;
        set({
          activeTrip: {
            ...s.activeTrip,
            startTimeUtc: Date.now() - s.activeTrip.totalDurationMs - 2000
          }
        });
        get().syncTripWithUtcNow(Date.now());
      },

      toggleDevOffroadKit: () => set((s) => ({ offroadKitInstalled: !s.offroadKitInstalled })),
      dismissArrivalBanner: () => set({ lastArrivalBanner: null }),

      exportBackupJson: () => {
        const s = get();
        const payload = {
          app: "FreedomHome",
          version: 2,
          exportedAtUtc: new Date().toISOString(),
          data: {
            atmosphereSelection: s.atmosphereSelection,
            atmosphere: s.atmosphere,
            boxRemaining: s.boxRemaining,
            boxDismissed: s.boxDismissed,
            placedItems: s.placedItems,
            batteryPercent: s.batteryPercent,
            waterPercent: s.waterPercent,
            solarKitInstalled: s.solarKitInstalled,
            pantryPortions: s.pantryPortions,
            wellnessPercent: s.wellnessPercent,
            totalCookingSavingsBrl: s.totalCookingSavingsBrl,
            stormShelter: s.stormShelter,
            roadBalanceBrl: s.roadBalanceBrl,
            workshopBalanceBrl: s.workshopBalanceBrl,
            yieldProgressBrl: s.yieldProgressBrl,
            surpriseBoxesEarned: s.surpriseBoxesEarned,
            fuelPercent: s.fuelPercent,
            mechanicalPercent: s.mechanicalPercent,
            offroadKitInstalled: s.offroadKitInstalled,
            transactions: s.transactions,
            vanLocation: s.vanLocation,
            collectedStampIds: s.collectedStampIds,
            activeTrip: s.activeTrip
          }
        };
        return JSON.stringify(payload, null, 2);
      },

      importBackupJson: (rawJson) => {
        try {
          const parsed = JSON.parse(rawJson) as {
            app?: string;
            data?: Partial<FreedomHomeState>;
          };
          if (parsed.app !== "FreedomHome" || !parsed.data) {
            return { ok: false, message: "Arquivo inválido: não é um backup do FreedomHome." };
          }
          const d = parsed.data;
          set((s) => ({
            ...s,
            roadBalanceBrl: typeof d.roadBalanceBrl === "number" ? d.roadBalanceBrl : s.roadBalanceBrl,
            workshopBalanceBrl: typeof d.workshopBalanceBrl === "number" ? d.workshopBalanceBrl : s.workshopBalanceBrl,
            yieldProgressBrl: typeof d.yieldProgressBrl === "number" ? d.yieldProgressBrl : s.yieldProgressBrl,
            surpriseBoxesEarned: typeof d.surpriseBoxesEarned === "number" ? d.surpriseBoxesEarned : s.surpriseBoxesEarned,
            fuelPercent: typeof d.fuelPercent === "number" ? d.fuelPercent : s.fuelPercent,
            mechanicalPercent: typeof d.mechanicalPercent === "number" ? d.mechanicalPercent : s.mechanicalPercent,
            batteryPercent: typeof d.batteryPercent === "number" ? d.batteryPercent : s.batteryPercent,
            waterPercent: typeof d.waterPercent === "number" ? d.waterPercent : s.waterPercent,
            pantryPortions: typeof d.pantryPortions === "number" ? d.pantryPortions : s.pantryPortions,
            wellnessPercent: typeof d.wellnessPercent === "number" ? d.wellnessPercent : s.wellnessPercent,
            totalCookingSavingsBrl:
              typeof d.totalCookingSavingsBrl === "number" ? d.totalCookingSavingsBrl : s.totalCookingSavingsBrl,
            offroadKitInstalled: typeof d.offroadKitInstalled === "boolean" ? d.offroadKitInstalled : s.offroadKitInstalled,
            transactions: Array.isArray(d.transactions) ? d.transactions : s.transactions,
            vanLocation: d.vanLocation ?? s.vanLocation,
            collectedStampIds: Array.isArray(d.collectedStampIds) ? d.collectedStampIds : s.collectedStampIds,
            activeTrip: d.activeTrip ?? null,
            stormShelter: d.stormShelter ?? null
          }));
          return { ok: true, message: "Backup restaurado com sucesso!" };
        } catch {
          return { ok: false, message: "Erro ao ler o arquivo JSON de backup." };
        }
      }
    }),
    {
      name: "freedomhome-offline-vault-v1",
      partialize: (s) => ({
        atmosphereSelection: s.atmosphereSelection,
        atmosphere: s.atmosphere,
        audioMuted: s.audioMuted,
        boxRemaining: s.boxRemaining,
        boxDismissed: s.boxDismissed,
        placedItems: s.placedItems,
        batteryPercent: s.batteryPercent,
        waterPercent: s.waterPercent,
        solarKitInstalled: s.solarKitInstalled,
        pantryPortions: s.pantryPortions,
        wellnessPercent: s.wellnessPercent,
        comfortBuffUntilUtc: s.comfortBuffUntilUtc,
        totalCookingSavingsBrl: s.totalCookingSavingsBrl,
        stormShelter: s.stormShelter,
        roadBalanceBrl: s.roadBalanceBrl,
        workshopBalanceBrl: s.workshopBalanceBrl,
        yieldProgressBrl: s.yieldProgressBrl,
        surpriseBoxesEarned: s.surpriseBoxesEarned,
        fuelPercent: s.fuelPercent,
        mechanicalPercent: s.mechanicalPercent,
        offroadKitInstalled: s.offroadKitInstalled,
        transactions: s.transactions,
        vanLocation: s.vanLocation,
        collectedStampIds: s.collectedStampIds,
        activeTrip: s.activeTrip
      })
    }
  )
);

export type { LatLon };
