ALTER TABLE public.scores
  ADD COLUMN character text NOT NULL DEFAULT 'student';

ALTER TABLE public.scores
  ADD CONSTRAINT scores_character_valid
  CHECK (character IN ('student', 'cat', 'gas_guy'));

ALTER TABLE public.scores
  DROP CONSTRAINT scores_pkey;

ALTER TABLE public.scores
  ADD PRIMARY KEY (user_id, character);

DROP INDEX IF EXISTS public.idx_scores_leaderboard;

CREATE INDEX idx_scores_leaderboard
  ON public.scores (character, best_score DESC, updated_at ASC);

DROP FUNCTION IF EXISTS public.submit_score(text, integer);

CREATE OR REPLACE FUNCTION public.submit_score(
  p_name text,
  p_score integer,
  p_character text DEFAULT 'student'
)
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

  IF p_character IS NULL OR p_character NOT IN ('student', 'cat', 'gas_guy') THEN
    RAISE EXCEPTION 'Invalid character';
  END IF;

  INSERT INTO public.scores (user_id, character, name, best_score, updated_at)
  VALUES (v_uid, p_character, v_name, p_score, now())
  ON CONFLICT (user_id, character) DO UPDATE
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

REVOKE ALL ON FUNCTION public.submit_score(text, integer, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.submit_score(text, integer, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.submit_score(text, integer, text) TO authenticated;
