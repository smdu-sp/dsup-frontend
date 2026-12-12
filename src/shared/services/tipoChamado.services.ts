'use server'

import { prisma } from "@/shared/lib/prisma";
import { getUsuarioAtual } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao } from "@/shared/lib/permissao";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";
import { verificaPagina, verificaLimite } from "@/shared/lib/paginacao";

export interface ITipoChamado {
    id: string;
    nome: string;
    cor: string;
    status: boolean;
}

export interface IPaginadoTipoChamado {
    data?: ITipoChamado[];
    total: number;
    pagina: number;
    limite: number;
}

async function listaCompleta(): Promise<ITipoChamado[]> {
    const lista = await prisma.tipoChamado.findMany({ orderBy: { nome: 'asc' } });
    return lista;
}

async function buscarTudo(status: string = 'true', pagina: number = 1, limite: number = 10, busca: string = ''): Promise<IPaginadoTipoChamado> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        [pagina, limite] = verificaPagina(pagina, limite);
        const searchParams = {
            ...(busca ? { nome: { contains: busca } } : {}),
            ...(status === 'all' ? {} : { status: status === 'true' }),
        };
        const total = await prisma.tipoChamado.count({ where: searchParams });
        if (total === 0) return { total: 0, pagina: 0, limite: 0 } as IPaginadoTipoChamado;
        [pagina, limite] = verificaLimite(pagina, limite, total);
        const tipos = await prisma.tipoChamado.findMany({
            where: searchParams,
            orderBy: { nome: 'asc' },
            skip: (pagina - 1) * limite,
            take: limite,
        });
        return { total, pagina, limite, data: tipos };
    } catch {
        return { total: 0, pagina: 0, limite: 0 } as IPaginadoTipoChamado;
    }
}

async function buscarPorId(id: string): Promise<ITipoChamado | undefined> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        const tipo = await prisma.tipoChamado.findUnique({ where: { id } });
        return tipo ?? undefined;
    } catch {
        return undefined;
    }
}

const DUPLICADO = 'Já existe um tipo de chamado com esse nome.';

function validaNome(nome: string): string {
    const limpo = (nome ?? '').trim();
    if (!limpo) throw new ErroDeNegocio('Informe o nome do tipo.');
    if (limpo.length > 191) throw new ErroDeNegocio('Nome muito longo.');
    return limpo;
}

async function buscaExistente(id: string) {
    const tipo = await prisma.tipoChamado.findUnique({ where: { id } });
    if (!tipo) throw new ErroDeNegocio('Tipo de chamado não encontrado. Atualize a página.');
    return tipo;
}

async function criar({ nome, cor, status }: { nome: string, cor: string, status: string }): Promise<Resultado<ITipoChamado>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        nome = validaNome(nome);
        if (await prisma.tipoChamado.findUnique({ where: { nome } })) throw new ErroDeNegocio(DUPLICADO);
        return sucesso(await prisma.tipoChamado.create({ data: { nome, cor, status: status === 'true' } }));
    } catch (erro) {
        return falha(erro, DUPLICADO);
    }
}

async function atualizar({ id, nome, cor, status }: { id: string, nome: string, cor: string, status: string }): Promise<Resultado<ITipoChamado>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        await buscaExistente(id);
        nome = validaNome(nome);
        const tipoNome = await prisma.tipoChamado.findUnique({ where: { nome } });
        if (tipoNome && tipoNome.id !== id) throw new ErroDeNegocio(DUPLICADO);
        return sucesso(await prisma.tipoChamado.update({ where: { id }, data: { nome, cor, status: status === 'true' } }));
    } catch (erro) {
        return falha(erro, DUPLICADO);
    }
}

async function ativar(id: string): Promise<Resultado<ITipoChamado>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        await buscaExistente(id);
        return sucesso(await prisma.tipoChamado.update({ where: { id }, data: { status: true } }));
    } catch (erro) {
        return falha(erro);
    }
}

async function desativar(id: string): Promise<Resultado<ITipoChamado>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        await buscaExistente(id);
        return sucesso(await prisma.tipoChamado.update({ where: { id }, data: { status: false } }));
    } catch (erro) {
        return falha(erro);
    }
}

export {
    ativar,
    atualizar,
    buscarTudo,
    buscarPorId,
    criar,
    desativar,
    listaCompleta
};
