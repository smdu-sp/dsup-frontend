'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Lock, MessagesSquare, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Ajuda } from '@/components/ajuda';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AJUDA } from '@/lib/ajuda';
import { cn } from '@/lib/utils';
import * as mensagemServices from '@/shared/services/mensagem.services';
import type { IConversa } from '@/shared/services/mensagem.services';
import { ListaAnexos } from './lista-anexos';
import { enviarArquivos, SeletorArquivos } from './seletor-arquivos';

const ATUALIZA_A_CADA_MS = 30_000;

const quando = (data: Date) => {
  const d = new Date(data);
  const hoje = new Date().toDateString() === d.toDateString();
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return hoje ? `hoje, ${hora}` : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })} ${hora}`;
};

/** Conversa entre solicitante e equipe técnica, dentro do chamado. */
export function ConversaChamado({ ordemId, usuarioId }: { ordemId: string; usuarioId?: string }) {
  const [conversa, setConversa] = useState<IConversa | null>(null);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const [interna, setInterna] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const totalAnterior = useRef(0);

  const carregar = useCallback(() => mensagemServices.listarConversa(ordemId).then((resultado) => {
    if (resultado.ok) { setConversa(resultado.data); setErro(''); }
    else setErro(resultado.error);
  }), [ordemId]);

  useEffect(() => {
    void carregar();
    const intervalo = setInterval(() => { if (document.visibilityState === 'visible') void carregar(); }, ATUALIZA_A_CADA_MS);
    const aoFocar = () => void carregar();
    window.addEventListener('focus', aoFocar);
    return () => { clearInterval(intervalo); window.removeEventListener('focus', aoFocar); };
  }, [carregar]);

  // Rola até a última mensagem quando chega uma nova (não a cada atualização).
  const total = conversa?.mensagens.length ?? 0;
  useEffect(() => {
    if (total > totalAnterior.current && totalAnterior.current > 0) fim.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    totalAnterior.current = total;
  }, [total]);

  async function enviar() {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try {
      const resultado = await mensagemServices.enviarMensagem({ ordem_id: ordemId, texto, interna });
      if (!resultado.ok) { toast.error(resultado.error); return; }
      if (arquivos.length) {
        const { erros } = await enviarArquivos(ordemId, arquivos, resultado.data.id);
        erros.forEach((e) => toast.error(e));
      }
      setTexto('');
      setArquivos([]);
      setInterna(false);
      await carregar();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card text-card-foreground shadow-sm" aria-labelledby="titulo-conversa">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <MessagesSquare className="size-5 text-primary" aria-hidden />
        <h2 id="titulo-conversa" className="font-semibold">Conversa</h2>
        <Ajuda {...AJUDA.chamado.conversa} />
        {total > 0 && <Badge variant="secondary">{total}</Badge>}
        <Button variant="ghost" size="icon" className="ml-auto size-8" onClick={() => void carregar()} aria-label="Atualizar conversa">
          <RefreshCw className="size-4" />
        </Button>
      </header>

      <div className="max-h-[28rem] space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {!conversa && !erro && <p className="text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />Carregando…</p>}
        {erro && <p className="text-sm text-destructive">{erro}</p>}
        {conversa && total === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhuma mensagem ainda. Use este espaço para falar direto com {conversa.podeNotaInterna ? 'o solicitante' : 'a equipe técnica'}.
          </p>
        )}
        {conversa?.mensagens.map((m) => {
          const minha = m.autor.id === usuarioId;
          return (
            <article key={m.id} className={cn('flex flex-col gap-1', minha ? 'items-end' : 'items-start')}>
              <div className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{minha ? 'Você' : m.autor.nome}</span>
                {m.autor.equipe && !minha && <Badge variant="outline" className="h-4 px-1 text-[10px]">Equipe técnica</Badge>}
                <span>· {quando(m.criadoEm)}</span>
              </div>
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words',
                  m.interna
                    ? 'border border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100'
                    : minha ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted',
                )}
              >
                {m.interna && (
                  <span className="mb-1 flex items-center gap-1 text-xs font-medium"><Lock className="size-3" /> Nota interna · o solicitante não vê</span>
                )}
                {m.texto}
              </div>
              {m.anexos.length > 0 && <ListaAnexos anexos={m.anexos} tamanho="sm" />}
            </article>
          );
        })}
        <div ref={fim} />
      </div>

      {conversa && (conversa.podeEnviar ? (
        <form
          className="space-y-2 border-t p-3"
          onSubmit={(e) => { e.preventDefault(); void enviar(); }}
        >
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(); } }}
            placeholder={interna ? 'Nota para a equipe (o solicitante não vê)…' : 'Escreva uma mensagem…'}
            maxLength={5000}
            rows={2}
            className={cn('min-h-16 resize-y', interna && 'border-amber-400 focus-visible:ring-amber-400/40')}
            aria-label="Mensagem"
            disabled={enviando}
          />
          <SeletorArquivos arquivos={arquivos} onChange={setArquivos} compacto desabilitado={enviando} />
          <div className="flex flex-wrap items-center gap-3">
            {conversa.podeNotaInterna && (
              <div className="flex items-center gap-2">
                <Switch id={`interna-${ordemId}`} checked={interna} onCheckedChange={setInterna} disabled={enviando} />
                <Label htmlFor={`interna-${ordemId}`} className="text-sm font-normal">Nota interna</Label>
                <Ajuda {...AJUDA.chamado.notaInterna} />
              </div>
            )}
            <span className="hidden text-xs text-muted-foreground sm:inline">Ctrl + Enter envia</span>
            <Button type="submit" size="sm" className="ml-auto" disabled={!texto.trim() || enviando}>
              {enviando ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Enviar
            </Button>
          </div>
        </form>
      ) : (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">Chamado concluído — a conversa está encerrada.</p>
      ))}
    </section>
  );
}
