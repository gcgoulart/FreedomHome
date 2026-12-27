# FreedomHome — Estado Atual Consolidado

## Identidade do projeto
- **Nome:** FreedomHome
- **Pasta:** `C:\Users\Guilherme\Documents\AI Worklab\Initiatives\FreedomHome`
- **GDD oficial:** `docs/GDD.md`
- **Alvo:** Samsung Galaxy S25 Plus (Android, IL2CPP, ARM64, 19.5:9, Retrato + Paisagem, 60 FPS estáveis)

## Decisões fechadas (verdade atual)
- **Estado Zero:** São Paulo, com escolha da cidade inicial no primeiro acesso (14 cidades paulistas catalogadas).
- **Direção visual aérea:** Estilo *Cities: Skylines 2* (`Cesium World Terrain` + `Bing Maps Aerial` + `Cesium OSM Buildings` + `CityBuildingProceduralURP.shader` com janelas emissivas âmbar à noite + ciclo solar + Height/Distance Fog + ACES Tonemapping + Bloom sutil + Tilt-Shift opcional).
- **Câmera de Drone (Fase 3):** Google Photorealistic 3D Tiles sob demanda com mesmo Volume/Color Grading e névoa.
- **Câmera Interna (Fase 2):** Modelo real da Fiat Ducato 2015 (`Assets/Prefabs/Motorhome_Ducato2015.prefab`) ancorado em `(0, 0, 0)` com `CesiumOriginShift`.
- **Economia:** 1:1 realista; duas carteiras (Moedas de Estrada + Fichas de Oficina); saldo zerado pausa deslocamento mas mantém modo foco/música/janela/álbum; saque na reserva reduz fichas de oficina proporcionalmente e aciona "Dia de tempestade" protegendo a van.
- **Colecionismo (Fase 3):** Ímãs de geladeira customizados na geladeira 3D da van e no álbum; novos estados liberados por marco financeiro + mínimo de ímãs.
- **Backup:** Offline-first local (`GameSaveStore`) + interface pronta para sincronização Google Drive.

## Progresso técnico concluído (Fases -1, 0 e 1)
- **Fase -1:** Unity `6000.7.1f1` LTS + Android SDK/NDK r27c/OpenJDK 17 + URP Mobile (`Mobile_RPAsset`, `SRPBatcher=True`, `HDR=True`), `ColorSpace=Linear`, IL2CPP ARM64, AutoRotation.
- **Fase 0:** Ponte MCP `freedomhome-unity-mcp` (6 ferramentas + `EditorPlayModePump` em runtime para Play Mode estável) + importação da Ducato 2015 (`glTFast 6.22.0`) + cena `SunsetTest.unity`.
- **Fase 1 (concluída):**
  - `com.cesium.unity` `1.27.0` instalado e operando com `CesiumIonServer` criado em memória a partir de `api-keys.local.json` (zero segredos serializados na cena ou no Git).
  - Cena principal `Assets/Scenes/MainWorld.unity` em São Paulo (Av. Paulista) com `CesiumWorldTerrain` (`forbidHoles=true`, `enableFrustumCulling=false`) + `Bing Maps Aerial` + `CesiumOSMBuildings` usando `OSMBuildings_CitiesStyle.mat`.
  - `AerialMapCameraController` (pitch 30°–75°, órbita 360°, zoom suave, FOV responsivo retrato/paisagem) + `AtmosphereAndTimeController` (Hora Real / Dia / Pôr do Sol / Noite + Tilt-Shift).
  - `OpenRouteServiceClient` atualizado para `https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson` (com fallback OSRM), `TravelClockService` baseado em timestamp UTC (offline-safe, consumo 9,5 km/L, reserva 20%, desgaste mecânico).
  - `FinanceVaultService` (2 carteiras 1:1, microaportes, rendimentos com bonança, Dia de tempestade, abastecimento e revisão) + `FreedomHomeHUD` responsivo retrato/paisagem com Safe Area.
  - Capturas 19.5:9 validadas em `screenshots/phase1_saopaulo_landscape_s25plus.png` e `screenshots/phase1_saopaulo_portrait_s25plus.png` com 0 erros e 0 warnings.

## Fase atual
- **Concluídas:** Fase -1, Fase 0 e Fase 1.
- **Próxima:** Fase 2 (Cabine 3D interna interativa da Ducato 2015 ancorada em `(0,0,0)`, transição suave Mapa <-> Cabine, janela dinâmica conectada ao clima real via Open-Meteo, cronômetro de foco com tela acesa e áudio ambiente em camadas).

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Alinhamento de design, direção visual Cities: Skylines 2, Fases -1, 0 e 1 concluídas (São Paulo 1:1 ao vivo no Cesium + rotas ORS/HeiGIT + relógio UTC + cofre financeiro).
