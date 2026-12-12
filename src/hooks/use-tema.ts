import { useTheme } from 'next-themes';
import { useMontado } from './use-montado';

/** Tema efetivo ('light' | 'dark'), ou `undefined` até montar no cliente. */
export function useTemaResolvido(): 'light' | 'dark' | undefined {
	const { resolvedTheme } = useTheme();
	const montado = useMontado();
	if (!montado) return undefined;
	return resolvedTheme === 'dark' ? 'dark' : 'light';
}
