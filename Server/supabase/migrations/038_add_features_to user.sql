  ALTER TABLE users ADD COLUMN features text[] DEFAULT ARRAY[]::text[];
  CREATE INDEX idx_users_features ON users USING GIN (features);