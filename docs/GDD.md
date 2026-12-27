# FreedomHome — Documento de Design e Engenharia (GDD)

## Configurações iniciais fechadas
- **Nome do projeto:** FreedomHome
- **Estado inicial desbloqueado (Estado Zero):** São Paulo (o jogador escolhe qualquer cidade paulista no mapa no primeiro acesso)
- **Pasta raiz:** `C:\Users\Guilherme\Documents\AI Worklab\Initiatives\FreedomHome`
- **Dispositivo alvo principal:** Samsung Galaxy S25 Plus (Android, ARM64, tela 19.5:9, 60-120 FPS)
- **Orientação de tela:** Responsiva (suporte completo a retrato e paisagem, adaptando HUD e câmeras ao girar o celular)
- **Modelo 3D base do veículo:** Fiat Ducato 2015 já montada por dentro e por fora (`assets-source/motorhome_ducato_2015_MTH-DUCATO15.glb`, 1,68 MB, 523 peças separadas incluindo forro ripado, LEDs quentes 3000K, climatizador, 2 placas solares de 500W, banheiro com box e sistema elétrico completo)
- **Ativos complementares:** Objetos extras de decoração/cozinha em modelos 3D estilizados leves + trilhas lo-fi e efeitos sonoros gratuitos livres de direitos autorais
- **Backup de dados:** Persistência local offline-first + sincronização automática na conta Google Drive do jogador

---

## 1. Visão do produto e propósito emocional

FreedomHome é um **cozy game mobile em 3D** que conecta diretamente os investimentos da vida real do jogador a uma vida virtual na estrada.

### Os dois objetivos reais por trás do jogo
1. Construir a **reserva de emergência** real.
2. Guardar dinheiro para construir um **motorhome real** e conquistar a liberdade de viajar e morar em qualquer lugar.

### O conceito central ("máquina de fichas de fliperama invertida")
Em vez de gastar dinheiro de verdade para ganhar fichas virtuais, o jogador investe dinheiro de verdade para si mesmo e, como recompensa instantânea, esse valor se converte em saldo para gastar sem culpa dentro do jogo.

### Dupla função do aplicativo
1. **Companheiro aconchegante de rotina e foco:** apoiar o Galaxy S25 Plus na mesa enquanto trabalha ou estuda, deixando a viagem acontecer em tempo real com tela sempre acesa, vista de dentro da Ducato, som suave do motor, trilha *lo-fi*, clima real daquela rodovia e um cronômetro de foco opcional (ex: 25 ou 50 minutos).
2. **Simulador de reconhecimento para a vida real:** mundo em escala 1:1 (mesmas ruas, rodovias, relevo, padarias, postos, mirantes e campings reais), permitindo explorar o Brasil antes de o motorhome físico existir, entender custos reais e salvar lugares favoritos para visitar de verdade no futuro.

---

## 2. Psicologia comportamental e economia financeira

Todo valor guardado na vida real é registrado manualmente no jogo (com dados privados, salvos localmente e copiados automaticamente para o Google Drive pessoal do jogador).

### Escala e sistema de duas carteiras
- **Escala 1:1 realista:** cada R$ 1,00 guardado vira 1 moeda no jogo, com preços realistas para combustível, pedágios, campings, alimentação, utensílios, decoração e melhorias técnicas.
- **Aportes na reserva de emergência -> Fichas de Oficina:** pagam manutenção preventiva e mecânica do veículo (óleo, pneus, freios, bateria, revisões e kit de segurança). Manter a mecânica em dia é requisito para encarar serras íngremes, estradas longas e regiões mais distantes.
- **Aportes no fundo do motorhome -> Moedas de Estrada:** pagam combustível, pedágios, diárias de campings pagos, compras em mercados/padarias reais no mapa, melhorias técnicas invisíveis, utensílios de cozinha e itens estéticos de decoração.
- **Saldo zerado sem frustração:** se as Moedas de Estrada acabarem antes do próximo depósito real, a van permanece estacionada aguardando o próximo aporte, mas o modo foco, as músicas lo-fi, a vista dinâmica da janela, o cronômetro e o álbum de ímãs continuam totalmente livres para uso.
- **Bônus de rendimentos (juros compostos):** registrar rendimentos dos investimentos reais dispara eventos especiais de bonança (bônus de autonomia, visitantes acolhedores ou lembranças raras).

### Cinco pilares comportamentais
1. **Loop diário de microaportes:** pequenas economias diárias (como R$ 10 ou um delivery evitado) geram satisfação imediata (café especial, abastecer um trecho, um utensílio ou item de bancada).
2. **Recompensa variável saudável:** viajar e estacionar gera surpresas leves (encontros acolhedores com outros viajantes virtuais, lembranças raras e cartões-postais).
3. **Colecionismo de ímãs de geladeira (Efeito Zeigarnik):** em vez de limitar o número de cidades por estado, cada destino visitado pode render um **ímã de geladeira customizado**, fixado fisicamente na porta da geladeira 3D dentro da Ducato e catalogado no caderno de bordo:
   - Dezenas de destinos e pontos turísticos marcantes de cada estado possuem **ímãs ilustrados exclusivos** de alta qualidade artística.
   - Qualquer cidade menor ou parada fora da lista principal gera um **ímã temático personalizado** (com nome da cidade, bioma/região e data da visita).
4. **Regra anti-punição ("Dia de tempestade"):** se o jogador sacar dinheiro da reserva de emergência na vida real, as Fichas de Oficina diminuem na mesma proporção para refletir o saldo real, mas o jogo **nunca** quebra a van nem destrói progresso. Em vez disso, dispara o evento acolhedor *"Dia de tempestade"*: o tempo fecha na estrada, a van encosta em abrigo seguro e a reserva cumpre seu papel protegendo o veículo.
5. **Marcos de celebração e novos estados:** o progresso total é dividido em marcos visíveis (ex: a cada 5% e 10% atingidos). Novos estados saem das nuvens no mapa quando o jogador combina um marco da meta financeira real com uma quantidade mínima de ímãs colecionados no estado atual.

---

## 3. Mundo em escala real e viagem em tempo real

### Escala 1:1 e progressão por estado
- O mundo usa dados reais em escala 1:1.
- O jogo começa no **Estado Zero (São Paulo)**, com o jogador escolhendo a cidade inicial no primeiro acesso. Os demais estados ficam cobertos por nuvens atmosféricas até o desbloqueio combinado (meta financeira + ímãs).

### Matemática da viagem em tempo real (Relógio UTC)
- Se dirigir do Ponto A ao Ponto B leva 2 horas na vida real, leva exatamente 2 horas no jogo.
- O deslocamento usa cálculo por timestamp UTC (`hora_partida`, polilinha real da rota e velocidade média real):
  - **Com o app fechado:** o relógio continua correndo. Ao reabrir o app, a posição exata na rodovia, o consumo de combustível, a carga solar e o desgaste são calculados instantaneamente.
  - **Com a tela aberta:** a Ducato percorre a rodovia metro a metro ao vivo.
- **Paradas inteligentes e notificações:** se o tanque atingir 20% durante viagem em segundo plano, o app envia notificação local agendada no horário estimado (*"Tanque na reserva perto de um posto real em X. Abrir para abastecer?"*). Caso o jogador não abra, a van estaciona com segurança no posto aguardando.

### Diário de bordo e lista "Salvar para a vida real"
- Ao estacionar próximo a comércios e atrações reais (padarias, cafeterias, mirantes, praças, campings, postos), o jogo mostra os dados reais do local, entrega o **ímã de geladeira** correspondente e oferece o botão **"Salvar para a vida real"** com anotação pessoal e exportação/abertura no Google Maps.

---

## 4. Experiência dentro da Ducato 2015 e rotina na estrada

A Fiat Ducato 2015 começa já montada por dentro e por fora conforme o modelo 3D real do jogador, servindo como um lar 3D vivo e interativo (toque para girar 360° ou deslizar entre Cabine, Cozinha, Sala/Geladeira e Janela):

- **Abastecimento e oficina tátil:** parar em postos reais permite segurar o dedo para abastecer litros em tempo real, calibrar pneus e fazer revisões preventivas com Fichas de Oficina.
- **Rotina suave de cuidado (combustível, mecânica, solar, água, fome e sono):**
  - Recursos técnicos da van: combustível, integridade mecânica, bateria solar (carregada pelo sol real do GPS) e caixa d'água.
  - Fome e sono seguem uma **rotina suave**: incentivam comprar ingredientes em mercados/padarias reais, cozinhar no fogão da van em minigames relaxantes (muito mais econômico do que comer fora) e estacionar à noite para descansar. Se o jogador esquecer, a van apenas sugere uma pausa aconchegante sem punição pesada ou game over.
- **Geladeira 3D com ímãs e caderno de bordo na mesa:** tocar na geladeira amplia os ímãs conquistados; tocar no caderno na mesa abre o álbum completo, a lista de lugares salvos para a vida real e o painel financeiro.
- **Compras e evolução:** como a estrutura base da Ducato já vem montada, a loja foca em:
  - **Melhorias técnicas invisíveis / funcionais:** maior eficiência das placas solares, autonomia de caixa d'água para *wild camping* gratuito, suspensão/pneus reforçados para estradas de terra reais e isolamento térmico para serras frias.
  - **Utensílios e decoração 3D:** cafeteira italiana, plantinhas, tapetes, cortinas, livros, violão, canecas e acessórios de bancada que aparecem fisicamente em 3D dentro da van.

---

## 5. Situações práticas de referência (validação de experiência)

1. **Aporte e partida:** registrar R$ 50 na reserva e R$ 100 no fundo do motorhome -> enche Fichas de Oficina e Moedas de Estrada -> abastece e calibra pneus num posto real -> traça rota real de 120 km -> apoia o Galaxy S25 Plus na mesa em Câmera Interna (ou Aérea) com cronômetro de foco opcional e chuva real na lataria.
2. **Chegada e descoberta real:** alternar para a Câmera de Drone fotorrealista para girar em volta do centrinho real -> encontrar uma padaria artesanal real -> comprar café e pão -> ganhar o ímã da cidade na geladeira 3D -> salvar a padaria para visitar na vida real.
3. **Rotina aconchegante:** estacionar em um mirante no pôr do sol -> cozinhar no fogão da Ducato -> checar carga solar -> admirar os ímãs na geladeira e escolher o próximo destino em São Paulo.
4. **Conquista na loja:** comprar uma cafeteira italiana e upgrade de suspensão/pneus -> ver a cafeteira fisicamente na bancada e liberar rotas de terra reais rumo a cachoeiras e praias isoladas.
5. **Imprevisto real ("Dia de tempestade"):** registrar saque da reserva de emergência -> saldo de oficina acompanha a redução proporcional -> tempestade na estrada -> Ducato abriga-se com segurança, mantendo o progresso da jornada intacto e sem culpa.

---

## 6. Direção visual, áudio e os três modos de câmera (Estética Cities: Skylines 2)

A direção artística une **realismo limpo, nítido e cinematográfico no estilo de Cities: Skylines 2** na visão aérea, fotorrealismo sob demanda na inspeção de drone e realismo acolhedor na cabine 3D da Ducato. Todas as três câmeras alternam com um toque e funcionam em retrato e paisagem.

### 6.1 Câmera de Mapa / Viagem (Visão Aérea estilo Cities: Skylines 2)
Em vez de estética pastel ou cartunesca, a visão aérea entrega realismo limpo, nítido e cinematográfico com sensação de maquete viva em escala real:

- **Câmera inclinada livre:** ângulo padrão entre **35° e 55°** acompanhando a Ducato, com rotação 360° por toque, inclinação ajustável (**30° a 75°**) e zoom suave (do acompanhamento próximo nas curvas até a visão panorâmica da cidade/região).
- **Mundo real com geometria limpa (sem distorção de fotogrametria de perto):**
  - **Relevo real:** `Cesium World Terrain`.
  - **Edifícios limpos:** `Cesium OSM Buildings` (e dados vetoriais do OpenStreetMap) reconstruindo prédios com quinas nítidas, alturas reais e telhados definidos.
  - **Shader procedural PBR para edifícios (URP):** shader customizado leve que gera texturas limpas de fachada e grades de janelas — refletindo o céu durante o dia e acendendo padrões variados de luzes internas em âmbar quente ao entardecer e à noite via **mapa emissivo procedural** (zero luzes reais extras por prédio).
  - **Estradas e vegetação realistas:** rodovias e ruas reais com asfalto escuro nítido e faixas visíveis; parques, praças e serras do OSM povoados com árvores 3D estilizadas-realistas via **GPU Instancing**.
  - **Vida nas estradas:** sistema leve de tráfego ambiente (veículos simplificados com faróis acesos à noite via GPU Instancing) circulando nas vias reais próximas ao motorhome.
- **Atmosfera, ciclo solar e pós-processamento (URP):**
  - Ciclo dia/noite sincronizado com o horário real (com modo manual opcional de clima/horário durante o modo foco), gerando sombras direcionais longas e nítidas na *golden hour*.
  - **Névoa atmosférica de distância (*Height/Distance Fog*):** suaviza o horizonte distante em tom azulado/dourado conforme a hora do dia, criando profundidade de grande escala e disfarçando o carregamento de tiles distantes.
  - **Volume URP enxuto para mobile:** `ACES Tonemapping`, `Color Adjustments` realista e equilibrado, `Bloom` sutil restrito a faróis, postes e janelas acesas, e opção alternável de `Depth of Field` leve (efeito maquete / *tilt-shift*).

### 6.2 Câmera de Drone (Inspeção Fotorrealista sob demanda)
- Utiliza **Cesium for Unity + Google Photorealistic 3D Tiles** em altitude ideal de fotogrametria ao passar por paisagens marcantes ou estacionar no destino.
- Compartilha o mesmo `Volume` de *Color Grading* e névoa atmosférica da Câmera de Mapa para que a transição visual entre o modo Cities: Skylines 2 e o modo fotorrealista seja suave e coesa.

### 6.3 Câmera Interna (Cabine 3D da Ducato 2015)
- Interior completo da Ducato 2015 sempre **ancorado na origem `(0, 0, 0)`** para evitar tremor de ponto flutuante e garantir sombras, LEDs quentes 3000K e animações perfeitas, enquanto `CesiumOriginShift` desloca o mundo ao redor.
- **Janela dinâmica:** sincronizada com o ciclo solar, bioma e clima real (Open-Meteo) da coordenada GPS atual (pingos de chuva no vidro, pôr do sol dourado, noite estrelada). Quando estacionada, emoldura a paisagem real do destino.

### 6.4 Performance obrigatória no Galaxy S25 Plus
- Meta de **60 FPS estáveis** com controle térmico rigoroso:
  - `SRP Batcher` ativo em todos os shaders customizados.
  - `GPU Instancing` obrigatório para vegetação, postes e tráfego ambiente.
  - LOD agressivo fora do raio principal do motorhome.
  - Zero luzes pontuais em tempo real desnecessárias na visão aérea (priorizando emissão procedural no shader + luz direcional solar principal).

### 6.5 Áudio em camadas
- Motor suave em estrada, clima dinâmico (chuva no teto da van, vento, pássaros), trilha *lo-fi* gratuita livre de direitos e efeitos táteis (café passando, ímã grudando na geladeira, bomba de combustível, folhear caderno).

---

## 7. Arquitetura técnica, dependências e ponte de controle MCP

### Stack do jogo
- **Motor:** Unity 6 (LTS) + URP Mobile (Android, IL2CPP, ARM64).
- **Mundo 3D em escala real:** `Cesium for Unity` (Scoped Registry) com `Cesium World Terrain` + `Cesium OSM Buildings` (Câmera de Mapa) e `Google Photorealistic 3D Tiles` (Câmera de Drone).
- **Rotas reais:** OpenRouteService API (com fallback/suporte OSRM) para polilinhas reais, distância e duração.
- **Comércios e POIs reais:** OpenStreetMap (Overpass API, gratuito e sem chave) + adaptador opcional Google Places API.
- **Clima em tempo real:** Open-Meteo API (gratuito e sem chave) por latitude/longitude.
- **Persistência e backup:** offline-first local (JSON estruturado) + sincronização automática via Google Drive API (OAuth no mesmo projeto Google Cloud).
- **Organização de código:** domínios modulares (`Core/Finance`, `Core/TravelClock`, `Core/SaveSync`, `Map/Cesium`, `Map/CityVisuals`, `Cabin/Ducato`, `Cabin/Interactions`, `Services/APIs`, `UI/Magnets`, `UI/FocusMode`, `Editor/UnityMCP`) e `ScriptableObjects` para catálogos. Zero chaves hardcoded (`api-keys.local.json` ignorado pelo Git).

### Ponte MCP (Unity <-> Antigravity)
- **Ponta A (`mcp-unity-server/`):** Node.js + TypeScript com `@modelcontextprotocol/sdk`, expondo ferramentas via WebSocket/HTTP local (`localhost`).
- **Ponta B (`unity-project/Assets/Editor/UnityMCP/`):** C# `[InitializeOnLoad]` executando comandos na Main Thread via `ConcurrentQueue` + `EditorApplication.update`.
- **6 ferramentas MCP essenciais:**
  1. `unity_hierarchy_and_inspector`
  2. `unity_compile_and_console`
  3. `unity_capture_screenshot` (proporção 19.5:9 retrato e paisagem do S25 Plus)
  4. `unity_scene_and_prefabs`
  5. `unity_cesium_teleport`
  6. `unity_build_android`

---

## 8. Roteiro de execução em fases

Cada fase só avança após validação de compilação limpa, zero erros no console e inspeção visual via screenshot:

- **Fase -1 — Provisionamento automático:** instalar Unity Hub, Unity 6 LTS + Android SDK/NDK/OpenJDK, criar estrutura em `AI Worklab\Initiatives\FreedomHome`, copiar o modelo da Ducato, salvar `docs/GDD.md`, inicializar Git e gerar projeto Unity 6 URP Mobile (IL2CPP, ARM64).
- **Fase 0 — Ponte MCP e "Teste do Pôr do Sol":** construir servidor MCP + plugin C# no Unity, conectar ao Antigravity, importar a Ducato 2015, montar cena de teste com iluminação de golden hour / ACES / Height Fog no URP, tirar screenshots (paisagem e retrato 19.5:9) e confirmar console limpo.
- **Fase 1 — Visão aérea Cities: Skylines 2, relógio UTC e cofre financeiro:** configurar tokens (Cesium ion, Google Cloud Map Tiles, OpenRouteService), instalar `Cesium for Unity` (`Cesium World Terrain` + `Cesium OSM Buildings` + shader PBR emissivo de prédios + névoa/ciclo solar + câmera inclinada 35°-55°), implementar escolha da cidade inicial em SP, rotas reais com relógio UTC (offline/app fechado) e UI de aportes (Moedas de Estrada + Fichas de Oficina) com backup no Google Drive.
- **Fase 2 — Cabine 3D da Ducato 2015, clima vivo e modo foco:** ancorar o interior da Ducato em `(0, 0, 0)` com `CesiumOriginShift`, transição suave entre visão aérea e cabine, janela dinâmica ligada ao clima real (Open-Meteo), cronômetro de foco com tela acesa e áudio em camadas.
- **Fase 3 — Câmera de Drone fotorrealista, comércios reais e ímãs de geladeira:** ativar Google Photorealistic 3D Tiles na Câmera de Drone compartilhando o mesmo Volume/Color Grading, buscar POIs reais (Overpass/OSM), implementar coleção de ímãs ilustrados na geladeira 3D e no álbum, e lista exportável "Salvar para a vida real".
- **Fase 4 — Rotina suave na estrada, cozinha, tráfego/vegetação e Dia de tempestade:** adicionar interações táteis (abastecer, oficina, cozinhar/passar café, bateria solar), rotina suave de fome/sono, árvores e tráfego ambiente via GPU Instancing, e o evento acolhedor "Dia de tempestade".
- **Fase 5 — Loja de melhorias/decoração 3D e novos estados:** loja de objetos extras 3D na van e melhorias técnicas (solar, água, suspensão/terra, isolamento), bônus de rendimentos e desbloqueio progressivo de novos estados fora das nuvens.
