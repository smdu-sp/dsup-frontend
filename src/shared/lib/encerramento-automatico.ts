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

const HORA_DO_ENCERRAMENTO_UTC = 6; // 03:00 em Brasília (UTC−3)

function msAteAProxima(agora: Date): number {
    const prox = new Date(agora);
    prox.setUTCHours(HORA_DO_ENCERRAMENTO_UTC, 0, 0, 0);
    if (prox <= agora) prox.setUTCDate(prox.getUTCDate() + 1);
    return prox.getTime() - agora.getTime();
}

const CHAVE = Symbol.for('dsup.encerramentoAutomatico');

/** Agenda o encerramento para todo dia às 03:00 (Brasília). Chamado pelo instrumentation.ts. */
export function agendarEncerramentoAutomatico() {
    const g = globalThis as unknown as Record<symbol, boolean>;
    if (g[CHAVE]) return; // o dev server pode carregar o módulo de novo
    g[CHAVE] = true;
    const rodar = async () => {
        try {
            const ids = await encerrarSemAvaliacao();
            if (ids.length) console.log(`[encerramento automático] ${ids.length} chamado(s) concluído(s) sem avaliação: ${ids.join(', ')}`);
        } catch (erro) {
            console.error('[encerramento automático] falhou', erro);
        } finally {
            setTimeout(rodar, msAteAProxima(new Date())).unref?.();
        }
    };
    setTimeout(rodar, msAteAProxima(new Date())).unref?.();
}
