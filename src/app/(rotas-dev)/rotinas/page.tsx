import { CalendarClock } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { listar } from '@/shared/services/rotina.services';
import { ListaRotinas } from './_components/lista-rotinas';

export const metadata = { title: 'Rotinas | DSUP Chamados' };

export default async function RotinasPage() {
	const r = await listar();
	return (
		<PageShell>
			<PageHeader icon={CalendarClock} title='Rotinas automáticas' />
			{r.ok ? <ListaRotinas rotinas={r.data} /> : <p className='text-sm text-destructive'>{r.error}</p>}
		</PageShell>
	);
}
