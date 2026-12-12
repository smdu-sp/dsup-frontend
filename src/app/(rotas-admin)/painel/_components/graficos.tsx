'use client';

import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import type { IPainel } from '@/lib/painel/indicadores';
import { fmtNum } from './pecas';

const configFluxo = {
	entraram: { label: 'Entraram', color: 'var(--viz-1)' },
	resolvidos: { label: 'Resolvidos', color: 'var(--viz-2)' },
} satisfies ChartConfig;
const configFila = { fila: { label: 'Na fila', color: 'var(--viz-1)' } } satisfies ChartConfig;
const configIdade = { total: { label: 'Chamados', color: 'var(--viz-1)' } } satisfies ChartConfig;

const eixoX = { tickLine: false, axisLine: false, tickMargin: 8, minTickGap: 12 } as const;
const eixoY = { tickLine: false, axisLine: false, width: 32, allowDecimals: false } as const;

/**
 * Entrada × resolução (barras agrupadas) e, num gráfico separado, a fila ao
 * fim de cada intervalo — escalas diferentes não dividem o mesmo eixo.
 */
export function GraficoFluxo({ fluxo }: { fluxo: IPainel['fluxo'] }) {
	const intervalo = fluxo.granularidade === 'semana' ? 'semana' : 'mês';
	return (
		<div className='space-y-4'>
			<ChartContainer config={configFluxo} className='aspect-auto h-60 w-full'>
				<BarChart data={fluxo.pontos} barGap={2} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
					<CartesianGrid vertical={false} />
					<XAxis dataKey='rotulo' {...eixoX} />
					<YAxis {...eixoY} />
					<ChartTooltip cursor={{ fillOpacity: 0.5 }} content={<ChartTooltipContent labelFormatter={(r) => `${fluxo.granularidade === 'semana' ? 'Semana de ' : ''}${r}`} />} />
					<ChartLegend content={<ChartLegendContent />} />
					<Bar dataKey='entraram' fill='var(--color-entraram)' radius={[4, 4, 0, 0]} maxBarSize={18} />
					<Bar dataKey='resolvidos' fill='var(--color-resolvidos)' radius={[4, 4, 0, 0]} maxBarSize={18} />
				</BarChart>
			</ChartContainer>
			<div>
				<p className='mb-1 text-xs text-muted-foreground'>Na fila ao fim de cada {intervalo}</p>
				<ChartContainer config={configFila} className='aspect-auto h-32 w-full'>
					<LineChart data={fluxo.pontos} margin={{ top: 14, right: 12, left: 0, bottom: 0 }}>
						<CartesianGrid vertical={false} />
						<XAxis dataKey='rotulo' {...eixoX} />
						<YAxis {...eixoY} />
						<ChartTooltip content={<ChartTooltipContent indicator='line' />} />
						<Line dataKey='fila' stroke='var(--color-fila)' strokeWidth={2} dot={false} activeDot={{ r: 4 }} type='monotone'>
							<LabelList
								dataKey='fila'
								content={({ x, y, value, index }) =>
									// Só o último ponto leva rótulo: o tamanho atual da fila.
									index === fluxo.pontos.length - 1 ? (
										<text x={Number(x)} y={Number(y) - 8} textAnchor='end' className='fill-foreground text-[11px] font-medium'>
											{fmtNum(Number(value))}
										</text>
									) : null
								}
							/>
						</Line>
					</LineChart>
				</ChartContainer>
			</div>
		</div>
	);
}

export function GraficoIdade({ idade }: { idade: IPainel['idadeFila'] }) {
	return (
		<ChartContainer config={configIdade} className='aspect-auto h-60 w-full'>
			<BarChart data={idade} margin={{ top: 20, right: 4, left: 0, bottom: 0 }}>
				<CartesianGrid vertical={false} />
				<XAxis dataKey='faixa' {...eixoX} minTickGap={0} interval={0} tick={{ fontSize: 11 }} />
				<YAxis {...eixoY} />
				<ChartTooltip cursor={{ fillOpacity: 0.5 }} content={<ChartTooltipContent hideIndicator />} />
				<Bar dataKey='total' fill='var(--color-total)' radius={[4, 4, 0, 0]} maxBarSize={40}>
					<LabelList dataKey='total' position='top' className='fill-foreground' fontSize={12} />
				</Bar>
			</BarChart>
		</ChartContainer>
	);
}

export const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** Dia da semana × hora. Um só azul: mais escuro (claro, no tema escuro) = mais chamados. */
export function MapaCalor({ calor }: { calor: IPainel['calor'] }) {
	// Madrugada quase sempre vazia: mostra 6h–21h, e as outras horas só se tiverem chamados.
	const horas = Array.from({ length: 24 }, (_, h) => h).filter((h) => (h >= 6 && h <= 21) || calor.celulas.some((d) => d[h] > 0));
	const cor = (n: number) =>
		n === 0 ? undefined : `color-mix(in oklab, var(--viz-seq-hi) ${Math.round(15 + (n / calor.maximo) * 85)}%, var(--viz-seq-lo))`;
	return (
		<div className='overflow-x-auto'>
			<div className='inline-grid min-w-full gap-0.5' style={{ gridTemplateColumns: `2.25rem repeat(${horas.length}, minmax(1.1rem, 1fr))` }}>
				<span />
				{horas.map((h) => (
					<span key={h} className='text-center text-[10px] text-muted-foreground tabular-nums'>{h % 3 === 0 ? `${h}h` : ''}</span>
				))}
				{calor.celulas.map((linha, d) => (
					<div key={d} className='contents'>
						<span className='self-center text-xs text-muted-foreground'>{DIAS_SEMANA[d]}</span>
						{horas.map((h) => (
							<span
								key={h}
								title={`${DIAS_SEMANA[d]}, ${h}h: ${fmtNum(linha[h])} chamado${linha[h] === 1 ? '' : 's'}`}
								className='h-6 rounded-sm bg-muted/60'
								style={{ backgroundColor: cor(linha[h]) }}
							/>
						))}
					</div>
				))}
			</div>
			<div className='mt-3 flex items-center gap-2 text-xs text-muted-foreground'>
				<span>0</span>
				<span className='h-2 w-28 rounded-full' style={{ background: 'linear-gradient(to right, var(--viz-seq-lo), var(--viz-seq-hi))' }} />
				<span className='tabular-nums'>{fmtNum(calor.maximo)} chamados</span>
			</div>
		</div>
	);
}
