import Main from '@/components/main';
import { exigeUsuarioShell } from '@/shared/lib/sessaoShell';

export default async function RotasAdmin({ children }: { children: React.ReactNode }) {
	const usuario = await exigeUsuarioShell(['ADM']);
	return <Main usuario={usuario}>{children}</Main>;
}
