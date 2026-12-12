import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import { lerArquivo } from '@/shared/lib/anexos';
import * as anexos from './anexo.services';
import * as mensagens from './mensagem.services';

jest.mock('@/shared/lib/getUsuarioAtual');
jest.mock('@/shared/lib/mail', () => ({ ...jest.requireActual('@/shared/lib/mail'), enviaEmail: jest.fn() }));
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);

/** Foto 3000x2000 com EXIF de GPS, como as de celular. */
const fotoComGps = () => sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#3366aa' } })
  .withExif({ IFD0: { Make: 'Celular' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 32/1 0/1' } })
  .jpeg()
  .toBuffer();

function formulario(ordem_id: string, conteudo: Buffer, nome: string, tipo: string, mensagem_id?: string) {
  const f = new FormData();
  f.set('ordem_id', ordem_id);
  if (mensagem_id) f.set('mensagem_id', mensagem_id);
  f.set('arquivo', new File([new Uint8Array(conteudo)], nome, { type: tipo }));
  return f;
}

describe('anexo.services (integração)', () => {
  let seed: UsuariosSeed;
  let ordemId: string;
  let pasta: string;

  beforeAll(async () => {
    pasta = await mkdtemp(path.join(os.tmpdir(), 'dsup-anexos-'));
    process.env.UPLOAD_DIR = pasta;
  });

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
    const ordem = await prisma.ordem.create({
      data: {
        id: 'ANX-001', unidade_id: seed.unidade.id, andar: 8, sala: '801', tipo_id: seed.tipoChamado.id,
        solicitante_id: seed.usr.id, telefone: '1234', observacoes: 'Teste',
      },
    });
    ordemId = ordem.id;
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
    await rm(pasta, { recursive: true, force: true });
  });

  it('converte foto para AVIF ≤ 2048px, sem EXIF/GPS, com miniatura', async () => {
    comoUsuario(seed.usr);
    const r = await anexos.enviarAnexo(formulario(ordemId, await fotoComGps(), 'IMG_0001.JPG', 'image/jpeg'));
    expect(r).toMatchObject({ ok: true, data: { nome_original: 'IMG_0001.avif', mime: 'image/avif', temMiniatura: true } });

    const gravado = await prisma.anexo.findFirstOrThrow({ where: { ordem_id: ordemId } });
    expect(gravado.caminho).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]+\.avif$/);
    const meta = await sharp(await lerArquivo(gravado.caminho)).metadata();
    expect(meta.format).toBe('heif');
    expect(Math.max(meta.width!, meta.height!)).toBe(2048);
    expect(meta.exif).toBeUndefined();
    const mini = await sharp(await lerArquivo(gravado.miniatura!)).metadata();
    expect(Math.max(mini.width!, mini.height!)).toBe(400);
  });

  it('guarda PDF como veio e recusa arquivo que não é foto nem PDF (pelo conteúdo)', async () => {
    comoUsuario(seed.usr);
    const pdf = Buffer.from('%PDF-1.4\n%fake\n');
    const ok = await anexos.enviarAnexo(formulario(ordemId, pdf, 'orcamento.pdf', 'application/pdf'));
    expect(ok).toMatchObject({ ok: true, data: { mime: 'application/pdf', nome_original: 'orcamento.pdf' } });

    const disfarçado = await anexos.enviarAnexo(formulario(ordemId, Buffer.from('MZ executável'), 'foto.jpg', 'image/jpeg'));
    expect(disfarçado.ok).toBe(false);
    expect(await prisma.anexo.count()).toBe(1);
  });

  it('quem não vê o chamado não anexa nem lista', async () => {
    const outra = await prisma.unidade.create({ data: { nome: 'Outra', sigla: 'OU', codigo: '777' } });
    const estranho = await prisma.usuario.create({ data: { nome: 'Fulano', login: 'fulano', email: 'f@example.com', unidade_id: outra.id } });
    comoUsuario(estranho);
    const r = await anexos.enviarAnexo(formulario(ordemId, Buffer.from('%PDF-1.4'), 'a.pdf', 'application/pdf'));
    expect(r).toEqual({ ok: false, error: 'Chamado não encontrado.' });
    expect((await anexos.listarAnexos(ordemId)).ok).toBe(false);
  });

  it('anexo de mensagem fica fora da lista do chamado; só o autor anexa à própria mensagem', async () => {
    comoUsuario(seed.tec);
    const msg = await mensagens.enviarMensagem({ ordem_id: ordemId, texto: 'Foto do quadro' });
    if (!msg.ok) throw new Error(msg.error);

    comoUsuario(seed.usr);
    const alheia = await anexos.enviarAnexo(formulario(ordemId, Buffer.from('%PDF-1.4'), 'a.pdf', 'application/pdf', msg.data.id));
    expect(alheia.ok).toBe(false);

    comoUsuario(seed.tec);
    const propria = await anexos.enviarAnexo(formulario(ordemId, Buffer.from('%PDF-1.4'), 'a.pdf', 'application/pdf', msg.data.id));
    expect(propria.ok).toBe(true);
    const lista = await anexos.listarAnexos(ordemId);
    expect(lista.ok && lista.data).toHaveLength(0);
    const conversa = await mensagens.listarConversa(ordemId);
    expect(conversa.ok && conversa.data.mensagens[0].anexos).toHaveLength(1);
  });

  it('remover: autor remove o próprio (apaga o arquivo do disco); outro USR não', async () => {
    comoUsuario(seed.usr);
    const r = await anexos.enviarAnexo(formulario(ordemId, await fotoComGps(), 'f.jpg', 'image/jpeg'));
    if (!r.ok) throw new Error(r.error);
    const gravado = await prisma.anexo.findUniqueOrThrow({ where: { id: r.data.id } });

    comoUsuario(seed.tec);
    expect((await anexos.removerAnexo(r.data.id)).ok).toBe(false);

    comoUsuario(seed.usr);
    expect(await anexos.removerAnexo(r.data.id)).toEqual({ ok: true, data: undefined });
    expect(await prisma.anexo.count()).toBe(0);
    const restantes = await readdir(path.join(pasta, path.dirname(gravado.caminho)));
    expect(restantes.some((f) => gravado.caminho.endsWith(f))).toBe(false);
    expect(await prisma.auditoria.count({ where: { entidade: 'anexo', acao: 'remover' } })).toBe(1);
  });
});
