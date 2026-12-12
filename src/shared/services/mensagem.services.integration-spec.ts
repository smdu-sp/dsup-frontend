import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import * as mensagens from './mensagem.services';

jest.mock('@/shared/lib/getUsuarioAtual');
jest.mock('@/shared/lib/mail', () => ({ ...jest.requireActual('@/shared/lib/mail'), enviaEmail: jest.fn() }));
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { enviaEmail } from '@/shared/lib/mail';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);
const emails = enviaEmail as jest.Mock;
const destinatarios = () => emails.mock.calls.map((c) => c[2][0]);

describe('mensagem.services (integração)', () => {
  let seed: UsuariosSeed;
  let ordemId: string;

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
    emails.mockClear();
    const ordem = await prisma.ordem.create({
      data: {
        id: 'MSG-001', unidade_id: seed.unidade.id, andar: 8, sala: '801', tipo_id: seed.tipoChamado.id,
        solicitante_id: seed.usr.id, telefone: '1234', observacoes: 'Teste', status: 2,
      },
    });
    ordemId = ordem.id;
    await prisma.servico.create({ data: { ordem_id: ordemId, tecnico_id: seed.tec.id, status: 1 } });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('solicitante e técnico conversam; cada lado é avisado por e-mail', async () => {
    comoUsuario(seed.usr);
    const pergunta = await mensagens.enviarMensagem({ ordem_id: ordemId, texto: '  Que horas o técnico vem?  ' });
    expect(pergunta).toMatchObject({ ok: true, data: { texto: 'Que horas o técnico vem?', interna: false } });
    expect(destinatarios()).toEqual([seed.tec.email]);

    emails.mockClear();
    comoUsuario(seed.tec);
    await mensagens.enviarMensagem({ ordem_id: ordemId, texto: 'Às 14h.' });
    expect(destinatarios()).toEqual([seed.usr.email]);

    const conversa = await mensagens.listarConversa(ordemId);
    expect(conversa.ok && conversa.data.mensagens.map((m) => [m.texto, m.autor.equipe])).toEqual([
      ['Que horas o técnico vem?', false],
      ['Às 14h.', true],
    ]);
  });

  it('nota interna: só a equipe escreve e vê; solicitante não recebe aviso', async () => {
    comoUsuario(seed.adm);
    const nota = await mensagens.enviarMensagem({ ordem_id: ordemId, texto: 'Aguardando peça', interna: true });
    expect(nota.ok).toBe(true);
    expect(destinatarios()).toEqual([seed.tec.email]);

    comoUsuario(seed.usr);
    const vista = await mensagens.listarConversa(ordemId);
    expect(vista.ok && vista.data.mensagens).toHaveLength(0);
    expect(vista.ok && vista.data.podeNotaInterna).toBe(false);
    const tentativa = await mensagens.enviarMensagem({ ordem_id: ordemId, texto: 'Oi', interna: true });
    expect(tentativa).toEqual({ ok: false, error: 'Somente a equipe técnica pode escrever notas internas.' });

    comoUsuario(seed.tec2);
    const daEquipe = await mensagens.listarConversa(ordemId);
    expect(daEquipe.ok && daEquipe.data.mensagens.map((m) => m.interna)).toEqual([true]);
  });

  it('USR de outra unidade não vê nem escreve no chamado', async () => {
    const outra = await prisma.unidade.create({ data: { nome: 'Outra', sigla: 'OU', codigo: '777' } });
    const estranho = await prisma.usuario.create({ data: { nome: 'Fulano', login: 'fulano', email: 'f@example.com', unidade_id: outra.id } });
    comoUsuario(estranho);
    expect(await mensagens.listarConversa(ordemId)).toEqual({ ok: false, error: 'Chamado não encontrado.' });
    expect((await mensagens.enviarMensagem({ ordem_id: ordemId, texto: 'Oi' })).ok).toBe(false);
  });

  it('USR sem unidade só vê os próprios chamados', async () => {
    const semUnidade = await prisma.usuario.create({ data: { nome: 'Sem Unidade', login: 'semuni', email: 'su@example.com' } });
    comoUsuario(semUnidade);
    expect((await mensagens.listarConversa(ordemId)).ok).toBe(false);
  });

  it('recusa mensagem vazia e chamado concluído', async () => {
    comoUsuario(seed.usr);
    expect(await mensagens.enviarMensagem({ ordem_id: ordemId, texto: '   ' })).toEqual({ ok: false, error: 'Escreva a mensagem.' });
    await prisma.ordem.update({ where: { id: ordemId }, data: { status: 4 } });
    const r = await mensagens.enviarMensagem({ ordem_id: ordemId, texto: 'Depois de fechar' });
    expect(r.ok).toBe(false);
    const conversa = await mensagens.listarConversa(ordemId);
    expect(conversa.ok && conversa.data.podeEnviar).toBe(false);
  });

  it('o e-mail escapa o texto da mensagem', async () => {
    comoUsuario(seed.tec);
    await mensagens.enviarMensagem({ ordem_id: ordemId, texto: '<script>alert(1)</script>' });
    const corpo: string = emails.mock.calls[0][1];
    expect(corpo).not.toContain('<script>');
    expect(corpo).toContain('&lt;script&gt;');
  });
});
