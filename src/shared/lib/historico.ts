import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/lib/prisma";

// Status do chamado (Ordem.status):
// 1 = Aberto, 2 = Em andamento, 3 = Aguardando avaliação, 4 = Concluído.
export const STATUS_ORDEM = ['', 'Aberto', 'Em andamento', 'Aguardando avaliação', 'Concluído'] as const;

type Tx = Prisma.TransactionClient;

/**
 * Muda o status do chamado e grava a transição em `historico_status`, na
 * mesma transação. Sempre use esta função para mudar `Ordem.status`: é o
 * histórico que alimenta o TMA, o tempo até o primeiro atendimento e a
 * demanda reprimida do painel. Mudança para o mesmo status não gera linha.
 */
export async function mudarStatusOrdem(
    ordem_id: string,
    status_novo: number,
    usuario_id: string | null,
    dadosExtras: Omit<Prisma.OrdemUpdateInput, 'status'> = {},
) {
    return prisma.$transaction(async (tx) => {
        const atual = await tx.ordem.findUniqueOrThrow({ where: { id: ordem_id }, select: { status: true } });
        const ordem = await tx.ordem.update({
            where: { id: ordem_id },
            data: { ...dadosExtras, status: status_novo },
            include: { solicitante: true },
        });
        if (atual.status !== status_novo) {
            await tx.historicoStatus.create({
                data: { ordem_id, status_anterior: atual.status, status_novo, usuario_id },
            });
        }
        return ordem;
    });
}

/** Registra a abertura (status nulo → 1) dentro da transação de criação. */
export async function registrarAbertura(tx: Tx, ordem_id: string, usuario_id: string) {
    await tx.historicoStatus.create({ data: { ordem_id, status_anterior: null, status_novo: 1, usuario_id } });
}

/**
 * Grava uma linha na trilha de auditoria. `valor_anterior`/`valor_novo` são
 * serializados como texto (objetos viram JSON).
 */
export async function auditar(
    dados: {
        entidade: string;
        entidade_id: string;
        acao: string;
        campo?: string;
        valor_anterior?: unknown;
        valor_novo?: unknown;
        usuario_id: string | null;
    },
    tx: Tx | typeof prisma = prisma,
) {
    const texto = (v: unknown) =>
        v === undefined || v === null ? null : typeof v === 'string' ? v : JSON.stringify(v);
    await tx.auditoria.create({
        data: {
            entidade: dados.entidade,
            entidade_id: dados.entidade_id,
            acao: dados.acao,
            campo: dados.campo,
            valor_anterior: texto(dados.valor_anterior),
            valor_novo: texto(dados.valor_novo),
            usuario_id: dados.usuario_id,
        },
    });
}
