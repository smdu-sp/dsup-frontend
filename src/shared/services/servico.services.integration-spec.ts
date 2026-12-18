import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import * as servicoServices from './servico.services';
import * as ordemServices from './ordem.services';
import { dados, erro } from '@/shared/lib/testUtils/resultado';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const mockedGetUsuarioAtual = getUsuarioAtual as jest.MockedFunction<typeof getUsuarioAtual>;

describe('servico.services (integração, porta do Nest para Prisma direto)', () => {
  let seed: UsuariosSeed;
  let ordemId: string;
  let ordemCounter = 0;

  async function criarOrdem(solicitanteId: string, unidadeId: string) {
    ordemCounter++;
    return prisma.ordem.create({
      data: {
        id: `TEST-${String(ordemCounter).padStart(3, '0')}`,
        unidade_id: unidadeId, andar: 8, sala: '801', tipo_id: seed.tipoChamado.id,
        solicitante_id: solicitanteId, telefone: '11999999999', observacoes: 'Problema de teste',
      },
    });
  }

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
    const ordem = await criarOrdem(seed.usr.id, seed.unidade.id);
    ordemId = ordem.id;
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe('histórico de status (base do TMA no painel)', () => {
    it('grava cada transição: atribuição (1→2), finalização (2→3) e avaliação (3→4)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const servico = dados(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1 }));
      await servicoServices.finalizarServico(servico.id);
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      await servicoServices.avaliarServico(servico.id, { status: 3, observacao: 'ok' });

      const historico = await prisma.historicoStatus.findMany({ where: { ordem_id: ordemId }, orderBy: { criadoEm: 'asc' } });
      expect(historico.map((h) => [h.status_anterior, h.status_novo])).toEqual([[1, 2], [2, 3], [3, 4]]);
      expect(historico.map((h) => h.usuario_id)).toEqual([seed.tec.id, seed.tec.id, seed.usr.id]);
    });

    it('avaliação recusada devolve o chamado para Aberto (3→1) e registra', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const servico = dados(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1 }));
      await servicoServices.finalizarServico(servico.id);
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      await servicoServices.avaliarServico(servico.id, { status: 4, observacao: 'não resolveu' });

      const ultimo = await prisma.historicoStatus.findFirst({ where: { ordem_id: ordemId }, orderBy: { criadoEm: 'desc' } });
      expect([ultimo?.status_anterior, ultimo?.status_novo]).toEqual([3, 1]);
    });

    it('operação recusada não grava histórico', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      expect(erro(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1 }))).toMatch(/Só técnicos podem assumir/);
      expect(await prisma.historicoStatus.count({ where: { ordem_id: ordemId } })).toBe(0);
    });
  });

  describe('criar (atribuir chamado)', () => {
    it('TEC se auto-atribui (tecnico_id omitido)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = dados(await servicoServices.criar({ ordem_id: ordemId, prioridade: 2 }));
      expect(resposta.tecnico_id).toBe(seed.tec.id);

      const ordem = await prisma.ordem.findUnique({ where: { id: ordemId } });
      expect(ordem?.status).toBe(2);
      expect(ordem?.prioridade).toBe(2);
    });

    it('ADM atribui um técnico específico', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = dados(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1, tecnico_id: seed.tec.id }));
      expect(resposta.tecnico_id).toBe(seed.tec.id);
    });

    it('recusa atribuir a um usuário que não é TEC', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await servicoServices.criar({ ordem_id: ordemId, prioridade: 1, tecnico_id: seed.usr.id });
      expect(erro(resposta)).toMatch(/não está cadastrado como técnico/);
    });

    it('USR não-técnico não consegue se auto-atribuir', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await servicoServices.criar({ ordem_id: ordemId, prioridade: 1 });
      expect(erro(resposta)).toMatch(/Só técnicos podem assumir/);
    });

    it('recusa assumir um chamado que já está em atendimento', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      dados(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1 }));
      expect(erro(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1 }))).toMatch(/já está em atendimento/);
      expect(await prisma.servico.count({ where: { ordem_id: ordemId } })).toBe(1);
    });

    it('TEC não atribui o chamado a outra pessoa', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      expect(erro(await servicoServices.criar({ ordem_id: ordemId, prioridade: 1, tecnico_id: seed.adm.id }))).toMatch(/não tem permissão/);
    });
  });

  describe('atualizar', () => {
    it('fix: só o técnico dono (ou DEV/ADM) atualiza a descrição — antes qualquer autenticado podia', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });

      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const respostaUsr = await servicoServices.atualizar(servico.id, { descricao: 'Tentando de fora' });
      expect(erro(respostaUsr)).toMatch(/não tem permissão/);

      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const respostaDono = await servicoServices.atualizar(servico.id, { descricao: 'Troquei a tomada' });
      expect(dados(respostaDono).descricao).toBe('Troquei a tomada');
    });
  });

  describe('finalizarServico', () => {
    it('o técnico dono finaliza o próprio serviço', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = dados(await servicoServices.finalizarServico(servico.id));
      expect(resposta.status).toBe(2);

      const ordem = await prisma.ordem.findUnique({ where: { id: ordemId } });
      expect(ordem?.status).toBe(3);
    });

    it('outro técnico não pode finalizar', async () => {
      const outroTec = await prisma.usuario.create({
        data: { nome: 'Outro Tecnico', login: 'outrotec', email: 'outrotec@example.com', permissao: 'TEC', unidade_id: seed.unidade.id },
      });
      const servico = await prisma.servico.create({ data: { tecnico_id: outroTec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = await servicoServices.finalizarServico(servico.id);
      expect(erro(resposta)).toBe('Só o técnico responsável pelo atendimento pode fazer isso.');
    });

    it('não finaliza com o atendimento pausado e explica o motivo', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      dados(await servicoServices.adicionarSuspensao(servico.id, { motivo: 'Aguardando peça' }));
      expect(erro(await servicoServices.finalizarServico(servico.id))).toMatch(/pausado. Retome/);
    });

    it('ADM finaliza em nome do técnico: histórico com o ADM e auditoria com o técnico', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      expect(dados(await servicoServices.finalizarServico(servico.id)).status).toBe(2);

      expect((await prisma.ordem.findUnique({ where: { id: ordemId } }))?.status).toBe(3);
      const historico = await prisma.historicoStatus.findFirst({ where: { ordem_id: ordemId, status_novo: 3 } });
      expect(historico?.usuario_id).toBe(seed.adm.id);
      const auditoria = await prisma.auditoria.findFirst({ where: { entidade: 'servico', entidade_id: servico.id } });
      expect(auditoria).toMatchObject({ acao: 'finalizado_em_nome', usuario_id: seed.adm.id });
      expect(JSON.parse(auditoria!.valor_novo!)).toMatchObject({ id: seed.tec.id, pausaEncerrada: false });

      // A tela do chamado recebe quem finalizou, para o histórico.
      const visto = await ordemServices.buscarPorId(ordemId);
      expect(visto.servicos?.[0]?.finalizadoPor).toMatchObject({ id: seed.adm.id });
    });

    it('ADM finaliza em nome do técnico mesmo pausado, encerrando a pausa', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      dados(await servicoServices.adicionarSuspensao(servico.id, { motivo: 'Aguardando peça' }));
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      expect(dados(await servicoServices.finalizarServico(servico.id)).status).toBe(2);

      const pausa = await prisma.suspensao.findFirst({ where: { servico_id: servico.id } });
      expect(pausa).toMatchObject({ status: false });
      expect(pausa?.termino).not.toBeNull();
      const auditoria = await prisma.auditoria.findFirst({ where: { entidade: 'servico', entidade_id: servico.id } });
      expect(JSON.parse(auditoria!.valor_novo!)).toMatchObject({ pausaEncerrada: true });
    });

    it('técnico finalizando o próprio serviço não gera registro de "em nome"', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      dados(await servicoServices.finalizarServico(servico.id));
      expect(await prisma.auditoria.count({ where: { entidade: 'servico', entidade_id: servico.id } })).toBe(0);
      expect((await ordemServices.buscarPorId(ordemId)).servicos?.[0]?.finalizadoPor).toBeNull();
    });

    it('USR não finaliza atendimento de ninguém', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      expect(erro(await servicoServices.finalizarServico(servico.id))).toBe('Só o técnico responsável pelo atendimento pode fazer isso.');
    });
  });

  describe('avaliarServico', () => {
    it('solicitante da própria unidade avalia como resolvido (status 3) e a ordem vira concluída (4)', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId, status: 2 } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      dados(await servicoServices.avaliarServico(servico.id, { status: 3, observacao: 'Resolvido, obrigado!' }));

      const ordem = await prisma.ordem.findUnique({ where: { id: ordemId } });
      expect(ordem?.status).toBe(4);
    });

    it('fix: o próprio solicitante avalia mesmo se a unidade do seu perfil hoje é diferente da unidade do chamado', async () => {
      const outraUnidade = await prisma.unidade.create({ data: { nome: 'Outra', sigla: 'OU2', codigo: '998' } });
      await prisma.usuario.update({ where: { id: seed.usr.id }, data: { unidade_id: outraUnidade.id } });
      const solicitanteAtualizado = await prisma.usuario.findUniqueOrThrow({ where: { id: seed.usr.id } });

      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId, status: 2 } });
      mockedGetUsuarioAtual.mockResolvedValue(solicitanteAtualizado);
      dados(await servicoServices.avaliarServico(servico.id, { status: 3, observacao: 'Resolvido' }));
    });

    it('usuário de outra unidade (não-ATIC) não pode avaliar', async () => {
      const outraUnidade = await prisma.unidade.create({ data: { nome: 'Outra', sigla: 'OU', codigo: '999' } });
      const usrOutraUnidade = await prisma.usuario.create({
        data: { nome: 'Usuario Outra Unidade', login: 'usroutra', email: 'usroutra@example.com', permissao: 'USR', unidade_id: outraUnidade.id },
      });
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId, status: 2 } });
      mockedGetUsuarioAtual.mockResolvedValue(usrOutraUnidade);
      const resposta = await servicoServices.avaliarServico(servico.id, { status: 3, observacao: '' });
      expect(erro(resposta)).toMatch(/Só o solicitante ou alguém da unidade/);
    });

    it('ADM pode avaliar mesmo sem ser da unidade da ordem (só USR/TEC são restritos por unidade)', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId, status: 2 } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      dados(await servicoServices.avaliarServico(servico.id, { status: 4, observacao: 'Não resolveu' }));

      const ordem = await prisma.ordem.findUnique({ where: { id: ordemId } });
      expect(ordem?.status).toBe(1);
    });

    it('rejeitar exige comentário, e não se avalia duas vezes', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId, status: 2 } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      expect(erro(await servicoServices.avaliarServico(servico.id, { status: 4, observacao: '  ' }))).toMatch(/Conte o que ainda não está certo/);
      dados(await servicoServices.avaliarServico(servico.id, { status: 3, observacao: '' }));
      expect(erro(await servicoServices.avaliarServico(servico.id, { status: 3, observacao: '' }))).toMatch(/já foi avaliado/);
    });
  });

  describe('adicionarSuspensao / retomarServico', () => {
    it('o técnico dono suspende e depois retoma o serviço', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);

      dados(await servicoServices.adicionarSuspensao(servico.id, { motivo: 'Aguardando material' }));
      const servicoSuspenso = await prisma.servico.findUnique({ where: { id: servico.id } });
      expect(servicoSuspenso?.status).toBe(5);

      dados(await servicoServices.retomarServico(servico.id));
      const servicoRetomado = await prisma.servico.findUnique({ where: { id: servico.id } });
      expect(servicoRetomado?.status).toBe(1);
    });

    it('outro técnico não consegue suspender', async () => {
      const outroTec = await prisma.usuario.create({
        data: { nome: 'Outro Tecnico 2', login: 'outrotec2', email: 'outrotec2@example.com', permissao: 'TEC', unidade_id: seed.unidade.id },
      });
      const servico = await prisma.servico.create({ data: { tecnico_id: outroTec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = await servicoServices.adicionarSuspensao(servico.id, { motivo: 'Tentando de outro' });
      expect(erro(resposta)).toMatch(/Só o técnico responsável/);
    });
  });

  describe('adicionarMaterial / removerMaterial', () => {
    it('o técnico dono adiciona e depois remove um material', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);

      const adicionado = dados(await servicoServices.adicionarMaterial(servico.id, { nome: 'Tomada', quantidade: 2, medida: 'un' }));
      expect(adicionado.id).toBeTruthy();

      dados(await servicoServices.removerMaterial(adicionado.id));
      expect(erro(await servicoServices.removerMaterial(adicionado.id))).toMatch(/já foi removido/);
    });

    it('recusa quantidade inválida com mensagem clara', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      expect(erro(await servicoServices.adicionarMaterial(servico.id, { nome: 'Cano', quantidade: 0, medida: 'm' }))).toMatch(/maior que zero/);
    });
  });

  describe('alterarTecnico (ADM/DEV + trilha de auditoria)', () => {
    it('ADM troca o técnico responsável e grava HistoricoTecnico', async () => {
      const novoTec = await prisma.usuario.create({
        data: { nome: 'Tecnico Novo', login: 'tecnovo', email: 'tecnovo@example.com', permissao: 'TEC', unidade_id: seed.unidade.id },
      });
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);

      const resposta = dados(await servicoServices.alterarTecnico(servico.id, { tecnico_id: novoTec.id }));
      expect(resposta.tecnico_id).toBe(novoTec.id);

      const historico = await prisma.historicoTecnico.findMany({ where: { servico_id: servico.id } });
      expect(historico).toHaveLength(1);
      expect(historico[0].tecnico_anterior_id).toBe(seed.tec.id);
      expect(historico[0].tecnico_novo_id).toBe(novoTec.id);
      expect(historico[0].alterado_por_id).toBe(seed.adm.id);
    });

    it('TEC e USR não podem alterar o técnico responsável', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await servicoServices.alterarTecnico(servico.id, { tecnico_id: seed.adm.id });
      expect(erro(resposta)).toMatch(/não tem permissão/);
    });

    it('recusa técnico inativo', async () => {
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await servicoServices.alterarTecnico(servico.id, { tecnico_id: seed.tecInativo.id });
      expect(erro(resposta)).toMatch(/desativado/);
    });

    it('recusa alterar serviço já finalizado', async () => {
      const outroTec = await prisma.usuario.create({
        data: { nome: 'Tecnico Disponivel', login: 'tecdisponivel', email: 'tecdisponivel@example.com', permissao: 'TEC', unidade_id: seed.unidade.id },
      });
      const servico = await prisma.servico.create({ data: { tecnico_id: seed.tec.id, ordem_id: ordemId, status: 3 } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await servicoServices.alterarTecnico(servico.id, { tecnico_id: outroTec.id });
      expect(erro(resposta)).toMatch(/já foi finalizado/);
    });
  });
});
