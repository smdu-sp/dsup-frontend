import Main from '@/components/main';
import { exigeUsuarioShell } from '@/shared/lib/sessaoShell';

/** Telas de manutenção do sistema: só DEV (com "Ver como" ligado, vale o perfil simulado). */
export default async function RotasDev({ children }: { children: React.ReactNode }) {
	const usuario = await exigeUsuarioShell(['DEV']);
	return <Main usuario={usuario}>{children}</Main>;
}
