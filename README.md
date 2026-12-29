# Patrol Game

Prototipo de motoniveladora em terceira pessoa para navegador, criado com
Three.js, TypeScript e Vite. O foco atual e dirigir a maquina, operar a lamina
e testar a deformacao limitada de uma estrada de terra.

## Executar localmente

```powershell
npm install
npm run dev
```

O Vite mostra o endereco local no terminal. Para validar a compilacao:

```powershell
npm run build
```

## Controles

- `W` / `S`: acelerar / dar re.
- `A` / `D`: virar.
- `Espaco`: frear; `P`: freio de estacionamento.
- `1`, `2`, `3`: selecionar marcha.
- `Q` / `E`: levantar / abaixar a lamina.
- `Z` / `C`: girar a lamina.
- `R` / `F`: inclinar a lamina.
- `T` / `G`: deslocar a lamina lateralmente.
- `V` / `B`: inclinar uma extremidade da lamina.
- `X`: resetar a lamina.
- Arrastar com o botao esquerdo: orbitar a camera; roda do mouse: zoom;
  duplo clique: restaurar a camera traseira.

## Estado do prototipo

A estrada pode ser deformada pela lamina, com corte e redistribuicao de terra
simplificados. Suspensao, resistencia, articulacao e audio tambem sao
aproximacoes para gameplay, nao simulacoes industriais. Consulte
`Atualizacoes.txt` e `Cronograma.txt` para o historico e os proximos passos.
