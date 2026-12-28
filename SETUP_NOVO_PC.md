# Guia de Continuação em um Novo Computador — FreedomHome

Este arquivo reúne todas as dependências, requisitos de ambiente, chaves locais, regras inegociáveis de design/engenharia e comandos exatos para clonar o projeto e retomar exatamente de onde paramos.

---

## 1. Estado atual do projeto (onde paramos)

- **Fase -1 (Concluída):** pivô para Hi-Bit Pixel Art Isométrico em **PixiJS v8 + React + Vite + Tailwind + Zustand + Capacitor Android** (Unity removido).
- **Fase 0 (Concluída — aguardando aprovação visual):** prova visual da cabine isométrica 2:1 da Ducato 2015 com 15 sprites validados (`issues=0`), 3 atmosferas (Pôr do sol, Noite com LEDs 3000K, Dia de tempestade com chuva animada), desembalagem estilo *Unpacking* com 1 mão (Cafeteira Moka com vapor no fogão, Caneca artesanal e Caderno de Passaporte com prévia dos 10 selos de **São Sebastião ↔ Ilhabela**), sombras de contato em `multiply` e foley tátil via Web Audio API.
- **Próxima fase (Fase 1):** mapa isométrico hi-bit baseado em dados reais do OpenStreetMap (São Sebastião ↔ Ilhabela), rotas reais com relógio UTC (funcionando com o app fechado), cofre financeiro 1:1 em duas carteiras e primeiro `.apk` Android instalado no Galaxy S25 Plus.

---

## 2. Pré-requisitos e dependências do novo computador

### Obrigatórios para desenvolvimento web e arte (Fases 0 a 4)
1. **Git** (versão 2.40 ou superior)
2. **Node.js LTS** (versão 20 LTS ou 22 LTS ou superior, acompanhado de `npm`)
   - Windows: `winget install --id Git.Git -e` e `winget install --id OpenJS.NodeJS.LTS -e`
   - macOS: `brew install git node`
   - Linux (Ubuntu/Debian): `sudo apt install git nodejs npm`

### Obrigatórios apenas para compilar e enviar `.apk` Android (Capacitor)
> **Não é necessário instalar Android Studio nem Unity.** Basta o conjunto enxuto de linha de comando:

3. **OpenJDK 21 (ou 17)** com variável `JAVA_HOME` configurada e `%JAVA_HOME%\bin` no `PATH`.
   - Windows: `winget install --id Microsoft.OpenJDK.21 -e`
4. **Android Command-Line Tools** (SDK enxuto) com variável `ANDROID_HOME` (e `ANDROID_SDK_ROOT`) apontando para a pasta do SDK (ex.: `C:\dev\android-sdk` ou `~/Android/Sdk`) e estes pacotes instalados via `sdkmanager`:
   - `platform-tools` (inclui `adb` para instalar no Galaxy S25 Plus via USB)
   - `build-tools;35.0.0` (ou `36.0.0`)
   - `platforms;android-35` (Android 15)
   - Adicionar `%ANDROID_HOME%\platform-tools` ao `PATH`.

### Opcional (para capturas automatizadas 19.5:9)
5. **Google Chrome** ou **Microsoft Edge** (para renderizar e validar screenshots headless na proporção exata 19.5:9 do Galaxy S25 Plus).

---

## 3. Dependências NPM do projeto (`app/package.json`)

Todas são instaladas automaticamente com `npm install` dentro de `app/`:

- **Runtime:**
  - `react` (^19.1.0) e `react-dom` (^19.1.0)
  - `pixi.js` (^8.9.2) — renderização WebGL 2D pixel-perfect
  - `zustand` (^5.0.4) — estado global offline-first
  - `@capacitor/core` (^7.2.0) e `@capacitor/android` (^7.2.0)
  - `@capacitor/app` (^7.0.1) — ciclo de vida / segundo plano
  - `@capacitor/local-notifications` (^7.0.1) — alertas locais (ex.: tanque na reserva)
  - `@capacitor/preferences` (^7.0.1) — armazenamento persistente nativo
  - `@capacitor/status-bar` (^7.0.1) — modo imersivo no Galaxy S25 Plus
- **Desenvolvimento e build:**
  - `vite` (^6.3.3), `@vitejs/plugin-react` (^4.4.1)
  - `typescript` (^5.8.3), `@types/react`, `@types/react-dom`
  - `tailwindcss` (^4.1.4), `@tailwindcss/vite` (^4.1.4)
  - `@capacitor/cli` (^7.2.0)
- **Pipeline de sprites (`asset-pipeline/`):**
  - Zero dependências NPM externas (usa apenas módulos nativos do Node.js: `fs`, `path`, `zlib`).

---

## 4. Passo a passo para rodar no novo computador

```bash
# 1. Clonar o repositório
git clone https://github.com/gcgoulart/FreedomHome.git
cd FreedomHome

# 2. (Opcional) Configurar chaves locais privadas (NUNCA commitar este arquivo!)
cp api-keys.example.json api-keys.local.json
# Edite api-keys.local.json e cole sua chave gratuita da OpenRouteService (opcional; há fallback OSRM gratuito sem chave).

# 3. Validar ou regenerar os sprites hi-bit pixel art
cd asset-pipeline
node bake-phase0-sprites.mjs
node validate-sprites.mjs
cd ..

# 4. Instalar dependências do aplicativo e subir em modo desenvolvimento
cd app
npm install
npm run dev
# Acesse http://127.0.0.1:5173/ no navegador

# 5. Build de produção e sincronização com Android (Capacitor)
npm run build
npx cap sync android
```

> **Dica Windows PowerShell:** se a política de execução bloquear `npm.ps1`, use `npm.cmd` e `npx.cmd`.

### Para gerar e instalar o `.apk` de teste no Samsung Galaxy S25 Plus (a partir da Fase 1)
```bash
cd app/android
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
*(Com Depuração USB aceita no Galaxy S25 Plus.)*

---

## 5. APIs externas e custo operacional

**Regra de custo:** custo mensal recorrente obrigatório de **R$ 0,00**.

| Serviço | Uso no jogo | Requer chave? | Observação |
|---|---|---|---|
| **OpenStreetMap (Overpass API)** | Dados vetoriais reais de ruas, prédios, parques, rios e comércios | Não | Gratuito e aberto |
| **OpenRouteService (HeiGIT)** | Rotas reais de carro, distância e duração real | Gratuita (opcional) | Endpoint vigente: `https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson` (a URL antiga `api.openrouteservice.org` foi descontinuada). Salvar em `api-keys.local.json`. |
| **OSRM (público)** | Fallback automático de rotas reais | Não | Gratuito e sem chave |
| **Open-Meteo** | Clima real por latitude/longitude (chuva na janela e geração solar) | Não | Gratuito e sem chave |

**Segurança:** nunca versionar `api-keys.local.json`, arquivos `.env`, `.jks`, `.keystore` ou `keystore.properties` (todos bloqueados no `.gitignore`).

---

## 6. Regras inegociáveis de design, arte e engenharia

### Direção de arte (Hi-Bit Pixel Art — padrão *Unpacking* + *TinyRJ*)
1. **Proibido pixel art de baixa resolução ou blocos chapados.** Todo sprite precisa de microdetalhes reais (veios de madeira, juntas de tábuas, chanfros de luz, *dithering* Bayer 4×4, brilhos metálicos e dobras de tecido).
2. **Projeção isométrica 2:1 unificada** (`dx = 2, dy = 1`) tanto na cabine em corte quanto no mapa externo.
3. **Zero "mixels":** todos os sprites compartilham exatamente a mesma densidade de pixel; o palco PixiJS v8 usa `scaleMode: 'nearest'`, `roundPixels: true`, `antialias: false` e escala inteira em pixels físicos da tela AMOLED.
4. **Zero preto puro (`#000000`):** usar exclusivamente as 59 cores travadas em `asset-pipeline/palette.json` e `app/src/palette/masterPalette.ts`, com contornos seletivos (*sel-out* em `#462A24` / `#262835` / `#1B1926`) e *hue shifting* (luzes quentes creme/âmbar, sombras frias azul-ardósia/roxo suave).
5. **Sombras de contato obrigatórias:** todo item encaixado projeta sombra de contato em camada `multiply`.
6. **Validação automática obrigatória:** rodar `node asset-pipeline/validate-sprites.mjs` sempre que criar ou alterar sprites; deve passar com `issues=0`.
7. **Foley tátil por material:** sons distintos para papelão, metal, cerâmica e papel (Web Audio API).

### Regras do jogo e economia comportamental
1. **Dispositivo e orientação:** Samsung Galaxy S25 Plus (19.5:9, 60–120 FPS), funcionando em **retrato e paisagem** com interação confortável com **uma mão** (tocar para pegar/encaixar/girar, sem depender de arrastar difícil).
2. **Estado Zero e região inicial:** São Paulo, iniciando em **São Sebastião ↔ Ilhabela** (com nuvens estilizadas sobre os demais estados até o desbloqueio por marco financeiro + coleção de selos/ímãs).
3. **Economia 1:1 realista em duas carteiras:**
   - **Fundo do Motorhome → Moedas de Estrada** (combustível, pedágios, campings, mercados/padarias, upgrades e decoração em caixas). Se zerar, a van aguarda o próximo aporte mantendo modo foco, música, janela e passaporte livres.
   - **Reserva de Emergência → Fichas de Oficina** (manutenção preventiva e liberação de serras/estradas exigentes).
4. **Regra anti-punição ("Dia de tempestade"):** saques da reserva reduzem Fichas de Oficina na mesma proporção, mas **nunca** quebram a van nem destroem progresso. Ativam temporal azul-acinzentado na janela e brilho quente interno de abrigo seguro.
5. **Viagem em tempo real por relógio UTC:** 2 horas reais = 2 horas no jogo, calculadas por timestamp UTC (`departureUtcMs`), funcionando com o app fechado sem gastar bateria.
6. **Ritual de desembalar (Unpacking) e colecionismo:** itens comprados chegam em caixas de papelão no piso; destinos visitados rendem **ímãs de geladeira / selos ilustrados** e podem ser salvos na lista exportável **"Salvar para a vida real"**.
7. **Rotina suave e modo foco:** recursos da van (combustível, mecânica, solar, água) + fome/sono suaves sem punição pesada + modo mesa com tela acesa e cronômetro de foco opcional.
8. **Persistência e backup:** dados 100% locais e privados (offline-first) com exportação/importação de backup JSON (e futura sincronização no Google Drive pessoal).

### Regras de trabalho com Git e documentação
- Sempre iniciar a sessão no novo computador com `git pull` antes de editar arquivos.
- Ao concluir cada marco verificado (build limpo + screenshots 19.5:9 inspecionados + console sem erros), atualizar `CLAUDE.md` e `HISTORICO.md` e enviar tudo em `git add -A`, `git commit` e `git push`.
- Manter `CLAUDE.md` enxuto (< 400 linhas, apenas o que é verdade agora) e `HISTORICO.md` como diário cronológico.
- Nunca incluir atribuição de IA em mensagens de commit ou PRs.
- Nunca commitar credenciais ou chaves privadas.
