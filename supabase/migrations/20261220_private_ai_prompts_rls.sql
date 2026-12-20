-- ============================================================================
-- AI Tutor: Strict Zero-Exposure Row Level Security (RLS) Migration (Supabase)
-- Stores private operational AI prompt pack outside Git & Vercel 4 KB Env limit.
-- ALL client access (anon & authenticated JWT) is explicitly DENIED.
-- Only the backend server using SUPABASE_SERVICE_ROLE_KEY may read/write.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.private_ai_prompts (
  id TEXT PRIMARY KEY,
  pack_version TEXT NOT NULL,
  app_compat_version TEXT NOT NULL DEFAULT '2.0.0',
  sha256 TEXT NOT NULL,
  prompt_count INTEGER NOT NULL CHECK (prompt_count >= 0),
  payload_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.private_ai_prompts ENABLE ROW LEVEL SECURITY;

-- Force RLS even for table owners if non-superuser, while service_role bypasses RLS
ALTER TABLE public.private_ai_prompts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS deny_all_client_private_ai_prompts ON public.private_ai_prompts;
CREATE POLICY deny_all_client_private_ai_prompts
  ON public.private_ai_prompts
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (FALSE)
  WITH CHECK (FALSE);

REVOKE ALL ON TABLE public.private_ai_prompts FROM anon, authenticated;
