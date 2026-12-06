# Licenças de código aberto — CombatePoint (05/12/2026)

Levantamento automático dos pacotes instalados (`mobile/package-lock.json`, sem os de
desenvolvimento, e o ambiente do backend com todos os grupos).

## Resumo

**Nenhuma dependência GPL ou AGPL obrigatória.** Nada impõe abrir o código do app.

| Licença | Pacotes | Condição | Precisa fazer algo? |
|---|---|---|---|
| MIT, ISC, BSD-2/3, Apache-2.0, 0BSD, BlueOak, Unlicense, CC0, Python-2.0 | ~1.050 (app) e quase todo o backend | Manter o aviso de copyright e a licença | Ideal: uma tela/arquivo "Licenças de terceiros" no app antes de publicar na loja |
| OFL-1.1 (fontes Inter e Space Grotesk, Material Symbols é Apache-2.0) | 3 | Pode usar e embutir no app; não pode vender a fonte sozinha | Não |
| MPL-2.0 (`lightningcss`, `certifi`) | 13 | Copyleft só no próprio arquivo, se você modificar | Não (ferramenta de build / certificados, sem modificação) |
| CC-BY-4.0 (`caniuse-lite`) | 1 | Atribuição | Não (só no build) |
| `node-forge`: BSD-3-Clause **ou** GPL-2.0 | 1 | Dupla licença: você escolhe | Não: vale a BSD-3 |
| LGPL-3.0 (`psycopg`, `psycopg-binary`) | 2 | Copyleft fraco; uso como biblioteca sem modificar é livre | Não (roda no servidor, não é distribuído) |
| PostGIS (GPL-2.0) e PostgreSQL | imagem Docker do banco | GPL só obriga ao distribuir o software | Não (roda no seu servidor; GPL não é AGPL) |

## Atenção

- **Mapas:** o Google Maps (Android) e o Apple Maps (iOS) mostram o logotipo e a atribuição
  dentro do mapa. Não esconda esses elementos (o estilo escuro do mapa pode ficar, os termos
  só proíbem remover a marca).
- **Logo e identidade visual:** foram criados com IA neste projeto. Você pode usar, mas no
  Brasil e nos EUA obras feitas só por IA podem não ter proteção de direito autoral; se quiser
  exclusividade da marca, registre a **marca** no INPI (protege nome + logo).
- **Imagens e textos:** o app não traz fotos de banco de imagens; todas as fotos são enviadas
  pelos usuários (os Termos exigem autorização de quem aparece). Os ícones são símbolos do
  sistema (SF Symbols / Material Symbols).
