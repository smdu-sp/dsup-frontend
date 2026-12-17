// Grava os vídeos de ajuda ("Como funciona") com dados FICTÍCIOS. Ver docs/VIDEOS-AJUDA.md.
// uso: node scripts/videos-ajuda/gravar.cjs [pasta-saida=public/ajuda] [nome-do-vídeo ...]
//   solicitante: novo-chamado, lista-chamados, detalhe-chamado
//   equipe:      inicio-equipe, atendimento, lista-equipe, reclassificacao
// Pré-requisito: next dev na porta 3001 usando o banco dsup-demo (scripts/videos-ajuda/preparar-demo.sh).
const { chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd()] }));
const fs = require('fs');
const path = require('path');
const out = process.argv[2] ?? 'public/ajuda';
const quais = process.argv.slice(3);
const base = 'http://localhost:3001';
const W = 1280, H = 720;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Cursor, clique e legenda desenhados na página (o vídeo do Playwright não mostra o cursor).
const overlay = () => {
  const montar = () => {
    if (document.getElementById('__cursor')) return;
    const st = document.createElement('style');
    st.textContent = `
      #__cursor{position:fixed;left:0;top:0;width:22px;height:22px;margin:-3px 0 0 -3px;z-index:2147483647;pointer-events:none;transition:transform .05s linear}
      #__cursor svg{filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))}
      .__clique{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #2563eb;z-index:2147483646;pointer-events:none;animation:__onda .55s ease-out forwards}
      @keyframes __onda{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}
      #__legenda{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);max-width:1040px;z-index:2147483647;pointer-events:none;
        background:rgba(15,23,42,.9);color:#fff;font:500 22px/1.35 system-ui,sans-serif;padding:12px 22px;border-radius:14px;text-align:center;
        box-shadow:0 6px 24px rgba(0,0,0,.25);transition:opacity .25s}
      #__legenda:empty{opacity:0}
      #__legenda b{color:#93c5fd;font-weight:700;margin-right:8px}
      nextjs-portal{display:none!important}`;
    document.head.appendChild(st);
    const c = document.createElement('div');
    c.id = '__cursor';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l16 9.5-7 1.6-3.6 6.9z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    const l = document.createElement('div');
    l.id = '__legenda';
    l.innerHTML = sessionStorage.getItem('__legenda') ?? '';
    document.body.appendChild(l);
    const pos = JSON.parse(sessionStorage.getItem('__pos') ?? '[640,360]');
    c.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
  };
  addEventListener('mousemove', (e) => {
    const c = document.getElementById('__cursor');
    if (c) c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    sessionStorage.setItem('__pos', JSON.stringify([e.clientX, e.clientY]));
  }, true);
  addEventListener('mousedown', (e) => {
    const o = document.createElement('div');
    o.className = '__clique';
    o.style.left = e.clientX + 'px';
    o.style.top = e.clientY + 'px';
    document.body.appendChild(o);
    setTimeout(() => o.remove(), 600);
  }, true);
  window.__legenda = (html) => {
    sessionStorage.setItem('__legenda', html);
    const l = document.getElementById('__legenda');
    if (l) l.innerHTML = html;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
  new MutationObserver(montar).observe(document.documentElement, { childList: true, subtree: false });
};

async function sessao(browser, login, aquecer) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const p = await ctx.newPage();
  await p.goto(base + '/login', { waitUntil: 'networkidle', timeout: 240000 });
  const aceitar = p.getByRole('button', { name: /aceitar todos/i });
  if (await aceitar.isVisible().catch(() => false)) await aceitar.click();
  await p.getByLabel('Usuário de rede').fill(login);
  await p.getByLabel('Senha de rede').fill('x');
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 });
  // Aquece as páginas (compilação do next dev) para não gravar carregamento.
  for (const u of aquecer) await p.goto(base + u, { waitUntil: 'networkidle', timeout: 240000 });
  const estado = await ctx.storageState();
  await ctx.close();
  return estado;
}

async function gravar(browser, estado, nome, roteiro) {
  const dir = path.join(out, '_tmp', nome);
  fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, storageState: estado, recordVideo: { dir, size: { width: W, height: H } } });
  await ctx.addInitScript(overlay);
  const p = await ctx.newPage();
  let n = 0;
  const legenda = async (texto, ms = 2600) => {
    n++;
    await p.evaluate((h) => window.__legenda(h), `<b>${n}</b>${texto}`);
    await espera(ms);
  };
  const semLegenda = () => p.evaluate(() => window.__legenda(''));
  const mover = async (loc) => {
    await loc.scrollIntoViewIfNeeded();
    let b = await loc.boundingBox();
    // Não clicar atrás da legenda (parte de baixo da tela): traz o alvo para o meio.
    if (b.y + b.height > H - 140) {
      await loc.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await espera(700);
      b = await loc.boundingBox();
    }
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 28 });
    await espera(250);
  };
  const clicar = async (loc, depois = 700) => {
    await mover(loc);
    await loc.click();
    await espera(depois);
  };
  const digitar = async (loc, texto) => {
    await clicar(loc, 200);
    await loc.pressSequentially(texto, { delay: 55 });
    await espera(500);
  };
  const rolar = async (loc) => {
    await loc.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await espera(900);
  };
  await roteiro({ p, legenda, semLegenda, mover, clicar, digitar, rolar });
  await espera(1200);
  const video = p.video();
  await ctx.close();
  const destino = path.join(out, `${nome}.webm`);
  fs.copyFileSync(await video.path(), destino);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(nome, Math.round(fs.statSync(destino).size / 1024), 'KB');
}

const USUARIA = { login: 'demo.usuario', aquecer: ['/chamados', '/chamados/novo', '/chamados/detalhes/0004-26', '/eu'] };
const TECNICO = { login: 'demo.tecnico', aquecer: ['/', '/chamados', '/chamados/detalhes/0015-26', '/reclassificacao'] };

const ROTEIROS = {
  'novo-chamado': async ({ p, legenda, clicar, digitar, rolar }) => {
    await p.goto(base + '/chamados/novo', { waitUntil: 'networkidle' });
    await legenda('Para abrir um chamado, comece escolhendo o tipo de problema.', 2800);
    await legenda('Dá para buscar pelo nome, ou clicar na categoria.', 1600);
    await clicar(p.getByRole('button', { name: /Manutenção Elétrica/ }));
    await legenda('Vá escolhendo até chegar ao serviço.', 1400);
    await clicar(p.getByRole('button', { name: /Fiação, interruptores e tomadas/ }));
    await clicar(p.getByRole('button', { name: /Interruptor ou tomada não funciona/ }));
    await legenda('Escolha o andar onde está o problema (pode não ser o seu).', 1800);
    await clicar(p.getByRole('button', { name: /(^| )8º andar/ }));
    await legenda('Marque a sala. Se for em mais de uma sala, marque todas.', 1600);
    await clicar(p.getByRole('button', { name: /801/ }), 500);
    await clicar(p.getByRole('button', { name: /802/ }), 900);
    await clicar(p.getByRole('button', { name: 'Continuar' }));
    await legenda('Conte os detalhes e confira o telefone para contato.', 1200);
    await digitar(p.locator('#observacoes'), 'A tomada ao lado da janela não liga nenhum aparelho.');
    await rolar(p.getByText('Fotos e documentos (opcional)'));
    await legenda('Se ajudar, anexe uma foto do problema.', 2200);
    await clicar(p.getByRole('button', { name: 'Revisar' }));
    await legenda('Confira o resumo. Se algo estiver errado, clique em “Alterar”.', 3000);
    await clicar(p.getByRole('button', { name: 'Abrir chamado' }), 1500);
    await legenda('Pronto! Agora é só acompanhar em “Chamados”.', 3200);
  },
  'lista-chamados': async ({ p, legenda, clicar, digitar, mover }) => {
    await p.goto(base + '/chamados', { waitUntil: 'networkidle' });
    await legenda('Aqui ficam os seus chamados e os da sua unidade.', 3000);
    await legenda('As abas separam os chamados pela situação.', 1200);
    await clicar(p.getByRole('tab', { name: 'Aguardando avaliação' }), 900);
    await legenda('“Aguardando avaliação” precisa da sua resposta.', 2400);
    await clicar(p.getByRole('tab', { name: 'Todos' }), 900);
    await legenda('Busque pelo número ou por uma palavra da descrição.', 1000);
    await digitar(p.getByLabel('Buscar chamado'), 'tomada');
    await p.waitForURL(/busca=tomada/);
    await legenda('A lista se atualiza enquanto você digita.', 2200);
    const busca = p.getByLabel('Buscar chamado');
    await busca.fill('');
    await p.waitForURL((u) => !u.search.includes('busca'));
    await legenda('Também dá para filtrar pelo período de abertura…', 1000);
    await clicar(p.getByRole('combobox', { name: 'Período de abertura' }), 900);
    await clicar(p.getByRole('option', { name: 'Últimos 30 dias' }), 1200);
    await legenda('…e, em “Mais filtros”, pelo andar e pela sala.', 1000);
    await clicar(p.getByRole('button', { name: /Mais filtros/ }), 1400);
    await clicar(p.getByRole('button', { name: 'Limpar' }), 1200);
    await legenda('Clique num chamado para ver os detalhes e conversar com a equipe.', 1400);
    const linha = p.getByRole('link', { name: '0004-26' });
    await mover(linha);
    await espera(900);
    await linha.click();
    await p.waitForURL(/detalhes/);
    await p.waitForLoadState('networkidle');
    await espera(1800);
  },
  'detalhe-chamado': async ({ p, legenda, clicar, digitar, rolar }) => {
    await p.goto(base + '/chamados/detalhes/0004-26', { waitUntil: 'networkidle' });
    await legenda('No topo aparece a situação do chamado.', 2600);
    await legenda('Logo abaixo ficam o pedido, o local e quem está atendendo.', 3000);
    await rolar(p.getByRole('heading', { name: 'Conversa' }));
    await legenda('Na Conversa, você troca mensagens com o técnico.', 1400);
    await digitar(p.getByLabel('Mensagem'), 'Obrigada! Vou testar agora.');
    await clicar(p.getByRole('button', { name: 'Enviar' }), 1500);
    await rolar(p.getByRole('button', { name: /Sim, resolvido/ }));
    await legenda('Quando o técnico termina, diga se o problema foi resolvido.', 2400);
    await legenda('Se não foi, explique o motivo: o chamado volta para a equipe.', 3000);
    await clicar(p.getByRole('button', { name: /Sim, resolvido/ }), 900);
    await legenda('Se quiser, deixe um comentário e envie a avaliação.', 800);
    await digitar(p.getByLabel('Comentário (opcional)'), 'Tudo funcionando, obrigada!');
    await clicar(p.getByRole('button', { name: 'Enviar avaliação' }), 1800);
    await rolar(p.getByRole('heading', { name: 'Histórico' }).first());
    await legenda('O Histórico mostra tudo o que aconteceu, com data e hora.', 3200);
  },

  // ---- Equipe técnica (login demo.tecnico)
  'inicio-equipe': async ({ p, legenda, clicar, mover, rolar }) => {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await legenda('Sua página inicial mostra a situação do atendimento agora.', 3000);
    await mover(p.getByRole('link', { name: /Aguardando técnico/ }).first());
    await legenda('Clique num número para ver a lista desses chamados.', 2600);
    await mover(p.getByRole('heading', { name: /^Meus atendimentos/ }));
    await legenda('Em “Meus atendimentos” ficam os chamados em que você está trabalhando.', 3000);
    await mover(p.getByRole('heading', { name: /^Aguardando técnico/ }));
    await legenda('“Aguardando técnico” é a fila: urgentes e mais antigos primeiro.', 3000);
    await rolar(p.getByRole('heading', { name: /Avaliações paradas/ }));
    await legenda('Aqui ficam os serviços terminados que ainda esperam avaliação.', 3000);
    await legenda('A página se atualiza sozinha. Clique num chamado para abrir.', 1400);
    await clicar(p.getByRole('link', { name: /0015-26/ }).first(), 300);
    await p.waitForURL(/detalhes/);
    await p.waitForLoadState('networkidle');
    await espera(1800);
  },
  'atendimento': async ({ p, legenda, clicar, digitar, rolar }) => {
    await p.goto(base + '/chamados/detalhes/0015-26', { waitUntil: 'networkidle' });
    await legenda('Num chamado aberto, comece assumindo o atendimento.', 1400);
    await clicar(p.getByRole('button', { name: /Assumir chamado/ }), 900);
    await legenda('Confira a prioridade e confirme.', 1200);
    await clicar(p.getByRole('dialog').getByRole('button', { name: 'Assumir' }), 1800);
    await legenda('Registre o diagnóstico e o que foi feito.', 600);
    await digitar(p.locator('#at-descricao'), 'Troca de 4 lâmpadas tubulares e de um reator.');
    await clicar(p.getByRole('button', { name: 'Salvar descrição' }), 1200);
    await legenda('Anote os materiais usados.', 600);
    await clicar(p.getByRole('button', { name: 'Adicionar' }).first(), 700);
    await digitar(p.locator('#mat-nome'), 'Lâmpada LED tubular 18W');
    await p.locator('#mat-qtd').fill('');
    await digitar(p.locator('#mat-qtd'), '4');
    await clicar(p.getByRole('dialog').getByRole('button', { name: 'Adicionar' }), 1400);
    await legenda('Faltou material ou depende de terceiros? Pause e explique o motivo.', 1200);
    await clicar(p.getByRole('button', { name: /Pausar/ }), 700);
    await digitar(p.locator('#pausa-motivo'), 'Aguardando reator do almoxarifado.');
    await clicar(p.getByRole('dialog').getByRole('button', { name: 'Pausar' }), 1600);
    await legenda('Quando puder continuar, clique em “Retomar”.', 1200);
    await clicar(p.getByRole('button', { name: /Retomar/ }), 1500);
    await rolar(p.getByLabel('Mensagem'));
    await legenda('Na Conversa, “Nota interna” fica visível só para a equipe.', 1000);
    await clicar(p.getByRole('switch'), 500);
    await digitar(p.getByLabel('Mensagem'), 'Reator retirado no almoxarifado (2º lote).');
    await clicar(p.getByRole('button', { name: 'Enviar' }), 1500);
    await rolar(p.getByRole('button', { name: /Finalizar serviço/ }));
    await legenda('Terminou? Finalize: o solicitante recebe o pedido de avaliação.', 1400);
    await clicar(p.getByRole('button', { name: /Finalizar serviço/ }), 2000);
    await legenda('Pronto: o chamado agora aguarda a avaliação do solicitante.', 3000);
  },
  'lista-equipe': async ({ p, legenda, clicar }) => {
    await p.goto(base + '/chamados', { waitUntil: 'networkidle' });
    await legenda('A equipe vê os chamados de todas as unidades.', 2600);
    await legenda('Filtre por técnico: seus chamados, um colega ou “Sem técnico”.', 800);
    await clicar(p.locator('button[role=combobox]', { hasText: 'Todos os técnicos' }), 900);
    await clicar(p.getByRole('option', { name: /Sem técnico/ }), 1400);
    await legenda('“Sem técnico” é a fila: chamados esperando alguém assumir.', 2600);
    await legenda('Em “Mais filtros”: prioridade, unidade e situação…', 800);
    await clicar(p.getByRole('button', { name: /Mais filtros/ }), 800);
    await clicar(p.getByRole('combobox', { name: 'Prioridade' }), 800);
    await clicar(p.getByRole('option', { name: 'Alta ou urgente' }), 1400);
    await legenda('…como parados há mais de 30 dias ou aguardando avaliação.', 800);
    await clicar(p.getByRole('combobox', { name: 'Situação' }), 1600);
    await p.keyboard.press('Escape');
    await espera(500);
    await legenda('Nos chamados abertos, “Assumir” já inicia o atendimento.', 800);
    await clicar(p.getByRole('button', { name: /Assumir/ }).first(), 1200);
    await legenda('Confira a prioridade e confirme (aqui vamos só cancelar).', 1600);
    await clicar(p.getByRole('dialog').getByRole('button', { name: 'Cancelar' }), 900);
    await legenda('Os filtros ficam no endereço: salve nos favoritos ou mande o link.', 3000);
  },
  'reclassificacao': async ({ p, legenda, clicar, digitar, mover }) => {
    await p.goto(base + '/reclassificacao', { waitUntil: 'networkidle' });
    await legenda('Aqui ficam os chamados que ainda precisam de uma classificação do catálogo.', 3200);
    await legenda('Clique num chamado para ver a descrição e as sugestões.', 800);
    await clicar(p.getByRole('button', { name: /Luz do banheiro masculino/ }), 1600);
    await mover(p.getByText('Sugestões', { exact: false }).first());
    await legenda('Confira a sugestão e clique nela. O próximo abre sozinho.', 1600);
    const sugestao = p.locator('section[aria-labelledby=titulo-atual] button', { hasText: /Lâmpada queimada/ }).first();
    if (await sugestao.count()) await clicar(sugestao, 1800);
    else await espera(1800);
    await legenda('Para vários parecidos, busque, marque todos e aplique de uma vez.', 800);
    await digitar(p.getByLabel('Buscar chamados'), 'lâmpada');
    await espera(1500);
    await clicar(p.getByLabel('Selecionar todos desta página'), 1400);
    await mover(p.getByText(/Sugestões mais comuns|Aplicar a todos/).first());
    await legenda('Escolha a classificação: vale para todos os marcados.', 1200);
    const lote = p.locator('section', { hasText: /selecionados?/ }).getByRole('button', { name: /Lâmpada queimada/ }).first();
    if (await lote.count()) await clicar(lote, 2200);
    else await espera(2000);
    await legenda('Serviços que não existem no catálogo vão para “Fora do catálogo”.', 3200);
  },
};
const USUARIO_DO_VIDEO = { 'inicio-equipe': TECNICO, atendimento: TECNICO, 'lista-equipe': TECNICO, reclassificacao: TECNICO };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const estados = new Map();
  for (const [nome, roteiro] of Object.entries(ROTEIROS)) {
    if (quais.length && !quais.includes(nome)) continue;
    const quem = USUARIO_DO_VIDEO[nome] ?? USUARIA;
    if (!estados.has(quem.login)) estados.set(quem.login, await sessao(browser, quem.login, quem.aquecer));
    await gravar(browser, estados.get(quem.login), nome, roteiro);
  }
  await browser.close();
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
