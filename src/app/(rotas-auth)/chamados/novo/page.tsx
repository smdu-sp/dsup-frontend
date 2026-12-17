import { CirclePlus } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { ComoFunciona } from '@/components/como-funciona';
import { GUIAS } from '@/lib/guias';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { prisma } from '@/shared/lib/prisma';
import { listarArvore } from '@/shared/services/catalogo.services';
import { listarAtivas } from '@/shared/services/sala.services';
import { AssistenteChamado } from './_components/assistente-chamado';

export const metadata = { title: 'Novo chamado | DSUP Chamados' };

export default async function NovoChamadoPage() {
	const usuario = await getUsuarioAtual();
	const [arvore, salas, unidades, ultimo] = await Promise.all([
		listarArvore(false),
		listarAtivas(),
		prisma.unidade.findMany({ where: { status: true }, orderBy: { sigla: 'asc' }, select: { id: true, nome: true, sigla: true } }),
		// Último chamado do usuário: telefone (para não digitar de novo) e sala (só como lembrete).
		usuario
			? prisma.ordem.findFirst({ where: { solicitante_id: usuario.id }, orderBy: { data_solicitacao: 'desc' }, select: { telefone: true, sala_id: true } })
			: null,
	]);

	return (
		<PageShell max='wide'>
			<PageHeader icon={CirclePlus} title='Novo chamado' actions={<ComoFunciona guia={GUIAS.novo} />} />
			<AssistenteChamado
				arvore={arvore}
				salas={salas}
				unidades={unidades}
				padrao={{ unidade_id: usuario?.unidade_id ?? '', telefone: ultimo?.telefone ?? '', sala_id: ultimo?.sala_id ?? null }}
				equipe={usuario && ['TEC', 'ADM', 'DEV'].includes(usuario.permissao) ? { eu: { id: usuario.id, nome: usuario.nome } } : undefined}
			/>
		</PageShell>
	);
}
