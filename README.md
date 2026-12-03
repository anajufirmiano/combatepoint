# CombatePoint

> Nome oficial: **CombatePoint**, em caixa mista, com o símbolo **Tatame** (quatro tatames em giro ao redor de um quadrado âmbar). Identidade completa em [`docs/brand/BRAND_BOOK.md`](docs/brand/BRAND_BOOK.md). As pastas e identificadores internos (`combatspot`, `app.combatspot`) continuam com o nome antigo para não quebrar o Git nem a sessão de quem já instalou.

App **mobile** (Android e iOS) para encontrar e divulgar treinos livres de luta: Open Mat,
Sparring Aberto, Randori/Interclubes e Treino Conjunto, em Jiu-Jitsu, Luta-Livre Esportiva,
Judô, Muay Thai, Boxe, Taekwondo, Wrestling e MMA. Não há versão web.

```
combatspot/
├── backend/   # FastAPI + SQLAlchemy 2 (async) + GeoAlchemy2 + PostgreSQL/PostGIS
└── mobile/    # Expo + TypeScript + Expo Router (iOS e Android)   → ver mobile/README.md
```

## Rodando o backend

### Com Docker (recomendado)

```bash
docker compose up --build   # API + PostGIS; fotos ficam em disco (STORAGE_BACKEND=local)
# API em http://localhost:8000  ·  documentação interativa em http://localhost:8000/docs
docker compose exec api python -m scripts.seed_dev   # academias e treinos de exemplo no RJ
```

### Sem Docker (precisa de um PostgreSQL 16 com PostGIS rodando)

```bash
cd backend
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m scripts.seed_dev
uv run uvicorn app.main:app --reload
```

Contas do seed (senha `combatspot123`): `atleta@combatspot.dev`, `copa@combatspot.dev`,
`tijuca@combatspot.dev`, `barra@combatspot.dev`.

### Testes

Os testes rodam contra um PostGIS de verdade (as consultas geográficas não dá para simular).
Eles criam o banco `combatspot_test` do zero e aplicam a migração a cada execução.

```bash
cd backend
uv run pytest            # usa TEST_DATABASE_URL, padrão: localhost:5432/combatspot_test
uv run ruff check . && uv run ruff format --check .
```

## Produção (VPS)

Arquivos: `docker-compose.prod.yml`, `backend/.env.prod.example` e `deploy/Caddyfile`.

```bash
cp backend/.env.prod.example backend/.env.prod   # preencha senha do banco, JWT, SMTP e domínio
docker compose --env-file backend/.env.prod -f docker-compose.prod.yml up -d --build
```

- Só o Caddy publica portas (80 e 443) e emite o HTTPS do `API_DOMAIN` sozinho. O DNS do domínio precisa apontar para a VPS antes.
- O Postgres/PostGIS e a API não publicam portas: o banco não é acessível de fora.
- Volumes persistentes: `pgdata` (banco) e `uploads` (fotos, com `STORAGE_BACKEND=local`). Inclua os dois no backup.
- A API roda as migrações (`alembic upgrade head`) a cada subida.
- `PASSWORD_RESET_DEBUG=false` sempre em produção; o código de redefinição vai só por e-mail (SMTP).

Backup rápido do banco:

```bash
docker compose -f docker-compose.prod.yml exec db pg_dump -U combatepoint combatepoint > backup.sql
```

## Exportação para o Databricks

`backend/scripts/sync_databricks.py` lê o banco e envia um `.parquet` por tabela para um
Volume do Unity Catalog, pela API do Databricks (só HTTPS de saída; o banco continua fechado).

| Arquivo no Volume | Origem |
| --- | --- |
| `users/` | `users` sem `password_hash` e sem e-mail |
| `athletes/`, `athlete_modalities/` | `athlete_profiles` (casa em `home_latitude`/`home_longitude`) e modalidades/graduação |
| `gyms/` | `gyms` com `latitude`/`longitude` (`ST_Y`/`ST_X`) e lista de modalidades, sem `pix_key` |
| `open_mats/`, `open_mat_occurrences/` | `events` e `event_occurrences`, sem o código do QR de check-in |
| `checkins/` | `attendances` (presenças; `did_check_in` indica check-in feito) |
| `photo_wall/` | `gallery_photos` + `media_assets` (mural de fotos) |
| `modalities/`, `modality_ranks/` | catálogos |

Cada arquivo fica em `<volume>/<tabela>/<tabela>.parquet`, é sobrescrito a cada execução e traz
a coluna `_exported_at`. Tokens (refresh, push, redefinição de senha) não são exportados.

Antes da primeira execução, crie o Volume no Databricks (SQL):

```sql
CREATE SCHEMA IF NOT EXISTS workspace.combatepoint;
CREATE VOLUME IF NOT EXISTS workspace.combatepoint.landing;
```

No Docker (a imagem da API já traz `pandas`, `pyarrow` e `databricks-sdk`, e o compose
repassa as variáveis `DATABRICKS_*` do `backend/.env` para o container `api`):

```bash
docker compose up -d --build api
docker compose exec api uv run python scripts/sync_databricks.py
```

`DATABRICKS_HOST` é só o endereço do workspace (`https://dbc-....cloud.databricks.com`); se vier
a URL copiada do navegador (`/settings/...?o=...`), o script usa só o domínio.

Fora do Docker (usa a `DATABASE_URL` e as variáveis `DATABRICKS_*` do `backend/.env`):

```bash
cd backend
uv run --env-file .env --group databricks python -m scripts.sync_databricks
uv run --env-file .env --group databricks python -m scripts.sync_databricks --dry-run var/export  # só grava local
uv run --env-file .env --group databricks python -m scripts.sync_databricks --tables gyms checkins
```

Na VPS (preencha `DATABRICKS_HOST` e `DATABRICKS_TOKEN` no `backend/.env.prod`):

```bash
docker compose --env-file backend/.env.prod -f docker-compose.prod.yml run --rm databricks-sync
```

No Databricks, leia com `SELECT * FROM read_files('/Volumes/workspace/combatepoint/landing/gyms/')`.

## Rodando o app

Veja [mobile/README.md](mobile/README.md). Resumo: suba o backend, depois

```bash
cd mobile && npm install
EXPO_PUBLIC_API_URL=http://<IP-do-computador-na-rede>:8000 npx expo start
```

e abra com o Expo Go no celular.

## Endpoints

| Área | Endpoints (`/api/v1`) |
|---|---|
| Autenticação | `POST /auth/register` (nome, e-mail, senha, perfil), `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/password/forgot` e `/auth/password/reset` (código de 6 números por e-mail; sem SMTP vai para o log, e com `PASSWORD_RESET_DEBUG=true` volta na resposta) |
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

## Regras da Fase 2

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
