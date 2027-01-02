import { useEffect, useRef, useState } from "react";
import economyRaw from "../data/economy.config.json";
import { foley } from "../audio/foleyAudio";
import { useGameStore } from "../store/useGameStore";
import { formatBrl } from "../services/travelClock";
import type { EconomyConfig } from "../types/game";

const economy = economyRaw as EconomyConfig;
const TANK_CAPACITY_LITERS = 50; // 50 L = 500 km = R$ 375,00 -> R$ 7,50/L = R$ 0,75/km!

interface FuelPumpModalProps {
  open: boolean;
  initialPreviewBrl?: number;
  onClose: () => void;
  onStatusMessage?: (msg: string) => void;
}

export function FuelPumpModal({
  open,
  initialPreviewBrl = 0,
  onClose,
  onStatusMessage
}: FuelPumpModalProps) {
  const { roadBalanceBrl, fuelPercent, refuelPartialBrl } = useGameStore();

  const [pumping, setPumping] = useState(false);
  const [sessionBrl, setSessionBrl] = useState(initialPreviewBrl);
  const [feedback, setFeedback] = useState<string | null>(
    initialPreviewBrl > 0
      ? `Abastecimento parcial em andamento: ${formatBrl(initialPreviewBrl)} (+${Math.round(initialPreviewBrl / economy.fuel.costPerKmBrl)} km).`
      : null
  );

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const sessionBrlRef = useRef<number>(initialPreviewBrl);

  const missingPct = Math.max(0, 100 - fuelPercent);
  const maxMissingBrl = Number(
    (((missingPct / 100) * economy.fuel.fullTankRangeKm) * economy.fuel.costPerKmBrl).toFixed(2)
  );
  const maxPumpableBrl = Math.max(0, Math.min(roadBalanceBrl, maxMissingBrl));

  useEffect(() => {
    if (open) {
      sessionBrlRef.current = initialPreviewBrl;
      setSessionBrl(initialPreviewBrl);
      setPumping(false);
      if (initialPreviewBrl > 0) {
        setFeedback(
          `Abastecimento parcial em curso: ${formatBrl(initialPreviewBrl)} (+${Math.round(initialPreviewBrl / economy.fuel.costPerKmBrl)} km • escala 1:1).`
        );
      } else {
        setFeedback(null);
      }
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      foley.stopFuelPumpSound();
    };
  }, [open, initialPreviewBrl]);

  if (!open) return null;

  const commitSessionFill = (amountBrl: number) => {
    if (amountBrl < 0.5) return;
    const res = refuelPartialBrl(amountBrl);
    setFeedback(res.message);
    onStatusMessage?.(res.message);
    sessionBrlRef.current = 0;
    setSessionBrl(0);
  };

  const stopPumping = () => {
    if (!pumping) return;
    setPumping(false);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    foley.stopFuelPumpSound();
    commitSessionFill(sessionBrlRef.current);
  };

  const startPumping = () => {
    if (maxPumpableBrl < 0.5) {
      setFeedback(
        fuelPercent >= 99.5
          ? "O tanque já está cheio (100%)."
          : "Saldo de Estrada insuficiente. Registre um aporte no Cofre."
      );
      return;
    }
    setFeedback(null);
    setPumping(true);
    sessionBrlRef.current = 0;
    setSessionBrl(0);
    lastFrameRef.current = performance.now();
    foley.startFuelPumpSound();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      // Smooth tactile flow rate: ~R$ 22,50 / second (3 L/s)
      const next = Math.min(maxPumpableBrl, sessionBrlRef.current + dt * 22.5);
      sessionBrlRef.current = Number(next.toFixed(2));
      setSessionBrl(sessionBrlRef.current);

      if (next >= maxPumpableBrl - 0.01) {
        setPumping(false);
        foley.stopFuelPumpSound();
        commitSessionFill(sessionBrlRef.current);
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const previewKm = sessionBrl / economy.fuel.costPerKmBrl;
  const previewLiters = (previewKm / economy.fuel.fullTankRangeKm) * TANK_CAPACITY_LITERS;
  const previewTankPct = Math.min(
    100,
    fuelPercent + (previewKm / economy.fuel.fullTankRangeKm) * 100
  );
  const currentAutonomyKm = Math.round((previewTankPct / 100) * economy.fuel.fullTankRangeKm);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1926]/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border-2 border-[#8E6244] bg-[#262835] p-4 text-[#F5EFE4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#525A6E]/50 pb-2.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#F9BE59]">
              Posto da Estrada • Conversão 1:1
            </p>
            <h2 className="text-base font-bold text-[#FFF9EE]">⛽ Bomba de Diesel Tátil</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#3A2D39] px-2.5 py-1 text-xs font-semibold text-[#F5EFE4] hover:bg-[#4F3527]"
          >
            Fechar
          </button>
        </div>

        {/* Retro Cozy Digital Pump Readout */}
        <div className="mt-3 rounded-xl border border-[#758096]/60 bg-[#1B1926] p-3 font-mono">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-[#262835] p-2">
              <p className="text-[9px] uppercase text-[#B0A9B0]">Total a pagar</p>
              <p className="mt-0.5 text-lg font-bold text-[#FFE18B]">{formatBrl(sessionBrl)}</p>
            </div>
            <div className="rounded-lg bg-[#262835] p-2">
              <p className="text-[9px] uppercase text-[#B0A9B0]">Diesel inserido</p>
              <p className="mt-0.5 text-lg font-bold text-[#85B06B]">
                {previewLiters.toFixed(1)} L
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#D1C8C4]">
            <span>Tanque: {Math.round(previewTankPct)}%</span>
            <span>Autonomia: {currentAutonomyKm} km</span>
            <span className="text-[#F9BE59]">R$ 0,75/km</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#363B4B]">
            <div
              className="h-full rounded-full bg-[#EB9438] transition-all duration-75"
              style={{ width: `${previewTankPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-[#B4CBE0]">
            <span>Saldo de Estrada: {formatBrl(Math.max(0, roadBalanceBrl - sessionBrl))}</span>
            <span>Falta p/ cheio: {formatBrl(Math.max(0, maxMissingBrl - sessionBrl))}</span>
          </div>
        </div>

        {/* One-Hand Press-and-Hold Nozzle Trigger */}
        <button
          type="button"
          onPointerDown={startPumping}
          onPointerUp={stopPumping}
          onPointerLeave={stopPumping}
          onPointerCancel={stopPumping}
          disabled={maxPumpableBrl < 0.5 && !pumping}
          className={`mt-3 w-full select-none rounded-xl py-3.5 text-sm font-extrabold tracking-wide shadow-lg transition-transform active:scale-[0.98] ${
            pumping
              ? "bg-[#85B06B] text-[#1B1926] ring-2 ring-[#FFE18B]"
              : "bg-[#F9BE59] text-[#1B1926] hover:bg-[#FFE18B] disabled:opacity-40"
          }`}
        >
          {pumping ? "⛽ ABASTECENDO... SOLTE PARA PARAR" : "⛽ SEGURE PARA ABASTECER"}
        </button>

        {/* Quick Micro-Aporte Partial Fill Shortcuts */}
        <div className="mt-2.5">
          <p className="text-[10px] text-[#B0A9B0] mb-1">Ou aplique um microaporte direto no tanque:</p>
          <div className="grid grid-cols-3 gap-1.5">
            {[15, 20, 50].map((val) => (
              <button
                key={val}
                type="button"
                disabled={pumping || maxPumpableBrl < 0.5}
                onClick={() => {
                  foley.playMetalPlace();
                  commitSessionFill(val);
                }}
                className="rounded-lg border border-[#8E6244]/70 bg-[#2E283B] py-1.5 text-[11px] font-bold text-[#FFE18B] hover:border-[#F9BE59] disabled:opacity-40"
              >
                +R$ {val},00
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <p className="mt-2.5 rounded-lg bg-[#1B1926]/90 px-2.5 py-1.5 text-[11px] text-[#FFE18B]">
            {feedback}
          </p>
        )}
      </div>
    </div>
  );
}
