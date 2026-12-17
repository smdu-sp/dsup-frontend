/**
 * Reduz fotos no navegador antes do envio. O servidor já limita as imagens a
 * 2048 px no maior lado (lib/anexos.ts), então reduzir aqui não perde nada do
 * que fica guardado — só deixa o envio menor e mais rápido (4G) e evita que
 * fotos de câmeras de 50 MP+ passem do limite de 10 MB.
 *
 * De quebra: a foto sai em JPG (converte o HEIC do iPhone quando o navegador
 * consegue ler) e sem metadados (o GPS da câmera não chega a sair do aparelho).
 * Se algo falhar, devolve o arquivo original e o servidor decide.
 */

/** Igual ao LADO_MAXIMO do servidor (shared/lib/anexos.ts). */
export const LADO_MAXIMO = 2048;
const QUALIDADE_JPG = 0.88;
/** Abaixo disso, foto já pequena em pixels não precisa ser recodificada. */
const BYTES_SEM_REDUCAO = 1.5 * 1024 * 1024;

/** GIF pode ser animado; PDF e outros não são foto. */
const REDUZIVEIS = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif', 'image/tiff']);
export const ehReduzivel = (arquivo: File) => REDUZIVEIS.has(arquivo.type) || /\.(heic|heif)$/i.test(arquivo.name);

function nomeJpg(nome: string) {
	const base = nome.replace(/\.[^.]+$/, '') || 'foto';
	return `${base}.jpg`;
}

export async function reduzirImagem(arquivo: File): Promise<File> {
	if (!ehReduzivel(arquivo) || typeof createImageBitmap !== 'function') return arquivo;
	let bitmap: ImageBitmap;
	try {
		// from-image: aplica a orientação do EXIF (foto "deitada" do celular).
		bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
	} catch {
		return arquivo; // formato que o navegador não lê (ex.: HEIC no Chrome)
	}
	try {
		const maior = Math.max(bitmap.width, bitmap.height);
		const precisa = maior > LADO_MAXIMO || arquivo.size > BYTES_SEM_REDUCAO || !['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type);
		if (!precisa) return arquivo;
		const escala = Math.min(1, LADO_MAXIMO / maior);
		const largura = Math.max(1, Math.round(bitmap.width * escala));
		const altura = Math.max(1, Math.round(bitmap.height * escala));
		const canvas = document.createElement('canvas');
		canvas.width = largura;
		canvas.height = altura;
		const ctx = canvas.getContext('2d');
		if (!ctx) return arquivo;
		ctx.fillStyle = '#fff'; // PNG transparente não fica com fundo preto no JPG
		ctx.fillRect(0, 0, largura, altura);
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(bitmap, 0, 0, largura, altura);
		const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', QUALIDADE_JPG));
		if (!blob) return arquivo;
		// Sem ganho (imagem pequena e já comprimida): fica a original, se for de um tipo aceito.
		if (blob.size >= arquivo.size && maior <= LADO_MAXIMO && ['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type)) return arquivo;
		return new File([blob], nomeJpg(arquivo.name), { type: 'image/jpeg', lastModified: arquivo.lastModified });
	} catch {
		return arquivo;
	} finally {
		bitmap.close();
	}
}
