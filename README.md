# FreedomHome

Cozy game mobile isométrico em **hi-bit pixel art** (estilo *Unpacking* + *TinyRJ*) construído com **TypeScript + React + PixiJS v8 + Tailwind CSS + Zustand + Capacitor Android**, voltado ao Samsung Galaxy S25 Plus (tela 19.5:9, retrato e paisagem, custo mensal R$ 0,00).

O aplicativo conecta aportes financeiros da vida real (Reserva de Emergência e Fundo do Motorhome) à vida na estrada em escala real, começando pela região **São Sebastião ↔ Ilhabela** (Estado Zero: São Paulo).

## Documentação principal

- **[SETUP_NOVO_PC.md](./SETUP_NOVO_PC.md):** guia completo de dependências, requisitos de ambiente, regras técnicas, segredos locais e passo a passo para continuar o projeto em um novo computador.
- **[docs/GDD.md](./docs/GDD.md):** documento completo de design, psicologia comportamental, direção de arte hi-bit e roteiro de fases.
- **[CLAUDE.md](./CLAUDE.md):** estado atual consolidado do projeto e próxima etapa.
- **[HISTORICO.md](./HISTORICO.md):** diário cronológico das decisões e marcos já entregues.

## Estrutura do repositório

- `app/` — aplicativo principal (React + TypeScript + PixiJS v8 + Vite + Tailwind + Capacitor Android).
- `asset-pipeline/` — paleta mestra travada (`palette.json`), gerador pixel-buffer (`bake-phase0-sprites.mjs`) e validador automático de sprites (`validate-sprites.mjs`).
- `assets-source/` — modelo 3D original da Fiat Ducato 2015 usado como referência de layout interno.
- `docs/` — GDD oficial do projeto.
- `screenshots/` — capturas validadas da Fase 0 na proporção exata 19.5:9 do Galaxy S25 Plus.
