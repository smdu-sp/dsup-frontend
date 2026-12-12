'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Loader2, Printer } from 'lucide-react';
import * as xlsx from '@e965/xlsx';
import { toast } from 'sonner';
import { SectionCard } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import * as relatorioServices from '@/shared/services/relatorio.services';
import type { IChamadoPeriodoAno } from '@/shared/services/relatorio.services';

type Linha = IChamadoPeriodoAno;
const escapa = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Conta por um campo, do maior para o menor. Vazio vira o rótulo informado. */
function contar(linhas: Linha[], campo: keyof Linha, vazio: string) {
	const m = new Map<string, number>();
	for (const l of linhas) m.set(l[campo] || vazio, (m.get(l[campo] || vazio) ?? 0) + 1);
	return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function Relatorios({ anos }: { anos: number[] }) {
	const ultimo = anos[anos.length - 1];
	const [inicio, setInicio] = useState(ultimo);
	const [fim, setFim] = useState(ultimo);
	const [linhas, setLinhas] = useState<Linha[] | null>(null);
	const [carregando, setCarregando] = useState(true);
	const [exportando, setExportando] = useState(false);

	useEffect(() => {
		let ativo = true;
		void relatorioServices.listarChamadosPeriodoAno(inicio, fim).then((r) => {
			if (!ativo) return;
			if (!r) toast.error('Não foi possível gerar o relatório.');
			setLinhas(r ?? []);
			setCarregando(false);
		});
		return () => { ativo = false; };
	}, [inicio, fim]);

	const mudarAno = (ano: number, ponta: 'inicio' | 'fim') => {
		setCarregando(true);
		if (ponta === 'inicio') { setInicio(ano); if (ano > fim) setFim(ano); }
		else { setFim(ano); if (ano < inicio) setInicio(ano); }
	};

	const resumos = useMemo(() => {
		const l = linhas ?? [];
		return [
			{ titulo: 'Por categoria', linhas: contar(l, 'Categoria', 'Sem categoria (antigos)') },
			{ titulo: 'Por tipo antigo', linhas: contar(l, 'Tipo', 'Sem tipo (catálogo novo)') },
			{ titulo: 'Por situação', linhas: contar(l, 'Status', '—') },
		];
	}, [linhas]);
	const campos = linhas?.length ? (Object.keys(linhas[0]) as (keyof Linha)[]) : [];
	const periodo = inicio === fim ? String(inicio) : `${inicio} a ${fim}`;

	function imprimir() {
		if (!linhas?.length) return;
		const janela = window.open('', '_blank');
		if (!janela) return void toast.error('O navegador bloqueou a janela de impressão.');
		const tabela = (cab: string[], corpo: (string | number)[][]) =>
			`<table><thead><tr>${cab.map((c) => `<th>${escapa(c)}</th>`).join('')}</tr></thead><tbody>${corpo
				.map((l) => `<tr>${l.map((v) => `<td>${escapa(v)}</td>`).join('')}</tr>`)
				.join('')}</tbody></table>`;
		janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Chamados ${periodo}</title><style>
			body{font:11px system-ui,sans-serif;margin:16px} h1{font-size:16px} h2{font-size:13px;margin:16px 0 4px}
			table{border-collapse:collapse;width:100%;margin-bottom:12px} th,td{border:1px solid #ccc;padding:3px 5px;text-align:left;vertical-align:top}
			th{background:#eee} .resumos{display:flex;gap:16px} .resumos table{width:auto}
		</style></head><body><h1>Chamados — ${periodo} (${linhas.length})</h1><div class="resumos">${resumos
			.map((r) => `<div><h2>${r.titulo}</h2>${tabela(['', 'Chamados'], r.linhas)}</div>`)
			.join('')}</div><h2>Chamados</h2>${tabela(campos, linhas.map((l) => campos.map((c) => l[c])))}</body></html>`);
		janela.document.close();
		janela.focus();
		janela.print();
	}

	return (
		<div className='flex flex-col gap-4'>
			<SectionCard title='Chamados por período'>
				<div className='flex flex-wrap items-end gap-3'>
					<div className='grid gap-1.5'>
						<Label htmlFor='rel-inicio'>De</Label>
						<Select value={String(inicio)} onValueChange={(v) => mudarAno(Number(v), 'inicio')}>
							<SelectTrigger id='rel-inicio' className='w-28'><SelectValue /></SelectTrigger>
							<SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
						</Select>
					</div>
					<div className='grid gap-1.5'>
						<Label htmlFor='rel-fim'>Até</Label>
						<Select value={String(fim)} onValueChange={(v) => mudarAno(Number(v), 'fim')}>
							<SelectTrigger id='rel-fim' className='w-28'><SelectValue /></SelectTrigger>
							<SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
						</Select>
					</div>
					<p className='pb-2 text-sm text-muted-foreground'>
						{carregando ? <Loader2 className='inline size-4 animate-spin' /> : `${linhas?.length ?? 0} chamados abertos no período`}
					</p>
					<div className='ml-auto flex gap-2'>
						<Button variant='outline' onClick={() => setExportando(true)} disabled={!linhas?.length}>
							<FileSpreadsheet /> Baixar planilha
						</Button>
						<Button variant='outline' onClick={imprimir} disabled={!linhas?.length}>
							<Printer /> Imprimir
						</Button>
					</div>
				</div>
			</SectionCard>

			{!!linhas?.length && (
				<div className={carregando ? 'flex flex-col gap-4 opacity-60 transition-opacity' : 'flex flex-col gap-4 transition-opacity'}>
					<div className='grid gap-4 md:grid-cols-3'>
						{resumos.map((r) => (
							<SectionCard key={r.titulo} title={r.titulo}>
								<ul className='space-y-1.5 text-sm'>
									{r.linhas.map(([nome, n]) => (
										<li key={nome} className='flex justify-between gap-3'>
											<span className='truncate'>{nome}</span>
											<span className='tabular-nums text-muted-foreground'>{n}</span>
										</li>
									))}
								</ul>
							</SectionCard>
						))}
					</div>
					<SectionCard title='Chamados'>
						<div className='max-h-[60vh] overflow-auto rounded-md border'>
							<Table className='text-xs'>
								<TableHeader className='sticky top-0 z-10'>
									<TableRow>
										{campos.map((c) => <TableHead key={c} className='h-9'>{c}</TableHead>)}
									</TableRow>
								</TableHeader>
								<TableBody>
									{linhas.map((l) => (
										<TableRow key={l['#']}>
											{campos.map((c) => (
												<TableCell key={c} className={c === 'Observações' ? 'min-w-72 max-w-md whitespace-normal' : 'whitespace-nowrap'}>
													{l[c]}
												</TableCell>
											))}
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					</SectionCard>
				</div>
			)}

			<Dialog open={exportando} onOpenChange={setExportando}>
				<DialogContent className='sm:max-w-md'>
					{exportando && <Exportar campos={campos} linhas={linhas ?? []} resumos={resumos} periodo={periodo} onFechar={() => setExportando(false)} />}
				</DialogContent>
			</Dialog>
		</div>
	);
}

function Exportar({ campos, linhas, resumos, periodo, onFechar }: {
	campos: (keyof Linha)[];
	linhas: Linha[];
	resumos: { titulo: string; linhas: [string, number][] }[];
	periodo: string;
	onFechar: () => void;
}) {
	const [marcados, setMarcados] = useState<Set<keyof Linha>>(new Set(campos));
	const exportar = () => {
		const wb = xlsx.utils.book_new();
		const escolhidos = campos.filter((c) => marcados.has(c));
		xlsx.utils.book_append_sheet(wb, xlsx.utils.json_to_sheet(linhas.map((l) => Object.fromEntries(escolhidos.map((c) => [c, l[c]])))), 'Chamados');
		for (const r of resumos)
			xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([['', 'Chamados'], ...r.linhas]), r.titulo.replace('Por ', '').slice(0, 31));
		xlsx.writeFile(wb, `chamados_${periodo.replace(' a ', '-')}.xlsx`);
		onFechar();
	};
	return (
		<>
			<DialogHeader>
				<DialogTitle>Baixar planilha</DialogTitle>
				<DialogDescription>Escolha as colunas. Os resumos vão em abas separadas.</DialogDescription>
			</DialogHeader>
			<div className='flex gap-2 text-sm'>
				<Button variant='link' size='sm' className='h-auto p-0' onClick={() => setMarcados(new Set(campos))}>Marcar todas</Button>
				<Button variant='link' size='sm' className='h-auto p-0' onClick={() => setMarcados(new Set())}>Desmarcar todas</Button>
			</div>
			<div className='grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto'>
				{campos.map((c) => (
					<label key={c} className='flex items-center gap-2 text-sm'>
						<Checkbox
							checked={marcados.has(c)}
							onCheckedChange={(v) => setMarcados((m) => { const n = new Set(m); if (v) n.add(c); else n.delete(c); return n; })}
						/>
						{c}
					</label>
				))}
			</div>
			<DialogFooter>
				<Button variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button onClick={exportar} disabled={!marcados.size}><FileSpreadsheet /> Baixar</Button>
			</DialogFooter>
		</>
	);
}
