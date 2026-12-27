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
- **Câmera Interna:** Modelo real da Fiat Ducato 2015 (`assets-source/motorhome_ducato_2015_MTH-DUCATO15.glb`) já toda montada, ancorada em `(0, 0, 0)` com `CesiumOriginShift`.
- **Economia:** 1:1 realista; duas carteiras (Moedas de Estrada + Fichas de Oficina); saldo zerado pausa deslocamento mas mantém modo foco/música/janela/álbum; saque na reserva reduz fichas de oficina proporcionalmente e aciona "Dia de tempestade" sem quebrar a van.
- **Colecionismo:** Ímãs de geladeira customizados (ilustrados para destinos marcantes + temáticos para cidades menores) colados na geladeira 3D da van e no álbum. Novos estados liberados por marco financeiro + mínimo de ímãs.
- **Rotina e foco:** Rotina suave de fome/sono + recursos da van (combustível, mecânica, solar, água); modo foco na mesa com tela acesa e cronômetro opcional.
- **Backup:** Offline-first local + sincronização automática no Google Drive.
- **Extras 3D e áudio:** Objetos extras de decoração/cozinha em modelos estilizados simples + músicas/sons gratuitos livres de direitos.

## Ambiente provisionado (Fase -1 concluída)
- **Unity Hub:** 4.0.4 + **Unity CLI:** 1.4.0 (`C:\Users\Guilherme\AppData\Local\Unity\bin\unity.exe`)
- **Licença:** Unity Personal ativada (`guilhermecagoulart@gmail.com`)
- **Unity Editor:** `6000.7.1f1` LTS (`C:\Program Files\Unity\Hub\Editor\6000.7.1f1\Editor\Unity.exe`)
- **Módulos Android:** Android Build Support, OpenJDK 17, Android NDK r27c, CMake 3.22.1, Android SDK Build/Platform/Command-Line Tools e Platforms 34/36/37
- **Projeto Unity (`unity-project/`):** URP 17.7.0 (`Mobile_RPAsset`, `SRPBatcher=True`, `HDR=True`), `ColorSpace=Linear`, `ActiveTarget=Android`, `Backend=IL2CPP`, `Arch=ARM64`, orientação responsiva retrato + paisagem, `com.freedomhome.app`.

## Fase atual
- **Concluída:** Fase -1 (Provisionamento automático).
- **Próxima:** Fase 0 (Ponte MCP Node/TypeScript + plugin C# Unity + importação da Ducato 2015 + cena de teste "Pôr do Sol" com URP ACES/Fog e screenshots 19.5:9).

## Índice de rodadas (detalhes em `HISTORICO.md`)
- `2026-12-27` — Alinhamento de design, direção visual Cities: Skylines 2 e conclusão da Fase -1 (Unity 6.7.1f1 LTS + Android URP Mobile).
