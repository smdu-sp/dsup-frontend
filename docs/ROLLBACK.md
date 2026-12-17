# Implantação e rollback da modernização

A modernização fica na branch `modernizacao`; a `main` continua sendo a versão
de produção atual. O teste em produção é feito trocando o servidor para a
branch `modernizacao`. Se precisar, o servidor volta para a `main` **sem perder
os chamados abertos nesse meio-tempo**.

O deploy é manual: o workflow do GitHub Actions (`.github/workflows/ci-cd.yml`)
ainda não está ativo no servidor.

## O que muda no banco

Cinco migrations, que só acrescentam:

| Migration | O que faz |
|---|---|
| `20261211120000_catalogo_servicos` | catálogo (categorias, subcategorias, solicitações), salas, anexos, histórico de status, auditoria; colunas novas em `ordens` e `servicos`; `ordens.tipo_id` passa a aceitar nulo; categoria dos chamados antigos deduzida do tipo; Telefonia desativada |
| `20261212090000_conversa_chamado` | mensagens do chamado |
| `20261212100000_reclassificacao` | `ordens.fora_catalogo` |
| `20261212110000_andares` | andares cadastrados (os já usados entram automaticamente); toda sala passa a ficar num andar cadastrado |
| `20261217120000_varias_salas` | `ordem_salas`: um chamado pode ficar ligado a mais de uma sala do mesmo andar; os chamados que já tinham sala entram com ela. A primeira sala continua em `ordens.sala_id` (e o texto em `ordens.sala` traz todas, "83B, 84") |

Os chamados novos abertos pelo catálogo não têm tipo antigo (`tipo_id` nulo).
A versão anterior exige tipo, então **não dá para só voltar o código**: o banco
também precisa voltar. O script de rollback cuida disso.

## Antes de implantar

- No `.env` do servidor, defina `UPLOAD_DIR`: uma pasta fora do projeto, que
  sobreviva a deploys e entre no backup. É lá que ficam os anexos (ver README).
- Os scripts fazem backup com `mysqldump` e usam `pm2`; os dois precisam estar
  instalados no servidor. Sem `mysqldump`, a implantação para antes de mexer no
  banco.
- Combine um horário: a aplicação fica alguns minutos fora do ar.

## Implantar (e atualizar durante o teste)

Na primeira vez, o servidor está numa versão que ainda não tem o script:

```bash
cd /var/www/dsup
git fetch origin
git checkout modernizacao
bash scripts/implantar.sh
```

Para as atualizações seguintes (novos commits na branch), basta rodar
`bash scripts/implantar.sh`. O script:

1. busca a branch no GitHub e recusa seguir se houver arquivo versionado
   alterado no servidor;
2. mostra a versão atual e a nova e pede que você digite `confirmo`;
3. para a aplicação (`pm2 stop dsup`);
4. troca o código e roda `npm ci`;
5. chama `scripts/deploy-migrate.sh`, que faz o backup completo do banco, roda
   `prisma migrate deploy`, confere o status e checa a integridade dos dados;
6. compila e sobe a aplicação.

O padrão é a branch `modernizacao`. Também aceita outra branch ou tag:
`bash scripts/implantar.sh main`.

## Rollback

```bash
cd /var/www/dsup
bash scripts/rollback-modernizacao.sh
```

O script mostra antes o que vai fazer e pede que você digite `confirmo`. Depois:

1. faz backup completo do banco (`backups/*.sql.gz`);
2. para a aplicação (`pm2 stop dsup`);
3. desfaz as migrations da modernização (`scripts/rollback-modernizacao.mjs`):
   - salva em `backups/rollback-modernizacao_<data>.json` tudo o que só existe
     na versão nova: catálogo, andares, salas, salas de cada chamado, mensagens, anexos, histórico de status,
     auditoria e a classificação dos chamados;
   - dá aos chamados abertos pelo catálogo o tipo antigo correspondente
     (Manutenção Elétrica → Elétrica, Manutenção Hidráulica → Hidráulica, o resto
     → Outros) e anota o caminho no início da descrição, por exemplo
     `[Catálogo: Manutenção Elétrica › Iluminação › Lâmpada queimada…]`;
   - remove as tabelas e colunas novas e tira as migrations do registro do Prisma;
4. volta o servidor para a branch `main`, roda `npm ci`, confere
   `prisma migrate status` e compila;
5. sobe a aplicação de novo.

Os chamados, atendimentos, materiais, pausas e usuários ficam como estão.

O script se recusa a voltar para uma versão que já tenha as migrations da
modernização, por exemplo uma `main` que já recebeu o merge. Nesse caso, use
`--ref pre-modernizacao`, a tag da versão que estava em produção antes.

Se algo falhar no meio, rode o rollback de novo: cada etapa do banco confere o
que já foi feito. Se o código já tiver voltado para a `main`, o script não
existe mais ali; recupere a pasta com `git checkout modernizacao -- scripts/`
e rode de novo. Como último recurso, `scripts/restore-db.sh` volta o backup
completo da etapa 1, mas perde o que foi gravado depois dele.

**O que não volta sozinho:**

- **Telefonia** continua desativada (decisão de 10/12/2026). Se precisar,
  reative pela tela de tipos.
- **Arquivos de anexos** continuam em `UPLOAD_DIR`; nada é apagado do disco.
- **O arquivo JSON** tem dados pessoais (mensagens, descrições). Guarde-o com o
  mesmo cuidado dos dumps em `backups/`, que não vão para o git.

## Voltar à modernização depois de um rollback

1. Implante de novo, com `git checkout modernizacao` e
   `bash scripts/implantar.sh`. As migrations rodam de novo; os chamados
   abertos na versão antiga entram com a categoria deduzida do tipo.
2. Devolva os dados salvos no rollback:
   ```bash
   source scripts/lib/load-env.sh .env
   node scripts/rollback-modernizacao.mjs --restaurar backups/rollback-modernizacao_<data>.json            # só mostra
   node scripts/rollback-modernizacao.mjs --restaurar backups/rollback-modernizacao_<data>.json --confirmo
   ```
   Isso traz de volta mensagens, anexos, andares, salas, histórico, auditoria, as edições
   do catálogo e a classificação dos chamados. Também tira a anotação
   `[Catálogo: …]` e o tipo deduzido, mas só dos chamados que não foram
   alterados depois do rollback.

## Quando o teste terminar

Para efetivar a modernização, faça o merge de `modernizacao` na `main` e deixe
o servidor na `main` (`bash scripts/implantar.sh main`). A partir daí,
`rollback-modernizacao.sh` só volta com `--ref pre-modernizacao`.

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

Os scripts de shell (`implantar.sh`, `rollback-modernizacao.sh`) tiveram a
sintaxe conferida, mas não rodaram de ponta a ponta: dependem de `pm2` e do
servidor.
