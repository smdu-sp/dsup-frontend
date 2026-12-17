/**
 * Preferências da lista de chamados guardadas em cookie funcional (só com
 * consentimento; ver lib/privacidade/cookies.ts). Ficam fora dos componentes
 * 'use client' porque a página (servidor) também lê os nomes.
 */
export type VisaoLista = 'detalhada' | 'simples';
export const COOKIE_VISAO = 'chamados_visao';
export const COOKIE_RESUMO = 'chamados_resumo';
export const UM_ANO_SEGUNDOS = 60 * 60 * 24 * 365;
