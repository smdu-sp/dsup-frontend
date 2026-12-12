/** Nome do andar para exibição: 0 = Térreo, negativos = subsolos. */
export function rotuloAndar(andar: number): string {
	if (andar === 0) return 'Térreo';
	if (andar < 0) return `${Math.abs(andar)}º subsolo`;
	return `${andar}º andar`;
}
