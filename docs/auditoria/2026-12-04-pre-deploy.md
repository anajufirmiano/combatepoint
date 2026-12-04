# Auditoria Pré-Deploy & Qualidade — CombatePoint (04/12/2026)

Escopo: `backend/` (FastAPI + PostGIS), `mobile/` (Expo), `docker-compose.prod.yml`, `deploy/Caddyfile`,
`backend/.env.prod.example`, `scripts/sync_databricks.py`. Base: `main` em `2ebb649`.

> Observação: a skill pede os arquivos `references/seguranca.md`, `lgpd-juridico.md` e `monitoramento.md`,
> mas eles não vieram no pacote do plugin. A auditoria seguiu os três papéis (AppSec, Jurídico/LGPD,
> Monitoramento) com os checklists usuais (OWASP API Top 10, LGPD arts. 7º–18 e 46, Marco Civil, CDC).
> O domínio `combatepoint.autonflow.com.br` não é acessível deste ambiente, então nada foi testado ao vivo:
> tudo foi conferido no código e com a API rodando localmente.

## 1. Veredito Pré-Deploy

**Antes das correções: REPROVADO (DEPLOY BLOQUEADO).**
**Depois das correções deste commit: APROVADO COM RESSALVAS** (os itens MÉDIO abaixo e a revisão jurídica
dos textos de Termos/Política).

| Severidade | Encontrados | Corrigidos neste commit |
|---|---|---|
| BLOQUEADOR | 2 | 2 |
| ALTO | 9 | 9 |
| MÉDIO | 12 | 3 (M2 e M3 em parte) |
| OK | 16 | — |

## 2. Especialista 1 — Segurança & Anti-Hacker

### [ALTO] A1 — API subia em produção com o `JWT_SECRET` de desenvolvimento
- **Onde:** `backend/app/core/config.py` (default `dev-only-troque-este-segredo...`).
- **Risco:** se o `.env.prod` esquecer a variável (ou usar algo curto), qualquer pessoa que leia o repositório
  assina um token com `sub` de qualquer gestor de academia e passa por `require_role`, gerindo treinos,
  aprovando/removendo atletas e lendo dados. O mesmo segredo assina os links de upload e o HMAC do código de senha.
- **Correção aplicada:** validador `_guard_production` recusa subir com o segredo padrão, com menos de 32
  caracteres ou com `PASSWORD_RESET_DEBUG=true` quando `ENVIRONMENT=production`.

### [ALTO] A2 — Sem limite de tentativas (força bruta)
- **Onde:** `/api/v1/auth/login`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/register`,
  `/auth/refresh`, `/reports`, `/uploads`, `/me/delete`.
- **Risco:** testar senhas sem limite; gerar códigos de 6 dígitos em série; inundar a moderação de denúncias;
  encher o disco com uploads; adivinhar a senha da exclusão de conta com um token roubado.
- **Correção aplicada:** `backend/app/core/rate_limit.py` (janela deslizante em memória, 429 + `Retry-After`).
  Login: 20/5 min por IP e 10/15 min por e-mail. Esqueci a senha: 10/15 min por IP e 5/h por e-mail.
  Redefinição: 20/15 min por IP e 15/h por e-mail. Cadastro: 20/h por IP. Denúncias: 20/h por usuário.
  Uploads: 60/h por usuário. Excluir conta: 5/15 min por usuário.

### [ALTO] A6 — Peso e idade de atletas (inclusive menores) visíveis para qualquer conta "academia"
- **Onde:** `backend/app/services/athletes.py` `profile_out` (`viewer.role == GYM`).
- **Risco:** o perfil Academia é de auto-cadastro. Qualquer pessoa cria uma "academia" e lê idade e peso de
  qualquer atleta pelo id (os ids aparecem nas listas de presença e no mural). Exposição de dados de menores.
- **Correção aplicada:** só vê peso/idade o próprio atleta ou a academia em cujo treino ele pediu vaga
  (`gym_hosts_athlete`). A tela de gerir inscritos continua igual.

### [ALTO] A7 — Bloqueio não valia para o perfil do atleta
- **Onde:** `backend/app/api/v1/routes/athletes.py`.
- **Risco:** quem foi bloqueado (ex.: assediador) continuava abrindo o perfil, foto, cidade e bairro da vítima.
- **Correção aplicada:** `GET /athletes/{id}` responde 404 quando há bloqueio em qualquer sentido.

### [MÉDIO] M1 — Swagger e `openapi.json` públicos em produção — **corrigido**
- **Onde:** `backend/app/main.py`. Mapa completo da API para quem quiser atacar.
- **Correção aplicada:** `docs_url`, `redoc_url` e `openapi_url` desligados com `ENVIRONMENT=production`.

### [MÉDIO] M2 — Cabeçalhos de segurança — **corrigido na API; falta HSTS no Caddy**
- **Onde:** `backend/app/main.py` (agora envia `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`),
  `deploy/Caddyfile` (sem HSTS).
- **Correção pronta (Caddy):**
  ```
  header Strict-Transport-Security "max-age=31536000; includeSubDomains"
  ```

### [MÉDIO] M3 — Enumeração de e-mails
- Login respondia mais rápido quando o e-mail não existia — **corrigido** (hash falso, `_DUMMY_HASH`).
- `/auth/register` ainda responde 409 "E-mail já cadastrado". Aceitável para UX; o limite de 20/h por IP reduz
  a raspagem.

### [MÉDIO] M4 — Upload confere só o tipo declarado
- **Onde:** `backend/app/services/media.py` `complete_upload`, `backend/app/api/v1/routes/media.py` `local_upload`.
- **Risco:** um cliente fora do app envia qualquer arquivo dizendo ser `image/jpeg`, inclusive com EXIF de GPS.
  O app oficial já recomprime (EXIF some), mas a API não garante.
- **Correção pronta:** conferir a assinatura no `local_upload` antes de gravar:
  ```python
  MAGIC = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG": "image/png", b"RIFF": "image/webp"}
  if not any(body.startswith(m) for m in MAGIC):
      raise HTTPException(422, "Arquivo não é uma imagem válida")
  ```
  e, se possível, reprocessar com Pillow (`Image.open(...).save(...)`) para descartar EXIF.

### [MÉDIO] M5 — Limite de tentativas fica na memória do processo
- Funciona porque a produção roda um processo só. Se um dia houver réplicas, mover para Redis.

### [MÉDIO] M6 — `EXPO_PUBLIC_API_URL` cai em `http://localhost` se faltar no build
- **Onde:** `mobile/src/api/config.ts`. Garantir `https://combatepoint.autonflow.com.br` no `eas.json`/build de loja.

### [OK]
- Senhas com Argon2; refresh token aleatório guardado como SHA-256, rotacionado, com detecção de reuso.
- Refresh token no `expo-secure-store`; access token só em memória (15 min).
- `get_current_user` recusa usuário apagado/inativo mesmo com token válido.
- Controle de acesso gestor × atleta: `get_owned_gym`, `get_owned_event`, `get_owned_occurrence`,
  `get_attendance_for_owner` em todas as rotas de gestão (`/gyms`, `/events`, `/occurrences`, `/attendances`);
  `AthleteUser`/`GymUser` por papel. Rascunhos só para o dono.
- Mapa e busca (`/occurrences/map`, `/search`, `/gyms/nearby`, `/gyms/directory`): a posição do atleta é usada só
  no cálculo e **não é gravada nem devolvida**; as coordenadas na resposta são da academia.
- `home_location` do atleta só volta para ele mesmo.
- Código de senha com HMAC, 5 tentativas, 30 min, um por minuto; check-in por QR com `compare_digest`.
- Storage local protegido contra path traversal; upload local com token JWT de 15 min e checagem do `media_id`.
- Postgres e API sem portas públicas; só o Caddy (HTTPS automático) exposto. `.gitignore` cobre `.env*`.

## 3. Especialista 2 — Jurídico, LGPD & Conteúdo

### [BLOQUEADOR] B1 — Sem aceite de Termos de Uso / Política de Privacidade e sem política publicada
- **Onde:** cadastro (`mobile/src/app/(auth)/register.tsx`, `backend/app/schemas/auth.py`); não existia nenhum
  texto nem URL de política.
- **Risco:** LGPD art. 9º (informação clara ao titular), art. 7º/8º (base legal e prova do consentimento),
  CDC art. 46 (cláusulas não conhecidas não obrigam), Google Play e App Store recusam app com conta e
  localização sem URL de política. Sem termos, a responsabilidade por lesões em treinos fica sem limitação.
- **Correção aplicada:**
  - `GET /legal/termos` e `GET /legal/privacidade` (HTML servido pela API, `backend/app/api/legal.py`).
  - `RegisterIn.accept_terms` obrigatório; a API grava `terms_version` e `terms_accepted_at` (migração `0008`).
  - App: caixa de aceite com links no cadastro; contas antigas passam pela tela `accept-terms` antes de usar o app
    (`UserOut.terms_pending`, `POST /me/accept-terms`); links em Configurações → Segurança e conta.
  - **Ressalva:** os textos são uma base fiel ao que o código faz, mas precisam de revisão de advogado, e
    `LEGAL_CONTROLLER` (nome/razão social e CPF/CNPJ) e `PRIVACY_CONTACT_EMAIL` precisam ser preenchidos no
    `.env.prod`.

### [BLOQUEADOR] B2 — Menores de idade sem consentimento do responsável
- **Onde:** cadastro do atleta aceitava qualquer data de nascimento (há faixas infantis no catálogo).
- **Risco:** LGPD art. 14 (dados de crianças e adolescentes: consentimento específico de um dos pais e melhor
  interesse). O app trata nascimento, sexo, peso, foto e presença física de menores.
- **Correção aplicada:** atleta com menos de 18 anos só se cadastra marcando "sou o responsável legal ou tenho a
  autorização dele"; a API exige `guardian_consent` e grava `guardian_consent_at`. Peso/idade de menores deixaram
  de ser visíveis para academias sem vínculo (A6).

### [ALTO] A5 — Exportação para o Databricks com a localização exata do atleta
- **Onde:** `backend/scripts/sync_databricks.py` (tabelas `athletes.home_latitude/longitude` e
  `checkins.checkin_latitude/longitude`).
- **Risco:** endereço de casa e ponto exato de presença saíam, ligados ao `athlete_id` e ao nome, para um operador
  externo. Viola minimização (art. 6º, III) e amplia o dano em caso de vazamento.
- **Correção aplicada:** coordenadas pessoais saem arredondadas para 2 casas (~1 km). Coordenadas de academias
  continuam exatas.

### [MÉDIO] M7 — Denúncias sem fila de moderação
- **Onde:** `POST /reports` grava em `content_reports`, mas não há painel nem alerta, e o `target_id` não é validado.
- **Risco:** Apple (guideline 1.2) e Google exigem agir sobre denúncias; sem processo, conteúdo abusivo fica no ar.
- **Correção pronta:** no mínimo, avisar a moderação a cada denúncia (e-mail para `PRIVACY_CONTACT_EMAIL`) e
  validar se o alvo existe; depois, uma rota administrativa para ocultar foto/usuário.

### [MÉDIO] M8 — Guarda dos registros de acesso (Marco Civil art. 15)
- Provedor de aplicação deve guardar IP + data/hora por 6 meses. Hoje depende do log padrão do Docker.
- **Correção pronta (compose):**
  ```yaml
  logging:
    driver: json-file
    options: { max-size: "50m", max-file: "40" }
  ```
  e exportar/arquivar os logs do Caddy por 6 meses.

### [MÉDIO] M9 — Ponto do check-in GPS guardado sem prazo
- `attendances.checkin_location` não é lido por nenhuma tela. Definir retenção (ex.: apagar após 90 dias num job)
  ou guardar só a distância até a academia.

### [MÉDIO] M10 — Sexo de atletas (inclusive menores) aparece na lista de presença para qualquer usuário logado
- `list_attendees` mostra `sex` para todos. Avaliar mostrar só para a academia dona do treino.

### [OK]
- Exclusão de conta no app (`/me/delete`) com senha, liberação de vagas, cascata no banco e remoção das fotos no
  storage (art. 18, VI).
- Bloqueio bidirecional nas fotos, na lista de presença e no "Eu vou".
- Denúncia e bloqueio disponíveis no app; mural só para quem fez check-in.
- O app não intermedeia pagamento (Pix direto com a academia), o que reduz obrigações de CDC/PCI.
- Textos de permissão de localização, câmera e fotos explicam a finalidade (`app.json`).

## 4. Especialista 3 — Monitoramento & Erros em Tempo Real

### [ALTO] A3 — GPS do atleta e tokens gravados no log de acesso
- **Onde:** log do uvicorn grava a URL inteira: `?lat=..&lng=..` em `/occurrences/map`, `/search`,
  `/gyms/nearby`, `/gyms/directory`; `?token=` no upload local.
- **Risco:** o histórico de onde cada atleta abriu o app fica no `docker logs` (e em qualquer ferramenta que
  receba esses logs), um dado pessoal sensível no contexto e um token reutilizável dentro da validade.
- **Correção aplicada:** `backend/app/core/logging.py` troca `lat`, `lng`, `bbox`, `token`, `code`, senhas e
  `Bearer` por `***` antes de escrever (testado com o uvicorn real:
  `GET /api/v1/gyms/nearby?lat=***&lng=***`).

### [ALTO] A4 — Código de redefinição de senha e e-mail completo no log de produção
- **Onde:** `backend/app/services/mailer.py` (sem `SMTP_HOST`, o corpo do e-mail ia para o log).
- **Risco:** quem lê o log (ou um serviço de logs) troca a senha de qualquer conta.
- **Correção aplicada:** em produção o log diz só que o e-mail não saiu, com o e-mail mascarado (`a***@x.com`).

### [ALTO] A8 — `/health` respondia "ok" com o banco fora
- **Onde:** `backend/app/main.py`.
- **Risco:** o healthcheck do Docker e qualquer monitor externo marcam a API como saudável enquanto todas as
  rotas devolvem 500.
- **Correção aplicada:** `/health` faz `SELECT 1` (timeout 3 s) e devolve `503 {"status":"degraded"}` se falhar.

### [ALTO] A9 — Sem alerta de erro em tempo real nem contexto nos 500
- **Correção aplicada:** middleware com `X-Request-ID`, log do erro com método/rota/id (sem dados pessoais) e
  resposta 500 com o `request_id`. Sentry opcional por `SENTRY_DSN` (SDK 3.x, sem PII por padrão; se falhar ao
  iniciar, a API sobe mesmo assim).
- **Pendente da sua parte:** criar o projeto no Sentry e preencher `SENTRY_DSN`; cadastrar um monitor externo
  (UptimeRobot/BetterStack) em `https://combatepoint.autonflow.com.br/health`.

### [MÉDIO] M11 — App sem relatório de falhas
- Recomendado `@sentry/react-native` no build de loja para ver crashes por versão.

### [MÉDIO] M12 — Jobs do agendador falham só no log
- `app/jobs/scheduler.py` registra exceções, mas ninguém é avisado. Com `SENTRY_DSN`, essas exceções passam a
  chegar no Sentry.

### [OK]
- Push e e-mail com timeout e falha isolada (não derrubam a requisição).
- Healthcheck do Docker já configurado no compose; restart `unless-stopped`.

## 5. Plano de Ação Priorizado

1. **Feito neste commit:** B1, B2, A1–A9, M1, M2 (API), M3 (login).
2. **Antes de atualizar a VPS:** conferir que o `JWT_SECRET` do `.env.prod` tem 32+ caracteres (senão a API não
   sobe), preencher `LEGAL_CONTROLLER` e `PRIVACY_CONTACT_EMAIL`, e de preferência `SENTRY_DSN`.
3. Revisão jurídica dos textos em `/legal/termos` e `/legal/privacidade`.
4. Monitor externo no `/health` com alerta por e-mail/WhatsApp.
5. M7 moderação de denúncias (exigência das lojas).
6. M8 retenção de logs de acesso por 6 meses; M2 HSTS no Caddy.
7. M4 validação de assinatura/EXIF no upload; M9 retenção do ponto de check-in; M10 sexo na lista de presença.
8. M11 Sentry no app; M6 URL HTTPS no build de loja.

## Verificação

- Backend: `ruff check` e `ruff format --check` limpos; `pytest` 151 passaram (11 novos em
  `tests/test_auditoria_pre_deploy.py`).
- App: `tsc --noEmit` e `eslint` limpos; `jest` 118 passaram.
- Teste manual: uvicorn local com log real redigido; `/health` 200 com banco e 503 sem banco; produção recusa
  subir com segredo padrão.
