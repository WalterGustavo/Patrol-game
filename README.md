# Patrol Game

## ▶ [Jogar no navegador](https://waltergustavo.github.io/Patrol-game/)

Protótipo jogável de uma motoniveladora (patrola) em terceira pessoa, direto no
navegador, sem instalar nada. Projeto de estudo e portfólio em desenvolvimento:
o foco atual é a física de condução da máquina — dirigir, esterçar, articular o
quadro dianteiro e operar a lâmina — num terreno de teste plano e delimitado.

## O que já funciona

- **Física com Rapier**: chassi dinâmico de 12.000 kg, gravidade real, passo
  fixo de 1/60 s e controlador de veículo por raycast nas seis rodas.
- **Suspensão por roda**, direção nas dianteiras, tração nas quatro traseiras e
  freio nas seis rodas.
- **Três marchas** com limites de velocidade próprios, marcha a ré, freio de
  serviço e freio de estacionamento.
- **Articulação do quadro dianteiro** que acompanha a direção com a máquina em
  movimento e congela no ângulo atual ao parar, como numa patrola de verdade —
  as rodas voltam ao centro sem arrastar a frente junto.
- **Lâmina completa**: sobe/desce, gira no círculo, inclina, desloca
  lateralmente e inclina uma extremidade, com pistões hidráulicos visuais
  (camisa e haste) que acompanham o movimento.
- **Modelo 3D procedural** feito com primitivas do Three.js: cabine
  envidraçada, volante que responde à direção, lâmina curva sólida com borda de
  corte, torres e mecanismo lateral da lâmina.
- **Painel de informações** com velocidade, marcha e estado da lâmina,
  recolhível para não cobrir a cena; poeira, marcas de pneu e sons
  sintetizados de motor e hidráulica.
- **Terreno de teste** de 110 × 110 m com grade de 1 m e paredes no perímetro,
  para medir deriva e comportamento da máquina com referência visual.

## Controles

| Tecla | Ação |
|---|---|
| `W` / `S` ou `↑` / `↓` | Acelerar / dar ré |
| `A` / `D` ou `←` / `→` | Virar |
| `1`, `2`, `3` | Selecionar marcha |
| `Espaço` | Freio de serviço |
| `P` | Freio de estacionamento |
| `Q` / `E` | Levantar / abaixar a lâmina |
| `Z` / `C` | Girar a lâmina |
| `R` / `F` | Inclinar a lâmina |
| `T` / `G` | Deslocar a lâmina lateralmente |
| `V` / `B` | Inclinar uma extremidade da lâmina |
| `X` | Resetar a lâmina |
| Arrastar com o mouse | Orbitar a câmera |
| Roda do mouse | Zoom |
| Duplo clique | Restaurar a câmera traseira |

No celular, dois joysticks virtuais controlam a patrola (esquerdo: acelerar/ré e direção) e a lâmina (direito: subir/descer e deslocar), com botões de girar a lâmina, marcha e freio, multitouch e botão de tela cheia/paisagem (⛶).

## Tecnologias

- [Three.js](https://threejs.org/) — renderização 3D
- [Rapier](https://rapier.rs/) (`@dimforge/rapier3d-compat`) — física
- TypeScript + [Vite](https://vite.dev/) — linguagem e build
- GitHub Pages — versão jogável publicada na web

## Desafios resolvidos

O histórico completo está em [`Atualizacoes.txt`](Atualizacoes.txt). Alguns
problemas reais que apareceram e foram diagnosticados e corrigidos:

- **A máquina tremia e andava sozinha em repouso.** Causa: o ponto de raycast
  das rodas ficava 0,02 m curto em relação ao raio do pneu, então a patrola
  caía antes de a suspensão sustentar, e o impacto gerava impulsos laterais
  alternados. Correção: conexão das rodas iniciando com compressão da
  suspensão e atritos recalibrados. Resultado medido: 0 km/h parado por 7 s.
- **Deriva lateral residual.** Com a grade de 1 m como referência, a posição
  mudava ~0,18 m em 7 s sem comando. Ajuste da rigidez lateral das rodas
  levou a deriva a menos de 0,001 m.
- **Rodas dianteiras torcendo ao esterçar.** A mesma rotação misturava giro e
  direção; resolvido com ordem de Euler `YXZ` (direção antes do giro) e sinais
  de esterço conferidos entre física e visual.
- **Frente deslizando para o centro ao frear esterçado.** Os limitadores de
  baixa velocidade encolhiam o ângulo conforme a velocidade caía. Hoje o
  esterço se mantém durante a frenagem e a articulação congela onde a máquina
  parou.

## Como rodar localmente

```bash
npm install
npm run dev
```

O Vite mostra o endereço local no terminal. Para validar a compilação de
produção:

```bash
npm run build
```

## Estado do projeto

Em desenvolvimento ativo. A etapa atual valida a mecânica da patrola em
terreno plano; a estrada de terra deformável (corte e redistribuição de
material pela lâmina) já existiu numa versão anterior e volta depois que a
condução estiver estável em relevos. É um protótipo de estudo: a física é uma
aproximação para gameplay, não uma simulação industrial.

## Autor

Walter Gustavo Poio — projeto pessoal de aprendizado em desenvolvimento de
jogos web, física em tempo real e TypeScript.
