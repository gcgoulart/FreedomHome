import { formatBrl } from "../services/travelClock";
import type { StormShelterState } from "../types/game";

interface StormShelterCardProps {
  shelter: StormShelterState;
  tripPaused: boolean;
  onEndShelter: () => void;
}

export function StormShelterCard({
  shelter,
  tripPaused,
  onEndShelter
}: StormShelterCardProps) {
  if (!shelter.active) return null;

  return (
    <div className="pointer-events-auto absolute left-3 bottom-14 z-30 w-[340px] max-w-[calc(100vw-24px)] rounded-2xl border border-[#82A2C9]/75 bg-[#182138]/95 p-3.5 text-[#F5EFE4] shadow-2xl backdrop-blur-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#FFE18B]">
            ⛈️ Dia de Tempestade • Abrigo Seguro
          </p>
          <h3 className="mt-0.5 text-sm font-bold text-[#FFF9EE]">
            Sua reserva de emergência protegeu a viagem hoje
          </h3>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-lg bg-[#262835] px-2 py-0.5 font-mono text-[10px] font-bold text-[#E59573]">
          -{formatBrl(shelter.amountBrl)}
        </span>
      </div>

      <p className="mt-1.5 text-[11px] leading-relaxed text-[#D1C8C4]">
        Tudo dentro da van está seguro: a chuva lá fora passa com calma enquanto as luzes quentes
        ficam acesas. Nenhum item, selo ou peça mecânica foi penalizado.
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
        <span className="rounded-md bg-[#262835] px-2 py-0.5 text-[#85B06B] font-semibold">
          ✓ 0% dano mecânico
        </span>
        <span className="rounded-md bg-[#262835] px-2 py-0.5 text-[#FFE18B] font-semibold">
          ✓ Itens e selos intactos
        </span>
        {tripPaused && (
          <span className="rounded-md bg-[#262835] px-2 py-0.5 text-[#B4CBE0] font-semibold">
            ✓ Viagem pausada em abrigo
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onEndShelter}
        className="mt-3 w-full rounded-xl bg-[#F9BE59] py-2 text-xs font-bold text-[#1B1926] shadow hover:bg-[#FFE18B]"
      >
        ☀️ Encerrar abrigo e retomar clima normal
      </button>
    </div>
  );
}
