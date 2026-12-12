import { FolderTree } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { listarArvore } from '@/shared/services/catalogo.services';
import { EditorCatalogo } from './_components/editor-catalogo';

export const metadata = { title: 'Catálogo de Serviços | DSUP Chamados' };

export default async function CatalogoPage() {
	const arvore = await listarArvore(true);
	return (
		<PageShell>
			<PageHeader
				icon={FolderTree}
				title='Catálogo de Serviços'
				badge={<Ajuda {...AJUDA.catalogo.pagina} />}
			/>
			<EditorCatalogo arvore={arvore} />
		</PageShell>
	);
}
