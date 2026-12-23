# CombatePoint

**CombatePoint** é um app mobile (Android e iOS) para encontrar e divulgar **treinos livres de
luta**: Open Mat, Sparring Aberto, Randori/Interclubes e Treino Conjunto, em Jiu-Jitsu, Luta Livre
Esportiva, Judô, Wrestling, Muay Thai, Boxe, Taekwondo e MMA.

- **Atletas** acham treinos no mapa e na agenda, confirmam presença ("Eu vou"), fazem check-in
  por GPS ou QR code e postam fotos no mural.
- **Academias** cadastram o espaço, publicam treinos (avulsos ou semanais), aprovam
  participantes, mostram o QR de check-in e definem taxa de visitante.
- Os dados (sem informações sensíveis) vão para o **Databricks** para análise.

Identidade visual (símbolo **Tatame**, cores e tipografia): [`docs/brand/BRAND_BOOK.md`](docs/brand/BRAND_BOOK.md).
Alguns identificadores internos ainda usam o nome antigo (`combatspot`) para não quebrar
instalações e bancos existentes.

## Arquitetura

```
 ┌──────────────────────┐   HTTPS / JSON    ┌───────────────────────┐   SQL    ┌──────────────────────┐
 │  App mobile (Expo)   │ ────────────────► │   API FastAPI         │ ───────► │ PostgreSQL + PostGIS │
 │  React Native + TS   │ ◄──────────────── │   (Docker, uvicorn)   │ ◄─────── │ (geografia, índices) │
 └──────────────────────┘                   └───────────┬───────────┘          └──────────┬───────────┘
        push (Expo) ◄── jobs do agendador ──────────────┘                                 │
                                                                                          │ leitura
                                               ┌──────────────────────────────┐           │
                                               │ scripts/sync_databricks.py   │ ◄─────────┘
                                               │ (.parquet por tabela)        │
                                               └──────────────┬───────────────┘
                                                              │ HTTPS (Files API)
                                               ┌──────────────▼───────────────┐
                                               │ Databricks · Unity Catalog   │
                                               │ /Volumes/workspace/          │
                                               │   combatepoint/landing/      │
                                               └──────────────────────────────┘
```

| Camada | Tecnologia |
| --- | --- |
| App | Expo SDK 58, React Native, TypeScript, Expo Router, React Query, Zustand, react-native-maps |
| API | Python 3.13, FastAPI, SQLAlchemy 2 (async), GeoAlchemy2, Alembic, Pydantic, `uv` |
| Banco | PostgreSQL 16 + PostGIS 3.4 (pontos em `geography`, índices GIST) |
| Fotos | Disco local (`STORAGE_BACKEND=local`) ou S3 / Cloudflare R2 |
| Dados | Exportação Parquet para um Volume do Unity Catalog (Databricks) |
| Infra | Docker Compose; em produção, proxy reverso com HTTPS na frente da API |

## Estrutura de pastas

```
combatepoint/
├── backend/                  API (FastAPI) e tudo do servidor
│   ├── app/                  código da API
│   │   ├── api/v1/           rotas HTTP (/api/v1/...)
│   │   ├── core/             configuração, segurança (JWT, senhas)
│   │   ├── db/               conexão com o banco
│   │   ├── models/           tabelas (SQLAlchemy)
│   │   ├── schemas/          formatos de entrada e saída (Pydantic)
│   │   ├── services/         regras de negócio (cadastro, treinos, check-in, fotos...)
│   │   ├── repositories/     consultas mais complexas (busca geográfica)
│   │   └── jobs/             tarefas agendadas (datas dos treinos, push)
│   ├── alembic/              migrações do banco (versions/0001...0011)
│   ├── scripts/              seed_dev.py (dados de exemplo) e sync_databricks.py (exportação)
│   ├── tests/                testes automáticos (pytest, contra PostGIS de verdade)
│   ├── Dockerfile            imagem da API (inclui as dependências do Databricks)
│   ├── .env.example          modelo de configuração local
│   └── .env.prod.example     modelo de configuração de produção
├── mobile/                   app (Expo / React Native)  → detalhes em mobile/README.md
│   ├── src/app/              telas (cada arquivo é uma rota)
│   ├── src/components/       peças de interface reutilizáveis
│   ├── src/api/              cliente da API, catálogo embutido, consultas (React Query)
│   ├── src/lib/              funções de apoio (datas, formulários, mapa, push...)
│   ├── src/stores/           estado global (sessão, filtros)
│   ├── src/__tests__/        testes do app (jest)
│   ├── assets/               ícones e splash
│   └── scripts/              gerador de ícones
├── brand-kit/                kit da marca pronto para uso (PNG, SVG) e o script que o gera
├── deploy/                   proxy HTTPS (Caddyfile) e webhook de e-mail (email-webhook.gs)
├── docs/
│   ├── auditoria/            auditoria pré-deploy
│   ├── brand/                manual da marca e logos em SVG
│   ├── lgpd/                 checklist, fornecedores, licenças, retenção e incidentes
│   └── pre-publicacao-lojas.md   checklist para Google Play e App Store
├── .github/workflows/        CI: testes do backend e do app a cada push
├── docker-compose.yml        ambiente local (API + PostGIS)
├── docker-compose.nginx.yml  complemento do de produção, para VPS que já usa Nginx
└── docker-compose.prod.yml   produção (API + PostGIS + proxy + exportação Databricks)
```

## Rodando localmente

### Backend com Docker (recomendado)

```bash
cp backend/.env.example backend/.env    # ajuste o que precisar (opcional)
docker compose up -d --build            # API + PostGIS, migrações rodam ao subir
docker compose exec api uv run python scripts/seed_dev.py   # academias e treinos de exemplo no RJ
```

API em `http://localhost:8000`, documentação interativa em `http://localhost:8000/docs`.
O compose lê `backend/.env.example` e, por cima, o `backend/.env` (se existir).

Contas do seed (senha `combatspot123`): `atleta@combatspot.dev` (atleta) e
`copa@combatspot.dev`, `tijuca@combatspot.dev`, `barra@combatspot.dev` (academias).

### Backend sem Docker (precisa de PostgreSQL 16 com PostGIS)

```bash
cd backend
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m scripts.seed_dev
uv run uvicorn app.main:app --reload
```

### App mobile

```bash
cd mobile
npm install
npx expo start          # abra no Expo Go (Android) ou pela câmera (iPhone)
```

O endereço da API vem de `EXPO_PUBLIC_API_URL` (arquivo `mobile/.env`, fora do Git). Para a
API local use o IP do computador na rede, por exemplo `http://192.168.0.10:8000` (`localhost`
não funciona no celular; no emulador Android use `http://10.0.2.2:8000`). Se existir um
`mobile/.env.local`, ele tem prioridade sobre o `.env`. Mais detalhes em [mobile/README.md](mobile/README.md).

O cadastro já traz o catálogo de modalidades e graduações embutido (`mobile/src/api/catalog.ts`),
e toda chamada à API tem tempo limite de 15 s: sem rede, o app mostra um erro em vez de ficar
carregando para sempre.

### Testes

```bash
# Backend (cria o banco combatspot_test do zero a cada execução)
docker compose exec -e TEST_DATABASE_URL=postgresql+asyncpg://combatspot:combatspot@db:5432/combatspot_test api uv run pytest -q
cd backend && uv run ruff check . && uv run ruff format --check .

# App
cd mobile && npm run typecheck && npm run lint && npm test
```

O GitHub Actions roda as duas suítes a cada push (`.github/workflows/`).

## Produção (VPS)

Na VPS o projeto fica em `/opt/combatepoint`. Arquivos: `docker-compose.prod.yml`,
`backend/.env.prod.example` e `deploy/Caddyfile`.

```bash
cp backend/.env.prod.example backend/.env.prod   # preencha banco, JWT, SMTP, domínio e Databricks
docker compose --env-file backend/.env.prod -f docker-compose.prod.yml up -d --build
```

- Só o proxy HTTPS publica portas (80 e 443). O Postgres/PostGIS e a API ficam na rede interna
  do Docker: o banco não é acessível de fora.
- A API roda as migrações (`alembic upgrade head`) a cada subida.
- Volumes persistentes: `pgdata` (banco) e `uploads` (fotos). Inclua os dois no backup.
- `PASSWORD_RESET_DEBUG=false` sempre em produção; os códigos de redefinição de senha e de confirmação do e-mail vão só por e-mail.
- E-mail configurado: `EMAIL_WEBHOOK_URL` + `EMAIL_WEBHOOK_SECRET` (webhook HTTPS do Google Apps Script, modelo em `deploy/email-webhook.gs`, para VPS que bloqueia a porta 587) ou, sem webhook, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_STARTTLS` e `MAIL_FROM`. Sem e-mail ninguém confirma o cadastro e a conta nova não entra.

Backup do banco (guarde fora do repositório; `*.sql` está no `.gitignore`):

```bash
docker compose -f docker-compose.prod.yml exec db pg_dump -U combatepoint combatepoint > backup.sql
```

## Pipeline de dados (Databricks)

`backend/scripts/sync_databricks.py` lê o banco e envia um `.parquet` por tabela para um Volume do
Unity Catalog pela API do Databricks (só HTTPS de saída; o banco continua fechado). Cada arquivo
fica em `<volume>/<tabela>/<tabela>.parquet`, é sobrescrito a cada execução e traz a coluna
`_exported_at`.

| Arquivo no Volume | Origem |
| --- | --- |
| `users/` | usuários, sem `password_hash` e sem e-mail |
| `athletes/`, `athlete_modalities/` | perfil do atleta (casa em latitude/longitude) e graduações |
| `gyms/` | academias com latitude/longitude e modalidades, sem chave Pix |
| `open_mats/`, `open_mat_occurrences/` | treinos e cada data, sem o código do QR de check-in |
| `checkins/` | presenças (`did_check_in` indica check-in feito) |
| `user_milestones/` | conquistas de check-in: só `id`, `user_id`, `milestone_code`, `checkin_count`, `days_since_first_checkin` e `unlocked_at` |
| `photo_wall/` | mural de fotos |
| `modalities/`, `modality_ranks/` | catálogos |

Nunca saem do banco: senhas, refresh tokens, códigos de redefinição e de confirmação de e-mail, tokens de push, código do
QR de check-in, chave Pix e e-mail dos usuários.

Configuração (`backend/.env` ou `backend/.env.prod`):

```
DATABRICKS_HOST=https://dbc-xxxxxxxx-xxxx.cloud.databricks.com   # só o domínio do workspace
DATABRICKS_TOKEN=...                                              # nunca versione
DATABRICKS_VOLUME_PATH=/Volumes/workspace/combatepoint/landing
```

Antes da primeira execução, crie o Volume no Databricks (SQL):

```sql
CREATE SCHEMA IF NOT EXISTS workspace.combatepoint;
CREATE VOLUME IF NOT EXISTS workspace.combatepoint.landing;
```

Executar:

```bash
# Local (a imagem da API já traz pandas, pyarrow e databricks-sdk)
docker compose exec api uv run python scripts/sync_databricks.py
docker compose exec api uv run python scripts/sync_databricks.py --dry-run var/export   # só grava local
docker compose exec api uv run python scripts/sync_databricks.py --tables gyms checkins

# Produção (sob demanda ou pelo cron da VPS)
docker compose --env-file backend/.env.prod -f docker-compose.prod.yml run --rm databricks-sync
```

No Databricks: `SELECT * FROM read_files('/Volumes/workspace/combatepoint/landing/gyms/')`.

## Segurança

- Nenhum `.env`, `.env.prod`, chave, backup `.sql` ou token entra no Git (veja `.gitignore`).
  Só os modelos `*.env.example` são versionados.
- Senhas com Argon2; refresh token rotativo guardado como hash (reusar um token já trocado
  derruba todas as sessões do usuário).
- O token do Databricks fica só no `.env` da máquina que roda a exportação. Em produção,
  prefira o token de um service principal.

## Endpoints

| Área | Endpoints (`/api/v1`) |
|---|---|
| Autenticação | `POST /auth/register` (nome, e-mail, senha, perfil), `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/password/forgot` e `/auth/password/reset` (código de 6 números por e-mail; sem SMTP vai para o log fora de produção, e com `PASSWORD_RESET_DEBUG=true` volta na resposta). Confirmação do e-mail: o cadastro manda um código de 6 números (vale 15 min, 5 tentativas) e só `/auth/verify-email` devolve a sessão; `/auth/resend-verification` reenvia (1 por minuto, 429 com `Retry-After`) e `/auth/change-email` corrige o e-mail antes da confirmação. Login com e-mail não confirmado responde 403 com `X-Error-Code: email_not_verified`. Contas criadas antes da migração 0009 já ficam confirmadas |
| Conta | `GET /me`, `GET/PUT /me/athlete-profile`, `GET /me/gyms` |
| Catálogos | `GET /catalog/modalities` (com graduações), `GET /catalog/equipment` |
| Atletas | `GET /athletes/{id}` |
| Academias | `POST /gyms`, `GET /gyms/nearby`, `GET/PATCH /gyms/{id}` |
| Eventos | `POST/GET /gyms/{id}/events`, `GET/PATCH /events/{id}`, `POST /events/{id}/publish`, `POST /events/{id}/cancel` |
| Agenda e mapa | `GET /occurrences/search` (lista), `GET /occurrences/map` (um pin por academia), `GET /occurrences/{id}` |
| Datas avulsas | `POST /occurrences/{id}/cancel`, `PATCH /occurrences/{id}` (remarcar só esta data) |
| Presença | `POST/DELETE /occurrences/{id}/attendance` ("Eu vou"), `GET /occurrences/{id}/attendees`, `GET /me/attendances?scope=upcoming\|past` |
| Aprovação | `POST /attendances/{id}/approve`, `/reject`, `/remove` |
| Check-in | `POST /occurrences/{id}/check-in` (GPS ou QR), `GET /occurrences/{id}/checkin-code` (academia), `POST /attendances/{id}/check-in` (manual) |
| Fotos | `POST /uploads` → envio direto ao storage → `POST /uploads/{id}/complete`; `POST/GET /occurrences/{id}/photos`, `POST/GET /gyms/{id}/photos`, `DELETE /photos/{id}` |
| Favoritos | `PUT/DELETE /gyms/{id}/favorite`, `GET /me/favorites` |
| Notificações | `POST/DELETE /me/push-devices`, `GET/POST/PATCH/DELETE /me/notification-areas`, `GET /me/notifications`, `GET /me/notifications/unread-count`, `POST /me/notifications/read` |
| Moderação e conta | `POST /reports`, `GET/POST /me/blocks`, `DELETE /me/blocks/{user_id}`, `POST /me/delete` |

Filtros de `search` e `map`: `lat`/`lng` + `radius_km` **ou** `bbox` (área visível do mapa),
`date_from`/`date_to` (o app calcula Hoje, Amanhã e Esta semana no fuso do usuário),
`modality_ids`, `training_types`, `levels`, `price_type` (grátis ou day use), `access_mode`,
`shift` (morning, afternoon, evening) e `gym_id`.

## Decisões de modelagem

- **Regra x datas concretas.** `events` guarda a regra do treino (RRULE semanal, ex.: todo
  sábado). `event_occurrences` guarda cada data. O "Eu vou", o check-in e as fotos se ligam à
  data, não à série.
- **Janela móvel de 60 dias.** Ao publicar, o backend gera as datas dos próximos 60 dias. Um job
  (a cada 6 h com `ENABLE_SCHEDULER=true`, ou `python -m app.jobs.materialize_occurrences` via
  cron) estende a janela e marca treinos passados como encerrados.
- **Remarcar ou cancelar uma data não é desfeito pelo job.** Cada data guarda
  `original_starts_at`, a vaga que ela ocupa na regra; a unicidade é sobre esse campo.
- **Fuso por evento.** A expansão acontece no fuso do evento, então "15h" continua 15h locais.
- **Geografia.** Pontos em `geography(Point, 4326)` (distâncias em metros) com índices GIST em
  academias, eventos, datas, atletas e áreas de notificação. `event_occurrences` repete
  `gym_id` e `location` do evento para a busca do mapa sair de um único índice.
- **Áreas de notificação** guardam o círculo já calculado (`coverage`, coluna gerada com
  `ST_Buffer`), para que "quem avisar deste treino novo?" seja um `ST_Intersects` indexado.
- **Privacidade.** O peso aproximado do atleta só aparece para ele mesmo e para academias; a
  localização de casa só para ele mesmo.
- **Refresh token rotativo** guardado como hash. Reusar um token já trocado derruba todas as
  sessões daquele usuário.

## Regras de negócio

- **Vagas.** "Eu vou" e a aprovação travam a linha da data (`SELECT ... FOR UPDATE`), então
  duas pessoas não pegam a última vaga ao mesmo tempo. Cancelar ou ser removido libera a vaga.
- **Equipamentos.** Se o treino tem equipamento obrigatório, o atleta precisa confirmar
  (`equipment_ack`) que vai levar.
- **Check-in.** Abre 30 min antes e fecha no fim do treino. Por GPS exige estar a até 300 m;
  por QR compara o código da data. O check-in libera o atleta a postar fotos (até 10 por treino).
- **Fotos.** O app pede uma URL pré-assinada, envia a imagem direto ao S3/R2 e confirma; a API
  confere tamanho e tipo no storage antes de liberar. Com `STORAGE_BACKEND=local` a própria API
  faz o papel do bucket (dev e testes).
- **Notificações.** Cada aviso é gravado na caixa de entrada na mesma transação da ação. O envio
  de push sai depois, por um job a cada minuto (`ENABLE_SCHEDULER=true`), em lotes para a API do
  Expo; tokens que o Expo diz não existirem mais são apagados. Treino publicado avisa quem tem
  área de alerta cobrindo o local (com filtro de modalidade e tipo) e quem favoritou a academia,
  sem duplicar. Há lembrete 2 h antes para os confirmados.
- **Bloqueio** vale nos dois sentidos: some das listas de participantes e dos feeds de fotos,
  impede participar de treinos da academia e de receber avisos dela.
- **Exclusão de conta** exige a senha, libera as vagas que o atleta ocupava e apaga em cascata
  perfil, academias, eventos e fotos (inclusive os arquivos no storage).
