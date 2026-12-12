import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import * as salas from './sala.services';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);

describe('sala.services (integração)', () => {
  let seed: UsuariosSeed;

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
    comoUsuario(seed.adm);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  const andares = (...numeros: number[]) => prisma.andar.createMany({ data: numeros.map((numero) => ({ numero })) });

  it('cadastra andares sem repetir e lista com a contagem de salas', async () => {
    expect((await salas.criarAndar(3)).ok).toBe(true);
    expect(await salas.criarAndar(3)).toEqual({ ok: false, error: 'O andar 3 já está cadastrado.' });
    expect((await salas.criarAndar(99)).ok).toBe(false);
    expect((await salas.criarAndar(0)).ok).toBe(true);
    await salas.criarVarias(3, ['301', '302']);
    expect((await salas.listarAndares()).map((a) => [a.numero, a.totalSalas])).toEqual([[0, 0], [3, 2]]);
  });

  it('sala só entra em andar cadastrado e ativo', async () => {
    expect(await salas.criarVarias(5, ['501'])).toEqual({ ok: false, error: 'O andar 5 não está cadastrado. Cadastre o andar primeiro.' });
    const r = await salas.criarAndar(5);
    const andar = r.ok ? r.data : null;
    await salas.alterarStatusAndar(andar!.id, false);
    expect((await salas.criarVarias(5, ['501'])).ok).toBe(false);
    await salas.alterarStatusAndar(andar!.id, true);
    expect((await salas.criarVarias(5, ['501'])).ok).toBe(true);
    const [s501] = await salas.listar();
    expect((await salas.atualizar(s501.id, { andar: 6, nome: '501' })).ok).toBe(false);
  });

  it('andar desativado tira as salas dele da abertura de chamado', async () => {
    await andares(2, 3);
    await salas.criarVarias(2, ['201']);
    await salas.criarVarias(3, ['301']);
    const a2 = (await salas.listarAndares()).find((a) => a.numero === 2)!;
    await salas.alterarStatusAndar(a2.id, false);
    expect((await salas.listarAtivas()).map((s) => s.nome)).toEqual(['301']);
    comoUsuario(seed.usr);
    expect((await salas.criarAndar(9)).ok).toBe(false);
    expect((await salas.alterarStatusAndar(a2.id, true)).ok).toBe(false);
  });

  it('cria várias salas de um andar ignorando repetidas (sem diferenciar maiúsculas)', async () => {
    await andares(8);
    const r = await salas.criarVarias(8, ['801', '802', ' copa ', 'Copa', '801']);
    expect(r).toEqual({ ok: true, data: { criadas: 3, ignoradas: 2 } });
    const r2 = await salas.criarVarias(8, ['COPA', '803']);
    expect(r2).toEqual({ ok: true, data: { criadas: 1, ignoradas: 1 } });
    expect((await salas.listar()).map((s) => s.nome)).toEqual(['801', '802', '803', 'copa']);
  });

  it('valida andar e nome', async () => {
    await andares(3);
    expect((await salas.criarVarias(99, ['x'])).ok).toBe(false);
    expect((await salas.criarVarias(3, ['  '])).ok).toBe(false);
  });

  it('USR não gerencia salas, mas lista as ativas para abrir chamado', async () => {
    await andares(2);
    await salas.criarVarias(2, ['201', '202']);
    const [s201] = await salas.listar();
    await salas.alterarStatus(s201.id, false);
    comoUsuario(seed.usr);
    expect((await salas.criarVarias(2, ['203'])).ok).toBe(false);
    expect(await salas.listar()).toEqual([]);
    expect((await salas.listarAtivas()).map((s) => s.nome)).toEqual(['202']);
  });

  it('sugere locais dos chamados antigos e, ao cadastrar, vincula esses chamados sem mudar o texto', async () => {
    const base = { unidade_id: seed.unidade.id, solicitante_id: seed.usr.id, observacoes: 'x' };
    await prisma.ordem.createMany({
      data: [
        { ...base, id: 'L-1', andar: 21, sala: 'Copa' },
        { ...base, id: 'L-2', andar: 21, sala: 'copa ' },
        { ...base, id: 'L-3', andar: 21, sala: '212' },
        { ...base, id: 'L-4', andar: 8, sala: 'Copa' },
        { ...base, id: 'L-5', andar: 19, sala: '191-A' },
        { ...base, id: 'L-6', andar: 19, sala: '191a' },
        { ...base, id: 'L-7', andar: 19, sala: '191A' },
        { ...base, id: 'L-8', andar: 19, sala: '191B' },
      ],
    });
    const sugestoes = await salas.sugestoesLegado();
    // "191-A", "191a" e "191A" são a mesma sala; "191B" é outra.
    expect(sugestoes[0]).toMatchObject({ andar: 19, totalChamados: 3 });
    expect(sugestoes.find((s) => s.andar === 21 && s.nome === 'Copa')?.totalChamados).toBe(2);
    expect(sugestoes).toHaveLength(5);
    await andares(21);
    // O andar 19 ainda não está cadastrado: entra junto com a sala.
    const r191 = await salas.cadastrarSugestao(19, '191A');
    expect(r191).toEqual({ ok: true, data: { chamadosVinculados: 3 } });

    const r = await salas.cadastrarSugestao(21, 'Copa');
    expect(r).toEqual({ ok: true, data: { chamadosVinculados: 2 } });
    const l2 = await prisma.ordem.findUnique({ where: { id: 'L-2' } });
    expect(l2?.sala).toBe('copa ');
    expect(l2?.sala_id).not.toBeNull();
    expect((await prisma.ordem.findUnique({ where: { id: 'L-4' } }))?.sala_id).toBeNull();
    expect((await salas.sugestoesLegado()).some((s) => s.andar === 21 && s.nome.toLowerCase() === 'copa')).toBe(false);
    expect((await salas.cadastrarSugestao(21, 'COPA')).ok).toBe(false);
    expect((await salas.listarAndares()).map((a) => a.numero)).toEqual([19, 21]);
  });
});
