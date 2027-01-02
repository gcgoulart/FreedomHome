import type { PassportStamp, PlannedRoute } from "../types/game";
import type { RouteValidationIssue } from "../services/routingService";
import { formatBrl, formatDurationPt } from "../services/travelClock";

interface DestinationSheetProps {
  stamp: PassportStamp | null;
  collected: boolean;
  loadingRoute: boolean;
  plannedRoute: PlannedRoute | null;
  issues: RouteValidationIssue[];
  isTraveling: boolean;
  onStartTrip: () => void;
  onOpenVault: () => void;
  onClose: () => void;
}

export function DestinationSheet({
  stamp,
  collected,
  loadingRoute,
  plannedRoute,
  issues,
  isTraveling,
  onStartTrip,
  onOpenVault,
  onClose
}: DestinationSheetProps) {
  if (!stamp) return null;

  const canStart = !loadingRoute && plannedRoute !== null && issues.length === 0 && !isTraveling;

  return (
    <div className="pointer-events-auto absolute bottom-14 left-3 right-3 sm:left-auto sm:right-3 sm:w-96 z-30 rounded-2xl border border-[#8E6244]/80 bg-[#262835]/96 p-3.5 text-[#F5EFE4] shadow-2xl">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: stamp.accent }}
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#FFE18B]">
              {stamp.city} • {collected ? "Selo coletado" : "Destino do Passaporte"}
            </span>
          </div>
          <h3 className="mt-0.5 text-sm font-bold text-[#FFF9EE]">{stamp.name}</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-[#D1C8C4]">{stamp.note}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-[#3A2D39] px-2 py-1 text-[11px] font-semibold text-[#D1C8C4]"
        >
          ✕
        </button>
      </div>

      {/* Route Estimate */}
      <div className="mt-2.5 rounded-xl bg-[#1B1926]/80 p-2.5">
        {loadingRoute ? (
          <p className="text-[11px] text-[#FFE18B]">Traçando rota real (OSRM / malha local)...</p>
        ) : plannedRoute ? (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-[10px] text-[#B0A9B0]">Distância</p>
              <p className="text-xs font-bold text-[#FFF9EE]">
                {plannedRoute.totalDistanceKm.toFixed(1)} km
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#B0A9B0]">Tempo real</p>
              <p className="text-xs font-bold text-[#F9BE59]">
                {formatDurationPt(plannedRoute.totalDurationMs)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[#B0A9B0]">Custo est.</p>
              <p className="text-xs font-bold text-[#E59573]">
                {formatBrl(plannedRoute.estimatedFuelCostBrl + plannedRoute.ferryCostBrl)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[#D1C8C4]">Você já está neste ponto.</p>
        )}

        {plannedRoute?.includesFerry && (
          <p className="mt-1.5 border-t border-[#525A6E]/40 pt-1.5 text-[10px] text-[#B4CBE0]">
            ⛴️ Inclui travessia de balsa ({formatBrl(plannedRoute.ferryCostBrl)} • exige mecânica ≥ 70%).
          </p>
        )}
      </div>

      {/* Educational Requirements Blocker (Castelhanos Off-road / Ferry Health / Fuel) */}
      {issues.length > 0 && (
        <div className="mt-2.5 rounded-xl border border-[#CE7056]/70 bg-[#592727]/55 p-2.5 space-y-1.5">
          <p className="text-[11px] font-bold text-[#F4BD9A]">
            Requisitos pendentes para esta rota:
          </p>
          {issues.map((issue) => (
            <div key={issue.code} className="text-[10px] leading-snug text-[#F5EFE4]">
              <span className="font-bold text-[#FFE18B]">• {issue.title}: </span>
              {issue.detail}
            </div>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-3 flex items-center gap-2">
        {issues.some((i) => i.code !== "castelhanos_offroad") && (
          <button
            type="button"
            onClick={onOpenVault}
            className="rounded-lg border border-[#F9BE59]/60 bg-[#2E283B] px-3 py-1.5 text-xs font-semibold text-[#FFE18B]"
          >
            Abrir Cofre
          </button>
        )}
        <button
          type="button"
          disabled={!canStart}
          onClick={onStartTrip}
          className="flex-1 rounded-lg bg-[#EB9438] py-1.5 text-xs font-bold text-[#1B1926] shadow disabled:opacity-40"
        >
          {isTraveling
            ? "Viagem em andamento..."
            : issues.length > 0
            ? "Rota bloqueada"
            : "Iniciar viagem (tempo real)"}
        </button>
      </div>
    </div>
  );
}
