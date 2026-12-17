// Dados FICTÍCIOS para gravar os vídeos de ajuda (banco dsup-demo). Nada aqui
// pode vir de produção: os vídeos são distribuídos junto com o sistema.
const { PrismaClient } = require(require.resolve('@prisma/client', { paths: [process.cwd()] }));
const p = new PrismaClient();
const DIA = 86_400_000;
const agora = Date.now();
const ha = (dias, horas = 0) => new Date(agora - dias * DIA - horas * 3_600_000);

(async () => {
  if (!(await p.$queryRawUnsafe('SELECT DATABASE() AS b'))[0].b.includes('demo')) throw new Error('não é o banco de demonstração');
  const un = await p.unidade.create({ data: { nome: 'UNIDADE DE EXEMPLO', sigla: 'EXEMPLO', codigo: '900' } });
  const sup = await p.unidade.create({ data: { nome: 'DIVISÃO DE SUPORTE (EXEMPLO)', sigla: 'SUPORTE', codigo: '901' } });
  await p.unidade.create({ data: { nome: 'OUTRA UNIDADE (EXEMPLO)', sigla: 'OUTRA', codigo: '902' } });
  const usr = await p.usuario.create({ data: { nome: 'Maria Exemplo', login: 'demo.usuario', email: 'maria@exemplo.invalid', permissao: 'USR', unidade_id: un.id } });
  const colega = await p.usuario.create({ data: { nome: 'Carlos Exemplo', login: 'demo.colega', email: 'carlos@exemplo.invalid', permissao: 'USR', unidade_id: un.id } });
  const tec = await p.usuario.create({ data: { nome: 'João Técnico', login: 'demo.tecnico', email: 'joao@exemplo.invalid', permissao: 'TEC', unidade_id: sup.id } });
  const tec2 = await p.usuario.create({ data: { nome: 'Ana Técnica', login: 'demo.tecnica', email: 'ana@exemplo.invalid', permissao: 'TEC', unidade_id: sup.id } });
  await p.usuario.create({ data: { nome: 'Administração Exemplo', login: 'demo.adm', email: 'adm@exemplo.invalid', permissao: 'ADM', unidade_id: sup.id } });

  for (const numero of [0, 7, 8, 9]) await p.andar.create({ data: { numero } });
  const salas = {};
  for (const [andar, nomes] of [[0, ['RECEPÇÃO', 'AUDITÓRIO']], [7, ['701', '702', '703A', '703B', 'COPA']], [8, ['801', '802', '803', '804A', '804B', 'COPA', 'SALA DE REUNIÃO']], [9, ['901', '902', 'ARQUIVO']]])
    for (const nome of nomes) salas[`${andar}|${nome}`] = await p.sala.create({ data: { andar, nome } });

  const sol = async (nome) => p.solicitacao.findFirstOrThrow({ where: { nome }, include: { subcategoria: true } });
  let seq = 0;
  const ano = String(new Date().getFullYear()).slice(2);
  async function chamado({ quem = usr, solicitacao, salasDoChamado, observacoes, aberto, status = 1, prioridade = 1, servico, mensagens = [] }) {
    const s = await sol(solicitacao);
    const lista = salasDoChamado.map((k) => salas[k]);
    const id = `${String(++seq).padStart(4, '0')}-${ano}`;
    await p.ordem.create({
      data: {
        id, unidade_id: quem.unidade_id, solicitante_id: quem.id, telefone: '3113-0000', observacoes, data_solicitacao: aberto, status, prioridade,
        andar: lista[0].andar, sala: lista.map((x) => x.nome).join(', '), sala_id: lista[0].id, salas: { create: lista.map((x) => ({ sala_id: x.id })) },
        categoria_id: s.subcategoria.categoria_id, subcategoria_id: s.subcategoria_id, solicitacao_id: s.id, frente: 'PROPRIA',
      },
    });
    await p.historicoStatus.create({ data: { ordem_id: id, status_novo: 1, usuario_id: quem.id, criadoEm: aberto } });
    if (servico) {
      await p.servico.create({ data: { ordem_id: id, tecnico_id: servico.tecnico.id, data_inicio: servico.inicio, data_fim: servico.fim ?? null, status: servico.status, descricao: servico.descricao ?? null } });
      await p.historicoStatus.create({ data: { ordem_id: id, status_anterior: 1, status_novo: 2, usuario_id: servico.tecnico.id, criadoEm: servico.inicio } });
      if (status >= 3) await p.historicoStatus.create({ data: { ordem_id: id, status_anterior: 2, status_novo: 3, usuario_id: servico.tecnico.id, criadoEm: servico.fim } });
      if (status === 4) await p.historicoStatus.create({ data: { ordem_id: id, status_anterior: 3, status_novo: 4, usuario_id: quem.id, criadoEm: new Date(servico.fim.getTime() + 3_600_000) } });
    }
    for (const m of mensagens) await p.mensagem.create({ data: { ordem_id: id, autor_id: m.autor.id, texto: m.texto, criadoEm: m.em } });
    return id;
  }

  await chamado({ solicitacao: 'Lâmpada queimada ou com mau contato', salasDoChamado: ['8|SALA DE REUNIÃO'], observacoes: 'Duas lâmpadas da sala de reunião estão piscando.', aberto: ha(40), status: 4,
    servico: { tecnico: tec2, inicio: ha(39), fim: ha(39, -3), status: 2, descricao: 'Troca de duas lâmpadas tubulares.' } });
  await chamado({ quem: colega, solicitacao: 'Ventilador não funciona ou com defeito/avaria/ruído', salasDoChamado: ['8|803'], observacoes: 'Ventilador de teto fazendo barulho ao ligar.', aberto: ha(21), status: 4,
    servico: { tecnico: tec, inicio: ha(20), fim: ha(19), status: 2, descricao: 'Aperto das pás e lubrificação.' } });
  await chamado({ solicitacao: 'Conserto de eletrodomésticos - micro-ondas', salasDoChamado: ['8|COPA'], observacoes: 'O micro-ondas da copa não esquenta.', aberto: ha(12), status: 2, prioridade: 2,
    servico: { tecnico: tec2, inicio: ha(11), status: 1 },
    mensagens: [{ autor: tec2, texto: 'Bom dia! Vou precisar trocar uma peça; já pedi o material.', em: ha(10) }] });
  const avaliar = await chamado({ solicitacao: 'Interruptor ou tomada não funciona/avariado', salasDoChamado: ['8|804A', '8|804B'], observacoes: 'As tomadas perto da janela não funcionam nas duas salas.', aberto: ha(4), status: 3,
    servico: { tecnico: tec, inicio: ha(3), fim: ha(1, 2), status: 2, descricao: 'Troca de duas tomadas e do disjuntor do circuito.' },
    mensagens: [
      { autor: tec, texto: 'Olá, Maria! Passo aí hoje à tarde, tudo bem?', em: ha(3, 1) },
      { autor: usr, texto: 'Tudo bem, estarei na sala a partir das 14h.', em: ha(3) },
      { autor: tec, texto: 'Pronto: troquei as tomadas e o disjuntor. Pode testar e avaliar o atendimento?', em: ha(1, 2) },
    ] });
  await chamado({ solicitacao: 'Instalação de tomada', salasDoChamado: ['8|801'], observacoes: 'Precisamos de uma tomada nova ao lado da mesa da recepção da sala.', aberto: ha(1, 5) });
  await chamado({ quem: colega, solicitacao: 'Dedetização', salasDoChamado: ['8|COPA'], observacoes: 'Formigas na copa, perto da pia.', aberto: ha(0, 3) });
  console.log('chamado para avaliar:', avaliar);
  await p.$disconnect();
})().catch(async (e) => { console.error(e); await p.$disconnect(); process.exit(1); });
