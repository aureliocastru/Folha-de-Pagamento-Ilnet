-- O passo "Apps" da finalização da OS pelo celular (pedido de 04/12/2026): o
-- técnico diz, de cada app da lista (CAS TV e SAC), se instalou no cliente —
-- com a foto, que vai para os arquivos da OS no IXC — ou por que não.
--
-- Nulo nas finalizações de antes do passo.
ALTER TABLE "finalizacoes_de_os" ADD COLUMN "apps" JSONB;
