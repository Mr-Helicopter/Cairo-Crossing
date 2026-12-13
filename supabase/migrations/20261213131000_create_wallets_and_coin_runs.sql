CREATE TABLE public.wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_award_at timestamptz
);

CREATE TABLE public.coin_runs (
  run_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  coins integer NOT NULL CHECK (coins >= 0 AND coins <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_coin_runs_user_created ON public.coin_runs (user_id, created_at DESC);

ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.wallets FROM anon, authenticated;
GRANT SELECT ON TABLE public.wallets TO authenticated;

REVOKE ALL ON TABLE public.coin_runs FROM anon, authenticated;

CREATE POLICY "Users can read own wallet"
  ON public.wallets
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.award_coins(
  p_run_id uuid,
  p_coins integer
)
RETURNS TABLE (balance integer, awarded integer, duplicate boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_balance integer;
  v_last_award_at timestamptz;
  v_inserted_run_id uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_run_id IS NULL THEN
    RAISE EXCEPTION 'Run ID is required';
  END IF;

  IF p_coins IS NULL OR p_coins < 0 OR p_coins > 200 THEN
    RAISE EXCEPTION 'Coins out of valid range';
  END IF;

  -- Ensure wallet row exists, then lock it before checking cooldown so concurrent calls serialize
  INSERT INTO public.wallets (user_id, balance, updated_at)
  VALUES (v_uid, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT w.balance, w.last_award_at
  INTO v_balance, v_last_award_at
  FROM public.wallets w
  WHERE w.user_id = v_uid
  FOR UPDATE;

  -- Check for already-credited run_id BEFORE cooldown so duplicate retries succeed
  IF EXISTS (SELECT 1 FROM public.coin_runs cr WHERE cr.run_id = p_run_id) THEN
    RETURN QUERY SELECT v_balance, 0, true;
    RETURN;
  END IF;

  -- Enforce 2s cooldown for new non-duplicate runs
  IF v_last_award_at IS NOT NULL AND v_last_award_at > now() - interval '2 seconds' THEN
    RAISE EXCEPTION 'Rate limit exceeded';
  END IF;

  -- Record run idempotently; increment balance only if the insert actually happened
  INSERT INTO public.coin_runs (run_id, user_id, coins, created_at)
  VALUES (p_run_id, v_uid, p_coins, now())
  ON CONFLICT (run_id) DO NOTHING
  RETURNING run_id INTO v_inserted_run_id;

  IF v_inserted_run_id IS NULL THEN
    RETURN QUERY SELECT v_balance, 0, true;
    RETURN;
  END IF;

  UPDATE public.wallets w
  SET balance = w.balance + p_coins,
      updated_at = now(),
      last_award_at = now()
  WHERE w.user_id = v_uid
  RETURNING w.balance INTO v_balance;

  RETURN QUERY SELECT v_balance, p_coins, false;
END;
$$;

REVOKE ALL ON FUNCTION public.award_coins(uuid, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.award_coins(uuid, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.award_coins(uuid, integer) TO authenticated;
