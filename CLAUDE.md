# FreedomHome — Estado Atual Consolidado (Pivô Hi-Bit Isométrico)

## Identidade do projeto
- **Nome:** FreedomHome
- **Pasta:** `C:\Users\Guilherme\Documents\AI Worklab\Initiatives\FreedomHome`
- **GDD oficial:** `docs/GDD.md`
- **Alvo:** Samsung Galaxy S25 Plus (Android, tela 19.5:9, Retrato + Paisagem, 60-120 FPS, custo mensal R$ 0,00)

## Decisões fechadas (verdade atual)
- **Direção técnica e visual:** **Hi-Bit Pixel Art Isométrico 2:1** (referência: *Unpacking* na cabine + *TinyRJ* no mapa) sobre **TypeScript + React + PixiJS v8 + Vite + Tailwind + Zustand + Capacitor Android**.
- **Regras rígidas de arte:**
  - Resolução lógica base `480x270` (paisagem) / `270x480` (retrato) com escala inteira limpa.
  - Renderização `scaleMode: 'nearest'`, `roundPixels: true`, `antialias: false` (zero mixels, zero vetores borrados).
  - Paleta mestra travada de 56 cores (`asset-pipeline/palette.json` e `app/src/palette/masterPalette.ts`), zero preto puro (`#000000`), contornos seletivos (sel-out) e hue shifting.
  - Sombras de contato (`multiply`) automáticas + design de som tátil (foley) por material.
- **Estado Zero:** São Paulo, escolhendo qualquer cidade paulista no primeiro acesso.
- **Economia:** 1:1 realista, 2 carteiras (Moedas de Estrada + Fichas de Oficina); saque na reserva reduz fichas proporcionalmente com evento acolhedor "Dia de tempestade" sem punição; ritual de abrir caixas de papelão estilo *Unpacking*; coleção de ímãs de geladeira / selos ilustrados; rotina suave de fome/sono; modo foco na mesa.
- **APIs gratuitas (R$ 0):** OpenStreetMap (Overpass), OpenRouteService (chave preservada em `api-keys.local.json`, fallback OSRM) e Open-Meteo.

## Ambiente provisionado (Fase -1 do pivô concluída)
- **Limpeza anterior:** Unity 6.7.1f1 Editor, Unity Hub, módulos Android/NDK, caches residuais, `unity-project/`, `mcp-unity-server/` e registro MCP obsoleto 100% removidos (**24,7 GB liberados** no disco C:).
- **Stack local:** Git 2.52, Node.js 26.13, OpenJDK 21 (`C:\dev\jdk\jdk-21.0.12.1+1`), Android CLI Tools (`C:\dev\android-sdk` com `platform-tools`, `build-tools 35/36`, `platforms android-34/35/36/37`).
- **Workspace limpo:** `app/` (React + PixiJS v8 + Tailwind + Zustand + Capacitor Android), `asset-pipeline/` (paleta mestra 56 cores + validador de sprites) e `docs/GDD.md`.

## Fase atual
- **Concluída:** Fase -1 (Limpeza total e nova fundação Hi-Bit + Capacitor Android).
- **Próxima:** Fase 0 — Prova visual obrigatória ("Teste da cabine hi-bit": corte isométrico 2:1 da Ducato 2015 no PixiJS v8 com madeira freijó, pôr do sol, janela animada, caixa de papelão interativa e 3 itens desembaláveis hi-bit encaixáveis com sombra de contato e som tátil, pausando para aprovação visual).

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Pivô arquitetural para Hi-Bit Pixel Art Isométrico (PixiJS v8 + Capacitor Android), remoção completa do Unity (-24,7 GB) e fundação Fase -1 concluída.
