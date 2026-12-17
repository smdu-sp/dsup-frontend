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
			'No canto da lista, troque entre a visão "Detalhada" e a "Simplificada" (uma linha curta por chamado, boa para o celular). O sistema lembra a sua escolha.',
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

	// ---- Equipe técnica (técnicos e administradores)
	inicio: {
		titulo: 'Sua página inicial',
		resumo: 'O resumo do atendimento agora: o que espera técnico, o que está em andamento e o que precisa de atenção. A página se atualiza sozinha.',
		passos: [
			'Os quatro números do topo mostram a situação agora. Clique num deles para ver a lista de chamados.',
			'Em "Meus atendimentos" ficam os chamados em que você está trabalhando. Os pausados aparecem marcados.',
			'Em "Aguardando técnico" fica a fila, com os urgentes e os mais antigos primeiro.',
			'Em "Avaliações paradas" ficam os serviços terminados que o solicitante ainda não avaliou. Vale um lembrete.',
			'Clique num chamado para abrir. Ali você assume, registra o serviço e finaliza.',
		],
		video: '/ajuda/inicio-equipe.webm',
	},
	listaEquipe: {
		titulo: 'Chamados: visão da equipe',
		resumo: 'A equipe vê os chamados de todas as unidades, com filtros a mais para organizar o trabalho.',
		passos: [
			'No topo, "Chamados por categoria agora" mostra quantos estão abertos, em atendimento e precisando de atenção (prioridade alta/urgente ou abertos há mais de 30 dias). Clique num número para filtrar a lista.',
			'As abas separam os chamados pela situação. A busca acha pelo número ou por uma palavra da descrição.',
			'No filtro "Técnico", escolha "Meus chamados", "Sem técnico" (a fila sem ninguém atuando) ou um técnico.',
			'Em "Mais filtros" estão andar e sala, prioridade, unidade, solicitante e a situação: precisam de atenção, parados há mais de 30 dias, suspensos, aguardando avaliação há mais de 7 dias e sem classificação.',
			'Nos chamados abertos, o botão "Assumir" (técnico) ou "Atribuir" (administração) já inicia o atendimento.',
			'Troque entre a visão "Detalhada" e a "Simplificada" no canto da lista.',
			'Os filtros ficam no endereço da página: salve nos favoritos ou mande o link para a equipe.',
		],
		video: '/ajuda/lista-equipe.webm',
	},
	atendimento: {
		titulo: 'Como atender um chamado',
		resumo: 'Do início ao fim do serviço, tudo é registrado no próprio chamado. O solicitante acompanha e avalia no final.',
		passos: [
			'Num chamado aberto, clique em "Assumir chamado" e confirme a prioridade. A administração usa "Atribuir técnico" para escolher quem atende.',
			'Em "O que foi feito", descreva o diagnóstico e o serviço e clique em "Salvar descrição".',
			'Em "Materiais usados", clique em "Adicionar" e informe o material, a quantidade e a medida.',
			'Se faltar material ou depender de terceiros, clique em "Pausar" e explique o motivo. Para voltar ao serviço, use "Retomar".',
			'Na Conversa, ligue "Nota interna" para escrever algo que só a equipe vê.',
			'Terminou? Clique em "Finalizar serviço". O chamado vai para "Aguardando avaliação" do solicitante.',
		],
		video: '/ajuda/atendimento.webm',
	},
	reclassificacao: {
		titulo: 'Como reclassificar chamados',
		resumo: 'Os chamados antigos (só com o tipo) e os abertos com "Não encontrei" precisam de uma classificação do catálogo. O tipo antigo não muda.',
		passos: [
			'Clique num chamado da lista para ver a descrição e o que o técnico registrou.',
			'Confira as sugestões e clique na certa. Se nenhuma servir, escolha no catálogo logo abaixo. O próximo chamado abre sozinho.',
			'Atalhos: 1, 2 e 3 aplicam as sugestões, J e K andam pela lista e F marca como fora do catálogo.',
			'Para vários parecidos, busque (ex.: "lâmpada"), marque todos e aplique a mesma classificação de uma vez.',
			'Serviços que não existem no catálogo (ex.: telefonia) vão para "Fora do catálogo" e saem da fila.',
		],
		video: '/ajuda/reclassificacao.webm',
	},
} satisfies Record<string, Guia>;
