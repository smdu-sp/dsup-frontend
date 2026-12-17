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

const CODIGO = /^\d{1,4}[A-Z]?$/;

/**
 * Nome com mais de uma sala ("83B e 84", "203A, 203B, 204", "171A e B",
 * "213/214-A/B", "174/Copa")? Devolve as salas separadas e no padrão; uma
 * letra sozinha herda o número anterior ("171A e B" → 171A, 171B).
 *
 * Só separa quando há ao menos um número de sala e todas as partes são
 * número de sala, letra ou nome sem número — assim "Sala -82 - Núcleo" e
 * "Local provisório entre o núcleo e CAP/DPCI" continuam um nome só.
 * Devolve null se não for um nome com várias salas. Se as partes forem a
 * mesma sala ("171 B e 171B"), devolve só uma.
 */
export function separaSalas(nome: string): string[] | null {
	const texto = (nome ?? '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR');
	const brutas = texto.split(/\s*(?:,|;|\/|\+|&|\s-\s|\bE\b)\s*/).map((p) => p.trim()).filter(Boolean);
	if (brutas.length < 2) return null;
	const partes: string[] = [];
	let numeroAnterior: string | null = null;
	for (const bruta of brutas) {
		if (/^[A-Z]$/.test(bruta)) {
			if (!numeroAnterior) return null;
			partes.push(`${numeroAnterior}${bruta}`);
			continue;
		}
		const p = padronizaNomeSala(bruta);
		if (CODIGO.test(p)) {
			numeroAnterior = p.match(/^\d+/)![0];
			partes.push(p);
		} else if (/\d/.test(p) || p.length > 30) {
			return null;
		} else {
			partes.push(p);
		}
	}
	if (!partes.some((p) => CODIGO.test(p))) return null;
	return [...new Set(partes)];
}

/** Ordena salas como no texto do chamado: números em ordem natural, depois os nomes. */
export function ordenaSalas<T extends { nome: string }>(salas: T[]): T[] {
	return [...salas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
}

/**
 * Texto do local de um chamado com uma ou mais salas: a principal primeiro e
 * as outras em ordem ("83B, 84"). O andar é o da principal.
 */
export function textoDoLocal(salas: { id: string; andar: number; nome: string }[], principalId?: string | null): { andar: number; sala: string; principalId: string } | null {
	if (salas.length === 0) return null;
	const principal = salas.find((s) => s.id === principalId) ?? ordenaSalas(salas)[0];
	const outras = ordenaSalas(salas.filter((s) => s.id !== principal.id));
	return { andar: principal.andar, sala: [principal, ...outras].map((s) => s.nome).join(', '), principalId: principal.id };
}
