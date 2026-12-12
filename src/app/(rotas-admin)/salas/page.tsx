import { DoorOpen } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { listar, sugestoesLegado } from '@/shared/services/sala.services';
import { GerenciadorSalas } from './_components/gerenciador-salas';

export const metadata = { title: 'Salas | DSUP Chamados' };

export default async function SalasPage() {
	const [salas, sugestoes] = await Promise.all([listar(), sugestoesLegado()]);
	return (
		<PageShell>
			<PageHeader icon={DoorOpen} title='Salas' badge={<Ajuda {...AJUDA.salas.pagina} />} />
			<GerenciadorSalas salas={salas} sugestoes={sugestoes} />
		</PageShell>
	);
}
