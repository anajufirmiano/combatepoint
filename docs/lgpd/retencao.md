# Prazos de guarda dos dados — CombatePoint

Fonte da verdade no código: `backend/app/services/retention.py` (roda uma vez por dia com
`ENABLE_SCHEDULER=true`). A Política de Privacidade (`/legal/privacidade`) mostra a mesma
tabela, montada a partir desse arquivo.

| Dado | Prazo | Como é apagado |
|---|---|---|
| Conta, perfil, academias, treinos, presenças, fotos, favoritos, bloqueios | Enquanto a conta existir | Na hora, quando a pessoa usa **Excluir conta** (cascata no banco + fotos do storage) |
| Histórico de aceites (`consent_records`) | Enquanto a conta existir | Junto com a conta |
| Cadastro que nunca confirmou o e-mail | 30 dias | Job diário |
| Códigos de 6 dígitos (senha e e-mail) | 15–30 min de validade | Job diário, 1 dia depois de vencer |
| Sessões (refresh tokens) | 30 dias | Job diário, 1 dia depois de vencer |
| Avisos da caixa de entrada | 180 dias | Job diário |
| Aparelho para push | 180 dias sem abrir o app | Job diário |
| Denúncias | 365 dias | Job diário |
| Localização de casa do atleta | **Não é mais guardada** | Coluna removida na migração 0010 |
| Ponto GPS do check-in | **Não é mais guardado** | Coluna removida na migração 0010 |
| Posição usada na busca e no mapa | Não é guardada | Usada só no cálculo |
| Registros de acesso (IP, data, hora) | **Mínimo de 6 meses** (Marco Civil, art. 15) | Ver abaixo |
| Cópias de segurança do banco | Ciclo do backup | Sobrescritas |
| Dados no Databricks (se usado) | Definir no Databricks | Cada exportação sobrescreve as tabelas |

## Registros de acesso: o que depende de você na VPS

O Marco Civil obriga a **guardar** IP, data e hora de acesso por 6 meses, em sigilo. Hoje eles
estão em dois lugares:

1. **Log da API no Docker**: o `docker-compose.prod.yml` agora gira o log por tamanho
   (40 arquivos de 50 MB). Isso só cobre 6 meses se o volume for baixo.
2. **Log do Nginx** na VPS: no Ubuntu/Debian, o `logrotate` padrão do Nginx guarda só
   **14 dias**. Mude em `/etc/logrotate.d/nginx`:
   ```
   rotate 190
   daily
   compress
   ```
   Depois de 6 meses e alguns dias, pode apagar: guardar além do necessário também é risco.

## Backups

Se houver backup do banco, defina um prazo (sugestão: 30 dias) e garanta que backups antigos
sejam apagados, para que uma conta excluída não fique para sempre num backup.
