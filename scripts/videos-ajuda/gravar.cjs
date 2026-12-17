// Grava os vídeos de ajuda ("Como funciona") com dados FICTÍCIOS. Ver docs/VIDEOS-AJUDA.md.
// uso: node scripts/videos-ajuda/gravar.cjs [pasta-saida=public/ajuda] [novo-chamado|lista-chamados|detalhe-chamado ...]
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

async function sessao(browser) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const p = await ctx.newPage();
  await p.goto(base + '/login', { waitUntil: 'networkidle', timeout: 240000 });
  const aceitar = p.getByRole('button', { name: /aceitar todos/i });
  if (await aceitar.isVisible().catch(() => false)) await aceitar.click();
  await p.getByLabel('Usuário de rede').fill('demo.usuario');
  await p.getByLabel('Senha de rede').fill('x');
  await p.getByRole('button', { name: 'Entrar' }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 });
  // Aquece as páginas (compilação do next dev) para não gravar carregamento.
  for (const u of ['/chamados', '/chamados/novo', '/chamados/detalhes/0004-26', '/eu']) await p.goto(base + u, { waitUntil: 'networkidle', timeout: 240000 });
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
};

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const estado = await sessao(browser);
  for (const [nome, roteiro] of Object.entries(ROTEIROS)) {
    if (quais.length && !quais.includes(nome)) continue;
    await gravar(browser, estado, nome, roteiro);
  }
  await browser.close();
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
