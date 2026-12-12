'use client';

import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { abrirPreferenciasCookies } from '@/lib/privacidade/consentimento';

/** Reabre o painel de preferências de cookies (para usar em páginas e rodapés). */
export function BotaoPreferenciasCookies({
	children = 'Alterar preferências de cookies',
	...props
}: ComponentProps<typeof Button>) {
	return (
		<Button type='button' onClick={abrirPreferenciasCookies} {...props}>
			{children}
		</Button>
	);
}
