import { useMemo, useState } from "react";
import { foley } from "./audio/foleyAudio";
import {
  AtmosphereMode,
  INITIAL_REGION_STAMPS,
  ITEM_DEFS,
  ItemId,
  PLACEMENT_SLOTS,
  UNPACK_ORDER
} from "./game/cabinConfig";
import { CabinStage, PlacedItemState } from "./game/CabinStage";

function getInitialQueryState(): {
  atmosphere: AtmosphereMode;
  unpacked: boolean;
} {
  if (typeof window === "undefined") return { atmosphere: "sunset", unpacked: false };
  const params = new URLSearchParams(window.location.search);
  const atmoParam = params.get("atmosphere");
  const atmosphere: AtmosphereMode =
    atmoParam === "night" || atmoParam === "storm" || atmoParam === "sunset"
      ? atmoParam
      : "sunset";
  const unpacked = params.get("state") === "unpacked";
  return { atmosphere, unpacked };
}

export function App() {
  const initial = useMemo(() => getInitialQueryState(), []);

  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>(initial.atmosphere);
  const [boxRemaining, setBoxRemaining] = useState<ItemId[]>(
    initial.unpacked ? [] : [...UNPACK_ORDER]
  );
  const [boxDismissed, setBoxDismissed] = useState<boolean>(initial.unpacked);
  const [holdingItem, setHoldingItem] = useState<ItemId | null>(null);
  const [holdingFlipped, setHoldingFlipped] = useState<boolean>(false);
  const [placedItems, setPlacedItems] = useState<PlacedItemState[]>(
    initial.unpacked
      ? [
          { id: "moka", slotId: "stove-left", flipped: false, placedAtMs: 0 },
          { id: "mug", slotId: "table-left", flipped: false, placedAtMs: 0 },
          { id: "passport", slotId: "table-right", flipped: false, placedAtMs: 0 }
        ]
      : []
  );
  const [passportOpen, setPassportOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [resetZoomSignal, setResetZoomSignal] = useState(0);
  const [statusHint, setStatusHint] = useState<string>(
    initial.unpacked
      ? "Itens encaixados! Toque no passaporte na mesa."
      : "Toque na caixa de papelão no piso para desembalar."
  );

  const handleTapBox = () => {
    if (holdingItem) {
      setStatusHint(`Encaixe primeiro: ${ITEM_DEFS[holdingItem].name}.`);
      return;
    }

    if (boxRemaining.length > 0) {
      const [nextItem, ...rest] = boxRemaining;
      foley.playCardboardOpen();
      setBoxRemaining(rest);
      setHoldingItem(nextItem);
      setHoldingFlipped(false);
      const def = ITEM_DEFS[nextItem];
      setStatusHint(`Segurando ${def.name} — toque em um ponto iluminado (${def.subtitle.toLowerCase()}).`);
    } else {
      foley.playCardboardOpen();
      setBoxDismissed(true);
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

    setPlacedItems((prev) => [
      ...prev.filter((p) => p.id !== holdingItem),
      { id: holdingItem, slotId, flipped: holdingFlipped, placedAtMs: performance.now() }
    ]);

    const itemName = def.name;
    const remainingCount = boxRemaining.length;
    setHoldingItem(null);
    setHoldingFlipped(false);

    if (holdingItem === "moka" && slot.surface === "stove") {
      setStatusHint("Cafeteira Moka no fogão! Chama azul acesa e café soltando vapor.");
    } else if (remainingCount > 0) {
      setStatusHint(`${itemName} encaixado em ${slot.label}. Restam ${remainingCount} itens na caixa.`);
    } else if (!boxDismissed) {
      setStatusHint(`${itemName} encaixado! Toque na caixa vazia para guardar ou no passaporte para abrir.`);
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
    const existing = placedItems.find((p) => p.id === itemId);
    setPlacedItems((prev) => prev.filter((p) => p.id !== itemId));
    setHoldingItem(itemId);
    setHoldingFlipped(existing?.flipped ?? false);
    foley.playPaperPlace();
    setStatusHint(`Reposicionando ${ITEM_DEFS[itemId].name}. Toque em um ponto iluminado.`);
  };

  const handleResetDemo = () => {
    foley.playCardboardOpen();
    setPlacedItems([]);
    setHoldingItem(null);
    setHoldingFlipped(false);
    setBoxRemaining([...UNPACK_ORDER]);
    setBoxDismissed(false);
    setPassportOpen(false);
    setStatusHint("Toque na caixa de papelão no piso para desembalar os itens.");
  };

  const collectedCount = INITIAL_REGION_STAMPS.filter((s) => s.collected).length;
  const passportIsPlaced = placedItems.some((p) => p.id === "passport");

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#1B1926] font-sans">
      {/* Main Hi-Bit Pixel Art PixiJS v8 Stage (75-80% fill + pinch/zoom & smooth pan) */}
      <CabinStage
        atmosphere={atmosphere}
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

      {/* Discreet Top Bar: Region + Atmosphere Switcher */}
      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 px-3 pt-2 pb-1 z-20">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#8E6244]/60 bg-[#262835]/88 px-3 py-1.5 shadow-md">
          <span className="h-2 w-2 rounded-full bg-[#F9BE59]" />
          <span className="text-xs font-semibold tracking-wide text-[#F5EFE4]">
            São Sebastião ↔ Ilhabela
          </span>
          {atmosphere === "storm" && (
            <span className="rounded-md bg-[#EB9438]/25 px-1.5 py-0.5 text-[10px] font-medium text-[#FFE18B]">
              Reserva ativa • Abrigo
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-[#758096]/40 bg-[#262835]/88 p-1 shadow-md">
          {(
            [
              ["sunset", "Pôr do sol"],
              ["night", "Noite"],
              ["storm", "Tempestade"]
            ] as const
          ).map(([mode, label]) => {
            const active = atmosphere === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setAtmosphere(mode)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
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
      </header>

      {/* Bottom One-Hand Controls & Tactile Prompt */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-2 z-20">
        <div className="pointer-events-auto flex items-center justify-center gap-2 rounded-xl border border-[#8E6244]/55 bg-[#262835]/90 px-3 py-1.5 shadow-lg">
          <span className="text-[11px] text-[#F5EFE4] whitespace-nowrap">{statusHint}</span>

          {zoomLevel > 1.05 && (
            <button
              type="button"
              onClick={() => setResetZoomSignal((n) => n + 1)}
              className="rounded-lg border border-[#F9BE59]/50 bg-[#3A2D39] px-2 py-0.5 text-[11px] font-semibold text-[#FFE18B] active:scale-95 whitespace-nowrap"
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
              className="rounded-lg bg-[#525A6E] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFF9EE] active:scale-95 whitespace-nowrap"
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
              className="rounded-lg bg-[#CE7056] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFF9EE] active:scale-95 whitespace-nowrap"
            >
              Passaporte ({collectedCount}/10)
            </button>
          )}

          {placedItems.length > 0 && !holdingItem && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="rounded-lg border border-[#758096]/50 px-2 py-0.5 text-[11px] font-medium text-[#D1C8C4] active:scale-95 whitespace-nowrap"
            >
              Reembalar
            </button>
          )}
        </div>
      </footer>

      {/* Passport Preview Modal: 10 Stamps of São Sebastião ↔ Ilhabela */}
      {passportOpen && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#1B1926]/75 p-4"
          onClick={() => setPassportOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border-2 border-[#8E6244] bg-[#F5EFE4] p-4 text-[#462A24] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#D1C8C4] pb-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#AE5241]">
                  Passaporte de Estrada • Estado Zero
                </p>
                <h2 className="text-base font-bold text-[#462A24]">
                  São Sebastião ↔ Ilhabela ({collectedCount} de 10 selos)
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
              {INITIAL_REGION_STAMPS.map((stamp) => (
                <div
                  key={stamp.id}
                  className={`rounded-xl border p-2.5 ${
                    stamp.collected
                      ? "border-[#B0805B] bg-[#FFF9EE]"
                      : "border-dashed border-[#B0A9B0] bg-[#E8DFD5]/65 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: stamp.collected ? stamp.accent : "#B0A9B0" }}
                    />
                    <span className="text-[10px] font-semibold text-[#6E4A34]">
                      {stamp.city}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#462A24]">{stamp.name}</p>
                  <p className="mt-0.5 text-[10px] leading-snug text-[#6E4A34]">{stamp.note}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#D1C8C4] pt-2.5">
              <span className="text-[11px] text-[#6E4A34]">
                Toque em Mover para trocar o caderno de lugar na van.
              </span>
              <button
                type="button"
                onClick={() => {
                  setPassportOpen(false);
                  const existing = placedItems.find((p) => p.id === "passport");
                  setPlacedItems((prev) => prev.filter((p) => p.id !== "passport"));
                  setHoldingItem("passport");
                  setHoldingFlipped(existing?.flipped ?? false);
                  setStatusHint("Reposicionando Caderno de Passaporte. Toque na mesa ou prateleira.");
                }}
                className="rounded-lg bg-[#8E6244] px-2.5 py-1 text-xs font-semibold text-[#FFF9EE]"
              >
                Mover caderno
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
