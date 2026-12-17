import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft, Wrench } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { ComoFunciona } from '@/components/como-funciona';
import { GUIAS } from '@/lib/guias';
import { Selo } from '@/components/selo';
import { PRIORIDADES, STATUS_CHAMADO } from '@/lib/chamado';
import { ehTecnico } from '@/shared/lib/permissao';
import * as ordemServices from '@/shared/services/ordem.services';
import * as tipoChamadoServices from '@/shared/services/tipoChamado.services';
import * as usuarioServices from '@/shared/services/usuario.services';
import { DetalheChamado } from './_components/detalhe-chamado';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return { title: `Chamado ${id} | DSUP Chamados` };
}

export default async function ChamadoPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const [ordem, usuario] = await Promise.all([ordemServices.buscarPorId(id), usuarioServices.validaUsuario()]);
	if (!ordem || !usuario) redirect('/chamados');

	const equipe = usuario.permissao !== 'USR';
	const admin = usuario.permissao === 'ADM' || usuario.permissao === 'DEV';
	const [usuarios, tipos] = await Promise.all([
		admin ? usuarioServices.listaCompleta() : Promise.resolve([]),
		equipe && ordem.tipo_id ? tipoChamadoServices.listaCompleta() : Promise.resolve([]),
	]);
	const status = STATUS_CHAMADO[ordem.status];

	return (
		<PageShell max='wide'>
			<PageHeader
				icon={Wrench}
				title={`Chamado ${ordem.id}`}
				actions={<ComoFunciona guia={equipe ? GUIAS.atendimento : GUIAS.detalhe} />}
				breadcrumb={
					<Link href='/chamados' className='inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground'>
						<ChevronLeft className='size-4' /> Chamados
					</Link>
				}
				badge={
					<div className='flex flex-wrap gap-1'>
						<Selo tom={status?.tom}>{status?.rotulo}</Selo>
						{equipe && ordem.status < 4 && <Selo tom={PRIORIDADES[ordem.prioridade]?.tom}>Prioridade {PRIORIDADES[ordem.prioridade]?.rotulo.toLowerCase()}</Selo>}
					</div>
				}
			/>
			<DetalheChamado
				ordem={ordem}
				usuario={{ id: usuario.id, permissao: usuario.permissao, tecnico: ehTecnico(usuario) }}
				tecnicos={usuarios.filter((u) => ehTecnico(u) && u.status === 1).map((u) => ({ id: u.id, nome: u.nome }))}
				tipos={tipos.filter((t) => t.status || t.id === ordem.tipo_id).map((t) => ({ id: t.id, nome: t.nome }))}
			/>
		</PageShell>
	);
}
