-- Andares cadastrados: as salas passam a ficar sempre num andar cadastrado.
-- Só acrescenta. Os andares já usados (nas salas e nos chamados antigos, entre
-- -5 e 60) entram cadastrados; o texto andar/sala dos chamados não muda.

-- CreateTable
CREATE TABLE `andares` (
    `id` VARCHAR(191) NOT NULL,
    `numero` INTEGER NOT NULL,
    `status` BOOLEAN NOT NULL DEFAULT true,
    `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `atualizadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `andares_numero_key`(`numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Backfill
INSERT INTO `andares` (`id`, `numero`)
SELECT UUID(), n.numero FROM (
    SELECT `andar` AS numero FROM `salas`
    UNION
    SELECT `andar` FROM `ordens` WHERE `andar` BETWEEN -5 AND 60
) AS n;

-- AddForeignKey
ALTER TABLE `salas` ADD CONSTRAINT `salas_andar_fkey` FOREIGN KEY (`andar`) REFERENCES `andares`(`numero`) ON DELETE RESTRICT ON UPDATE CASCADE;
