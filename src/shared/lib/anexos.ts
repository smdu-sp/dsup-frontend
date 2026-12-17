import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ErroDeNegocio } from './resultado';

// Anexos ficam em disco no servidor, fora da pasta pública: só saem pela rota
// /api/anexos/[id], que confere se o usuário pode ver o chamado.
//
// Fotos são convertidas para AVIF (bem menor que JPEG na mesma qualidade),
// limitadas a 2048 px no maior lado e sem metadados — o sharp descarta EXIF
// por padrão, então coordenadas de GPS do celular não ficam gravadas. PDFs são
// guardados como vieram.

export { LIMITE_ANEXO_BYTES, LIMITE_ANEXOS_POR_CHAMADO } from '@/lib/anexos-limites';
import { LIMITE_ANEXO_BYTES } from '@/lib/anexos-limites';

const LADO_MAXIMO = 2048;
const LADO_MINIATURA = 400;
const FORMATOS_IMAGEM = new Set(['jpeg', 'png', 'webp', 'avif', 'gif', 'tiff', 'heif']);

export function diretorioUploads(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "uploads"));
}

/** Resolve um caminho gravado no banco, recusando qualquer coisa fora de UPLOAD_DIR. */
export function caminhoAbsoluto(relativo: string): string {
  const base = diretorioUploads();
  const absoluto = path.resolve(/*turbopackIgnore: true*/ base, relativo);
  if (absoluto !== base && !absoluto.startsWith(base + path.sep)) {
    throw new ErroDeNegocio('Caminho de anexo inválido.');
  }
  return absoluto;
}

export interface ArquivoProcessado {
  conteudo: Buffer;
  miniatura?: Buffer;
  mime: string;
  extensao: string;
  hash: string;
}

function ehPdf(conteudo: Buffer) {
  return conteudo.subarray(0, 5).toString('latin1') === '%PDF-';
}

/** Valida o arquivo pelo conteúdo (não pelo nome) e converte fotos para AVIF. */
export async function processarArquivo(original: Buffer): Promise<ArquivoProcessado> {
  if (original.length === 0) throw new ErroDeNegocio('O arquivo está vazio.');
  if (original.length > LIMITE_ANEXO_BYTES) {
    throw new ErroDeNegocio('Cada arquivo pode ter no máximo 10 MB.');
  }
  const hash = createHash('sha256').update(original).digest('hex');

  if (ehPdf(original)) {
    return { conteudo: original, mime: 'application/pdf', extensao: 'pdf', hash };
  }

  let formato: string | undefined;
  try {
    formato = (await sharp(original).metadata()).format;
  } catch {
    formato = undefined;
  }
  if (!formato || !FORMATOS_IMAGEM.has(formato)) {
    throw new ErroDeNegocio('Formato não aceito. Envie fotos (JPG, PNG, WEBP...) ou PDF.');
  }

  try {
    // rotate() sem argumento aplica a orientação do EXIF antes de descartá-lo.
    const base = sharp(original, { failOn: 'error', limitInputPixels: 100_000_000 }).rotate();
    const conteudo = await base.clone()
      .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: 'inside', withoutEnlargement: true })
      .avif({ quality: 58, effort: 4 })
      .toBuffer();
    const miniatura = await base.clone()
      .resize({ width: LADO_MINIATURA, height: LADO_MINIATURA, fit: 'inside', withoutEnlargement: true })
      .avif({ quality: 50, effort: 4 })
      .toBuffer();
    return { conteudo, miniatura, mime: 'image/avif', extensao: 'avif', hash };
  } catch (erro) {
    console.error('[anexos] falha ao converter imagem', formato, erro);
    // HEIC de iPhone cai aqui: o sharp distribuído não decodifica HEVC.
    throw new ErroDeNegocio('Não foi possível ler esta imagem. Tente enviar em JPG ou PNG.');
  }
}

/** Grava em UPLOAD_DIR/AAAA/MM/<uuid>.<ext>; devolve os caminhos relativos. */
export async function gravarArquivo(arquivo: ArquivoProcessado): Promise<{ caminho: string; miniatura: string | null }> {
  const agora = new Date();
  const pasta = path.posix.join(String(agora.getFullYear()), String(agora.getMonth() + 1).padStart(2, '0'));
  await mkdir(caminhoAbsoluto(pasta), { recursive: true });
  const id = randomUUID();
  const caminho = path.posix.join(pasta, `${id}.${arquivo.extensao}`);
  await writeFile(caminhoAbsoluto(caminho), arquivo.conteudo, { flag: 'wx' });
  let miniatura: string | null = null;
  if (arquivo.miniatura) {
    miniatura = path.posix.join(pasta, `${id}-mini.${arquivo.extensao}`);
    await writeFile(caminhoAbsoluto(miniatura), arquivo.miniatura, { flag: 'wx' });
  }
  return { caminho, miniatura };
}

export async function lerArquivo(relativo: string): Promise<Buffer> {
  return readFile(caminhoAbsoluto(relativo));
}

export async function apagarArquivos(...relativos: (string | null | undefined)[]) {
  for (const relativo of relativos) {
    if (relativo) await rm(caminhoAbsoluto(relativo), { force: true });
  }
}

/** Nome exibido/baixado: troca a extensão quando a foto virou AVIF. */
export function nomeArmazenado(nomeOriginal: string, extensao: string): string {
  const limpo = path.basename(nomeOriginal).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').slice(0, 180) || 'arquivo';
  const semExtensao = limpo.replace(/\.[^.]+$/, '');
  return `${semExtensao}.${extensao}`;
}
