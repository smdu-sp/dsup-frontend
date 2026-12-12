'use server'

import { prisma } from "@/shared/lib/prisma";
import { getUsuarioAtual } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao } from "@/shared/lib/permissao";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";
import { verificaPagina, verificaLimite } from "@/shared/lib/paginacao";

export interface IUnidade {
    id: string;
    nome: string;
    sigla: string;
    codigo: string;
    status: boolean;
}

export interface IPaginadoUnidade {
    data?: IUnidade[];
    total: number;
    pagina: number;
    limite: number;
}

async function listaCompleta(): Promise<IUnidade[]> {
    const lista = await prisma.unidade.findMany({ orderBy: { nome: 'asc' } });
    return lista;
}

async function buscarTudo(status: string = 'true', pagina: number = 1, limite: number = 10, busca: string = ''): Promise<IPaginadoUnidade> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        [pagina, limite] = verificaPagina(pagina, limite);
        const searchParams = {
            ...(busca ? { OR: [
                { nome: { contains: busca } },
                { sigla: { contains: busca } },
            ] } : {}),
            ...(status === 'all' ? {} : { status: status === 'true' }),
        };
        const total = await prisma.unidade.count({ where: searchParams });
        // Caracterização: o Nest original devolve `users: []` (não `data`)
        // nesse caso — resultado sem `data` (undefined), preservado aqui de
        // propósito porque a página trata isso como "nenhum encontrado".
        if (total === 0) return { total: 0, pagina: 0, limite: 0 } as IPaginadoUnidade;
        [pagina, limite] = verificaLimite(pagina, limite, total);
        const unidades = await prisma.unidade.findMany({
            where: searchParams,
            orderBy: { codigo: 'asc' },
            skip: (pagina - 1) * limite,
            take: limite,
        });
        return { total, pagina, limite, data: unidades };
    } catch {
        return { total: 0, pagina: 0, limite: 0 } as IPaginadoUnidade;
    }
}

async function buscarPorId(id: string): Promise<IUnidade | undefined> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        const unidade = await prisma.unidade.findUnique({ where: { id } });
        return unidade ?? undefined;
    } catch {
        return undefined;
    }
}

const DUPLICADO = 'Já existe uma unidade com esse nome, sigla ou código.';

type DadosUnidade = { nome: string, codigo: string, sigla: string, status: string };

function validaDados({ nome, codigo, sigla }: DadosUnidade) {
    const limpo = { nome: (nome ?? '').trim(), codigo: (codigo ?? '').trim(), sigla: (sigla ?? '').trim() };
    if (!limpo.nome) throw new ErroDeNegocio('Informe o nome da unidade.');
    if (!limpo.sigla) throw new ErroDeNegocio('Informe a sigla da unidade.');
    if (!limpo.codigo) throw new ErroDeNegocio('Informe o código da unidade.');
    return limpo;
}

/** Aponta qual campo repete o de outra unidade (ignorando a própria, na edição). */
async function verificaDuplicados({ nome, codigo, sigla }: { nome: string, codigo: string, sigla: string }, id?: string) {
    const outra = async (where: { nome: string } | { sigla: string } | { codigo: string }) => {
        const achada = await prisma.unidade.findUnique({ where });
        return achada && achada.id !== id ? achada : null;
    };
    const porCodigo = await outra({ codigo });
    if (porCodigo) throw new ErroDeNegocio(`O código ${codigo} já é da unidade ${porCodigo.sigla}.`);
    const porSigla = await outra({ sigla });
    if (porSigla) throw new ErroDeNegocio(`A sigla ${sigla} já está em uso (${porSigla.nome}).`);
    const porNome = await outra({ nome });
    if (porNome) throw new ErroDeNegocio(`Já existe uma unidade com esse nome (${porNome.sigla}).`);
}

async function buscaExistente(id: string) {
    const unidade = await prisma.unidade.findUnique({ where: { id } });
    if (!unidade) throw new ErroDeNegocio('Unidade não encontrada. Atualize a página.');
    return unidade;
}

async function criar(dados: DadosUnidade): Promise<Resultado<IUnidade>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        const limpo = validaDados(dados);
        await verificaDuplicados(limpo);
        return sucesso(await prisma.unidade.create({ data: { ...limpo, status: dados.status === 'true' } }));
    } catch (erro) {
        return falha(erro, DUPLICADO);
    }
}

async function atualizar({ id, ...dados }: DadosUnidade & { id: string }): Promise<Resultado<IUnidade>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        await buscaExistente(id);
        const limpo = validaDados(dados);
        await verificaDuplicados(limpo, id);
        return sucesso(await prisma.unidade.update({ where: { id }, data: { ...limpo, status: dados.status === 'true' } }));
    } catch (erro) {
        return falha(erro, DUPLICADO);
    }
}

async function ativar(id: string): Promise<Resultado<IUnidade>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        await buscaExistente(id);
        return sucesso(await prisma.unidade.update({ where: { id }, data: { status: true } }));
    } catch (erro) {
        return falha(erro);
    }
}

async function desativar(id: string): Promise<Resultado<IUnidade>> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM']);
        await buscaExistente(id);
        return sucesso(await prisma.unidade.update({ where: { id }, data: { status: false } }));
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
