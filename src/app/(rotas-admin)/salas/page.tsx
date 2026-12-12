import { DoorOpen } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { listar, listarAndares, sugestoesLegado } from '@/shared/services/sala.services';
import { GerenciadorSalas } from './_components/gerenciador-salas';

export const metadata = { title: 'Salas | DSUP Chamados' };

export default async function SalasPage() {
	const [andares, salas, sugestoes] = await Promise.all([listarAndares(), listar(), sugestoesLegado()]);
	return (
		<PageShell>
			<PageHeader icon={DoorOpen} title='Salas' badge={<Ajuda {...AJUDA.salas.pagina} />} />
			<GerenciadorSalas andares={andares} salas={salas} sugestoes={sugestoes} />
		</PageShell>
	);
}
