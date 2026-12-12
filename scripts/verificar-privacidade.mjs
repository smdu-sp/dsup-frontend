#!/usr/bin/env node
/**
 * Verificação de pendências de privacidade/cookies (LGPD).
 *
 * Analisa o código de um ou mais projetos e, opcionalmente, ambientes publicados (URL),
 * e lista o que falta: Aviso de Privacidade, Política de Cookies, banner em dois níveis,
 * botão de configuração, gerenciamento do consentimento, cookies/localStorage gravados
 * sem consentimento ou fora do inventário, scripts de terceiros e campos PENDENTE.
 *
 * Uso:
 *   node scripts/verificar-privacidade.mjs                       # projeto atual
 *   node scripts/verificar-privacidade.mjs ../outro-sistema      # outro projeto
 *   node scripts/verificar-privacidade.mjs homolog=https://sistema-homolog.prefeitura.sp.gov.br
 *   node scripts/verificar-privacidade.mjs . producao=https://... --saida pendencias.md
 *   --estrito  → sai com código 1 se houver PENDENTE ou ATENÇÃO (para CI)
 *
 * Sem dependências: funciona em qualquer projeto Node (inclusive os que não têm o módulo).
 */
import fs from 'node:fs';
import path from 'node:path';

const OK = 'OK';
const PENDENTE = 'PENDENTE';
const ATENCAO = 'ATENÇÃO';

const PASTAS_CODIGO = ['app', 'src', 'components', 'lib', 'hooks', 'providers', 'services', 'pages'];
const EXTENSOES = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);
const IGNORAR = new Set(['node_modules', '.next', '.next-e2e', 'dist', 'build', 'coverage', 'test-results', 'playwright-report']);

const TERCEIROS = [
	{ re: /googletagmanager\.com|google-analytics\.com|\bgtag\s*\(/, nome: 'Google Analytics / Tag Manager' },
	{ re: /hotjar\.com|\bhj\s*\(/, nome: 'Hotjar' },
	{ re: /clarity\.ms/, nome: 'Microsoft Clarity' },
	{ re: /connect\.facebook\.net|\bfbq\s*\(/, nome: 'Meta Pixel' },
	{ re: /<Script[^>]*\bsrc=\{?["'`]https?:\/\//, nome: 'Script externo (<Script src>)' },
	{ re: /<script[^>]*\bsrc=["'`]https?:\/\//, nome: 'Script externo (<script src>)' },
];

// Cookies que podem existir antes de qualquer consentimento (estritamente necessários).
const NECESSARIO_RUNTIME = /session-token|csrf-token|callback-url|consentimento-cookies|authjs|next-auth|^__Host-|^__Secure-/;

// ---------------------------------------------------------------- argumentos
const args = process.argv.slice(2);
let saida = null;
let estrito = false;
const alvos = [];
for (let i = 0; i < args.length; i++) {
	const a = args[i];
	if (a === '--saida') saida = args[++i];
	else if (a === '--estrito') estrito = true;
	else if (a === '--ajuda' || a === '-h') {
		console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0]);
		process.exit(0);
	} else alvos.push(a);
}
if (alvos.length === 0) alvos.push('.');

// ---------------------------------------------------------------- utilitários
function listarArquivos(raiz) {
	const out = [];
	const visitar = (dir) => {
		let entradas;
		try {
			entradas = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		for (const e of entradas) {
			if (IGNORAR.has(e.name)) continue;
			const p = path.join(dir, e.name);
			if (e.isDirectory()) visitar(p);
			else if (EXTENSOES.has(path.extname(e.name))) out.push(p);
		}
	};
	for (const pasta of PASTAS_CODIGO) visitar(path.join(raiz, pasta));
	return out;
}

const rel = (raiz, p) => path.relative(raiz, p).split(path.sep).join('/');
const ler = (p) => {
	try {
		return fs.readFileSync(p, 'utf8');
	} catch {
		return null;
	}
};

/** Resolve `${CONST}` ou um identificador usando `const CONST = '...'` do mesmo arquivo. */
function resolverNome(expr, fonte, extras = {}, literal = false) {
	const valorConst = (id) => {
		if (extras[id]) return extras[id];
		const m = fonte.match(new RegExp(`(?:const|let|var)\\s+${id}\\s*=\\s*["'\`]([^"'\`$]+)["'\`]`));
		return m ? m[1] : null;
	};
	if (!literal && /^[A-Za-z_$][\w$]*$/.test(expr)) return valorConst(expr);
	return expr.replace(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g, (_, id) => valorConst(id) ?? `\${${id}}`);
}

// ---------------------------------------------------------------- análise de código
function analisarProjeto(raiz) {
	const itens = [];
	const add = (item, situacao, providencia = '') => itens.push({ item, situacao, providencia });
	const arquivos = listarArquivos(raiz);
	const fontes = new Map(arquivos.map((f) => [f, ler(f) ?? '']));
	const achar = (re) => arquivos.filter((f) => re.test(fontes.get(f)));
	const pkg = JSON.parse(ler(path.join(raiz, 'package.json')) ?? '{}');
	const deps = { ...pkg.dependencies, ...pkg.devDependencies };

	// a) Aviso de Privacidade / b) Política de Cookies
	const paginaPriv = arquivos.find((f) => /[\\/]privacidade[\\/]page\.(t|j)sx?$/.test(f));
	const paginaCookies = arquivos.find((f) => /[\\/]cookies[\\/]page\.(t|j)sx?$/.test(f));
	add(
		'a) Aviso de Privacidade',
		paginaPriv ? OK : PENDENTE,
		paginaPriv ? rel(raiz, paginaPriv) : 'Criar página pública /privacidade (controlador, encarregado, dados, finalidades, base legal, compartilhamento, retenção, direitos do titular).',
	);
	add(
		'b) Política de Cookies',
		paginaCookies ? OK : PENDENTE,
		paginaCookies ? rel(raiz, paginaCookies) : 'Criar página pública /cookies com o inventário (nome, categoria, finalidade, duração, fornecedor) e botão para alterar preferências.',
	);

	// As páginas precisam abrir sem login.
	for (const pagina of [paginaPriv, paginaCookies].filter(Boolean)) {
		const r = rel(raiz, pagina);
		if (/\(rotas-auth\)|\(auth\)|\(privad/.test(r))
			add(`Acesso público a ${r}`, ATENCAO, 'A página está num grupo de rotas autenticado: mover para um grupo público (ex.: app/(publicas)).');
	}

	// c) Banner em dois níveis / d) botão de configuração
	const layoutRaiz = ['app/layout.tsx', 'app/layout.jsx', 'src/app/layout.tsx', 'pages/_app.tsx'].map((p) => path.join(raiz, p)).find((p) => fs.existsSync(p));
	const fonteLayout = layoutRaiz ? ler(layoutRaiz) : '';
	const banner = achar(/aria-label=['"]Aviso de cookies['"]|role=['"]region['"][^>]*cookie/i);
	const nivel2 = achar(/Rejeitar não necessários/).filter((f) => /<Switch|type=['"]checkbox['"]/.test(fontes.get(f)));
	const montado = /GerenciadorCookies|CookieBanner|BannerCookies/.test(fonteLayout ?? '');
	add(
		'c) Banner de cookies — nível 1 (aceitar / rejeitar / configurar)',
		banner.length ? (montado ? OK : ATENCAO) : PENDENTE,
		!banner.length
			? 'Adicionar banner com "Aceitar todos", "Rejeitar não necessários" e "Configurar", com links para as políticas.'
			: montado
				? rel(raiz, banner[0])
				: 'Banner existe mas não está montado no layout raiz (app/layout.tsx).',
	);
	add(
		'c) Banner de cookies — nível 2 (escolha por categoria)',
		nivel2.length ? OK : PENDENTE,
		nivel2.length ? rel(raiz, nivel2[0]) : 'Adicionar painel com uma opção por categoria (necessários travados) e "Salvar preferências".',
	);
	const botao = achar(/Configurações de cookies/);
	add(
		'd) Botão de configuração de cookies (sempre disponível)',
		botao.length ? OK : PENDENTE,
		botao.length ? botao.map((f) => rel(raiz, f)).join(', ') : 'Adicionar botão fixo/ link "Configurações de cookies" que reabre o painel a qualquer momento.',
	);

	// 3) Gerenciamento do consentimento
	const libConsent = achar(/export function (salvarConsentimento|temConsentimento)/);
	const fonteConsent = libConsent.map((f) => fontes.get(f)).join('\n');
	const temRejeitar = /rejeitarNaoNecessarios|Rejeitar não necessários/.test(fonteConsent + [...fontes.values()].join(''));
	add(
		'3) Aceitar / rejeitar não necessários / alterar depois',
		libConsent.length && temRejeitar && botao.length ? OK : PENDENTE,
		libConsent.length
			? `${rel(raiz, libConsent[0])}`
			: 'Guardar a escolha (cookie necessário com versão e data), expor temConsentimento(categoria) e permitir alterar a escolha.',
	);
	if (libConsent.length) {
		add(
			'3) Rejeitar apaga o que já foi gravado',
			/removerNaoConsentidos|removeItem|max-age=0/.test(fonteConsent) ? OK : ATENCAO,
			/removerNaoConsentidos|removeItem|max-age=0/.test(fonteConsent) ? rel(raiz, libConsent[0]) : 'Ao rejeitar/desmarcar, apagar cookies e localStorage das categorias recusadas.',
		);
		add(
			'3) Nova versão da política pede consentimento de novo',
			/versao/.test(fonteConsent) ? OK : ATENCAO,
			/versao/.test(fonteConsent) ? rel(raiz, libConsent[0]) : 'Gravar a versão da política no consentimento e ignorar escolhas de versões anteriores.',
		);
	}

	// Inventário
	const arqInventario = achar(/ARMAZENAMENTO\s*:\s*ItemArmazenamento\[\]|export const ARMAZENAMENTO/)[0];
	const inventario = new Map(); // nome -> categoria
	if (arqInventario) {
		const fonte = fontes.get(arqInventario);
		const pacote = fonte.match(/const PACOTE\s*=\s*['"`]([^'"`]+)/)?.[1];
		const extras = pacote ? { PACOTE: pacote } : {};
		const nomeConsent = resolverNome(fonte.match(/NOME_COOKIE_CONSENTIMENTO\s*=\s*([^;\n]+)/)?.[1]?.trim().replace(/^[`'"]|[`'"]$/g, '') ?? '', fonte, extras, true);
		for (const m of fonte.matchAll(/nome:\s*(`[^`]+`|'[^']+'|"[^"]+"|[A-Z_]+)\s*,[\s\S]*?categoria:\s*'(\w+)'/g)) {
			const bruto = m[1];
			const nome = /^[A-Z_]+$/.test(bruto)
				? bruto === 'NOME_COOKIE_CONSENTIMENTO'
					? nomeConsent
					: resolverNome(bruto, fonte, extras)
				: resolverNome(bruto.slice(1, -1), fonte, extras, true);
			if (nome) inventario.set(nome, m[2]);
		}
	}
	add(
		'Inventário de cookies e localStorage',
		arqInventario ? OK : PENDENTE,
		arqInventario ? `${rel(raiz, arqInventario)} (${inventario.size} itens)` : 'Listar todo cookie/localStorage com categoria, finalidade, duração e fornecedor (base da Política de Cookies).',
	);

	// Gravações no navegador
	const gravacoes = [];
	for (const [arq, fonte] of fontes) {
		const r = rel(raiz, arq);
		if (/lib\/privacidade\//.test(r)) continue;
		const padroes = [
			{ tipo: 'cookie', re: /document\.cookie\s*=\s*([`'"])([^=`'"]+)=/g, grupo: 2 },
			{ tipo: 'localStorage', re: /localStorage\.setItem\(\s*(?:([`'"])([^`'"]+)\1|([A-Za-z_$][\w$]*))/g },
			{ tipo: 'sessionStorage', re: /sessionStorage\.setItem\(\s*(?:([`'"])([^`'"]+)\1|([A-Za-z_$][\w$]*))/g },
			{ tipo: 'cookie (servidor)', re: /cookies\(\)\)?\.set\(\s*(?:([`'"])([^`'"]+)\1|([A-Za-z_$][\w$]*))/g },
		];
		for (const { tipo, re } of padroes) {
			for (const m of fonte.matchAll(re)) {
				const literal = m[2] !== undefined;
				const expr = m[2] ?? m[3];
				const nome = resolverNome(expr, fonte, {}, literal) ?? expr;
				const linha = fonte.slice(0, m.index).split('\n').length;
				gravacoes.push({ tipo, nome, arquivo: `${r}:${linha}`, comConsentimento: /temConsentimento\(/.test(fonte) });
			}
		}
	}
	if (deps['next-themes']) {
		const sincroniza = [...fontes.values()].some((f) => /useTheme\(/.test(f) && /removeItem\(['"]theme['"]\)/.test(f));
		gravacoes.push({ tipo: 'localStorage', nome: 'theme', arquivo: 'next-themes (dependência)', comConsentimento: sincroniza });
	}
	for (const g of gravacoes) {
		const categoria = inventario.get(g.nome);
		const rotulo = `Armazenamento \`${g.nome}\` (${g.tipo}) — ${g.arquivo}`;
		if (!categoria) add(rotulo, ATENCAO, 'Não está no inventário: declarar com categoria e finalidade; se não for necessário, gravar só com consentimento.');
		else if (categoria !== 'necessario' && !g.comConsentimento)
			add(rotulo, ATENCAO, `Categoria "${categoria}": gravar só após temConsentimento('${categoria}').`);
		else add(rotulo, OK, `categoria: ${categoria}`);
	}

	// Scripts de terceiros
	for (const [arq, fonte] of fontes) {
		for (const t of TERCEIROS) {
			if (!t.re.test(fonte)) continue;
			const gated = /temConsentimento\(\s*['"]analitico['"]\s*\)/.test(fonte);
			add(
				`Terceiro: ${t.nome} — ${rel(raiz, arq)}`,
				gated ? OK : ATENCAO,
				gated ? 'carregado só com consentimento analítico' : 'Carregar só após consentimento (categoria analítico), declarar no inventário e citar o fornecedor na Política de Cookies.',
			);
		}
	}

	// Campos a preencher pelo Encarregado
	const arqConfig = achar(/export const PRIVACIDADE\s*=/)[0];
	if (arqConfig) {
		const pend = [...fontes.get(arqConfig).matchAll(/(\w+):\s*PENDENTE\b/g)].map((m) => m[1]);
		add(
			'Dados do Aviso de Privacidade preenchidos',
			pend.length ? PENDENTE : OK,
			pend.length ? `Preencher com o Encarregado de Dados em ${rel(raiz, arqConfig)}: ${pend.join(', ')}.` : rel(raiz, arqConfig),
		);
	}

	// Links de acesso às políticas
	const links = achar(/href=['"{]*\/privacidade/);
	add(
		'Links para as políticas (login / menu)',
		links.length ? OK : PENDENTE,
		links.length ? links.map((f) => rel(raiz, f)).join(', ') : 'Linkar Aviso de Privacidade e Política de Cookies no login e no menu do usuário.',
	);

	return itens;
}

// ---------------------------------------------------------------- análise de ambiente publicado
async function analisarUrl(base) {
	const itens = [];
	const add = (item, situacao, providencia = '') => itens.push({ item, situacao, providencia });
	const url = new URL(base);
	const local = /^(localhost|127\.|\[::1\])/.test(url.hostname);
	add('HTTPS', url.protocol === 'https:' || local ? OK : ATENCAO, url.protocol === 'https:' ? '' : local ? 'ambiente local' : 'Publicar com HTTPS (cookies de sessão e consentimento precisam de Secure).');

	for (const caminho of ['/privacidade', '/cookies']) {
		try {
			const r = await fetch(new URL(caminho, url), { redirect: 'manual' });
			const ok = r.status === 200;
			add(`Página ${caminho} acessível sem login`, ok ? OK : PENDENTE, ok ? '' : `HTTP ${r.status}${r.headers.get('location') ? ` → ${r.headers.get('location')}` : ''}: publicar a página fora da área autenticada.`);
		} catch (e) {
			add(`Página ${caminho} acessível sem login`, ATENCAO, `Falha ao acessar: ${e.message}`);
		}
	}

	try {
		const visitados = ['/', '/login'];
		const cookies = [];
		for (const caminho of visitados) {
			const r = await fetch(new URL(caminho, url), { redirect: 'manual' });
			for (const c of r.headers.getSetCookie?.() ?? []) cookies.push({ caminho, c });
		}
		const antesDoConsentimento = cookies.filter(({ c }) => !NECESSARIO_RUNTIME.test(c.split('=')[0]));
		add(
			'Nenhum cookie não necessário antes do consentimento',
			antesDoConsentimento.length ? ATENCAO : OK,
			antesDoConsentimento.length
				? `Gravados sem consentimento: ${antesDoConsentimento.map(({ c }) => c.split('=')[0]).join(', ')}.`
				: `${cookies.length} cookie(s) necessários na primeira visita`,
		);
		if (url.protocol === 'https:') {
			const semSecure = cookies.filter(({ c }) => !/;\s*secure/i.test(c)).map(({ c }) => c.split('=')[0]);
			add('Cookies com Secure', semSecure.length ? ATENCAO : OK, semSecure.length ? `Sem Secure: ${semSecure.join(', ')}.` : '');
		}
		const sessaoSemHttpOnly = cookies.filter(({ c }) => /session-token|csrf-token/.test(c.split('=')[0]) && !/httponly/i.test(c));
		if (sessaoSemHttpOnly.length) add('Cookies de sessão com HttpOnly', ATENCAO, sessaoSemHttpOnly.map(({ c }) => c.split('=')[0]).join(', '));
	} catch (e) {
		add('Cookies na primeira visita', ATENCAO, `Falha ao acessar: ${e.message}`);
	}
	return itens;
}

// ---------------------------------------------------------------- relatório
const ambientes = [];
for (const alvo of alvos) {
	const [rotuloInformado, valor] = alvo.includes('=') && !/^https?:/.test(alvo) ? alvo.split(/=(.+)/) : [null, alvo];
	if (/^https?:\/\//.test(valor)) {
		ambientes.push({ nome: rotuloInformado ?? valor, tipo: 'ambiente publicado', itens: await analisarUrl(valor) });
	} else {
		const raiz = path.resolve(valor);
		if (!fs.existsSync(path.join(raiz, 'package.json'))) {
			console.error(`Ignorado: ${raiz} não tem package.json`);
			continue;
		}
		const pkg = JSON.parse(ler(path.join(raiz, 'package.json')));
		ambientes.push({ nome: rotuloInformado ?? pkg.name ?? path.basename(raiz), tipo: `código (${raiz})`, itens: analisarProjeto(raiz) });
	}
}

const icone = { [OK]: '✅', [PENDENTE]: '❌', [ATENCAO]: '⚠️' };
const contar = (itens, s) => itens.filter((i) => i.situacao === s).length;
const escapar = (t) => String(t).replace(/\|/g, '\\|').replace(/\n/g, ' ');

let md = `# Pendências de privacidade e cookies (LGPD)\n\nGerado em ${new Date().toLocaleString('pt-BR')} por scripts/verificar-privacidade.mjs.\n\n`;
md += `| Ambiente | Tipo | ${OK} | ${PENDENTE} | ${ATENCAO} | Precisa de adequação? |\n|---|---|---|---|---|---|\n`;
for (const a of ambientes) {
	const p = contar(a.itens, PENDENTE);
	const t = contar(a.itens, ATENCAO);
	md += `| ${escapar(a.nome)} | ${escapar(a.tipo)} | ${contar(a.itens, OK)} | ${p} | ${t} | ${p + t ? 'Sim' : 'Não'} |\n`;
}
for (const a of ambientes) {
	md += `\n## ${a.nome}\n\n| Item | Situação | Providência técnica / evidência |\n|---|---|---|\n`;
	const ordem = { [PENDENTE]: 0, [ATENCAO]: 1, [OK]: 2 };
	for (const i of [...a.itens].sort((x, y) => ordem[x.situacao] - ordem[y.situacao]))
		md += `| ${escapar(i.item)} | ${icone[i.situacao]} ${i.situacao} | ${escapar(i.providencia)} |\n`;
}
md += `\nLegenda: ✅ OK · ❌ PENDENTE (falta implementar/preencher) · ⚠️ ATENÇÃO (existe, mas precisa de ajuste ou validação).\n`;

if (saida) {
	fs.writeFileSync(saida, md);
	console.log(`Relatório salvo em ${saida}`);
} else console.log(md);

const problemas = ambientes.reduce((s, a) => s + contar(a.itens, PENDENTE) + contar(a.itens, ATENCAO), 0);
if (estrito && problemas) process.exit(1);
