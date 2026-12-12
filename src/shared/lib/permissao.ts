import { Usuario } from "@prisma/client";

// Erro esperado de permissão — as actions capturam (falha() em resultado.ts) e
// devolvem a mensagem para a tela.
export class AcaoNaoAutorizada extends Error {}

export const SEM_SESSAO = 'Sua sessão expirou. Entre novamente.';
export const SEM_PERMISSAO = 'Seu perfil não tem permissão para fazer isso.';

// Equivalente a RoleGuard.verificaPermissoes: DEV sempre passa; os demais
// precisam estar na lista de papéis informada. É uma assertion function:
// depois de chamada sem lançar, o TypeScript já sabe que `usuario` não é
// null no resto do escopo.
export function requerPermissao(usuario: Usuario | null, roles: string[]): asserts usuario is Usuario {
  if (!usuario) throw new AcaoNaoAutorizada(SEM_SESSAO);
  if (usuario.permissao === 'DEV') return;
  if (!roles.includes(usuario.permissao)) {
    throw new AcaoNaoAutorizada(SEM_PERMISSAO);
  }
}

// Técnico "de fato": quem tem permissao TEC, ou um ADM com a flag
// atuaComoTecnico marcada (admin que também atua em campo).
export function ehTecnico(usuario: { permissao: string; atuaComoTecnico?: boolean | null } | null | undefined): boolean {
  if (!usuario) return false;
  return usuario.permissao === 'TEC' || (usuario.permissao === 'ADM' && usuario.atuaComoTecnico === true);
}
