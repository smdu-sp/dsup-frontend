'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Paperclip, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Ajuda } from '@/components/ajuda';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AJUDA } from '@/lib/ajuda';
import * as anexoServices from '@/shared/services/anexo.services';
import type { IAnexoResumo } from '@/shared/services/mensagem.services';
import { ListaAnexos } from './lista-anexos';
import { enviarArquivos, SeletorArquivos } from './seletor-arquivos';

/** Fotos e PDFs do chamado (os enviados em mensagens aparecem na conversa). */
export function AnexosChamado({ ordemId, podeEnviar, podeRemover }: { ordemId: string; podeEnviar: boolean; podeRemover: boolean }) {
  const [anexos, setAnexos] = useState<IAnexoResumo[] | null>(null);
  const [novos, setNovos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [adicionando, setAdicionando] = useState(false);

  const carregar = useCallback(() => anexoServices.listarAnexos(ordemId).then((resultado) => {
    setAnexos(resultado.ok ? resultado.data : []);
  }), [ordemId]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function enviar() {
    setEnviando(true);
    const { enviados, erros } = await enviarArquivos(ordemId, novos);
    erros.forEach((e) => toast.error(e));
    if (enviados.length) toast.success(enviados.length === 1 ? 'Arquivo anexado.' : `${enviados.length} arquivos anexados.`);
    setNovos([]);
    setAdicionando(false);
    setEnviando(false);
    await carregar();
  }

  async function remover(anexo: IAnexoResumo) {
    if (!confirm(`Remover "${anexo.nome_original}"?`)) return;
    const resultado = await anexoServices.removerAnexo(anexo.id);
    if (resultado.ok) { toast.success('Anexo removido.'); await carregar(); }
    else toast.error(resultado.error);
  }

  return (
    <section className="rounded-xl border bg-card text-card-foreground shadow-sm" aria-labelledby="titulo-anexos">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Paperclip className="size-5 text-primary" aria-hidden />
        <h2 id="titulo-anexos" className="font-semibold">Anexos</h2>
        <Ajuda {...AJUDA.chamado.anexos} />
        {!!anexos?.length && <Badge variant="secondary">{anexos.length}</Badge>}
        {podeEnviar && !adicionando && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setAdicionando(true)}>
            <Upload className="size-4" /> Adicionar
          </Button>
        )}
      </header>
      <div className="space-y-3 p-4">
        {anexos === null && <p className="text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />Carregando…</p>}
        {anexos?.length === 0 && !adicionando && <p className="text-sm text-muted-foreground">Nenhum arquivo anexado.</p>}
        {anexos && <ListaAnexos anexos={anexos} onRemover={podeRemover ? remover : undefined} />}
        {adicionando && (
          <div className="space-y-2">
            <SeletorArquivos arquivos={novos} onChange={setNovos} desabilitado={enviando} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" disabled={enviando} onClick={() => { setNovos([]); setAdicionando(false); }}>Cancelar</Button>
              <Button size="sm" disabled={!novos.length || enviando} onClick={() => void enviar()}>
                {enviando && <Loader2 className="size-4 animate-spin" />} Enviar {novos.length > 0 && `(${novos.length})`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
