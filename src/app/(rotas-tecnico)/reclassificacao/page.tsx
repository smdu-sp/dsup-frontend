import { ListChecks } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { ComoFunciona } from '@/components/como-funciona';
import { GUIAS } from '@/lib/guias';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { prisma } from '@/shared/lib/prisma';
import { listarArvore } from '@/shared/services/catalogo.services';
import { resumoFila } from '@/shared/services/reclassificacao.services';
import { FilaReclassificacao } from './_components/fila-reclassificacao';

export const metadata = { title: 'Reclassificação | DSUP Chamados' };

export default async function ReclassificacaoPage({ searchParams }: { searchParams: Promise<{ busca?: string }> }) {
	const { busca = '' } = await searchParams;
	const [arvore, tipos, resumo, primeiro] = await Promise.all([
		listarArvore(false),
		prisma.tipoChamado.findMany({ orderBy: { nome: 'asc' }, select: { id: true, nome: true } }),
		resumoFila(),
		prisma.ordem.findFirst({ orderBy: { data_solicitacao: 'asc' }, select: { data_solicitacao: true } }),
	]);
	const anoAtual = new Date().getFullYear();
	const anos: number[] = [];
	for (let a = anoAtual; a >= (primeiro?.data_solicitacao.getFullYear() ?? anoAtual); a--) anos.push(a);

	return (
		<PageShell max='wide'>
			<PageHeader icon={ListChecks} title='Reclassificação' badge={<Ajuda {...AJUDA.reclassificacao.pagina} />} actions={<ComoFunciona guia={GUIAS.reclassificacao} />} />
			<FilaReclassificacao
				arvore={arvore}
				tipos={tipos}
				anos={anos}
				resumoInicial={resumo.ok ? resumo.data : null}
				buscaInicial={busca.slice(0, 100)}
			/>
		</PageShell>
	);
}
