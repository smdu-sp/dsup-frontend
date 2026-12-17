/**
 * Padrão de nome de sala (vale para todo cadastro e para a ferramenta de
 * padronização):
 *  - sempre em MAIÚSCULAS, sem espaços sobrando;
 *  - número + letra fica colado: "201-A", "201 a", "Sala 201A" → "201A";
 *  - número sozinho perde o "Sala": "Sala 82" → "82";
 *  - nomes ("Copa", "Sala de reunião") só passam para maiúsculas.
 */
export function padronizaNomeSala(nome: string): string {
	const limpo = (nome ?? '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR');
	const m = limpo.match(/^(?:SALA\s*)?(\d{1,4})\s*[-–.]?\s*([A-Z])?$/);
	if (m) return `${m[1]}${m[2] ?? ''}`;
	return limpo;
}

/**
 * Chave para comparar salas: o nome padronizado sem acentos, espaços nem
 * pontuação. Assim "191-A", "191 a", "Sala 191A" e "191A" (ou
 * "Reunião"/"REUNIAO") são a mesma sala.
 */
export function chaveSala(andar: number, nome: string): string {
	const base = padronizaNomeSala(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
	return `${andar}|${base}`;
}

/**
 * Andar que o número da sala indica, pelo costume do prédio: 3 ou 4 dígitos →
 * os dois primeiros (171A → 17º, 2014 → 20º); 2 dígitos → o primeiro (82 → 8º).
 * Nomes sem número no começo (ou com um dígito só) não indicam andar.
 */
export function andarPeloNumero(nomePadronizado: string): number | null {
	const m = nomePadronizado.match(/^(\d{2,4})[A-Z]?$/);
	if (!m) return null;
	const n = m[1];
	return Number(n.length === 2 ? n.slice(0, 1) : n.slice(0, 2));
}
