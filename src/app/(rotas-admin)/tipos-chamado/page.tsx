import { Tags } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { prisma } from '@/shared/lib/prisma';
import { GerenciadorTipos } from './_components/gerenciador-tipos';

export const metadata = { title: 'Tipos (legado) | DSUP Chamados' };

export default async function TiposChamadoPage() {
	const [tipos, contagem] = await Promise.all([
		prisma.tipoChamado.findMany({ orderBy: { nome: 'asc' } }),
		prisma.ordem.groupBy({ by: ['tipo_id'], _count: { _all: true } }),
	]);
	const porTipo = new Map(contagem.map((c) => [c.tipo_id, c._count._all]));
	return (
		<PageShell max='narrow'>
			<PageHeader icon={Tags} title='Tipos de chamado (legado)' badge={<Ajuda {...AJUDA.tipos.pagina} />} />
			<GerenciadorTipos tipos={tipos.map((t) => ({ ...t, chamados: porTipo.get(t.id) ?? 0 }))} />
		</PageShell>
	);
}
