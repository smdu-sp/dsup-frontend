import type { Resultado } from '@/shared/lib/resultado';

/** Devolve o dado de um Resultado de sucesso; falha o teste com a mensagem do servidor se não for. */
export function dados<T>(r: Resultado<T>): T {
	if (!r.ok) throw new Error(`esperava sucesso, veio erro: ${r.error}`);
	return r.data;
}

/** Devolve a mensagem de um Resultado de erro; falha o teste se a operação deu certo. */
export function erro(r: Resultado<unknown>): string {
	if (r.ok) throw new Error('esperava erro, mas a operação deu certo');
	return r.error;
}
