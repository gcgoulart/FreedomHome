# FreedomHome — Estado Atual Consolidado

## Identidade do projeto
- **Nome:** FreedomHome
- **Pasta:** `C:\Users\Guilherme\Documents\AI Worklab\Initiatives\FreedomHome`
- **GDD oficial:** `docs/GDD.md`
- **Alvo:** Samsung Galaxy S25 Plus (Android, IL2CPP, ARM64, 19.5:9, Retrato + Paisagem, 60 FPS estáveis)

## Decisões fechadas (verdade atual)
- **Estado Zero:** São Paulo, com escolha da cidade inicial no primeiro acesso.
- **Direção visual aérea:** Estilo *Cities: Skylines 2* (Cesium World Terrain + Cesium OSM Buildings + shader procedural PBR com janelas emissivas à noite + estradas limpas + vegetação/tráfego via GPU Instancing + Height/Distance Fog + ACES Tonemapping + Bloom sutil + Tilt-Shift opcional).
- **Câmera de Drone:** Google Photorealistic 3D Tiles sob demanda com mesmo Volume/Color Grading e névoa.
- **Câmera Interna:** Modelo real da Fiat Ducato 2015 (`assets-source/motorhome_ducato_2015_MTH-DUCATO15.glb`, prefab limpo em `unity-project/Assets/Prefabs/Motorhome_Ducato2015.prefab`) já toda montada, ancorada em `(0, 0, 0)` com `CesiumOriginShift`.
- **Economia:** 1:1 realista; duas carteiras (Moedas de Estrada + Fichas de Oficina); saldo zerado pausa deslocamento mas mantém modo foco/música/janela/álbum; saque na reserva reduz fichas de oficina proporcionalmente e aciona "Dia de tempestade" sem quebrar a van.
- **Colecionismo:** Ímãs de geladeira customizados (ilustrados para destinos marcantes + temáticos para cidades menores) colados na geladeira 3D da van e no álbum. Novos estados liberados por marco financeiro + mínimo de ímãs.
- **Rotina e foco:** Rotina suave de fome/sono + recursos da van (combustível, mecânica, solar, água); modo foco na mesa com tela acesa e cronômetro opcional.
- **Backup:** Offline-first local + sincronização automática no Google Drive.
- **Extras 3D e áudio:** Objetos extras de decoração/cozinha em modelos estilizados simples + músicas/sons gratuitos livres de direitos.

## Ambiente e ponte MCP (Fases -1 e 0 concluídas)
- **Unity:** `6000.7.1f1` LTS + Android SDK/NDK r27c/OpenJDK 17 + `glTFast 6.22.0`, URP Mobile (`Mobile_RPAsset`, `SRPBatcher=True`, `HDR=True`), `ColorSpace=Linear`, Android IL2CPP ARM64, AutoRotation.
- **Ponte MCP (`freedomhome-unity-mcp`):**
  - Servidor Node/TypeScript: `mcp-unity-server/dist/index.js` registrado em `C:\Users\Guilherme\.gemini\config\mcp_config.json`.
  - Plugin C# Editor: `unity-project/Assets/Editor/UnityMCP/` (`UnityMCPBridge.cs` em `http://127.0.0.1:17890`, fila thread-safe na Main Thread via `ConcurrentQueue` + `EditorApplication.update`, 6 ferramentas implementadas).
- **Validação Fase 0 ("Teste do Pôr do Sol"):**
  - Cena `Assets/Scenes/SunsetTest.unity` e Prefab `Assets/Prefabs/Motorhome_Ducato2015.prefab` (rotação alinhada para `+Z`, 4 luzes internas do GLB calibradas e desligadas em visão aérea).
  - Shader `Assets/Shaders/CityBuildingProceduralURP.shader` (fachadas PBR com janelas emissivas âmbar, compatível com SRP Batcher e GPU Instancing).
  - Capturas 19.5:9 validadas visualmente em `screenshots/phase0_sunset_landscape_s25plus.png` (`1950x900`) e `screenshots/phase0_sunset_portrait_s25plus.png` (`900x1950`) com zero erros e zero warnings no console.

## Fase atual
- **Concluídas:** Fase -1 (Provisionamento) e Fase 0 (Ponte MCP + Teste do Pôr do Sol).
- **Próxima:** Fase 1 (Instalar `Cesium for Unity`, configurar tokens em `api-keys.local.json`, visão aérea estilo Cities: Skylines 2 em São Paulo, relógio UTC de viagem real e cofre financeiro com backup).
- **Aguardando do usuário para Fase 1:** tokens de Cesium ion, Google Cloud Map Tiles API e OpenRouteService API.

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Alinhamento de design, direção visual Cities: Skylines 2, Fase -1 e Fase 0 concluídas com ponte MCP e Ducato 2015 validada.
