/**
 * Dados do Aviso de Privacidade (LGPD — Lei 13.709/2018) deste sistema.
 *
 * Tudo marcado com PENDENTE precisa ser preenchido/validado com o Encarregado pelo
 * Tratamento de Dados Pessoais da secretaria ANTES de ir para produção.
 * `npm run privacidade:verificar` lista o que ainda está pendente.
 */
export const PENDENTE = 'PENDENTE' as const;

export const PRIVACIDADE = {
	sistema: 'DSUP Chamados',
	/** Data da última revisão do aviso e da política (AAAA-MM-DD). Mudou o texto → atualize. */
	atualizadoEm: '2026-12-11',
	/**
	 * Versão da Política de Cookies. Aumente quando o inventário (lib/privacidade/cookies.ts)
	 * ganhar categoria ou finalidade nova: o banner volta a pedir consentimento a todos.
	 */
	versaoPolitica: 1,
	controlador: {
		nome: 'Prefeitura do Município de São Paulo — Secretaria Municipal de Urbanismo e Licenciamento (SMUL)',
		endereco: PENDENTE as string,
	},
	encarregado: {
		nome: PENDENTE as string,
		email: PENDENTE as string,
	},
	/** Canal oficial para o titular exercer os direitos do art. 18 (URL ou e-mail). */
	canalTitular: PENDENTE as string,
	/** Dados pessoais tratados pelo sistema (o padrão SMUL trata estes; acrescente os do domínio). */
	dados: [
		'Login de rede (RF), nome, e-mail institucional e unidade, obtidos do diretório corporativo (LDAP) e do cadastro de servidores (SGU) quando um administrador cadastra o usuário',
		'Perfil de acesso (usuário, técnico ou administrador) atribuído pelos administradores do sistema',
		'Dados do chamado: telefone de contato, nome da pessoa a procurar no local ("tratar com"), unidade, andar e sala, e a descrição do problema',
		'Fotos e documentos anexados aos chamados (as fotos são reduzidas e têm os metadados — como localização GPS — removidos ao serem enviadas)',
		'Mensagens trocadas entre o solicitante e a equipe técnica dentro do chamado, com autor e data, e notas internas da equipe (visíveis só para técnicos e administradores)',
		'Histórico do atendimento: técnico responsável, datas, mudanças de situação, materiais utilizados e a avaliação feita pelo solicitante',
		'Registros técnicos de sessão (cookies estritamente necessários)',
	],
	finalidades: [
		'Autenticar servidores e controlar o acesso às funcionalidades conforme o perfil de cada um',
		'Registrar, encaminhar e acompanhar os chamados de manutenção e de serviços de suporte da DSUP',
		'Avisar o solicitante por e-mail sobre o andamento do chamado',
		'Permitir a conversa direta entre solicitante e equipe técnica sobre o atendimento, com aviso por e-mail a cada nova mensagem',
		'Produzir indicadores e relatórios gerenciais para o planejamento do atendimento',
		'Registrar a autoria das operações realizadas no sistema',
		'Garantir a segurança e o funcionamento do sistema',
	],
	/** Base legal (art. 7º / art. 23 da LGPD). Confirme com o Encarregado. */
	baseLegal: PENDENTE as string,
	/** Prazo de guarda (tabela de temporalidade do órgão). */
	retencao: PENDENTE as string,
	/** Com quem os dados são compartilhados. */
	compartilhamento: [
		'Serviço de autenticação corporativo da SMUL (SMUL Auth / LDAP), apenas para validar o login',
		'Serviço de e-mail institucional da Prefeitura (Microsoft 365), para o envio das notificações do chamado',
	],
};

export type ConfigPrivacidade = typeof PRIVACIDADE;

/** Campos ainda PENDENTE (caminho legível), para a página e para o verificador. */
export function camposPendentes(config: ConfigPrivacidade = PRIVACIDADE): string[] {
	const pendentes: string[] = [];
	const visitar = (valor: unknown, caminho: string) => {
		if (valor === PENDENTE) pendentes.push(caminho);
		else if (Array.isArray(valor)) valor.forEach((v, i) => visitar(v, `${caminho}[${i}]`));
		else if (valor && typeof valor === 'object')
			for (const [k, v] of Object.entries(valor)) visitar(v, caminho ? `${caminho}.${k}` : k);
	};
	visitar(config, '');
	return pendentes;
}
