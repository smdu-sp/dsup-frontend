import { ChartNoAxesCombined } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { prisma } from '@/shared/lib/prisma';
import { carregarPainel, type FiltroPainel } from '@/shared/services/painel.services';
import { Painel } from './_components/painel';

export const metadata = { title: 'Painel | DSUP Chamados' };

type Params = { periodo?: string; categoria?: string; unidade?: string };

export default async function PainelPage({ searchParams }: { searchParams: Promise<Params> }) {
	const sp = await searchParams;
	const filtros: FiltroPainel = {
		periodo: sp.periodo ?? '12m',
		categoria_id: sp.categoria ?? '',
		unidade_id: sp.unidade ?? '',
	};
	const [dados, categorias, unidades, primeiro] = await Promise.all([
		carregarPainel(filtros),
		prisma.categoria.findMany({ orderBy: [{ ordem: 'asc' }, { nome: 'asc' }], select: { id: true, nome: true } }),
		prisma.unidade.findMany({ where: { ordens: { some: {} } }, orderBy: { sigla: 'asc' }, select: { id: true, sigla: true, nome: true } }),
		prisma.ordem.findFirst({ orderBy: { data_solicitacao: 'asc' }, select: { data_solicitacao: true } }),
	]);
	const anoAtual = new Date().getFullYear();
	const anos: number[] = [];
	for (let a = anoAtual; a >= (primeiro?.data_solicitacao.getFullYear() ?? anoAtual); a--) anos.push(a);

	return (
		<PageShell max='wide'>
			<PageHeader icon={ChartNoAxesCombined} title='Painel de indicadores' badge={<Ajuda {...AJUDA.painel.pagina} />} />
			{dados.ok ? (
				<Painel dados={dados.data} opcoes={{ anos, categorias, unidades }} filtros={filtros} />
			) : (
				<p className='text-sm text-destructive'>{dados.error}</p>
			)}
		</PageShell>
	);
}
