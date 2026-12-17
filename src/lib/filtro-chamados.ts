// Opções dos filtros da lista de chamados (usadas na tela e no servidor).

export const PERIODOS = {
	'7d': 'Últimos 7 dias',
	'30d': 'Últimos 30 dias',
	'90d': 'Últimos 90 dias',
	ano: 'Este ano',
	personalizado: 'Escolher datas…',
} as const;
export type PeriodoChamados = keyof typeof PERIODOS;

export const PRIORIDADES_FILTRO = {
	alta: 'Alta ou urgente',
	'4': 'Urgente',
	'3': 'Alta',
	'2': 'Média',
	'1': 'Baixa',
} as const;
export type PrioridadeFiltro = keyof typeof PRIORIDADES_FILTRO;

/** Os mesmos recortes do painel de indicadores. */
export const DIAS_PARADO = 30;
export const DIAS_SEM_AVALIACAO = 7;
/**
 * "Precisa de atenção": aberto ou em andamento com prioridade alta/urgente,
 * ou aberto há mais de DIAS_PARADO dias. Usado no resumo por categoria e no filtro.
 */
export const PRIORIDADE_ATENCAO = 3;
export const EXPLICA_ATENCAO = `Abertos ou em atendimento com prioridade alta ou urgente, ou abertos há mais de ${DIAS_PARADO} dias.`;
export const SITUACOES = {
	atencao: 'Precisam de atenção',
	parado: `Parados há mais de ${DIAS_PARADO} dias`,
	suspenso: 'Suspensos agora',
	sem_avaliacao: `Aguardando avaliação há mais de ${DIAS_SEM_AVALIACAO} dias`,
	sem_classificacao: 'Sem classificação',
} as const;
export type SituacaoChamados = keyof typeof SITUACOES;

/** Técnico: id de um técnico, "eu" (o usuário logado) ou "nenhum" (fila sem técnico). */
export const TECNICO_EU = 'eu';
export const TECNICO_NENHUM = 'nenhum';

const DIA = 86_400_000;
/** Brasília (UTC−3, sem horário de verão). */
const FUSO = -3 * 3_600_000;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const ehChave = <T extends string>(mapa: Record<T, string>, v: string | undefined): v is T => !!v && Object.prototype.hasOwnProperty.call(mapa, v);
export const periodoValido = (v?: string) => (ehChave(PERIODOS, v) ? v : '');
export const prioridadeValida = (v?: string) => (ehChave(PRIORIDADES_FILTRO, v) ? v : '');
export const situacaoValida = (v?: string) => (ehChave(SITUACOES, v) ? v : '');
export const dataValida = (v?: string) => (v && DATA.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : '');

/** Meia-noite de Brasília do dia "AAAA-MM-DD", em UTC. */
const inicioDoDia = (dia: string) => new Date(Date.parse(`${dia}T00:00:00Z`) - FUSO);

/**
 * Intervalo [inicio, fim) de abertura do período. "Personalizado" usa as datas
 * de e até (inclusive, dias de Brasília); qualquer uma pode faltar.
 */
export function intervaloDoPeriodo(periodo: string, de: string, ate: string, agora: Date): { inicio?: Date; fim?: Date } {
	switch (periodo) {
		case '7d':
		case '30d':
		case '90d':
			return { inicio: new Date(agora.getTime() - Number.parseInt(periodo, 10) * DIA) };
		case 'ano': {
			const ano = new Date(agora.getTime() + FUSO).getUTCFullYear();
			return { inicio: inicioDoDia(`${ano}-01-01`) };
		}
		case 'personalizado': {
			const r: { inicio?: Date; fim?: Date } = {};
			if (dataValida(de)) r.inicio = inicioDoDia(de);
			if (dataValida(ate)) r.fim = new Date(inicioDoDia(ate).getTime() + DIA);
			return r;
		}
		default:
			return {};
	}
}
