
-- SnapUI PostgreSQL Schema
-- Run this in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Users (mirrors Supabase auth.users) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.users (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT UNIQUE NOT NULL,
  full_name   TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-create user row on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ─── Subscriptions ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan                TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'starter', 'pro', 'team')),
  razorpay_payment_id TEXT,
  razorpay_order_id   TEXT,
  valid_until         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Screenshots ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.screenshots (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  imgur_url   TEXT NOT NULL,
  imgur_id    TEXT,
  title       TEXT DEFAULT 'Untitled Screenshot',
  xpath       TEXT,
  page_url    TEXT,
  page_title  TEXT,
  is_private  BOOLEAN DEFAULT FALSE,
  plan        TEXT DEFAULT 'free',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_screenshots_user_id ON public.screenshots(user_id);
CREATE INDEX IF NOT EXISTS idx_screenshots_created_at ON public.screenshots(created_at DESC);

-- ─── Bug Reports ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.bug_reports (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  screenshot_id UUID REFERENCES public.screenshots(id) ON DELETE SET NULL,
  page_url      TEXT,
  page_title    TEXT,
  xpath         TEXT,
  user_note     TEXT,
  ai_provider   TEXT CHECK (ai_provider IN ('openai', 'claude')),
  report        JSONB NOT NULL,  -- Full AI response JSON
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bug_reports_user_id ON public.bug_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_bug_reports_created_at ON public.bug_reports(created_at DESC);

-- ─── Row Level Security ────────────────────────────────────────────────────────
ALTER TABLE public.users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screenshots  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bug_reports  ENABLE ROW LEVEL SECURITY;

-- Users: can only see/edit their own row
CREATE POLICY "users_self" ON public.users
  FOR ALL USING (auth.uid() = id);

-- Subscriptions: own row only
CREATE POLICY "subscriptions_self" ON public.subscriptions
  FOR ALL USING (auth.uid() = user_id);

-- Screenshots: own screenshots + public screenshots
CREATE POLICY "screenshots_own" ON public.screenshots
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "screenshots_public_read" ON public.screenshots
  FOR SELECT USING (is_private = FALSE);

-- Bug reports: own only
CREATE POLICY "bug_reports_own" ON public.bug_reports
  FOR ALL USING (auth.uid() = user_id);
