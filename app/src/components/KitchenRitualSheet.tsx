import { useEffect, useRef, useState } from "react";
import { foley } from "../audio/foleyAudio";
import { useGameStore } from "../store/useGameStore";
import { formatBrl } from "../services/travelClock";

export type KitchenTab = "moka" | "cook";

interface KitchenRitualSheetProps {
  open: boolean;
  initialTab?: KitchenTab;
  initialBrewState?: "idle" | "brewing" | "ready";
  onClose: () => void;
  onStoveHeatChange: (heating: boolean) => void;
  onStatusMessage?: (msg: string) => void;
}

const ROAD_RECIPES = [
  {
    id: "pao-ovo",
    name: "Pão na chapa com ovo",
    icon: "🍳",
    timeSec: 3.6,
    note: "Manteiga dourada na frigideira da van"
  },
  {
    id: "macarrao",
    name: "Macarrão de panela única",
    icon: "🍝",
    timeSec: 4.0,
    note: "Molho de tomate rústico e manjericão"
  },
  {
    id: "cuscuz",
    name: "Cuscuz na manteiga",
    icon: "🌽",
    timeSec: 3.5,
    note: "Quentinho, leve e econômico na estrada"
  }
] as const;

export function KitchenRitualSheet({
  open,
  initialTab = "moka",
  initialBrewState = "idle",
  onClose,
  onStoveHeatChange,
  onStatusMessage
}: KitchenRitualSheetProps) {
  const {
    roadBalanceBrl,
    pantryPortions,
    wellnessPercent,
    waterPercent,
    totalCookingSavingsBrl,
    placedItems,
    buyGroceriesPack,
    cookHomeMeal,
    eatOutQuick,
    serveMokaCoffee
  } = useGameStore();

  const [tab, setTab] = useState<KitchenTab>(initialTab);
  const [mokaPhase, setMokaPhase] = useState<"idle" | "brewing" | "ready">(initialBrewState);
  const [mokaPct, setMokaPct] = useState(initialBrewState === "ready" ? 100 : initialBrewState === "brewing" ? 64 : 0);
  const [cookingRecipe, setCookingRecipe] = useState<(typeof ROAD_RECIPES)[number] | null>(null);
  const [cookPct, setCookPct] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setMokaPhase(initialBrewState);
      setMokaPct(initialBrewState === "ready" ? 100 : initialBrewState === "brewing" ? 64 : 0);
      setCookingRecipe(null);
      setCookPct(0);
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      onStoveHeatChange(false);
    };
  }, [open, initialTab, initialBrewState, onStoveHeatChange]);

  useEffect(() => {
    onStoveHeatChange(open && (mokaPhase === "brewing" || cookingRecipe !== null));
  }, [open, mokaPhase, cookingRecipe, onStoveHeatChange]);

  if (!open) return null;

  const mokaOnStove = placedItems.some((p) => p.id === "moka" && p.slotId.startsWith("stove"));
  const mugAvailable = placedItems.some((p) => p.id === "mug");

  const startMokaBrew = () => {
    if (mokaPhase === "brewing") return;
    if (!mokaOnStove || !mugAvailable) {
      setFeedback("Encaixe a cafeteira moka no fogão e a caneca na mesa/bancada para preparar o café.");
      return;
    }
    setFeedback(null);
    setMokaPhase("brewing");
    setMokaPct(6);
    foley.playMetalPlace();

    const start = performance.now();
    const durationMs = 4800;
    let lastBubble = 0;

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setMokaPct(pct);
      if (elapsed - lastBubble > 950 && pct < 95) {
        lastBubble = elapsed;
        foley.playMokaBubble();
      }
      if (pct >= 100) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setMokaPhase("ready");
        foley.playMokaBubble();
      }
    }, 80);
  };

  const handleServeCoffee = () => {
    foley.playCoffeePour();
    const res = serveMokaCoffee();
    setMokaPhase("idle");
    setMokaPct(0);
    setFeedback(res.message);
    onStatusMessage?.(res.message);
  };

  const startCookRecipe = (recipe: (typeof ROAD_RECIPES)[number]) => {
    if (cookingRecipe) return;
    if (pantryPortions < 1) {
      setFeedback("Sem mantimentos na despensa. Compre o pacote de mercado (R$ 45,00 = 3 porções).");
      return;
    }
    setFeedback(null);
    setCookingRecipe(recipe);
    setCookPct(8);
    foley.playPanSizzle();

    const start = performance.now();
    const durationMs = recipe.timeSec * 1000;
    let lastSizzle = 0;

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setCookPct(pct);
      if (elapsed - lastSizzle > 1100 && pct < 92) {
        lastSizzle = elapsed;
        foley.playPanSizzle();
      }
      if (pct >= 100) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        foley.playCeramicPlace();
        const res = cookHomeMeal(recipe.name);
        setCookingRecipe(null);
        setCookPct(0);
        setFeedback(res.message);
        onStatusMessage?.(res.message);
      }
    }, 80);
  };

  return (
    <div
      className="pointer-events-auto absolute right-3 bottom-14 z-30 w-[335px] max-w-[calc(100vw-24px)] rounded-2xl border border-[#8E6244]/85 bg-[#262835]/96 p-3.5 text-[#F5EFE4] shadow-2xl backdrop-blur-xs"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header + 1-Hand Tabs */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#525A6E]/45">
        <div className="flex items-center gap-1 rounded-xl bg-[#1B1926]/85 p-1">
          <button
            type="button"
            onClick={() => setTab("moka")}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
              tab === "moka" ? "bg-[#EB9438] text-[#1B1926]" : "text-[#D1C8C4] hover:bg-[#3A2D39]"
            }`}
          >
            ☕ Café Moka
          </button>
          <button
            type="button"
            onClick={() => setTab("cook")}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
              tab === "cook" ? "bg-[#EB9438] text-[#1B1926]" : "text-[#D1C8C4] hover:bg-[#3A2D39]"
            }`}
          >
            🍳 Cozinha ({pantryPortions})
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-[#3A2D39] px-2.5 py-1 text-[11px] font-semibold text-[#F5EFE4] hover:bg-[#4F3527]"
        >
          Fechar
        </button>
      </div>

      {/* Wellness & Water Strip */}
      <div className="mt-2 flex items-center justify-between rounded-xl bg-[#1B1926]/70 px-2.5 py-1.5 text-[10px]">
        <span className="text-[#FFE18B] font-semibold">✨ Energia: {Math.round(wellnessPercent)}%</span>
        <span className="text-[#B4CBE0] font-semibold">💧 Água: {Math.round(waterPercent)}%</span>
        <span className="text-[#85B06B] font-semibold">
          Economia: {formatBrl(totalCookingSavingsBrl)}
        </span>
      </div>

      {tab === "moka" ? (
        <div className="mt-2.5 space-y-2.5">
          <div className="rounded-xl border border-[#8E6244]/50 bg-[#2E283B]/80 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#FFF9EE]">Ritual da Cafeteira Moka</p>
              <span className="rounded-md bg-[#1B1926]/80 px-1.5 py-0.5 text-[10px] text-[#FFE18B]">
                Conforto +
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#D1C8C4]">
              {mokaPhase === "brewing"
                ? "Fogo baixo aceso... café subindo devagar com aroma na cabine."
                : mokaPhase === "ready"
                ? "Café borbulhando no ponto! Toque abaixo para servir na caneca."
                : "Passe um café fresco no fogão da van (~5s) para ativar o clima de conforto."}
            </p>

            {/* Brew Progress Bar */}
            {(mokaPhase === "brewing" || mokaPhase === "ready") && (
              <div className="mt-2.5">
                <div className="flex justify-between text-[10px] text-[#FFE18B] mb-1">
                  <span>{mokaPhase === "ready" ? "Pronto para servir" : "Borbulhando no fogão..."}</span>
                  <span className="font-mono">{mokaPct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#1B1926]">
                  <div
                    className="h-full rounded-full bg-[#F9BE59] transition-all"
                    style={{ width: `${mokaPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-3">
              {mokaPhase === "ready" ? (
                <button
                  type="button"
                  onClick={handleServeCoffee}
                  className="w-full rounded-xl bg-[#85B06B] py-2 text-xs font-bold text-[#1B1926] shadow hover:bg-[#B3CF86]"
                >
                  ☕ Servir café quente na caneca
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startMokaBrew}
                  disabled={mokaPhase === "brewing"}
                  className="w-full rounded-xl bg-[#F9BE59] py-2 text-xs font-bold text-[#1B1926] shadow hover:bg-[#FFE18B] disabled:opacity-60"
                >
                  {mokaPhase === "brewing" ? "🔥 Preparando na chama azul..." : "🔥 Acender fogão e passar café"}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 space-y-2.5">
          {/* Home Cooking vs Eating Out Economic Comparison */}
          <div className="rounded-xl border border-[#5F8E5B]/55 bg-[#1F332E]/75 p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#B3CF86]">Cozinhar na van: R$ 15,00 / prato</span>
              <span className="text-[#E59573] line-through">Fora: R$ 70,00</span>
            </div>
            <p className="mt-0.5 text-[10px] text-[#E8DFD5]">
              Você economiza <strong className="text-[#FFE18B]">R$ 55,00</strong> por refeição feita no fogão!
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const res = buyGroceriesPack();
                  if (res.ok) foley.playCardboardOpen();
                  setFeedback(res.message);
                  onStatusMessage?.(res.message);
                }}
                disabled={roadBalanceBrl < 45}
                className="rounded-lg bg-[#5F8E5B] px-2 py-1.5 text-[10px] font-bold text-[#FFF9EE] hover:bg-[#85B06B] hover:text-[#1B1926] disabled:opacity-40"
              >
                🛒 Mercado (R$ 45 = 3×)
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = eatOutQuick();
                  if (res.ok) foley.playCeramicPlace();
                  setFeedback(res.message);
                  onStatusMessage?.(res.message);
                }}
                disabled={roadBalanceBrl < 70}
                className="rounded-lg border border-[#CE7056]/60 bg-[#3A2D39] px-2 py-1.5 text-[10px] font-semibold text-[#F5EFE4] hover:bg-[#4F3527] disabled:opacity-40"
              >
                🍽️ Comer fora (R$ 70)
              </button>
            </div>
          </div>

          {/* 3 Cozy Road Recipes */}
          <div className="space-y-1.5">
            {ROAD_RECIPES.map((recipe) => {
              const isActive = cookingRecipe?.id === recipe.id;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  disabled={cookingRecipe !== null || pantryPortions < 1}
                  onClick={() => startCookRecipe(recipe)}
                  className={`w-full rounded-xl border p-2 text-left transition-colors ${
                    isActive
                      ? "border-[#F9BE59] bg-[#3A2D39]"
                      : "border-[#758096]/40 bg-[#1B1926]/75 hover:border-[#EB9438] disabled:opacity-45"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#FFF9EE]">
                      {recipe.icon} {recipe.name}
                    </span>
                    <span className="text-[10px] font-semibold text-[#85B06B]">
                      {isActive ? `${cookPct}%` : "1 porção • +28%"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-[#D1C8C4]">{recipe.note}</p>
                  {isActive && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1B1926]">
                      <div
                        className="h-full rounded-full bg-[#F9BE59] transition-all"
                        style={{ width: `${cookPct}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {feedback && (
        <p className="mt-2.5 rounded-lg bg-[#1B1926]/90 px-2.5 py-1.5 text-[10px] text-[#FFE18B]">
          {feedback}
        </p>
      )}
    </div>
  );
}
