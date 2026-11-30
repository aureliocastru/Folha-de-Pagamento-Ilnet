-- A despesa mensal pode ter número de parcelas (pedido de 30/11/2026).
--
-- Ela conta e para na última como o consórcio, mas continua entre as mensais.
ALTER TABLE "despesas_recorrentes"
  ADD COLUMN "eh_mensal" BOOLEAN NOT NULL DEFAULT false;
