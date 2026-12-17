# Rotinas automáticas

As rotinas ficam registradas em `src/shared/lib/rotinas.ts`. O próprio servidor
agenda todas ao subir (`src/instrumentation.ts`).

## Rodar à mão (tela Rotinas automáticas, só DEV)

No menu **Desenvolvimento › Rotinas automáticas** (`/rotinas`), o DEV:

- vê se o agendamento está ligado neste servidor e quando será a próxima execução;
- vê a **prévia**, ou seja, quais chamados a rotina encerraria agora, sem alterar nada;
- clica em **Rodar agora** para executar fora do horário (pede confirmação);
- vê as **últimas execuções**: quando, se foi agendada ou manual (e por quem),
  quantos chamados foram encerrados e quanto tempo levou.

Toda execução, agendada ou manual, fica gravada na auditoria
(`entidade = 'rotina'`, `acao = 'execucao'`), inclusive quando dá erro.
Se a rotina já estiver rodando, uma segunda execução é recusada. Rodar à mão
funciona mesmo com o agendamento desligado (por exemplo, em `ENVIRONMENT=local`).

Para criar uma rotina nova, acrescente um item em `ROTINAS` com `previa` e
`executar`. Ela aparece sozinha na tela e no agendamento.

## Encerramento de chamados sem avaliação

Todo dia às **03:00 (horário de Brasília)** o próprio servidor do sistema conclui
os chamados que estão em **Aguardando avaliação** há **6 meses ou mais**, contados
do fim do serviço (`servicos.data_fim`).

Para cada chamado encerrado:

- o serviço fica como avaliado (aprovado) com a observação
  *"Sem avaliação por parte do autor do chamado - encerrado face ao tempo decorrido."*;
- o chamado vai para **Concluído**, e o histórico de status registra a mudança sem
  usuário (`usuario_id` nulo, ou seja, foi o sistema);
- fica uma linha na auditoria (`acao = 'encerramento_automatico'`);
- na tela, o histórico mostra "Encerrado pelo sistema: 6 meses sem avaliação";
- no painel, **não conta como aprovação** do solicitante.

Ficam de fora os chamados com um serviço ainda sem data de fim ou finalizado há
menos de 6 meses. O prazo e o texto estão em `src/lib/chamado.ts`
(`MESES_SEM_AVALIACAO`, `OBS_SEM_AVALIACAO`); a rotina, em
`src/shared/lib/encerramento-automatico.ts`.

**Liga e desliga** pelo `.env`:

| Situação | Comportamento |
|---|---|
| `ENVIRONMENT` diferente de `local` (servidor) | ligada |
| `ENVIRONMENT=local` (máquina de desenvolvimento) | desligada, para não mexer na cópia do banco |
| `ENCERRAMENTO_AUTOMATICO=off` | desligada em qualquer ambiente |
| `ENCERRAMENTO_AUTOMATICO=on` | ligada em qualquer ambiente |

Na primeira execução depois da implantação devem ser encerrados de uma vez todos
os chamados antigos que se encaixam na regra (na cópia de produção de dezembro
de 2026, eram 86 dos 118 que aguardavam avaliação). Cada execução que encerra
algum chamado também escreve no log do pm2 (`pm2 logs dsup`) a quantidade e os
números dos chamados.

Se houver mais de uma instância do servidor, a rotina roda em todas, mas cada
chamado é encerrado uma única vez.
