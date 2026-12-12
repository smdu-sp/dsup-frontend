'use server'

import { prisma } from "@/shared/lib/prisma";
import { getUsuarioAtual } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao } from "@/shared/lib/permissao";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";

export interface IChamadoPeriodoAno {
    Finalizado: string;
    '#': string;
    Prioridade: string;
    Tipo: string;
    Categoria: string;
    Subcategoria: string;
    'Solicitação': string;
    Frente: string;
    Status: string;
    Unidade: string;
    Andar: string;
    Sala: string;
    Solicitante: string;
    'Tratar com': string;
    Telefone: string;
    'Técnico Responsável': string;
    'Data de Abertura': string;
    'Data de Encerramento': string;
    'Observações': string;
}

async function listarChamadosPeriodoAno(ano_inicio: number = 2024, ano_fim: number = 2024): Promise<Resultado<IChamadoPeriodoAno[]>> {
    const usuario = await getUsuarioAtual();
    try {
        // Fix: era @Permissoes('SUP', 'ADM') no Nest — 'SUP' não existe no
        // enum Permissao, então na prática já só ADM (e DEV) passavam.
        requerPermissao(usuario, ['ADM']);

        const prioridades = ['', 'Baixa', 'Média', 'Alta', 'Urgente'];
        const frentes = { PROPRIA: 'Execução própria', TERCEIRIZADA: 'Terceirizada', CONDOMINIAL: 'Condominial' } as const;
        const status = ['', 'Aberto', 'Em Andamento', 'Aguardando avaliação', 'Concluído'];

        if (!ano_fim) ano_fim = ano_inicio;
        if (ano_inicio > ano_fim || ano_inicio < 2024 || ano_fim < 2024) {
            throw new ErroDeNegocio('O ano inicial deve ser 2024 ou depois, e não pode ser maior que o ano final.');
        }

        const chamados = await prisma.ordem.findMany({
            where: {
                data_solicitacao: {
                    gte: new Date(ano_inicio, 0, 1),
                    lt: new Date(ano_fim + 1, 0, 1),
                },
            },
            orderBy: { data_solicitacao: 'asc' },
            select: {
                id: true,
                andar: true,
                sala: true,
                tratar_com: true,
                telefone: true,
                observacoes: true,
                data_solicitacao: true,
                prioridade: true,
                tipoChamado: { select: { nome: true } },
                categoria: { select: { nome: true } },
                subcategoria: { select: { nome: true } },
                solicitacao: { select: { nome: true } },
                frente: true,
                status: true,
                solicitante: { select: { nome: true } },
                unidade: { select: { sigla: true } },
                servicos: {
                    orderBy: { data_inicio: 'desc' },
                    select: { data_fim: true, tecnico: { select: { nome: true } } },
                },
            },
        });

        return sucesso(chamados.map((chamado) => ({
            Finalizado: chamado.status === 4 ? 'Sim' : 'Não',
            '#': chamado.id,
            Prioridade: prioridades[chamado.prioridade],
            // Tipo: classificação legada (só chamados antigos).
            Tipo: chamado.tipoChamado?.nome ?? '',
            Categoria: chamado.categoria?.nome ?? '',
            Subcategoria: chamado.subcategoria?.nome ?? '',
            'Solicitação': chamado.solicitacao?.nome ?? '',
            Frente: chamado.frente ? frentes[chamado.frente] : '',
            Status: status[chamado.status],
            Unidade: chamado.unidade.sigla,
            Andar: String(chamado.andar),
            Sala: chamado.sala,
            Solicitante: chamado.solicitante.nome,
            'Tratar com': chamado.tratar_com ?? '',
            Telefone: chamado.telefone,
            'Técnico Responsável': chamado.servicos[0]?.tecnico?.nome ?? '',
            'Data de Abertura': new Date(chamado.data_solicitacao).toLocaleDateString().split('T')[0],
            'Data de Encerramento': chamado.servicos[0]?.data_fim
                ? new Date(chamado.servicos[0].data_fim).toLocaleDateString().split('T')[0]
                : '',
            'Observações': chamado.observacoes,
        })) as unknown as IChamadoPeriodoAno[]);
    } catch (erro) {
        return falha(erro);
    }
}

export {
    listarChamadosPeriodoAno,
};
