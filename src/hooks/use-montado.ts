import { useSyncExternalStore } from 'react';

const semAssinatura = () => () => {};

/**
 * `false` no SSR e na hidratação, `true` depois — sem o `useEffect(() => setMontado(true))`
 * que o React Compiler acusa (set-state-in-effect). Use para trechos que dependem do
 * navegador (tema resolvido, localStorage) e causariam mismatch de hidratação.
 */
export function useMontado(): boolean {
	return useSyncExternalStore(
		semAssinatura,
		() => true,
		() => false,
	);
}
