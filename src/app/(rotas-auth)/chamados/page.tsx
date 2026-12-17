import Link from 'next/link';
import { cookies } from 'next/headers';
import { Plus, Wrench } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { ComoFunciona } from '@/components/como-funciona';
import { GUIAS } from '@/lib/guias';
import { Ajuda } from '@/components/ajuda';
import { Button } from '@/components/ui/button';
import { AJUDA } from '@/lib/ajuda';
import { dataValida, periodoValido, prioridadeValida, situacaoValida } from '@/lib/filtro-chamados';
import { ehTecnico } from '@/shared/lib/permissao';
import { prisma } from '@/shared/lib/prisma';
import * as ordemServices from '@/shared/services/ordem.services';
import * as unidadeServices from '@/shared/services/unidade.services';
import * as usuarioServices from '@/shared/services/usuario.services';
import { COOKIE_RESUMO, COOKIE_VISAO, type VisaoLista } from '@/lib/preferencias-chamados';
import { ListaChamados, type FiltroChamados } from './_components/lista-chamados';
import { ResumoCategorias } from './_components/resumo-categorias';

export const metadata = { title: 'Chamados | DSUP Chamados' };

type Params = Partial<Record<
	| 'status' | 'pagina' | 'limite' | 'unidade_id' | 'solicitante_id' | 'tipo_id' | 'categoria' | 'busca'
	| 'tecnico' | 'periodo' | 'de' | 'ate' | 'andar' | 'sala_id' | 'prioridade' | 'situacao' | 'visao',
	string
>>;

export default async function ChamadosPage({ searchParams }: { searchParams: Promise<Params> }) {
	const sp = await searchParams;
	const logado = await usuarioServices.validaUsuario();
	const equipe = !!logado && logado.permissao !== 'USR';
	const biscoitos = await cookies();
	// Visão da lista: a da URL; senão a lembrada no cookie (só existe com consentimento funcional).
	const visaoSalva = sp.visao ?? biscoitos.get(COOKIE_VISAO)?.value;
	const visao: VisaoLista = visaoSalva === 'simples' ? 'simples' : 'detalhada';
	const filtro: FiltroChamados = {
		status: Number(sp.status ?? 0) || 0,
		pagina: Number(sp.pagina ?? 1) || 1,
		limite: Number(sp.limite ?? 25) || 25,
		unidade_id: equipe ? (sp.unidade_id ?? '') : '',
		solicitante_id: equipe ? (sp.solicitante_id ?? '') : '',
		tipo_id: sp.tipo_id ?? '',
		categoria: sp.categoria ?? '',
		busca: (sp.busca ?? '').slice(0, 100),
		tecnico: equipe ? (sp.tecnico ?? '') : '',
		periodo: periodoValido(sp.periodo),
		de: dataValida(sp.de),
		ate: dataValida(sp.ate),
		andar: /^-?\d{1,3}$/.test(sp.andar ?? '') ? String(Number(sp.andar)) : '',
		sala_id: sp.sala_id ?? '',
		prioridade: equipe ? prioridadeValida(sp.prioridade) : '',
		situacao: equipe ? situacaoValida(sp.situacao) : '',
	};
	const [pagina, categorias, tipos, unidades, usuarios, andares, salas, resumo] = await Promise.all([
		ordemServices.buscarTudo(filtro.status, filtro.pagina, filtro.limite, filtro.unidade_id, filtro.solicitante_id, 0, '', filtro.tipo_id, {
			categoria_id: filtro.categoria,
			busca: filtro.busca,
			tecnico: filtro.tecnico,
			periodo: filtro.periodo,
			de: filtro.de,
			ate: filtro.ate,
			andar: filtro.andar ? Number(filtro.andar) : null,
			sala_id: filtro.sala_id,
			prioridade: filtro.prioridade,
			situacao: filtro.situacao,
		}),
		prisma.categoria.findMany({ orderBy: [{ ordem: 'asc' }, { nome: 'asc' }], select: { id: true, nome: true } }),
		prisma.tipoChamado.findMany({ orderBy: { nome: 'asc' }, select: { id: true, nome: true } }),
		equipe ? unidadeServices.listaCompleta() : Promise.resolve([]),
		equipe ? usuarioServices.listaCompleta() : Promise.resolve([]),
		prisma.andar.findMany({ orderBy: { numero: 'asc' }, select: { numero: true } }),
		prisma.sala.findMany({ orderBy: [{ andar: 'asc' }, { nome: 'asc' }], select: { id: true, andar: true, nome: true } }),
		equipe ? ordemServices.resumoPorCategoria() : Promise.resolve(null),
	]);

	return (
		<PageShell max='wide'>
			<PageHeader
				icon={Wrench}
				title='Chamados'
				badge={<Ajuda {...AJUDA.chamados.lista} />}
				actions={
					<>
						<ComoFunciona guia={equipe ? GUIAS.listaEquipe : GUIAS.lista} />
						<Button asChild>
							<Link href='/chamados/novo'><Plus /> Novo chamado</Link>
						</Button>
					</>
				}
			/>
			{resumo?.ok && (
				<ResumoCategorias
					itens={resumo.data}
					abertoInicial={biscoitos.get(COOKIE_RESUMO)?.value !== 'fechado'}
					categoriaAtual={filtro.categoria}
					visao={visao}
				/>
			)}
			<ListaChamados
				visao={visao}
				ordens={(pagina.data ?? []).map((o) => ({
					id: o.id,
					status: o.status,
					prioridade: o.prioridade,
					aberto: new Date(o.data_solicitacao).toISOString(),
					observacoes: o.observacoes,
					local: { unidade: o.unidade?.sigla ?? '', unidadeNome: o.unidade?.nome ?? '', unidade_id: o.unidade_id, andar: o.andar, sala: o.sala },
					solicitante: o.solicitante?.nome ?? null,
					tecnico: o.servicos?.[0]?.tecnico?.nome ?? null,
					tipo: o.tipoChamado ? { id: o.tipoChamado.id, nome: o.tipoChamado.nome, cor: o.tipoChamado.cor } : null,
					classificacao: [o.categoria?.nome, o.subcategoria?.nome, o.solicitacao?.nome].filter(Boolean) as string[],
				}))}
				total={pagina.total}
				filtro={{ ...filtro, pagina: pagina.pagina || 1, limite: pagina.limite || filtro.limite }}
				perfil={{ equipe, atribui: logado?.permissao === 'ADM' || logado?.permissao === 'DEV', tecnico: ehTecnico(logado) }}
				opcoes={{
					categorias,
					tipos,
					unidades: unidades.map((u) => ({ valor: u.id, rotulo: u.sigla, detalhe: u.nome })),
					solicitantes: usuarios.map((u) => ({ valor: u.id, rotulo: u.nome, detalhe: u.login })),
					tecnicos: usuarios.filter((u) => ehTecnico(u) && u.status === 1).map((u) => ({ id: u.id, nome: u.nome })),
					tecnicosFiltro: usuarios
						.filter((u) => ehTecnico(u))
						.map((u) => ({ valor: u.id, rotulo: u.nome, detalhe: u.status === 1 ? u.login : `${u.login} · inativo` })),
					andares: andares.map((a) => a.numero),
					salas,
				}}
			/>
		</PageShell>
	);
}
