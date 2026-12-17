import Link from 'next/link';
import { ArrowLeft, WandSparkles } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { Button } from '@/components/ui/button';
import { AJUDA } from '@/lib/ajuda';
import { listarAndares, propostaPadronizacao } from '@/shared/services/sala.services';
import { Padronizacao } from './_components/padronizacao';

export const metadata = { title: 'Padronizar salas | DSUP Chamados' };

export default async function PadronizarSalasPage() {
	const [propostas, andares] = await Promise.all([propostaPadronizacao(), listarAndares()]);
	return (
		<PageShell>
			<PageHeader
				icon={WandSparkles}
				title='Padronizar salas'
				badge={<Ajuda {...AJUDA.salas.padronizar} />}
				actions={
					<Button asChild variant='outline'>
						<Link href='/salas'>
							<ArrowLeft /> Voltar para salas
						</Link>
					</Button>
				}
			/>
			<Padronizacao propostas={propostas} andares={andares.filter((a) => a.status).map((a) => a.numero)} />
		</PageShell>
	);
}
