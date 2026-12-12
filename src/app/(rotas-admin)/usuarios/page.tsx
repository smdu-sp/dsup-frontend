import { Users } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import * as unidadeServices from '@/shared/services/unidade.services';
import * as usuarioServices from '@/shared/services/usuario.services';
import { ListaUsuarios, type FiltroUsuarios } from './_components/lista-usuarios';

export const metadata = { title: 'Usuários | DSUP Chamados' };

type Params = { busca?: string; permissao?: string; unidade_id?: string; status?: string; pagina?: string; limite?: string };

export default async function UsuariosPage({ searchParams }: { searchParams: Promise<Params> }) {
	const sp = await searchParams;
	const filtro: FiltroUsuarios = {
		busca: sp.busca ?? '',
		permissao: sp.permissao ?? '',
		unidade_id: sp.unidade_id ?? '',
		status: Number(sp.status ?? 1) || 1,
		pagina: Number(sp.pagina ?? 1) || 1,
		limite: Number(sp.limite ?? 25) || 25,
	};
	const [pagina, logado, unidades] = await Promise.all([
		usuarioServices.buscarTudo(filtro.status, filtro.pagina, filtro.limite, filtro.busca, filtro.permissao, filtro.unidade_id),
		usuarioServices.validaUsuario(),
		unidadeServices.listaCompleta(),
	]);
	return (
		<PageShell max='wide'>
			<PageHeader icon={Users} title='Usuários' badge={<Ajuda {...AJUDA.usuarios.pagina} />} />
			<ListaUsuarios
				usuarios={(pagina.data ?? []).map((u) => ({
					id: u.id, nome: u.nome, email: u.email, login: u.login, permissao: u.permissao,
					atuaComoTecnico: u.atuaComoTecnico, status: u.status, unidade_id: u.unidade_id ?? '',
					unidade: u.unidade ? { sigla: u.unidade.sigla, nome: u.unidade.nome } : null,
				}))}
				total={pagina.total}
				filtro={{ ...filtro, pagina: pagina.pagina || 1, limite: pagina.limite || filtro.limite }}
				ehDev={logado?.permissao === 'DEV'}
				unidades={unidades.map((u) => ({ id: u.id, sigla: u.sigla, nome: u.nome, status: u.status }))}
			/>
		</PageShell>
	);
}
