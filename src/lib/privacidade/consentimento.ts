/**
 * Consentimento de cookies (LGPD art. 7º, I e art. 8º): o usuário aceita, rejeita os não
 * necessários ou escolhe por categoria, e pode mudar de ideia a qualquer momento pelo
 * botão "Configurações de cookies".
 *
 * A escolha fica no cookie NOME_COOKIE_CONSENTIMENTO (estritamente necessário). Uma nova
 * `versaoPolitica` em lib/privacidade/config.ts invalida as escolhas antigas.
 *
 * Antes de gravar qualquer cookie/localStorage não necessário:
 *   if (temConsentimento('funcional')) localStorage.setItem(...)
 */
import { PRIVACIDADE } from './config';
import { ARMAZENAMENTO, NOME_COOKIE_CONSENTIMENTO, type CategoriaCookie } from './cookies';

export type CategoriasOpcionais = Exclude<CategoriaCookie, 'necessario'>;

export type Consentimento = {
	versao: number;
	/** ISO 8601 do momento da escolha (registro do consentimento). */
	data: string;
	categorias: Record<CategoriasOpcionais, boolean>;
};

export const DURACAO_CONSENTIMENTO_SEGUNDOS = 60 * 60 * 24 * 365;
const EVENTO_ALTERADO = 'consentimento-cookies-alterado';
const EVENTO_ABRIR_PREFERENCIAS = 'consentimento-cookies-abrir-preferencias';

let cacheRaw: string | null | undefined;
let cacheValor: Consentimento | null = null;

function lerCookie(nome: string): string | null {
	const prefixo = `${nome}=`;
	for (const parte of document.cookie.split(';')) {
		const item = parte.trim();
		if (item.startsWith(prefixo)) return item.slice(prefixo.length);
	}
	return null;
}

export function interpretarConsentimento(
	raw: string | null,
	versaoAtual: number = PRIVACIDADE.versaoPolitica,
): Consentimento | null {
	if (!raw) return null;
	try {
		const valor = JSON.parse(decodeURIComponent(raw)) as Partial<Consentimento>;
		if (valor?.versao !== versaoAtual || !valor.categorias || typeof valor.data !== 'string') return null;
		return {
			versao: valor.versao,
			data: valor.data,
			categorias: {
				funcional: valor.categorias.funcional === true,
				analitico: valor.categorias.analitico === true,
			},
		};
	} catch {
		return null;
	}
}

/** Escolha atual (ou `null` se o usuário ainda não escolheu / a política mudou). */
export function lerConsentimento(): Consentimento | null {
	if (typeof document === 'undefined') return null;
	const raw = lerCookie(NOME_COOKIE_CONSENTIMENTO);
	if (raw !== cacheRaw) {
		cacheRaw = raw;
		cacheValor = interpretarConsentimento(raw);
	}
	return cacheValor;
}

/** Necessários: sempre. Demais categorias: só com consentimento explícito. */
export function temConsentimento(categoria: CategoriaCookie): boolean {
	if (categoria === 'necessario') return true;
	return lerConsentimento()?.categorias[categoria] === true;
}

/** Apaga o que foi gravado por categorias sem consentimento. */
export function removerNaoConsentidos(): void {
	for (const item of ARMAZENAMENTO) {
		if (temConsentimento(item.categoria)) continue;
		try {
			if (item.tipo === 'localStorage') localStorage.removeItem(item.nome);
			else document.cookie = `${item.nome}=; path=/; max-age=0`;
		} catch {}
	}
}

export function salvarConsentimento(categorias: Record<CategoriasOpcionais, boolean>): Consentimento {
	const valor: Consentimento = {
		versao: PRIVACIDADE.versaoPolitica,
		data: new Date().toISOString(),
		categorias: { funcional: categorias.funcional, analitico: categorias.analitico },
	};
	const seguro = location.protocol === 'https:' ? '; secure' : '';
	document.cookie = `${NOME_COOKIE_CONSENTIMENTO}=${encodeURIComponent(JSON.stringify(valor))}; path=/; max-age=${DURACAO_CONSENTIMENTO_SEGUNDOS}; samesite=lax${seguro}`;
	removerNaoConsentidos();
	window.dispatchEvent(new Event(EVENTO_ALTERADO));
	return valor;
}

export const aceitarTodos = () => salvarConsentimento({ funcional: true, analitico: true });
export const rejeitarNaoNecessarios = () => salvarConsentimento({ funcional: false, analitico: false });

/** Para useSyncExternalStore. */
export function assinarConsentimento(aoMudar: () => void): () => void {
	window.addEventListener(EVENTO_ALTERADO, aoMudar);
	window.addEventListener('focus', aoMudar);
	return () => {
		window.removeEventListener(EVENTO_ALTERADO, aoMudar);
		window.removeEventListener('focus', aoMudar);
	};
}

/** Abre o painel de preferências (nível 2) de qualquer lugar: links, menus, páginas. */
export function abrirPreferenciasCookies(): void {
	window.dispatchEvent(new Event(EVENTO_ABRIR_PREFERENCIAS));
}

export function assinarAberturaPreferencias(aoAbrir: () => void): () => void {
	window.addEventListener(EVENTO_ABRIR_PREFERENCIAS, aoAbrir);
	return () => window.removeEventListener(EVENTO_ABRIR_PREFERENCIAS, aoAbrir);
}
