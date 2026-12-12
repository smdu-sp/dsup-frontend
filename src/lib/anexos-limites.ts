// Limites de anexo compartilhados entre o navegador (validação antecipada)
// e o servidor (validação que vale).
export const LIMITE_ANEXO_BYTES = 10 * 1024 * 1024;
export const LIMITE_ANEXOS_POR_ENVIO = 5;
export const LIMITE_ANEXOS_POR_CHAMADO = 30;
export const TIPOS_ACEITOS = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/tiff,application/pdf';

export function formataTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
