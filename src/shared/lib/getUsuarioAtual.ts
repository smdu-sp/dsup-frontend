import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { authOptions } from "@/shared/auth/authOptions";
import { prisma } from "./prisma";
import { Usuario } from "@prisma/client";
import { NOME_COOKIE_VER_COMO, aplicaVerComo } from "./verComo";

// Equivalente ao JwtStrategy.validate() do Nest: a sessão só carrega o id do
// usuário, o dado atual (permissao, status, etc.) é sempre buscado fresco no
// banco a cada chamada. Não checa status !== 1 aqui — isso é feito
// separadamente por validaUsuario() (mesma separação que existia entre a
// validação do JWT e o endpoint /usuarios/valida-usuario no Nest).
export async function getUsuarioReal(): Promise<Usuario | null> {
  const session = await getServerSession(authOptions);
  if (!session?.usuario?.id) return null;
  return prisma.usuario.findUnique({ where: { id: session.usuario.id } });
}

/** Perfil escolhido em "Ver como" (cookie), sem validar. */
export async function lerCookieVerComo(): Promise<string | undefined> {
  try {
    return (await cookies()).get(NOME_COOKIE_VER_COMO)?.value;
  } catch {
    // Fora de uma requisição (ex.: scripts) não há cookies.
    return undefined;
  }
}

// Usuário "efetivo": o real com o perfil de "Ver como" aplicado (só reduz
// permissão; ver verComo.ts). É o que telas e actions devem usar.
export async function getUsuarioAtual(): Promise<Usuario | null> {
  const usuario = await getUsuarioReal();
  if (!usuario) return null;
  return aplicaVerComo(usuario, await lerCookieVerComo());
}
