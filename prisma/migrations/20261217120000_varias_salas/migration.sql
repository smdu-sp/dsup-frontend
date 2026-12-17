-- Chamado com mais de uma sala (do mesmo andar). ordens.sala_id continua
-- sendo a sala principal; esta tabela guarda todas.

-- CreateTable
CREATE TABLE `ordem_salas` (
    `ordem_id` VARCHAR(191) NOT NULL,
    `sala_id` VARCHAR(191) NOT NULL,
    INDEX `ordem_salas_sala_id_idx`(`sala_id`),
    PRIMARY KEY (`ordem_id`, `sala_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ordem_salas` ADD CONSTRAINT `ordem_salas_ordem_id_fkey` FOREIGN KEY (`ordem_id`) REFERENCES `ordens`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordem_salas` ADD CONSTRAINT `ordem_salas_sala_id_fkey` FOREIGN KEY (`sala_id`) REFERENCES `salas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: a sala que cada chamado já tem.
INSERT INTO `ordem_salas` (`ordem_id`, `sala_id`)
SELECT `id`, `sala_id` FROM `ordens` WHERE `sala_id` IS NOT NULL;
