'use server'

import { $Enums } from "@prisma/client";
import { prisma } from "@/shared/lib/prisma";
import { prismaSgu } from "@/shared/lib/prisma-sgu";
import { getUsuarioAtual, getUsuarioReal } from "@/shared/lib/getUsuarioAtual";
import { requerPermissao, AcaoNaoAutorizada, SEM_SESSAO } from "@/shared/lib/permissao";
import { verificaPagina, verificaLimite } from "@/shared/lib/paginacao";
import { ErroDeNegocio, falha, sucesso, type Resultado } from "@/shared/lib/resultado";
import { IUnidade } from "./unidade.services";

export interface IUsuario {
    id: string;
    nome: string;
    email: string;
    login: string;
    permissao: string;
    atuaComoTecnico: boolean;
    status: number;
    unidade_id: string;
    unidade?: IUnidade;
    ultimoLogin: Date;
    criadoEm: Date;
    atualizadoEm: Date;
}

export interface ICreateUsuario {
    nome: string;
    email: string;
    login: string;
    permissao: string;
    atuaComoTecnico?: boolean;
    unidade_id?: string;
}

export interface IUpdateUsuario {
    id?: string;
    permissao?: string;
    atuaComoTecnico?: boolean;
    status?: number;
    unidade_id?: string;
}

export interface IPaginadoUsuario {
    data: IUsuario[];
    total: number;
    pagina: number;
    limite: number;
}

// Mesma regra de rebaixamento de permissão do Nest (UsuariosService.validaPermissaoCriador).
function validaPermissaoCriador(permissao: $Enums.Permissao, permissaoCriador: $Enums.Permissao): $Enums.Permissao {
    if (permissao === $Enums.Permissao.DEV && permissaoCriador === $Enums.Permissao.ADM) {
        permissao = $Enums.Permissao.ADM;
    }
    if (
        (permissao === $Enums.Permissao.DEV || permissao === $Enums.Permissao.ADM) &&
        permissaoCriador === $Enums.Permissao.TEC
    ) {
        permissao = $Enums.Permissao.TEC;
    }
    return permissao;
}

async function listaCompleta(): Promise<IUsuario[]> {
    const usuario = await getUsuarioAtual();
    try {
        requerPermissao(usuario, ['ADM', 'TEC']);
        const lista = await prisma.usuario.findMany({
            orderBy: { nome: 'asc' },
            include: { unidade: true },
        });
        return lista as unknown as IUsuario[];
    } catch {
        return [];
    }
}

// Assinaturas de retorno abaixo mantêm os mesmos tipos "não-undefined" do
// fetch original — na prática já podiam devolver undefined/objeto vazio em
// erro (o .then() do fetch só não deixava o TypeScript enxergar isso
// através do JSON.parse). As páginas que chamam essas funções já fazem
// checagem de truthy, não de tipo.
async function buscarTudo(status: number = 1, pagina: number = 1, limite: number = 10, busca: string = '', permissao: string = '', unidade_id: string = ''): Promise<IPaginadoUsuario> {
    const usuarioAtual = await getUsuarioAtual();
    try {
        requerPermissao(usuarioAtual, ['ADM']);
        [pagina, limite] = verificaPagina(pagina, limite);
        const searchParams = {
            ...(busca && { OR: [
                { nome: { contains: busca } },
                { login: { contains: busca } },
                { email: { contains: busca } },
            ]}),
            ...(unidade_id !== '' && { unidade_id }),
            ...(permissao !== '' && { permissao: $Enums.Permissao[permissao as keyof typeof $Enums.Permissao] }),
            // Fix: status vindo faltando/NaN não é mais tratado como filtro
            // válido (antes gerava um 500 no Nest — bug de caracterização).
            ...(usuarioAtual.permissao !== 'DEV'
                ? { status: 1 }
                : (Number.isFinite(status) && status !== 4 ? { status } : {})),
        };
        const total = await prisma.usuario.count({ where: searchParams });
        if (total === 0) return { total: 0, pagina: 0, limite: 0 } as unknown as IPaginadoUsuario;
        [pagina, limite] = verificaLimite(pagina, limite, total);
        const usuarios = await prisma.usuario.findMany({
            where: searchParams,
            orderBy: { nome: 'asc' },
            include: { unidade: true },
            skip: (pagina - 1) * limite,
            take: limite,
        });
        return { total, pagina, limite, data: usuarios as unknown as IUsuario[] };
    } catch {
        return { total: 0, pagina: 0, limite: 0 } as unknown as IPaginadoUsuario;
    }
}

async function buscarPorId(id: string): Promise<IUsuario> {
    const usuarioAtual = await getUsuarioAtual();
    try {
        requerPermissao(usuarioAtual, ['ADM']);
        const usuario = await prisma.usuario.findUnique({ where: { id } });
        return usuario as unknown as IUsuario;
    } catch {
        return undefined as unknown as IUsuario;
    }
}

async function buscaExistente(id: string) {
    const usuario = await prisma.usuario.findUnique({ where: { id } });
    if (!usuario) throw new ErroDeNegocio('Usuário não encontrado. Atualize a página.');
    return usuario;
}

async function verificaUnidade(unidade_id: string | undefined) {
    if (!unidade_id) return;
    const unidade = await prisma.unidade.findUnique({ where: { id: unidade_id } });
    if (!unidade) throw new ErroDeNegocio('Unidade não encontrada. Atualize a página.');
    if (!unidade.status) throw new ErroDeNegocio(`A unidade ${unidade.sigla} está desativada.`);
}

/** Reativa um usuário desativado (status 1). */
async function autorizar(id: string): Promise<Resultado<IUsuario>> {
    const usuarioAtual = await getUsuarioAtual();
    try {
        requerPermissao(usuarioAtual, ['ADM']);
        await buscaExistente(id);
        const autorizado = await prisma.usuario.update({ where: { id }, data: { status: 1 } });
        return sucesso(autorizado as unknown as IUsuario);
    } catch (erro) {
        return falha(erro);
    }
}

async function criar(data: ICreateUsuario): Promise<Resultado<IUsuario>> {
    const criador = await getUsuarioAtual();
    try {
        // Fix: era @Permissoes('SUP', 'ADM') no Nest — 'SUP' não existe no
        // enum Permissao, então na prática já só ADM (e DEV, sempre livre)
        // passavam. Removida a referência morta.
        requerPermissao(criador, ['ADM']);

        const login = (data.login ?? '').trim().toLowerCase();
        const email = (data.email ?? '').trim();
        if (!login) throw new ErroDeNegocio('Informe o login de rede.');
        if (!data.nome?.trim()) throw new ErroDeNegocio('Informe o nome.');
        if (!email) throw new ErroDeNegocio('Esse login não tem e-mail na rede; não é possível cadastrar.');
        if (!Object.keys($Enums.Permissao).includes(data.permissao)) throw new ErroDeNegocio('Perfil inválido.');
        if (await prisma.usuario.findUnique({ where: { login } })) throw new ErroDeNegocio(`O login ${login} já está cadastrado.`);
        if (await prisma.usuario.findUnique({ where: { email } })) throw new ErroDeNegocio(`O e-mail ${email} já é de outro usuário.`);

        let permissao = data.permissao as $Enums.Permissao;
        if (criador.permissao !== 'DEV') {
            permissao = validaPermissaoCriador(permissao, criador.permissao as $Enums.Permissao);
        }

        let unidade_id = data.unidade_id;
        await verificaUnidade(unidade_id);
        if (!unidade_id) {
            const usuario_sgu = await prismaSgu.tblUsuarios.findFirst({
                where: { cpRF: { startsWith: login.substring(1) } },
            });
            if (usuario_sgu) {
                const unidade = await prisma.unidade.findUnique({ where: { codigo: usuario_sgu.cpUnid as string } });
                unidade_id = unidade ? unidade.id : '';
            }
        }

        const usuario = await prisma.usuario.create({
            data: {
                nome: data.nome.trim(),
                login,
                email,
                permissao,
                ...(data.atuaComoTecnico !== undefined && { atuaComoTecnico: data.atuaComoTecnico }),
                ...(unidade_id ? { unidade_id } : {}),
            },
        });
        return sucesso(usuario as unknown as IUsuario);
    } catch (erro) {
        return falha(erro, 'Já existe um usuário com esse login ou e-mail.');
    }
}

async function atualizar(id: string, data: IUpdateUsuario): Promise<Resultado<IUsuario>> {
    const usuarioLogado = await getUsuarioAtual();
    try {
        if (!usuarioLogado) throw new AcaoNaoAutorizada(SEM_SESSAO);
        if (['TEC', 'USR'].includes(usuarioLogado.permissao) && id !== usuarioLogado.id) {
            throw new AcaoNaoAutorizada('Você só pode alterar o seu próprio cadastro.');
        }
        if (id === usuarioLogado.id && (data.permissao !== undefined || data.atuaComoTecnico !== undefined)) {
            // Com "Ver como" ligado o perfil em uso é o simulado: salvar o próprio
            // cadastro assim gravaria o perfil simulado (ou o rebaixaria) de verdade.
            const real = await getUsuarioReal();
            if (real && real.permissao !== usuarioLogado.permissao) {
                throw new ErroDeNegocio("Para alterar o seu próprio perfil, saia do \"Ver como\" primeiro.");
            }
        }
        const atual = await buscaExistente(id);
        if (data.permissao && !Object.keys($Enums.Permissao).includes(data.permissao)) throw new ErroDeNegocio('Perfil inválido.');
        if (data.unidade_id !== atual.unidade_id) await verificaUnidade(data.unidade_id);
        const atualizacao: { permissao?: $Enums.Permissao; atuaComoTecnico?: boolean; status?: number; unidade_id?: string } = {
            ...(data.status !== undefined && { status: data.status }),
            ...(data.unidade_id !== undefined && { unidade_id: data.unidade_id }),
            // atuaComoTecnico só pode ser alterado por quem já gerencia permissões (ADM/DEV),
            // nunca pelo próprio usuário num auto-edit (TEC/USR editando a si mesmo).
            ...(data.atuaComoTecnico !== undefined && ['ADM', 'DEV'].includes(usuarioLogado.permissao) && { atuaComoTecnico: data.atuaComoTecnico }),
        };
        if (data.permissao) {
            atualizacao.permissao = validaPermissaoCriador(data.permissao as $Enums.Permissao, usuarioLogado.permissao as $Enums.Permissao);
        }
        const usuarioAtualizado = await prisma.usuario.update({ where: { id }, data: atualizacao });
        return sucesso(usuarioAtualizado as unknown as IUsuario);
    } catch (erro) {
        return falha(erro);
    }
}

async function desativar(id: string): Promise<Resultado<IUsuario>> {
    const usuarioAtual = await getUsuarioAtual();
    try {
        requerPermissao(usuarioAtual, ['ADM']);
        if (id === usuarioAtual.id) throw new ErroDeNegocio('Você não pode desativar o seu próprio usuário.');
        await buscaExistente(id);
        const desativado = await prisma.usuario.update({ where: { id }, data: { status: 2 } });
        return sucesso(desativado as unknown as IUsuario);
    } catch (erro) {
        return falha(erro);
    }
}

async function validaUsuario(): Promise<IUsuario> {
    // Não reproduz a chamada quebrada de signOut()/window a partir de um
    // contexto de servidor que existia no Logout() original — quem trata a
    // sessão inválida/usuário inativo é o layout que chama esta função,
    // checando o retorno falsy (undefined aqui no lugar do corpo de erro
    // truthy que o Nest devolvia — ver observação na conversa).
    const usuario = await getUsuarioAtual();
    if (!usuario) return undefined as unknown as IUsuario;
    if (usuario.status !== 1) return undefined as unknown as IUsuario;
    const unidade = usuario.unidade_id
        ? await prisma.unidade.findUnique({ where: { id: usuario.unidade_id } })
        : null;
    return { ...usuario, unidade } as unknown as IUsuario;
}

export type UsuarioEncontrado =
    | { reativado: true; nome: string }
    | { reativado: false; login: string; nome: string; email: string; unidade_id?: string };

/**
 * Procura um login para cadastro: se já existe e está desativado, reativa;
 * senão busca nome/e-mail no LDAP e a unidade no SGU.
 */
async function buscarNovo(login: string): Promise<Resultado<UsuarioEncontrado>> {
    const usuarioAtual = await getUsuarioAtual();
    try {
        requerPermissao(usuarioAtual, ['ADM']);
        login = (login ?? '').trim().toLowerCase();
        if (!login) throw new ErroDeNegocio('Informe o login de rede.');

        const usuarioExiste = await prisma.usuario.findUnique({ where: { login } });
        if (usuarioExiste && usuarioExiste.status === 1) {
            throw new ErroDeNegocio(`${usuarioExiste.nome} já está cadastrado e ativo.`);
        }
        if (usuarioExiste) {
            await prisma.usuario.update({ where: { id: usuarioExiste.id }, data: { status: 1 } });
            return sucesso({ reativado: true, nome: usuarioExiste.nome });
        }

        const rf = login.substring(1);
        const usuario_sgu = await prismaSgu.tblUsuarios.findFirst({ where: { cpRF: { startsWith: rf } } });
        let unidade_id = '';
        if (usuario_sgu) {
            const unidade = await prisma.unidade.findUnique({ where: { codigo: usuario_sgu.cpUnid as string } });
            unidade_id = unidade ? unidade.id : '';
        }

        let ldap_fetch: Response;
        try {
            ldap_fetch = await fetch(`${process.env.SMUL_AUTH_URL}auth/ldap/buscar-por-login/${encodeURIComponent(login)}?secretarias=SMUL`);
        } catch (erro) {
            console.error(erro);
            throw new ErroDeNegocio('Não foi possível consultar a rede (LDAP) agora. Tente novamente em instantes.');
        }
        if (ldap_fetch.status === 404) throw new ErroDeNegocio(`O login ${login} não foi encontrado na rede da SMUL.`);
        if (ldap_fetch.status !== 200) {
            console.error('LDAP respondeu', ldap_fetch.status);
            throw new ErroDeNegocio('A consulta à rede (LDAP) falhou. Tente novamente em instantes.');
        }
        const usuario_ldap = await ldap_fetch.json();
        if (!usuario_ldap?.nome) throw new ErroDeNegocio(`O login ${login} não foi encontrado na rede da SMUL.`);

        return sucesso({ reativado: false, login, nome: usuario_ldap.nome, email: usuario_ldap.email ?? '', ...(unidade_id && { unidade_id }) });
    } catch (erro) {
        return falha(erro);
    }
}

export interface SolicitanteOpcao {
    id: string;
    nome: string;
    login: string;
    unidade_id: string | null;
    unidade_sigla: string | null;
    /** Telefone do último chamado dessa pessoa, para não digitar de novo. */
    telefone: string;
}

/**
 * Busca, por nome ou login, quem pode ser o solicitante de um chamado aberto
 * pela equipe em nome de outra pessoa. Só usuários ativos; no máximo 20.
 */
async function buscarSolicitantes(busca: string): Promise<Resultado<SolicitanteOpcao[]>> {
    const usuarioAtual = await getUsuarioAtual();
    try {
        requerPermissao(usuarioAtual, ['TEC', 'ADM']);
        const termos = (busca ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 5);
        if (termos.length === 0 || termos.join('').length < 2) return sucesso([]);
        const usuarios = await prisma.usuario.findMany({
            where: {
                status: 1,
                AND: termos.map((t) => ({ OR: [{ nome: { contains: t } }, { login: { contains: t } }] })),
            },
            select: { id: true, nome: true, login: true, unidade_id: true, unidade: { select: { sigla: true } } },
            orderBy: { nome: 'asc' },
            take: 20,
        });
        const ultimos = usuarios.length
            ? await prisma.ordem.findMany({
                where: { solicitante_id: { in: usuarios.map((u) => u.id) } },
                orderBy: { data_solicitacao: 'desc' },
                distinct: ['solicitante_id'],
                select: { solicitante_id: true, telefone: true },
            })
            : [];
        const telefone = new Map(ultimos.map((o) => [o.solicitante_id, o.telefone]));
        return sucesso(usuarios.map((u) => ({
            id: u.id,
            nome: u.nome,
            login: u.login,
            unidade_id: u.unidade_id,
            unidade_sigla: u.unidade?.sigla ?? null,
            telefone: telefone.get(u.id) ?? '',
        })));
    } catch (erro) {
        return falha(erro);
    }
}

export {
    atualizar,
    autorizar,
    buscarNovo,
    buscarSolicitantes,
    buscarPorId,
    buscarTudo,
    criar,
    desativar,
    listaCompleta,
    validaUsuario
};
