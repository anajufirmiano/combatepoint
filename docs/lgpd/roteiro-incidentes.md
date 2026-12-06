# Roteiro de resposta a incidente de dados — CombatePoint

> Base: LGPD art. 48 e Resolução CD/ANPD nº 15/2024 (Regulamento de Comunicação de
> Incidente de Segurança). Este roteiro é operacional e **não substitui um advogado**:
> num incidente real, chame um assim que possível.

## 0. O que conta como incidente

Qualquer evento confirmado que afete a **confidencialidade, integridade ou disponibilidade**
de dados pessoais. Exemplos no CombatePoint: vazamento do banco (backup exposto, VPS invadida),
`.env.prod` publicado, `JWT_SECRET` ou senha do Postgres vazados, fotos acessíveis por quem
não deveria, conta de e-mail do Apps Script invadida, perda do banco sem backup.

## 1. Primeira hora: conter

1. **Anote a hora em que você ficou sabendo.** O prazo de 3 dias úteis conta a partir daí.
2. Se o ataque ainda está acontecendo, tire a API do ar:
   `docker compose --env-file backend/.env.prod -f docker-compose.prod.yml stop api`
3. Troque os segredos que podem ter vazado (no `backend/.env.prod` da VPS) e suba de novo:
   - `JWT_SECRET` (novo, `openssl rand -hex 32`): derruba todas as sessões e invalida
     códigos de senha e links de upload em aberto;
   - `POSTGRES_PASSWORD` (troque também dentro do Postgres com `ALTER ROLE`);
   - `EMAIL_WEBHOOK_SECRET` (e a propriedade `SECRET` do Apps Script);
   - `S3_ACCESS_KEY`/`S3_SECRET_KEY`, `DATABRICKS_TOKEN`, `EXPO_ACCESS_TOKEN`, se usados;
   - senha da VPS / chaves SSH, se o acesso ao servidor foi o problema.
4. **Guarde as provas antes de apagar qualquer coisa:** `docker logs`, logs do Nginx,
   `journalctl`, lista de arquivos alterados. Copie para fora da VPS.

## 2. Até 24 horas: entender

Responda por escrito (isso vira o registro do incidente):

- O que aconteceu, quando começou, quando foi descoberto e como.
- Quais dados: e-mail, nome, data de nascimento, sexo, peso, fotos, presenças, IP de aceite,
  área de aviso (centro/raio)… Senhas **não** saem em claro (hash Argon2), mas trate como
  possível se o banco inteiro vazou e peça troca de senha.
- Quantas pessoas, e **se há menores de 18 anos** (o app tem atletas menores). Consulta:
  ```sql
  SELECT count(*) AS total,
         count(*) FILTER (WHERE a.birth_date > now() - interval '18 years') AS menores
  FROM users u LEFT JOIN athlete_profiles a ON a.user_id = u.id;
  ```
- O que já foi feito para conter e o que falta.

## 3. Decidir se precisa comunicar

Comunique à ANPD **e** às pessoas afetadas quando o incidente **puder causar risco ou dano
relevante**. Pela Resolução 15/2024, isso acontece quando ele pode afetar significativamente
interesses e direitos fundamentais **e** envolve pelo menos um destes: dados sensíveis, dados
de **crianças, adolescentes** ou idosos, dados financeiros, dados de autenticação, dados
protegidos por sigilo ou dados em larga escala.

No CombatePoint, quase todo vazamento do banco envolve dados de adolescentes e dados de
autenticação. **Na dúvida, comunique.** Se decidir não comunicar, registre o motivo.

## 4. Até 3 dias úteis: comunicar

**ANPD:** pelo formulário de comunicação de incidente no site da ANPD (gov.br/anpd), com:
descrição, dados e pessoas afetadas, medidas de segurança que existiam, riscos, medidas
tomadas e por tomar, e o contato do encarregado. Se não tiver tudo em 3 dias úteis, mande o
que tiver e complemente depois (a resolução permite).

**Pessoas afetadas:** e-mail individual (mesmo webhook do app) em linguagem simples:

> Assunto: Aviso de segurança sobre sua conta no CombatePoint
>
> Olá, [nome]. Em [data], identificamos [o que aconteceu, em uma frase]. Os dados envolvidos
> foram: [lista]. Sua senha [não foi / pode ter sido] exposta. Já fizemos: [medidas].
> Recomendamos que você: [trocar a senha no app; desconfiar de e-mails pedindo código].
> Dúvidas: anajuliafirmiano1@gmail.com. Ana Júlia Ferreira Firmiano (CombatePoint).

Para menores de 18 anos, o aviso vai para o e-mail da conta (que, no caso de criança, é do
responsável que fez o cadastro).

## 5. Depois

- Corrija a causa e anote o que mudou.
- **Guarde o registro do incidente por pelo menos 5 anos**, mesmo que não tenha comunicado.
- Se a ANPD pedir complementos, responda no prazo indicado por ela.

## Contatos

| Papel | Nome | Contato |
|---|---|---|
| Controladora | Ana Júlia Ferreira Firmiano (pessoa física, sem CNPJ/MEI nesta fase), Itaboraí, RJ | anajuliafirmiano1@gmail.com · telefone/WhatsApp: com a controladora (fora do repositório) |
| Encarregada / privacidade | Ana Júlia Ferreira Firmiano | anajuliafirmiano1@gmail.com · telefone/WhatsApp: com a controladora (fora do repositório) |
| Advogado(a) | Ainda não contratado(a) nesta fase | Num incidente, procurar advogado(a) de proteção de dados (OAB/RJ) logo na primeira hora |
| Suporte da VPS | DigitalOcean, LLC | Painel da DigitalOcean → Support (cloud.digitalocean.com/support) · abuso: abuse@digitalocean.com |
