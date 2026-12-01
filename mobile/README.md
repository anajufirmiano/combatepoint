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
│   ├── (tabs)/          # abas nativas; cada papel vê as suas
│   │   ├── index.tsx    # mapa
│   │   ├── agenda.tsx   # Hoje / Amanhã / Esta semana / Próximas
│   │   ├── trainings.tsx, favorites.tsx   # só atleta
│   │   ├── dashboard.tsx                  # só academia
│   │   └── profile.tsx
│   ├── occurrence/[id].tsx   # detalhe do treino, rota, quem vai, Eu vou/Solicitar/Cancelar
│   ├── attend/[id].tsx       # modal: checklist de equipamentos + mensagem
│   ├── gym/[id].tsx          # perfil da academia + favoritar
│   └── filters.tsx           # modal de filtros
├── api/        # cliente tipado (openapi-fetch), hooks do React Query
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
- **Mapas em build de produção:** no Expo Go funciona sem chave. Para gerar o app Android
  de loja será preciso uma chave do Google Maps (fase de publicação).
