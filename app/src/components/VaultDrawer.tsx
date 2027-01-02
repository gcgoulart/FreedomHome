import { useRef, useState } from "react";
import economyRaw from "../data/economy.config.json";
import { useGameStore } from "../store/useGameStore";
import { formatBrl } from "../services/travelClock";
import type { EconomyConfig, VaultTransaction } from "../types/game";

const economy = economyRaw as EconomyConfig;

interface VaultDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenFuelPump: () => void;
}

type FormMode = "motorhome" | "reserve" | "yield" | "withdraw";

function txLabel(kind: VaultTransaction["kind"]): { tag: string; color: string } {
  switch (kind) {
    case "deposit_motorhome":
      return { tag: "Estrada", color: "text-[#F9BE59]" };
    case "deposit_reserve":
      return { tag: "Reserva", color: "text-[#82A2C9]" };
    case "deposit_yield":
      return { tag: "Rendimento", color: "text-[#85B06B]" };
    case "withdraw_reserve":
      return { tag: "Abrigo", color: "text-[#E59573]" };
    case "spend_fuel":
      return { tag: "Diesel", color: "text-[#CE7056]" };
    case "spend_ferry":
      return { tag: "Balsa", color: "text-[#82A2C9]" };
    case "spend_maintenance":
      return { tag: "Oficina", color: "text-[#D1C8C4]" };
    case "spend_groceries":
      return { tag: "Mercado", color: "text-[#85B06B]" };
    case "spend_eat_out":
      return { tag: "Comer fora", color: "text-[#E59573]" };
    case "spend_camping":
      return { tag: "Camping", color: "text-[#B4CBE0]" };
  }
}

export function VaultDrawer({ open, onClose, onOpenFuelPump }: VaultDrawerProps) {
  const {
    roadBalanceBrl,
    workshopBalanceBrl,
    yieldProgressBrl,
    surpriseBoxesEarned,
    fuelPercent,
    mechanicalPercent,
    batteryPercent,
    waterPercent,
    offroadKitInstalled,
    transactions,
    recordDeposit,
    recordReserveWithdrawal,
    performMaintenance,
    campingStop,
    exportBackupJson,
    importBackupJson
  } = useGameStore();

  const [mode, setMode] = useState<FormMode>("motorhome");
  const [amountInput, setAmountInput] = useState<string>("150");
  const [noteInput, setNoteInput] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const missingFuelKm = ((100 - fuelPercent) / 100) * economy.fuel.fullTankRangeKm;
  const fullRefuelCost = Math.max(0, Number((missingFuelKm * economy.fuel.costPerKmBrl).toFixed(2)));
  const fullMaintCost = Math.max(
    0,
    Number(((100 - mechanicalPercent) * economy.mechanical.maintenanceCostPerPercentBrl).toFixed(2))
  );
  const yieldPct = Math.min(100, (yieldProgressBrl / economy.yields.surpriseBoxTargetBrl) * 100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(amountInput.replace(/\./g, "").replace(",", "."));
    if (Number.isNaN(numeric) || numeric <= 0) {
      setFeedback("Informe um valor válido em R$.");
      return;
    }

    if (mode === "withdraw") {
      recordReserveWithdrawal(numeric, noteInput);
      setFeedback(
        `Saque de ${formatBrl(numeric)} registrado. Dia de Tempestade ativado — sua van está protegida no abrigo.`
      );
    } else {
      recordDeposit(mode, numeric, noteInput);
      const label =
        mode === "motorhome"
          ? "Saldo de Estrada"
          : mode === "reserve"
          ? "Saldo de Oficina e Abrigo"
          : "Rendimentos + barra Caixa Surpresa";
      setFeedback(`Aporte de ${formatBrl(numeric)} registrado em ${label} (1:1).`);
    }
    setNoteInput("");
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `freedomhome-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback("Backup JSON exportado localmente.");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importBackupJson(text);
    setFeedback(res.message);
    e.target.value = "";
  };

  return (
    <div
      className="absolute inset-0 z-40 flex justify-end bg-[#1B1926]/70 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full overflow-y-auto border-l border-[#8E6244]/70 bg-[#262835] text-[#F5EFE4] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#525A6E]/50 px-4 py-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#F9BE59]">
              Cofre Offline-First • Conversão 1:1
            </p>
            <h2 className="text-base font-bold text-[#FFF9EE]">Finanças Reais na Estrada</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#3A2D39] px-3 py-1 text-xs font-semibold text-[#F5EFE4] hover:bg-[#4F3527]"
          >
            Fechar
          </button>
        </div>

        <div className="p-4 space-y-4 flex-1">
          {/* 2 Wallets Summary */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#EB9438]/55 bg-[#2E283B] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#FFE18B]">
                Saldo de Estrada
              </p>
              <p className="mt-1 text-lg font-bold text-[#FFF9EE]">{formatBrl(roadBalanceBrl)}</p>
              <p className="mt-0.5 text-[10px] text-[#D1C8C4]">Fundo do Motorhome (1:1)</p>
            </div>
            <div className="rounded-xl border border-[#5876A3]/60 bg-[#182138] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B4CBE0]">
                Oficina e Abrigo
              </p>
              <p className="mt-1 text-lg font-bold text-[#FFF9EE]">
                {formatBrl(workshopBalanceBrl)}
              </p>
              <p className="mt-0.5 text-[10px] text-[#B4CBE0]">Reserva de Emergência (1:1)</p>
            </div>
          </div>

          {/* Yields Surprise Box Progress */}
          <div className="rounded-xl border border-[#5F8E5B]/50 bg-[#1F332E]/65 px-3 py-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#B3CF86]">
                Caixa Surpresa por Rendimentos ({surpriseBoxesEarned} ganhas)
              </span>
              <span className="font-mono text-[#E8DFD5]">
                {formatBrl(yieldProgressBrl)} / {formatBrl(economy.yields.surpriseBoxTargetBrl)}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#1B1926]">
              <div
                className="h-full rounded-full bg-[#85B06B] transition-all"
                style={{ width: `${yieldPct}%` }}
              />
            </div>
          </div>

          {/* Van Health & Fuel Quick Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#758096]/40 bg-[#1B1926]/65 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F5EFE4]">Tanque</span>
                <span className="font-bold text-[#F9BE59]">{Math.round(fuelPercent)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#363B4B]">
                <div
                  className="h-full rounded-full bg-[#EB9438]"
                  style={{ width: `${fuelPercent}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-[#B0A9B0]">
                {Math.round((fuelPercent / 100) * economy.fuel.fullTankRangeKm)} km • R$ 0,75/km
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFuelPump();
                }}
                disabled={fuelPercent >= 99.5}
                className="mt-2 w-full rounded-lg bg-[#EB9438] py-1.5 text-[11px] font-bold text-[#1B1926] disabled:opacity-40"
              >
                ⛽ Bomba tátil ({formatBrl(fullRefuelCost)})
              </button>
            </div>

            <div className="rounded-xl border border-[#758096]/40 bg-[#1B1926]/65 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F5EFE4]">Mecânica</span>
                <span className="font-bold text-[#85B06B]">{Math.round(mechanicalPercent)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#363B4B]">
                <div
                  className="h-full rounded-full bg-[#5F8E5B]"
                  style={{ width: `${mechanicalPercent}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-[#B0A9B0]">
                {offroadKitInstalled ? "Kit Off-road: Instalado" : "Balsa ≥70% • Terra ≥90%"}
              </p>
              <button
                type="button"
                onClick={() => setFeedback(performMaintenance().message)}
                disabled={mechanicalPercent >= 99.5}
                className="mt-2 w-full rounded-lg bg-[#5876A3] py-1.5 text-[11px] font-bold text-[#FFF9EE] disabled:opacity-40"
              >
                Revisão ({formatBrl(fullMaintCost)})
              </button>
            </div>
          </div>

          {/* Battery, Water & Camping Stop (R$ 85,00) */}
          <div className="rounded-xl border border-[#5876A3]/45 bg-[#1B1926]/65 p-3 flex items-center justify-between gap-2">
            <div className="text-[11px] space-y-0.5">
              <p className="font-bold text-[#FFF9EE]">
                ⚡ Bateria {Math.round(batteryPercent)}% • 💧 Água {Math.round(waterPercent)}%
              </p>
              <p className="text-[10px] text-[#B4CBE0]">
                Sol recarrega bateria • Camping recarrega 100%
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(campingStop().message)}
              disabled={roadBalanceBrl < 85 || (batteryPercent >= 99 && waterPercent >= 99)}
              className="rounded-lg bg-[#5876A3] px-2.5 py-1.5 text-[10px] font-bold text-[#FFF9EE] whitespace-nowrap disabled:opacity-40"
            >
              ⛺ Camping (R$ 85)
            </button>
          </div>

          {/* Register Deposit / Yield / Reserve Withdrawal */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#8E6244]/55 bg-[#2E283B]/75 p-3 space-y-2.5"
          >
            <p className="text-xs font-bold text-[#FFE18B]">Registrar movimentação real</p>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ["motorhome", "Fundo Motorhome"],
                  ["reserve", "Reserva Emergência"],
                  ["yield", "Rendimentos"],
                  ["withdraw", "Usar reserva (imprevisto)"]
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    mode === id
                      ? id === "withdraw"
                        ? "bg-[#AE5241] text-[#FFF9EE]"
                        : "bg-[#EB9438] text-[#1B1926]"
                      : "bg-[#1B1926]/70 text-[#D1C8C4] hover:bg-[#3A2D39]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              {["50", "150", "300", "500"].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmountInput(val)}
                  className="flex-1 rounded-md border border-[#758096]/40 bg-[#1B1926]/60 py-1 text-[11px] font-semibold text-[#E8DFD5] hover:border-[#F9BE59]"
                >
                  R$ {val}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] text-[#D1C8C4]">Valor (R$)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#758096]/50 bg-[#1B1926] px-2.5 py-1.5 text-sm font-bold text-[#FFF9EE] focus:border-[#F9BE59] focus:outline-none"
                  placeholder="150,00"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#D1C8C4]">Descrição (opcional)</span>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#758096]/50 bg-[#1B1926] px-2.5 py-1.5 text-xs text-[#FFF9EE] focus:border-[#F9BE59] focus:outline-none"
                  placeholder="Ex.: economia delivery"
                />
              </label>
            </div>

            {mode === "withdraw" && (
              <p className="rounded-lg border border-[#82A2C9]/45 bg-[#182138]/85 px-2.5 py-1.5 text-[10px] text-[#B4CBE0]">
                ⛈️ Sem punições: usar sua reserva real aciona o <strong>Dia de Tempestade</strong> e
                estaciona a van em abrigo seguro, mantendo todos os itens, selos e mecânica intactos.
              </p>
            )}

            <button
              type="submit"
              className={`w-full rounded-lg py-2 text-xs font-bold shadow ${
                mode === "withdraw"
                  ? "bg-[#5876A3] text-[#FFF9EE]"
                  : "bg-[#F9BE59] text-[#1B1926]"
              }`}
            >
              {mode === "withdraw"
                ? "Confirmar uso da reserva (ativar abrigo)"
                : "Registrar aporte 1:1 no Cofre"}
            </button>

            {feedback && (
              <p className="rounded-lg bg-[#1B1926]/85 px-2.5 py-1.5 text-[11px] text-[#FFE18B]">
                {feedback}
              </p>
            )}
          </form>

          {/* Local Transaction History */}
          <div>
            <p className="text-xs font-bold text-[#D1C8C4]">Histórico local recente</p>
            {transactions.length === 0 ? (
              <p className="mt-1.5 rounded-xl border border-dashed border-[#525A6E] p-3 text-center text-[11px] text-[#B0A9B0]">
                Nenhum registro ainda. Seus aportes ficam 100% privados neste aparelho.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {transactions.slice(0, 12).map((tx) => {
                  const meta = txLabel(tx.kind);
                  const positive = tx.amountBrl >= 0;
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between rounded-lg bg-[#1B1926]/70 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0 pr-2">
                        <span className={`font-bold ${meta.color}`}>{meta.tag}</span>
                        <span className="ml-1.5 text-[#E8DFD5] truncate">{tx.note}</span>
                      </div>
                      <span
                        className={`font-mono font-bold whitespace-nowrap ${
                          positive ? "text-[#85B06B]" : "text-[#E59573]"
                        }`}
                      >
                        {positive ? "+" : ""}
                        {formatBrl(tx.amountBrl)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Offline Backup Export / Import */}
          <div className="flex items-center gap-2 border-t border-[#525A6E]/50 pt-3">
            <button
              type="button"
              onClick={handleExport}
              className="flex-1 rounded-lg border border-[#8E6244] bg-[#2E283B] py-1.5 text-[11px] font-semibold text-[#F5EFE4]"
            >
              Exportar backup JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 rounded-lg border border-[#758096]/60 bg-[#1B1926] py-1.5 text-[11px] font-semibold text-[#D1C8C4]"
            >
              Importar backup JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
