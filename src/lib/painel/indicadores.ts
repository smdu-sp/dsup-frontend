/**
 * Cálculo dos indicadores do Painel. Função pura: recebe os chamados já
 * carregados (com serviços, suspensões e materiais) e devolve os números e
 * as séries prontos para a tela. Fica fora do service para poder ser testada
 * e revisada sem banco.
 *
 * Definições (as mesmas dos textos de ajuda em lib/ajuda.ts):
 * - "Na fila" = status Aberto ou Em andamento. "Aguardando avaliação" é
 *   trabalho feito esperando o solicitante e fica de fora da fila da equipe.
 * - Resolvido em = fim do último serviço do chamado (status 3 ou 4). Não há
 *   histórico de status nos chamados antigos, então essa é a data confiável.
 * - 1º atendimento = início do primeiro serviço (atribuição do técnico).
 * - Datas agrupadas no horário de Brasília (UTC−3, sem horário de verão).
 */

export const DIAS_REPRIMIDA = 30;
const HORA = 3_600_000;
const DIA = 24 * HORA;
const FUSO = -3 * HORA;

export interface IServicoPainel {
	tecnico: { id: string; nome: string };
	inicio: Date;
	fim: Date | null;
	status: number;
	avaliado_em: Date | null;
	/** Concluído pelo sistema por falta de avaliação: não conta como aprovação. */
	semAvaliacao?: boolean;
	suspensoes: { inicio: Date; termino: Date | null }[];
	materiais: { nome: string; quantidade: number; medida: string }[];
}

export interface IOrdemPainel {
	id: string;
	aberto: Date;
	status: number;
	unidade: { id: string; sigla: string; nome: string };
	andar: number;
	/** Texto do local ("83B, 84"). */
	sala: string;
	/** Salas cadastradas ligadas ao chamado; vazio nos antigos ainda sem sala. */
	salas?: { id: string; nome: string }[];
	tipo: string | null;
	categoria: { id: string; nome: string } | null;
	subcategoria: { id: string; nome: string } | null;
	solicitacao: { id: string; nome: string } | null;
	frente: string | null;
	fora_catalogo: boolean;
	servicos: IServicoPainel[];
}

export interface IPeriodo {
	inicio: Date;
	fim: Date;
	/** Período anterior de mesma duração, para comparação. Nulo em "Tudo". */
	anterior: { inicio: Date; fim: Date } | null;
}

export interface IComparacao {
	valor: number;
	anterior: number | null;
}

export interface IDuracao {
	/** Em horas. Nulo quando não há casos no período. */
	mediana: number | null;
	media: number | null;
	p90: number | null;
	casos: number;
}

export interface IPainel {
	agora: {
		naFila: number;
		emAndamento: number;
		reprimida: number;
		aguardandoAvaliacao: number;
		aguardandoAvaliacaoMediana: number | null;
		semTecnico: number;
	};
	periodo: {
		entraram: IComparacao;
		resolvidos: IComparacao;
		primeiroAtendimento: IDuracao & { anterior: number | null; semAtendimento: number };
		resolucao: IDuracao & { anterior: number | null };
		avaliacao: { aprovados: number; rejeitados: number; anterior: number | null };
	};
	fluxo: { granularidade: 'semana' | 'mes'; pontos: { rotulo: string; inicio: string; entraram: number; resolvidos: number; fila: number }[] };
	idadeFila: { faixa: string; total: number }[];
	pedidos: { chave: string; rotulo: string; nivel: Nivel; total: number; acumulado: number }[];
	pedidosTotal: number;
	porCategoria: ILinhaGrupo[];
	porFrente: ILinhaGrupo[];
	calor: { maximo: number; celulas: number[][] };
	reincidencias: IReincidencia[];
	reincidenciaTotal: number;
	unidades: { id: string; rotulo: string; nome: string; total: number }[];
	salas: { rotulo: string; total: number }[];
	tecnicos: ITecnico[];
	materiais: { nome: string; medida: string; servicos: number; quantidade: number }[];
	suspensao: { suspensoes: number; suspensasAgora: number; horasSuspensas: number; horasExecucao: number; medianaHoras: number | null };
	catalogo: { entraram: number; peloCatalogo: number; naoEncontrei: number; legado: number; foraCatalogo: number };
}

export type Nivel = 'solicitação' | 'subcategoria' | 'categoria' | 'tipo antigo';

export interface ILinhaGrupo {
	chave: string;
	rotulo: string;
	entraram: number;
	resolvidos: number;
	resolucaoMediana: number | null;
	naFila: number;
}

export interface IReincidencia {
	local: string;
	pedido: string;
	nivel: Nivel;
	chamados: { id: string; aberto: string }[];
}

export interface ITecnico {
	id: string;
	nome: string;
	emAndamento: number;
	suspensos: number;
	concluidos: number;
	execucaoMediana: number | null;
	aprovados: number;
	rejeitados: number;
}

// ---------------------------------------------------------------- utilidades

const local = (d: Date) => new Date(d.getTime() + FUSO);

/** Meia-noite (Brasília) do dia de `d`, como instante UTC. */
export function inicioDoDia(d: Date): Date {
	const l = local(d);
	return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) - FUSO);
}

export function inicioDoMes(d: Date, somaMeses = 0): Date {
	const l = local(d);
	return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + somaMeses, 1) - FUSO);
}

export function inicioDoAno(ano: number): Date {
	return new Date(Date.UTC(ano, 0, 1) - FUSO);
}

function inicioDaSemana(d: Date): Date {
	const dia = inicioDoDia(d);
	const semana = (local(dia).getUTCDay() + 6) % 7; // segunda = 0
	return new Date(dia.getTime() - semana * DIA);
}

const dentro = (d: Date | null, p: { inicio: Date; fim: Date }) => !!d && d >= p.inicio && d < p.fim;
const horas = (a: Date, b: Date) => Math.max(0, (b.getTime() - a.getTime()) / HORA);

function quantil(ordenados: number[], q: number): number | null {
	if (!ordenados.length) return null;
	const pos = (ordenados.length - 1) * q;
	const base = Math.floor(pos);
	const resto = pos - base;
	return ordenados[base + 1] !== undefined ? ordenados[base] + resto * (ordenados[base + 1] - ordenados[base]) : ordenados[base];
}

function duracao(valores: number[]): IDuracao {
	const v = [...valores].sort((a, b) => a - b);
	return {
		mediana: quantil(v, 0.5),
		media: v.length ? v.reduce((s, x) => s + x, 0) / v.length : null,
		p90: quantil(v, 0.9),
		casos: v.length,
	};
}

const mediana = (valores: number[]) => quantil([...valores].sort((a, b) => a - b), 0.5);

export function normalizaTexto(s: string): string {
	return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** "LÂMPADAS " e "lampada" viram a mesma chave. */
function chaveMaterial(nome: string): string {
	return normalizaTexto(nome)
		.split(' ')
		.map((p) => (p.length > 3 && p.endsWith('s') ? p.slice(0, -1) : p))
		.join(' ');
}

const ROTULO_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dataCurta = (d: Date) => {
	const l = local(d);
	return `${String(l.getUTCDate()).padStart(2, '0')}/${String(l.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Momento em que o trabalho terminou (fim do último serviço), se terminou. */
export function resolvidoEm(o: IOrdemPainel): Date | null {
	if (o.status < 3) return null;
	let fim: Date | null = null;
	for (const s of o.servicos) if (s.fim && (!fim || s.fim > fim)) fim = s.fim;
	if (!fim) for (const s of o.servicos) if (s.avaliado_em && (!fim || s.avaliado_em > fim)) fim = s.avaliado_em;
	return fim && fim < o.aberto ? o.aberto : fim;
}

function primeiroAtendimentoEm(o: IOrdemPainel): Date | null {
	let ini: Date | null = null;
	for (const s of o.servicos) if (!ini || s.inicio < ini) ini = s.inicio;
	return ini;
}

/** O nível mais fino de classificação que o chamado tem. */
export function pedidoDe(o: IOrdemPainel): { chave: string; rotulo: string; nivel: Nivel } {
	if (o.solicitacao)
		return { chave: `sol:${o.solicitacao.id}`, rotulo: [o.categoria?.nome, o.subcategoria?.nome, o.solicitacao.nome].filter(Boolean).join(' › '), nivel: 'solicitação' };
	if (o.subcategoria)
		return { chave: `sub:${o.subcategoria.id}`, rotulo: `${o.categoria?.nome ?? ''} › ${o.subcategoria.nome}`, nivel: 'subcategoria' };
	if (o.categoria) return { chave: `cat:${o.categoria.id}`, rotulo: o.categoria.nome, nivel: 'categoria' };
	return { chave: `tipo:${o.tipo ?? '-'}`, rotulo: o.tipo ?? 'Sem classificação', nivel: 'tipo antigo' };
}

const rotuloLocal = (o: IOrdemPainel, sala = o.sala.trim()) => `${o.unidade.sigla} · ${o.andar}º andar · ${sala || 'sala não informada'}`;

/**
 * Cada sala do chamado, para contar por sala: um chamado em "83B, 84" conta
 * na 83B e na 84. Chamado antigo sem sala cadastrada conta pelo texto.
 */
function salasDe(o: IOrdemPainel): { chave: string; nome: string }[] {
	if (o.salas?.length) return o.salas.map((s) => ({ chave: `sala:${s.id}`, nome: s.nome }));
	const texto = o.sala.trim();
	return texto ? [{ chave: `texto:${o.andar}|${normalizaTexto(texto)}`, nome: texto }] : [];
}

const FAIXAS_IDADE: { faixa: string; ate: number }[] = [
	{ faixa: '0–2', ate: 3 },
	{ faixa: '3–7', ate: 8 },
	{ faixa: '8–15', ate: 16 },
	{ faixa: `16–${DIAS_REPRIMIDA}`, ate: DIAS_REPRIMIDA + 1 },
	{ faixa: `+${DIAS_REPRIMIDA}`, ate: Infinity },
];

const FRENTES: Record<string, string> = { PROPRIA: 'Equipe própria', TERCEIRIZADA: 'Terceirizada', CONDOMINIAL: 'Condominial' };

// ---------------------------------------------------------------- cálculo

export function calcularPainel(ordens: IOrdemPainel[], periodo: IPeriodo, agora: Date): IPainel {
	const resolvido = new Map(ordens.map((o) => [o.id, resolvidoEm(o)]));
	const naFila = (o: IOrdemPainel) => o.status === 1 || o.status === 2;
	const fila = ordens.filter(naFila);
	const idadeDias = (o: IOrdemPainel) => (agora.getTime() - o.aberto.getTime()) / DIA;

	// --- Situação agora
	const aguardando = ordens.filter((o) => o.status === 3);
	const agoraKpi = {
		naFila: fila.length,
		emAndamento: fila.filter((o) => o.status === 2).length,
		reprimida: fila.filter((o) => idadeDias(o) > DIAS_REPRIMIDA).length,
		aguardandoAvaliacao: aguardando.length,
		aguardandoAvaliacaoMediana: mediana(aguardando.map((o) => horas(resolvido.get(o.id) ?? o.aberto, agora))),
		semTecnico: fila.filter((o) => o.servicos.every((s) => s.fim || (s.status !== 1 && s.status !== 5))).length,
	};

	// --- Período
	const noPeriodo = (p: { inicio: Date; fim: Date }) => {
		const entraram = ordens.filter((o) => dentro(o.aberto, p));
		const resolvidos = ordens.filter((o) => dentro(resolvido.get(o.id) ?? null, p));
		const atend = entraram.map((o) => ({ o, ini: primeiroAtendimentoEm(o) }));
		const avaliados = ordens.flatMap((o) => o.servicos).filter((s) => (s.status === 3 || s.status === 4) && dentro(s.avaliado_em, p));
		return {
			entraram,
			resolvidos,
			primeiro: duracao(atend.filter((a) => a.ini).map((a) => horas(a.o.aberto, a.ini!))),
			semAtendimento: atend.filter((a) => !a.ini).length,
			resolucao: duracao(resolvidos.map((o) => horas(o.aberto, resolvido.get(o.id)!))),
			aprovados: avaliados.filter((s) => s.status === 3 && !s.semAvaliacao).length,
			rejeitados: avaliados.filter((s) => s.status === 4).length,
		};
	};
	const atual = noPeriodo(periodo);
	const ant = periodo.anterior ? noPeriodo(periodo.anterior) : null;
	const taxa = (a: number, r: number) => (a + r ? a / (a + r) : null);

	// --- Fluxo: entrada × resolução e o tamanho da fila ao fim de cada intervalo.
	const dias = (periodo.fim.getTime() - periodo.inicio.getTime()) / DIA;
	const granularidade = dias <= 120 ? 'semana' : 'mes';
	const pontos: IPainel['fluxo']['pontos'] = [];
	let ini = granularidade === 'semana' ? inicioDaSemana(periodo.inicio) : inicioDoMes(periodo.inicio);
	while (ini < periodo.fim && pontos.length < 400) {
		const prox = granularidade === 'semana' ? new Date(ini.getTime() + 7 * DIA) : inicioDoMes(ini, 1);
		const corte = prox < agora ? prox : agora;
		const faixa = { inicio: ini, fim: prox };
		const l = local(ini);
		pontos.push({
			rotulo: granularidade === 'semana' ? dataCurta(ini) : `${ROTULO_MES[l.getUTCMonth()]}/${String(l.getUTCFullYear()).slice(2)}`,
			inicio: ini.toISOString(),
			entraram: ordens.filter((o) => dentro(o.aberto, faixa)).length,
			resolvidos: ordens.filter((o) => dentro(resolvido.get(o.id) ?? null, faixa)).length,
			fila: ordens.filter((o) => {
				if (o.aberto >= corte) return false;
				const r = resolvido.get(o.id);
				return r ? r >= corte : naFila(o);
			}).length,
		});
		ini = prox;
	}

	// --- Idade da fila
	const idadeFila = FAIXAS_IDADE.map((f) => ({ faixa: f.faixa, total: 0 }));
	for (const o of fila) {
		const d = Math.floor(idadeDias(o));
		idadeFila[FAIXAS_IDADE.findIndex((f) => d < f.ate)].total++;
	}

	// --- O que mais se pede (Pareto)
	const contPedido = new Map<string, { rotulo: string; nivel: Nivel; total: number }>();
	for (const o of atual.entraram) {
		const p = pedidoDe(o);
		const c = contPedido.get(p.chave) ?? { rotulo: p.rotulo, nivel: p.nivel, total: 0 };
		c.total++;
		contPedido.set(p.chave, c);
	}
	let acumulado = 0;
	const pedidos = [...contPedido.entries()]
		.sort((a, b) => b[1].total - a[1].total || a[1].rotulo.localeCompare(b[1].rotulo))
		.map(([chave, c]) => {
			acumulado += c.total;
			return { chave, ...c, acumulado: acumulado / atual.entraram.length };
		});

	// --- Por categoria e por frente
	const agrupar = (chaveDe: (o: IOrdemPainel) => { chave: string; rotulo: string }): ILinhaGrupo[] => {
		const m = new Map<string, ILinhaGrupo & { tempos: number[] }>();
		const linha = (o: IOrdemPainel) => {
			const k = chaveDe(o);
			if (!m.has(k.chave)) m.set(k.chave, { ...k, entraram: 0, resolvidos: 0, resolucaoMediana: null, naFila: 0, tempos: [] });
			return m.get(k.chave)!;
		};
		for (const o of atual.entraram) linha(o).entraram++;
		for (const o of atual.resolvidos) {
			const l = linha(o);
			l.resolvidos++;
			l.tempos.push(horas(o.aberto, resolvido.get(o.id)!));
		}
		for (const o of fila) linha(o).naFila++;
		return [...m.values()]
			.map(({ tempos, ...l }) => ({ ...l, resolucaoMediana: mediana(tempos) }))
			.sort((a, b) => b.entraram - a.entraram || b.naFila - a.naFila || a.rotulo.localeCompare(b.rotulo));
	};
	const porCategoria = agrupar((o) =>
		o.categoria ? { chave: o.categoria.id, rotulo: o.categoria.nome } : { chave: `tipo:${o.tipo}`, rotulo: `${o.tipo ?? 'Sem classificação'} (tipo antigo)` },
	);
	const porFrente = agrupar((o) => ({ chave: o.frente ?? '-', rotulo: o.frente ? FRENTES[o.frente] ?? o.frente : 'Não registrada' }));

	// --- Dia da semana × hora da abertura
	const celulas = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
	for (const o of atual.entraram) {
		const l = local(o.aberto);
		celulas[(l.getUTCDay() + 6) % 7][l.getUTCHours()]++;
	}

	// --- Reincidência: mesmo pedido na mesma sala em até 30 dias.
	// "Tipo antigo" fica de fora: é amplo demais ("Outros") para indicar retrabalho.
	const porLocalPedido = new Map<string, { sala: string; grupo: IOrdemPainel[] }>();
	for (const o of ordens) {
		const p = pedidoDe(o);
		if (p.nivel === 'tipo antigo') continue;
		for (const s of salasDe(o)) {
			const k = `${o.unidade.id}|${s.chave}|${p.chave}`;
			const g = porLocalPedido.get(k) ?? { sala: s.nome, grupo: [] };
			g.grupo.push(o);
			porLocalPedido.set(k, g);
		}
	}
	// Os mesmos chamados repetidos em várias salas ("83B, 84" duas vezes) viram um caso só, com as salas juntas.
	const porCaso = new Map<string, IReincidencia & { salas: string[]; base: IOrdemPainel }>();
	for (const { sala, grupo } of porLocalPedido.values()) {
		if (grupo.length < 2) continue;
		grupo.sort((a, b) => a.aberto.getTime() - b.aberto.getTime());
		const casos = new Set<IOrdemPainel>();
		for (let i = 1; i < grupo.length; i++) {
			if (!dentro(grupo[i].aberto, periodo)) continue;
			if (grupo[i].aberto.getTime() - grupo[i - 1].aberto.getTime() <= 30 * DIA) {
				casos.add(grupo[i - 1]);
				casos.add(grupo[i]);
			}
		}
		if (casos.size) {
			const p = pedidoDe(grupo[0]);
			const chamados = [...casos].map((o) => ({ id: o.id, aberto: o.aberto.toISOString() }));
			const k = `${p.chave}|${chamados.map((c) => c.id).join(',')}`;
			const existente = porCaso.get(k);
			if (existente) existente.salas.push(sala);
			else porCaso.set(k, { local: '', pedido: p.rotulo, nivel: p.nivel, chamados, salas: [sala], base: grupo[0] });
		}
	}
	const reincidencias: IReincidencia[] = [...porCaso.values()].map(({ salas, base, ...r }) => ({ ...r, local: rotuloLocal(base, salas.join(', ')) }));
	reincidencias.sort((a, b) => b.chamados.length - a.chamados.length || b.chamados.at(-1)!.aberto.localeCompare(a.chamados.at(-1)!.aberto));

	// --- Locais que mais demandam
	const contUnidade = new Map<string, IPainel['unidades'][number]>();
	const contSala = new Map<string, { rotulo: string; total: number }>();
	for (const o of atual.entraram) {
		const u = contUnidade.get(o.unidade.id) ?? { id: o.unidade.id, rotulo: o.unidade.sigla, nome: o.unidade.nome, total: 0 };
		u.total++;
		contUnidade.set(o.unidade.id, u);
		for (const sala of salasDe(o)) {
			const k = `${o.unidade.id}|${sala.chave}`;
			const s = contSala.get(k) ?? { rotulo: rotuloLocal(o, sala.nome), total: 0 };
			s.total++;
			contSala.set(k, s);
		}
	}
	const ranking = <T extends { total: number; rotulo: string }>(m: Map<string, T>) =>
		[...m.values()].sort((a, b) => b.total - a.total || a.rotulo.localeCompare(b.rotulo)).slice(0, 10);

	// --- Técnicos e materiais (pelos serviços)
	const servicos = ordens.flatMap((o) => o.servicos);
	// Na base antiga há serviço com status "em andamento" em chamado já
	// concluído: só conta como carga o que está aberto num chamado da fila.
	const ativos = new Set(fila.flatMap((o) => o.servicos).filter((s) => !s.fim && (s.status === 1 || s.status === 5)));
	const contTec = new Map<string, ITecnico & { tempos: number[] }>();
	const tec = (s: IServicoPainel) => {
		if (!contTec.has(s.tecnico.id))
			contTec.set(s.tecnico.id, { id: s.tecnico.id, nome: s.tecnico.nome, emAndamento: 0, suspensos: 0, concluidos: 0, execucaoMediana: null, aprovados: 0, rejeitados: 0, tempos: [] });
		return contTec.get(s.tecnico.id)!;
	};
	const contMat = new Map<string, { nomes: Map<string, number>; medida: string; servicos: number; quantidade: number }>();
	let horasSuspensas = 0;
	let horasExecucao = 0;
	const duracoesSuspensao: number[] = [];
	let suspensoes = 0;
	for (const s of servicos) {
		if (ativos.has(s) && s.status === 1) tec(s).emAndamento++;
		if (ativos.has(s) && s.status === 5) tec(s).suspensos++;
		if (dentro(s.fim, periodo)) {
			const t = tec(s);
			t.concluidos++;
			t.tempos.push(horas(s.inicio, s.fim!));
			horasExecucao += horas(s.inicio, s.fim!);
			for (const m of s.materiais) {
				const k = `${chaveMaterial(m.nome)}|${normalizaTexto(m.medida)}`;
				if (!chaveMaterial(m.nome)) continue;
				const c = contMat.get(k) ?? { nomes: new Map(), medida: m.medida.trim(), servicos: 0, quantidade: 0 };
				c.nomes.set(m.nome.trim(), (c.nomes.get(m.nome.trim()) ?? 0) + 1);
				c.servicos++;
				c.quantidade += m.quantidade;
				contMat.set(k, c);
			}
			for (const p of s.suspensoes) {
				const fimSusp = p.termino ?? s.fim!;
				const h = horas(p.inicio, fimSusp);
				horasSuspensas += h;
				duracoesSuspensao.push(h);
				suspensoes++;
			}
		}
		if (dentro(s.avaliado_em, periodo)) {
			if (s.status === 3 && !s.semAvaliacao) tec(s).aprovados++;
			if (s.status === 4) tec(s).rejeitados++;
		}
	}
	const tecnicos = [...contTec.values()]
		.map(({ tempos, ...t }) => ({ ...t, execucaoMediana: mediana(tempos) }))
		.filter((t) => t.emAndamento + t.suspensos + t.concluidos + t.aprovados + t.rejeitados > 0)
		.sort((a, b) => b.concluidos - a.concluidos || b.emAndamento - a.emAndamento || a.nome.localeCompare(b.nome));
	const materiais = [...contMat.values()]
		.map((c) => ({
			nome: [...c.nomes.entries()].sort((a, b) => b[1] - a[1])[0][0],
			medida: c.medida,
			servicos: c.servicos,
			quantidade: Math.round(c.quantidade * 100) / 100,
		}))
		.sort((a, b) => b.servicos - a.servicos || b.quantidade - a.quantidade)
		.slice(0, 10);

	// --- Qualidade do catálogo (chamados que entraram no período)
	const catalogo = {
		entraram: atual.entraram.length,
		peloCatalogo: atual.entraram.filter((o) => !o.tipo && o.solicitacao).length,
		naoEncontrei: atual.entraram.filter((o) => !o.tipo && !o.solicitacao).length,
		legado: atual.entraram.filter((o) => !!o.tipo).length,
		foraCatalogo: atual.entraram.filter((o) => o.fora_catalogo).length,
	};

	return {
		agora: agoraKpi,
		periodo: {
			entraram: { valor: atual.entraram.length, anterior: ant ? ant.entraram.length : null },
			resolvidos: { valor: atual.resolvidos.length, anterior: ant ? ant.resolvidos.length : null },
			primeiroAtendimento: { ...atual.primeiro, anterior: ant?.primeiro.mediana ?? null, semAtendimento: atual.semAtendimento },
			resolucao: { ...atual.resolucao, anterior: ant?.resolucao.mediana ?? null },
			avaliacao: { aprovados: atual.aprovados, rejeitados: atual.rejeitados, anterior: ant ? taxa(ant.aprovados, ant.rejeitados) : null },
		},
		fluxo: { granularidade, pontos },
		idadeFila,
		pedidos: pedidos.slice(0, 10),
		pedidosTotal: pedidos.length,
		porCategoria,
		porFrente,
		calor: { maximo: Math.max(0, ...celulas.flat()), celulas },
		reincidencias: reincidencias.slice(0, 15),
		reincidenciaTotal: reincidencias.length,
		unidades: ranking(contUnidade),
		salas: ranking(contSala),
		tecnicos,
		materiais,
		suspensao: {
			suspensoes,
			suspensasAgora: [...ativos].filter((s) => s.status === 5).length,
			horasSuspensas,
			horasExecucao,
			medianaHoras: mediana(duracoesSuspensao),
		},
		catalogo,
	};
}

// ---------------------------------------------------------------- períodos

export type PresetPeriodo = '30d' | '90d' | '12m' | 'tudo' | `ano-${number}`;

export function resolvePeriodo(preset: string, agora: Date, primeiraAbertura: Date | null): IPeriodo & { preset: PresetPeriodo } {
	const anterior = (inicio: Date, fim: Date) => ({ inicio: new Date(inicio.getTime() - (fim.getTime() - inicio.getTime())), fim: inicio });
	const fimHoje = new Date(inicioDoDia(agora).getTime() + DIA);
	const ano = /^ano-(\d{4})$/.exec(preset);
	if (ano) {
		const a = Number(ano[1]);
		const inicio = inicioDoAno(a);
		const fimAno = inicioDoAno(a + 1);
		const fim = fimAno < fimHoje ? fimAno : fimHoje;
		return { preset: `ano-${a}`, inicio, fim, anterior: { inicio: inicioDoAno(a - 1), fim: new Date(fim.getTime() - (inicio.getTime() - inicioDoAno(a - 1).getTime())) } };
	}
	if (preset === '30d' || preset === '90d') {
		const n = preset === '30d' ? 30 : 90;
		const inicio = new Date(fimHoje.getTime() - n * DIA);
		return { preset, inicio, fim: fimHoje, anterior: anterior(inicio, fimHoje) };
	}
	if (preset === 'tudo') {
		return { preset, inicio: inicioDoDia(primeiraAbertura ?? agora), fim: fimHoje, anterior: null };
	}
	const inicio = inicioDoMes(agora, -11);
	return { preset: '12m', inicio, fim: fimHoje, anterior: anterior(inicio, fimHoje) };
}
