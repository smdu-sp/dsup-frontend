'use server';

import { prisma } from '@/shared/lib/prisma';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { exigeOrdemVisivel } from '@/shared/lib/acessoOrdem';
import { auditar } from '@/shared/lib/historico';
import {
	apagarArquivos, gravarArquivo, LIMITE_ANEXOS_POR_CHAMADO, nomeArmazenado, processarArquivo,
} from '@/shared/lib/anexos';
import { ErroDeNegocio, falha, sucesso, type Resultado } from '@/shared/lib/resultado';
import type { IAnexoResumo } from './mensagem.services';

// Um arquivo por chamada (o corpo de Server Action tem limite de tamanho e
// assim cada envio mostra seu próprio progresso/erro na tela).

const JANELA_ANEXAR_MENSAGEM_MS = 15 * 60 * 1000;

export async function enviarAnexo(formulario: FormData): Promise<Resultado<IAnexoResumo>> {
	try {
		const ordem_id = String(formulario.get('ordem_id') ?? '');
		const mensagem_id = formulario.get('mensagem_id') ? String(formulario.get('mensagem_id')) : null;
		const arquivo = formulario.get('arquivo');
		if (!(arquivo instanceof File)) throw new ErroDeNegocio('Selecione um arquivo.');

		const { usuario, ordem } = await exigeOrdemVisivel(await getUsuarioAtual(), ordem_id);
		if (ordem.status === 4) throw new ErroDeNegocio('Este chamado já foi concluído e não recebe novos anexos.');
		const total = await prisma.anexo.count({ where: { ordem_id: ordem.id } });
		if (total >= LIMITE_ANEXOS_POR_CHAMADO) {
			throw new ErroDeNegocio(`O chamado já tem o máximo de ${LIMITE_ANEXOS_POR_CHAMADO} anexos.`);
		}
		if (mensagem_id) {
			const mensagem = await prisma.mensagem.findUnique({ where: { id: mensagem_id } });
			if (!mensagem || mensagem.ordem_id !== ordem.id || mensagem.autor_id !== usuario.id
				|| Date.now() - mensagem.criadoEm.getTime() > JANELA_ANEXAR_MENSAGEM_MS) {
				throw new ErroDeNegocio('Não é possível anexar arquivos a esta mensagem.');
			}
		}

		const processado = await processarArquivo(Buffer.from(await arquivo.arrayBuffer()));
		const { caminho, miniatura } = await gravarArquivo(processado);
		try {
			const anexo = await prisma.anexo.create({
				data: {
					ordem_id: ordem.id,
					mensagem_id,
					nome_original: nomeArmazenado(arquivo.name, processado.extensao),
					caminho,
					miniatura,
					mime: processado.mime,
					tamanho: processado.conteudo.length,
					hash: processado.hash,
					enviado_por_id: usuario.id,
				},
			});
			return sucesso({
				id: anexo.id, nome_original: anexo.nome_original, mime: anexo.mime, tamanho: anexo.tamanho, temMiniatura: !!anexo.miniatura,
			});
		} catch (erro) {
			await apagarArquivos(caminho, miniatura);
			throw erro;
		}
	} catch (erro) {
		return falha(erro);
	}
}

/** Anexos do chamado em si (os das mensagens aparecem na conversa). */
export async function listarAnexos(ordem_id: string): Promise<Resultado<IAnexoResumo[]>> {
	try {
		await exigeOrdemVisivel(await getUsuarioAtual(), ordem_id);
		const anexos = await prisma.anexo.findMany({
			where: { ordem_id, mensagem_id: null },
			orderBy: { criadoEm: 'asc' },
			select: { id: true, nome_original: true, mime: true, tamanho: true, miniatura: true },
		});
		return sucesso(anexos.map((a) => ({
			id: a.id, nome_original: a.nome_original, mime: a.mime, tamanho: a.tamanho, temMiniatura: !!a.miniatura,
		})));
	} catch (erro) {
		return falha(erro);
	}
}

/** Quem enviou pode remover enquanto o chamado não foi concluído; ADM remove sempre. */
export async function removerAnexo(id: string): Promise<Resultado> {
	try {
		const usuario = await getUsuarioAtual();
		const anexo = await prisma.anexo.findUnique({ where: { id } });
		if (!anexo) throw new ErroDeNegocio('Anexo não encontrado.');
		const { ordem } = await exigeOrdemVisivel(usuario, anexo.ordem_id);
		const admin = usuario!.permissao === 'ADM' || usuario!.permissao === 'DEV';
		if (!admin && (anexo.enviado_por_id !== usuario!.id || ordem.status === 4)) {
			throw new ErroDeNegocio('Você não pode remover este anexo.');
		}
		await prisma.anexo.delete({ where: { id } });
		await apagarArquivos(anexo.caminho, anexo.miniatura);
		await auditar({
			entidade: 'anexo', entidade_id: anexo.id, acao: 'remover',
			valor_anterior: `${anexo.ordem_id}: ${anexo.nome_original}`, usuario_id: usuario!.id,
		});
		return sucesso(undefined);
	} catch (erro) {
		return falha(erro);
	}
}
