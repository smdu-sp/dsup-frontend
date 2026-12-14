import type { Usuario } from '@prisma/client';

/**
 * "Ver como": DEV e ADM podem usar o sistema com um perfil menor que o seu,
 * para conferir o que cada perfil vê. Só REDUZ permissão: o perfil simulado
 * precisa estar na lista do perfil real (relida do banco a cada requisição),
 * então um cookie adulterado nunca dá mais acesso do que a pessoa já tem.
 *
 * As ações feitas assim valem de verdade e ficam no nome do próprio usuário.
 */

export const NOME_COOKIE_VER_COMO = 'dsup-chamados.ver-como';

export type PerfilSimulado = 'ADM' | 'TEC' | 'USR';

/** Perfis que cada perfil real pode simular. ADM não vê como DEV. */
export function perfisSimulaveis(permissaoReal: string): PerfilSimulado[] {
	if (permissaoReal === 'DEV') return ['ADM', 'TEC', 'USR'];
	if (permissaoReal === 'ADM') return ['TEC', 'USR'];
	return [];
}

/** Valor do cookie é válido para este usuário? Devolve o perfil ou null. */
export function perfilSimuladoValido(permissaoReal: string, valor: string | undefined | null): PerfilSimulado | null {
	if (!valor) return null;
	return (perfisSimulaveis(permissaoReal) as string[]).includes(valor) ? (valor as PerfilSimulado) : null;
}

/**
 * Usuário com o perfil simulado aplicado. "atuaComoTecnico" é desligado: ao
 * simular, vale o perfil puro (um ADM simulado não é técnico de campo).
 */
export function aplicaVerComo<U extends Pick<Usuario, 'permissao' | 'atuaComoTecnico'>>(usuario: U, valor: string | undefined | null): U {
	const perfil = perfilSimuladoValido(usuario.permissao, valor);
	if (!perfil) return usuario;
	return { ...usuario, permissao: perfil, atuaComoTecnico: false };
}
