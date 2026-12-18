'use server'

import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/lib/prisma";
import { getUsuarioAtual } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao, AcaoNaoAutorizada, SEM_SESSAO } from "@/shared/lib/permissao";
import { verificaPagina, verificaLimite } from "@/shared/lib/paginacao";
import { auditar, registrarAbertura } from "@/shared/lib/historico";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";
import { PENDENTE, resolveClassificacao } from "@/shared/lib/classificacao";
import { IUnidade } from "./unidade.services";
import { IUsuario } from "./usuario.services";
import { IServico } from "./servico.services";
import { ITipoChamado } from "./tipoChamado.services";
import { textoDoLocal } from "@/lib/sala-padrao";
import {
    DIAS_PARADO, DIAS_SEM_AVALIACAO, PRIORIDADE_ATENCAO, TECNICO_EU, TECNICO_NENHUM, intervaloDoPeriodo,
    periodoValido, prioridadeValida, situacaoValida,
} from "@/lib/filtro-chamados";

export interface IOrdem {
    id: string;
    unidade_id: string;
    unidade?: IUnidade;
    andar: number;
    sala: string;
    solicitante_id: string;
    solicitante?: IUsuario;
    tratar_com?: string;
    data_solicitacao: Date;
    /** Legado: nulo nos chamados abertos pelo catálogo novo. */
    tipo_id: string | null;
    tipoChamado?: ITipoChamado | null;
    sala_id?: string | null;
    categoria_id?: string | null;
    categoria?: { id: string; nome: string; icone: string | null } | null;
    subcategoria_id?: string | null;
    subcategoria?: { id: string; nome: string } | null;
    solicitacao_id?: string | null;
    solicitacao?: { id: string; nome: string } | null;
    frente?: 'PROPRIA' | 'TERCEIRIZADA' | 'CONDOMINIAL' | null;
    fora_catalogo?: boolean;
    /** Ainda falta completar a classificação (fila de reclassificação). */
    classificacaoPendente?: boolean;
    status: number;
    prioridade: number;
    observacoes: string;
    telefone: string;
    servicos: IServico[];
    suspensaoAtiva?: boolean;
    /** Quem abriu, quando a equipe abriu em nome do solicitante. */
    abertoPor?: { id: string; nome: string } | null;
}

export interface IPaginadoOrdem {
    data: IOrdem[];
    total: number;
    pagina: number;
    limite: number;
}

// Mesma lógica de OrdensService.geraId(): NNNN-AA, incrementando o último
// cadastrado no ano corrente.
async function geraId(): Promise<string> {
    const agora = new Date();
    const data = agora.getFullYear().toString().substring(2);
    let numerico = 1;
    const ultimoCadastrado = await prisma.ordem.findFirst({
        where: { id: { endsWith: data } },
        orderBy: { data_solicitacao: 'desc' },
    });
    if (ultimoCadastrado) numerico = parseInt(ultimoCadastrado.id.substring(0, 4)) + 1;
    return `${numerico.toString().padStart(4, '0')}-${data}`;
}

// Assinaturas de retorno abaixo mantêm os mesmos tipos "não-undefined" do
// fetch original — na prática já podiam devolver undefined/objeto de erro em
// erro (o .then() do fetch só não deixava o TypeScript enxergar isso através
// do JSON.parse).
export interface IFiltrosExtras {
    /** 'nenhuma' = sem categoria. */
    categoria_id?: string;
    /** Número ou trecho da descrição. */
    busca?: string;
    /** Id do técnico, 'eu' (quem está logado) ou 'nenhum' (na fila sem técnico atuando). */
    tecnico?: string;
    /** Abertura: '7d' | '30d' | '90d' | 'ano' | 'personalizado' (com de/até, AAAA-MM-DD). */
    periodo?: string;
    de?: string;
    ate?: string;
    andar?: number | null;
    /** Sala cadastrada: acha também os chamados com várias salas. */
    sala_id?: string;
    /** '1'…'4' ou 'alta' (alta ou urgente). */
    prioridade?: string;
    /** 'parado' | 'suspenso' | 'sem_avaliacao' | 'sem_classificacao' (os recortes do painel). */
    situacao?: string;
}

const DIA_MS = 86_400_000;

/** Precisa de atenção: aberto/em andamento com prioridade alta+ ou aberto há mais de DIAS_PARADO dias. */
function whereAtencao(agora: Date): Prisma.OrdemWhereInput {
    return {
        status: { in: [1, 2] },
        OR: [
            { prioridade: { gte: PRIORIDADE_ATENCAO } },
            { data_solicitacao: { lt: new Date(agora.getTime() - DIAS_PARADO * DIA_MS) } },
        ],
    };
}
/** Técnico atuando: serviço não encerrado, em execução (1) ou suspenso (5) — como no painel. */
const ATUANDO: Prisma.ServicoWhereInput = { data_fim: null, status: { in: [1, 5] } };

function filtrosExtras(f: IFiltrosExtras, usuarioId: string, agora = new Date()): Prisma.OrdemWhereInput[] {
    const e: Prisma.OrdemWhereInput[] = [];
    const busca = f.busca?.trim();
    if (busca) e.push({ OR: [{ id: { contains: busca } }, { observacoes: { contains: busca } }] });

    if (f.tecnico === TECNICO_NENHUM) e.push({ status: { in: [1, 2] }, servicos: { none: ATUANDO } });
    else if (f.tecnico) e.push({ servicos: { some: { tecnico_id: f.tecnico === TECNICO_EU ? usuarioId : f.tecnico } } });

    const periodo = intervaloDoPeriodo(periodoValido(f.periodo), f.de ?? '', f.ate ?? '', agora);
    if (periodo.inicio || periodo.fim) e.push({ data_solicitacao: { ...(periodo.inicio && { gte: periodo.inicio }), ...(periodo.fim && { lt: periodo.fim }) } });

    if (f.sala_id) e.push({ salas: { some: { sala_id: f.sala_id } } });
    else if (Number.isInteger(f.andar)) e.push({ andar: f.andar as number });

    const prioridade = prioridadeValida(f.prioridade);
    if (prioridade === 'alta') e.push({ prioridade: { gte: 3 } });
    else if (prioridade) e.push({ prioridade: Number(prioridade) });

    switch (situacaoValida(f.situacao)) {
        case 'atencao':
            e.push(whereAtencao(agora));
            break;
        case 'parado':
            e.push({ status: { in: [1, 2] }, data_solicitacao: { lt: new Date(agora.getTime() - DIAS_PARADO * DIA_MS) } });
            break;
        case 'suspenso':
            e.push({ status: 2, servicos: { some: { status: 5, data_fim: null } } });
            break;
        case 'sem_avaliacao': {
            const limite = new Date(agora.getTime() - DIAS_SEM_AVALIACAO * DIA_MS);
            e.push({ status: 3, data_solicitacao: { lt: limite }, servicos: { none: { data_fim: { gte: limite } } } });
            break;
        }
        case 'sem_classificacao':
            e.push(PENDENTE);
            break;
    }
    return e;
}

async function buscarTudo(status: number = 1, pagina: number = 1, limite: number = 10,
    unidade_id: string = '',
    solicitante_id: string = '',
    andar: number = 0,
    sala: string = '',
    tipo_id: string = '',
    /** Filtros da lista nova (ver IFiltrosExtras). */
    extras: IFiltrosExtras = {},
): Promise<IPaginadoOrdem> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        [pagina, limite] = verificaPagina(pagina, limite);
        const searchParams = {
            // Fix: status vindo faltando/NaN não é mais tratado como filtro
            // válido (antes gerava um 500 no Nest — bug de caracterização).
            ...(Number.isFinite(status) && status !== 0 && { status }),
            ...(unidade_id !== '' && { unidade_id }),
            ...(solicitante_id !== '' && { solicitante_id }),
            ...(sala !== '' && { sala }),
            // Caracterização: esse filtro por "andar" é morto no Nest original
            // (a condição espalha `sala` de novo em vez de `andar`) — não é
            // um dos 3 bugs aprovados pra correção, preservado como estava.
            ...(andar !== 0 && { sala }),
            ...(tipo_id !== '' && { tipo_id }),
            ...(extras.categoria_id && { categoria_id: extras.categoria_id === 'nenhuma' ? null : extras.categoria_id }),
            AND: filtrosExtras(extras, usuario.id),
            ...(usuario.permissao === 'USR' && {
                // usuario.unidade_id pode ser null (usuário sem unidade); o
                // Nest original (com strictNullChecks desligado) deixava
                // passar — em runtime isso só faz essa ramificação do OR não
                // casar com nada, já que Ordem.unidade_id nunca é nulo.
                OR: [{ unidade_id: usuario.unidade_id }, { solicitante_id: usuario.id }],
            }),
        } as Prisma.OrdemWhereInput;
        const total = await prisma.ordem.count({ where: searchParams });
        if (total === 0) return { total: 0, pagina: 0, limite: 0 } as unknown as IPaginadoOrdem;
        [pagina, limite] = verificaLimite(pagina, limite, total);
        const ordens = await prisma.ordem.findMany({
            where: searchParams,
            orderBy: { data_solicitacao: 'desc' },
            skip: (pagina - 1) * limite,
            take: limite,
            include: {
                unidade: true,
                solicitante: true,
                tipoChamado: true,
                categoria: { select: { id: true, nome: true, icone: true } },
                subcategoria: { select: { id: true, nome: true } },
                solicitacao: { select: { id: true, nome: true } },
                servicos: { orderBy: { data_inicio: 'desc' }, include: { tecnico: true } },
            },
        });
        return { total, pagina, limite, data: ordens as unknown as IOrdem[] };
    } catch {
        return { total: 0, pagina: 0, limite: 0 } as unknown as IPaginadoOrdem;
    }
}

async function buscarPorId(id: string): Promise<IOrdem> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const ordem = await prisma.ordem.findUnique({
            where: {
                id,
                ...(usuario.permissao === 'USR' && {
                    OR: [{ unidade_id: usuario.unidade_id }, { solicitante_id: usuario.id }],
                }),
            } as Prisma.OrdemWhereUniqueInput,
            include: {
                solicitante: true,
                unidade: true,
                tipoChamado: true,
                categoria: { select: { id: true, nome: true, icone: true } },
                subcategoria: { select: { id: true, nome: true } },
                solicitacao: { select: { id: true, nome: true } },
                servicos: {
                    include: {
                        suspensoes: true,
                        materiais: true,
                        tecnico: true,
                        historicoTecnicos: {
                            include: { tecnicoAnterior: true, tecnicoNovo: true, alteradoPor: true },
                            orderBy: { alterado_em: 'desc' },
                        },
                    },
                    orderBy: { data_inicio: 'desc' },
                },
                historicoStatus: {
                    where: { status_anterior: null },
                    take: 1,
                    select: { usuario: { select: { id: true, nome: true } } },
                },
            },
        });
        if (!ordem) throw new AcaoNaoAutorizada('Ordem não encontrada');
        const suspensaoAtiva = await prisma.servico.findFirst({ where: { ordem_id: id, status: 5 } });
        const classificacaoPendente = await prisma.ordem.count({ where: { AND: [{ id }, PENDENTE] } }) > 0;
        const { historicoStatus, ...resto } = ordem;
        const abridor = historicoStatus[0]?.usuario ?? null;
        const abertoPor = abridor && abridor.id !== ordem.solicitante_id ? abridor : null;
        // Atendimentos finalizados por um ADM em nome do técnico (ver servico.finalizarServico).
        const emNome = ordem.servicos.length
            ? await prisma.auditoria.findMany({
                where: { entidade: 'servico', acao: 'finalizado_em_nome', entidade_id: { in: ordem.servicos.map((s) => s.id) } },
                select: { entidade_id: true, usuario: { select: { id: true, nome: true } } },
            })
            : [];
        const servicos = resto.servicos.map((s) => ({ ...s, finalizadoPor: emNome.find((a) => a.entidade_id === s.id)?.usuario ?? null }));
        return { ...resto, servicos, abertoPor, suspensaoAtiva: !!suspensaoAtiva, classificacaoPendente } as unknown as IOrdem;
    } catch {
        return undefined as unknown as IOrdem;
    }
}

export interface INovaOrdem {
    unidade_id: string;
    /**
     * Salas do cadastro (uma ou mais, do mesmo andar). A primeira é a principal
     * (ordens.sala_id); o andar e os nomes em texto são copiados delas.
     */
    sala_ids: string[];
    categoria_id?: string | null;
    subcategoria_id?: string | null;
    /** Nulo = "Não encontrei": vai para a triagem/reclassificação. */
    solicitacao_id?: string | null;
    /** Legado: só a tela antiga ainda envia. */
    tipo_id?: string | null;
    observacoes: string;
    telefone: string;
    tratar_com?: string;
    /**
     * Abrir em nome de outra pessoa (só técnico/administrador). Vazio ou o
     * próprio usuário = chamado dele mesmo.
     */
    solicitante_id?: string | null;
}

async function criar(ordemDto: INovaOrdem): Promise<IOrdem | { error: string }> {
    const operador = await getUsuarioAtual();
    try {
        if (!operador) throw new AcaoNaoAutorizada(SEM_SESSAO);
        let solicitante = operador;
        if (ordemDto.solicitante_id && ordemDto.solicitante_id !== operador.id) {
            requerPermissao(operador, ['TEC', 'ADM']);
            const terceiro = await prisma.usuario.findUnique({ where: { id: ordemDto.solicitante_id } });
            if (!terceiro || terceiro.status !== 1) throw new ErroDeNegocio('O solicitante escolhido não está ativo no sistema. Escolha outra pessoa.');
            solicitante = terceiro;
        }
        const unidade = await prisma.unidade.findUnique({ where: { id: ordemDto.unidade_id ?? '' } });
        if (!unidade) throw new ErroDeNegocio('Informe a unidade.');
        if (ordemDto.tipo_id) {
            const tipoChamado = await prisma.tipoChamado.findUnique({ where: { id: ordemDto.tipo_id } });
            if (!tipoChamado) throw new ErroDeNegocio('Tipo de chamado não encontrado');
        }
        const classificacao = await resolveClassificacao(ordemDto);
        if (!ordemDto.tipo_id && !classificacao.categoria_id) {
            throw new ErroDeNegocio('Escolha ao menos a categoria do chamado.');
        }
        const observacoes = (ordemDto.observacoes ?? '').trim();
        if (!classificacao.solicitacao_id && !ordemDto.tipo_id && observacoes.length < 10) {
            throw new ErroDeNegocio('Descreva o que você precisa (pelo menos 10 caracteres): a equipe usa isso para classificar o chamado.');
        }

        // Andar e sala vêm sempre do cadastro; as colunas em texto continuam
        // preenchidas para a tela antiga e os relatórios.
        const salaIds = [...new Set(ordemDto.sala_ids ?? [])];
        if (salaIds.length === 0) throw new ErroDeNegocio('Escolha o andar e a sala.');
        if (salaIds.length > 10) throw new ErroDeNegocio('Escolha no máximo 10 salas.');
        const cadastradas = await prisma.sala.findMany({ where: { id: { in: salaIds } }, include: { andarCadastrado: true } });
        if (cadastradas.length !== salaIds.length || cadastradas.some((c) => !c.status || !c.andarCadastrado.status)) {
            throw new ErroDeNegocio(salaIds.length > 1 ? 'Alguma sala escolhida não está mais disponível. Escolha de novo.' : 'A sala escolhida não está mais disponível. Escolha outra.');
        }
        if (new Set(cadastradas.map((c) => c.andar)).size > 1) throw new ErroDeNegocio('As salas de um chamado precisam ser do mesmo andar.');
        const local = textoDoLocal(cadastradas, salaIds[0])!;
        const { andar, sala, principalId: sala_id } = local;

        const id = await geraId();
        const novaOrdem = await prisma.$transaction(async (tx) => {
          const criada = await tx.ordem.create({
            data: {
                id,
                unidade_id: unidade.id,
                solicitante_id: solicitante.id,
                andar,
                sala,
                sala_id,
                salas: { create: salaIds.map((s) => ({ sala_id: s })) },
                tipo_id: ordemDto.tipo_id || null,
                ...classificacao,
                observacoes,
                telefone: (ordemDto.telefone ?? '').trim(),
                tratar_com: ordemDto.tratar_com?.trim() || null,
                prioridade: 1,
            },
          });
          // O histórico guarda quem de fato abriu: o próprio solicitante ou quem abriu em nome dele.
          await registrarAbertura(tx, criada.id, operador.id);
          if (solicitante.id !== operador.id) {
            await auditar({
                entidade: 'ordem', entidade_id: criada.id, acao: 'aberto_em_nome', campo: 'solicitante_id',
                valor_novo: { id: solicitante.id, nome: solicitante.nome }, usuario_id: operador.id,
            }, tx);
          }
          return criada;
        });
        return novaOrdem as unknown as IOrdem;
    } catch (erro) {
        if (erro instanceof ErroDeNegocio || erro instanceof AcaoNaoAutorizada) return { error: erro.message };
        console.error(erro);
        return { error: 'Não foi possível abrir o chamado. Tente novamente.' };
    }
}

async function atualizar(id: string, ordemDto: { prioridade?: number, tipo_id?: string }): Promise<Resultado<IOrdem>> {
    const usuario = await getUsuarioAtual();
    try {
        // Fix: PATCH /ordens/atualizar não checava permissão nenhuma no Nest
        // — qualquer usuário autenticado (inclusive USR) podia mudar a
        // prioridade de qualquer ordem. Passa a exigir DEV/ADM/TEC, que já
        // é quem a própria UI mostra o controle de prioridade pra.
        requerPermissao(usuario, ['DEV', 'ADM', 'TEC']);
        const ordem = await prisma.ordem.findUnique({ where: { id } });
        if (!ordem) throw new ErroDeNegocio('Chamado não encontrado. Atualize a página.');
        if (ordem.status === 4) throw new ErroDeNegocio('Este chamado já foi concluído e não pode mais ser alterado.');
        if (ordemDto.prioridade !== undefined && ![1, 2, 3, 4].includes(Number(ordemDto.prioridade))) {
            throw new ErroDeNegocio('Prioridade inválida.');
        }
        // A tela antiga manda tipo_id '' quando o chamado é do catálogo novo
        // (sem tipo): isso não deve apagar nem tentar gravar um tipo vazio.
        if (!ordemDto.tipo_id) delete ordemDto.tipo_id;
        if (ordemDto.tipo_id) {
            const tipoChamado = await prisma.tipoChamado.findUnique({ where: { id: ordemDto.tipo_id } });
            if (!tipoChamado) throw new ErroDeNegocio('Tipo de chamado não encontrado. Atualize a página.');
        }
        const atualizada = await prisma.ordem.update({
            where: { id },
            data: {
                ...(ordemDto.prioridade !== undefined && { prioridade: Number(ordemDto.prioridade) }),
                ...(ordemDto.tipo_id !== undefined && { tipo_id: ordemDto.tipo_id }),
            },
        });
        return sucesso(atualizada as unknown as IOrdem);
    } catch (erro) {
        return falha(erro);
    }
}

async function retornaPainel(): Promise<{ abertos: number, naoAtribuidos: number, concluidos: number }> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const abertos = usuario.permissao === 'USR'
            ? await prisma.ordem.count({ where: { AND: [{ OR: [{ status: 2 }, { status: 1 }] }, { solicitante_id: usuario.id }] } })
            : await prisma.ordem.count({ where: { status: 2 } });
        const naoAtribuidos = await prisma.ordem.count({ where: { status: 1 } });
        const concluidos = await prisma.ordem.count({ where: { status: 4 } });
        return { abertos, naoAtribuidos, concluidos };
    } catch {
        return undefined as unknown as { abertos: number, naoAtribuidos: number, concluidos: number };
    }
}

export interface IResumoCategoria {
    /** null = chamados antigos, sem categoria. */
    id: string | null;
    nome: string;
    icone: string | null;
    abertos: number;
    emAtendimento: number;
    atencao: number;
}

/**
 * Para a equipe: quantos chamados abertos, em atendimento e que precisam de
 * atenção há agora em cada categoria (só as que têm algum).
 */
async function resumoPorCategoria(agora: Date = new Date()): Promise<Resultado<IResumoCategoria[]>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['TEC', 'ADM']);
        const [porStatus, atencao, categorias] = await Promise.all([
            prisma.ordem.groupBy({ by: ['categoria_id', 'status'], where: { status: { in: [1, 2] } }, _count: { _all: true } }),
            prisma.ordem.groupBy({ by: ['categoria_id'], where: whereAtencao(agora), _count: { _all: true } }),
            prisma.categoria.findMany({ orderBy: [{ ordem: 'asc' }, { nome: 'asc' }], select: { id: true, nome: true, icone: true } }),
        ]);
        const linhas = new Map<string | null, IResumoCategoria>();
        const linha = (id: string | null) => {
            let l = linhas.get(id);
            if (!l) {
                const c = categorias.find((x) => x.id === id);
                l = { id, nome: c?.nome ?? 'Sem categoria (antigos)', icone: c?.icone ?? null, abertos: 0, emAtendimento: 0, atencao: 0 };
                linhas.set(id, l);
            }
            return l;
        };
        for (const g of porStatus) {
            if (g.status === 1) linha(g.categoria_id).abertos += g._count._all;
            else linha(g.categoria_id).emAtendimento += g._count._all;
        }
        for (const g of atencao) linha(g.categoria_id).atencao += g._count._all;
        const ordemCatalogo = (id: string | null) => (id === null ? Infinity : categorias.findIndex((c) => c.id === id));
        return sucesso([...linhas.values()].sort((a, b) =>
            b.atencao - a.atencao || (b.abertos + b.emAtendimento) - (a.abertos + a.emAtendimento) || ordemCatalogo(a.id) - ordemCatalogo(b.id)));
    } catch (erro) {
        return falha(erro);
    }
}

export {
    atualizar,
    buscarTudo,
    resumoPorCategoria,
    buscarPorId,
    criar,
    retornaPainel
};
