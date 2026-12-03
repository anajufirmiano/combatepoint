# CombatePoint · Brand Book

> Seu próximo treino está no mapa.

Versão 1.0 · aprovada em 3 dez 2026 · Dark Mode · Logo oficial: **Tatame**

## Posicionamento

- **O que é:** app mobile (iOS/Android) para encontrar treino livre (open mat e sparring) perto de você, conectando praticantes e academias de Jiu-Jitsu, Luta Livre, Judô, Muay Thai, Taekwondo e Boxe sem burocracia.
- **Emoções:** respeito (ética de tatame), precisão, irmandade.
- **Estética:** urbana e tática, limpa. Referências de tom: Shoyoroll, Hyperfly, Strava (comunidade), Smoothcomp (organização).
- **Nome:** sempre **CombatePoint**, em caixa mista, uma palavra.

## Logomarca

Quatro tatames em giro (sentido horário) ao redor de um meio-tatame central em âmbar: o layout tradicional de um dojo de 4,5 tatames. Ninguém fica de fora, todos giram em volta do ponto de encontro.

- Grid de 96 unidades. Barras de 14 × 54, vão de 12. Quadrado central de 24 × 24, cantos de 3.
- Wordmark: Space Grotesk Bold em curvas, espaçamento −2% (fonte com licença OFL).
- Respiro: x = lado do quadrado central (¼ do símbolo).
- Mínimos: símbolo 16 px; horizontal 96 px de largura; impresso 8 mm; bordado 25 mm (satin ≥ 2 mm).
- Android adaptativo: símbolo em 48 de 108 unidades (zona segura 66).
- No mapa: os pinos são de categoria (círculo Verde Tatame, losango Azul Córner); o pino selecionado ganha as 4 barras em âmbar, que giram 90° para o lugar em 360 ms.
- No app: `TatameMark` e `Logo` em `mobile/src/components/logo.tsx`; marcadores em `mobile/src/components/map-marker.tsx`.

Arquivos em `docs/brand/logos/` (no app: `mobile/assets/images/`): `tatame-simbolo`, `tatame-horizontal`, `tatame-vertical`, `tatame-splash`, `tatame-icone-app` (1024), `tatame-android-foreground`, `tatame-android-monochrome`, versões `mono-preto` e `negativo-branco`.

### Símbolo (SVG)

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="CombatePoint — Tatame"><title>CombatePoint — Tatame</title><path fill="#EDE6DE" d="M8 8H62V22H8Z M74 8H88V62H74Z M34 74H88V88H34Z M8 34H22V88H8Z"/><rect fill="#F0B34A" x="36" y="36" width="24" height="24" rx="3"/></svg>
```

### Horizontal (SVG, wordmark em curvas)

Arquivo: `logos/tatame-horizontal.svg` (o path da wordmark é longo; use o arquivo).

## Cores

| Papel | Nome | HEX | RGB | Pantone (≈, conferir no guia) |
|---|---|---|---|---|
| Fundo (60%) | Asfalto Petróleo | #071113 | 7, 17, 19 | Black 6 C |
| Superfície | Petróleo Card | #0D191C | 13, 25, 28 | – |
| Superfície elevada | Petróleo Modal | #152326 | 21, 35, 38 | – |
| Marca (30%) | Petróleo | #2C6B75 | 44, 107, 117 | 5473 C |
| Ação / CTA (10%) | Âmbar | #F0B34A | 240, 179, 74 | 142 C |
| Grappling (círculo) | Verde Tatame | #5ECBAE | 94, 203, 174 | 3385 C |
| Trocação (losango) | Azul Córner | #7AB4FF | 122, 180, 255 | – |
| Texto principal | Osso | #EDE6DE | 237, 230, 222 | Warm Gray 1 C |
| Texto secundário | Névoa | #9DAFB2 | 157, 175, 178 | – |

Regra: **quente é ação, frio é categoria.** Âmbar só em CTA, foco, "acontecendo agora" e no centro do logo.

## Tokens de interface (Dark Mode)

```ts
export const colors = {
  background: '#071113', surface: '#0D191C', surfaceElevated: '#152326',
  border: '#273638', borderStrong: '#5F6F72',
  secondary: '#2C6B75', onSecondary: '#EDE6DE',
  primary: '#F0B34A', onPrimary: '#071113',
  accent: '#FF7A8A', onAccent: '#071113', // erros, cancelado, lotado
  grapplingTag: '#5ECBAE', strikingTag: '#7AB4FF',
  textPrimary: '#EDE6DE', textSecondary: '#9DAFB2',
  success: '#8FD67E', warning: '#FFD36B', danger: '#FF7A8A', info: '#8EC9D3',
} as const;
export const states = {
  primaryPressed: '#D69A30', primaryDisabled: 'rgba(240, 179, 74, 0.35)',
  surfacePressed: '#122023', focusRing: '#F0B34A',
} as const;
```

Light Mode: fora do escopo por enquanto.

## Contraste (WCAG 2.2)

| Combinação | Contraste | Nível |
|---|---|---|
| Osso em #071113 | 15,45:1 | AAA |
| Névoa em modal #152326 | 7,08:1 | AAA |
| #071113 no botão Âmbar | 10,24:1 | AAA |
| #071113 no Âmbar pressionado | 7,76:1 | AAA |
| Âmbar em #071113 | 10,24:1 | AAA |
| Verde Tatame em card | 9,06:1 | AAA |
| Azul Córner em card | 8,36:1 | AAA |
| Erro em modal | 6,46:1 | AA |
| Borda de input em #071113 | 3,64:1 | AA (não-texto) |

## Tipografia

| Uso | Fonte | Tamanho / entrelinha | Ajuste |
|---|---|---|---|
| Display | Space Grotesk 700 | 32/36 | −2% |
| Título | Space Grotesk 700 | 26/30 | −1% |
| Cabeçalho | Space Grotesk 600 | 19/24 | 0 |
| Números (horário, km) | Space Grotesk 600 | tabular | 0 |
| Corpo | Inter 400 | 15/21 | 0 |
| Legenda | Inter 400 | 13/18 | 0 |
| Rótulo | Inter 600 caixa alta | 12 | +6% |

Fotos: cor natural tratada, sombras puxadas para o petróleo, realces quentes. Sem P&B dramático e sem neon.

## O que NÃO fazer

- Não girar, espelhar ou deitar o símbolo (o giro é horário).
- Não trocar o âmbar do centro por cores de categoria.
- Não colocar o símbolo dentro de pino ou gota de mapa.
- Não escrever COMBATEPOINT em caixa alta nem "Combate Point" separado.
- Não usar texto branco sobre o Âmbar (1,8:1). Use #071113.
- Não usar o aviso amarelo como botão preenchido.
- Não aplicar sombra, contorno, gradiente ou 3D no logo.
- Não pôr o logo sobre foto sem escurecer (mínimo 60% de #071113).
- Não voltar ao preto + vermelho de MMA, neon ou laranja tipo Strava.
