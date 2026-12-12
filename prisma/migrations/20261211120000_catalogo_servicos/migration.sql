-- Novo catálogo de serviços (Categoria > Subcategoria > Solicitação), salas,
-- anexos, histórico de status, auditoria e frente de atendimento.
-- Só acrescenta: nenhum dado antigo é removido ou alterado além do mapeamento
-- de categoria abaixo (tipo_id é mantido).

-- AlterTable
ALTER TABLE `ordens` ADD COLUMN `categoria_id` VARCHAR(191) NULL,
    ADD COLUMN `frente` ENUM('PROPRIA', 'TERCEIRIZADA', 'CONDOMINIAL') NULL,
    ADD COLUMN `sala_id` VARCHAR(191) NULL,
    ADD COLUMN `solicitacao_id` VARCHAR(191) NULL,
    ADD COLUMN `subcategoria_id` VARCHAR(191) NULL,
    MODIFY `tipo_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `servicos` ADD COLUMN `protocolo_acionamento` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `categorias` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `descricao` TEXT NULL,
    `icone` VARCHAR(191) NULL,
    `ordem` INTEGER NOT NULL DEFAULT 0,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `categorias_nome_key`(`nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subcategorias` (
    `id` VARCHAR(191) NOT NULL,
    `categoria_id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `descricao` TEXT NULL,
    `icone` VARCHAR(191) NULL,
    `ordem` INTEGER NOT NULL DEFAULT 0,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `subcategorias_categoria_id_nome_key`(`categoria_id`, `nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `solicitacoes` (
    `id` VARCHAR(191) NOT NULL,
    `subcategoria_id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `descricao` TEXT NULL,
    `palavras_chave` TEXT NULL,
    `frente_padrao` ENUM('PROPRIA', 'TERCEIRIZADA', 'CONDOMINIAL') NOT NULL DEFAULT 'PROPRIA',
    `ordem` INTEGER NOT NULL DEFAULT 0,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `solicitacoes_subcategoria_id_nome_key`(`subcategoria_id`, `nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salas` (
    `id` VARCHAR(191) NOT NULL,
    `andar` INTEGER NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `salas_andar_nome_key`(`andar`, `nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `anexos` (
    `id` VARCHAR(191) NOT NULL,
    `ordem_id` VARCHAR(191) NOT NULL,
    `nome_original` VARCHAR(191) NOT NULL,
    `caminho` VARCHAR(191) NOT NULL,
    `miniatura` VARCHAR(191) NULL,
    `mime` VARCHAR(191) NOT NULL,
    `tamanho` INTEGER NOT NULL,
    `hash` VARCHAR(191) NOT NULL,
    `enviado_por_id` VARCHAR(191) NOT NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `anexos_ordem_id_idx`(`ordem_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `historico_status` (
    `id` VARCHAR(191) NOT NULL,
    `ordem_id` VARCHAR(191) NOT NULL,
    `status_anterior` INTEGER NULL,
    `status_novo` INTEGER NOT NULL,
    `usuario_id` VARCHAR(191) NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `historico_status_ordem_id_idx`(`ordem_id`),
    INDEX `historico_status_criadoEm_idx`(`criadoEm`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auditorias` (
    `id` VARCHAR(191) NOT NULL,
    `entidade` VARCHAR(191) NOT NULL,
    `entidade_id` VARCHAR(191) NOT NULL,
    `acao` VARCHAR(191) NOT NULL,
    `campo` VARCHAR(191) NULL,
    `valor_anterior` TEXT NULL,
    `valor_novo` TEXT NULL,
    `usuario_id` VARCHAR(191) NULL,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditorias_entidade_entidade_id_idx`(`entidade`, `entidade_id`),
    INDEX `auditorias_criadoEm_idx`(`criadoEm`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ordens_data_solicitacao_idx` ON `ordens`(`data_solicitacao`);

-- CreateIndex
CREATE INDEX `ordens_status_idx` ON `ordens`(`status`);

-- AddForeignKey
ALTER TABLE `subcategorias` ADD CONSTRAINT `subcategorias_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `solicitacoes` ADD CONSTRAINT `solicitacoes_subcategoria_id_fkey` FOREIGN KEY (`subcategoria_id`) REFERENCES `subcategorias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordens` ADD CONSTRAINT `ordens_sala_id_fkey` FOREIGN KEY (`sala_id`) REFERENCES `salas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordens` ADD CONSTRAINT `ordens_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordens` ADD CONSTRAINT `ordens_subcategoria_id_fkey` FOREIGN KEY (`subcategoria_id`) REFERENCES `subcategorias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordens` ADD CONSTRAINT `ordens_solicitacao_id_fkey` FOREIGN KEY (`solicitacao_id`) REFERENCES `solicitacoes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `anexos` ADD CONSTRAINT `anexos_ordem_id_fkey` FOREIGN KEY (`ordem_id`) REFERENCES `ordens`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `anexos` ADD CONSTRAINT `anexos_enviado_por_id_fkey` FOREIGN KEY (`enviado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `historico_status` ADD CONSTRAINT `historico_status_ordem_id_fkey` FOREIGN KEY (`ordem_id`) REFERENCES `ordens`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `historico_status` ADD CONSTRAINT `historico_status_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auditorias` ADD CONSTRAINT `auditorias_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Carga inicial do catálogo (apresentação "Proposta de Modernização do Sistema
-- de Chamados", reunião de 10/12/2026, slide 11). Catálogo ainda incompleto:
-- a equipe completa/ajusta pela tela de administração do catálogo.
-- ---------------------------------------------------------------------------
INSERT INTO `categorias` (`id`, `nome`, `descricao`, `icone`, `ordem`) VALUES
    ('cbc7311b-55fe-4b21-9a7a-a6e570dacc14', 'Almoxarifado', 'Acesso e cadastro no sistema de almoxarifado (SUPRI).', 'Warehouse', 1),
    ('39313c0b-0065-4391-8457-d969e21b0824', 'Suprimentos', 'Pedidos de materiais de consumo fora do calendário regular.', 'Package', 2),
    ('bbf21411-38bd-40b8-8784-a596852f5719', 'Movimentação de Bens', 'Saída, empréstimo e transferência de bens patrimoniais.', 'Truck', 3),
    ('4a5b164c-cb5f-4884-b639-b372ff9c05a0', 'Controle e Inventário', 'Coleta, comunicação de ocorrências e emplacamento de bens.', 'ClipboardList', 4),
    ('057b009a-ef18-4f52-9e72-5cd9e52a77ae', 'Administração Condominial', 'Demandas encaminhadas à administração do condomínio.', 'Building2', 5),
    ('ca5d0edc-dfa4-4759-8bdd-5a7995166327', 'Manutenção Elétrica', 'Instalações elétricas, iluminação e eletrodomésticos.', 'Zap', 6),
    ('3e98ca53-3580-4cea-97c6-b5fc971ec372', 'Manutenção Hidráulica', 'Torneiras, descargas, vazamentos e entupimentos.', 'Droplets', 7),
    ('06bbe7bc-f02c-48b9-baba-a72d4ed13f59', 'Audiovisual', 'Equipamentos de som e imagem e reserva de salas.', 'Projector', 8);

INSERT INTO `subcategorias` (`id`, `categoria_id`, `nome`, `descricao`, `icone`, `ordem`) VALUES
    ('24910948-a9db-4913-80d3-25a10997bf2a', 'cbc7311b-55fe-4b21-9a7a-a6e570dacc14', 'Usuário SUPRI', 'Cadastro e exclusão de usuários no SUPRI.', 'UserCog', 1),
    ('4d9726f3-f819-42e3-8d97-16be3216b527', '39313c0b-0065-4391-8457-d969e21b0824', 'Materiais de consumo', 'Papel, toner, itens de escritório e similares.', 'PackageOpen', 1),
    ('2346defd-ffcb-446b-8658-95900496293b', 'bbf21411-38bd-40b8-8784-a596852f5719', 'Autorização', 'Autorização para o bem sair do prédio.', 'FileCheck', 1),
    ('a2e3966f-0302-44c2-a639-d203c635276e', 'bbf21411-38bd-40b8-8784-a596852f5719', 'Empréstimo', 'Empréstimo temporário dentro do prédio.', 'Handshake', 2),
    ('31bb9ed9-0079-4157-8bdb-63c2f8d0a5a8', 'bbf21411-38bd-40b8-8784-a596852f5719', 'Transferência', 'Mudança de bem entre unidades.', 'ArrowLeftRight', 3),
    ('3839b90d-a658-402d-8104-20b53aed1506', '4a5b164c-cb5f-4884-b639-b372ff9c05a0', 'Coleta', 'Recolhimento de bens sem uso.', 'Recycle', 1),
    ('c8ce7b99-2b8b-479c-96c9-761a8cb8a154', '4a5b164c-cb5f-4884-b639-b372ff9c05a0', 'Comunicação', 'Comunicar dano, extravio ou furto de bem.', 'Megaphone', 2),
    ('3b0cd9a8-16a0-472c-9309-3158572a294c', '4a5b164c-cb5f-4884-b639-b372ff9c05a0', 'Emplacamento', 'Plaqueta patrimonial em bem novo.', 'Tag', 3),
    ('ff293554-13cd-4819-87ab-be720ddb7a75', '057b009a-ef18-4f52-9e72-5cd9e52a77ae', 'Zeladoria', 'Limpeza e controle de pragas.', 'SprayCan', 1),
    ('40b7b028-8fef-4e6d-9c27-22f3bbbb3b6c', '057b009a-ef18-4f52-9e72-5cd9e52a77ae', 'Segurança', 'Controle de acesso ao prédio.', 'ShieldCheck', 2),
    ('b339efc6-533f-4fa3-892b-e45bd4869c41', '057b009a-ef18-4f52-9e72-5cd9e52a77ae', 'Prevenção contra incêndio', 'Vistorias e sinalização de emergência.', 'FireExtinguisher', 3),
    ('103e5c3d-9726-482c-9062-0560d7469ea7', 'ca5d0edc-dfa4-4759-8bdd-5a7995166327', 'Equipamentos e eletrodomésticos', 'Conserto de eletrodomésticos e equipamentos elétricos.', 'Refrigerator', 1),
    ('615043bc-ff70-4d63-b1a2-b64d37698bf4', 'ca5d0edc-dfa4-4759-8bdd-5a7995166327', 'Fiação, interruptores e tomadas', 'Tomadas, interruptores, fiação e falta de energia.', 'Plug', 2),
    ('59cc5fa3-2afc-4725-8050-bb6a579a4b9b', 'ca5d0edc-dfa4-4759-8bdd-5a7995166327', 'Iluminação', 'Lâmpadas e luminárias.', 'Lightbulb', 3),
    ('3809305d-5019-4211-aba6-550e19c59f0c', '06bbe7bc-f02c-48b9-baba-a72d4ed13f59', 'Equipamento de som', 'Microfones, caixas de som e mesas de áudio.', 'Speaker', 1),
    ('fea49da9-4dc8-4f35-b279-dc8f68c266d2', '06bbe7bc-f02c-48b9-baba-a72d4ed13f59', 'Equipamento de imagem', 'Projetores, telas e TVs.', 'MonitorPlay', 2),
    ('604d2539-cf95-4cac-8798-2a023c87d2ec', '06bbe7bc-f02c-48b9-baba-a72d4ed13f59', 'Reserva de sala', 'Reserva do auditório e salas de reunião.', 'CalendarCheck', 3);

INSERT INTO `solicitacoes` (`id`, `subcategoria_id`, `nome`, `palavras_chave`, `frente_padrao`, `ordem`) VALUES
    ('1c8b791c-24ca-4ed1-a3ce-993990892700', '24910948-a9db-4913-80d3-25a10997bf2a', 'Cadastro/Exclusão extemporâneo de usuário no SUPRI', 'supri, acesso, cadastro, exclusão, usuário', 'PROPRIA', 1),
    ('325eed0c-d924-40d5-968a-751f1857c5c5', '4d9726f3-f819-42e3-8d97-16be3216b527', 'Pedido extraordinário de materiais de consumo', 'material, papel, toner, caneta, pedido', 'PROPRIA', 1),
    ('880094cd-a0f5-4521-b859-386a9f7b0886', '2346defd-ffcb-446b-8658-95900496293b', 'Autorização de saída externa de bem para manutenção', 'saída, conserto, manutenção externa, patrimônio', 'PROPRIA', 1),
    ('871043c7-e3a2-46f9-930d-17e3a7b2f4ad', '2346defd-ffcb-446b-8658-95900496293b', 'Autorização de saída externa de bem para evento', 'saída, evento, patrimônio', 'PROPRIA', 2),
    ('c70d7fdc-79a7-4a9b-92d6-dc3670e0889f', 'a2e3966f-0302-44c2-a639-d203c635276e', 'Empréstimo temporário de equipamento no prédio', 'emprestar, equipamento, projetor, notebook', 'PROPRIA', 1),
    ('a8953789-3e14-4676-a38c-3a6815b0a03c', 'a2e3966f-0302-44c2-a639-d203c635276e', 'Empréstimo temporário de móvel no prédio', 'emprestar, móvel, cadeira, mesa', 'PROPRIA', 2),
    ('f79b3464-1dac-4d79-a7c9-da3c0c19a7d6', '31bb9ed9-0079-4157-8bdb-63c2f8d0a5a8', 'Transferência de bem entre unidades da SMUL', 'transferir, mudança, patrimônio, unidade', 'PROPRIA', 1),
    ('ec0d87c5-8bfa-4545-ad54-da75ef802050', '3839b90d-a658-402d-8104-20b53aed1506', 'Coleta de inservível', 'quebrado, descarte, recolher, inservível', 'PROPRIA', 1),
    ('1f623812-96f1-419a-9a59-ebf4ce9597e2', '3839b90d-a658-402d-8104-20b53aed1506', 'Coleta de ocioso', 'sem uso, sobrando, recolher, ocioso', 'PROPRIA', 2),
    ('2425469f-547f-46c1-84e6-ee3a2176b274', 'c8ce7b99-2b8b-479c-96c9-761a8cb8a154', 'Comunicação de dano', 'quebrado, avaria, dano, patrimônio', 'PROPRIA', 1),
    ('2324f810-4d08-487a-9889-2d3441f8556a', 'c8ce7b99-2b8b-479c-96c9-761a8cb8a154', 'Comunicação de extravio ou furto', 'sumiu, roubo, furto, extravio, patrimônio', 'PROPRIA', 2),
    ('2d597762-49ab-42ca-8bff-e9f9356a5395', '3b0cd9a8-16a0-472c-9309-3158572a294c', 'Emplacamento de bem novo', 'plaqueta, etiqueta, patrimônio, novo', 'PROPRIA', 1),
    ('4a9eea02-698c-4bd9-b6e2-65a050c99b0a', 'ff293554-13cd-4819-87ab-be720ddb7a75', 'Dedetização', 'barata, rato, inseto, praga, dedetizar', 'CONDOMINIAL', 1),
    ('f634d30f-c139-44ae-9f84-9c0338f31034', '40b7b028-8fef-4e6d-9c27-22f3bbbb3b6c', 'Acesso', 'catraca, crachá, portaria, entrada, acesso', 'CONDOMINIAL', 1),
    ('12e7002e-85c6-4041-a596-a7c71e288360', 'b339efc6-533f-4fa3-892b-e45bd4869c41', 'Atendimento de vistoria dos bombeiros', 'bombeiros, avcb, vistoria', 'CONDOMINIAL', 1),
    ('454b3f74-98cc-40f7-a0f5-8a1ae883a6d9', 'b339efc6-533f-4fa3-892b-e45bd4869c41', 'Sinalização contra incêndio/saída de emergência', 'placa, extintor, saída de emergência, sinalização', 'CONDOMINIAL', 2),
    ('1d74c881-3416-4960-a4c1-55e61fd8b6ec', '103e5c3d-9726-482c-9062-0560d7469ea7', 'Conserto de eletrodomésticos - fogão/cooktop', 'fogão, cooktop, copa, cozinha', 'PROPRIA', 1),
    ('e21fa05d-c208-4480-8b09-b5450c6f8b94', '103e5c3d-9726-482c-9062-0560d7469ea7', 'Conserto de eletrodomésticos - geladeira', 'geladeira, refrigerador, copa, cozinha', 'PROPRIA', 2),
    ('e6c8a090-8b90-4c80-96fe-dd6d6af15201', '103e5c3d-9726-482c-9062-0560d7469ea7', 'Conserto de eletrodomésticos - micro-ondas', 'micro-ondas, microondas, copa, cozinha', 'PROPRIA', 3),
    ('6f80e8d2-e764-4d40-9a54-0f0d7aeab24c', '103e5c3d-9726-482c-9062-0560d7469ea7', 'Ventilador não funciona ou com defeito/avaria/ruído', 'ventilador, barulho, ruído', 'PROPRIA', 4),
    ('7e30586d-629e-4de6-8a4d-3b0c58b0ddfc', '103e5c3d-9726-482c-9062-0560d7469ea7', 'Solicitação de régua/filtro de linha', 'régua, filtro de linha, extensão, benjamim', 'PROPRIA', 5),
    ('038da2c0-d75b-4858-b59d-57032cacaaf3', '615043bc-ff70-4d63-b1a2-b64d37698bf4', 'Fiação solta, exposta ou com mau contato', 'fio, fiação, choque, mau contato', 'PROPRIA', 1),
    ('d2c96082-61ec-4a45-97e1-a1b571c399cb', '615043bc-ff70-4d63-b1a2-b64d37698bf4', 'Interruptor ou tomada não funciona/avariado', 'tomada, interruptor, quebrado', 'PROPRIA', 2),
    ('5401580b-b121-481e-b6e0-a067307c06ad', '615043bc-ff70-4d63-b1a2-b64d37698bf4', 'Falta de energia na sala ou andar', 'sem luz, sem energia, queda de energia, disjuntor', 'PROPRIA', 3),
    ('d59b35b4-af22-4f39-aeb0-1030e6f2f9df', '615043bc-ff70-4d63-b1a2-b64d37698bf4', 'Instalação de tomada', 'nova tomada, instalar, ponto elétrico', 'PROPRIA', 4),
    ('05415822-04f0-4104-a10d-9463a56ce350', '59cc5fa3-2afc-4725-8050-bb6a579a4b9b', 'Lâmpada queimada ou com mau contato', 'lâmpada, luz, queimada, piscando, apagada', 'PROPRIA', 1),
    ('e1487b22-4231-419c-84ed-e879fd58bdcf', '59cc5fa3-2afc-4725-8050-bb6a579a4b9b', 'Iluminação insuficiente', 'escuro, pouca luz, iluminação', 'PROPRIA', 2);

-- ---------------------------------------------------------------------------
-- Chamados antigos: a categoria é deduzida do tipo legado (ids fixos da
-- migration 20261124163000_tipo_chamado). Subcategoria/solicitação ficam
-- nulas: esses chamados entram na fila de reclassificação. "Outros" fica sem
-- categoria. O tipo_id é preservado em todos.
-- ---------------------------------------------------------------------------
UPDATE `ordens` SET `categoria_id` = 'ca5d0edc-dfa4-4759-8bdd-5a7995166327' WHERE `tipo_id` = 'a70d2a41-1cad-4c36-a57f-939173ba8796';
UPDATE `ordens` SET `categoria_id` = '3e98ca53-3580-4cea-97c6-b5fc971ec372' WHERE `tipo_id` = '3fdaa178-8008-46a5-81ad-6f5e032fc640';

-- Telefonia foi descontinuada (reunião de 10/12/2026): sai do formulário,
-- os chamados antigos continuam com o tipo para consulta.
UPDATE `tipos_chamado` SET `status` = false WHERE `id` = 'f985d498-4dde-4d52-aaeb-4d023895e4ee';
