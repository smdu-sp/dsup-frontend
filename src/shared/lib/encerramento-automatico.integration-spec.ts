import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import { OBS_SEM_AVALIACAO } from '@/lib/chamado';
import { encerrarSemAvaliacao } from './encerramento-automatico';

describe('encerramento automático sem avaliação (integração)', () => {
  let seed: UsuariosSeed;
  const agora = new Date('2026-12-17T06:00:00Z');
  const atras = (meses: number, dias = 0) => {
    const d = new Date(agora);
    d.setMonth(d.getMonth() - meses);
    d.setDate(d.getDate() - dias);
    return d;
  };

  async function aguardando(id: string, fim: Date | null, status = 3, statusServico = 2) {
    return prisma.ordem.create({
      data: {
        id, unidade_id: seed.unidade.id, andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '1',
        tipo_id: seed.tipoChamado.id, observacoes: 'Lâmpada', status, data_solicitacao: atras(8),
        servicos: { create: { tecnico_id: seed.tec.id, data_inicio: atras(8), data_fim: fim, status: statusServico } },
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

  it('conclui só os que esperam avaliação há 6 meses ou mais', async () => {
    await aguardando('0001-26', atras(6, 1));   // passou do prazo
    await aguardando('0002-26', atras(5, 20));  // ainda no prazo
    await aguardando('0003-26', atras(7), 2, 1); // em andamento: não mexe
    await aguardando('0004-26', null);           // serviço sem data de fim: não mexe

    const ids = await encerrarSemAvaliacao(agora);
    expect(ids).toEqual(['0001-26']);

    const encerrada = await prisma.ordem.findUniqueOrThrow({ where: { id: '0001-26' }, include: { servicos: true, historicoStatus: true } });
    expect(encerrada.status).toBe(4);
    expect(encerrada.servicos[0]).toMatchObject({ status: 3, observacao: OBS_SEM_AVALIACAO, avaliado_em: agora });
    expect(encerrada.historicoStatus).toEqual([expect.objectContaining({ status_anterior: 3, status_novo: 4, usuario_id: null })]);
    expect(await prisma.auditoria.count({ where: { entidade_id: '0001-26', acao: 'encerramento_automatico' } })).toBe(1);

    expect((await prisma.ordem.findUniqueOrThrow({ where: { id: '0002-26' } })).status).toBe(3);
    expect((await prisma.ordem.findUniqueOrThrow({ where: { id: '0003-26' } })).status).toBe(2);
    expect((await prisma.ordem.findUniqueOrThrow({ where: { id: '0004-26' } })).status).toBe(3);
  });

  it('rodar de novo (ou em paralelo) não encerra duas vezes', async () => {
    await aguardando('0001-26', atras(9));
    const [a, b] = await Promise.all([encerrarSemAvaliacao(agora), encerrarSemAvaliacao(agora)]);
    expect([...a, ...b]).toEqual(['0001-26']);
    expect(await encerrarSemAvaliacao(agora)).toEqual([]);
    expect(await prisma.historicoStatus.count({ where: { ordem_id: '0001-26' } })).toBe(1);
    expect(await prisma.auditoria.count({ where: { entidade_id: '0001-26' } })).toBe(1);
  });
});
