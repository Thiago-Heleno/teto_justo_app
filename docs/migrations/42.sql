BEGIN;

ALTER TABLE pertencer
  ADD COLUMN IF NOT EXISTS em_ferias BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS convite_casa (
  codigo TEXT PRIMARY KEY,
  fk_casa_id UUID NOT NULL REFERENCES casa(id) ON DELETE CASCADE,
  fk_emissor_id UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  expira_em TIMESTAMPTZ NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_convite_casa_casa_expira
  ON convite_casa (fk_casa_id, expira_em);

ALTER TABLE convite_casa ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE convite_casa FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE convite_casa TO service_role;

COMMIT;
