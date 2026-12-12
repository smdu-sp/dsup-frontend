/** Iniciais para o avatar: primeira letra do primeiro e do último nome ("Maria da Silva" → "MS"). */
export function abreviaNome(nome: string): string {
	const partes = nome.trim().split(/\s+/).filter(Boolean);
	if (!partes.length) return '?';
	const primeira = partes[0][0];
	const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
	return `${primeira}${ultima}`.toUpperCase();
}

/** Nome curto para a sidebar: até 20 caracteres fica inteiro; acima, primeiro + último nome. */
export function reduzNome(nome: string): string {
	const limpo = nome.trim().replace(/\s+/g, ' ');
	if (limpo.length <= 20) return limpo;
	const partes = limpo.split(' ');
	return partes.length > 1 ? `${partes[0]} ${partes[partes.length - 1]}` : limpo;
}
