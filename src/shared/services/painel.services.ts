'use server';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { requerPermissao } from '@/shared/lib/permissao';
import { PENDENTE } from '@/shared/lib/classificacao';
import { falha, sucesso, type Resultado } from '@/shared/lib/resultado';
import { encerradoSemAvaliacao } from '@/lib/chamado';
import { calcularPainel, resolvePeriodo, type IOrdemPainel, type IPainel, type PresetPeriodo } from '@/lib/painel/indicadores';

// Painel de indicadores do atendimento (só ADM). Carrega os chamados do
// recorte (categoria/unidade) inteiros, porque a fila de cada mês depende
// dos chamados abertos antes do período; o volume (centenas por ano) cabe
// folgado em memória. As contas ficam em lib/painel/indicadores.ts.

export interface FiltroPainel {
	periodo?: string;
	/** '' = todas; 'nenhuma' = chamados antigos sem categoria. */
	categoria_id?: string;
	unidade_id?: string;
}

export interface IPainelCompleto extends IPainel {
	filtro: { preset: PresetPeriodo; inicio: string; fim: string; anterior: { inicio: string; fim: string } | null };
	/** Chamados (de qualquer data) ainda sem classificação completa no catálogo. */
	pendentesClassificacao: number;
	geradoEm: string;
}

function recorte(f: FiltroPainel): Prisma.OrdemWhereInput {
	const where: Prisma.OrdemWhereInput = {};
	if (f.categoria_id === 'nenhuma') where.categoria_id = null;
	else if (f.categoria_id) where.categoria_id = f.categoria_id;
	if (f.unidade_id) where.unidade_id = f.unidade_id;
	return where;
}

export async function carregarPainel(filtros: FiltroPainel = {}): Promise<Resultado<IPainelCompleto>> {
	try {
		const usuario = await getUsuarioAtual();
		requerPermissao(usuario, ['ADM']);

		const where = recorte(filtros);
		const agora = new Date();
		const [linhas, primeira, pendentes] = await Promise.all([
			prisma.ordem.findMany({
				where,
				select: {
					id: true,
					data_solicitacao: true,
					status: true,
					andar: true,
					sala: true,
					salas: { select: { sala: { select: { id: true, nome: true } } } },
					frente: true,
					fora_catalogo: true,
					unidade: { select: { id: true, sigla: true, nome: true } },
					tipoChamado: { select: { nome: true } },
					categoria: { select: { id: true, nome: true } },
					subcategoria: { select: { id: true, nome: true } },
					solicitacao: { select: { id: true, nome: true } },
					servicos: {
						select: {
							data_inicio: true,
							data_fim: true,
							status: true,
							avaliado_em: true,
							observacao: true,
							tecnico: { select: { id: true, nome: true } },
							suspensoes: { select: { inicio: true, termino: true } },
							materiais: { select: { nome: true, quantidade: true, medida: true } },
						},
					},
				},
			}),
			prisma.ordem.findFirst({ where, orderBy: { data_solicitacao: 'asc' }, select: { data_solicitacao: true } }),
			prisma.ordem.count({ where: { AND: [where, PENDENTE, { fora_catalogo: false }] } }),
		]);

		const ordens: IOrdemPainel[] = linhas.map((o) => ({
			id: o.id,
			aberto: o.data_solicitacao,
			status: o.status,
			unidade: o.unidade,
			andar: o.andar,
			sala: o.sala,
			salas: o.salas.map((l) => l.sala),
			tipo: o.tipoChamado?.nome ?? null,
			categoria: o.categoria,
			subcategoria: o.subcategoria,
			solicitacao: o.solicitacao,
			frente: o.frente,
			fora_catalogo: o.fora_catalogo,
			servicos: o.servicos.map((s) => ({
				tecnico: s.tecnico,
				inicio: s.data_inicio,
				fim: s.data_fim,
				status: s.status,
				avaliado_em: s.avaliado_em,
				semAvaliacao: encerradoSemAvaliacao(s),
				suspensoes: s.suspensoes,
				materiais: s.materiais,
			})),
		}));

		const periodo = resolvePeriodo(filtros.periodo ?? '12m', agora, primeira?.data_solicitacao ?? null);
		const painel = calcularPainel(ordens, periodo, agora);
		return sucesso({
			...painel,
			filtro: {
				preset: periodo.preset,
				inicio: periodo.inicio.toISOString(),
				fim: periodo.fim.toISOString(),
				anterior: periodo.anterior ? { inicio: periodo.anterior.inicio.toISOString(), fim: periodo.anterior.fim.toISOString() } : null,
			},
			pendentesClassificacao: pendentes,
			geradoEm: agora.toISOString(),
		});
	} catch (e) {
		return falha(e);
	}
}
