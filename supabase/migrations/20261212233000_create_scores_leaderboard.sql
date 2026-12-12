CREATE TABLE public.scores (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  best_score integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT scores_name_trimmed CHECK (name = btrim(name)),
  CONSTRAINT scores_name_length CHECK (char_length(name) BETWEEN 2 AND 16),
  CONSTRAINT scores_name_chars CHECK (name ~ E'^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9 _-]+$'),
  CONSTRAINT scores_best_score_range CHECK (best_score >= 0 AND best_score <= 100000)
);

CREATE INDEX idx_scores_leaderboard ON public.scores (best_score DESC, updated_at ASC);

ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.scores FROM anon, authenticated;
GRANT SELECT ON TABLE public.scores TO anon, authenticated;

CREATE POLICY "Anyone can read leaderboard"
  ON public.scores
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.submit_score(p_name text, p_score integer)
RETURNS public.scores
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_name text;
  v_row public.scores;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_name IS NULL THEN
    RAISE EXCEPTION 'Name is required';
  END IF;

  v_name := btrim(p_name);
  IF char_length(v_name) < 2 OR char_length(v_name) > 16 THEN
    RAISE EXCEPTION 'Name must be between 2 and 16 characters';
  END IF;

  IF v_name !~ E'^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9 _-]+$' THEN
    RAISE EXCEPTION 'Name contains invalid characters';
  END IF;

  IF p_score IS NULL OR p_score < 0 OR p_score > 100000 THEN
    RAISE EXCEPTION 'Score out of valid range';
  END IF;

  INSERT INTO public.scores (user_id, name, best_score, updated_at)
  VALUES (v_uid, v_name, p_score, now())
  ON CONFLICT (user_id) DO UPDATE
    SET name = EXCLUDED.name,
        best_score = GREATEST(public.scores.best_score, EXCLUDED.best_score),
        updated_at = CASE
          WHEN EXCLUDED.best_score > public.scores.best_score THEN now()
          ELSE public.scores.updated_at
        END
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_score(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_score(text, integer) TO authenticated;
