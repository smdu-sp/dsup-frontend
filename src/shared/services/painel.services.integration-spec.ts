import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import { calcularPainel, resolvePeriodo, type IOrdemPainel, type IServicoPainel } from '@/lib/painel/indicadores';
import { carregarPainel } from './painel.services';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);

// Datas em UTC; Brasília = UTC−3.
const d = (s: string) => new Date(s);
const H = 3_600_000;

function o(id: string, aberto: string, status: number, extra: Partial<IOrdemPainel> = {}): IOrdemPainel {
	return {
		id, aberto: d(aberto), status,
		unidade: { id: 'u1', sigla: 'UT', nome: 'Unidade Teste' }, andar: 8, sala: '801',
		tipo: null, categoria: { id: 'c1', nome: 'Elétrica' }, subcategoria: null,
		solicitacao: { id: 's1', nome: 'Lâmpada' }, frente: null, fora_catalogo: false, servicos: [], ...extra,
	};
}
function s(inicio: string, fim: string | null, status: number, extra: Partial<IServicoPainel> = {}): IServicoPainel {
	return { tecnico: { id: 't1', nome: 'Técnico 1' }, inicio: d(inicio), fim: fim ? d(fim) : null, status, avaliado_em: null, suspensoes: [], materiais: [], ...extra };
}

describe('painel: cálculo dos indicadores', () => {
	const agora = d('2026-03-31T15:00:00Z');
	const periodo = { inicio: d('2026-03-01T03:00:00Z'), fim: d('2026-04-01T03:00:00Z'), anterior: { inicio: d('2026-01-29T03:00:00Z'), fim: d('2026-03-01T03:00:00Z') } };

	it('conta cada sala de um chamado com várias salas, e a reincidência por sala', () => {
		const s83b = { id: 'sa', nome: '83B' };
		const s84 = { id: 'sb', nome: '84' };
		const r = calcularPainel([
			o('M1', '2026-03-02T12:00:00Z', 1, { sala: '83B, 84', salas: [s83b, s84] }),
			o('M2', '2026-03-05T12:00:00Z', 1, { sala: '84', salas: [s84] }),
			o('M3', '2026-03-06T12:00:00Z', 1, { sala: '83B, 84', salas: [s83b, s84] }),
			o('M4', '2026-03-07T12:00:00Z', 1, { sala: '801', solicitacao: { id: 's2', nome: 'Tomada' } }), // antigo: pelo texto
		], periodo, agora);
		expect(r.salas).toEqual([
			{ rotulo: 'UT · 8º andar · 84', total: 3 },
			{ rotulo: 'UT · 8º andar · 83B', total: 2 },
			{ rotulo: 'UT · 8º andar · 801', total: 1 },
		]);
		// Na 84: M1, M2, M3. Na 83B: M1 e M3 — casos diferentes, não se fundem.
		expect(r.reincidencias.map((x) => [x.local, x.chamados.map((c) => c.id).sort().join()])).toEqual(
			expect.arrayContaining([['UT · 8º andar · 84', 'M1,M2,M3'], ['UT · 8º andar · 83B', 'M1,M3']]),
		);
		expect(r.reincidencias).toHaveLength(2);
		// Os mesmos chamados em duas salas viram um caso só, com as salas juntas.
		const dupla = calcularPainel([
			o('N1', '2026-03-02T12:00:00Z', 1, { sala: '83B, 84', salas: [s83b, s84] }),
			o('N2', '2026-03-05T12:00:00Z', 1, { sala: '83B, 84', salas: [s83b, s84] }),
		], periodo, agora);
		expect(dupla.reincidencias.map((x) => x.local)).toEqual(['UT · 8º andar · 83B, 84']);
	});

	const ordens: IOrdemPainel[] = [
		// Resolvido em 2 dias; atendido 4h depois; aprovado.
		o('A', '2026-03-02T12:00:00Z', 4, {
			servicos: [s('2026-03-02T16:00:00Z', '2026-03-04T12:00:00Z', 3, {
				avaliado_em: d('2026-03-05T12:00:00Z'),
				materiais: [{ nome: 'LÂMPADAS', quantidade: 2, medida: 'un' }],
				suspensoes: [{ inicio: d('2026-03-03T12:00:00Z'), termino: d('2026-03-04T00:00:00Z') }],
			})],
		}),
		// Mesmo pedido, mesmo local, 10 dias depois: reincidência. Rejeitado e refeito.
		o('B', '2026-03-12T12:00:00Z', 3, {
			servicos: [
				s('2026-03-12T14:00:00Z', '2026-03-13T12:00:00Z', 4, { avaliado_em: d('2026-03-14T12:00:00Z'), materiais: [{ nome: 'lampada', quantidade: 1, medida: 'UN' }] }),
				s('2026-03-15T12:00:00Z', '2026-03-16T12:00:00Z', 2),
			],
		}),
		// Na fila há 50 dias (demanda reprimida), com serviço em andamento. Aberto num domingo, 20h de Brasília.
		o('C', '2026-02-08T23:00:00Z', 2, { categoria: null, solicitacao: null, tipo: 'Outros', servicos: [s('2026-02-20T12:00:00Z', null, 1, { tecnico: { id: 't2', nome: 'Técnico 2' } })] }),
		// Aberto ontem, sem técnico.
		o('D', '2026-03-30T13:00:00Z', 1, { solicitacao: null }),
		// Legado: serviço "em andamento" num chamado concluído não pode contar como carga.
		o('E', '2025-01-10T12:00:00Z', 4, { servicos: [s('2025-01-10T13:00:00Z', '2025-01-11T13:00:00Z', 1, { tecnico: { id: 't3', nome: 'Técnico 3' } })] }),
	];
	const p = calcularPainel(ordens, periodo, agora);

	it('situação agora: fila, reprimida, aguardando avaliação, sem técnico', () => {
		expect(p.agora).toMatchObject({ naFila: 2, emAndamento: 1, reprimida: 1, aguardandoAvaliacao: 1, semTecnico: 1 });
		// B terminou em 16/03 12h; agora é 31/03 15h.
		expect(p.agora.aguardandoAvaliacaoMediana).toBeCloseTo(15 * 24 + 3);
		expect(p.idadeFila.map((f) => f.total)).toEqual([1, 0, 0, 0, 1]);
	});

	it('período: entrada, resolução, tempos e avaliação', () => {
		expect(p.periodo.entraram).toEqual({ valor: 3, anterior: 1 });
		expect(p.periodo.resolvidos).toEqual({ valor: 2, anterior: 0 });
		// A: 4h; B: 2h; D: sem técnico.
		expect(p.periodo.primeiroAtendimento.mediana).toBeCloseTo(3);
		expect(p.periodo.primeiroAtendimento.semAtendimento).toBe(1);
		// A: 48h; B: do aberto ao fim do último serviço = 96h.
		expect(p.periodo.resolucao.mediana).toBeCloseTo(72);
		expect(p.periodo.avaliacao).toMatchObject({ aprovados: 1, rejeitados: 1 });
	});

	it('fluxo semanal com a fila ao fim de cada semana', () => {
		expect(p.fluxo.granularidade).toBe('semana');
		expect(p.fluxo.pontos.reduce((t, x) => t + x.entraram, 0)).toBe(3);
		// A grade começa na segunda 23/02; ao fim dessa semana só C está na fila.
		expect(p.fluxo.pontos[0]).toMatchObject({ rotulo: '23/02', fila: 1 });
		expect(p.fluxo.pontos.at(-1)!.fila).toBe(2);
	});

	it('pedidos, reincidência, calor, técnicos, materiais e suspensão', () => {
		expect(p.pedidos[0]).toMatchObject({ chave: 'sol:s1', total: 2 });
		expect(p.reincidencias).toHaveLength(1);
		expect(p.reincidencias[0].chamados.map((c) => c.id)).toEqual(['A', 'B']);
		// A: segunda (dia 0), 9h em Brasília.
		expect(p.calor.celulas[0][9]).toBe(1);
		const t1 = p.tecnicos.find((t) => t.id === 't1')!;
		expect(t1).toMatchObject({ concluidos: 3, aprovados: 1, rejeitados: 1, emAndamento: 0 });
		expect(p.tecnicos.find((t) => t.id === 't2')).toMatchObject({ emAndamento: 1 });
		expect(p.tecnicos.find((t) => t.id === 't3')).toBeUndefined();
		expect(p.materiais).toEqual([{ nome: expect.any(String), medida: expect.any(String), servicos: 2, quantidade: 3 }]);
		expect(p.suspensao).toMatchObject({ suspensoes: 1, horasSuspensas: 12 });
		expect(p.catalogo).toMatchObject({ entraram: 3, peloCatalogo: 2, naoEncontrei: 1, legado: 0 });
	});

	it('períodos pré-definidos no horário de Brasília', () => {
		const agora2 = d('2026-12-12T12:00:00Z');
		const doze = resolvePeriodo('12m', agora2, null);
		expect(doze.inicio.toISOString()).toBe('2026-01-01T03:00:00.000Z');
		expect(doze.fim.toISOString()).toBe('2026-12-13T03:00:00.000Z');
		const ano = resolvePeriodo('ano-2025', agora2, null);
		expect([ano.inicio.toISOString(), ano.fim.toISOString()]).toEqual(['2025-01-01T03:00:00.000Z', '2026-01-01T03:00:00.000Z']);
		expect(resolvePeriodo('tudo', agora2, d('2024-08-14T19:00:00Z')).anterior).toBeNull();
		expect(resolvePeriodo('qualquer', agora2, null).preset).toBe('12m');
		expect(30 * 24 * H).toBe(resolvePeriodo('30d', agora2, null).fim.getTime() - resolvePeriodo('30d', agora2, null).inicio.getTime());
	});
});

describe('painel.services (integração)', () => {
	let seed: UsuariosSeed;

	beforeEach(async () => {
		await resetDb();
		seed = await seedBase();
		const cat = await prisma.categoria.create({ data: { nome: 'Manutenção Elétrica' } });
		const outra = await prisma.unidade.create({ data: { nome: 'Outra', sigla: 'OU', codigo: '002' } });
		const base = { andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '1', observacoes: 'Teste do painel' };
		await prisma.ordem.create({ data: { ...base, id: 'P-1', unidade_id: seed.unidade.id, categoria_id: cat.id } });
		await prisma.ordem.create({ data: { ...base, id: 'P-2', unidade_id: seed.unidade.id, tipo_id: seed.tipoChamado.id, status: 2 } });
		await prisma.ordem.create({ data: { ...base, id: 'P-3', unidade_id: outra.id, categoria_id: cat.id } });
		await prisma.servico.create({ data: { ordem_id: 'P-2', tecnico_id: seed.tec.id } });
	});

	afterAll(async () => {
		await resetDb();
		await prisma.$disconnect();
	});

	it('só ADM (e DEV) abre o painel', async () => {
		comoUsuario(seed.tec);
		expect(await carregarPainel()).toEqual({ ok: false, error: expect.any(String) });
		comoUsuario(seed.usr);
		expect((await carregarPainel()).ok).toBe(false);
		comoUsuario(seed.dev);
		expect((await carregarPainel()).ok).toBe(true);
	});

	it('carrega os números e respeita os filtros de categoria e unidade', async () => {
		comoUsuario(seed.adm);
		const tudo = await carregarPainel({ periodo: '30d' });
		if (!tudo.ok) throw new Error(tudo.error);
		expect(tudo.data.periodo.entraram.valor).toBe(3);
		expect(tudo.data.agora).toMatchObject({ naFila: 3, emAndamento: 1, semTecnico: 2 });
		expect(tudo.data.tecnicos).toEqual([expect.objectContaining({ id: seed.tec.id, emAndamento: 1 })]);
		expect(tudo.data.filtro.preset).toBe('30d');

		const unidade = await carregarPainel({ periodo: '30d', unidade_id: seed.unidade.id });
		if (!unidade.ok) throw new Error(unidade.error);
		expect(unidade.data.periodo.entraram.valor).toBe(2);

		const semCategoria = await carregarPainel({ periodo: '30d', categoria_id: 'nenhuma' });
		if (!semCategoria.ok) throw new Error(semCategoria.error);
		expect(semCategoria.data.periodo.entraram.valor).toBe(1);
		expect(semCategoria.data.pendentesClassificacao).toBe(1);
	});
});
