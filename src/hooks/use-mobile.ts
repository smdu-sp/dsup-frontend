import { useSyncExternalStore } from 'react';

const MOBILE_BREAKPOINT = 768;
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

function assinar(aoMudar: () => void) {
	const mql = window.matchMedia(QUERY);
	mql.addEventListener('change', aoMudar);
	return () => mql.removeEventListener('change', aoMudar);
}

export function useIsMobile(): boolean {
	return useSyncExternalStore(
		assinar,
		() => window.matchMedia(QUERY).matches,
		() => false,
	);
}
