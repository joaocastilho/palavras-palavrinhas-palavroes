# Palavras, palavrinhas e palavrões

Arquivo digital das palavras portuguesas mais deliciosas, estranhas e saborosas recolhidas entre amigos desde 2015 — inspirado pela crónica de Miguel Esteves Cardoso.

**Site online:** https://palavras-palavrinhas-palavroes.pages.dev

---

## Funcionalidades

- **Parede tipográfica por anos (2015–2026)**: todas as palavras agrupadas cronologicamente, com escala expressiva e destaque tátil ao passar o rato.
- **Pesquisa instantânea e filtro por pessoa**: pesquisa sem acentos por palavra, definição ou autor, além de filtros diretos com a cor de cada participante (`Debora`, `João`, `Laura`, `Marisa`, `Sérgio` e `Anónimo`).
- **Bolha de definição com fonte e partilha**: ao clicar numa palavra abre-se a definição (com ícone que liga diretamente ao **Dicionário Priberam** ou ao **Dicionário de Calão** da UMinho), a data original, o autor e um link direto (`?palavra=<slug>`) que faz scroll e destaca essa palavra.
- **Estatísticas interativas**: gráficos de palavras por ano e por autor, líderes anuais, ranking geral, palavra mais longa e análise de palavras repetidas no chat — tudo clicável para filtrar logo a página.
- **Navegação vertical por anos + voltar ao topo**: barra lateral com marcador arrastável para percorrer rapidamente os anos e botão circular para regressar ao topo.

## Fonte dos dados

A fonte única de verdade do site é o ficheiro [`google-chat-words.csv`](./google-chat-words.csv) com as colunas:

```csv
word,author,date,datetime,description,source
```

- `word`: palavra normalizada em minúsculas (primeira ocorrência mais antiga).
- `author`: quem lançou a palavra primeiro (ou `Anónimo` para entradas vindas apenas do arquivo original).
- `date` / `datetime`: data da primeira ocorrência.
- `description`: definição principal (Priberam, Dicionário de Calão ou nota própria).
- `source`: `priberam`, `calao` ou vazio.

## Stack

- [Bun](https://bun.sh/)
- [SolidJS](https://www.solidjs.com/) + TypeScript
- [Vite](https://vite.dev/)
- [Cloudflare Pages](https://pages.cloudflare.com/)

## Desenvolvimento local

```bash
bun install
bun run dev
```

Build e pré-visualização local:

```bash
bun run build
bun run preview
```

## Deploy (Cloudflare Pages)

```bash
bun run deploy:pages
```
