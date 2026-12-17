'use server'

import { getUsuarioAtual } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao } from "@/shared/lib/permissao";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";
import {
    agendamentoLigado, executarRotina, proximaExecucao, ROTINAS, ultimasExecucoes,
    type Execucao, type ItemPrevia,
} from "@/shared/lib/rotinas";

export interface IRotina {
    id: string;
    nome: string;
    descricao: string;
    /** "todo dia às 03:00". */
    horario: string;
    variavel: string;
    agendada: boolean;
    proxima: Date | null;
    previa: { total: number; itens: ItemPrevia[] };
    execucoes: Execucao[];
}

/** Tela de rotinas (só DEV): situação, prévia do que a rotina faria agora e últimas execuções. */
async function listar(): Promise<Resultado<IRotina[]>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, []);
        const lista = await Promise.all(ROTINAS.map(async (r) => {
            const agendada = agendamentoLigado(r);
            const [previa, execucoes] = await Promise.all([r.previa(), ultimasExecucoes(r.id)]);
            return {
                id: r.id,
                nome: r.nome,
                descricao: r.descricao,
                horario: `todo dia às ${String(r.hora).padStart(2, '0')}:00`,
                variavel: r.variavel,
                agendada,
                proxima: agendada ? proximaExecucao(r) : null,
                previa,
                execucoes,
            };
        }));
        return sucesso(lista);
    } catch (erro) {
        return falha(erro);
    }
}

/** Roda a rotina agora, fora do horário. Só DEV. */
async function executar(id: string): Promise<Resultado<Execucao>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, []);
        if (!ROTINAS.some((r) => r.id === id)) throw new ErroDeNegocio('Rotina não encontrada.');
        let execucao: Execucao;
        try {
            execucao = await executarRotina(id, 'manual', usuario.id);
        } catch (e) {
            throw new ErroDeNegocio(e instanceof Error ? e.message : 'Não foi possível rodar a rotina.');
        }
        if (execucao.erro) throw new ErroDeNegocio(`A rotina falhou: ${execucao.erro}`);
        return sucesso({ ...execucao, usuario: usuario.nome });
    } catch (erro) {
        return falha(erro);
    }
}

export { executar, listar };
