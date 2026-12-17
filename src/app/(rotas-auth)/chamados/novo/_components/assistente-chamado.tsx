'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
	ArrowLeft, ArrowRight, Check, CircleCheckBig, CircleHelp, Loader2, MapPin, MessageSquareText, Pencil, Send, UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { Ajuda } from '@/components/ajuda';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { SeletorArquivos, enviarArquivos } from '@/components/chamado/seletor-arquivos';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AJUDA } from '@/lib/ajuda';
import { rotuloAndar } from '@/lib/andar';
import { FRENTES } from '@/lib/frente';
import { cn } from '@/lib/utils';
import type {
	ICategoriaCatalogo, ISolicitacaoCatalogo, ISubcategoriaCatalogo,
} from '@/shared/services/catalogo.services';
import * as ordemServices from '@/shared/services/ordem.services';
import type { SolicitanteOpcao } from '@/shared/services/usuario.services';
import { BuscaServico, type ResultadoBusca } from './busca-servico';
import { CartaoOpcao } from './cartao-opcao';
import { SeletorSolicitante } from './seletor-solicitante';
import { SeletorUnidade, type UnidadeOpcao } from './seletor-unidade';

type Etapa = 'categoria' | 'subcategoria' | 'solicitacao' | 'andar' | 'sala' | 'detalhes' | 'revisao';
const ETAPAS: { id: Etapa; rotulo: string }[] = [
	{ id: 'categoria', rotulo: 'Categoria' },
	{ id: 'subcategoria', rotulo: 'Subcategoria' },
	{ id: 'solicitacao', rotulo: 'Serviço' },
	{ id: 'andar', rotulo: 'Andar' },
	{ id: 'sala', rotulo: 'Sala' },
	{ id: 'detalhes', rotulo: 'Detalhes' },
	{ id: 'revisao', rotulo: 'Revisão' },
];

/** Número curto do andar para os botões: 19, T (térreo), S1 (subsolo). */
function siglaAndar(andar: number) {
	return andar > 0 ? String(andar) : andar === 0 ? 'T' : `S${Math.abs(andar)}`;
}

interface SalaOpcao { id: string; andar: number; nome: string }

/** Igual ao limite do servidor (ordem.services). */
const MAX_SALAS = 10;

function formataTelefone(valor: string) {
	const d = valor.replace(/\D/g, '').slice(0, 11);
	if (d.length > 9) return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
	if (d.length > 4) return `${d.slice(0, d.length - 4)}-${d.slice(-4)}`;
	return d;
}

export function AssistenteChamado({ arvore, salas, unidades, padrao, equipe }: {
	arvore: ICategoriaCatalogo[];
	salas: SalaOpcao[];
	unidades: UnidadeOpcao[];
	/** sala_id: sala do último chamado do usuário, só para lembrar (não vem marcada). */
	padrao: { unidade_id: string; telefone: string; sala_id: string | null };
	/** Técnico/administrador: pode abrir em nome de outra pessoa. */
	equipe?: { eu: { id: string; nome: string } };
}) {
	const [etapa, setEtapa] = useState<Etapa>('categoria');
	const [categoria, setCategoria] = useState<ICategoriaCatalogo | null>(null);
	const [subcategoria, setSubcategoria] = useState<ISubcategoriaCatalogo | null>(null);
	const [solicitacao, setSolicitacao] = useState<ISolicitacaoCatalogo | null>(null);
	/** Usuário clicou em "Não encontrei" em algum nível. */
	const [naoEncontrei, setNaoEncontrei] = useState(false);

	const [unidadeId, setUnidadeId] = useState(unidades.some((u) => u.id === padrao.unidade_id) ? padrao.unidade_id : '');
	const [andar, setAndar] = useState<string>('');
	/** Salas marcadas, na ordem em que foram marcadas (a primeira é a principal). */
	const [salaIds, setSalaIds] = useState<string[]>([]);

	const [observacoes, setObservacoes] = useState('');
	const [telefone, setTelefone] = useState(formataTelefone(padrao.telefone));
	const [tratarCom, setTratarCom] = useState('');
	/** Em nome de quem (só equipe); null = o próprio usuário. */
	const [solicitante, setSolicitante] = useState<SolicitanteOpcao | null>(null);
	const [arquivos, setArquivos] = useState<File[]>([]);

	const [erros, setErros] = useState<Record<string, string>>({});
	const [enviando, setEnviando] = useState(false);
	const [criado, setCriado] = useState<{ id: string; falhasAnexo: string[]; emNomeDe?: string } | null>(null);

	/** Trocar o solicitante traz a unidade e o telefone dele (ou volta aos seus). */
	function trocarSolicitante(s: SolicitanteOpcao | null) {
		setSolicitante(s);
		const uni = s ? s.unidade_id : padrao.unidade_id;
		setUnidadeId(uni && unidades.some((u) => u.id === uni) ? uni : '');
		setTelefone(formataTelefone(s ? s.telefone : padrao.telefone));
	}

	// ---- local ---------------------------------------------------------
	// Andar e sala vêm só do cadastro: aparecem os andares ativos que têm sala ativa.
	const andares = useMemo(() => {
		const contagem = new Map<number, number>();
		for (const s of salas) contagem.set(s.andar, (contagem.get(s.andar) ?? 0) + 1);
		return [...contagem].map(([numero, total]) => ({ numero, total })).sort((a, b) => a.numero - b.numero);
	}, [salas]);
	const andarNumero = Number.parseInt(andar, 10);
	const salasDoAndar = useMemo(() => salas.filter((s) => s.andar === andarNumero), [salas, andarNumero]);
	const salasEscolhidas = salaIds.map((id) => salasDoAndar.find((s) => s.id === id)).filter((s): s is SalaOpcao => !!s);
	const nomeSala = salasEscolhidas.map((s) => s.nome).join(', ');
	const unidade = unidades.find((u) => u.id === unidadeId);
	/** Último local usado pelo usuário: ganha um selo de lembrete, sem vir marcado. */
	const ultimaSala = salas.find((s) => s.id === padrao.sala_id);

	// ---- navegação ------------------------------------------------------
	const temSubcategorias = !!categoria?.subcategorias.length;
	const temSolicitacoes = !!subcategoria?.solicitacoes.length;
	const precisaDescrever = !solicitacao;

	function irPara(proxima: Etapa) {
		setErros({});
		setEtapa(proxima);
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function escolherCategoria(c: ICategoriaCatalogo) {
		setCategoria(c); setSubcategoria(null); setSolicitacao(null); setNaoEncontrei(false);
		irPara(c.subcategorias.length ? 'subcategoria' : 'andar');
	}
	function escolherSubcategoria(s: ISubcategoriaCatalogo | null) {
		setSubcategoria(s); setSolicitacao(null); setNaoEncontrei(!s);
		irPara(s && s.solicitacoes.length ? 'solicitacao' : 'andar');
	}
	function escolherSolicitacao(s: ISolicitacaoCatalogo | null) {
		setSolicitacao(s); setNaoEncontrei(!s);
		irPara('andar');
	}
	function escolherBusca(r: ResultadoBusca) {
		setCategoria(r.categoria); setSubcategoria(r.subcategoria); setSolicitacao(r.solicitacao); setNaoEncontrei(false);
		irPara('andar');
	}
	function escolherAndar(numero: number) {
		// Trocar de andar desfaz a sala: ela é sempre escolhida dentro do andar.
		if (numero !== andarNumero) setSalaIds([]);
		setAndar(String(numero));
		irPara('sala');
	}
	function alternarSala(id: string) {
		setErros({});
		setSalaIds((atual) => atual.includes(id) ? atual.filter((x) => x !== id) : atual.length >= MAX_SALAS ? atual : [...atual, id]);
	}
	function continuarDaSala() {
		if (salasEscolhidas.length === 0) { setErros({ sala: 'Marque ao menos uma sala.' }); return; }
		irPara('detalhes');
	}

	function anterior(): Etapa | null {
		switch (etapa) {
			case 'subcategoria': return 'categoria';
			case 'solicitacao': return 'subcategoria';
			case 'andar':
				if (subcategoria && temSolicitacoes) return 'solicitacao';
				if (temSubcategorias) return 'subcategoria';
				return 'categoria';
			case 'sala': return 'andar';
			case 'detalhes': return 'sala';
			case 'revisao': return 'detalhes';
			default: return null;
		}
	}

	function validaDetalhes() {
		const e: Record<string, string> = {};
		if (!unidadeId) e.unidade = 'Escolha a unidade.';
		if (precisaDescrever && observacoes.trim().length < 10) e.observacoes = 'Descreva o que você precisa (pelo menos 10 caracteres).';
		if (telefone.replace(/\D/g, '').length < 4) e.telefone = 'Informe um telefone ou ramal para contato.';
		setErros(e);
		return Object.keys(e).length === 0;
	}

	async function abrirChamado() {
		if (!categoria) return;
		if (salasEscolhidas.length === 0) { irPara(andar ? 'sala' : 'andar'); return; }
		if (!validaDetalhes()) { irPara('detalhes'); return; }
		setEnviando(true);
		try {
			const resposta = await ordemServices.criar({
				unidade_id: unidadeId,
				sala_ids: salasEscolhidas.map((s) => s.id),
				categoria_id: categoria.id,
				subcategoria_id: subcategoria?.id ?? null,
				solicitacao_id: solicitacao?.id ?? null,
				observacoes: observacoes.trim(),
				telefone,
				tratar_com: tratarCom.trim() || undefined,
				solicitante_id: solicitante?.id ?? null,
			});
			if (!resposta || 'error' in resposta) {
				toast.error(resposta?.error ?? 'Não foi possível abrir o chamado.');
				return;
			}
			const { erros: falhasAnexo } = arquivos.length ? await enviarArquivos(resposta.id, arquivos) : { erros: [] };
			setCriado({ id: resposta.id, falhasAnexo, emNomeDe: solicitante?.nome });
			window.scrollTo({ top: 0, behavior: 'smooth' });
		} finally {
			setEnviando(false);
		}
	}

	// ---- tela de sucesso ----------------------------------------------
	if (criado) {
		return (
			<div className='mx-auto mt-6 max-w-xl rounded-2xl border bg-card p-8 text-center shadow-sm animate-in fade-in zoom-in-95 duration-300'>
				<CircleCheckBig className='mx-auto size-14 text-emerald-600 dark:text-emerald-400' aria-hidden />
				<h2 className='mt-4 text-2xl font-semibold'>Chamado {criado.id} aberto!</h2>
				{criado.emNomeDe && <p className='mt-2 font-medium'>Aberto em nome de {criado.emNomeDe}.</p>}
				<p className='mt-2 text-muted-foreground'>
					{criado.emNomeDe ? 'A equipe técnica já pode ver o pedido. O solicitante recebe um e-mail a cada atualização e pode acompanhar e avaliar pela página do chamado.' : <>A equipe técnica já pode ver o seu pedido. Você recebe um e-mail a cada atualização e pode conversar com a equipe pela página do chamado.</>}
				</p>
				{criado.falhasAnexo.length > 0 && (
					<div className='mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-left text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100'>
						<p className='font-medium'>Alguns arquivos não foram anexados:</p>
						<ul className='mt-1 list-disc pl-5'>{criado.falhasAnexo.map((f) => <li key={f}>{f}</li>)}</ul>
						<p className='mt-1'>Você pode enviá-los de novo pela página do chamado.</p>
					</div>
				)}
				<div className='mt-6 flex flex-wrap justify-center gap-2'>
					<Button asChild><Link href={`/chamados/detalhes/${criado.id}`}>Ver chamado</Link></Button>
					<Button asChild variant='outline'><Link href='/chamados'>Meus chamados</Link></Button>
					<Button variant='ghost' onClick={() => window.location.reload()}>Abrir outro</Button>
				</div>
			</div>
		);
	}

	const voltar = anterior();
	const indiceAtual = ETAPAS.findIndex((e) => e.id === etapa);
	const pulada = (id: Etapa) =>
		(id === 'subcategoria' && !!categoria && !temSubcategorias)
		|| (id === 'solicitacao' && !!categoria && (!subcategoria || !temSolicitacoes) && indiceAtual > 2);

	return (
		<div className='mt-4 space-y-5'>
			{/* Progresso */}
			<nav aria-label='Etapas do chamado' className='rounded-xl border bg-card px-3 py-3 shadow-xs sm:px-5'>
				<ol className='flex items-center gap-1 sm:gap-2'>
					{ETAPAS.map((e, i) => {
						const feita = i < indiceAtual;
						const atual = i === indiceAtual;
						const podeVoltar = feita && !pulada(e.id) && !enviando;
						return (
							<li key={e.id} className='flex min-w-0 flex-1 items-center gap-1 sm:gap-2'>
								<button
									type='button'
									disabled={!podeVoltar}
									onClick={() => irPara(e.id)}
									aria-current={atual ? 'step' : undefined}
									className={cn('flex min-w-0 items-center gap-2 rounded-md text-sm', podeVoltar && 'hover:text-primary')}>
									<span className={cn(
										'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold transition',
										atual && 'border-primary bg-primary text-primary-foreground ring-4 ring-primary/15',
										feita && !pulada(e.id) && 'border-primary bg-primary/10 text-primary',
										pulada(e.id) && 'border-dashed text-muted-foreground',
									)}>
										{feita && !pulada(e.id) ? <Check className='size-3.5' /> : pulada(e.id) ? '–' : i + 1}
									</span>
									<span className={cn('hidden truncate md:inline', atual ? 'font-semibold' : 'text-muted-foreground')}>{e.rotulo}</span>
								</button>
								{i < ETAPAS.length - 1 && (
									<span className={cn('h-0.5 flex-1 rounded-full bg-border', i < indiceAtual && 'bg-primary/50')} aria-hidden />
								)}
							</li>
						);
					})}
				</ol>
				<div className='mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground md:hidden'>
					<span>Etapa {indiceAtual + 1} de {ETAPAS.length}: <strong className='text-foreground'>{ETAPAS[indiceAtual].rotulo}</strong></span>
				</div>
			</nav>

			{/* Caminho escolhido */}
			{categoria && etapa !== 'categoria' && (
				<div className='flex flex-wrap items-center gap-1.5 text-sm animate-in fade-in'>
					<Badge variant='secondary' className='gap-1.5 py-1'>
						<IconeCatalogo nome={categoria.icone} className='size-3.5' /> {categoria.nome}
					</Badge>
					{subcategoria && <><span className='text-muted-foreground'>›</span><Badge variant='secondary' className='py-1'>{subcategoria.nome}</Badge></>}
					{solicitacao && <><span className='text-muted-foreground'>›</span><Badge variant='secondary' className='py-1'>{solicitacao.nome}</Badge></>}
					{naoEncontrei && <Badge variant='outline' className='border-amber-400 py-1 text-amber-700 dark:text-amber-300'>a equipe vai classificar</Badge>}
				</div>
			)}

			<div key={etapa} className='animate-in fade-in slide-in-from-right-4 duration-300'>
				{etapa === 'categoria' && (
					<Passo titulo='Sobre o que é o seu chamado?' subtitulo='Busque pelo que você precisa ou escolha uma categoria.'>
						<BuscaServico arvore={arvore} onEscolher={escolherBusca} />
						<div className='mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'>
							{arvore.map((c, i) => (
								<CartaoOpcao
									key={c.id} indice={i}
									icone={<IconeCatalogo nome={c.icone} className='size-5' />}
									titulo={c.nome}
									descricao={c.descricao}
									selecionado={categoria?.id === c.id}
									onClick={() => escolherCategoria(c)}
								/>
							))}
						</div>
						{arvore.length === 0 && <p className='text-sm text-muted-foreground'>O catálogo de serviços ainda não foi configurado. Procure a equipe da DSUP.</p>}
					</Passo>
				)}

				{etapa === 'subcategoria' && categoria && (
					<Passo titulo={`${categoria.nome}: qual destas opções?`} subtitulo='Escolha a que mais se aproxima do que você precisa.'>
						<div className='grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'>
							{categoria.subcategorias.map((s, i) => (
								<CartaoOpcao
									key={s.id} indice={i}
									icone={<IconeCatalogo nome={s.icone ?? categoria.icone} className='size-5' />}
									titulo={s.nome}
									descricao={s.descricao}
									selecionado={subcategoria?.id === s.id}
									onClick={() => escolherSubcategoria(s)}
								/>
							))}
							<NaoEncontrei indice={categoria.subcategorias.length} onClick={() => escolherSubcategoria(null)} />
						</div>
					</Passo>
				)}

				{etapa === 'solicitacao' && subcategoria && (
					<Passo titulo='Qual serviço você precisa?' subtitulo={subcategoria.nome}>
						<div className='grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3'>
							{subcategoria.solicitacoes.map((s, i) => (
								<CartaoOpcao
									key={s.id} indice={i}
									titulo={s.nome}
									descricao={s.descricao}
									selecionado={solicitacao?.id === s.id}
									rodape={s.frente_padrao !== 'PROPRIA' ? <Badge variant='outline' className='text-[11px]'>{FRENTES[s.frente_padrao].nome}</Badge> : null}
									onClick={() => escolherSolicitacao(s)}
								/>
							))}
							<NaoEncontrei indice={subcategoria.solicitacoes.length} onClick={() => escolherSolicitacao(null)} />
						</div>
					</Passo>
				)}

				{etapa === 'andar' && (
					<Passo titulo='Em qual andar é o atendimento?' subtitulo='Confira o andar com atenção: é para lá que o técnico vai.' ajuda={<Ajuda {...AJUDA.novo.andar} />}>
						{andares.length === 0 ? (
							<p role='alert' className='max-w-3xl rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive'>
								Ainda não há salas cadastradas para abrir chamados. Avise a administração do sistema.
							</p>
						) : (
							<>
								<div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'>
									{andares.map((a, i) => (
										<BotaoLocal
											key={a.numero} indice={i}
											destaque={siglaAndar(a.numero)}
											titulo={rotuloAndar(a.numero)}
											detalhe={`${a.total} ${a.total === 1 ? 'sala' : 'salas'}`}
											lembrete={ultimaSala?.andar === a.numero}
											selecionado={andarNumero === a.numero}
											onClick={() => escolherAndar(a.numero)}
										/>
									))}
								</div>
								<NaoAchouLocal />
							</>
						)}
					</Passo>
				)}

				{etapa === 'sala' && (
					<Passo titulo={`Em qual sala do ${rotuloAndar(andarNumero)}?`} subtitulo='Se for em mais de uma sala, marque todas.' ajuda={<Ajuda {...AJUDA.novo.sala} />}>
						<div className='mb-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3'>
							<span className='grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-lg font-bold text-primary-foreground tabular-nums'>
								{siglaAndar(andarNumero)}
							</span>
							<p className='min-w-48 flex-1 text-sm'>
								Andar escolhido: <strong>{rotuloAndar(andarNumero)}</strong>.
								<span className='block text-muted-foreground'>Se não for este, troque antes de escolher as salas.</span>
							</p>
							<Button variant='outline' size='sm' className='max-sm:w-full' onClick={() => irPara('andar')}>Trocar andar</Button>
						</div>
						<div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'>
							{salasDoAndar.map((s, i) => (
								<BotaoLocal
									key={s.id} indice={i}
									titulo={s.nome}
									lembrete={ultimaSala?.id === s.id}
									selecionado={salaIds.includes(s.id)}
									marcavel
									desabilitado={!salaIds.includes(s.id) && salaIds.length >= MAX_SALAS}
									onClick={() => alternarSala(s.id)}
								/>
							))}
						</div>
						<div className='sticky bottom-3 z-10 mt-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border bg-background/95 px-4 py-3 shadow-sm backdrop-blur'>
							<p className='min-w-48 flex-1 text-sm' aria-live='polite'>
								{salasEscolhidas.length === 0
									? <span className={cn('text-muted-foreground', erros.sala && 'font-medium text-destructive')}>{erros.sala ?? 'Nenhuma sala marcada.'}</span>
									: <>{salasEscolhidas.length === 1 ? 'Sala marcada' : `${salasEscolhidas.length} salas marcadas`}: <strong>{nomeSala}</strong>{salaIds.length >= MAX_SALAS && <span className='block text-xs text-muted-foreground'>Máximo de {MAX_SALAS} salas por chamado.</span>}</>}
							</p>
							<Button className='max-sm:w-full' onClick={continuarDaSala}>Continuar <ArrowRight /></Button>
						</div>
						<NaoAchouLocal />
					</Passo>
				)}

				{etapa === 'detalhes' && (
					<Passo titulo='Conte um pouco mais'>
						<div className='grid grid-cols-1 max-w-3xl gap-5 rounded-xl border bg-card p-5 shadow-xs sm:grid-cols-2'>
							{equipe && (
								<Campo rotulo='Solicitante' id='solicitante' className='sm:col-span-2'
									dica='Para abrir em nome de outra pessoa, busque pelo nome ou login. Ela acompanha e avalia o chamado.'>
									<SeletorSolicitante id='solicitante' eu={equipe.eu} valor={solicitante} onChange={trocarSolicitante} />
								</Campo>
							)}
							<Campo rotulo='Unidade solicitante' id='unidade' erro={erros.unidade} className='sm:col-span-2'
								dica={solicitante ? 'Vem preenchida com a do solicitante; troque se o chamado for para outra unidade.' : 'Vem preenchida com a sua; troque se o chamado for para outra unidade.'}>
								<SeletorUnidade id='unidade' unidades={unidades} valor={unidadeId} onChange={setUnidadeId} />
							</Campo>
							<Campo
								rotulo={precisaDescrever ? 'Descrição do que você precisa' : 'Detalhes (opcional)'}
								id='observacoes' erro={erros.observacoes} className='sm:col-span-2'
								dica={precisaDescrever ? 'Como você não escolheu um serviço da lista, descreva bem: a equipe usa isso para classificar o chamado.' : undefined}>
								<Textarea id='observacoes' rows={5} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} maxLength={4000}
									placeholder={solicitacao ? `Ex.: detalhes sobre "${solicitacao.nome}", quantidade, melhor horário…` : 'Descreva de maneira sucinta a ocorrência/necessidade'} />
							</Campo>
							<Campo rotulo='Telefone / ramal para contato' id='telefone' erro={erros.telefone}>
								<Input id='telefone' className='h-10' inputMode='tel' value={telefone} onChange={(e) => setTelefone(formataTelefone(e.target.value))} placeholder='Ex.: 3113-1234' />
							</Campo>
							<Campo rotulo='Tratar com (opcional)' id='tratar' dica='Quem vai receber o técnico no local, se não for você.'>
								<Input id='tratar' className='h-10' value={tratarCom} onChange={(e) => setTratarCom(e.target.value)} maxLength={120} />
							</Campo>
							<div className='space-y-2 sm:col-span-2'>
								<div className='flex items-center gap-1.5'>
									<Label>Fotos e documentos (opcional)</Label>
									<Ajuda {...AJUDA.novo.anexos} />
								</div>
								<SeletorArquivos arquivos={arquivos} onChange={setArquivos} />
							</div>
						</div>
					</Passo>
				)}

				{etapa === 'revisao' && categoria && (
					<Passo titulo='Confira e abra o chamado'>
						<div className='grid max-w-3xl gap-3'>
							<Resumo icone={<IconeCatalogo nome={subcategoria?.icone ?? categoria.icone} className='size-4' />} titulo='Serviço' onEditar={() => irPara('categoria')}>
								<p className='font-medium'>{solicitacao?.nome ?? subcategoria?.nome ?? categoria.nome}</p>
								<p className='text-sm text-muted-foreground'>{[categoria.nome, subcategoria?.nome].filter(Boolean).join(' › ')}</p>
								{!solicitacao && <p className='mt-1 text-sm text-amber-700 dark:text-amber-300'>Sem serviço específico — a equipe classifica pela descrição.</p>}
							</Resumo>
							<Resumo icone={<MapPin className='size-4' />} titulo='Local' onEditar={() => irPara('andar')}>
								<p className='font-medium'>{rotuloAndar(andarNumero)} · {nomeSala}</p>
								<p className='text-sm text-muted-foreground'>{unidade ? `${unidade.sigla} · ${unidade.nome}` : 'Unidade não escolhida'}</p>
							</Resumo>
							{solicitante && (
								<Resumo icone={<UserRound className='size-4' />} titulo='Em nome de' onEditar={() => irPara('detalhes')}>
									<p className='font-medium'>{solicitante.nome}</p>
									<p className='text-sm text-muted-foreground'>{solicitante.login}{solicitante.unidade_sigla && ` · ${solicitante.unidade_sigla}`}</p>
								</Resumo>
							)}
							<Resumo icone={<MessageSquareText className='size-4' />} titulo='Detalhes' onEditar={() => irPara('detalhes')}>
								{observacoes.trim() ? <p className='whitespace-pre-wrap text-sm'>{observacoes.trim()}</p> : <p className='text-sm text-muted-foreground'>Sem detalhes adicionais.</p>}
								<p className='mt-2 text-sm text-muted-foreground'>
									Contato: {telefone}{tratarCom.trim() && ` · tratar com ${tratarCom.trim()}`}
									{arquivos.length > 0 && ` · ${arquivos.length} ${arquivos.length === 1 ? 'arquivo' : 'arquivos'}`}
								</p>
							</Resumo>
						</div>
					</Passo>
				)}
			</div>

			{/* Rodapé de navegação */}
			{etapa !== 'categoria' && (
				<div className='flex max-w-3xl items-center justify-between gap-2 border-t pt-4'>
					<Button variant='ghost' disabled={!voltar || enviando} onClick={() => voltar && irPara(voltar)}>
						<ArrowLeft className='size-4' /> Voltar
					</Button>
					{etapa === 'detalhes' && <Button onClick={() => validaDetalhes() && irPara('revisao')}>Revisar</Button>}
					{etapa === 'revisao' && (
						<Button size='lg' disabled={enviando} onClick={() => void abrirChamado()}>
							{enviando ? <Loader2 className='size-4 animate-spin' /> : <Send className='size-4' />}
							{enviando ? (arquivos.length ? 'Abrindo e enviando arquivos…' : 'Abrindo…') : 'Abrir chamado'}
						</Button>
					)}
				</div>
			)}
		</div>
	);
}

function Passo({ titulo, subtitulo, ajuda, children }: { titulo: string; subtitulo?: string; ajuda?: ReactNode; children: ReactNode }) {
	return (
		<section aria-labelledby='titulo-etapa'>
			<div className='mb-4 flex items-start gap-2'>
				<div>
					<h2 id='titulo-etapa' className='text-xl font-semibold tracking-tight'>{titulo}</h2>
					{subtitulo && <p className='text-sm text-muted-foreground'>{subtitulo}</p>}
				</div>
				{ajuda}
			</div>
			{children}
		</section>
	);
}

function NaoEncontrei({ onClick, indice }: { onClick: () => void; indice: number }) {
	return (
		<CartaoOpcao
			tracejado indice={indice}
			icone={<CircleHelp className='size-5' />}
			titulo='Não encontrei o que preciso'
			descricao='Siga assim mesmo e descreva o problema — a equipe classifica o chamado.'
			onClick={onClick}
		/>
	);
}

/** Botão grande de andar ou sala: número em destaque para não haver engano de andar. */
function BotaoLocal({ titulo, destaque, detalhe, lembrete, selecionado, marcavel, desabilitado, indice, onClick }: {
	titulo: string; destaque?: string; detalhe?: string; lembrete: boolean; selecionado: boolean;
	/** Mostra uma caixa de marcar: o botão alterna em vez de avançar. */
	marcavel?: boolean; desabilitado?: boolean; indice: number; onClick: () => void;
}) {
	return (
		<button
			type='button'
			onClick={onClick}
			disabled={desabilitado}
			aria-pressed={selecionado}
			style={{ animationDelay: `${Math.min(indice, 12) * 25}ms` }}
			className={cn(
				'relative flex min-h-24 flex-col items-center justify-center gap-0.5 rounded-xl border bg-card px-3 py-4 text-center shadow-xs transition',
				'animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300',
				'hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring',
				selecionado && 'border-primary bg-primary/5 ring-2 ring-primary/30',
				'disabled:pointer-events-none disabled:opacity-50',
			)}>
			{marcavel && (
				<span aria-hidden className={cn('absolute right-2 top-2 grid size-5 place-items-center rounded-md border bg-background', selecionado && 'border-primary bg-primary text-primary-foreground')}>
					{selecionado && <Check className='size-3.5' />}
				</span>
			)}
			{lembrete && (
				<span className='absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border bg-background px-2 text-[11px] font-medium text-primary'>
					seu último chamado
				</span>
			)}
			{destaque && <span aria-hidden className='text-3xl font-bold leading-none tabular-nums'>{destaque}</span>}
			<span className={cn('font-semibold leading-snug', destaque && 'text-sm font-medium text-muted-foreground')}>{titulo}</span>
			{detalhe && <span className='text-xs text-muted-foreground'>{detalhe}</span>}
		</button>
	);
}

function NaoAchouLocal() {
	return <p className='mt-4 text-xs text-muted-foreground'>Não achou o andar ou a sala? Avise a administração do sistema para cadastrar.</p>;
}

function Campo({ rotulo, id, erro, dica, className, children }: {
	rotulo: string; id: string; erro?: string; dica?: string; className?: string; children: ReactNode;
}) {
	return (
		<div className={cn('space-y-1.5', className)}>
			<Label htmlFor={id}>{rotulo}</Label>
			{children}
			{erro ? <p className='text-sm text-destructive' role='alert'>{erro}</p> : dica && <p className='text-xs text-muted-foreground'>{dica}</p>}
		</div>
	);
}

function Resumo({ icone, titulo, onEditar, children }: { icone: ReactNode; titulo: string; onEditar: () => void; children: ReactNode }) {
	return (
		<div className='flex gap-3 rounded-xl border bg-card p-4 shadow-xs'>
			<span className='grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary'>{icone}</span>
			<div className='min-w-0 flex-1'>
				<p className='text-xs font-medium uppercase tracking-wide text-muted-foreground'>{titulo}</p>
				{children}
			</div>
			<Button variant='ghost' size='sm' onClick={onEditar} aria-label={`Alterar ${titulo.toLowerCase()}`}>
				<Pencil className='size-3.5' /> Alterar
			</Button>
		</div>
	);
}
