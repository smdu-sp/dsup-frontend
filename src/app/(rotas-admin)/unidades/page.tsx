import { Building2 } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { prisma } from '@/shared/lib/prisma';
import { GerenciadorUnidades } from './_components/gerenciador-unidades';

export const metadata = { title: 'Unidades | DSUP Chamados' };

export default async function UnidadesPage() {
	const unidades = await prisma.unidade.findMany({
		orderBy: { sigla: 'asc' },
		include: { _count: { select: { ordens: true, usuarios: true } } },
	});
	return (
		<PageShell>
			<PageHeader icon={Building2} title='Unidades' badge={<Ajuda {...AJUDA.unidades.pagina} />} />
			<GerenciadorUnidades
				unidades={unidades.map(({ _count, ...u }) => ({ ...u, chamados: _count.ordens, usuarios: _count.usuarios }))}
			/>
		</PageShell>
	);
}
