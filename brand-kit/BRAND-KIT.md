# CombatePoint · Brand Kit

> Seu próximo treino está no mapa.

Brand Kit **Petróleo & Âmbar** · Dark Mode · logo oficial **Tatame** · consolidado em 6 dez 2026.

Este kit reúne o que o app realmente usa. Fontes da verdade, nesta ordem:

1. `mobile/src/lib/theme.ts` (cores, fontes, espaçamentos e raios do app)
2. `mobile/app.json` e `mobile/assets/images/` (ícone, splash, ícone adaptativo do Android)
3. `mobile/src/components/logo.tsx` (geometria do símbolo)
4. `docs/brand/BRAND_BOOK.md` e `docs/brand/logos/` (manual aprovado em 3 dez 2026)

Visualização rápida: abra `brand-kit.html` no navegador.

## Nome e escrita da marca

- Sempre **CombatePoint**: uma palavra, C e P maiúsculos, o resto minúsculo.
- Nunca: COMBATEPOINT, Combatepoint, Combate Point, combate point, CP como nome.
- Slogan: **Seu próximo treino está no mapa.** (com ponto final quando for frase solta).
- Tom de voz: direto, respeitoso (ética de tatame), comunidade. Sem gíria de "porradaria", sem caixa alta gritando.

## Cores oficiais

Regra de ouro: **quente é ação, frio é categoria.** Proporção 60 / 30 / 10.

### Base e superfícies (60%)

| Token | Nome | HEX | Uso |
|---|---|---|---|
| `background` | Asfalto Petróleo | `#071113` | Fundo das telas, do mapa, do splash e do ícone |
| `surface` | Petróleo Card | `#0D191C` | Cards, bottom sheet recolhido, tab bar |
| `surfaceElevated` | Petróleo Modal | `#152326` | Bottom sheet aberto, modais, menus |
| `border` | Linha | `#273638` | Divisores decorativos |
| `borderStrong` | Linha Forte | `#5F6F72` | Bordas de input e chips outline (3,6:1) |

### Marca e ação (30% + 10%)

| Token | Nome | HEX | Uso |
|---|---|---|---|
| `secondary` | Petróleo | `#2C6B75` | Capas, convites, peças de marca |
| `primary` | **Âmbar** | `#F0B34A` | CTAs, foco, tab ativa, centro do logo, notificações |
| `onPrimary` | Asfalto | `#071113` | Texto e ícone sobre o Âmbar (10,2:1). Nunca branco |
| `primaryPressed` | Âmbar Pressionado | `#D69A30` | Botão pressionado |

### Modalidades (só mapa, selos e filtros)

| Token | Nome | HEX | Forma |
|---|---|---|---|
| `grapplingTag` | Verde Tatame | `#5ECBAE` | Círculo: Jiu-Jitsu, Luta Livre, Judô, Wrestling |
| `strikingTag` | Azul Córner | `#7AB4FF` | Losango: Muay Thai, Boxe, Taekwondo, MMA |

### Texto

| Token | Nome | HEX | Uso |
|---|---|---|---|
| `textPrimary` | Osso | `#EDE6DE` | Texto principal e barras do logo (15,5:1) |
| `textSecondary` | Névoa | `#9DAFB2` | Metadados, horários, distância (8,4:1) |

### Status

| Token | HEX | Uso |
|---|---|---|
| `accent` / erro | `#FF7A8A` | Erros, cancelado, lotado, badge |
| `success` | `#8FD67E` | Entrada gratuita, confirmações |
| `warning` | `#FFD36B` | Sob aprovação (nunca como botão preenchido) |
| `info` | `#8EC9D3` | Informativos |

## Tipografia

| Papel | Fonte | Peso | Tamanho / entrelinha | Espaçamento |
|---|---|---|---|---|
| Logo (wordmark em curvas) | Space Grotesk | 700 | – | −2% |
| Display | Space Grotesk | 700 | 32/36 | −2% |
| Título | Space Grotesk | 700 | 26/30 | −0,5 |
| Cabeçalho | Space Grotesk | 600 | 19/24 | −0,2 |
| Números (horário, km) | Space Grotesk | 600 | tabular | 0 |
| Corpo | Inter | 400 | 15/21 | 0 |
| Legenda | Inter | 400 | 13/18 | 0 |
| Rótulo | Inter | 600, caixa alta | 12 | +0,6 |

Ambas são Google Fonts gratuitas (licença OFL). Em e-mail, onde não há fonte remota, o fallback é `Segoe UI, Roboto, Helvetica, Arial`.

Formas: cantos firmes (raios 6, 8 e 10). Pílula só na barra de navegação.

## Logo Tatame

Quatro tatames em giro horário ao redor de um meio-tatame central em âmbar. Grid de 96: barras 14 × 54, vão 12, quadrado central 24 × 24 com cantos 3.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path fill="#EDE6DE" d="M8 8H62V22H8Z M74 8H88V62H74Z M34 74H88V88H34Z M8 34H22V88H8Z"/><rect fill="#F0B34A" x="36" y="36" width="24" height="24" rx="3"/></svg>
```

- Respiro mínimo: ¼ do símbolo em volta.
- Tamanho mínimo: símbolo 16 px, horizontal 96 px de largura.
- Não girar, espelhar, contornar, aplicar sombra ou gradiente; não trocar o âmbar do centro.

## Arquivos deste kit

| Arquivo | O que é |
|---|---|
| `avatar-gmail-1024.png`, `avatar-gmail-512.png`, `avatar-gmail.svg` | Foto de perfil da conta que envia os e-mails. Símbolo com 54% da largura sobre `#071113`: a ponta mais distante fica a 38% do centro, dentro do círculo do Google (50%) |
| `logo-horizontal-dark.png` | Logo completo sobre `#071113`, 2400 × 800 |
| `logo-horizontal-transparent.png` | Logo completo sem fundo, 2024 × 480 (letras em Osso: use sobre fundo escuro) |
| `logo-horizontal.svg` | Vetor oficial do logo horizontal |
| `icon-app-1024.png` | Cópia exata de `mobile/assets/images/icon.png` |
| `splash-screen.png` | Splash como o app mostra (fundo `#071113`, símbolo com 120 dp), 1284 × 2778 |
| `svg/` | Todos os vetores oficiais: símbolo, horizontal, vertical, ícone, Android, mono preto e negativo branco |
| `previews/` | Avatar no recorte circular e e-mail de verificação renderizado |
| `gerar_brand_kit.py` | Regenera os PNG a partir dos vetores (`python brand-kit/gerar_brand_kit.py`) |

Para fundo claro, use `svg/tatame-horizontal-mono-preto.svg`.

## Como trocar a foto da conta Google que envia o código

1. Entre na conta Google usada pelo Apps Script (a que aparece em "Executar como: Eu").
2. Abra myaccount.google.com > Informações pessoais > Foto.
3. Envie `avatar-gmail-1024.png` e confirme sem cortar (o enquadramento já está certo).

Nos clientes de e-mail, a foto aparece para quem já tem o endereço nos contatos ou usa Gmail. Para todos verem o logo seria preciso BIMI (domínio próprio com DMARC e certificado VMC), que fica para depois.

## E-mail de verificação

Montado em `backend/app/services/email_templates.py`: cabeçalho Asfalto Petróleo com o quadrado âmbar e o nome **CombatePoint**, faixa âmbar, código em bloco destacado com fonte monoespaçada, aviso de validade, rodapé com o slogan. Sem imagens nem fontes externas (melhor entrega e nada cai no spam por isso), tudo com estilos inline, e o nome do usuário é escapado. O Apps Script (`deploy/email-webhook.gs`) só repassa o HTML e continua exigindo a propriedade `SECRET`.
