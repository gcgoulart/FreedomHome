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

## Progresso concluído (Fases -1, 0, 0.5 e 1 do pivô)
- **Fase -1:** Remoção completa do Unity (-24,4 GB), validação de OpenJDK 21 + Android CLI Tools, criação de `app/` (PixiJS v8 + Capacitor Android) e `asset-pipeline/`.
- **Fase 0 + Fase 0.5 (Aprovadas):** Cabine isométrica 2:1 alongada da Ducato 2015 (`292×204` px) com lataria creme/friso/teto arredondado, zona do motorista (bancos giratórios, painel, volante e para-brisa), madeira limpa sem ruído, frigobar embutido com ímãs, iluminação real PixiJS (`add` + `multiply` sem dithering sujo), sombra de contato nítida sob a caixa, chama azul + vapor na Moka, enquadramento ~80% com zoom/arraste e foley Web Audio.
- **Fase 1 (Concluída — aguardando aprovação visual dos 4 screenshots):**
  - **Configurações canônicas e snapshot real offline-first:** `app/src/data/economy.config.json` (1:1 BRL, `R$ 0,75/km`, balsa `R$ 30,00`, revisão proporcional `R$ 2,50/%`, Caixa Surpresa a cada `R$ 100,00` de rendimentos), `app/src/data/passport-region0.json` (10 destinos reais) e `asset-pipeline/fetch-region0.mjs` gerando `app/src/data/region0-osm.json` (~310 KB, dados reais do OpenStreetMap Overpass: costas fechadas de Ilhabela e continente, 31 praias, 43 parques, 1.285 ruas/estradas incluindo 27 trechos `offroad: true` de Castelhanos e 820 prédios urbanos).
  - **Spritesheet modular de veículo (`8` direções):** `app/public/assets/vehicles/motorhome-sheet.png` + `.json` e `app/src/game/vehicles/vehicleSheet.ts` prontos para futura substituição direta por bake `.glb` da Fiat Ducato, mais `map_ferry.png`, `map_tree_a.png` e `map_tree_b.png` (`16/16` sprites com `issues=0`).
  - **Mapa isométrico hi-bit (`app/src/game/MapStage.tsx`):** PixiJS v8 2:1 na paleta mestra travada (zero satélite borrado, zero `#000000`), canal animado com balsa em pixel art, praias, Mata Atlântica, rodovias limpas, Estrada de Castelhanos em terra com cadeado visual, prédios extrudados com janelas acesas à noite, sincronia de atmosfera (`Pôr do sol` / `Noite` / `Tempestade`), zoom/pan com 1 dedo/pinça, centralizar van e 10 marcadores interativos.
  - **Motor de viagem UTC (`travelClock.ts` + `routingService.ts`) e Cofre 1:1 (`useGameStore.ts` + `VaultDrawer.tsx`):** rotas reais via OSRM gratuito com fallback A* offline sobre o grafo local, divisão automática de balsa (`R$ 30,00`, mecânica ≥ 70%), bloqueio educativo de Castelhanos (Kit Off-road + mecânica ≥ 90%), persistência por `startTimeUtc` funcionando com o app fechado, atalhos dev (`+15m`, concluir viagem, Kit Off-road), Cofre com aportes/rendimentos/saque da reserva (acionando Tempestade/Abrigo), abastecimento/revisão, histórico e Exportar/Importar backup JSON, e troca em 1 toque entre **Mapa** e **Cabine**.
  - **Build Android nativo (Capacitor):** modo imersivo edge-to-edge em `MainActivity.java`, `npx cap sync android` e compilação do primeiro `app-debug.apk` com OpenJDK 21 + Android CLI Tools enxuto (sem Android Studio).
  - Capturas 19.5:9 (`1950×900`, 0 erros TypeScript e 0 erros no console): `screenshots/phase1_map_overview.png`, `screenshots/phase1_map_route_closeup.png`, `screenshots/phase1_map_night.png` e `screenshots/phase1_vault_drawer.png`.

- **Expansão v2.3 — Polos de Ilhabela, 3 Polimentos, Lazy Loading & APK Android (`9,35 MB`):**
  - **Polimentos aplicados:** (1) oceano procedural orgânico com 165 ondinhas com *jitter* e fases independentes em `MapStage.tsx` (zero grade regular), (2) grão sutil de arenito/calçamento na praça de eventos do Polo 1 preservando a emenda aprovada, e (3) HUD mobile limpo recolhendo botões de câmera/dev dentro do botão discreto `⚙️`.
  - **Novos polos macro (`13,5 cm/px`, mesma receita v2.2 sem emenda):** **Polo 2 — Vila de Ilhabela** (`vila-ib_painted_0_0/1_0.webp` + `vila-ib_emissive` com 677 janelas, postes e reflexo do Píer da Vila) e **Polo 4 — Baía de Castelhanos** (`castelhanos_painted_0_0/1_0.webp` + `castelhanos_emissive` esparso/intimista com lanternas caiçaras e fogueira; bloqueio off-road 90% preservado).
  - **Motor multi-polo com *lazy loading* e *culling* de GPU (`MapStage.tsx`, `heightmapSampler.ts`, `pilot-manifest.json` v4):** carrega sob demanda `.webp` + `heightmap` + `emissive` apenas do polo visível no viewport e descarrega texturas fora de tela ao voltar ao Atlas Regional.
  - **Build Android compilado:** `app/android/app/build/outputs/apk/debug/app-debug.apk` (**`9,35 MB`**, sendo **`5,00 MB`** de tiles da Região 0), `0` erros TS/console, `17/17` sprites `issues=0`.
  - **Pendência explícita:** **Polo 3 (Praia do Curral)** pausado apenas por limite temporário `HTTP 429 RESOURCE_EXHAUSTED` da ferramenta `image-generator` (renovação em ~4h30; sem nenhum filtro falso aplicado).

- **Fase 2 (Concluída — validação local no navegador via Vite `--host`, sem build Android):**
  - **Fluxo de dev:** somente navegador local (`vite --host --port 5173`, sem `npx cap sync android` / `.apk` durante as fases de desenvolvimento).
  - **Clima real Open-Meteo + Energia Solar (`weatherService.ts` + `useGameStore.ts` + `CabinStage.tsx` + `MapStage.tsx`):** consulta gratuita de temperatura, condição WMO, nuvens, vento e `is_day` na coordenada do motorhome com cache offline de 20 min, modo **`Ao vivo`** (padrão) sincronizado entre Cabine e Mapa (chuva real na janela e no mapa + luzes emissivas à noite), e indicadores de **Bateria (%)** e **Água (%)** com recarga solar diurna real e consumo noturno/chuvoso (utilidade real para paradas em Camping `R$ 85,00`).
  - **3 Rotinas táteis para 1 mão + Foley Web Audio (`KitchenRitualSheet.tsx`, `FuelPumpModal.tsx`, `foleyAudio.ts`):**
    1. **Ritual do café na Moka:** ~5s no fogão com chama azul viva, vapor pixel art, som de fervura/servir e estado **"Conforto +"** (vapor na caneca).
    2. **Despensa e cozinha econômica:** porções de mantimentos, indicador de Energia/Bem-estar, comparação direta **Cozinhar na van (`R$ 15,00/prato` — pacote de mercado `R$ 45,00 = 3x`)** vs **Comer fora (`R$ 70,00`)** destacando economia de `R$ 55,00/prato`, e 3 receitas rápidas com som de frigideira.
    3. **Bomba de diesel tátil:** segurar para abastecer em tempo real (`R$ 0,75/km`, litros, autonomia e áudio contínuo), suportando qualquer valor parcial e atalhos de microaporte (`+R$ 15`, `+R$ 20`, `+R$ 50`).
  - **Evento acolhedor "Dia de tempestade" (`StormShelterCard.tsx` + `VaultDrawer.tsx`):** saque na aba **"Usar reserva (imprevisto)"** do Cofre deduz 1:1 do Saldo de Oficina e Abrigo com **zero punição** (0% dano mecânico, itens e selos intactos), pausa viagem ativa em abrigo seguro sem perder progresso, aciona chuva/luzes quentes e exibe cartão acolhedor com botão para encerrar o abrigo.
  - **Verificação (`1950×900`, 0 erros TS/console, `17/17` sprites `issues=0`):** `phase2_cabin_live_weather.png`, `phase2_kitchen_ritual.png`, `phase2_fuel_pump.png` e `phase2_storm_shelter.png`.

## Fase atual
- **Fase 2 concluída e servida localmente via Vite `--host`:** aguardando validação do usuário no navegador (PC ou Galaxy S25 Plus na mesma rede Wi-Fi) antes da Fase 3 (comércios reais, passaporte completo e lista "Salvar para a vida real").

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Pivô Hi-Bit Isométrico: Fase -1 e Fase 0 concluídas.
- `2026-12-28` — Fase 0.5 (polimento visual da cabine motorhome) aprovada e enviada ao GitHub; Fase 1 (mapa isométrico real OSM, relógio UTC, Cofre 1:1 BRL e primeiro APK Android) concluída.
- `2026-12-31` — Evolução v2.2 (escala macro `13,5 cm/px` + Atlas Regional + Zoom Semântico) aprovada e Expansão v2.3 (Vila de Ilhabela + Baía de Castelhanos + 3 polimentos + lazy loading GPU).
- `2027-01-02` — Fase 2 (clima real Open-Meteo + energia solar, 3 rotinas táteis com Web Audio foley, bomba de diesel tátil e evento acolhedor Dia de tempestade) concluída para validação no navegador.
