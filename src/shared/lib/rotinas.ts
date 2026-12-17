import { prisma } from "@/shared/lib/prisma";
import { auditar } from "@/shared/lib/historico";
import { encerrarSemAvaliacao, previaSemAvaliacao } from "@/shared/lib/encerramento-automatico";

/**
 * Rotinas agendadas do sistema. Cada uma roda todo dia na hora indicada
 * (agendada pelo instrumentation.ts) e pode ser rodada à mão pelo DEV na tela
 * /rotinas. Toda execução, agendada ou manual, fica registrada na auditoria
 * (entidade 'rotina').
 */
export interface ItemPrevia {
    id: string;
    aberto: Date;
    finalizado: Date | null;
    solicitante: string | null;
    unidade: string | null;
}

interface Rotina {
    id: string;
    nome: string;
    descricao: string;
    /** Hora do dia em Brasília (UTC−3). */
    hora: number;
    /** Variável do .env que liga/desliga o agendamento. */
    variavel: string;
    previa: () => Promise<{ total: number; itens: ItemPrevia[] }>;
    executar: () => Promise<string[]>;
}

export const ROTINAS: Rotina[] = [
    {
        id: 'encerramento_sem_avaliacao',
        nome: 'Encerrar chamados sem avaliação',
        descricao:
            'Conclui os chamados em "Aguardando avaliação" cujo serviço foi finalizado há 6 meses ou mais, com a observação "Sem avaliação por parte do autor do chamado - encerrado face ao tempo decorrido."',
        hora: 3,
        variavel: 'ENCERRAMENTO_AUTOMATICO',
        previa: () => previaSemAvaliacao(),
        executar: () => encerrarSemAvaliacao(),
    },
];

export type OrigemExecucao = 'agendada' | 'manual';

export interface Execucao {
    quando: Date;
    origem: OrigemExecucao;
    usuario: string | null;
    total: number;
    ids: string[];
    duracaoMs: number;
    erro: string | null;
}

/** Agendamento ligado neste servidor? Em ENVIRONMENT=local fica desligado, salvo <VARIAVEL>=on. */
export function agendamentoLigado(rotina: Pick<Rotina, 'variavel'>): boolean {
    const opcao = process.env[rotina.variavel];
    return opcao ? opcao === 'on' : process.env.ENVIRONMENT !== 'local';
}

/** Próxima execução agendada, a partir de `agora`. */
export function proximaExecucao(rotina: Pick<Rotina, 'hora'>, agora: Date = new Date()): Date {
    const prox = new Date(agora);
    prox.setUTCHours(rotina.hora + 3, 0, 0, 0);
    if (prox <= agora) prox.setUTCDate(prox.getUTCDate() + 1);
    return prox;
}

// No globalThis: o instrumentation e as server actions podem carregar cópias diferentes deste módulo.
const g = globalThis as unknown as { __dsupRotinasRodando?: Set<string> };
const execucoesEmAndamento = (g.__dsupRotinasRodando ??= new Set<string>());

/** Roda a rotina e registra a execução (mesmo se falhar). */
export async function executarRotina(id: string, origem: OrigemExecucao, usuario_id: string | null): Promise<Execucao> {
    const rotina = ROTINAS.find((r) => r.id === id);
    if (!rotina) throw new Error(`Rotina desconhecida: ${id}`);
    if (execucoesEmAndamento.has(id)) throw new Error('Esta rotina já está rodando. Aguarde terminar.');
    execucoesEmAndamento.add(id);
    const inicio = Date.now();
    let ids: string[] = [];
    let erro: string | null = null;
    try {
        ids = await rotina.executar();
    } catch (e) {
        erro = e instanceof Error ? e.message : String(e);
        console.error(`[rotina ${id}] falhou`, e);
    } finally {
        execucoesEmAndamento.delete(id);
    }
    const duracaoMs = Date.now() - inicio;
    await auditar({
        entidade: 'rotina',
        entidade_id: id,
        acao: 'execucao',
        valor_novo: { origem, total: ids.length, ids, duracaoMs, erro },
        usuario_id,
    }).catch((e) => console.error(`[rotina ${id}] não registrou a execução`, e));
    if (ids.length || erro) console.log(`[rotina ${id}] ${origem}: ${ids.length} encerrado(s)${ids.length ? `: ${ids.join(', ')}` : ''}${erro ? ` — erro: ${erro}` : ''}`);
    return { quando: new Date(inicio), origem, usuario: null, total: ids.length, ids, duracaoMs, erro };
}

/** Últimas execuções registradas na auditoria, mais recentes primeiro. */
export async function ultimasExecucoes(id: string, quantas = 10): Promise<Execucao[]> {
    const linhas = await prisma.auditoria.findMany({
        where: { entidade: 'rotina', entidade_id: id, acao: 'execucao' },
        orderBy: { criadoEm: 'desc' },
        take: quantas,
        include: { usuario: { select: { nome: true } } },
    });
    return linhas.map((l) => {
        let v: Partial<Execucao> = {};
        try { v = JSON.parse(l.valor_novo ?? '{}'); } catch { /* registro antigo ou corrompido */ }
        return {
            quando: l.criadoEm,
            origem: v.origem === 'manual' ? 'manual' : 'agendada',
            usuario: l.usuario?.nome ?? null,
            total: Number(v.total ?? 0),
            ids: Array.isArray(v.ids) ? v.ids : [],
            duracaoMs: Number(v.duracaoMs ?? 0),
            erro: v.erro ?? null,
        };
    });
}

const CHAVE = Symbol.for('dsup.rotinasAgendadas');

/** Agenda as rotinas ligadas neste servidor. Chamado uma vez pelo instrumentation.ts. */
export function agendarRotinas() {
    const g = globalThis as unknown as Record<symbol, boolean>;
    if (g[CHAVE]) return; // o dev server pode carregar o módulo de novo
    g[CHAVE] = true;
    for (const rotina of ROTINAS) {
        if (!agendamentoLigado(rotina)) continue;
        const agendar = () => {
            const espera = proximaExecucao(rotina).getTime() - Date.now();
            setTimeout(async () => {
                try {
                    await executarRotina(rotina.id, 'agendada', null);
                } catch (e) {
                    console.error(`[rotina ${rotina.id}] não rodou`, e);
                } finally {
                    agendar();
                }
            }, espera).unref?.();
        };
        agendar();
    }
}
