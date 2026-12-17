'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ExternalLink, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AJUDA } from '@/lib/ajuda';
import { DIAS_REPRIMIDA, type ILinhaGrupo } from '@/lib/painel/indicadores';
import type { FiltroPainel, IPainelCompleto } from '@/shared/services/painel.services';
import { DIAS_SEMANA, GraficoFluxo, GraficoIdade, MapaCalor } from './graficos';
import {
	Cartao, Kpi, ListaBarras, Secao, TabelaSimples, Vazio, Variacao, fmtData, fmtDuracao, fmtNum, fmtPct,
} from './pecas';

const TODAS = '__todas__';

export interface OpcoesPainel {
	anos: number[];
	categorias: { id: string; nome: string }[];
	unidades: { id: string; sigla: string; nome: string }[];
}

export function Painel({ dados, opcoes, filtros }: { dados: IPainelCompleto; opcoes: OpcoesPainel; filtros: FiltroPainel }) {
	const router = useRouter();
	const pathname = usePathname();
	const [carregando, iniciar] = useTransition();

	const aplicar = (mudanca: Partial<FiltroPainel>) => {
		const f = { ...filtros, ...mudanca };
		const q = new URLSearchParams();
		if (f.periodo && f.periodo !== '12m') q.set('periodo', f.periodo);
		if (f.categoria_id) q.set('categoria', f.categoria_id);
		if (f.unidade_id) q.set('unidade', f.unidade_id);
		iniciar(() => router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false }));
	};
	const filtrado = !!(filtros.categoria_id || filtros.unidade_id);

	const p = dados.periodo;
	const avaliados = p.avaliacao.aprovados + p.avaliacao.rejeitados;
	const aprovacao = avaliados ? p.avaliacao.aprovados / avaliados : null;
	const fimInclusivo = new Date(new Date(dados.filtro.fim).getTime() - 1).toISOString();
	const rotuloPeriodo = `${fmtData(dados.filtro.inicio)} a ${fmtData(fimInclusivo)}`;
	const c = dados.catalogo;
	const s = dados.suspensao;

	return (
		<div className='painel-viz space-y-8'>
			{/* Filtros: uma linha só, valendo para a página inteira. */}
			<div className='z-10 -mx-1 flex lg:sticky lg:top-0 flex-wrap items-center gap-2 rounded-lg bg-background/90 px-1 py-2 backdrop-blur'>
				<Select value={filtros.periodo ?? '12m'} onValueChange={(v) => aplicar({ periodo: v })}>
					<SelectTrigger className='w-full sm:w-48' aria-label='Período'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='30d'>Últimos 30 dias</SelectItem>
						<SelectItem value='90d'>Últimos 90 dias</SelectItem>
						<SelectItem value='12m'>Últimos 12 meses</SelectItem>
						{opcoes.anos.map((a) => (
							<SelectItem key={a} value={`ano-${a}`}>Ano de {a}</SelectItem>
						))}
						<SelectItem value='tudo'>Desde o início</SelectItem>
					</SelectContent>
				</Select>
				<Select value={filtros.categoria_id || TODAS} onValueChange={(v) => aplicar({ categoria_id: v === TODAS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-56' aria-label='Categoria'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={TODAS}>Todas as categorias</SelectItem>
						{opcoes.categorias.map((cat) => (
							<SelectItem key={cat.id} value={cat.id}>{cat.nome}</SelectItem>
						))}
						<SelectItem value='nenhuma'>Sem categoria (antigos)</SelectItem>
					</SelectContent>
				</Select>
				<Select value={filtros.unidade_id || TODAS} onValueChange={(v) => aplicar({ unidade_id: v === TODAS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-56' aria-label='Unidade'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={TODAS}>Todas as unidades</SelectItem>
						{opcoes.unidades.map((u) => (
							<SelectItem key={u.id} value={u.id}>{u.sigla} — {u.nome}</SelectItem>
						))}
					</SelectContent>
				</Select>
				{filtrado && (
					<Button variant='ghost' size='sm' onClick={() => aplicar({ categoria_id: '', unidade_id: '' })}>
						<X className='size-4' /> Limpar
					</Button>
				)}
				<span className='ml-auto flex items-center gap-2 text-xs text-muted-foreground'>
					{carregando && <Loader2 className='size-3.5 animate-spin' />}
					{rotuloPeriodo}
				</span>
			</div>

			{/* Ao trocar filtro, mantém a tela anterior esmaecida em vez de piscar. */}
			<div className={carregando ? 'space-y-8 opacity-60 transition-opacity' : 'space-y-8 transition-opacity'}>
				<Secao titulo='Situação agora'>
					<div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
						<Kpi
							titulo='Na fila'
							ajuda={AJUDA.painel.naFila}
							valor={fmtNum(dados.agora.naFila)}
							detalhe={`${fmtNum(dados.agora.emAndamento)} em andamento · ${fmtNum(dados.agora.semTecnico)} sem técnico ativo`}
						/>
						<Kpi
							titulo='Demanda reprimida'
							ajuda={AJUDA.painel.reprimida}
							valor={fmtNum(dados.agora.reprimida)}
							detalhe={`abertos há mais de ${DIAS_REPRIMIDA} dias · ${fmtPct(dados.agora.naFila ? dados.agora.reprimida / dados.agora.naFila : null)} da fila`}
						/>
						<Kpi
							titulo='Aguardando avaliação'
							ajuda={AJUDA.painel.aguardando}
							valor={fmtNum(dados.agora.aguardandoAvaliacao)}
							detalhe={dados.agora.aguardandoAvaliacao ? `esperando há ${fmtDuracao(dados.agora.aguardandoAvaliacaoMediana)} (mediana)` : 'nenhum serviço esperando'}
						/>
					</div>
				</Secao>

				<Secao titulo='No período' descricao={dados.filtro.anterior ? `${rotuloPeriodo}, comparado ao período anterior de mesma duração` : rotuloPeriodo}>
					<div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5'>
						<Kpi titulo='Entraram' valor={fmtNum(p.entraram.valor)} detalhe={<Variacao atual={p.entraram.valor} anterior={p.entraram.anterior} />} />
						<Kpi titulo='Resolvidos' valor={fmtNum(p.resolvidos.valor)} detalhe={<Variacao atual={p.resolvidos.valor} anterior={p.resolvidos.anterior} />} />
						<Kpi
							titulo='Até o 1º atendimento'
							ajuda={AJUDA.painel.primeiroAtendimento}
							valor={fmtDuracao(p.primeiroAtendimento.mediana)}
							detalhe={
								<div className='space-y-0.5'>
									<Variacao atual={p.primeiroAtendimento.mediana} anterior={p.primeiroAtendimento.anterior} tipo='duracao' />
									{p.primeiroAtendimento.semAtendimento > 0 && <p>{fmtNum(p.primeiroAtendimento.semAtendimento)} ainda sem técnico</p>}
								</div>
							}
						/>
						<Kpi
							titulo='Tempo de resolução'
							ajuda={AJUDA.painel.resolucao}
							valor={fmtDuracao(p.resolucao.mediana)}
							detalhe={
								<div className='space-y-0.5'>
									<Variacao atual={p.resolucao.mediana} anterior={p.resolucao.anterior} tipo='duracao' />
									{p.resolucao.casos > 0 && <p>média {fmtDuracao(p.resolucao.media)} · 90% em até {fmtDuracao(p.resolucao.p90)}</p>}
								</div>
							}
						/>
						<Kpi
							titulo='Aprovação na avaliação'
							ajuda={AJUDA.painel.aprovacao}
							valor={fmtPct(aprovacao)}
							detalhe={
								<div className='space-y-0.5'>
									<Variacao atual={aprovacao} anterior={p.avaliacao.anterior} tipo='taxa' />
									<p>{avaliados ? `${fmtNum(p.avaliacao.rejeitados)} rejeitado${p.avaliacao.rejeitados === 1 ? '' : 's'} de ${fmtNum(avaliados)}` : 'nenhuma avaliação'}</p>
								</div>
							}
						/>
					</div>
				</Secao>

				<div className='grid grid-cols-1 gap-4 xl:grid-cols-3'>
					<Cartao
						className='xl:col-span-2'
						titulo='Entrada × resolução'
						ajuda={AJUDA.painel.fluxo}
						descricao={dados.fluxo.granularidade === 'semana' ? 'por semana' : 'por mês'}
						tabela={
							<TabelaSimples
								colunas={[dados.fluxo.granularidade === 'semana' ? 'Semana de' : 'Mês', 'Entraram', 'Resolvidos', 'Na fila ao fim']}
								linhas={dados.fluxo.pontos.map((pt) => [pt.rotulo, pt.entraram, pt.resolvidos, pt.fila])}
							/>
						}>
						<GraficoFluxo fluxo={dados.fluxo} />
					</Cartao>
					<Cartao
						titulo='Idade da fila'
						ajuda={AJUDA.painel.idade}
						descricao='chamados na fila agora, por dias em aberto'
						tabela={<TabelaSimples colunas={['Aberto há (dias)', 'Chamados']} linhas={dados.idadeFila.map((f) => [f.faixa, f.total])} />}>
						{dados.agora.naFila ? <GraficoIdade idade={dados.idadeFila} /> : <Vazio>A fila está vazia.</Vazio>}
					</Cartao>
				</div>

				<div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
					<Cartao
						titulo='O que mais se pede'
						ajuda={AJUDA.painel.pedidos}
						descricao={dados.pedidos.length ? `os 10 mais frequentes de ${fmtNum(dados.pedidosTotal)} pedidos diferentes · à direita, o acumulado` : undefined}>
						{dados.pedidos.length ? (
							<ListaBarras
								itens={dados.pedidos.map((pd) => ({
									chave: pd.chave,
									rotulo: (
										<>
											{pd.rotulo}
											{pd.nivel === 'tipo antigo' && <span className='ml-1 text-xs text-muted-foreground'>(tipo antigo)</span>}
										</>
									),
									titulo: `${pd.rotulo} — nível: ${pd.nivel}`,
									valor: pd.total,
									extra: `${fmtPct(pd.acumulado)} acum.`,
								}))}
							/>
						) : (
							<Vazio />
						)}
					</Cartao>
					<Cartao titulo='Por categoria e frente' ajuda={AJUDA.painel.grupos}>
						<Tabs defaultValue='categoria'>
							<TabsList>
								<TabsTrigger value='categoria'>Categoria</TabsTrigger>
								<TabsTrigger value='frente'>Frente</TabsTrigger>
							</TabsList>
							<TabsContent value='categoria'><TabelaGrupo linhas={dados.porCategoria} rotulo='Categoria' /></TabsContent>
							<TabsContent value='frente'><TabelaGrupo linhas={dados.porFrente} rotulo='Frente' /></TabsContent>
						</Tabs>
						<p className='text-xs text-muted-foreground'>* mediana do tempo de resolução no período</p>
					</Cartao>
				</div>

				<div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
					<Cartao
						titulo='Quando os chamados chegam'
						ajuda={AJUDA.painel.calor}
						descricao='aberturas por dia da semana e hora'
						tabela={
							<TabelaSimples
								colunas={['Dia', 'Manhã (6–12h)', 'Tarde (12–18h)', 'Noite (18–24h)', 'Madrugada', 'Total']}
								linhas={dados.calor.celulas.map((l, d) => {
									const soma = (a: number, b: number) => l.slice(a, b).reduce((x, y) => x + y, 0);
									return [DIAS_SEMANA[d], soma(6, 12), soma(12, 18), soma(18, 24), soma(0, 6), soma(0, 24)];
								})}
							/>
						}>
						{dados.calor.maximo ? <MapaCalor calor={dados.calor} /> : <Vazio />}
					</Cartao>
					<Cartao titulo='Locais que mais demandam' ajuda={AJUDA.painel.locais}>
						<Tabs defaultValue='unidades'>
							<TabsList>
								<TabsTrigger value='unidades'>Unidades</TabsTrigger>
								<TabsTrigger value='salas'>Salas</TabsTrigger>
							</TabsList>
							<TabsContent value='unidades' className='pt-2'>
								{dados.unidades.length ? (
									<ListaBarras itens={dados.unidades.map((u) => ({ chave: u.id, rotulo: `${u.rotulo} — ${u.nome}`, valor: u.total }))} />
								) : <Vazio />}
							</TabsContent>
							<TabsContent value='salas' className='pt-2'>
								{dados.salas.length ? (
									<ListaBarras itens={dados.salas.map((sl) => ({ chave: sl.rotulo, rotulo: sl.rotulo, valor: sl.total }))} />
								) : <Vazio />}
							</TabsContent>
						</Tabs>
					</Cartao>
				</div>

				<div className='grid grid-cols-1 gap-4 xl:grid-cols-3'>
					<Cartao
						className='xl:col-span-2'
						titulo='Reincidência'
						ajuda={AJUDA.painel.reincidencia}
						descricao={dados.reincidenciaTotal ? `${fmtNum(dados.reincidenciaTotal)} caso${dados.reincidenciaTotal === 1 ? '' : 's'} no período: mesmo pedido, mesmo local, em até 30 dias` : 'mesmo pedido, mesmo local, em até 30 dias'}>
						{dados.reincidencias.length ? (
							<ul className='divide-y text-sm'>
								{dados.reincidencias.map((r) => (
									<li key={`${r.local}|${r.pedido}`} className='flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2'>
										<div className='min-w-0 flex-1'>
											<p className='truncate font-medium'>{r.pedido}</p>
											<p className='truncate text-xs text-muted-foreground'>
												{r.local}
												{r.nivel !== 'solicitação' && ` · comparado pela ${r.nivel}`}
											</p>
										</div>
										<div className='flex flex-wrap gap-1'>
											{r.chamados.map((ch) => (
												<Link
													key={ch.id}
													href={`/chamados/detalhes/${ch.id}`}
													className='inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs tabular-nums hover:bg-accent'
													title={`Aberto em ${fmtData(ch.aberto)}`}>
													{ch.id} <span className='text-muted-foreground'>{fmtData(ch.aberto, false)}</span>
												</Link>
											))}
										</div>
									</li>
								))}
							</ul>
						) : (
							<Vazio>Nenhuma reincidência no período.</Vazio>
						)}
					</Cartao>
					<Cartao
						titulo='Qualidade do catálogo'
						ajuda={AJUDA.painel.catalogo}
						acao={
							<Button asChild variant='outline' size='sm'>
								<Link href='/reclassificacao'>Reclassificar <ExternalLink className='size-3.5' /></Link>
							</Button>
						}>
						<div className='space-y-4 text-sm'>
							<div>
								<div className='mb-1 flex justify-between'>
									<span>Abertos pelo catálogo</span>
									<span className='tabular-nums'>{fmtNum(c.peloCatalogo)} de {fmtNum(c.entraram)}</span>
								</div>
								<Progress value={c.entraram ? (c.peloCatalogo / c.entraram) * 100 : 0} aria-label='Abertos pelo catálogo' />
							</div>
							<dl className='grid grid-cols-2 gap-3'>
								<Numero rotulo='"Não encontrei"' valor={c.naoEncontrei} detalhe={c.entraram ? fmtPct(c.naoEncontrei / c.entraram) : undefined} />
								<Numero rotulo='Pelo tipo antigo' valor={c.legado} />
								<Numero rotulo='Fora do catálogo' valor={c.foraCatalogo} />
								<Numero rotulo='Pendentes de classificação' valor={dados.pendentesClassificacao} detalhe='de qualquer data' />
							</dl>
						</div>
					</Cartao>
				</div>

				<Cartao titulo='Carga por técnico' ajuda={AJUDA.painel.tecnicos}>
						{dados.tecnicos.length ? (
							<TabelaSimples
								colunas={['Técnico', 'Em andamento', 'Suspensos', 'Concluídos no período', 'Execução (mediana)', 'Aprovação']}
								linhas={dados.tecnicos.map((t) => [
									t.nome,
									t.emAndamento,
									t.suspensos,
									t.concluidos,
									fmtDuracao(t.execucaoMediana),
									t.aprovados + t.rejeitados ? `${fmtPct(t.aprovados / (t.aprovados + t.rejeitados))} de ${fmtNum(t.aprovados + t.rejeitados)}` : '—',
								])}
							/>
						) : (
							<Vazio />
						)}
					</Cartao>

				<div className='grid grid-cols-1 gap-4 xl:grid-cols-3'>
					<Cartao titulo='Tempo em suspensão' ajuda={AJUDA.painel.suspensao}>
						<dl className='grid grid-cols-2 gap-3 text-sm'>
							<Numero
								rotulo='Do tempo de execução'
								valor={s.horasExecucao ? fmtPct(s.horasSuspensas / s.horasExecucao) : '—'}
								detalhe='ficou suspenso'
							/>
							<Numero rotulo='Suspensões' valor={s.suspensoes} detalhe={s.suspensoes ? `mediana de ${fmtDuracao(s.medianaHoras)}` : undefined} />
							<Numero rotulo='Suspensos agora' valor={s.suspensasAgora} />
						</dl>
					</Cartao>

				<Cartao className='xl:col-span-2' titulo='Materiais mais usados' ajuda={AJUDA.painel.materiais} descricao='nos serviços concluídos no período'>
					{dados.materiais.length ? (
						<TabelaSimples
							colunas={['Material', 'Serviços', 'Quantidade']}
							linhas={dados.materiais.map((m) => [m.nome, m.servicos, `${fmtNum(m.quantidade)} ${m.medida}`])}
						/>
					) : (
						<Vazio>Nenhum material registrado no período.</Vazio>
					)}
				</Cartao>
				</div>

				<p className='text-xs text-muted-foreground'>
					Atualizado em {new Date(dados.geradoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}. Tempos em dias corridos, no horário de Brasília.
				</p>
			</div>
		</div>
	);
}

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: number | string; detalhe?: string }) {
	return (
		<div>
			<dt className='text-xs text-muted-foreground'>{rotulo}</dt>
			<dd className='text-xl font-semibold'>{typeof valor === 'number' ? fmtNum(valor) : valor}</dd>
			{detalhe && <dd className='text-xs text-muted-foreground'>{detalhe}</dd>}
		</div>
	);
}

function TabelaGrupo({ linhas, rotulo }: { linhas: ILinhaGrupo[]; rotulo: string }) {
	if (!linhas.length) return <Vazio />;
	return (
		<TabelaSimples
			colunas={[rotulo, 'Entraram', 'Resolvidos', 'Resolução*', 'Na fila']}
			linhas={linhas.map((l) => [l.rotulo, l.entraram, l.resolvidos, fmtDuracao(l.resolucaoMediana), l.naFila])}
		/>
	);
}

