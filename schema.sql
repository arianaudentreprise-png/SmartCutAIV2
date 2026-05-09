-- Database schema for SmartCut AI (PostgreSQL / Supabase)
CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL, -- 'analyzing', 'processing', 'completed', 'error'
  progress REAL DEFAULT 0,
  result_path TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS) if needed, but for internal job tracking we'll use service role
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;

-- Simple policy for demonstration (allow all for now, or use service role)
CREATE POLICY "Enable all for service role" ON jobs USING (true) WITH CHECK (true);
