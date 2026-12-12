import type { FrenteAtendimento } from '@prisma/client';

/** Rótulos das frentes de atendimento (quem executa o serviço). */
export const FRENTES: Record<FrenteAtendimento, { nome: string; curto: string; descricao: string }> = {
	PROPRIA: {
		nome: 'Execução própria',
		curto: 'Própria',
		descricao: 'A equipe técnica da DSUP executa o serviço.',
	},
	TERCEIRIZADA: {
		nome: 'Contrato terceirizado',
		curto: 'Terceirizada',
		descricao: 'Uma empresa contratada executa; a DSUP aciona e fiscaliza o contrato.',
	},
	CONDOMINIAL: {
		nome: 'Articulação condominial',
		curto: 'Condominial',
		descricao: 'O condomínio do edifício é responsável; a DSUP encaminha e acompanha.',
	},
};

export const LISTA_FRENTES = Object.keys(FRENTES) as FrenteAtendimento[];
