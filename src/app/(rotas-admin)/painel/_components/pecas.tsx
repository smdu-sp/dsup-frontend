'use client';

import { useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChartColumn, Table2 } from 'lucide-react';
import { Ajuda } from '@/components/ajuda';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { TextoAjuda } from '@/lib/ajuda';
import { cn } from '@/lib/utils';

// ------------------------------------------------------------ formatadores

const num = new Intl.NumberFormat('pt-BR');
const dec = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });

export const fmtNum = (n: number) => num.format(n);
export const fmtPct = (n: number | null) => (n === null ? '—' : pct.format(n));

/** Horas → "35 min", "6 h", "4,5 dias". */
export function fmtDuracao(h: number | null): string {
	if (h === null) return '—';
	if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
	if (h < 48) return `${dec.format(h)} h`;
	return `${dec.format(h / 24)} dias`;
}

export function fmtData(iso: string, comAno = true): string {
	return new Date(iso).toLocaleDateString('pt-BR', {
		timeZone: 'America/Sao_Paulo',
		day: '2-digit',
		month: '2-digit',
		...(comAno ? { year: 'numeric' } : {}),
	});
}

// ------------------------------------------------------------ comparação

/**
 * Variação contra o período anterior. Texto neutro: subir não é bom nem ruim
 * por si (mais chamados resolvidos é bom; mais entrando, depende) — a seta e o
 * texto carregam a informação, sem cor de status.
 */
export function Variacao({ atual, anterior, tipo = 'numero' }: { atual: number | null; anterior: number | null; tipo?: 'numero' | 'duracao' | 'taxa' }) {
	if (atual === null || anterior === null) return null;
	if (tipo === 'taxa') {
		const pontos = Math.round((atual - anterior) * 100);
		const Icone = pontos > 0 ? ArrowUpRight : pontos < 0 ? ArrowDownRight : ArrowRight;
		return (
			<span className='inline-flex items-center gap-0.5'>
				<Icone className='size-3.5' aria-hidden />
				{pontos === 0 ? 'igual ao período anterior' : `${pontos > 0 ? '+' : ''}${pontos} p.p. vs anterior`}
			</span>
		);
	}
	if (anterior === 0) return <span>antes: 0</span>;
	const v = (atual - anterior) / anterior;
	const Icone = v > 0.005 ? ArrowUpRight : v < -0.005 ? ArrowDownRight : ArrowRight;
	return (
		<span className='inline-flex items-center gap-0.5' title={`Período anterior: ${tipo === 'duracao' ? fmtDuracao(anterior) : fmtNum(anterior)}`}>
			<Icone className='size-3.5' aria-hidden />
			{Math.abs(v) < 0.005 ? 'igual ao período anterior' : `${v > 0 ? '+' : '−'}${pct.format(Math.abs(v))} vs anterior`}
		</span>
	);
}

// ------------------------------------------------------------ peças

export function Kpi({ titulo, valor, detalhe, ajuda, destaque }: {
	titulo: string;
	valor: string;
	detalhe?: ReactNode;
	ajuda?: TextoAjuda;
	destaque?: ReactNode;
}) {
	return (
		<Card className='gap-1 px-4 py-4'>
			<div className='flex items-center gap-1 text-sm text-muted-foreground'>
				<span>{titulo}</span>
				{ajuda && <Ajuda {...ajuda} />}
				{destaque && <span className='ml-auto'>{destaque}</span>}
			</div>
			<p className='text-3xl font-semibold tracking-tight'>{valor}</p>
			{detalhe && <div className='text-xs text-muted-foreground'>{detalhe}</div>}
		</Card>
	);
}

export function Secao({ titulo, descricao, children }: { titulo: string; descricao?: ReactNode; children: ReactNode }) {
	return (
		<section className='space-y-3'>
			<div className='flex flex-wrap items-baseline gap-x-3'>
				<h2 className='text-base font-semibold'>{titulo}</h2>
				{descricao && <p className='text-sm text-muted-foreground'>{descricao}</p>}
			</div>
			{children}
		</section>
	);
}

/**
 * Cartão de um gráfico. Com `tabela`, ganha a alternância Gráfico/Tabela:
 * todo valor do gráfico também pode ser lido sem depender de cor ou do
 * tooltip.
 */
export function Cartao({ titulo, ajuda, descricao, tabela, acao, children, className }: {
	titulo: string;
	ajuda?: TextoAjuda;
	descricao?: ReactNode;
	tabela?: ReactNode;
	acao?: ReactNode;
	children: ReactNode;
	className?: string;
}) {
	const [verTabela, setVerTabela] = useState(false);
	return (
		<Card className={cn('gap-3 px-4 py-4 sm:px-5', className)}>
			<div className='flex flex-wrap items-start gap-2'>
				<div className='min-w-0 flex-1'>
					<div className='flex items-center gap-1'>
						<h3 className='font-medium'>{titulo}</h3>
						{ajuda && <Ajuda {...ajuda} />}
					</div>
					{descricao && <p className='text-xs text-muted-foreground'>{descricao}</p>}
				</div>
				{acao}
				{tabela && (
					<button
						type='button'
						onClick={() => setVerTabela((v) => !v)}
						className='inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground'
						aria-pressed={verTabela}>
						{verTabela ? <ChartColumn className='size-3.5' /> : <Table2 className='size-3.5' />}
						{verTabela ? 'Ver gráfico' : 'Ver tabela'}
					</button>
				)}
			</div>
			{verTabela ? <div className='max-h-80 overflow-auto'>{tabela}</div> : children}
		</Card>
	);
}

export function Vazio({ children = 'Nenhum dado no período.' }: { children?: ReactNode }) {
	return <p className='py-8 text-center text-sm text-muted-foreground'>{children}</p>;
}

/** Tabela simples: a primeira coluna é texto, as demais, números alinhados. */
export function TabelaSimples({ colunas, linhas }: { colunas: string[]; linhas: (string | number)[][] }) {
	return (
		<Table className='text-xs'>
			<TableHeader>
				<TableRow>
					{colunas.map((c, i) => (
						<TableHead key={c} className={cn('h-auto px-2 py-2 whitespace-normal', i > 0 && 'text-right')}>{c}</TableHead>
					))}
				</TableRow>
			</TableHeader>
			<TableBody>
				{linhas.map((l, i) => (
					<TableRow key={i}>
						{l.map((v, j) => (
							<TableCell key={j} className={cn('py-1.5', j > 0 ? 'text-right whitespace-nowrap tabular-nums' : 'min-w-28')}>
								{typeof v === 'number' ? fmtNum(v) : v}
							</TableCell>
						))}
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

/**
 * Ranking em barras horizontais (HTML). Rótulo e valor ficam sempre visíveis,
 * então a lista já é a própria "tabela" do gráfico.
 */
export function ListaBarras({ itens }: {
	itens: { chave: string; rotulo: ReactNode; titulo?: string; valor: number; extra?: ReactNode }[];
}) {
	const maximo = Math.max(1, ...itens.map((i) => i.valor));
	return (
		<ol className='space-y-2'>
			{itens.map((i) => (
				<li key={i.chave} className='text-sm' title={i.titulo}>
					<div className='mb-1 flex items-baseline gap-2'>
						<span className='min-w-0 flex-1 break-words sm:truncate'>{i.rotulo}</span>
						<span className='shrink-0 font-medium tabular-nums'>{fmtNum(i.valor)}</span>
						{i.extra && <span className='w-24 shrink-0 text-right text-xs text-muted-foreground tabular-nums'>{i.extra}</span>}
					</div>
					<div className='h-1.5 rounded-full bg-muted'>
						<div className='h-full rounded-full bg-(--viz-1)' style={{ width: `${(i.valor / maximo) * 100}%` }} />
					</div>
				</li>
			))}
		</ol>
	);
}
