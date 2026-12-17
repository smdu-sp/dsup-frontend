/**
 * Roda uma vez quando o servidor Next sobe. Aqui ficam as rotinas agendadas:
 * - encerramento automático dos chamados sem avaliação (todo dia, 03:00).
 *
 * Desligar: ENCERRAMENTO_AUTOMATICO=off no .env. Em ENVIRONMENT=local fica
 * desligado, para não mexer na cópia do banco de produção; ligue com
 * ENCERRAMENTO_AUTOMATICO=on.
 */
export async function register() {
    if (process.env.NEXT_RUNTIME !== 'nodejs') return;
    const opcao = process.env.ENCERRAMENTO_AUTOMATICO;
    const ligado = opcao ? opcao === 'on' : process.env.ENVIRONMENT !== 'local';
    if (!ligado) return;
    const { agendarEncerramentoAutomatico } = await import('./shared/lib/encerramento-automatico');
    agendarEncerramentoAutomatico();
}
