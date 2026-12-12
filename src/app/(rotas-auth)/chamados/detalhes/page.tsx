import { redirect } from 'next/navigation';

// O formulário único de abertura foi substituído pelo assistente em etapas.
export default function ChamadoNovoLegado() {
    redirect('/chamados/novo');
}
