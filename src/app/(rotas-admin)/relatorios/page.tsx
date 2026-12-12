import { FileSpreadsheet } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { prisma } from '@/shared/lib/prisma';
import { Relatorios } from './_components/relatorios';

export const metadata = { title: 'Relatórios | DSUP Chamados' };

export default async function RelatoriosPage() {
	const primeiro = await prisma.ordem.findFirst({ orderBy: { data_solicitacao: 'asc' }, select: { data_solicitacao: true } });
	const atual = new Date().getFullYear();
	const anos: number[] = [];
	for (let a = Math.max(2024, primeiro?.data_solicitacao.getFullYear() ?? atual); a <= atual; a++) anos.push(a);
	return (
		<PageShell max='wide'>
			<PageHeader icon={FileSpreadsheet} title='Relatórios' badge={<Ajuda {...AJUDA.relatorios.pagina} />} />
			<Relatorios anos={anos} />
		</PageShell>
	);
}
