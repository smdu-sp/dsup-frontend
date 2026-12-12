import Main from '@/components/main';
import { exigeUsuarioShell } from '@/shared/lib/sessaoShell';

export default async function RotasTecnico({ children }: { children: React.ReactNode }) {
	// Página inicial do técnico: USR vai direto para a lista de chamados.
	const usuario = await exigeUsuarioShell(['ADM', 'TEC']);
	return <Main usuario={usuario}>{children}</Main>;
}
