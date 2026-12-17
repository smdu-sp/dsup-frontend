/**
 * Roda uma vez quando o servidor Next sobe e agenda as rotinas diárias
 * (src/shared/lib/rotinas.ts). Cada rotina tem uma variável no .env para
 * ligar/desligar (ex.: ENCERRAMENTO_AUTOMATICO=on|off); sem ela, fica ligada
 * no servidor e desligada em ENVIRONMENT=local, para não mexer na cópia do
 * banco de produção. O DEV pode rodar qualquer rotina à mão em /rotinas.
 */
export async function register() {
    if (process.env.NEXT_RUNTIME !== 'nodejs') return;
    const { agendarRotinas } = await import('./shared/lib/rotinas');
    agendarRotinas();
}
