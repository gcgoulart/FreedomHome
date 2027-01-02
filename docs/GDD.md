# FreedomHome — Documento de Design e Engenharia (Pivô Hi-Bit Isométrico)

## Configurações iniciais fechadas
- **Nome do projeto:** FreedomHome
- **Estado inicial desbloqueado (Estado Zero):** São Paulo — região inicial **São Sebastião ↔ Ilhabela** (com expansão livre pelo estado)
- **Pasta raiz do projeto:** `C:\Users\Guilherme\Documents\AI Worklab\Initiatives\FreedomHome`
- **Dispositivo alvo principal:** Samsung Galaxy S25 Plus (Android, tela 19.5:9, 60-120 FPS, orientação responsiva retrato e paisagem)
- **Custo operacional mensal:** R$ 0,00 (100% baseado em APIs abertas e gratuitas)
- **Referência do veículo real:** Fiat Ducato 2015 do jogador (layout com forro ripado em freijó claro, LEDs quentes 3000K, 2 placas solares de 500W, climatizador, banheiro com box, cozinha com bancada e geladeira com coleção de ímãs)

---

## 1. Visão do produto e psicologia financeira

FreedomHome é um **cozy game mobile isométrico em hi-bit pixel art** que conecta diretamente os investimentos da vida real do jogador ao conforto, evolução e jornada na estrada.

### Objetivos reais por trás do jogo
1. Construir a **reserva de emergência** real.
2. Guardar dinheiro para construir um **motorhome real** e conquistar a liberdade de viajar e morar em qualquer lugar.

### Psicologia comportamental ("máquina de fichas de fliperama invertida")
Em vez de gastar dinheiro real para se divertir, o jogador investe para si mesmo na vida real, registra o valor localmente no app (100% privado e offline-first, com exportação/importação de backup JSON e futura sincronização no Google Drive) e converte na escala **1 real = 1 moeda**:
- **Aportes na reserva de emergência -> Fichas de Oficina (Fundo de oficina e segurança):** custeiam manutenção preventiva (óleo, pneus, freios, bateria, revisões) e liberam serras e destinos distantes.
  - **Regra anti-punição ("Dia de tempestade"):** ao sacar dinheiro da reserva na vida real, as Fichas de Oficina acompanham a redução proporcional, mas o jogo **nunca** quebra a van nem destrói progresso. Em vez disso, aciona o evento acolhedor *"Dia de tempestade"*: o clima fora da van vira temporal azul-acinzentado, a van estaciona em abrigo seguro, as luzinhas internas quentes acendem e a reserva protege todos os equipamentos.
- **Aportes no fundo do motorhome -> Moedas de Estrada:** custeiam combustível, pedágios, campings pagos, ingredientes em mercados/padarias reais no mapa, upgrades funcionais e objetos/móveis para a van.
  - Quando as Moedas de Estrada zeram antes do próximo depósito real, a van fica estacionada aguardando o próximo aporte, mantendo o modo foco, música lo-fi, janela viva e álbum totalmente liberados.
- **Bônus de rendimentos (juros compostos):** registrar rendimentos reais aciona celebrações especiais, bônus de autonomia e lembranças raras.
- **Ritual de abrir caixas (inspirado em Unpacking):** ao comprar um móvel, utensílio ou lembrança, o item chega em uma **caixa de papelão fechada** no piso da van. O jogador toca na caixa para desembalar o objeto e encaixá-lo manualmente nas prateleiras, bancadas, mesa ou paredes da van.
- **Loop viciante saudável:** microaportes diários (R$ 10 a R$ 60 economizados de um delivery) já compram itens ou trechos imediatos; recompensas variáveis leves na estrada; efeito Zeigarnik via coleção de **ímãs de geladeira / selos ilustrados** (colados na geladeira da van e catalogados no passaporte); marcos visuais a cada 5% das metas reais e desbloqueio de novos estados combinando marco financeiro + coleção do estado atual.

---

## 2. Direção de arte rigorosa em alta definição (Hi-Bit Pixel Art)

**Bíblia visual única do projeto (`style_anchor.png`):**
- O arquivo `asset-pipeline/iso-pilot/out/style_anchor.png` fica oficialmente travado como a **referência visual única e obrigatória** de todo o FreedomHome — governando **100% das superfícies artísticas do jogo**:
  1. **Mapa Macro de Polos (`zoom_level: "hub"`, `12–15 cm/px`):** casarões coloniais, telhas individuais terracota, caixas d'água, sacadas, calçadão português, postes antigos, pistas limpas sem carros estáticos e sombras de fim de tarde.
  2. **Atlas Regional (`zoom_level: "atlas"`):** visão panorâmica ilustrada de relevo, serras, Mata Atlântica, praias e vilas na mesma paleta quente e traço artesanal, com transição suave (*crossfade*) para os polos macro no Zoom Semântico e mar animado em código.
  3. **Reforma futura da Cabine e bake da Fiat Ducato `.glb`:** materiais de madeira freijó, lataria creme/terracota, mobiliário e sprites de 8 direções alinhados à mesma densidade hi-bit e temperatura cromática.
  4. **Itens desembaláveis e selos/ímãs do passaporte:** alta definição tátil com contornos seletivos (*sel-out*), zero preto puro (`#000000`) e iluminação coerente.

**Requisito crítico de qualidade gráfica:** o visual segue o padrão **hi-bit pixel art** de **Unpacking** (alta densidade de detalhe, limpo, acolhedor e sofisticado) combinado à leitura geográfica isométrica de **TinyRJ**.
**Expressamente proibido:** pixel art de baixa resolução, blocada, amadora, estilo 16x16 retrô pobre, aparência de satélite retocado/borrado ou filtros de quantização sobre 3D bruto.

### Regras técnicas obrigatórias de arte e renderização
1. **Alta densidade de pixels (Hi-Bit):**
   - Resolução lógica base para o diorama da cabine: **480x270** (paisagem) / **270x480** (retrato) com escala inteira limpa no display do Galaxy S25 Plus.
   - Objetos pequenos (caneca de cerâmica, cafeteira italiana moka, planta em vaso, caderno de passaporte): **24x24 até 48x48 pixels** com reflexo metálico, vapor, dobras, veios de madeira e capas detalhadas.
   - Móveis e estruturas (fogão, cama, bancada, armários, geladeira, Ducato): **64x64 até 160x160+ pixels** com microdetalhes arquitetônicos.
2. **Projeção isométrica unificada (2:1):** tanto o corte da cabine interna quanto o mapa real externo compartilham exatamente a projeção isométrica 2:1 (2 pixels horizontais para cada 1 pixel vertical).
3. **Zero "mixels" (grade única de pixel):** todos os sprites, móveis, itens desembalados, veículos e elementos do mapa compartilham exatamente o mesmo tamanho de pixel na tela. Nunca misturar escalas diferentes nem vetores suaves borrados sobre pixel art.
4. **Contornos seletivos (sel-out) e hue shifting:**
   - **Proibido contorno preto puro (`#000000`)**. Usar contornos coloridos num tom mais escuro da própria superfície.
   - Aplicar *hue shifting* na paleta: luzes puxam para tons quentes (creme/âmbar), sombras puxam para tons frios e profundos (azul-ardósia/roxo suave).
   - **Paleta mestra travada** (~56 cores quentes e harmoniosas: madeira freijó, creme, terracota, verde-musgo, azul crepúsculo e âmbar de luzes internas).
5. **Renderização cristalina no PixiJS v8:** `scaleMode: 'nearest'`, `roundPixels: true` e `antialias: false` no palco pixel art para nitidez absoluta na tela AMOLED do S25 Plus.
6. **Iluminação, sombras de contato e foley tátil:**
   - Todo objeto encaixado em uma superfície ganha automaticamente **sombra de contato suave** em camada `multiply`.
   - Iluminação dinâmica de horário/clima (manhã clara, *golden hour*, crepúsculo, noite com luzinhas quentes de LED e chuva escorrendo nas janelas).
   - **Design de som tátil (foley):** sons específicos por material ao encaixar objetos (cerâmica na madeira, papel/livro na prateleira, tecido na cama, metal no fogão, papelão abrindo, ímã/carimbo no passaporte), chuva real na lataria e trilha *lo-fi* relaxante.

### Pipeline de padronização visual (`asset-pipeline/`)
Utilitário local em Node.js que valida e normaliza sprites antes de entrarem no jogo (recorte limpo, transparência, ausência de preto puro `#000000`, conformidade com a paleta mestra, alinhamento de âncora isométrica 2:1 e densidade consistente).

---

## 3. Arquitetura sustentável do mapa e rotina na estrada

O aplicativo tem **custo mensal R$ 0,00**, abre em **menos de 2 segundos**, consome pouca bateria em sessões de foco de 2 horas na mesa e ocupa espaço mínimo no Galaxy S25 Plus.

### Modelo híbrido de mapa em escala real
1. **Camada base gratuita para todo o país (isométrico procedural hi-bit via OpenStreetMap):**
   - Consulta dados vetoriais gratuitos do OpenStreetMap (Overpass API: ruas, rodovias, contornos e alturas reais de prédios, parques, rios, praias e comércios reais) e renderiza tudo em **isométrico hi-bit 2:1 coeso** no PixiJS (zero foto de satélite borrada).
   - Texturas pixel art limpas para asfalto com faixas, telhados, fachadas com janelas que acendem em âmbar à noite, árvores em sprite, água animada e tráfego leve ambiente.
   - Começa com o **Estado Zero (São Paulo)** desbloqueado e nuvens estilizadas cobrindo os demais estados.
2. **Pacotes opcionais de destinos artesanais (estilo TinyRJ em escala controlada):**
   - Módulo opcional em `asset-pipeline/` para gerar sob demanda bolsões turísticos compactos (1,5 km x 1,5 km em ~25 tiles `.webp`, ~4 MB por cidade) que se encaixam perfeitamente sobre o mapa base em destinos favoritos.

### Viagem em tempo real (Relógio UTC)
- Rotas reais via **OpenRouteService** (HeiGIT `https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`) com fallback automático para **OSRM** gratuito.
- Posição calculada por **timestamp UTC** (`departureUtcMs`, polilinha real e duração real): funciona perfeitamente com o app fechado (zero consumo de bateria em segundo plano) e ao vivo na mesa com tela sempre acesa e cronômetro de foco opcional.
- Notificações locais opcionais no Android (ex: tanque na reserva 20% perto de um posto real; se o usuário não abrir, a van estaciona com segurança no posto aguardando).

### Interior da van (corte isométrico estilo Unpacking) e rotina
- **Visão de casa de bonecas em corte isométrico 2:1:** cama, cozinha, bancada, mesa, prateleiras, geladeira com ímãs e janelas visíveis ao mesmo tempo, operável com um único dedo (toque para pegar/girar/encaixar).
- **Janela viva conectada ao clima real (Open-Meteo):** chuva real nas janelas, sol carregando as placas solares mais rápido, paralaxe de bioma em viagem.
- **Atividades e rotina suave:** abastecer em postos reais, comprar ingredientes em mercados/padarias reais e cozinhar no fogão (mais econômico que comer fora), passar café na cafeteira moka, rotina suave de fome e sono sem punições pesadas, abrir o caderno de passaporte na mesa (coleção de ímãs/selos + lista exportável **"Salvar para a vida real"**).

---

## 4. Stack enxuta e dependências

- **Interface e estrutura:** TypeScript + React + Vite + Tailwind CSS.
- **Motor gráfico 2D isométrico:** **PixiJS v8** (WebGL leve, renderização pixel-perfect `nearest`, camadas de iluminação/clima).
- **Empacotamento mobile nativo:** **Capacitor (Android)** gerando `.apk` nativo para o Galaxy S25 Plus (usando apenas OpenJDK 21 + Android CLI Tools, sem Android Studio nem Unity).
- **Estado e persistência offline-first:** Zustand + IndexedDB/localStorage + export/import backup JSON.
- **APIs gratuitas (custo R$ 0):** OpenStreetMap (Overpass API), OpenRouteService / OSRM e Open-Meteo.

---

## 5. Roteiro de execução em fases

Em cada marco visual, abrir o app em servidor local na proporção exata do Galaxy S25 Plus (19.5:9 paisagem e retrato), capturar screenshots e validar o padrão **hi-bit pixel art** antes de avançar:

- **Fase -1 — Limpeza total e nova fundação:** remover Unity 6, Unity Hub, módulos, `unity-project/`, `mcp-unity-server/` e registro MCP obsoleto; validar OpenJDK + Android CLI Tools; criar `app/`, `asset-pipeline/` e `docs/GDD.md`.
- **Fase 0 — Prova visual obrigatória ("Teste da cabine hi-bit"):** cena do corte isométrico 2:1 da Ducato 2015 no PixiJS v8 com paleta mestra travada, madeira freijó detalhada, iluminação quente de pôr do sol, janela animada, caixa de papelão interativa e 3 itens desembaláveis em alta definição (cafeteira moka, caneca de cerâmica e caderno de passaporte) encaixáveis na grade com sombra de contato e som tátil (Web Audio foley). **Pausar para aprovação visual dos pixels.**
- **Fase 1 — Mapa isométrico real, relógio UTC e cofre financeiro:** renderizador isométrico hi-bit sobre dados reais do OpenStreetMap em São Paulo, rotas reais com relógio UTC offline-safe, cofre financeiro (2 carteiras 1:1) e primeiro `.apk` rodando no Galaxy S25 Plus.
- **Fase 2 — Cozinha, clima real e "Dia de tempestade":** conectar Open-Meteo à janela e bateria solar, minigames relaxantes (café, cozinha, posto), rotina suave e evento acolhedor de saque da reserva.
- **Fase 3 — Ímãs de geladeira / selos, comércios reais e lista para a vida real:** busca de POIs reais (postos, padarias, mirantes, campings), coleção de ímãs ilustrados na geladeira e passaporte, e lista exportável "Salvar para a vida real".
- **Fase 4 — Expansão de catálogo, áudio completo e estúdio opcional de destinos:** loja completa de upgrades/itens em caixas, trilha *lo-fi* + rádio da estrada, novos estados fora das nuvens e ferramenta opcional em `asset-pipeline/` para gerar bolsões artesanais estilo TinyRJ.
