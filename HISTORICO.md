# Histórico — FreedomHome

## 2026-12-27 — Alinhamento de design e início da Fase -1
- **Entrevista de design (grill-me):** definidas todas as regras em aberto do projeto:
  - Nome `FreedomHome` dentro de `AI Worklab\Initiatives\FreedomHome`.
  - Estado Zero: São Paulo, escolhendo qualquer cidade paulista no primeiro acesso.
  - Orientação responsiva (retrato e paisagem) no Galaxy S25 Plus.
  - Economia 1:1 realista com duas carteiras (Moedas de Estrada e Fichas de Oficina); saque na reserva de emergência reduz Fichas de Oficina proporcionalmente e aciona "Dia de tempestade" protegendo a van; saldo zerado libera modo foco, áudio, janela e álbum.
  - Colecionismo evoluído para **ímãs de geladeira** (destinos famosos com arte exclusiva + cidades menores com ímã temático), exibidos na geladeira 3D da van e no álbum; desbloqueio de novos estados combinando marco financeiro + mínimo de ímãs.
  - Rotina suave de fome/sono junto aos recursos da van; modo foco com tela acesa e cronômetro opcional.
  - Backup automático no Google Drive e uso de Google Photorealistic 3D Tiles na cota gratuita (com limite travado).
  - Incorporação do modelo 3D real da Fiat Ducato 2015 (`motorhome_ducato_2015_MTH-DUCATO15.glb`), iniciando já montada, com loja voltada para decoração, utensílios e melhorias técnicas; extras em 3D estilizado simples e sons gratuitos livres de direitos.
- **Atualização de direção visual:** visão aérea (Câmera de Mapa) redefinida para estética realista limpa estilo *Cities: Skylines 2* (Cesium World Terrain + Cesium OSM Buildings + shader procedural PBR emissivo + estradas/vegetação/tráfego com GPU Instancing + ciclo solar, Height Fog e Volume URP enxuto a 60 FPS no S25 Plus).
- **Fase -1 concluída:**
  - Auditoria: Windows 11 AMD64, 212 GB livres, Git 2.52, Node 26.13, winget disponível.
  - Instalados Unity Hub 4.0.4 (MSIX), Unity CLI 1.4.0 e Unity Editor `6000.7.1f1` LTS com todos os módulos Android (Android Build Support, OpenJDK 17, Android NDK r27c, CMake, SDK Tools e Platforms 34/36/37).
  - Licença Unity Personal ativada na conta do usuário.
  - Projeto `unity-project/` gerado via template URP oficial (`com.unity.template.urp-blank`) e configurado via `BootstrapProjectSettings.cs` em batchmode com saída 0: `ActiveTarget=Android`, `Backend=IL2CPP`, `Arch=ARM64`, `ColorSpace=Linear`, `Mobile_RPAsset` ativo (`SRPBatcher=True`, `HDR=True`), orientação responsiva retrato + paisagem e pastas modulares criadas.
  - Modelo 3D real da Ducato 2015 copiado para `assets-source/motorhome_ducato_2015_MTH-DUCATO15.glb` e commit inicial criado no Git (mantendo `api-keys.local.json` ignorado).
- **Fase 0 concluída (Ponte MCP e Teste do Pôr do Sol):**
  - Construído servidor MCP Node/TypeScript em `mcp-unity-server/` (`@modelcontextprotocol/sdk`) com as 6 ferramentas essenciais e registrado em `C:\Users\Guilherme\.gemini\config\mcp_config.json` como `freedomhome-unity-mcp`.
  - Construído plugin C# em `unity-project/Assets/Editor/UnityMCP/` (`UnityMCPBridge.cs`, `UnityMCPHandlers.cs`, `SunsetTestSceneBuilder.cs`) escutando `http://127.0.0.1:17890` e executando na Main Thread com `ConcurrentQueue` + `EditorApplication.update`.
  - Instalado `com.unity.cloud.gltfast` `6.22.0` e importado o modelo real da Fiat Ducato 2015 (`Assets/Models/Ducato/motorhome_ducato_2015_MTH-DUCATO15.glb`).
  - Criado shader procedural PBR `Assets/Shaders/CityBuildingProceduralURP.shader` com reflexo de céu e janelas emissivas âmbar quentes (SRP Batcher + GPU Instancing).
  - Na inspeção visual das primeiras capturas, detectamos e corrigimos: (1) 4 luzes internas `KHR_lights_punctual` do GLB vazando intensidade alta na pista (calibradas e desativadas em visão aérea), (2) rotação inicial da Ducato em +90° no eixo Y para alinhar com a pista em `+Z`, e (3) enquadramento responsivo da câmera para funcionar em 19.5:9 paisagem e retrato.
  - Gerado Prefab limpo `Assets/Prefabs/Motorhome_Ducato2015.prefab`, cena `Assets/Scenes/SunsetTest.unity` e capturas validadas (`1950x900` e `900x1950`) com 0 erros e 0 warnings no console.
- **Fase 1 concluída (Visão aérea Cities: Skylines 2 em São Paulo, relógio UTC e cofre financeiro):**
  - Tokens Cesium ion e OpenRouteService salvos exclusivamente em `api-keys.local.json` e `Assets/StreamingAssets/api-keys.local.json` (ambos ignorados no `.gitignore`).
  - Atualizado endpoint da OpenRouteService para a URL vigente da HeiGIT (`https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`) após validação ao vivo (410 na URL legada), com fallback automático para OSRM.
  - Instalado `com.cesium.unity` `1.27.0` via Scoped Registry. Desabilitado `m_EnterPlayModeOptions` (Reload Domain) no `EditorSettings.asset` para compatibilidade total do plugin C++ `Reinterop` do Cesium em Play Mode, e criado `EditorPlayModePump` em runtime para a ponte MCP responder em milissegundos durante Play Mode.
  - Criado `CesiumIonServer` em memória no `CesiumWorldController` (zero credenciais no `.unity`), configurado `CesiumWorldTerrain` (1) + `Bing Maps Aerial` (2) + `CesiumOSMBuildings` (96188) com shader `CityBuildingProceduralURP` e `forbidHoles=true` / `enableFrustumCulling=false` eliminando frestas em giros 360° e troca Retrato/Paisagem.
  - Implementados `GameSaveStore`, `FinanceVaultService`, `SaoPauloCitiesCatalog` (14 cidades), `OpenRouteServiceClient`, `TravelClockService` (UTC offline-safe), `AerialMapCameraController`, `AtmosphereAndTimeController` e `FreedomHomeHUD` (Safe Area retrato/paisagem).
  - Cena `Assets/Scenes/MainWorld.unity` validada ao vivo em Play Mode na Av. Paulista com 0 erros, 0 warnings e capturas 19.5:9 aprovadas (`phase1_saopaulo_landscape_s25plus.png` e `phase1_saopaulo_portrait_s25plus.png`).
- **Pivô arquitetural — Hi-Bit Pixel Art Isométrico (Fase -1 concluída):**
  - Decisão do produto: abandonar Unity 3D + Cesium + ponte MCP para eliminar peso/complexidade/custos potenciais e atingir visual autoral de alta definição estilo *Unpacking* + *TinyRJ* com custo R$ 0, abertura < 2s e baixíssimo consumo de bateria no Galaxy S25 Plus.
  - Desinstalação completa do Unity 6.7.1f1 Editor, Unity Hub MSIX, caches de usuário/sistema, `unity-project/`, `mcp-unity-server/` e registro MCP morto em `mcp_config.json`. Espaço em disco C: subiu de 196,5 GB para 221,2 GB livres (**24,7 GB liberados**).
  - Preservado `api-keys.local.json` com a chave da OpenRouteService e mantido o `.glb` da Ducato 2015 em `assets-source/` apenas como referência visual do layout interno.
  - Validado ambiente enxuto Android já instalado: OpenJDK 21 (`C:\dev\jdk\jdk-21.0.12.1+1`) e Android SDK CLI (`C:\dev\android-sdk` com `android-35`, `build-tools 35/36` e `adb`).
  - Criada nova estrutura limpa: `docs/GDD.md` atualizado, `asset-pipeline/` (paleta mestra travada de 56 cores + validador de sprites PNG contra `#000000`/paleta/grade 2:1) e `app/` (React 19 + TypeScript + Vite + Tailwind + PixiJS v8 + Zustand + Capacitor Android).
- **Fase 0 concluída (Prova visual da cabine hi-bit — São Sebastião ↔ Ilhabela):**
  - Construído `asset-pipeline/bake-phase0-sprites.mjs` gerando 15 sprites PNG em pixel buffer RGBA puro travados na paleta mestra (59 cores, zero `#000000`, `issues=0` no `validate-sprites.mjs`): cabine completa em corte 2:1, vista panorâmica de São Sebastião ↔ Ilhabela em 3 climas, caixa de papelão fechada/aberta, Cafeteira Moka (`26×28`), Caneca artesanal (`24×24`), Caderno de passaporte (`32×26`), sombras `multiply` e overlays de iluminação Bayer 4×4 (`cabin_sunbeam`, `cabin_led_glow`, `cabin_storm_refuge`).
  - Construídos `foleyAudio.ts` (Web Audio API com sons por material), `cabinConfig.ts` (slots 2:1 e 10 selos de São Sebastião ↔ Ilhabela), `CabinStage.tsx` (PixiJS v8 `nearest`, escala inteira física sem mixels, vapor na Moka, chuva animada na janela) e `App.tsx` (controles para 1 mão, seletor de clima e modal de passaporte).
  - Na autoinspeção visual das primeiras capturas, refinamos: (1) eliminação da costura retangular do `shadeOverlay` usando tela cheia, (2) substituição da elipse vetorial da tempestade por overlay 100% pixel art *dithered*, (3) ajuste proporcional dos 3 itens e reforço do feixe de pôr do sol, e (4) compactação do rodapé em 1 linha.
  - Capturas 19.5:9 finais validadas com 0 erros TypeScript e 0 erros de console: `phase0_hibit_sunset_boxed.png`, `phase0_hibit_night_unpacked.png` e `phase0_hibit_storm_unpacked.png`. Pausado aguardando aprovação visual do usuário.
- **Publicação no GitHub (`gcgoulart/FreedomHome`):**
  - Criados `README.md` e `SETUP_NOVO_PC.md` listando todas as dependências, requisitos de ambiente, regras de arte hi-bit, regras de negócio e passos para continuar em outro computador.
  - Histórico Git auditado para zero vazamento de credenciais e enviado para `https://github.com/gcgoulart/FreedomHome`.

## 2026-12-28 — Fase 0.5 concluída (Polimento visual da cabine motorhome)
- **Retomada em novo ambiente:** repositório clonado, dependências instaladas (`npm install`) e build validado.
- **Identidade de motorhome real (`292×204` px):**
  - Planta isométrica alongada de quadrado para retângulo de campervan (`U = 90`, `V = 38`, área de vivência ~1.8:1 e total ~2.37:1).
  - Adicionada espessura externa da lataria em chapa creme/off-white com friso terracota, contorno sutil de caixas de roda e teto superior arredondado.
  - Incluída zona da cabine do motorista com 2 bancos dianteiros giratórios voltados para a sala, painel com velocímetro/multimídia, volante bem legível, recorte arquitetônico do para-brisa e frente/faróis da Ducato.
  - Geladeira doméstica substituída por frigobar compacto embutido sob a bancada da cozinha com grade de ventilação e ímãs de viagem.
- **Limpeza estilo *Unpacking* e contornos *sel-out*:**
  - Removido completamente o ruído pontilhado (`hash2`) de piso, bancada, mesa, prateleira, paredes, caixa e passaporte; piso e bancada redesenhados em tábuas contínuas com juntas sutis e *top-edge highlights*.
  - Contornos quase pretos eliminados em favor de *sel-out* por material (1–2 tons mais escuros), chanfros shaker e puxadores nos armários, cobertor terracota orgânico, travesseiros arredondados, suportes visíveis na prateleira e passaporte afinado (`22×16` px, menor e mais fino que a caneca).
- **Iluminação real em camadas do PixiJS e enquadramento mobile:**
  - Removidos os 3 PNGs antigos de iluminação com dithering ruidoso (`cabin_led_glow`, `cabin_sunbeam`, `cabin_storm_refuge`).
  - Implementado lightmap noturno/tempestade contínuo em `multiply` com recortes suaves de luz quente (zero emenda nas bordas), halos suaves das lâmpadas LED em `add` de baixa opacidade sobre fio escuro fino, feixe dourado translúcido no pôr do sol e chama azul limpa sob a Moka no fogão com vapor.
  - Enquadramento ampliado para ~80% da área útil em 19.5:9 (escala inteira 4× em `1950×900` e 3× em `900×1950`) com pinça/zoom (1.0×–2.2×) e arraste suave.
- **Validação visual:** 12 sprites validados com `issues=0`, build TypeScript/Vite limpo, 0 erros de console e 3 novos screenshots 19.5:9 capturados e inspecionados. Pausado aguardando aprovação do usuário antes da Fase 1.

## 2026-12-28 — Fase 1 concluída (Mapa isométrico real OSM, relógio UTC, Cofre 1:1 e primeiro APK Android)
- **Aprovação da Fase 0.5 e entrevista grill-me:** Fase 0.5 enviada ao GitHub (`a39a222`) e parâmetros da Fase 1 alinhados (estado inicial realista `R$ 0,00` + tanque 80% + mecânica 95%, recorte completo Juquehy/Maresias ↔ Ilhabela, saque da reserva no Cofre ativando Tempestade, Castelhanos bloqueado com toggle dev e compilação real do `.apk`).
- **Ajustes herdados da Fase 0.5:** sombra de contato isométrica nítida em `multiply` diretamente sob a caixa de papelão (`shadow_box.png`), responsividade 19.5:9 retrato/paisagem mantida e spritesheet modular de 8 direções (`assets/vehicles/motorhome-sheet.png` + `.json` + `vehicleSheet.ts`) pronto para futuro bake `.glb` da Fiat Ducato.
- **Snapshot real OpenStreetMap (`asset-pipeline/fetch-region0.mjs`):** consulta real à Overpass API (com fallback de espelhos e simplificação Douglas-Peucker) salvando `app/src/data/region0-osm.json` (~310 KB) com costas fechadas da Ilhabela e continente (corrigindo fechamento do canal durante autoinspeção visual), 31 praias, 43 parques, 1.285 ruas/estradas (27 trechos `offroad: true` em Castelhanos), 820 prédios urbanos e rota da balsa.
- **Mapa isométrico hi-bit (`MapStage.tsx`):** renderização PixiJS v8 2:1 na paleta travada de 59 cores (`16/16` sprites com `issues=0`), água animada com balsa em pixel art, Mata Atlântica em clusters de árvores, estrada de terra de Castelhanos com cadeado visual, prédios extrudados com janelas quentes à noite, 10 marcadores interativos de `passport-region0.json`, zoom/pan fluido, centralizar van e sincronia de atmosfera com a cabine.
- **Motor UTC e Cofre 1:1 BRL:** rotas reais via OSRM gratuito com fallback A* offline sobre o grafo local, divisão automática de balsa (`R$ 30,00`, mecânica ≥ 70%), bloqueio educativo de Castelhanos (Kit Off-road + mecânica ≥ 90%), persistência por `startTimeUtc` (`travelClock.ts`), atalhos dev (`+15m`, concluir viagem, Kit Off-road), Cofre offline-first (`VaultDrawer.tsx`, `useGameStore.ts`) com aportes, rendimentos + barra Caixa Surpresa, saque da reserva, abastecimento/revisão, histórico e backup JSON Export/Import.
- **Primeiro `.apk` Android:** instalados OpenJDK 21 portátil (`C:\dev\jdk`) e Android CLI Tools enxuto (`C:\dev\android-sdk` com `platform-tools`, `build-tools;35.0.0`, `platforms;android-35`), configurado modo imersivo edge-to-edge em `MainActivity.java`, executado `npx cap sync android` e compilado `app-debug.apk`. Pausado aguardando validação dos 4 screenshots 19.5:9.

## 2026-12-28 — Validação cirúrgica com pintura nativa (estilo TinyRJ / `isometric-nyc`)
- **Diagnósticos obrigatórios:**
  - Confirmado suporte nativo `img2img` via `image-generator` (`ImagePaths`) preservando geometria espacial pixel-a-pixel.
  - Verificada ausência de malha fotogramétrica 3D do Google em São Sebastião e Ilhabela → acionado **Plano B automático** (Esri World Imagery `z=18` + relevo real AWS Terrarium DEM `z=14` com filtro mediano + 64 prédios 3D reais do OSM).
- **Capturador ortográfico enxuto (`asset-pipeline/iso-pilot/`):** câmera ortográfica Three.js travada (`heading: 0`, 45°, `30 cm/px`, `1024×1024` px/bloco) gerando `raw_0_0.png`, `raw_1_0.png`, `height_0_0.png`, `height_1_0.png` e `pilot-manifest.json` sobre Centro Histórico / Rua da Praia (`Tile A`) e Orla / Píer da Balsa (`Tile B`).
- **Pintura nativa + costura de emenda + WebP (`seam-and-export.mjs`):** pintados `Tile A` (âncora de estilo *TinyRJ* + *Unpacking*), `Tile B` (consistência guiada por `Tile A`) e faixa central com máscara vermelha + feather cossenoidal de `128 px` + receita reproduzível de cor em `sharp` exportando pirâmide `.webp` (`1024` + `512`).
- **Encaixe no PixiJS v8:** mar repetível em código (`water_tile.png`), remoção visual do OSM antigo sobre o par piloto mantendo o grafo invisível de rotas, Fake 3D via `heightmap` (sombra projetada + camada de oclusão de telhados), toggle Tilt-shift, vida sutil (carros, barcos e balsa), filtro atmosférico `Pôr do sol`/`Noite`/`Tempestade` sobre os blocos pintados e *clamp* de rótulos sem cortes. Pausado aguardando aprovação das 4 imagens de validação.
- **Revisão rigorosa v2 do piloto (correção de estilo, volume 35.26° e 4 provas visuais):**
  - Gerado `style_anchor.png` em verdadeira hi-bit pixel art (paleta quente `palette.json`, duas fachadas por prédio, pistas limpas sem carros e zero aspecto fotográfico).
  - Elevação da câmera ortográfica ajustada para `35.264°` (isométrico verdadeiro), enquadramento deslocado para abranger **Centro Histórico (casarões + praça) + Orla/Rua da Praia + Píer da Balsa + Canal azul**, com **79 prédios reais do OSM extrudados + sombras direcionais `PCFSoftShadowMap`**.
  - Repintados `Tile A v2` e `Tile B v2` guiados por `style_anchor.png` (pistas limpas sem carros estáticos, 100% pixel art sem restos fotográficos e paleta quente harmonizada com a cabine), aplicada costura de emenda com equalização de exposição + feather `128 px` e receita quente reproduzível em `sharp`.
  - Entregues todas as 4 provas visuais diretamente visíveis (tríptico `style_anchor + raw_A + painted_A`, zoom 200% na emenda, app 19.5:9 em Pôr do sol e Noite) com 0 erros de console. Pausado para revisão rigorosa do usuário.

## 2026-12-28 — Revisão v2.1 do Piloto Nativo (Emenda invisível, Noite viva e Píer da Balsa limpo)
- **Costura contínua sem linha vertical (`asset-pipeline/iso-pilot/seam-and-export.mjs`):**
  - Pré-equalização global de exposição/cor entre `Tile A` e `Tile B` antes de montar a máscara vermelha (`mosaic_pre_seam.png`).
  - Repintura nativa (`image-generator`) de uma faixa central livre generosa (`320 px`, `x=352..672`), unificando o córrego azul, a curva da Rua da Praia, o pátio de areia, a avenida da orla sem carros e os galpões listrados.
  - Composição sobre o mosaico inteiro `2048×1024` com *feather* cossenoidal simétrico de `128 px` apenas nas bordas externas da faixa (alpha `1.0` contínuo atravessando `x = 50%`), *color grading* quente único em todo o mosaico e fatiamento final `.webp` sem filtros isolados por tile.
- **Modo `Noite` vivo e sprites integrados (`bake-emissive-masks.mjs` + `MapStage.tsx`):**
  - Criado `asset-pipeline/iso-pilot/bake-emissive-masks.mjs` gerando máscaras emissivas `1024×1024` alinhadas (`emissive_0_0.webp` e `emissive_1_0.webp`, renderizadas em `blendMode: 'add'`): **420 janelas coloniais** pixel-exatas no Centro Histórico, postes ao longo da Av. Dr. Altino Arantes e avenida da orla, coreto, quadras esportivas, balizas do heliponto, docas e iluminação marítima completa no Terminal e Píer da Balsa.
  - Integrados `vanSprite`, `ferrySprite`, carros ambientes e veleiros à hierarquia de cor da atmosfera (eliminando o efeito de adesivo branco à noite), adicionando faróis cônicos quentes e lanternas traseiras no motorhome e luzes de navegação sutis nos barcos.
- **Resolução do conflito visual da balsa no píer (`MapStage.tsx`):**
  - Sprite dinâmico da balsa restrito a travessias ativas em águas abertas (ocultando a van embarcada) e oculto fora de travessia, preservando as 4 balsas pintadas do Píer da Balsa sem sobreposição.
- **Verificação (`1950×900`, 0 erros TS/console, `17/17` sprites `issues=0`):** capturadas as 3 provas finais (`screenshots/pilot_seam_zoom.png`, `screenshots/pilot_app_night.png` e `screenshots/pilot_pier_sunset.png`). Pausado aguardando aprovação do usuário para escalar para São Sebastião e Ilhabela.

## 2026-12-31 — Evolução v2.2 concluída (Escala Macro 13,5 cm/px, Atlas Regional e Zoom Semântico)
- **Bíblia visual única (`docs/GDD.md`):** formalizado `asset-pipeline/iso-pilot/out/style_anchor.png` como referência artística única para o mapa macro, atlas regional, futura reforma da Cabine/Ducato `.glb`, itens desembaláveis e selos.
- **Par Macro em `13,5 cm/px` (`capture-hub-macro.mjs` + `hub-seam-and-export.mjs` + `bake-hub-emissive.mjs`):**
  - Capturados 2 blocos vizinhos em escala macro (~138 m/bloco, `59` prédios reais do OSM extrudados em 35.264° com sombras direcionais) cobrindo Centro Histórico de São Sebastião + Av. Dr. Altino Arantes + calçadão português da orla.
  - Pintura nativa via `image-generator` guiada por `style_anchor.png` (telhas individuais, caixas d'água, sacadas, calçadão em ondas portuguesas, ruas 100% livres de carros) + costura v2.1 (pré-equalização, faixa livre `320 px`, *feather* `128 px` no mosaico inteiro antes do corte `.webp`) + máscaras emissivas noturnas com **267 janelas coloniais** e postes antigos.
- **Atlas Regional ilustrado (`capture-atlas.mjs` + `export-atlas.mjs`):**
  - Captura ortográfica ampla (`1920×1080`, relevo DEM real `Pico do Baepi` / `Serra do Mar`) pintada nativamente na paleta de `style_anchor.png` e exportada como `atlas_region0.webp` (`306,5 KB`) com máscara alfa recortando o canal/oceano para manter o mar animado em código (`water_tile.png` + profundidade costeira).
- **Zoom Semântico em 3 níveis (`pilotProjection.ts`, `heightmapSampler.ts`, `MapStage.tsx`, `App.tsx`):**
  - *Crossfade* suave na mesma matriz `(lat, lng)` entre `Atlas Regional` ↔ `Distrito v2.1 (34 cm/px)` ↔ `Polo Macro (13,5 cm/px)` com `heightmap` Fake 3D e emissivos sincronizados, limite suave de zoom máximo em áreas sem polo macro e de-colisão vertical de marcadores.
- **Provas visuais v2.2 (`1950×900`, 0 erros TS/console, `17/17` sprites `issues=0`):** `v22_style_anchor_vs_hub_A.png`, `v22_hub_seam_zoom.png`, `v22_atlas_overview.png`, `v22_hub_sunset.png` e `v22_hub_night.png`. Pausado aguardando aprovação do usuário.

## 2026-12-31 — Expansão v2.3 (Polos de Ilhabela, 3 Polimentos, Lazy Loading de GPU e APK 9,35 MB)
- **3 Polimentos na base v2.2:**
  - Oceano procedural orgânico em `MapStage.tsx` (165 ondinhas com *jitter* quasialeatório, variação de largura/opacidade e fases independentes — zero grade regular).
  - Textura sutil de arenito/calçamento e anel central na praça de eventos do Polo 1 (`bake-island-hubs-and-polish.mjs`) preservando intacta a emenda aprovada.
  - HUD mobile enxuto em `App.tsx` mantendo visíveis apenas Cofre, clima, `Centralizar van`, engrenagem discreta `⚙️` (recolhendo saltos de polo, Tilt-shift e atalhos Dev) e abas inferiores.
- **Expansão de polos macro (`13,5 cm/px`, `capture-hub.mjs` + `generic-hub-seam.mjs` + `bake-island-hubs-and-polish.mjs`):**
  - **Polo 2 — Vila de Ilhabela:** Píer da Vila, calçadão português, casarões coloniais e Praça Coronel Julião + costura contínua 320 px + máscara emissiva noturna (677 janelas coloniais, postes antigos e reflexo do píer na água).
  - **Polo 4 — Baía de Castelhanos:** chegada da estrada de terra off-road emergindo da Mata Atlântica (100% livre de carros), praia curva preservada, riacho, casinhas caiçaras e barcos de pesca + máscara emissiva esparsa/intimista (lanternas, fogueira e luz de fundeio).
  - **Polo 3 — Praia do Curral:** coordenadas alinhadas em `passport-region0.json` e `capture-hub.mjs`, mas pintura pausada por cota temporária `HTTP 429 RESOURCE_EXHAUSTED` da ferramenta nativa `image-generator` (sem aplicar atalhos de filtro).
- **Motor Multi-Polo com *Lazy Loading* & *Culling* de GPU (`pilotProjection.ts`, `heightmapSampler.ts`, `MapStage.tsx`):**
  - `pilot-manifest.json` v4 unifica múltiplos polos (`hubs[]`); texturas `.webp`, `heightmap` e `emissive` são carregadas sob demanda ao aproximar sobre um polo e descarregadas da GPU (`Assets.unload` + `dispose`) ao voltar para o Atlas Regional.
- **Build & APK Android:** `npm run build` (0 erros TS), `npx cap sync android`, `gradlew assembleDebug` → `app-debug.apk` (**`9,35 MB`**, sendo **`5,00 MB`** de tiles da Região 0), `0` erros no console em `1950×900` e `17/17` sprites `issues=0`. Capturadas `v23_vila_sunset.png`, `v23_vila_night.png`, `v23_castelhanos_sunset.png`, `v23_castelhanos_night.png`, `v23_atlas_polished.png` e `v23_vila-ib_seam_zoom.png`.


## 2027-01-02 — Fase 2 concluída (Clima real Open-Meteo, rotinas na cabine, bomba tátil e Dia de tempestade)
- **Fluxo de desenvolvimento browser-only:** `app/package.json` configurado com `vite --host --port 5173` para validação imediata no PC e no Galaxy S25 Plus via Wi-Fi (sem executar `cap sync` / Gradle / `.apk` durante as fases de desenvolvimento).
- **Clima real Open-Meteo & Energia Solar (`weatherService.ts`, `useGameStore.ts`, `CabinStage.tsx`, `MapStage.tsx`):**
  - Integração gratuita Open-Meteo na coordenada real do motorhome em São Sebastião ↔ Ilhabela com cache local de 20 min e fallback offline ameno.
  - Modo **`Ao vivo`** (padrão) ao lado dos presets `Pôr do sol`, `Noite` e `Tempestade`, sincronizando céu, gotas de chuva na janela/mapa e luzes noturnas emissivas.
  - Indicadores de **Bateria (%)** e **Água (%)** com recarga solar diurna proporcional à nebulosidade e dreno suave à noite/chuva, conectando-se a paradas em Camping (`R$ 85,00`).
- **3 Rotinas táteis para 1 mão + Foley Web Audio (`foleyAudio.ts`, `KitchenRitualSheet.tsx`, `FuelPumpModal.tsx`):**
  - **Ritual do café na Moka (~5s):** chama azul no fogão, vapor pixel art, áudio suave de fervura/servir e buff **"Conforto +"** com vapor na caneca.
  - **Despensa e cozinha econômica:** porções de mantimentos, Energia/Bem-estar, compras de mercado (`R$ 45,00` = 3 pratos = `R$ 15,00/prato`) vs Comer fora (`R$ 70,00`) evidenciando economia de `R$ 55,00/prato`, e 3 receitas rápidas com som de frigideira.
  - **Bomba de diesel tátil:** segurar para abastecer em tempo real (`R$ 0,75/km`, litros, autonomia, som contínuo de bomba) com suporte a qualquer valor parcial e atalhos de microaporte (`+R$ 15`, `+R$ 20`, `+R$ 50`).
- **Evento acolhedor de saque da reserva ("Dia de tempestade") (`StormShelterCard.tsx`, `VaultDrawer.tsx`):**
  - Opção **"Usar reserva (imprevisto)"** no Cofre 1:1 com nota privada opcional e **zero punição** (0% dano mecânico, itens e selos intactos, pausa segura de viagem ativa sem perda de progresso).
  - Ativa iluminação azul-tempestade, chuva animada na janela, som de chuva suave na lataria, luzes quentes internas e cartão calmo de abrigo com botão para encerrar e retomar o clima normal.
- **Verificação (`1950×900`, 0 erros TS/console, `17/17` sprites `issues=0`):** capturadas `phase2_cabin_live_weather.png`, `phase2_kitchen_ritual.png`, `phase2_fuel_pump.png` e `phase2_storm_shelter.png` com servidor Vite `--host` ativo na rede local.
