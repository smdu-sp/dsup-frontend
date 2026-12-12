import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/shared/auth/authOptions';
import { validaUsuario } from '@/shared/services/usuario.services';

export default async function RotasLivres({ children }: { children: React.ReactNode }) {
	const session = await getServerSession(authOptions);
	// Só pula o login se o usuário ainda estiver ativo no banco — senão um JWT
	// de usuário desativado criaria um loop /login ⇄ /.
	if (session && (await validaUsuario())) redirect('/');
	return <>{children}</>;
}
