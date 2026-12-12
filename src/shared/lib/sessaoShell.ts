import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/shared/auth/authOptions';
import { validaUsuario } from '@/shared/services/usuario.services';
import type { UsuarioShell } from '@/components/main';
import type { Perfil } from '@/lib/menu';

/**
 * Usado pelos layouts dos grupos de rota: exige sessão + usuário ativo NO BANCO
 * (desativar alguém vale na hora, sem esperar o JWT expirar) e, se `perfis` for
 * informado, que o perfil esteja na lista (DEV sempre passa). Devolve os dados
 * que o shell (sidebar) exibe.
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
	const usuario = await validaUsuario();
	if (!usuario) redirect('/login');
	const permissao = usuario.permissao as Perfil;
	if (perfis && permissao !== 'DEV' && !perfis.includes(permissao)) redirect(semPermissao);
	return {
		nome: usuario.nome,
		email: usuario.email,
		permissao,
		unidade: usuario.unidade?.sigla,
	};
}
