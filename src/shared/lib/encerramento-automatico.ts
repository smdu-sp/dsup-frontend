import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/lib/prisma";
import { auditar } from "@/shared/lib/historico";
import { MESES_SEM_AVALIACAO, OBS_SEM_AVALIACAO } from "@/lib/chamado";

/** Início do prazo: quem terminou o serviço antes disso já passou do limite. */
export function limiteSemAvaliacao(agora: Date = new Date()): Date {
    const d = new Date(agora);
    d.setMonth(d.getMonth() - MESES_SEM_AVALIACAO);
    return d;
}

/**
 * Chamados em "Aguardando avaliação" cujo serviço foi finalizado há
 * MESES_SEM_AVALIACAO meses ou mais. Um serviço sem data de fim, ou finalizado
 * depois do limite, deixa o chamado de fora (houve movimento recente).
 */
export function whereSemAvaliacao(agora: Date = new Date()): Prisma.OrdemWhereInput {
    const limite = limiteSemAvaliacao(agora);
    return {
        status: 3,
        servicos: {
            some: { status: 2 },
            none: { OR: [{ data_fim: null }, { data_fim: { gte: limite } }] },
        },
    };
}

/**
 * Conclui como resolvidos os chamados sem avaliação há MESES_SEM_AVALIACAO
 * meses: o serviço vira "aprovado" com a observação OBS_SEM_AVALIACAO, o
 * chamado vai para Concluído (histórico com usuário nulo = sistema) e fica uma
 * linha na auditoria. Pode rodar mais de uma vez ao mesmo tempo (várias
 * instâncias do servidor): cada chamado só é encerrado por quem conseguir
 * mudar o status dele.
 */
export async function encerrarSemAvaliacao(agora: Date = new Date()): Promise<string[]> {
    const candidatos = await prisma.ordem.findMany({
        where: whereSemAvaliacao(agora),
        select: { id: true },
        orderBy: { data_solicitacao: 'asc' },
    });
    const encerrados: string[] = [];
    for (const { id } of candidatos) {
        const ok = await prisma.$transaction(async (tx) => {
            // Não usa mudarStatusOrdem: aqui tudo precisa estar na mesma transação.
            const ordem = await tx.ordem.updateMany({ where: { id, status: 3 }, data: { status: 4 } });
            if (ordem.count === 0) return false;
            await tx.servico.updateMany({
                where: { ordem_id: id, status: 2 },
                data: { status: 3, observacao: OBS_SEM_AVALIACAO, avaliado_em: agora },
            });
            await tx.historicoStatus.create({ data: { ordem_id: id, status_anterior: 3, status_novo: 4, usuario_id: null } });
            await auditar({
                entidade: 'ordem',
                entidade_id: id,
                acao: 'encerramento_automatico',
                campo: 'status',
                valor_anterior: '3',
                valor_novo: '4',
                usuario_id: null,
            }, tx);
            return true;
        });
        if (ok) encerrados.push(id);
    }
    return encerrados;
}

/** Chamados que seriam encerrados agora (sem alterar nada). */
export async function previaSemAvaliacao(agora: Date = new Date(), limite = 200) {
    const where = whereSemAvaliacao(agora);
    const [total, ordens] = await Promise.all([
        prisma.ordem.count({ where }),
        prisma.ordem.findMany({
            where,
            orderBy: { data_solicitacao: 'asc' },
            take: limite,
            select: {
                id: true,
                data_solicitacao: true,
                solicitante: { select: { nome: true } },
                unidade: { select: { sigla: true } },
                servicos: { where: { status: 2 }, select: { data_fim: true }, orderBy: { data_fim: 'desc' }, take: 1 },
            },
        }),
    ]);
    return {
        total,
        itens: ordens.map((o) => ({
            id: o.id,
            aberto: o.data_solicitacao,
            finalizado: o.servicos[0]?.data_fim ?? null,
            solicitante: o.solicitante?.nome ?? null,
            unidade: o.unidade?.sigla ?? null,
        })),
    };
}
