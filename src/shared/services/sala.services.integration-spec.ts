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

  it('cria várias salas de um andar ignorando repetidas, sempre no padrão (maiúsculas, "201A")', async () => {
    await andares(8);
    const r = await salas.criarVarias(8, ['801', '802', ' copa ', 'Copa', '801']);
    expect(r).toEqual({ ok: true, data: { criadas: 3, ignoradas: 2 } });
    const r2 = await salas.criarVarias(8, ['COPA', '803']);
    expect(r2).toEqual({ ok: true, data: { criadas: 1, ignoradas: 1 } });
    expect((await salas.listar()).map((s) => s.nome)).toEqual(['801', '802', '803', 'COPA']);
    const r3 = await salas.criarVarias(8, ['804-a', 'Sala 805 b', 'sala de reunião', '804A']);
    expect(r3).toEqual({ ok: true, data: { criadas: 3, ignoradas: 1 } });
    expect((await salas.listar()).map((s) => s.nome)).toEqual(expect.arrayContaining(['804A', '805B', 'SALA DE REUNIÃO']));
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
    expect(sugestoes.find((s) => s.andar === 21 && s.nome === 'COPA')?.totalChamados).toBe(2);
    expect(sugestoes).toHaveLength(5);
    await andares(21);
    // O andar 19 ainda não está cadastrado: entra junto com a sala.
    const r191 = await salas.cadastrarSugestao(19, '191A');
    expect(r191).toEqual({ ok: true, data: { chamadosVinculados: 3 } });

    const r = await salas.cadastrarSugestao(21, 'COPA');
    expect(r).toEqual({ ok: true, data: { chamadosVinculados: 2 } });
    expect(await prisma.ordemSala.count({ where: { ordem_id: { in: ['L-1', 'L-2', 'L-3'] } } })).toBe(2);
    const l2 = await prisma.ordem.findUnique({ where: { id: 'L-2' } });
    expect(l2?.sala).toBe('copa ');
    expect(l2?.sala_id).not.toBeNull();
    expect((await prisma.ordem.findUnique({ where: { id: 'L-4' } }))?.sala_id).toBeNull();
    expect((await salas.sugestoesLegado()).some((s) => s.andar === 21 && s.nome.toLowerCase() === 'copa')).toBe(false);
    expect((await salas.cadastrarSugestao(21, 'copa')).ok).toBe(false);
    expect((await salas.listarAndares()).map((a) => a.numero)).toEqual([19, 21]);
  });

  describe('padronização e unificação', () => {
    const base = () => ({ unidade_id: seed.unidade.id, solicitante_id: seed.usr.id, observacoes: 'x' });
    const sala = (andar: number, nome: string) => prisma.sala.create({ data: { andar, nome } });
    const ordem = (id: string, s: { id: string; andar: number; nome: string }, texto = s.nome, andarTexto = s.andar) =>
      prisma.ordem.create({ data: { ...base(), id, andar: andarTexto, sala: texto, sala_id: s.id, salas: { create: { sala_id: s.id } } } });

    it('propõe nome no padrão, andar pelo número e une as repetidas', async () => {
      await andares(8, 17, 22);
      const s8 = await sala(8, '171-a');
      const s17 = await sala(17, '171A');
      const s17b = await sala(17, 'Sala 171A');
      const copa = await sala(22, 'Copa');
      const ok = await sala(8, '82');
      const s22 = await sala(22, '22'); // "22" indicaria o andar 2, que não existe: fica onde está.
      await ordem('P-1', s8);
      await ordem('P-2', s17);
      await ordem('P-3', s17);
      await ordem('P-4', copa);
      await ordem('P-5', ok, '82 ', 8);

      const propostas = await salas.propostaPadronizacao();
      const p171 = propostas.find((p) => p.nome === '171A')!;
      expect(p171).toMatchObject({ andar: 17, chamadosAtualizados: 1 });
      expect(p171.salas.map((s) => s.id).sort()).toEqual([s8.id, s17.id, s17b.id].sort());
      expect(p171.motivos).toEqual(expect.arrayContaining(['nome', 'andar', 'repetida']));
      expect(propostas.find((p) => p.nome === 'COPA')).toMatchObject({ andar: 22, motivos: ['nome'], chamadosAtualizados: 1 });
      // Sala certa, mas com o texto do chamado diferente ("82 ").
      expect(propostas.find((p) => p.nome === '82')).toMatchObject({ motivos: ['texto'], chamadosAtualizados: 1 });
      expect(propostas.some((p) => p.salas.some((s) => s.id === s22.id))).toBe(false);
    });

    it('unifica: fica a sala com mais chamados, os chamados vêm junto com o texto atualizado e o antigo vai para a auditoria', async () => {
      await andares(8, 17);
      const s8 = await sala(8, '171-a');
      const s17 = await sala(17, '171A');
      await ordem('U-1', s8);
      await ordem('U-2', s17);
      await ordem('U-3', s17);

      const r = await salas.unificar({ salaIds: [s8.id, s17.id], andar: 17, nome: '171a' });
      expect(r).toEqual({ ok: true, data: { salasUnidas: 1, chamadosAtualizados: 1 } });
      const restantes = await prisma.sala.findMany();
      expect(restantes).toEqual([expect.objectContaining({ id: s17.id, andar: 17, nome: '171A' })]);
      const u1 = await prisma.ordem.findUnique({ where: { id: 'U-1' } });
      expect(u1).toMatchObject({ sala_id: s17.id, andar: 17, sala: '171A' });

      const aud = await prisma.auditoria.findFirst({ where: { entidade: 'sala', acao: 'unificar' } });
      const antes = JSON.parse(aud!.valor_anterior!);
      expect(antes.chamados).toEqual([{ id: 'U-1', andar: 8, sala: '171-a' }]);
      expect(antes.salas).toHaveLength(2);
    });

    it('une com uma sala que já tem o nome no andar de destino, mesmo fora da lista', async () => {
      await andares(8, 17);
      const s8 = await sala(8, '173b');
      const s17 = await sala(17, '173 B');
      const r = await salas.unificar({ salaIds: [s8.id], andar: 17, nome: '173B' });
      expect(r.ok && r.data.salasUnidas).toBe(1);
      expect((await prisma.sala.findMany()).map((s) => [s.andar, s.nome])).toEqual([[17, '173B']]);
      void s17;
    });

    it('só maiúsculas: renomeia mesmo quando o MySQL acha os nomes iguais', async () => {
      await andares(22);
      const copa = await sala(22, 'copa');
      await ordem('C-1', copa);
      const r = await salas.unificar({ salaIds: [copa.id], andar: 22, nome: 'copa' });
      expect(r).toEqual({ ok: true, data: { salasUnidas: 0, chamadosAtualizados: 1 } });
      expect((await prisma.sala.findUnique({ where: { id: copa.id } }))?.nome).toBe('COPA');
      expect((await prisma.ordem.findUnique({ where: { id: 'C-1' } }))?.sala).toBe('COPA');
    });

    it('editar sala atualiza o texto dos chamados e recusa nome repetido no andar', async () => {
      await andares(19);
      const a = await sala(19, '191A');
      await sala(19, '191B');
      await ordem('E-1', a, '191-a');
      expect((await salas.atualizar(a.id, { andar: 19, nome: '191 b' })).ok).toBe(false);
      expect(await salas.atualizar(a.id, { andar: 19, nome: '191c' })).toEqual({ ok: true, data: undefined });
      expect((await prisma.ordem.findUnique({ where: { id: 'E-1' } }))?.sala).toBe('191C');
    });

    it('recusa andar inativo, sala inexistente e quem não é ADM', async () => {
      await andares(8);
      const s = await sala(8, '81');
      await prisma.andar.update({ where: { numero: 8 }, data: { status: false } });
      expect((await salas.unificar({ salaIds: [s.id], andar: 8, nome: '81' })).ok).toBe(false);
      await prisma.andar.update({ where: { numero: 8 }, data: { status: true } });
      expect(await salas.unificar({ salaIds: [s.id, 'nao-existe'], andar: 8, nome: '81' })).toEqual({ ok: false, error: 'Alguma sala escolhida não existe mais. Atualize a página.' });
      comoUsuario(seed.tec);
      expect((await salas.unificar({ salaIds: [s.id], andar: 8, nome: '81' })).ok).toBe(false);
      expect(await salas.propostaPadronizacao()).toEqual([]);
    });

    it('propõe separar quando o nome tem mais de uma sala', async () => {
      await andares(8);
      const varias = await sala(8, '83B e 84');
      const s84 = await sala(8, '84');
      await ordem('V-1', varias);
      const propostas = await salas.propostaPadronizacao();
      expect(propostas.find((p) => p.salas[0].id === varias.id)).toMatchObject({ andar: 8, nome: '83B, 84', motivos: ['varias'], chamadosAtualizados: 1 });
      expect(propostas.some((p) => p.salas.some((s) => s.id === s84.id))).toBe(false);
    });

    it('separa: cria as que faltam, reaproveita as que existem e liga os chamados a todas', async () => {
      await andares(8);
      const varias = await sala(8, '83B e 84');
      const s84 = await sala(8, '84');
      await ordem('V-1', varias);
      await ordem('V-2', s84);
      const r = await salas.separar({ salaId: varias.id, andar: 8, nomes: ['83b', '84'] });
      expect(r).toEqual({ ok: true, data: { salasCriadas: 1, chamadosAtualizados: 1 } });
      const restantes = await prisma.sala.findMany({ orderBy: { nome: 'asc' } });
      expect(restantes.map((s) => s.nome)).toEqual(['83B', '84']);
      const v1 = await prisma.ordem.findUniqueOrThrow({ where: { id: 'V-1' }, include: { salas: true } });
      const s83b = restantes.find((s) => s.nome === '83B')!;
      expect(v1).toMatchObject({ sala_id: s83b.id, andar: 8, sala: '83B, 84' });
      expect(v1.salas.map((l) => l.sala_id).sort()).toEqual([s83b.id, s84.id].sort());
      const aud = await prisma.auditoria.findFirst({ where: { entidade: 'sala', acao: 'separar' } });
      expect(JSON.parse(aud!.valor_anterior!).chamados).toEqual([{ id: 'V-1', andar: 8, sala: '83B e 84' }]);
      // A sala que ficou com dois chamados conta os dois.
      expect((await salas.listar()).find((s) => s.id === s84.id)?.totalChamados).toBe(2);
    });

    it('unir uma sala de chamado com várias salas mantém as outras e refaz o texto', async () => {
      await andares(8);
      const a = await sala(8, '83B');
      const b = await sala(8, '84');
      const dup = await sala(8, 'Sala 84');
      await prisma.ordem.create({ data: { ...base(), id: 'M-1', andar: 8, sala: '83B, Sala 84', sala_id: a.id, salas: { create: [{ sala_id: a.id }, { sala_id: dup.id }] } } });
      await ordem('M-2', b);
      const r = await salas.unificar({ salaIds: [b.id, dup.id], andar: 8, nome: '84' });
      expect(r.ok).toBe(true);
      const m1 = await prisma.ordem.findUniqueOrThrow({ where: { id: 'M-1' }, include: { salas: true } });
      expect(m1).toMatchObject({ sala_id: a.id, sala: '83B, 84' });
      expect(m1.salas.map((l) => l.sala_id).sort()).toEqual([a.id, b.id].sort());
    });

    it('cadastrar sugestão com mais de uma sala cria as duas e liga os chamados', async () => {
      await andares(8);
      await prisma.ordem.create({ data: { ...base(), id: 'S-1', andar: 8, sala: '83B e 84' } });
      expect(await salas.cadastrarSugestao(8, '83B e 84')).toEqual({ ok: true, data: { chamadosVinculados: 1 } });
      expect((await prisma.sala.findMany({ orderBy: { nome: 'asc' } })).map((s) => s.nome)).toEqual(['83B', '84']);
      expect(await prisma.ordemSala.count({ where: { ordem_id: 'S-1' } })).toBe(2);
    });

    it('não une num nome com mais de uma sala', async () => {
      await andares(8);
      const s = await sala(8, '81');
      expect(await salas.unificar({ salaIds: [s.id], andar: 8, nome: '81 e 82' })).toMatchObject({ ok: false, error: expect.stringMatching(/Separar/) });
    });
  });
});
