import { redirect } from 'next/navigation';
import { UserRound } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { ComoFunciona } from '@/components/como-funciona';
import { GUIAS } from '@/lib/guias';
import { Selo } from '@/components/selo';
import { PERFIS } from '@/lib/chamado';
import * as unidadeServices from '@/shared/services/unidade.services';
import * as usuarioServices from '@/shared/services/usuario.services';
import { MeuPerfil } from './_components/meu-perfil';

export const metadata = { title: 'Meu perfil | DSUP Chamados' };

export default async function EuPage() {
	const [usuario, unidades] = await Promise.all([usuarioServices.validaUsuario(), unidadeServices.listaCompleta()]);
	if (!usuario) redirect('/login');
	return (
		<PageShell max='narrow'>
			<PageHeader
				icon={UserRound}
				title={usuario.nome}
				badge={<Selo tom={PERFIS[usuario.permissao]?.tom}>{PERFIS[usuario.permissao]?.rotulo ?? usuario.permissao}</Selo>}
				actions={<ComoFunciona guia={GUIAS.perfil} />}
			/>
			<MeuPerfil
				usuario={{ id: usuario.id, login: usuario.login, email: usuario.email, permissao: usuario.permissao, unidade_id: usuario.unidade_id ?? '' }}
				unidades={unidades.filter((u) => u.status || u.id === usuario.unidade_id).map((u) => ({ valor: u.id, rotulo: u.sigla, detalhe: u.nome }))}
			/>
		</PageShell>
	);
}
