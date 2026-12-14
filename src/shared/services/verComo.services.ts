'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getUsuarioReal } from '@/shared/lib/getUsuarioAtual';
import { SEM_PERMISSAO, SEM_SESSAO } from '@/shared/lib/permissao';
import { type Resultado, sucesso } from '@/shared/lib/resultado';
import { NOME_COOKIE_VER_COMO, perfilSimuladoValido } from '@/shared/lib/verComo';

/**
 * Liga ("ADM" | "TEC" | "USR") ou desliga (null) o "Ver como". Confere sempre
 * com o perfil REAL do banco: ADM só simula TEC/USR, DEV simula ADM/TEC/USR.
 * Cookie de sessão do navegador (some ao fechar) e httpOnly.
 */
export async function definirVerComo(perfil: string | null): Promise<Resultado<{ perfil: string | null }>> {
	const real = await getUsuarioReal();
	if (!real || real.status !== 1) return { ok: false, error: SEM_SESSAO };
	const jar = await cookies();
	if (perfil === null) {
		jar.delete(NOME_COOKIE_VER_COMO);
	} else {
		const valido = perfilSimuladoValido(real.permissao, perfil);
		if (!valido) return { ok: false, error: SEM_PERMISSAO };
		jar.set(NOME_COOKIE_VER_COMO, valido, {
			httpOnly: true,
			sameSite: 'lax',
			// Mesma regra do NextAuth: "secure" só quando o sistema roda em HTTPS.
			secure: (process.env.NEXTAUTH_URL ?? '').startsWith('https://'),
			path: '/',
		});
	}
	revalidatePath('/', 'layout');
	return sucesso({ perfil });
}
