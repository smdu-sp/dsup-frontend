'use server';

import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { ehEquipe, exigeOrdemVisivel } from '@/shared/lib/acessoOrdem';
import { emailMensagemChamado, enviaEmail } from '@/shared/lib/mail';
import { ErroDeNegocio, falha, sucesso, type Resultado } from '@/shared/lib/resultado';

// Conversa do chamado: o solicitante e a equipe trocam mensagens dentro do
// próprio chamado (antes isso acontecia por telefone/e-mail, fora do sistema).
// Notas internas (`interna`) são só da equipe — o USR nunca as recebe.

const LIMITE_MENSAGEM = 5000;

export interface IAnexoResumo {
	id: string;
	nome_original: string;
	mime: string;
	tamanho: number;
	temMiniatura: boolean;
}

export interface IMensagem {
	id: string;
	texto: string;
	interna: boolean;
	criadoEm: Date;
	autor: { id: string; nome: string; equipe: boolean };
	anexos: IAnexoResumo[];
}

export interface IConversa {
	mensagens: IMensagem[];
	/** Chamado concluído não recebe novas mensagens. */
	podeEnviar: boolean;
	/** Pode escrever nota interna (só a equipe). */
	podeNotaInterna: boolean;
}

const selecionaAnexo = { id: true, nome_original: true, mime: true, tamanho: true, miniatura: true } as const;

type AnexoBanco = { id: string; nome_original: string; mime: string; tamanho: number; miniatura: string | null };
const resumoAnexo = (a: AnexoBanco): IAnexoResumo => ({
	id: a.id, nome_original: a.nome_original, mime: a.mime, tamanho: a.tamanho, temMiniatura: !!a.miniatura,
});

export async function listarConversa(ordem_id: string): Promise<Resultado<IConversa>> {
	try {
		const { usuario, ordem } = await exigeOrdemVisivel(await getUsuarioAtual(), ordem_id);
		const equipe = ehEquipe(usuario);
		const mensagens = await prisma.mensagem.findMany({
			where: { ordem_id, ...(!equipe && { interna: false }) },
			orderBy: { criadoEm: 'asc' },
			include: {
				autor: { select: { id: true, nome: true, permissao: true } },
				anexos: { select: selecionaAnexo, orderBy: { criadoEm: 'asc' } },
			},
		});
		return sucesso({
			mensagens: mensagens.map((m) => ({
				id: m.id,
				texto: m.texto,
				interna: m.interna,
				criadoEm: m.criadoEm,
				autor: { id: m.autor.id, nome: m.autor.nome, equipe: m.autor.permissao !== 'USR' },
				anexos: m.anexos.map(resumoAnexo),
			})),
			podeEnviar: ordem.status !== 4,
			podeNotaInterna: equipe,
		});
	} catch (erro) {
		return falha(erro);
	}
}

export async function enviarMensagem(dados: { ordem_id: string; texto: string; interna?: boolean }): Promise<Resultado<IMensagem>> {
	try {
		const { usuario, ordem } = await exigeOrdemVisivel(await getUsuarioAtual(), dados.ordem_id);
		const equipe = ehEquipe(usuario);
		const texto = (dados.texto ?? '').trim();
		if (!texto) throw new ErroDeNegocio('Escreva a mensagem.');
		if (texto.length > LIMITE_MENSAGEM) throw new ErroDeNegocio(`A mensagem pode ter no máximo ${LIMITE_MENSAGEM} caracteres.`);
		if (ordem.status === 4) throw new ErroDeNegocio('Este chamado já foi concluído e não recebe novas mensagens.');
		const interna = dados.interna === true;
		if (interna && !equipe) throw new ErroDeNegocio('Somente a equipe técnica pode escrever notas internas.');

		const criada = await prisma.mensagem.create({
			data: { ordem_id: ordem.id, autor_id: usuario.id, texto, interna },
		});

		await notificar({ ordem, autor: usuario, texto, interna });

		return sucesso({
			id: criada.id,
			texto: criada.texto,
			interna: criada.interna,
			criadoEm: criada.criadoEm,
			autor: { id: usuario.id, nome: usuario.nome, equipe },
			anexos: [],
		});
	} catch (erro) {
		return falha(erro);
	}
}

type OrdemVisivel = Awaited<ReturnType<typeof exigeOrdemVisivel>>['ordem'];

/**
 * Quem recebe o e-mail: mensagem da equipe → solicitante; mensagem do
 * solicitante (ou de outro usuário da unidade) → técnico(s) com serviço em
 * andamento. Nota interna → técnicos em andamento, exceto o autor. Ninguém
 * recebe aviso da própria mensagem.
 */
async function notificar({ ordem, autor, texto, interna }: {
	ordem: OrdemVisivel; autor: { id: string; nome: string; permissao: string }; texto: string; interna: boolean;
}) {
	const tecnicos = ordem.servicos.map((s) => s.tecnico).filter((t): t is NonNullable<typeof t> => !!t);
	const destinatarios = interna || autor.permissao === 'USR' ? tecnicos : [ordem.solicitante];
	const unicos = new Map(destinatarios.filter((d) => d.id !== autor.id && d.email).map((d) => [d.id, d]));
	const link = `${process.env.URL_BASE_FRONTEND}/chamados/detalhes/${ordem.id}`;
	for (const destino of unicos.values()) {
		const corpo = emailMensagemChamado(destino.nome.split(' ')[0], ordem.id, autor.nome, texto, link);
		await enviaEmail(`#${ordem.id} ${interna ? 'Nota interna' : 'Nova mensagem'} no chamado`, corpo, [destino.email]);
	}
}
