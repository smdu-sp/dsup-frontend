'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, FileText, Loader2, Paperclip, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formataTamanho, LIMITE_ANEXO_BYTES, LIMITE_ANEXOS_POR_ENVIO, TIPOS_ACEITOS } from '@/lib/anexos-limites';
import { ehReduzivel, reduzirImagem } from '@/lib/reduzir-imagem';
import * as anexoServices from '@/shared/services/anexo.services';
import type { IAnexoResumo } from '@/shared/services/mensagem.services';

const TIPOS = new Set(TIPOS_ACEITOS.split(','));
/** Foto grande demais até para tentar reduzir no aparelho (memória do celular). */
const LIMITE_ANTES_DE_REDUZIR = 50 * 1024 * 1024;

/** Envia um arquivo por vez (cada um com seu erro); devolve o que deu certo. */
export async function enviarArquivos(ordemId: string, arquivos: File[], mensagemId?: string) {
  const enviados: IAnexoResumo[] = [];
  const erros: string[] = [];
  for (const arquivo of arquivos) {
    const formulario = new FormData();
    formulario.set('ordem_id', ordemId);
    if (mensagemId) formulario.set('mensagem_id', mensagemId);
    formulario.set('arquivo', arquivo);
    const resultado = await anexoServices.enviarAnexo(formulario);
    if (resultado.ok) enviados.push(resultado.data);
    else erros.push(`${arquivo.name}: ${resultado.error}`);
  }
  return { enviados, erros };
}

function Previa({ arquivo }: { arquivo: File }) {
  const imagem = useRef<HTMLImageElement>(null);
  const ehImagem = arquivo.type.startsWith('image/');
  // A URL é criada e revogada no mesmo efeito (no Strict Mode o efeito roda
  // duas vezes; uma URL criada fora dele seria revogada e a prévia quebraria).
  useEffect(() => {
    if (!ehImagem || !imagem.current) return;
    const url = URL.createObjectURL(arquivo);
    imagem.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [arquivo, ehImagem]);
  if (!ehImagem) return <FileText className="size-5 text-muted-foreground" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={imagem} alt="" className="size-9 rounded bg-muted object-cover" />;
}

/**
 * Escolha de fotos/PDFs antes do envio. A validação aqui é só para avisar
 * cedo — o servidor confere de novo (tipo pelo conteúdo, tamanho, limite).
 */
export function SeletorArquivos({
  arquivos, onChange, limite = LIMITE_ANEXOS_POR_ENVIO, compacto = false, desabilitado = false,
}: {
  arquivos: File[];
  onChange: (arquivos: File[]) => void;
  limite?: number;
  compacto?: boolean;
  desabilitado?: boolean;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [preparando, setPreparando] = useState(false);
  const bloqueado = desabilitado || preparando;

  /** Reduz as fotos no aparelho (lib/reduzir-imagem) e confere tipo e tamanho. */
  async function adicionar(lista: FileList | null) {
    if (!lista?.length) return;
    const escolhidos = Array.from(lista);
    if (entrada.current) entrada.current.value = '';
    if (camera.current) camera.current.value = '';
    setPreparando(true);
    const novos: File[] = [];
    try {
      for (const original of escolhidos) {
        if (!TIPOS.has(original.type) && !ehReduzivel(original)) {
          toast.error(`${original.name}: envie fotos (JPG, PNG, WEBP...) ou PDF.`);
          continue;
        }
        if (original.size > LIMITE_ANTES_DE_REDUZIR) {
          toast.error(`${original.name}: arquivo grande demais.`);
          continue;
        }
        const arquivo = await reduzirImagem(original);
        if (!TIPOS.has(arquivo.type)) toast.error(`${original.name}: não foi possível ler esta foto. Tente enviar em JPG ou PNG.`);
        else if (arquivo.size > LIMITE_ANEXO_BYTES) toast.error(`${original.name}: o limite é 10 MB por arquivo.`);
        else novos.push(arquivo);
      }
    } finally {
      setPreparando(false);
    }
    const todos = [...arquivos, ...novos];
    if (todos.length > limite) toast.warning(`Você pode anexar até ${limite} arquivos por vez.`);
    onChange(todos.slice(0, limite));
  }

  /** Só em telas de toque (celular/tablet): abre direto a câmera traseira. */
  const botaoCamera = (
    <Button type="button" variant="outline" size={compacto ? 'sm' : 'default'} disabled={bloqueado}
      className={cn("hidden pointer-coarse:inline-flex", !compacto && "w-full")} onClick={() => camera.current?.click()}>
      <Camera className="size-4" /> Tirar foto
    </Button>
  );

  return (
    <div className="space-y-2">
      <input
        ref={entrada}
        type="file"
        multiple
        accept={TIPOS_ACEITOS}
        className="hidden"
        onChange={(e) => void adicionar(e.target.files)}
        aria-label="Selecionar arquivos"
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void adicionar(e.target.files)}
        aria-label="Tirar foto com a câmera"
      />
      {arquivos.length > 0 && (
        <ul className={cn('grid gap-2', compacto ? 'grid-cols-1 sm:grid-cols-2' : 'sm:grid-cols-2')}>
          {arquivos.map((arquivo, i) => (
            <li key={`${arquivo.name}-${arquivo.size}-${i}`} className="flex items-center gap-2 rounded-md border bg-muted/40 p-1.5 pr-1 text-sm">
              <span className="flex size-9 shrink-0 items-center justify-center"><Previa arquivo={arquivo} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{arquivo.name}</span>
                <span className="text-xs text-muted-foreground">{formataTamanho(arquivo.size)}</span>
              </span>
              <Button
                type="button" variant="ghost" size="icon" className="size-7" disabled={bloqueado}
                onClick={() => onChange(arquivos.filter((_, j) => j !== i))}
                aria-label={`Remover ${arquivo.name}`}
              >
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {preparando && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
          <Loader2 className="size-4 animate-spin" /> Preparando a foto…
        </p>
      )}
      {arquivos.length < limite && (
        compacto ? (
          <div className="flex flex-wrap items-center gap-1">
            <Button type="button" variant="ghost" size="sm" disabled={bloqueado} onClick={() => entrada.current?.click()}>
              <Paperclip className="size-4" /> Anexar
            </Button>
            {botaoCamera}
          </div>
        ) : (
          <div className="space-y-2">
          {botaoCamera}
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => entrada.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); void adicionar(e.dataTransfer.files); }}
            className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed p-5 text-sm text-muted-foreground transition hover:border-primary hover:bg-muted/40 disabled:opacity-50"
          >
            <Paperclip className="size-5" />
            <span><strong className="text-foreground">Clique para escolher</strong> ou arraste aqui</span>
            <span className="text-xs">Fotos ou PDF · até {limite} arquivos · 10 MB cada</span>
          </button>
          </div>
        )
      )}
    </div>
  );
}
