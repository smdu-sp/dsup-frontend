import Main from '@/components/main';
import { exigeUsuarioShell } from '@/shared/lib/sessaoShell';

export default async function RotasAuth({ children }: { children: React.ReactNode }) {
	const usuario = await exigeUsuarioShell();
	return <Main usuario={usuario}>{children}</Main>;
}
