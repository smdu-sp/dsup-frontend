-- Conversa do chamado (mensagens entre solicitante e equipe técnica, com notas
-- internas) e vínculo opcional de anexos a mensagens. Só acrescenta.

-- AlterTable
ALTER TABLE `anexos` ADD COLUMN `mensagem_id` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `mensagens` (
    `id` VARCHAR(191) NOT NULL,
    `ordem_id` VARCHAR(191) NOT NULL,
    `autor_id` VARCHAR(191) NOT NULL,
    `texto` TEXT NOT NULL,
    `interna` BOOLEAN NOT NULL DEFAULT false,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `mensagens_ordem_id_criadoEm_idx`(`ordem_id`, `criadoEm`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `anexos_mensagem_id_idx` ON `anexos`(`mensagem_id`);

-- AddForeignKey
ALTER TABLE `anexos` ADD CONSTRAINT `anexos_mensagem_id_fkey` FOREIGN KEY (`mensagem_id`) REFERENCES `mensagens`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mensagens` ADD CONSTRAINT `mensagens_ordem_id_fkey` FOREIGN KEY (`ordem_id`) REFERENCES `ordens`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mensagens` ADD CONSTRAINT `mensagens_autor_id_fkey` FOREIGN KEY (`autor_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

