'use client';

import { useState } from 'react';
import { Download, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { formataTamanho } from '@/lib/anexos-limites';
import { cn } from '@/lib/utils';
import type { IAnexoResumo } from '@/shared/services/mensagem.services';

const url = (id: string, extra = '') => `/api/anexos/${id}${extra}`;

/** Miniaturas das fotos (abrem ampliadas) e PDFs (abrem em nova aba). */
export function ListaAnexos({
  anexos, onRemover, tamanho = 'md',
}: {
  anexos: IAnexoResumo[];
  onRemover?: (anexo: IAnexoResumo) => void;
  tamanho?: 'sm' | 'md';
}) {
  const [aberto, setAberto] = useState<IAnexoResumo | null>(null);
  if (anexos.length === 0) return null;
  const lado = tamanho === 'sm' ? 'size-16' : 'size-24';

  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {anexos.map((anexo) => (
          <li key={anexo.id} className="group relative">
            {anexo.mime.startsWith('image/') ? (
              <button
                type="button"
                onClick={() => setAberto(anexo)}
                className={cn('overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring', lado)}
                title={anexo.nome_original}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url(anexo.id, anexo.temMiniatura ? '?mini=1' : '')} alt={anexo.nome_original} className="size-full object-cover" loading="lazy" />
              </button>
            ) : (
              <a
                href={url(anexo.id)}
                target="_blank"
                rel="noopener"
                className={cn('flex flex-col items-center justify-center gap-1 rounded-md border bg-muted/50 p-1 text-center text-[11px] leading-tight hover:bg-muted', lado)}
                title={anexo.nome_original}
              >
                <FileText className="size-6 text-muted-foreground" aria-hidden />
                <span className="line-clamp-2 break-all">{anexo.nome_original}</span>
              </a>
            )}
            {onRemover && (
              <Button
                type="button" size="icon" variant="destructive"
                className="absolute -right-1.5 -top-1.5 size-6 rounded-full opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
                onClick={() => onRemover(anexo)}
                aria-label={`Remover ${anexo.nome_original}`}
              >
                <Trash2 className="size-3" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Dialog open={!!aberto} onOpenChange={(v) => !v && setAberto(null)}>
        <DialogContent className="max-w-[min(95vw,64rem)] gap-3 p-3 sm:max-w-[min(95vw,64rem)]">
          <DialogTitle className="truncate pr-8 text-sm">{aberto?.nome_original}</DialogTitle>
          <DialogDescription className="sr-only">Foto anexada ao chamado</DialogDescription>
          {aberto && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url(aberto.id)} alt={aberto.nome_original} className="max-h-[75vh] w-full rounded object-contain" />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{formataTamanho(aberto.tamanho)}</span>
                <Button asChild size="sm" variant="outline">
                  <a href={url(aberto.id, '?baixar=1')}><Download className="size-4" /> Baixar</a>
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
