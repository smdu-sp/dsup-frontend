import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import * as ordemServices from './ordem.services';
import { dados, erro } from '@/shared/lib/testUtils/resultado';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const mockedGetUsuarioAtual = getUsuarioAtual as jest.MockedFunction<typeof getUsuarioAtual>;

describe('ordem.services (integração, porta do Nest para Prisma direto)', () => {
  let seed: UsuariosSeed;
  let sala801: Awaited<ReturnType<typeof prisma.sala.create>>;
  let sala1904: Awaited<ReturnType<typeof prisma.sala.create>>;

  const dtoBase = () => ({
    sala_ids: [sala801.id],
    tipo_id: seed.tipoChamado.id,
    observacoes: 'Tomada não funciona',
    telefone: '11999999999',
  });

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
    await prisma.andar.createMany({ data: [{ numero: 8 }, { numero: 19 }] });
    sala801 = await prisma.sala.create({ data: { andar: 8, nome: '801' } });
    sala1904 = await prisma.sala.create({ data: { andar: 19, nome: '1904' } });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe('criar', () => {
    it('cria uma ordem com id gerado (NNNN-AA) e solicitante = usuário logado', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await ordemServices.criar({ unidade_id: seed.unidade.id, ...dtoBase() });
      expect('error' in resposta).toBe(false);
      const ordem = resposta as ordemServices.IOrdem;
      expect(ordem.id).toMatch(/^\d{4}-\d{2}$/);
      expect(ordem.solicitante_id).toBe(seed.usr.id);
      expect(ordem.status).toBe(1);

      const historico = await prisma.historicoStatus.findMany({ where: { ordem_id: ordem.id } });
      expect(historico).toHaveLength(1);
      expect(historico[0]).toMatchObject({ status_anterior: null, status_novo: 1, usuario_id: seed.usr.id });
    });

    it('técnico abre em nome de outra pessoa: ela é a solicitante e o histórico guarda quem abriu', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = await ordemServices.criar({ unidade_id: seed.unidade.id, ...dtoBase(), solicitante_id: seed.usr.id });
      expect('error' in resposta).toBe(false);
      const ordem = resposta as ordemServices.IOrdem;
      expect(ordem.solicitante_id).toBe(seed.usr.id);
      expect(await prisma.historicoStatus.findFirst({ where: { ordem_id: ordem.id } })).toMatchObject({ status_novo: 1, usuario_id: seed.tec.id });
      expect(await prisma.auditoria.findFirst({ where: { entidade_id: ordem.id } })).toMatchObject({ acao: 'aberto_em_nome', usuario_id: seed.tec.id });

      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const visto = await ordemServices.buscarPorId(ordem.id);
      expect(visto.abertoPor).toMatchObject({ id: seed.tec.id });
    });

    it('usuário comum não abre em nome de outra pessoa; ninguém abre para usuário inativo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const comum = await ordemServices.criar({ unidade_id: seed.unidade.id, ...dtoBase(), solicitante_id: seed.tec.id });
      expect(comum).toEqual({ error: expect.stringMatching(/permissão/) });

      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const inativo = await ordemServices.criar({ unidade_id: seed.unidade.id, ...dtoBase(), solicitante_id: seed.tecInativo.id });
      expect(inativo).toEqual({ error: expect.stringMatching(/não está ativo/) });
      expect(await prisma.ordem.count()).toBe(0);
    });

    it('o próprio chamado não mostra "aberto por"', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const ordem = (await ordemServices.criar({ unidade_id: seed.unidade.id, ...dtoBase(), solicitante_id: seed.usr.id })) as ordemServices.IOrdem;
      expect((await ordemServices.buscarPorId(ordem.id)).abertoPor).toBeNull();
    });

    it('recusa unidade inexistente', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await ordemServices.criar({ unidade_id: 'nao-existe', ...dtoBase() });
      expect('error' in resposta).toBe(true);
    });
  });

  describe('criar pelo catálogo (assistente)', () => {
    async function catalogo(frente: 'PROPRIA' | 'CONDOMINIAL' = 'PROPRIA') {
      const categoria = await prisma.categoria.create({ data: { nome: 'Elétrica' } });
      const subcategoria = await prisma.subcategoria.create({ data: { categoria_id: categoria.id, nome: 'Iluminação' } });
      const solicitacao = await prisma.solicitacao.create({ data: { subcategoria_id: subcategoria.id, nome: 'Lâmpada', frente_padrao: frente } });
      const outraCategoria = await prisma.categoria.create({ data: { nome: 'Hidráulica' } });
      return { categoria, subcategoria, solicitacao, outraCategoria };
    }
    const local = () => ({ sala_ids: [sala1904.id], observacoes: '', telefone: '3113-1234' });

    it('deriva categoria/subcategoria/frente da solicitação, sem tipo legado', async () => {
      const c = await catalogo('CONDOMINIAL');
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), solicitacao_id: c.solicitacao.id });
      expect('error' in r).toBe(false);
      const gravada = await prisma.ordem.findUniqueOrThrow({ where: { id: (r as ordemServices.IOrdem).id } });
      expect(gravada).toMatchObject({
        tipo_id: null, categoria_id: c.categoria.id, subcategoria_id: c.subcategoria.id,
        solicitacao_id: c.solicitacao.id, frente: 'CONDOMINIAL', andar: 19, sala: '1904',
      });
    });

    it('recusa classificação inconsistente (solicitação de outra categoria)', async () => {
      const c = await catalogo();
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), categoria_id: c.outraCategoria.id, solicitacao_id: c.solicitacao.id });
      expect(r).toEqual({ error: 'Classificação do chamado inconsistente.' });
    });

    it('recusa serviço desativado', async () => {
      const c = await catalogo();
      await prisma.subcategoria.update({ where: { id: c.subcategoria.id }, data: { status: false } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), solicitacao_id: c.solicitacao.id });
      expect('error' in r && r.error).toMatch(/não está mais disponível/);
    });

    it('"Não encontrei": aceita só a categoria, mas exige descrição', async () => {
      const c = await catalogo();
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const semDescricao = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), categoria_id: c.categoria.id });
      expect('error' in semDescricao && semDescricao.error).toMatch(/Descreva/);
      const ok = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), categoria_id: c.categoria.id, observacoes: 'Barulho estranho no quadro de luz' });
      expect('error' in ok).toBe(false);
      const gravada = await prisma.ordem.findUniqueOrThrow({ where: { id: (ok as ordemServices.IOrdem).id } });
      expect(gravada).toMatchObject({ categoria_id: c.categoria.id, subcategoria_id: null, solicitacao_id: null, frente: null });
    });

    it('sem categoria nem tipo é recusado', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), observacoes: 'Qualquer coisa aqui' });
      expect('error' in r && r.error).toMatch(/categoria/);
    });

    it('com sala cadastrada, copia andar e nome da sala', async () => {
      const c = await catalogo();
      const sala = await prisma.sala.create({ data: { andar: 8, nome: 'Copa' } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), sala_ids: [sala.id], solicitacao_id: c.solicitacao.id });
      const gravada = await prisma.ordem.findUniqueOrThrow({ where: { id: (r as ordemServices.IOrdem).id } });
      expect(gravada).toMatchObject({ sala_id: sala.id, andar: 8, sala: 'Copa' });
      expect(await prisma.ordemSala.findMany({ where: { ordem_id: gravada.id } })).toEqual([{ ordem_id: gravada.id, sala_id: sala.id }]);
    });

    it('várias salas do mesmo andar: liga a todas, a primeira é a principal', async () => {
      const c = await catalogo();
      const s83b = await prisma.sala.create({ data: { andar: 8, nome: '83B' } });
      const s84 = await prisma.sala.create({ data: { andar: 8, nome: '84' } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), sala_ids: [s84.id, sala801.id, s83b.id, s84.id], solicitacao_id: c.solicitacao.id });
      const gravada = await prisma.ordem.findUniqueOrThrow({ where: { id: (r as ordemServices.IOrdem).id }, include: { salas: true } });
      expect(gravada).toMatchObject({ sala_id: s84.id, andar: 8, sala: '84, 83B, 801' });
      expect(gravada.salas.map((l) => l.sala_id).sort()).toEqual([s83b.id, s84.id, sala801.id].sort());
    });

    it('recusa salas de andares diferentes e mais de 10 salas', async () => {
      const c = await catalogo();
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const dto = { unidade_id: seed.unidade.id, ...local(), solicitacao_id: c.solicitacao.id };
      const andares = await ordemServices.criar({ ...dto, sala_ids: [sala801.id, sala1904.id] });
      expect('error' in andares && andares.error).toMatch(/mesmo andar/);
      const muitas = await ordemServices.criar({ ...dto, sala_ids: Array.from({ length: 11 }, (_, i) => `x${i}`) });
      expect('error' in muitas && muitas.error).toMatch(/no máximo 10/);
      expect(await prisma.ordem.count()).toBe(0);
    });

    it('exige sala cadastrada, ativa e de andar ativo', async () => {
      const c = await catalogo();
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const dto = { unidade_id: seed.unidade.id, ...local(), solicitacao_id: c.solicitacao.id };
      const semSala = await ordemServices.criar({ ...dto, sala_ids: [] });
      expect('error' in semSala && semSala.error).toMatch(/andar e a sala/);
      await prisma.andar.update({ where: { numero: 19 }, data: { status: false } });
      const andarInativo = await ordemServices.criar(dto);
      expect('error' in andarInativo && andarInativo.error).toMatch(/não está mais disponível/);
      await prisma.andar.update({ where: { numero: 19 }, data: { status: true } });
      await prisma.sala.update({ where: { id: sala1904.id }, data: { status: false } });
      const salaInativa = await ordemServices.criar(dto);
      expect('error' in salaInativa && salaInativa.error).toMatch(/não está mais disponível/);
    });

    it('atualizar com tipo_id vazio (tela antiga) não apaga nem quebra', async () => {
      const c = await catalogo();
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const r = await ordemServices.criar({ unidade_id: seed.unidade.id, ...local(), solicitacao_id: c.solicitacao.id });
      const id = (r as ordemServices.IOrdem).id;
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const atualizada = dados(await ordemServices.atualizar(id, { prioridade: 3, tipo_id: '' }));
      expect(atualizada).toMatchObject({ prioridade: 3, tipo_id: null });
    });
  });

  describe('buscarTudo — escopo por permissao', () => {
    let unidadeOutra: Awaited<ReturnType<typeof prisma.unidade.create>>;
    let usrOutraUnidade: Awaited<ReturnType<typeof prisma.usuario.create>>;
    let ordemPropria: Awaited<ReturnType<typeof prisma.ordem.create>>;
    let ordemOutraUnidade: Awaited<ReturnType<typeof prisma.ordem.create>>;

    beforeEach(async () => {
      unidadeOutra = await prisma.unidade.create({
        data: { nome: 'Unidade Outra', sigla: 'UO', codigo: '999' },
      });
      usrOutraUnidade = await prisma.usuario.create({
        data: {
          nome: 'Usuario Outra Unidade',
          login: 'usroutra',
          email: 'usroutra@example.com',
          permissao: 'USR',
          unidade_id: unidadeOutra.id,
        },
      });
      ordemPropria = await prisma.ordem.create({
        data: {
          id: 'TEST-001', unidade_id: seed.unidade.id, andar: 8, sala: '801', tipo_id: seed.tipoChamado.id,
          solicitante_id: seed.usr.id, telefone: '11999999999', observacoes: 'Ordem do próprio usuário',
        },
      });
      ordemOutraUnidade = await prisma.ordem.create({
        data: {
          id: 'TEST-002', unidade_id: unidadeOutra.id, andar: 1, sala: '101', tipo_id: seed.tipoChamado.id,
          solicitante_id: usrOutraUnidade.id, telefone: '11888888888', observacoes: 'Ordem de outra unidade/solicitante',
        },
      });
    });

    it('USR só vê ordens da própria unidade ou que ele mesmo abriu', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await ordemServices.buscarTudo(0);
      const ids = resposta.data.map((o) => o.id);
      expect(ids).toContain(ordemPropria.id);
      expect(ids).not.toContain(ordemOutraUnidade.id);
    });

    it('ADM vê todas as ordens, sem escopo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await ordemServices.buscarTudo(0);
      const ids = resposta.data.map((o) => o.id);
      expect(ids).toContain(ordemPropria.id);
      expect(ids).toContain(ordemOutraUnidade.id);
    });

    it('filtros novos: busca por número/descrição e categoria, sem furar o escopo do USR', async () => {
      const cat = await prisma.categoria.create({ data: { nome: 'Elétrica' } });
      await prisma.ordem.update({ where: { id: ordemOutraUnidade.id }, data: { categoria_id: cat.id } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const porTexto = await ordemServices.buscarTudo(0, 1, 10, '', '', 0, '', '', { busca: 'outra unidade' });
      expect(porTexto.data.map((o) => o.id)).toEqual([ordemOutraUnidade.id]);
      const porNumero = await ordemServices.buscarTudo(0, 1, 10, '', '', 0, '', '', { busca: ordemPropria.id });
      expect(porNumero.data.map((o) => o.id)).toEqual([ordemPropria.id]);
      const porCategoria = await ordemServices.buscarTudo(0, 1, 10, '', '', 0, '', '', { categoria_id: cat.id });
      expect(porCategoria.data.map((o) => o.id)).toEqual([ordemOutraUnidade.id]);
      const semCategoria = await ordemServices.buscarTudo(0, 1, 10, '', '', 0, '', '', { categoria_id: 'nenhuma' });
      expect(semCategoria.data.map((o) => o.id)).not.toContain(ordemOutraUnidade.id);

      // USR buscando o texto de um chamado de outra unidade não encontra nada.
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const usr = await ordemServices.buscarTudo(0, 1, 10, '', '', 0, '', '', { busca: 'outra unidade' });
      expect(usr.total).toBe(0);
    });

    it('filtros de técnico, período, andar/sala, prioridade e situação', async () => {
      const DIA = 86_400_000;
      const agora = Date.now();
      const base = { unidade_id: seed.unidade.id, solicitante_id: seed.usr.id, telefone: '1', observacoes: 'x', tipo_id: seed.tipoChamado.id };
      const s83b = await prisma.sala.create({ data: { andar: 8, nome: '83B' } });
      const s84 = await prisma.sala.create({ data: { andar: 8, nome: '84' } });
      // F-1: antigo (40 dias), em andamento com o tec, suspenso, prioridade urgente, salas 83B e 84.
      await prisma.ordem.create({ data: { ...base, id: 'F-1', andar: 8, sala: '83B, 84', sala_id: s83b.id, status: 2, prioridade: 4,
        data_solicitacao: new Date(agora - 40 * DIA), salas: { create: [{ sala_id: s83b.id }, { sala_id: s84.id }] } } });
      await prisma.servico.create({ data: { ordem_id: 'F-1', tecnico_id: seed.tec.id, status: 5 } });
      // F-2: recente, aberto, sem técnico, prioridade alta, sala 84.
      await prisma.ordem.create({ data: { ...base, id: 'F-2', andar: 8, sala: '84', sala_id: s84.id, prioridade: 3, salas: { create: { sala_id: s84.id } } } });
      // F-3: aguardando avaliação, serviço terminado há 10 dias.
      await prisma.ordem.create({ data: { ...base, id: 'F-3', andar: 19, sala: '1904', status: 3, data_solicitacao: new Date(agora - 12 * DIA) } });
      await prisma.servico.create({ data: { ordem_id: 'F-3', tecnico_id: seed.tec2.id, status: 2, data_fim: new Date(agora - 10 * DIA) } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const ids = async (extras: ordemServices.IFiltrosExtras, status = 0) =>
        (await ordemServices.buscarTudo(status, 1, 50, '', '', 0, '', '', extras)).data?.map((o) => o.id).filter((id) => id.startsWith('F-')).sort() ?? [];

      expect(await ids({ tecnico: seed.tec.id })).toEqual(['F-1']);
      expect(await ids({ tecnico: 'nenhum' })).toEqual(['F-2']);
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec2);
      expect(await ids({ tecnico: 'eu' })).toEqual(['F-3']);
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);

      expect(await ids({ periodo: '7d' })).toEqual(['F-2']);
      expect(await ids({ periodo: '30d' })).toEqual(['F-2', 'F-3']);
      const dia = (d: number) => new Date(agora - d * DIA - 3 * 3_600_000).toISOString().slice(0, 10);
      expect(await ids({ periodo: 'personalizado', de: dia(45), ate: dia(11) })).toEqual(['F-1', 'F-3']);
      expect(await ids({ periodo: 'invalido' })).toEqual(['F-1', 'F-2', 'F-3']);

      expect(await ids({ andar: 8 })).toEqual(['F-1', 'F-2']);
      expect(await ids({ andar: 8, sala_id: s83b.id })).toEqual(['F-1']);
      expect(await ids({ sala_id: s84.id })).toEqual(['F-1', 'F-2']);

      expect(await ids({ prioridade: 'alta' })).toEqual(['F-1', 'F-2']);
      expect(await ids({ prioridade: '3' })).toEqual(['F-2']);

      expect(await ids({ situacao: 'parado' })).toEqual(['F-1']);
      expect(await ids({ situacao: 'suspenso' })).toEqual(['F-1']);
      expect(await ids({ situacao: 'sem_avaliacao' })).toEqual(['F-3']);
      expect(await ids({ situacao: 'sem_classificacao' })).toEqual(['F-1', 'F-2', 'F-3']);
      // Combinados e com a aba de status.
      expect(await ids({ andar: 8, prioridade: 'alta' }, 1)).toEqual(['F-2']);
    });

    it('fix: status NaN não quebra mais buscarTudo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await ordemServices.buscarTudo(NaN, 1, 10, '', '', 0, '', '');
      expect(resposta.total).toBeGreaterThan(0);
    });

    it('buscarPorId: USR não consegue ver ordem fora do seu escopo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await ordemServices.buscarPorId(ordemOutraUnidade.id);
      expect(resposta).toBeUndefined();
    });

    it('buscarPorId: ADM consegue ver qualquer ordem', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await ordemServices.buscarPorId(ordemOutraUnidade.id);
      expect(resposta.id).toBe(ordemOutraUnidade.id);
    });
  });

  describe('resumoPorCategoria e filtro "precisam de atenção"', () => {
    const DIA = 86_400_000;
    async function chamado(id: string, d: { status: number; prioridade?: number; dias?: number; categoria_id?: string | null }) {
      await prisma.ordem.create({
        data: {
          id, unidade_id: seed.unidade.id, andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '1', observacoes: 'x',
          status: d.status, prioridade: d.prioridade ?? 1, categoria_id: d.categoria_id ?? null,
          data_solicitacao: new Date(Date.now() - (d.dias ?? 1) * DIA),
        },
      });
    }

    it('conta abertos, em atendimento e atenção por categoria, e o filtro acha os mesmos', async () => {
      const eletrica = await prisma.categoria.create({ data: { nome: 'Elétrica', icone: 'Zap' } });
      const hidraulica = await prisma.categoria.create({ data: { nome: 'Hidráulica' } });
      await prisma.categoria.create({ data: { nome: 'Vazia' } });
      await chamado('0001-26', { status: 1, categoria_id: eletrica.id });                  // aberto, normal
      await chamado('0002-26', { status: 1, categoria_id: eletrica.id, prioridade: 4 });   // aberto, urgente → atenção
      await chamado('0003-26', { status: 2, categoria_id: eletrica.id, dias: 45 });        // em atendimento, parado → atenção
      await chamado('0004-26', { status: 2, categoria_id: hidraulica.id });                // em atendimento
      await chamado('0005-26', { status: 1, dias: 40 });                                   // sem categoria, parado → atenção
      await chamado('0006-26', { status: 3, categoria_id: hidraulica.id, prioridade: 4 }); // aguardando avaliação: fora
      await chamado('0007-26', { status: 4, categoria_id: eletrica.id, dias: 90 });        // concluído: fora

      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resumo = dados(await ordemServices.resumoPorCategoria());
      expect(resumo).toEqual([
        expect.objectContaining({ id: eletrica.id, nome: 'Elétrica', icone: 'Zap', abertos: 2, emAtendimento: 1, atencao: 2 }),
        expect.objectContaining({ id: null, nome: 'Sem categoria (antigos)', abertos: 1, emAtendimento: 0, atencao: 1 }),
        expect.objectContaining({ id: hidraulica.id, abertos: 0, emAtendimento: 1, atencao: 0 }),
      ]);

      const atencao = await ordemServices.buscarTudo(0, 1, 25, '', '', 0, '', '', { situacao: 'atencao' });
      expect(atencao.data.map((o) => o.id).sort()).toEqual(['0002-26', '0003-26', '0005-26']);
      const atencaoEletrica = await ordemServices.buscarTudo(0, 1, 25, '', '', 0, '', '', { situacao: 'atencao', categoria_id: eletrica.id });
      expect(atencaoEletrica.data.map((o) => o.id).sort()).toEqual(['0002-26', '0003-26']);
    });

    it('usuário comum não vê o resumo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      expect(erro(await ordemServices.resumoPorCategoria())).toMatch(/permissão/);
    });
  });

  describe('atualizar', () => {
    it('fix: USR não pode mais mudar a prioridade de uma ordem (antes qualquer autenticado podia)', async () => {
      const ordem = await prisma.ordem.create({
        data: {
          id: 'TEST-003', unidade_id: seed.unidade.id, andar: 8, sala: '801', tipo_id: seed.tipoChamado.id,
          solicitante_id: seed.adm.id, telefone: '11999999999', observacoes: 'Ordem de outro usuário',
        },
      });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await ordemServices.atualizar(ordem.id, { prioridade: 4 });
      expect(erro(resposta)).toBe('Seu perfil não tem permissão para fazer isso.');

      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const respostaTec = dados(await ordemServices.atualizar(ordem.id, { prioridade: 4 }));
      expect(respostaTec.prioridade).toBe(4);
      expect(erro(await ordemServices.atualizar(ordem.id, { prioridade: 9 }))).toBe('Prioridade inválida.');
    });
  });

  describe('retornaPainel', () => {
    it('USR: "abertos" conta só as próprias ordens; "naoAtribuidos"/"concluidos" são globais', async () => {
      await prisma.ordem.create({
        data: {
          id: 'TEST-004', unidade_id: seed.unidade.id, andar: 8, sala: '801', tipo_id: seed.tipoChamado.id,
          solicitante_id: seed.usr.id, telefone: '11999999999', observacoes: 'Aberta pelo próprio usr', status: 1,
        },
      });
      await prisma.ordem.create({
        data: {
          id: 'TEST-005', unidade_id: seed.unidade.id, andar: 8, sala: '802', tipo_id: seed.tipoChamado.id,
          solicitante_id: seed.adm.id, telefone: '11999999999', observacoes: 'Aberta por outra pessoa', status: 1,
        },
      });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await ordemServices.retornaPainel();
      expect(resposta.naoAtribuidos).toBe(2);
      expect(resposta.abertos).toBe(1);
    });
  });
});
