-- Reclassificação de chamados: marca de "revisado, fora do catálogo". Só acrescenta.

-- AlterTable
ALTER TABLE `ordens` ADD COLUMN `fora_catalogo` BOOLEAN NOT NULL DEFAULT false;

