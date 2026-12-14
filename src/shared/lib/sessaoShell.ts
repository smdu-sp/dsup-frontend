import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/shared/auth/authOptions';
import { getUsuarioReal, lerCookieVerComo } from '@/shared/lib/getUsuarioAtual';
import { prisma } from '@/shared/lib/prisma';
import { perfilSimuladoValido, perfisSimulaveis } from '@/shared/lib/verComo';
import type { UsuarioShell } from '@/components/main';
import type { Perfil } from '@/lib/menu';

/**
 * Usado pelos layouts dos grupos de rota: exige sessão + usuário ativo NO BANCO
 * (desativar alguém vale na hora, sem esperar o JWT expirar) e, se `perfis` for
 * informado, que o perfil esteja na lista (DEV sempre passa). Devolve os dados
 * que o shell (sidebar) exibe.
 *
 * O perfil checado é o efetivo: com "Ver como" ligado, vale o perfil simulado
 * (ex.: ADM vendo como USR é mandado para fora das telas de administração).
 *
 * Obs.: signOut() do next-auth/react só funciona no cliente; aqui o redirect
 * basta — o cookie de sessão inválido é sobrescrito no próximo login.
 */
export async function exigeUsuarioShell(
	perfis?: Perfil[],
	semPermissao: string = '/chamados',
): Promise<UsuarioShell> {
	const session = await getServerSession(authOptions);
	if (!session) redirect('/login');
	const usuario = await getUsuarioReal();
	if (!usuario || usuario.status !== 1) redirect('/login');
	const perfilReal = usuario.permissao as Perfil;
	const simulado = perfilSimuladoValido(perfilReal, await lerCookieVerComo());
	const permissao: Perfil = simulado ?? perfilReal;
	if (perfis && permissao !== 'DEV' && !perfis.includes(permissao)) redirect(semPermissao);
	const unidade = usuario.unidade_id
		? await prisma.unidade.findUnique({ where: { id: usuario.unidade_id }, select: { sigla: true } })
		: null;
	return {
		nome: usuario.nome,
		email: usuario.email,
		permissao,
		perfilReal,
		simulando: simulado !== null,
		perfisSimulaveis: perfisSimulaveis(perfilReal),
		unidade: unidade?.sigla,
	};
}
