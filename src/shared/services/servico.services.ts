'use server'

import { prisma } from "@/shared/lib/prisma";
import { getUsuarioAtual } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao, ehTecnico, AcaoNaoAutorizada, SEM_SESSAO } from "@/shared/lib/permissao";
import { emailAtualizacaoChamado, enviaEmail } from "@/shared/lib/mail";
import { auditar, mudarStatusOrdem } from "@/shared/lib/historico";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";
import { IUsuario } from "./usuario.services";
import { IOrdem } from "./ordem.services";
import * as ordemServices from "./ordem.services";

export interface IServico {
    id: string;
    ordem_id: string;
    descricao?: string;
    ordem?: IOrdem;
    tecnico_id: string;
    tecnico?: IUsuario;
    suspensoes?: ISuspensao[];
    materiais?: IMaterial[];
    historicoTecnicos?: IHistoricoTecnico[];
    data_inicio: Date;
    data_fim?: Date;
    avaliado_em?: Date;
    status: number;
    observacao?: string;
    /** Preenchido quando um ADM finalizou em nome do técnico. */
    finalizadoPor?: { id: string; nome: string } | null;
}

export interface IHistoricoTecnico {
    id: string;
    servico_id: string;
    tecnico_anterior_id: string;
    tecnicoAnterior?: IUsuario;
    tecnico_novo_id: string;
    tecnicoNovo?: IUsuario;
    alterado_por_id: string;
    alteradoPor?: IUsuario;
    alterado_em: Date;
}

export interface IMaterial {
    id: string;
    nome: string;
    quantidade: number;
    medida: string;
    servico_id: string;
}

export interface ISuspensao {
    id: string;
    motivo: string;
    inicio: Date;
    termino: Date;
    servico_id: string;
    servico?: IServico;
    status: boolean;
}

export interface IPaginadoServico {
    data: IServico[];
    total: number;
    pagina: number;
    limite: number;
}

const SO_TECNICO = 'Só o técnico responsável pelo atendimento pode fazer isso.';
const EM_ANDAMENTO = [1, 5]; // em andamento ou pausado

async function buscaServico(id: string) {
    const servico = await prisma.servico.findUnique({ where: { id } });
    if (!servico) throw new ErroDeNegocio('Atendimento não encontrado. Atualize a página.');
    return servico;
}

async function avisaSolicitante(ordem: { id: string; solicitante: { nome: string; email: string } }, texto: string) {
    const corpo = emailAtualizacaoChamado(
        ordem.solicitante.nome.split(' ')[0],
        ordem.id,
        texto,
        'DSUP Chamados', `${process.env.URL_BASE_FRONTEND}/chamados/detalhes/${ordem.id}`
    );
    await enviaEmail(`#${ordem.id} Atualização de Chamado`, corpo, [ordem.solicitante.email]);
}

/** Inicia o atendimento: ADM escolhe o técnico; técnico sem tecnico_id assume o chamado. */
async function criar(servicoDto: { ordem_id: string, prioridade: number, tecnico_id?: string }): Promise<Resultado<IServico>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        if (!servicoDto.ordem_id) throw new ErroDeNegocio('Chamado não informado.');
        if (![1, 2, 3, 4].includes(Number(servicoDto.prioridade))) throw new ErroDeNegocio('Prioridade inválida.');
        let tecnico_id = usuario.id;
        if (servicoDto.tecnico_id) {
            if (servicoDto.tecnico_id !== usuario.id) requerPermissao(usuario, ['ADM']);
            const tecnico = await prisma.usuario.findUnique({ where: { id: servicoDto.tecnico_id } });
            if (!tecnico) throw new ErroDeNegocio('Técnico não encontrado. Atualize a página.');
            if (!ehTecnico(tecnico)) throw new ErroDeNegocio(`${tecnico.nome} não está cadastrado como técnico.`);
            if (tecnico.status !== 1) throw new ErroDeNegocio(`${tecnico.nome} está com o usuário desativado.`);
            tecnico_id = tecnico.id;
        } else if (!ehTecnico(usuario)) {
            throw new AcaoNaoAutorizada('Só técnicos podem assumir chamados. Escolha um técnico para atribuir.');
        }

        const ordem = await ordemServices.buscarPorId(servicoDto.ordem_id);
        if (!ordem) throw new ErroDeNegocio('Chamado não encontrado. Atualize a página.');
        if (ordem.status !== 1) {
            throw new ErroDeNegocio(ordem.status === 4
                ? 'Este chamado já foi concluído.'
                : 'Este chamado já está em atendimento. Atualize a página para ver quem assumiu.');
        }

        const novoServico = await prisma.servico.create({ data: { tecnico_id, ordem_id: servicoDto.ordem_id } });
        await mudarStatusOrdem(ordem.id, 2, usuario.id, { prioridade: Number(servicoDto.prioridade) });
        await avisaSolicitante({ id: ordem.id, solicitante: ordem.solicitante! }, 'Serviço atribuído ao técnico');
        return sucesso(novoServico as unknown as IServico);
    } catch (erro) {
        return falha(erro);
    }
}

/**
 * Finaliza o atendimento. O técnico responsável finaliza o próprio; um ADM
 * (ou DEV) pode finalizar em nome do técnico — fica na auditoria como
 * `finalizado_em_nome` e o histórico mostra quem finalizou. Se o atendimento
 * estiver pausado, a pausa é encerrada junto (o ADM não pode retomar).
 */
async function finalizarServico(id: string): Promise<Resultado<IServico>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const servico = await buscaServico(id);
        const emNome = servico.tecnico_id !== usuario.id;
        if (emNome && !['ADM', 'DEV'].includes(usuario.permissao)) throw new AcaoNaoAutorizada(SO_TECNICO);
        if (!EM_ANDAMENTO.includes(servico.status)) throw new ErroDeNegocio('Este atendimento já foi finalizado.');
        const suspensaoAtiva = await prisma.suspensao.findFirst({ where: { servico_id: servico.id, status: true } });
        if (suspensaoAtiva && !emNome) throw new ErroDeNegocio('O atendimento está pausado. Retome antes de finalizar.');

        const agora = new Date();
        const finalizado = await prisma.$transaction(async (tx) => {
            if (suspensaoAtiva) {
                await tx.suspensao.update({ where: { id: suspensaoAtiva.id }, data: { status: false, termino: agora } });
            }
            const atualizado = await tx.servico.update({ where: { id }, data: { status: 2, data_fim: agora } });
            if (emNome) {
                const tecnico = await tx.usuario.findUnique({ where: { id: servico.tecnico_id }, select: { id: true, nome: true } });
                await auditar({
                    entidade: 'servico', entidade_id: id, acao: 'finalizado_em_nome', campo: 'tecnico_id',
                    valor_novo: { id: servico.tecnico_id, nome: tecnico?.nome ?? null, pausaEncerrada: !!suspensaoAtiva },
                    usuario_id: usuario.id,
                }, tx);
            }
            return atualizado;
        });
        const ordem = await mudarStatusOrdem(servico.ordem_id, 3, usuario.id);
        await avisaSolicitante(ordem, 'Finalizado. Aguardando avaliação do solicitante');
        return sucesso(finalizado as unknown as IServico);
    } catch (erro) {
        return falha(erro);
    }
}

async function avaliarServico(id: string, avaliarServicoDto: { status: number, observacao: string }): Promise<Resultado<IServico>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        if (![3, 4].includes(avaliarServicoDto.status)) throw new ErroDeNegocio('Avaliação inválida.');
        const observacao = (avaliarServicoDto.observacao ?? '').trim();
        if (avaliarServicoDto.status === 4 && !observacao) throw new ErroDeNegocio('Conte o que ainda não está certo para a equipe poder resolver.');
        const servico = await buscaServico(id);
        if (servico.status !== 2) {
            throw new ErroDeNegocio(EM_ANDAMENTO.includes(servico.status)
                ? 'O atendimento ainda não foi finalizado pelo técnico.'
                : 'Este atendimento já foi avaliado. Atualize a página.');
        }
        const ordem = await prisma.ordem.findUnique({ where: { id: servico.ordem_id } });
        if (!ordem) throw new ErroDeNegocio('Chamado não encontrado. Atualize a página.');
        const ehSolicitante = usuario.id === ordem.solicitante_id;
        const unidadeUsuario = await prisma.unidade.findFirst({ where: { id: usuario.unidade_id ?? undefined } });
        const validaAtic = unidadeUsuario?.sigla === 'ATIC';
        // Fix: o solicitante sempre pode avaliar o próprio chamado, mesmo que a
        // unidade cadastrada no perfil dele hoje seja diferente da unidade do
        // chamado (perfil mudou de unidade depois de abrir o chamado, chamado
        // aberto para sala de outra unidade, etc). Essa restrição de unidade só
        // faz sentido pra alguém que NÃO é o solicitante (ex: colega da mesma
        // unidade avaliando em nome de outro usuário).
        if (!ehSolicitante && ordem.unidade_id !== usuario.unidade_id && ['USR', 'TEC'].includes(usuario.permissao) && !validaAtic) {
            throw new AcaoNaoAutorizada('Só o solicitante ou alguém da unidade do chamado pode avaliar.');
        }
        const avaliado = await prisma.servico.update({
            where: { id },
            data: { status: avaliarServicoDto.status, observacao, avaliado_em: new Date() },
        });
        await mudarStatusOrdem(ordem.id, avaliarServicoDto.status === 3 ? 4 : 1, usuario.id);
        return sucesso(avaliado as unknown as IServico);
    } catch (erro) {
        return falha(erro);
    }
}

async function atualizar(id: string, updateServicoDto: { descricao: string }): Promise<Resultado<IServico>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const servico = await buscaServico(id);
        // Fix: PATCH /servicos/atualizar não checava permissão nenhuma no
        // Nest — qualquer usuário autenticado podia mudar a descrição de
        // qualquer serviço de terceiros. Passa a exigir ser o técnico dono
        // (ou DEV/ADM) e o serviço estar na mesma janela usada em
        // alterar-tecnico (status 1 ou 5 — em andamento ou suspenso).
        if (servico.tecnico_id !== usuario.id) requerPermissao(usuario, ['DEV', 'ADM']);
        if (!EM_ANDAMENTO.includes(servico.status)) {
            throw new ErroDeNegocio('Este atendimento já foi finalizado; a descrição não pode mais ser alterada.');
        }
        const atualizado = await prisma.servico.update({ where: { id }, data: { descricao: updateServicoDto.descricao } });
        return sucesso(atualizado as unknown as IServico);
    } catch (erro) {
        return falha(erro);
    }
}

async function alterarTecnico(id: string, alterarTecnicoDto: { tecnico_id: string }): Promise<Resultado<IServico>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        const servico = await buscaServico(id);
        if (!EM_ANDAMENTO.includes(servico.status)) {
            throw new ErroDeNegocio('Este atendimento já foi finalizado; não é possível trocar o técnico.');
        }
        if (alterarTecnicoDto.tecnico_id === servico.tecnico_id) {
            throw new ErroDeNegocio('Esse técnico já é o responsável por este atendimento.');
        }
        const tecnico = await prisma.usuario.findUnique({ where: { id: alterarTecnicoDto.tecnico_id } });
        if (!tecnico) throw new ErroDeNegocio('Técnico não encontrado. Atualize a página.');
        if (!ehTecnico(tecnico)) throw new ErroDeNegocio(`${tecnico.nome} não está cadastrado como técnico.`);
        if (tecnico.status !== 1) throw new ErroDeNegocio(`${tecnico.nome} está com o usuário desativado.`);

        const atualizado = await prisma.servico.update({ where: { id }, data: { tecnico_id: alterarTecnicoDto.tecnico_id } });
        await prisma.historicoTecnico.create({
            data: {
                servico_id: id,
                tecnico_anterior_id: servico.tecnico_id,
                tecnico_novo_id: alterarTecnicoDto.tecnico_id,
                alterado_por_id: usuario.id,
            },
        });
        return sucesso(atualizado as unknown as IServico);
    } catch (erro) {
        return falha(erro);
    }
}

async function adicionarSuspensao(id: string, adicionarSuspensaoDto: { motivo: string }): Promise<Resultado<ISuspensao>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const motivo = (adicionarSuspensaoDto.motivo ?? '').trim();
        if (!motivo) throw new ErroDeNegocio('Informe o motivo da pausa.');
        const servico = await buscaServico(id);
        if (servico.tecnico_id !== usuario.id) throw new AcaoNaoAutorizada(SO_TECNICO);
        if (!EM_ANDAMENTO.includes(servico.status)) throw new ErroDeNegocio('Este atendimento já foi finalizado.');
        const suspensaoAtiva = await prisma.suspensao.findFirst({ where: { servico_id: id, status: true } });
        if (suspensaoAtiva) throw new ErroDeNegocio('O atendimento já está pausado.');

        const suspensao = await prisma.suspensao.create({ data: { servico_id: id, motivo } });
        await prisma.servico.update({ where: { id }, data: { status: 5 } });

        const ordem = await prisma.ordem.findUnique({ where: { id: servico.ordem_id }, include: { solicitante: true } });
        if (ordem) await avisaSolicitante(ordem, `Serviço suspenso. Motivo: ${motivo}`);
        return sucesso(suspensao as unknown as ISuspensao);
    } catch (erro) {
        return falha(erro);
    }
}

async function retomarServico(id: string): Promise<Resultado<ISuspensao>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const servico = await buscaServico(id);
        if (servico.tecnico_id !== usuario.id) throw new AcaoNaoAutorizada(SO_TECNICO);
        const suspensaoAtiva = await prisma.suspensao.findFirst({ where: { servico_id: id, status: true } });
        if (!suspensaoAtiva) throw new ErroDeNegocio('O atendimento não está pausado. Atualize a página.');

        const suspensao = await prisma.suspensao.update({ where: { id: suspensaoAtiva.id }, data: { status: false, termino: new Date() } });
        await prisma.servico.update({ where: { id }, data: { status: 1 } });

        const ordem = await prisma.ordem.findUnique({ where: { id: servico.ordem_id }, include: { solicitante: true } });
        if (ordem) await avisaSolicitante(ordem, 'Serviço retomado após suspensão');
        return sucesso(suspensao as unknown as ISuspensao);
    } catch (erro) {
        return falha(erro);
    }
}

const MEDIDAS = ['un', 'm', 'kg'];

async function adicionarMaterial(servico_id: string, adicionarMaterialDto: { nome: string, quantidade: number, medida: string }): Promise<Resultado<IMaterial>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const nome = (adicionarMaterialDto.nome ?? '').trim();
        const quantidade = Number(adicionarMaterialDto.quantidade);
        if (!nome) throw new ErroDeNegocio('Informe o nome do material.');
        if (nome.length > 191) throw new ErroDeNegocio('Nome do material muito longo.');
        if (!Number.isFinite(quantidade) || quantidade <= 0) throw new ErroDeNegocio('Informe uma quantidade maior que zero.');
        if (!MEDIDAS.includes(adicionarMaterialDto.medida)) throw new ErroDeNegocio('Unidade de medida inválida.');
        const servico = await buscaServico(servico_id);
        if (servico.tecnico_id !== usuario.id) throw new AcaoNaoAutorizada(SO_TECNICO);
        if (!EM_ANDAMENTO.includes(servico.status)) throw new ErroDeNegocio('Este atendimento já foi finalizado.');
        const material = await prisma.material.create({ data: { nome, quantidade, medida: adicionarMaterialDto.medida, servico_id } });
        return sucesso(material);
    } catch (erro) {
        return falha(erro);
    }
}

async function removerMaterial(material_id: string): Promise<Resultado<{ id: string }>> {
    const usuario = await getUsuarioAtual();
    try {
        if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
        const material = await prisma.material.findUnique({ where: { id: material_id }, include: { servico: true } });
        if (!material) throw new ErroDeNegocio('Esse material já foi removido. Atualize a página.');
        if (material.servico.tecnico_id !== usuario.id) throw new AcaoNaoAutorizada(SO_TECNICO);
        if (!EM_ANDAMENTO.includes(material.servico.status)) throw new ErroDeNegocio('Este atendimento já foi finalizado.');
        await prisma.material.delete({ where: { id: material_id } });
        return sucesso({ id: material_id });
    } catch (erro) {
        return falha(erro);
    }
}

export {
    atualizar,
    adicionarSuspensao,
    adicionarMaterial,
    alterarTecnico,
    criar,
    finalizarServico,
    avaliarServico,
    retomarServico,
    removerMaterial
};
