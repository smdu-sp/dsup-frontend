/**
 * Textos dos botões de ajuda (ícone "?") das telas. Ficam todos aqui para a
 * equipe revisar a redação sem mexer no código das telas. Use frases curtas,
 * no tom de quem explica para um colega.
 */
export interface TextoAjuda {
	titulo: string;
	texto: string;
}

export const AJUDA = {
	catalogo: {
		pagina: {
			titulo: 'Catálogo de Serviços',
			texto:
				'É a lista do que pode ser pedido à DSUP, organizada em três níveis: Categoria › Subcategoria › Solicitação. É o que o usuário vê, em cartões, ao abrir um chamado. Clique numa categoria para ver as subcategorias dela, e numa subcategoria para ver as solicitações.',
		},
		categoria: {
			titulo: 'Categoria',
			texto: 'O primeiro nível, mais amplo (ex.: "Manutenção Elétrica"). É a primeira escolha do usuário na abertura do chamado.',
		},
		subcategoria: {
			titulo: 'Subcategoria',
			texto: 'Agrupa solicitações parecidas dentro de uma categoria (ex.: "Iluminação" dentro de "Manutenção Elétrica").',
		},
		solicitacao: {
			titulo: 'Solicitação',
			texto:
				'O pedido específico (ex.: "Lâmpada queimada ou com mau contato"). É a classificação final do chamado e a base dos relatórios e indicadores.',
		},
		frente: {
			titulo: 'Frente de atendimento',
			texto:
				'Quem normalmente executa esse serviço: a própria equipe da DSUP, uma empresa terceirizada (a DSUP aciona e fiscaliza) ou o condomínio (a DSUP encaminha). Vale como padrão: a triagem pode mudar em cada chamado.',
		},
		palavrasChave: {
			titulo: 'Palavras-chave',
			texto:
				'Termos que o usuário pode digitar na busca da abertura de chamado para chegar a esta solicitação, separados por vírgula. Pense em como as pessoas falam: "luz, apagada, piscando".',
		},
		icone: {
			titulo: 'Ícone',
			texto: 'Aparece no cartão da categoria/subcategoria na abertura do chamado. Ajuda o usuário a achar a opção certa mais rápido.',
		},
		inativos: {
			titulo: 'Itens inativos',
			texto:
				'Desativar tira o item da abertura de chamado, mas não apaga nada: os chamados antigos continuam com a classificação que tinham. Você pode reativar quando quiser.',
		},
		ordem: {
			titulo: 'Ordem',
			texto: 'Use as setas para definir a ordem em que os itens aparecem para o usuário. Deixe os mais pedidos primeiro.',
		},
	},
	salas: {
		pagina: {
			titulo: 'Salas',
			texto:
				'Salas do prédio, por andar. Na abertura do chamado o usuário escolhe o andar e depois a sala, numa lista — assim o local fica padronizado e dá para saber onde os problemas se repetem.',
		},
		lote: {
			titulo: 'Cadastrar várias de uma vez',
			texto: 'Escolha um andar cadastrado e digite os nomes das salas separados por vírgula ou um por linha (ex.: "801, 802, Copa, Sala de reunião"). As que já existirem são ignoradas. Os nomes entram no padrão: em maiúsculas e com número e letra juntos ("801-a" vira "801A").',
		},
		padronizar: {
			titulo: 'Padronizar salas',
			texto: 'Propostas para deixar as salas no padrão: nome em maiúsculas com número e letra juntos ("201-A" → "201A"), sala no andar que o número indica ("171A" → 17º andar, se ele estiver cadastrado) e salas repetidas unidas numa só. Quando digitaram mais de uma sala no mesmo nome ("83B e 84"), a proposta separa as salas e liga os chamados a cada uma. Confira, ajuste o andar ou o nome se precisar e aplique. Os chamados acompanham a sala, e o que havia antes fica na auditoria.',
		},
		sugestoes: {
			titulo: 'Sugestões dos chamados antigos',
			texto:
				'Locais digitados à mão nos chamados antigos e que ainda não estão cadastrados, com quantos chamados citam cada um. Ao cadastrar uma sugestão, os chamados antigos desse andar/sala passam a apontar para a sala cadastrada (o texto original é mantido).',
		},
		inativa: {
			titulo: 'Sala inativa',
			texto: 'Não aparece mais na abertura de chamado. Os chamados antigos continuam ligados a ela.',
		},
		andares: {
			titulo: 'Andares',
			texto: 'Toda sala fica num andar cadastrado. Cadastre o andar antes das salas dele (0 = térreo, negativos = subsolos). Um andar desativado some da abertura de chamado junto com as salas dele; nada é apagado.',
		},
	},
	chamado: {
		conversa: {
			titulo: 'Conversa do chamado',
			texto:
				'Canal direto entre quem abriu o chamado e a equipe técnica: tire dúvidas, combine horário de atendimento ou mande uma foto nova. Cada mensagem gera um aviso por e-mail para o outro lado.',
		},
		notaInterna: {
			titulo: 'Nota interna',
			texto: 'Visível só para técnicos e administradores — o solicitante não vê nem recebe aviso. Use para registros da equipe (ex.: "aguardando peça do almoxarifado").',
		},
		anexos: {
			titulo: 'Anexos',
			texto:
				'Fotos e PDFs do chamado. As fotos são reduzidas e convertidas automaticamente (ficam leves sem perder o que importa) e os dados de localização do celular são removidos. No celular, o botão "Tirar foto" abre direto a câmera.',
		},
		classificacao: {
			titulo: 'Classificação',
			texto:
				'Categoria › subcategoria › serviço escolhidos na abertura. "Aguardando classificação" quer dizer que o solicitante não encontrou o serviço na lista — a equipe classifica na triagem.',
		},
	},
	reclassificacao: {
		pagina: {
			titulo: 'Reclassificação',
			texto:
				'Fila dos chamados que ainda não têm a classificação completa no catálogo novo: os antigos (que só tinham o "tipo") e os abertos com "Não encontrei". O tipo antigo não é alterado — continua valendo para os relatórios históricos.',
		},
		sugestoes: {
			titulo: 'Sugestões',
			texto:
				'Calculadas a partir da descrição e do que o técnico registrou, comparando com as palavras-chave do catálogo. São só um atalho: confira antes de aplicar. Para melhorar as sugestões, acrescente palavras-chave aos serviços no Catálogo.',
		},
		lote: {
			titulo: 'Em lote',
			texto: 'Marque vários chamados (ex.: busque "lâmpada") e aplique a mesma classificação a todos de uma vez. Até 200 por vez.',
		},
		foraCatalogo: {
			titulo: 'Fora do catálogo',
			texto:
				'Para chamados de serviços que não existem mais ou nunca vão existir no catálogo (ex.: Telefonia). Saem da fila sem receber uma classificação inventada e podem voltar para a fila depois.',
		},
		atalhos: {
			titulo: 'Atalhos de teclado',
			texto: '1, 2 ou 3 aplicam a sugestão correspondente; J/K vão para o próximo/anterior; F marca como fora do catálogo. (Fora dos campos de texto.)',
		},
	},
	novo: {
		busca: {
			titulo: 'Busca',
			texto: 'Digite o que você precisa com suas palavras (ex.: "lâmpada queimada", "cadeira") e escolha o serviço na lista — você pula direto para a escolha do andar.',
		},
		naoEncontrei: {
			titulo: 'Não encontrei',
			texto: 'Se nenhuma opção descreve o que você precisa, siga assim mesmo: descreva o problema na etapa de detalhes e a equipe classifica o chamado.',
		},
		andar: {
			titulo: 'Andar',
			texto: 'O andar onde o problema está, que pode não ser o seu. O técnico vai direto para lá, então confira com atenção. O selo "seu último chamado" só lembra onde foi o anterior.',
		},
		sala: {
			titulo: 'Sala',
			texto: 'Aparecem só as salas do andar escolhido. Se o serviço for em mais de uma sala do mesmo andar, marque todas e clique em "Continuar". Se a sala não estiver na lista, confira se o andar está certo (botão "Trocar andar").',
		},
		anexos: {
			titulo: 'Fotos e documentos',
			texto: 'Uma foto do problema ajuda o técnico a já ir com o material certo. No celular, use "Tirar foto" para abrir a câmera. Opcional; até 5 arquivos.',
		},
	},
	chamados: {
		lista: {
			titulo: 'Chamados',
			texto: 'Os chamados que você pode ver: os seus e os da sua unidade (a equipe técnica vê todos). Clique numa linha para abrir. As abas filtram pela situação; a busca procura pelo número ou por um trecho da descrição. Dá para filtrar também por período de abertura e, em "Mais filtros", por andar e sala (acha também os chamados com várias salas). A equipe filtra ainda por técnico ("Sem técnico" = na fila sem ninguém atuando), prioridade e situação: parados há mais de 30 dias, suspensos, aguardando avaliação há mais de 7 dias e sem classificação. Os filtros ficam no endereço da página: dá para salvar ou mandar o link.',
		},
		atendimento: {
			titulo: 'Atendimento',
			texto: 'O trabalho do técnico: o que foi feito, os materiais usados e as pausas (quando falta material ou depende de terceiros). Ao finalizar, o solicitante avalia se o problema foi resolvido. Se o técnico não puder finalizar, um administrador pode finalizar em nome dele (o histórico registra quem foi).',
		},
		avaliacao: {
			titulo: 'Avaliação',
			texto: 'Diga se o problema foi resolvido. Se não foi, o chamado volta para a equipe com o seu comentário.',
		},
		historico: {
			titulo: 'Histórico',
			texto: 'Tudo o que aconteceu com o chamado, do mais recente ao mais antigo.',
		},
	},
	tipos: {
		pagina: {
			titulo: 'Tipos de chamado (legado)',
			texto: 'A classificação usada antes do catálogo de serviços. Os chamados antigos continuam com o tipo deles, para os relatórios. Chamados novos são classificados pelo catálogo; desative aqui os tipos que não devem mais aparecer.',
		},
	},
	unidades: {
		pagina: {
			titulo: 'Unidades',
			texto: 'As unidades da secretaria que abrem chamados. Desativar tira a unidade das listas de escolha, sem mexer nos chamados e usuários já ligados a ela. Clique nos números para ver os chamados ou usuários da unidade.',
		},
	},
	relatorios: {
		pagina: {
			titulo: 'Relatórios',
			texto: 'Lista dos chamados abertos no período, com resumos por categoria, tipo antigo e situação. "Baixar planilha" gera um Excel com as colunas que você escolher; "Imprimir" abre uma versão para imprimir ou salvar em PDF. Para acompanhar o atendimento, veja o Painel de Indicadores.',
		},
	},
	usuarios: {
		pagina: {
			titulo: 'Usuários',
			texto: 'Quem pode entrar no sistema. Para cadastrar, basta o login de rede: nome, e-mail e unidade vêm da rede e do SGU. Desativar impede o acesso, mas mantém os chamados da pessoa.',
		},
		perfil: {
			titulo: 'Perfil',
			texto: 'Usuário abre e acompanha chamados. Técnico atende. Administrador também atribui chamados e cuida dos cadastros; marque "também atua como técnico" se ele for a campo.',
		},
	},
	painel: {
		pagina: {
			titulo: 'Painel de indicadores',
			texto:
				'Mostra como o atendimento tem funcionado. "Situação agora" é uma foto do momento; o resto vale para o período escolhido. Os filtros no topo valem para a página inteira. Os tempos são em dias corridos, no horário de Brasília.',
		},
		naFila: {
			titulo: 'Na fila',
			texto: 'Chamados com status Aberto ou Em andamento. Os que aguardam avaliação ficam de fora: o trabalho já foi feito e falta só o solicitante avaliar.',
		},
		reprimida: {
			titulo: 'Demanda reprimida',
			texto: 'Chamados na fila abertos há mais de 30 dias. É o primeiro lugar para olhar quando a fila cresce.',
		},
		aguardando: {
			titulo: 'Aguardando avaliação',
			texto: 'Serviço concluído pelo técnico, esperando o solicitante aprovar ou rejeitar. O tempo é a mediana de quanto eles já esperam.',
		},
		primeiroAtendimento: {
			titulo: 'Até o 1º atendimento',
			texto: 'Da abertura até um técnico assumir o chamado (início do primeiro serviço), para os chamados abertos no período. Mostra a mediana: metade foi atendida em até esse tempo.',
		},
		resolucao: {
			titulo: 'Tempo de resolução',
			texto: 'Da abertura até o fim do último serviço, para os chamados resolvidos no período. A mediana não é distorcida por poucos chamados muito demorados; a média e o tempo em que 90% foram resolvidos aparecem embaixo.',
		},
		aprovacao: {
			titulo: 'Aprovação na avaliação',
			texto: 'Dos serviços avaliados no período, quantos o solicitante aprovou. Os rejeitados voltam para a equipe e indicam retrabalho.',
		},
		fluxo: {
			titulo: 'Entrada × resolução',
			texto: 'Quantos chamados entraram e quantos foram resolvidos em cada intervalo. Embaixo, o tamanho da fila ao fim de cada intervalo: se entra mais do que sai, a fila cresce.',
		},
		idade: {
			titulo: 'Idade da fila',
			texto: 'Há quanto tempo estão abertos os chamados que ainda estão na fila.',
		},
		pedidos: {
			titulo: 'O que mais se pede',
			texto: 'Os pedidos mais frequentes entre os chamados abertos no período, no nível mais detalhado que cada chamado tem. A porcentagem acumulada mostra quantos pedidos concentram a maior parte do volume (Pareto). Chamados antigos aparecem pelo tipo até serem reclassificados.',
		},
		grupos: {
			titulo: 'Por categoria e frente',
			texto: 'Volume e tempo de resolução de cada categoria ou frente de atendimento. Os chamados antigos não têm frente registrada.',
		},
		calor: {
			titulo: 'Quando os chamados chegam',
			texto: 'Aberturas por dia da semana e hora, no período. Ajuda a planejar a escala da equipe.',
		},
		reincidencia: {
			titulo: 'Reincidência',
			texto: 'O mesmo pedido aberto de novo na mesma sala em até 30 dias (um chamado em várias salas vale para cada uma). Pode indicar um conserto que não resolveu. Chamados só com o tipo antigo ficam de fora, porque o tipo é amplo demais. Quando a comparação é pela categoria (chamados ainda sem serviço definido), o aviso aparece ao lado e o caso pode ser só coincidência.',
		},
		locais: {
			titulo: 'Locais que mais demandam',
			texto: 'Unidades e salas com mais chamados abertos no período. Um chamado em mais de uma sala conta em cada uma delas.',
		},
		tecnicos: {
			titulo: 'Carga por técnico',
			texto: 'Serviços em andamento e suspensos agora; concluídos, tempo de execução (mediana do início ao fim do serviço) e avaliações no período. Serviço registrado só depois de feito aparece com tempo de execução quase zero.',
		},
		materiais: {
			titulo: 'Materiais mais usados',
			texto: 'Materiais registrados nos serviços concluídos no período. Nomes escritos de jeitos diferentes ("LÂMPADA", "lampadas") são somados juntos.',
		},
		suspensao: {
			titulo: 'Tempo em suspensão',
			texto: 'Quanto do tempo de execução dos serviços concluídos no período ficou suspenso, esperando material, terceiros ou outra área.',
		},
		catalogo: {
			titulo: 'Qualidade do catálogo',
			texto: 'Como os chamados do período foram classificados. Muitos "Não encontrei" indicam que falta algo no catálogo. Os pendentes de classificação contam todos os chamados, de qualquer data.',
		},
	},
} satisfies Record<string, Record<string, TextoAjuda>>;
