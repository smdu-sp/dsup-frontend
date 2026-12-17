/**
 * Rótulos e cores usados nas telas de chamado, usuários e tipos. Antes cada
 * tela (MUI) repetia essas tabelas; agora ficam num lugar só.
 * Cor nunca vai sozinha: o rótulo sempre aparece junto.
 */

export type Tom = 'neutro' | 'azul' | 'ambar' | 'verde' | 'vermelho' | 'roxo';

export const CLASSE_TOM: Record<Tom, string> = {
	neutro: 'border-transparent bg-muted text-muted-foreground',
	azul: 'border-transparent bg-blue-500/12 text-blue-700 dark:text-blue-300',
	ambar: 'border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300',
	verde: 'border-transparent bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
	vermelho: 'border-transparent bg-red-500/12 text-red-700 dark:text-red-300',
	roxo: 'border-transparent bg-violet-500/12 text-violet-700 dark:text-violet-300',
};

export const STATUS_CHAMADO: Record<number, { rotulo: string; tom: Tom }> = {
	1: { rotulo: 'Aberto', tom: 'neutro' },
	2: { rotulo: 'Em andamento', tom: 'azul' },
	3: { rotulo: 'Aguardando avaliação', tom: 'ambar' },
	4: { rotulo: 'Concluído', tom: 'verde' },
};

/**
 * Encerramento automático: chamado parado em "Aguardando avaliação" há
 * MESES_SEM_AVALIACAO meses é concluído pelo sistema com esta observação.
 * O texto também identifica o encerramento na tela e no painel (não conta
 * como aprovação do solicitante) — não altere sem migrar os já gravados.
 */
export const MESES_SEM_AVALIACAO = 6;
export const OBS_SEM_AVALIACAO = 'Sem avaliação por parte do autor do chamado - encerrado face ao tempo decorrido.';
export const encerradoSemAvaliacao = (s: { status: number; observacao?: string | null }) =>
	s.status === 3 && s.observacao === OBS_SEM_AVALIACAO;

export const PRIORIDADES: Record<number, { rotulo: string; tom: Tom }> = {
	1: { rotulo: 'Baixa', tom: 'neutro' },
	2: { rotulo: 'Média', tom: 'azul' },
	3: { rotulo: 'Alta', tom: 'ambar' },
	4: { rotulo: 'Urgente', tom: 'vermelho' },
};

export const PERFIS: Record<string, { rotulo: string; tom: Tom; descricao: string }> = {
	USR: { rotulo: 'Usuário', tom: 'neutro', descricao: 'Abre e acompanha chamados da sua unidade.' },
	TEC: { rotulo: 'Técnico', tom: 'azul', descricao: 'Atende chamados: assume, registra o serviço e os materiais.' },
	ADM: { rotulo: 'Administrador', tom: 'verde', descricao: 'Atribui chamados e cuida dos cadastros do sistema.' },
	DEV: { rotulo: 'Desenvolvedor', tom: 'roxo', descricao: 'Acesso total, para manutenção do sistema.' },
};

/** Status do usuário: 1 ativo; 2 inativo; 3 aguardando aprovação (legado). */
export const STATUS_USUARIO: Record<number, { rotulo: string; tom: Tom }> = {
	1: { rotulo: 'Ativo', tom: 'verde' },
	2: { rotulo: 'Inativo', tom: 'vermelho' },
	3: { rotulo: 'Aguardando aprovação', tom: 'ambar' },
};

/** O tipo antigo guarda o nome de uma cor da biblioteca visual anterior (primary, warning...). */
const TOM_DA_COR: Record<string, Tom> = { primary: 'azul', neutral: 'neutro', success: 'verde', warning: 'ambar', danger: 'vermelho' };
export const CORES_TIPO = Object.keys(TOM_DA_COR);
export const ROTULO_COR: Record<string, string> = { primary: 'Azul', neutral: 'Cinza', success: 'Verde', warning: 'Amarelo', danger: 'Vermelho' };
export const tomDoTipo = (cor: string | null | undefined): Tom => TOM_DA_COR[cor ?? ''] ?? 'neutro';

/** "Maria Aparecida da Silva - SMUL" → "Maria Silva". */
export function nomeCurto(nome: string | null | undefined): string {
	if (!nome) return '—';
	const partes = nome.split(' - ')[0].trim().split(/\s+/);
	return partes.length > 1 ? `${partes[0]} ${partes[partes.length - 1]}` : partes[0];
}

export function dataHora(d: Date | string | null | undefined, opcoes: { segundos?: boolean } = {}): string {
	if (!d) return '—';
	return new Date(d).toLocaleString('pt-BR', {
		day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
		...(opcoes.segundos ? { second: '2-digit' } : {}),
	});
}

/** "1234-5678" / "91234-5678" enquanto digita (ramal/celular sem DDD, como no legado). */
export function formataTelefone(valor: string): string {
	const n = valor.replace(/\D/g, '').slice(0, 9);
	if (n.length <= 4) return n;
	if (n.length <= 8) return `${n.slice(0, 4)}-${n.slice(4)}`;
	return `${n.slice(0, 5)}-${n.slice(5)}`;
}
