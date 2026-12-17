import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import { dados, erro } from '@/shared/lib/testUtils/resultado';
import * as rotinas from './rotina.services';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);

describe('rotina.services (integração)', () => {
  let seed: UsuariosSeed;
  const ID = 'encerramento_sem_avaliacao';

  async function aguardando(id: string, mesesAtras: number) {
    const fim = new Date();
    fim.setMonth(fim.getMonth() - mesesAtras);
    await prisma.ordem.create({
      data: {
        id, unidade_id: seed.unidade.id, andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '1',
        tipo_id: seed.tipoChamado.id, observacoes: 'x', status: 3, data_solicitacao: fim,
        servicos: { create: { tecnico_id: seed.tec.id, data_inicio: fim, data_fim: fim, status: 2 } },
      },
    });
  }

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('só DEV vê e roda as rotinas', async () => {
    comoUsuario(seed.adm);
    expect(erro(await rotinas.listar())).toMatch(/permissão/);
    expect(erro(await rotinas.executar(ID))).toMatch(/permissão/);
  });

  it('mostra a prévia sem alterar nada e, ao rodar, encerra e registra a execução', async () => {
    await aguardando('0001-26', 7);
    await aguardando('0002-26', 2);
    comoUsuario(seed.dev);

    const [rotina] = dados(await rotinas.listar());
    expect(rotina).toMatchObject({ id: ID, previa: { total: 1, itens: [expect.objectContaining({ id: '0001-26' })] }, execucoes: [] });
    expect((await prisma.ordem.findUniqueOrThrow({ where: { id: '0001-26' } })).status).toBe(3);

    const exec = dados(await rotinas.executar(ID));
    expect(exec).toMatchObject({ origem: 'manual', total: 1, ids: ['0001-26'], erro: null });
    expect((await prisma.ordem.findUniqueOrThrow({ where: { id: '0001-26' } })).status).toBe(4);
    expect((await prisma.ordem.findUniqueOrThrow({ where: { id: '0002-26' } })).status).toBe(3);

    const [depois] = dados(await rotinas.listar());
    expect(depois.previa.total).toBe(0);
    expect(depois.execucoes).toEqual([expect.objectContaining({ origem: 'manual', usuario: seed.dev.nome, total: 1, ids: ['0001-26'] })]);
  });

  it('recusa rotina desconhecida', async () => {
    comoUsuario(seed.dev);
    expect(erro(await rotinas.executar('nao-existe'))).toMatch(/não encontrada/);
  });
});
