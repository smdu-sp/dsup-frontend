import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { ehEquipe, filtroVisibilidade } from '@/shared/lib/acessoOrdem';
import { lerArquivo } from '@/shared/lib/anexos';

// Entrega o arquivo só para quem pode ver o chamado (anexos de nota interna,
// só para a equipe). ?mini=1 devolve a miniatura; ?baixar=1 força download.
export async function GET(requisicao: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await getUsuarioAtual();
  if (!usuario || usuario.status !== 1) return new NextResponse('Não autorizado', { status: 401 });

  const anexo = await prisma.anexo.findFirst({
    where: { id, ordem: filtroVisibilidade(usuario) },
    include: { mensagem: { select: { interna: true } } },
  });
  if (!anexo || (anexo.mensagem?.interna && !ehEquipe(usuario))) {
    return new NextResponse('Anexo não encontrado', { status: 404 });
  }

  const mini = requisicao.nextUrl.searchParams.get('mini') === '1' && anexo.miniatura;
  let conteudo: Buffer;
  try {
    conteudo = await lerArquivo(mini ? anexo.miniatura! : anexo.caminho);
  } catch {
    return new NextResponse('Arquivo indisponível', { status: 410 });
  }

  const disposicao = requisicao.nextUrl.searchParams.get('baixar') === '1' ? 'attachment' : 'inline';
  return new NextResponse(new Uint8Array(conteudo), {
    headers: {
      'Content-Type': anexo.mime,
      'Content-Length': String(conteudo.length),
      'Content-Disposition': `${disposicao}; filename*=UTF-8''${encodeURIComponent(anexo.nome_original)}`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
