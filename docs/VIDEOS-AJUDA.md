# Vídeos de ajuda ("Como funciona")

As telas do solicitante (Chamados, Novo chamado e Detalhe do chamado) e as da
equipe técnica (Início, Chamados, Atendimento do chamado e Reclassificação) têm
um botão **Como funciona** no cabeçalho. Ele abre um passo a passo e um vídeo curto,
sem som e com legendas no próprio vídeo. Os textos ficam em `src/lib/guias.ts`
(os passos servem também de transcrição do vídeo) e os vídeos em `public/ajuda/`.

Os vídeos são **gravados automaticamente** com Playwright, num banco de
demonstração com **dados fictícios** (`dsup-demo`). Nunca grave com a cópia de
produção: o vídeo vai junto com o sistema e mostraria nomes e chamados reais.

## Quando regravar

Sempre que a tela mudar a ponto de o vídeo ficar diferente do que o usuário vê
(botões, textos, ordem dos passos). Se mudar o passo a passo, atualize também
`src/lib/guias.ts`.

## Como regravar (máquina de desenvolvimento)

Pré-requisitos: MySQL no container docker `mysql` e o `.env` local (o script usa
o usuário e a senha do `DATABASE_URL`, trocando só o banco para `dsup-demo`).

```bash
# 1. Recria o banco dsup-demo (apaga e cria de novo) com os dados fictícios
bash scripts/videos-ajuda/preparar-demo.sh

# 2. Sobe o next dev apontando para ele (pare antes outro next dev da pasta)
DATABASE_URL="$(node -e "require('dotenv').config({quiet:true});const u=new URL(process.env.DATABASE_URL);u.pathname='/dsup-demo';console.log(u.toString())")" npx next dev --port 3001

# 3. Em outro terminal, grava todos os vídeos em public/ajuda (ou só os que passar)
node scripts/videos-ajuda/gravar.cjs public/ajuda
node scripts/videos-ajuda/gravar.cjs public/ajuda detalhe-chamado
```

| Vídeo | Tela | Quem aparece logado |
|---|---|---|
| novo-chamado, lista-chamados, detalhe-chamado | telas do solicitante | Maria Exemplo (`demo.usuario`) |
| inicio-equipe, lista-equipe, atendimento, reclassificacao | telas da equipe | João Técnico (`demo.tecnico`) |

A tela escolhe o guia pelo perfil: em Chamados e no detalhe do chamado, quem não
é USR vê o guia da equipe.

A gravação muda os dados (abre e atende chamados, envia mensagem e avaliação, reclassifica). Para
gravar de novo, rode o passo 1 antes. No fim, pode apagar o banco:
`docker exec mysql mysql -u... -e 'DROP DATABASE \`dsup-demo\`'`.

O roteiro de cada vídeo (cliques, textos digitados e legendas) está em
`scripts/videos-ajuda/gravar.cjs`; os dados, em `scripts/videos-ajuda/dados-demo.cjs`.
O cursor, o efeito de clique e as legendas são desenhados na página durante a
gravação (o vídeo do Playwright não mostra o cursor).

Formato: WebM (VP8), 1280×720, 25–70 s, de 1,5 a 4,5 MB cada. Os navegadores
atuais (Chrome, Edge, Firefox) tocam direto; o vídeo só é baixado quando a
pessoa abre o "Como funciona".
