CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('join', 'donation')),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'contacted', 'intent', 'claimed', 'verified', 'rejected')),
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  amount INTEGER CHECK (amount IS NULL OR (amount >= 1 AND amount <= 100000)),
  upi_ref TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_received_at
  ON submissions (received_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_type
  ON submissions (type);

CREATE INDEX IF NOT EXISTS idx_submissions_status
  ON submissions (status);
