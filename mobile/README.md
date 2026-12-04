# CombatePoint — app mobile

Expo (SDK 58) + TypeScript + Expo Router. Só iOS e Android: não existe versão web.

## Rodando no celular (Expo Go)

1. Suba o backend (veja o README da raiz) e rode o seed para ter treinos de exemplo no Rio.
2. Descubra o IP do computador na rede Wi-Fi (ex.: `ipconfig getifaddr en0` no macOS,
   `ipconfig` no Windows). O celular precisa estar na mesma rede.
3. Rode:

   ```bash
   cd mobile
   npm install
   EXPO_PUBLIC_API_URL=http://192.168.0.10:8000 npx expo start
   ```

   No Windows (PowerShell): `$env:EXPO_PUBLIC_API_URL="http://192.168.0.10:8000"; npx expo start`.
4. Escaneie o QR code com o app **Expo Go** (Android) ou com a câmera (iPhone).

`localhost` não funciona no celular: ele aponta para o próprio aparelho. No emulador Android,
use `http://10.0.2.2:8000`.

**Fotos (galeria, foto de perfil e logo):** com `STORAGE_BACKEND=local`, o backend manda o
celular enviar o arquivo para `PUBLIC_BASE_URL`. Suba a API com o mesmo IP da rede, senão o
envio falha no celular:

```bash
PUBLIC_BASE_URL=http://192.168.0.10:8000 uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
```

No Windows (PowerShell): `$env:PUBLIC_BASE_URL="http://192.168.0.10:8000"` antes do uvicorn.

**Push:** o Expo Go no Android não recebe push. A caixa de avisos (sino) funciona normalmente;
para receber push no celular é preciso um *development build* (`npx eas-cli@latest build
--profile development`), que pede uma conta Expo gratuita e grava o `projectId` no `app.json`.
Sem esse `projectId` o app simplesmente não registra o aparelho.

Contas do seed (senha `combatspot123`): `atleta@combatspot.dev` (atleta) e
`copa@combatspot.dev`, `tijuca@combatspot.dev`, `barra@combatspot.dev` (academias).
Ou crie uma conta nova pelo app para ver o onboarding.

## Comandos

```bash
npm run typecheck   # tsc
npm run lint        # eslint (config do Expo)
npm test            # jest (jest-expo)
npm run api:types   # regenera src/api/schema.d.ts a partir de ../backend/openapi.json
```

Para atualizar o `openapi.json` depois de mudar a API:

```bash
cd backend && uv run python -c "import json; from app.main import app; print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))" > openapi.json
```

## Estrutura

```
src/
├── app/                 # rotas (Expo Router)
│   ├── (auth)/          # boas-vindas, login, cadastro
│   ├── onboarding.tsx   # perfil do atleta ou cadastro da academia, conforme o papel
│   ├── (tabs)/          # barra com 5 abas; cada papel vê as suas
│   │   ├── index.tsx    # mapa
│   │   ├── agenda.tsx   # Hoje / Amanhã / Esta semana / Próximas
│   │   ├── academias.tsx, ranking.tsx
│   │   ├── dashboard.tsx                  # só academia
│   │   └── profile.tsx
│   ├── occurrence/[id].tsx   # detalhe do treino, rota, quem vai, Eu vou/Solicitar/Cancelar
│   ├── attend/[id].tsx       # modal: checklist de equipamentos + mensagem
│   ├── gym/[id].tsx          # perfil da academia + favoritar
│   └── filters.tsx           # modal de filtros
├── api/        # cliente tipado (openapi-fetch) com tempo limite, hooks do React Query,
│               # catálogo de modalidades embutido (catalog.ts)
├── stores/     # sessão (refresh token no SecureStore) e filtros (zustand)
├── components/ # UI básica, cartão de treino, seletor de modalidades
├── hooks/      # localização
└── lib/        # datas, formatação, tema, rotas para Maps/Waze
```

## Decisões

- **Sessão:** o access token fica só em memória; o refresh token vai para o SecureStore
  (Keychain/Keystore). Num 401 o cliente renova uma única vez (mesmo com várias requisições
  ao mesmo tempo) e repete a chamada. Se o refresh falhar, a sessão é encerrada.
- **Rotas protegidas:** `Stack.Protected` decide entre login, onboarding e o app conforme a
  sessão e `profile_completed`.
- **Datas:** tudo no fuso do aparelho; o fuso também vai para a API (`tz`) para o filtro de turno.
- **Mapa:** começa ao redor da localização (ou do Rio, se ela for negada). Ao arrastar o mapa
  aparece "Buscar nesta área", que passa a buscar pela área visível (bbox).
- **Imagens:** antes de enviar, o app reduz (800 px para foto de perfil/logo, 1920 px na galeria)
  e comprime em JPEG. O envio usa a URL assinada que a API devolve (S3/R2 em produção).
- **Fotos:** a academia posta fotos oficiais (da academia ou de um treino); o atleta posta
  depois do check-in. O autor apaga a própria foto; a academia oculta qualquer uma da vitrine.
  Fotos de outras pessoas têm "Denunciar" e "Bloquear".
- **Mapas em build de produção:** no Expo Go funciona sem chave. Para gerar o app Android
  de loja será preciso uma chave do Google Maps (fase de publicação).
