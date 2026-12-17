// Guias "Como funciona" das telas (botão no cabeçalho). Os vídeos ficam em
// public/ajuda e são gravados com dados fictícios (ver docs/VIDEOS-AJUDA.md).
// Os passos repetem o que o vídeo mostra: servem também de transcrição.

export interface Guia {
	titulo: string;
	resumo: string;
	passos: string[];
	/** Caminho público do vídeo (webm), se houver. */
	video?: string;
}

export const GUIAS = {
	novo: {
		titulo: 'Como abrir um chamado',
		resumo: 'O chamado é aberto em poucos passos. Escolha o serviço, depois onde ele vai ser feito e, por fim, os detalhes.',
		passos: [
			'Escolha a categoria do problema, ou digite na busca (ex.: "tomada", "lâmpada").',
			'Vá escolhendo até chegar ao serviço. Se não achar, clique em "Não encontrei" e descreva o que precisa.',
			'Escolha o andar onde está o problema, que pode não ser o seu.',
			'Marque a sala. Se for em mais de uma sala do mesmo andar, marque todas. Depois clique em "Continuar".',
			'Conte os detalhes, confira o telefone e, se ajudar, anexe uma foto.',
			'Confira o resumo e clique em "Abrir chamado". Depois, acompanhe tudo em Chamados.',
		],
		video: '/ajuda/novo-chamado.webm',
	},
	lista: {
		titulo: 'Como acompanhar seus chamados',
		resumo: 'Aqui ficam os seus chamados e os da sua unidade, do mais recente ao mais antigo.',
		passos: [
			'As abas separam os chamados pela situação. Aberto: esperando um técnico. Em andamento: alguém já está cuidando. Aguardando avaliação: precisa da sua resposta. Concluído: finalizado.',
			'Para achar um chamado, busque pelo número ou por uma palavra da descrição.',
			'Filtre pelo período de abertura. Em "Mais filtros", filtre também pelo andar e pela sala.',
			'Clique num chamado para ver os detalhes, conversar com a equipe e avaliar o atendimento.',
			'Para pedir um serviço, use o botão "Novo chamado".',
		],
		video: '/ajuda/lista-chamados.webm',
	},
	detalhe: {
		titulo: 'Como acompanhar um chamado',
		resumo: 'Tudo sobre o chamado fica nesta tela: o pedido, o atendimento, a conversa com a equipe e a sua avaliação.',
		passos: [
			'No topo aparece a situação do chamado. Logo abaixo ficam o pedido, o local e quem está atendendo.',
			'Na "Conversa", troque mensagens com o técnico. Dá para anexar fotos.',
			'Quando o técnico termina, o chamado fica "Aguardando avaliação". Diga se o problema foi resolvido.',
			'Se não foi resolvido, explique o motivo. O chamado volta para a equipe.',
			'O "Histórico" mostra tudo o que aconteceu, com data e hora.',
		],
		video: '/ajuda/detalhe-chamado.webm',
	},
	perfil: {
		titulo: 'Meu perfil',
		resumo: 'Aqui você confere seus dados e escolhe a sua unidade.',
		passos: [
			'A unidade define quais chamados você vê: os seus e os da sua unidade. Ela também vem preenchida quando você abre um chamado.',
			'Se você mudou de setor, escolha a nova unidade e clique em "Salvar". Os chamados antigos continuam com a unidade de antes.',
			'Nome, e-mail e perfil (usuário, técnico ou administrador) são mantidos pela administração do sistema.',
		],
	},
} satisfies Record<string, Guia>;
