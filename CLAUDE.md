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

## Progresso concluído (Fases -1 e 0 do pivô)
- **Fase -1:** Remoção completa do Unity (-24,4 GB), validação de OpenJDK 21 + Android CLI Tools, criação de `app/` (PixiJS v8 + Capacitor Android) e `asset-pipeline/`.
- **Fase 0 (Prova visual da cabine hi-bit — aguardando aprovação visual do usuário):**
  - `asset-pipeline/bake-phase0-sprites.mjs`: gerador pixel-buffer de 15 sprites PNG validados com `issues=0`, `pureBlack=false`, `offPalette=0`.
  - Cabine isométrica 2:1 em corte (`360×236` px): piso de carvalho, paredes em freijó ripado + MDF fosco, cama com manta terracota e travesseiros, bancada de cozinha com fogão 2 bocas + pia de inox + torneira, geladeira compacta com ímãs, prateleira suspensa, mesa + banquinho, tapete listrado, cortinas e janela panorâmica recortada com vista de São Sebastião ↔ Ilhabela.
  - 3 atmosferas interativas: Pôr do sol (feixe dourado *dithered*), Noite (estrelas, luzes de Ilhabela e cordão de LEDs 3000K) e Dia de tempestade (chuva animada na janela + abrigo acolhedor *dithered*).
  - Desembalagem estilo *Unpacking* para 1 mão: caixa de papelão no piso + 3 itens hi-bit (Cafeteira Moka com vapor animado no fogão, Caneca de cerâmica artesanal e Caderno de passaporte com prévia dos 10 selos de São Sebastião ↔ Ilhabela), sombras `multiply` e foley Web Audio por material.
  - Capturas 19.5:9 (`1950×900`, 0 erros de TypeScript e 0 erros no console): `screenshots/phase0_hibit_sunset_boxed.png`, `screenshots/phase0_hibit_night_unpacked.png` e `screenshots/phase0_hibit_storm_unpacked.png`.

## Fase atual
- **Pausada para aprovação visual:** Fase 0 concluída; aguardando "OK" do usuário para avançar à **Fase 1** (mapa isométrico hi-bit via OpenStreetMap em São Sebastião ↔ Ilhabela, rotas reais UTC, cofre financeiro 1:1 e primeiro APK Android).

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Pivô Hi-Bit Isométrico: Fase -1 e Fase 0 (Prova visual da cabine hi-bit) concluídas e prontas para aprovação.
