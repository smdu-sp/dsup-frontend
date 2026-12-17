/**
 * Inventário de cookies e de armazenamento local do sistema (fonte da Política de Cookies,
 * do banner e do verificador de pendências).
 *
 * Regra: TODO cookie/localStorage novo entra aqui, com categoria e finalidade. Se não for
 * "necessario", só pode ser gravado depois de `temConsentimento(categoria)`.
 */
export const PACOTE = 'dsup-chamados';

/** O DSUP usa os nomes padrão de cookie do NextAuth v4 (prefixo "next-auth";
 *  em HTTPS o navegador recebe "__Secure-next-auth.*" / "__Host-next-auth.*"). */
const NEXTAUTH = 'next-auth';

export type CategoriaCookie = 'necessario' | 'funcional' | 'analitico';

export const CATEGORIAS: Record<CategoriaCookie, { titulo: string; descricao: string; obrigatoria: boolean }> = {
	necessario: {
		titulo: 'Estritamente necessários',
		descricao:
			'Mantêm você conectado, protegem os formulários e guardam a sua escolha sobre cookies. Sem eles o sistema não funciona, por isso não podem ser desativados.',
		obrigatoria: true,
	},
	funcional: {
		titulo: 'Funcionais',
		descricao:
			'Lembram preferências de uso, como o tema claro/escuro e a barra lateral aberta ou fechada. Se recusados, o sistema funciona normalmente, mas não guarda essas escolhas.',
		obrigatoria: false,
	},
	analitico: {
		titulo: 'Analíticos',
		descricao:
			'Medem o uso do sistema de forma agregada para melhorá-lo. Este sistema não usa nenhum no momento.',
		obrigatoria: false,
	},
};

export const NOME_COOKIE_CONSENTIMENTO = `${PACOTE}.consentimento-cookies`;

export type ItemArmazenamento = {
	nome: string;
	tipo: 'cookie' | 'localStorage';
	categoria: CategoriaCookie;
	finalidade: string;
	duracao: string;
	/** Quem grava: "próprio" (este sistema) ou o terceiro (ex.: Google Analytics). */
	fornecedor: string;
};

export const ARMAZENAMENTO: ItemArmazenamento[] = [
	{
		nome: `${NEXTAUTH}.session-token`,
		tipo: 'cookie',
		categoria: 'necessario',
		finalidade: 'Mantém a sessão autenticada.',
		duracao: 'Até sair do sistema ou expirar a sessão',
		fornecedor: 'Próprio',
	},
	{
		nome: `${NEXTAUTH}.csrf-token`,
		tipo: 'cookie',
		categoria: 'necessario',
		finalidade: 'Protege o login contra envio forjado de formulários (CSRF).',
		duracao: 'Sessão do navegador',
		fornecedor: 'Próprio',
	},
	{
		nome: `${NEXTAUTH}.callback-url`,
		tipo: 'cookie',
		categoria: 'necessario',
		finalidade: 'Lembra a página para onde voltar depois do login.',
		duracao: 'Sessão do navegador',
		fornecedor: 'Próprio',
	},
	{
		nome: NOME_COOKIE_CONSENTIMENTO,
		tipo: 'cookie',
		categoria: 'necessario',
		finalidade: 'Guarda as suas escolhas sobre cookies.',
		duracao: '12 meses',
		fornecedor: 'Próprio',
	},
	{
		nome: `${PACOTE}.ver-como`,
		tipo: 'cookie',
		categoria: 'necessario',
		finalidade: 'Só para administradores: guarda o perfil escolhido em "Ver como", quando ligado por eles.',
		duracao: 'Sessão do navegador',
		fornecedor: 'Próprio',
	},
	{
		nome: 'sidebar_state',
		tipo: 'cookie',
		categoria: 'funcional',
		finalidade: 'Lembra se a barra lateral fica aberta ou fechada.',
		duracao: '7 dias',
		fornecedor: 'Próprio',
	},
	{
		nome: 'chamados_visao',
		tipo: 'cookie',
		categoria: 'funcional',
		finalidade: 'Lembra a visão escolhida para a lista de chamados (detalhada ou simplificada).',
		duracao: '12 meses',
		fornecedor: 'Próprio',
	},
	{
		nome: 'chamados_resumo',
		tipo: 'cookie',
		categoria: 'funcional',
		finalidade: 'Só para a equipe: lembra se o resumo por categoria fica aberto ou fechado na lista de chamados.',
		duracao: '12 meses',
		fornecedor: 'Próprio',
	},
	{
		nome: 'theme',
		tipo: 'localStorage',
		categoria: 'funcional',
		finalidade: 'Lembra o tema escolhido (claro, escuro ou do sistema).',
		duracao: 'Até ser apagado',
		fornecedor: 'Próprio',
	},
];
