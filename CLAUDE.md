# FreedomHome — Estado Atual Consolidado (Pivô Hi-Bit Isométrico)

## Identidade do projeto
- **Nome:** FreedomHome
- **Repositório GitHub:** `https://github.com/gcgoulart/FreedomHome`
- **Pasta local (PC original):** `C:\Users\Guilherme\Documents\AI Worklab\Initiatives\FreedomHome`
- **Guia para novo computador:** `SETUP_NOVO_PC.md`
- **GDD oficial:** `docs/GDD.md`
- **Alvo:** Samsung Galaxy S25 Plus (Android, tela 19.5:9, Retrato + Paisagem, 60-120 FPS, custo mensal R$ 0,00)
- **Região inicial (Estado Zero):** São Paulo — São Sebastião ↔ Ilhabela

## Decisões fechadas (verdade atual)
- **Direção técnica e visual:** **Hi-Bit Pixel Art Isométrico 2:1** (referência: *Unpacking* na cabine + *TinyRJ* no mapa) sobre **TypeScript + React + PixiJS v8 + Vite + Tailwind + Zustand + Capacitor Android**.
- **Regras rígidas de arte:**
  - Paleta mestra travada de 59 cores (`asset-pipeline/palette.json` e `app/src/palette/masterPalette.ts`), zero preto puro (`#000000`), contornos seletivos (*sel-out* `#462A24` / `#262835`) e *hue shifting*.
  - Renderização `scaleMode: 'nearest'`, `roundPixels: true`, `antialias: false` e escala inteira em pixels físicos da tela AMOLED (`intPhysScale / dpr`, zero *mixels*).
  - Sombras de contato em camada `multiply` + foley tátil por material (Web Audio API).
- **Economia:** 1:1 realista, 2 carteiras (Moedas de Estrada + Fichas de Oficina); saque na reserva aciona "Dia de tempestade" protegendo a van; ritual de abrir caixas estilo *Unpacking*; coleção de ímãs/selos de viagem.
- **APIs gratuitas (R$ 0):** OpenStreetMap (Overpass), OpenRouteService (chave preservada em `api-keys.local.json`, fallback OSRM) e Open-Meteo.

## Progresso concluído (Fases -1, 0 e 0.5 do pivô)
- **Fase -1:** Remoção completa do Unity (-24,4 GB), validação de OpenJDK 21 + Android CLI Tools, criação de `app/` (PixiJS v8 + Capacitor Android) e `asset-pipeline/`.
- **Fase 0 + Fase 0.5 (Polimento visual da cabine hi-bit — aguardando aprovação visual do usuário):**
  - `asset-pipeline/bake-phase0-sprites.mjs`: gerador pixel-buffer de 12 sprites PNG validados com `issues=0`, `pureBlack=false`, `offPalette=0`.
  - **Motorhome Ducato 2015 alongado (`292×204` px, proporção 2.37:1 total / 1.8:1 área de vivência):** lataria externa creme/off-white com friso terracota, caixas de roda sutis, teto arredondado no corte, **zona da cabine do motorista** (2 bancos dianteiros giratórios, painel com velocímetro/multimídia, volante e recorte do para-brisa + capô/faróis).
  - **Mobiliário e acabamentos estilo *Unpacking*:** madeira limpa em tábuas contínuas (zero ruído pontilhado), frigobar compacto embutido sob a bancada com ímãs de viagem, armários creme com chanfros shaker e puxadores, pia de inox, fogão 2 bocas, prateleira com mãos-francesas visíveis, cama transversal com cobertor terracota orgânico e travesseiros arredondados, mesa de jantar com banquinho e contornos *sel-out* suaves casados por material.
  - **Enquadramento e câmera mobile:** escala inteira ocupando ~80% da área útil em 19.5:9 (sem *mixels*), com suporte a pinça/zoom (1.0× a 2.2×), roda do mouse e arraste suave com proteção contra toques acidentais.
  - **Iluminação real em camadas do PixiJS (zero dithering ruidoso):** fio fino com lâmpadas nítidas e halos suaves em `add`, lightmap noturno/tempestade em `multiply` com recortes de luz quente sem emenda, feixe dourado suave no pôr do sol, chuva animada na janela em tempestade e chama azul limpa sob a Cafeteira Moka no fogão (com vapor).
  - **Itens desembaláveis refinados:** Cafeteira Moka (`24×26`), Caneca artesanal (`22×22`) e Caderno de passaporte fino e proporcional (`22×16`, menor e mais fino que a caneca), sombras `multiply` e foley Web Audio por material.
  - Capturas 19.5:9 (`1950×900`, 0 erros TypeScript e 0 erros no console): `screenshots/phase0_hibit_sunset_boxed.png`, `screenshots/phase0_hibit_night_unpacked.png` e `screenshots/phase0_hibit_storm_unpacked.png`.

## Fase atual
- **Pausada para aprovação visual:** Fase 0.5 concluída; aguardando "OK" do usuário para commitar/enviar e avançar à **Fase 1** (mapa isométrico hi-bit via OpenStreetMap em São Sebastião ↔ Ilhabela, rotas reais UTC, cofre financeiro 1:1 e primeiro APK Android).

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Pivô Hi-Bit Isométrico: Fase -1 e Fase 0 concluídas.
- `2026-12-28` — Fase 0.5 (polimento visual da cabine motorhome, iluminação real PixiJS, enquadramento/zoom mobile e sel-out refinado) concluída e pronta para aprovação.
