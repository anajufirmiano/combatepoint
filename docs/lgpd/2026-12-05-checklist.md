# Checklist jurídica e LGPD — CombatePoint (05/12/2026)

> Revisão técnica feita no código (backend FastAPI + app Expo). **Não substitui a revisão de
> um advogado**, principalmente dos textos de Termos de Uso e Política de Privacidade.
> Base: `main` em `06da9ed`. A auditoria pré-deploy de 04/12 (`docs/auditoria/`) já tinha
> resolvido parte dos itens; aqui está o que foi conferido e o que mudou em cada um.

Legenda: **Feito** · **Não se aplica** · **Depende de você**

| # | Item | Situação | O que mudou / o que foi conferido |
|---|---|---|---|
| 1 | Caixa de aceite antes do cadastro | Feito | Já existia (desmarcada, com links). Agora academia também marca a declaração de maioridade. |
| 2 | Registrar data, hora e versão do aceite | Feito | Novo histórico `consent_records` (migração 0010): cada aceite vira uma linha com versão, data/hora e IP, sem apagar os anteriores. Aceites antigos foram copiados para o histórico. |
| 3 | Conferir a idade no cadastro | Feito | Atleta informa a data de nascimento (já existia). Academia agora declara ter 18+. O app não tem conteúdo adulto, então a pergunta basta. |
| 4 | Consentimento do responsável para menor de 12 | Feito | Menor de 12: o pai, mãe ou responsável faz o cadastro, informa o nome completo e marca um texto específico em destaque. 12 a 17: autorização do responsável (já existia). Contas antigas passam pela tela de aceite. |
| 5 | Aceite separado para marketing | Não se aplica | O app não manda marketing. A Política diz que, se um dia mandar, pede aceite separado e desmarcado. |
| 6 | Tirar dados que o app não usa | Feito | Saiu a "localização de casa" (nenhuma tela usava; a legenda dizia que sim). O ponto GPS do check-in não é mais guardado. Databricks não recebe mais nome nem bio. |
| 7 | Bloquear cookies e rastreadores | Não se aplica | App só mobile, sem cookies, analytics nem publicidade. As páginas legais não gravam cookies (teste automático). |
| 8 | Revisar SDKs e rastreadores | Feito | Lista em `fornecedores-e-sdks.md`. Nenhum rastreador para tirar. |
| 9 | Não treinar IA com dados | Feito | O app não usa IA. A Política agora diz isso e promete aviso e recusa se mudar. |
| 10 | Baixar e excluir os próprios dados | Feito | Novo "Configurações → Baixar meus dados" (`GET /me/export`, JSON completo, grátis). "Excluir conta" já existia. |
| 11 | Senhas e chaves protegidas | Feito | Senha com Argon2 e segredos fora do repositório (conferido). Corrigido: o Apps Script aceitava qualquer pedido quando o `SECRET` não estava configurado. |
| 12 | Roteiro de vazamento | Feito | `roteiro-incidentes.md`, com a tabela de contatos preenchida (controladora e encarregada: Ana Júlia Ferreira Firmiano). |
| 13 | Aviso de renovação automática | Não se aplica | Nada é vendido. A taxa de visitante é paga direto à academia. |
| 14 | Cancelar assinatura no app | Não se aplica | Não há assinatura. |
| 15 | Reembolso de 7 dias | Não se aplica | Não há venda pelo app. |
| 16 | Preço total sem taxa escondida | Não se aplica | O app só mostra a taxa que a academia informa. |
| 17 | Avaliações falsas | Não se aplica | O app não tem avaliações nem depoimentos (conferido no código). |
| 18 | Promessas sem prova | Feito | Nenhuma promessa encontrada nos textos do app. O texto da loja ainda vai ser escrito e precisa da mesma checagem. |
| 19 | Selos de segurança falsos | Feito | Nenhum selo ou certificação citada. |
| 20 | Promessa de tempo no ar | Feito | Nada promete disponibilidade. Os Termos agora dizem que não há garantia de funcionamento ininterrupto. |
| 21 | Licenças de código aberto | Feito | `licencas.md`: nenhuma GPL/AGPL obrigatória. |
| 22 | Lista de fornecedores para DPA | Feito + Depende de você | Lista pronta. VPS: DigitalOcean, LLC (EUA). Falta aceitar/guardar os DPAs. Gmail pessoal não tem DPA. |
| 23 | Empresas na política | Feito | A Política monta a tabela a partir da configuração real. `HOSTING_PROVIDER=DigitalOcean, LLC` no `.env.prod`. |
| 24 | Canal de denúncia e direito autoral | Feito | Denúncia de foto ganhou a opção "uso sem autorização / direito autoral". Cada denúncia manda e-mail para a moderação e confere se o alvo existe. Os Termos têm o canal por e-mail para quem não tem conta. |
| 25 | Contato de privacidade | Feito | Rodapé e Política mostram controlador, encarregado e e-mail a partir do `.env.prod`. Controladora e encarregada: Ana Júlia Ferreira Firmiano (pessoa física, sem CNPJ/MEI nesta fase), Itaboraí/RJ; e-mail de privacidade e moderação: anajuliafirmiano1@gmail.com. |
| 26 | Nome, CNPJ e endereço da empresa | Não se aplica | O app não vende nada (Decreto 7.962 é para comércio eletrônico). |
| 27 | Política e termos em PT com link no rodapé | Feito | As duas páginas têm rodapé com links e contato. Links no cadastro, na tela de aceite e em Configurações. Não existe site além delas. |
| 28 | Prazo de guarda e exclusão automática | Feito | Job diário (`retention.py`) e tabela na Política. Logrotate do Nginx na VPS ajustado para 190 dias (6 meses com margem). |
| 29 | Dark patterns | Feito | Caixas desmarcadas, "Excluir conta" visível em Configurações, sem contagem regressiva ou urgência falsa. |
| 30 | Aviso de conteúdo gerado por IA | Não se aplica | O app não mostra conteúdo de IA. |
| 31 | Direito de uso de imagens, fontes e textos | Feito | Fontes OFL, ícones do sistema e fotos enviadas pelos usuários. O logo foi feito com IA: registrar a marca no INPI. |
| 32 | Acessibilidade básica | Feito | Contraste medido (texto 7:1 ou mais). Foto ampliada e logo da academia ganharam descrição para leitor de tela. Não foi testado com TalkBack/VoiceOver em aparelho. |
| 33 | Descadastro em e-mail de marketing | Não se aplica | Só há e-mails de serviço (códigos). |
| 34 | Conferir cada mudança | Feito | Backend: 196 testes (13 novos), ruff limpo. App: 142 testes (6 novos), tsc e eslint limpos. Testes reduzem o risco, mas não garantem que não haja nenhum erro. |

## Dados da controladora

- Controladora e encarregada de dados: **Ana Júlia Ferreira Firmiano** (pessoa física, operando
  sem CNPJ/MEI nesta fase), Itaboraí, RJ.
- E-mail de contato, privacidade e moderação: anajuliafirmiano1@gmail.com
- Telefone/WhatsApp para incidentes: guardado com a controladora (fora do repositório público).
- Hospedagem: DigitalOcean, LLC (`combatepoint.autonflow.com.br`).

## O que depende de você

1. ~~`.env.prod`: `LEGAL_CONTROLLER`, `PRIVACY_OFFICER_NAME`, `PRIVACY_CONTACT_EMAIL`,
   `HOSTING_PROVIDER`, `TERMS_VERSION=2026-12-05` e `ENABLE_SCHEDULER=true`.~~ Feito no deploy.
2. ~~Republicar o Apps Script com a propriedade `SECRET` configurada.~~ Feito no deploy.
3. Fechar os DPAs (`fornecedores-e-sdks.md`) e trocar o Gmail pessoal por algo com DPA.
4. ~~Ajustar o logrotate do Nginx na VPS para 6 meses (`retencao.md`).~~ Feito no deploy.
5. ~~Preencher os contatos do `roteiro-incidentes.md`.~~ Feito.
6. Levar os Termos e a Política para um advogado revisar.
