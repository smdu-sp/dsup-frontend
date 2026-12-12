import { useSyncExternalStore } from 'react';
import { assinarConsentimento, lerConsentimento, type Consentimento } from '@/lib/privacidade/consentimento';

const noServidor = () => undefined;

/**
 * Escolha atual de cookies. `undefined` no SSR/hidratação (ainda não sabemos),
 * `null` quando o usuário ainda não escolheu, ou o consentimento salvo.
 */
export function useConsentimento(): Consentimento | null | undefined {
	return useSyncExternalStore(assinarConsentimento, lerConsentimento, noServidor);
}
