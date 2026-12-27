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
