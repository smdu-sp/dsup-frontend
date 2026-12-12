# Implantação e rollback da modernização

A modernização (branch `modernizacao`) muda telas e banco. Este roteiro mostra
como implantar, testar em produção e, se precisar, voltar à versão anterior
**sem perder os chamados abertos nesse meio-tempo**.

## O que muda no banco

Três migrations, que só acrescentam:

| Migration | O que faz |
|---|---|
| `20261211120000_catalogo_servicos` | catálogo (categorias, subcategorias, solicitações), salas, anexos, histórico de status, auditoria; colunas novas em `ordens` e `servicos`; `ordens.tipo_id` passa a aceitar nulo; categoria dos chamados antigos deduzida do tipo; Telefonia desativada |
| `20261212090000_conversa_chamado` | mensagens do chamado |
| `20261212100000_reclassificacao` | `ordens.fora_catalogo` |

Os chamados novos abertos pelo catálogo não têm tipo antigo (`tipo_id` nulo).
A versão anterior exige tipo, então **não dá para só voltar o código**: o banco
também precisa voltar. O script de rollback cuida disso.

## Antes de implantar

1. No `.env` do servidor, defina `UPLOAD_DIR`: uma pasta fora do projeto, que
   sobreviva a deploys e entre no backup. É lá que ficam os anexos (ver README).
2. Confirme que a tag `pre-modernizacao` existe no GitHub e aponta para a versão
   em produção hoje (`8defb85`).
3. No servidor, faça um backup completo do banco:
   ```bash
   cd /var/www/dsup && bash scripts/backup-db.sh
   ```
   O deploy automático (CI) roda `prisma migrate deploy` sem fazer backup antes.

## Implantar

Abra um pull request de `modernizacao` para `main`. O CI roda typecheck, testes
de integração e build. Ao fazer o merge, o CI implanta: `git merge`,
`npm ci`, `prisma migrate deploy`, `npm run build` e `pm2 restart dsup`.

## Rollback

Se for preciso voltar à versão anterior:

**1. No servidor, banco e código:**

```bash
cd /var/www/dsup
bash scripts/rollback-modernizacao.sh
```

O script mostra antes o que vai fazer e pede que você digite `confirmo`. Depois:

1. faz backup completo do banco (`backups/*.sql.gz`);
2. para a aplicação (`pm2 stop dsup`);
3. desfaz as três migrations (`scripts/rollback-modernizacao.mjs`):
   - salva em `backups/rollback-modernizacao_<data>.json` tudo o que só existe
     na versão nova: catálogo, salas, mensagens, anexos, histórico de status,
     auditoria e a classificação dos chamados;
   - dá aos chamados abertos pelo catálogo o tipo antigo correspondente
     (Manutenção Elétrica → Elétrica, Manutenção Hidráulica → Hidráulica, o resto
     → Outros) e anota o caminho no início da descrição, por exemplo
     `[Catálogo: Manutenção Elétrica › Iluminação › Lâmpada queimada…]`;
   - remove as tabelas e colunas novas e tira as migrations do registro do Prisma;
4. volta o código para a tag `pre-modernizacao`, roda `npm ci`, confere
   `prisma migrate status` e compila;
5. sobe a aplicação de novo.

Os chamados, atendimentos, materiais, pausas e usuários ficam como estão.

Se algo falhar no meio, rode o script de novo: cada etapa do banco confere o
que já foi feito. Como último recurso, `scripts/restore-db.sh` volta o backup
completo da etapa 1, mas perde o que foi gravado depois dele.

**2. No GitHub, reverta o merge na `main`:**

```bash
git revert -m 1 <commit-do-merge>
git push origin main
```

Sem isso, o próximo push na `main` implanta a modernização de novo. O deploy
que esse push dispara só reconstrói o código anterior, porque o banco já voltou.

**O que não volta sozinho:**

- **Telefonia** continua desativada (decisão de 10/12/2026). Se precisar,
  reative pela tela de tipos.
- **Arquivos de anexos** continuam em `UPLOAD_DIR`; nada é apagado do disco.
- **O arquivo JSON** tem dados pessoais (mensagens, descrições). Guarde-o com o
  mesmo cuidado dos dumps em `backups/`, que não vão para o git.

## Voltar à modernização depois de um rollback

1. Implante de novo, revertendo o revert ou fazendo merge da versão corrigida.
   As migrations rodam de novo; os chamados abertos na versão antiga entram com
   a categoria deduzida do tipo.
2. No servidor, devolva os dados salvos no rollback:
   ```bash
   cd /var/www/dsup
   source scripts/lib/load-env.sh .env
   node scripts/rollback-modernizacao.mjs --restaurar backups/rollback-modernizacao_<data>.json            # só mostra
   node scripts/rollback-modernizacao.mjs --restaurar backups/rollback-modernizacao_<data>.json --confirmo
   ```
   Isso traz de volta mensagens, anexos, salas, histórico, auditoria, as edições
   do catálogo e a classificação dos chamados. Também tira a anotação
   `[Catálogo: …]` e o tipo deduzido, mas só dos chamados que não foram
   alterados depois do rollback.

## Como foi testado

Numa cópia do banco de desenvolvimento (que é cópia de produção), com dados de
teste simulados: chamados do catálogo sem tipo, sala, mensagem com anexo,
histórico, auditoria, chamado antigo reclassificado e catálogo editado.

- Depois do rollback, `prisma migrate diff` contra o `schema.prisma` da versão
  anterior não mostrou diferença nenhuma, e `prisma migrate status` com as
  migrations antigas deu "up to date". Os chamados continuaram todos lá.
- Depois de reaplicar as migrations e rodar `--restaurar`, o esquema ficou
  idêntico ao novo. Tabela por tabela, os dados ficaram iguais aos de antes do
  rollback; só diferiram os dados simulados.
- Rodar o rollback duas vezes, ou de novo depois de uma interrupção no meio,
  termina no mesmo estado.
