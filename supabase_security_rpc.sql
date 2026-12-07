-- Sahara Gather Connect — Optional Hardened Security RPCs
-- Run in Supabase SQL Editor when ready to lock down points, waitlist promotion, and reviews server-side.

-- 1) Atomic Waitlist Promotion Trigger when an attending RSVP is cancelled
CREATE OR REPLACE FUNCTION public.promote_next_waitlist_rsvp()
RETURNS TRIGGER AS $$
DECLARE
  next_rsvp_id UUID;
BEGIN
  IF OLD.status = 'attending' AND NEW.status = 'cancelled' THEN
    SELECT id INTO next_rsvp_id
    FROM public.rsvps
    WHERE event_id = OLD.event_id
      AND status = 'waitlist'
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF next_rsvp_id IS NOT NULL THEN
      UPDATE public.rsvps
      SET status = 'attending'
      WHERE id = next_rsvp_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_promote_next_waitlist ON public.rsvps;
CREATE TRIGGER trg_promote_next_waitlist
  AFTER UPDATE OF status ON public.rsvps
  FOR EACH ROW
  EXECUTE PROCEDURE public.promote_next_waitlist_rsvp();

-- 2) Safe Server-Side Points Award RPC (prevents client-side tampering)
CREATE OR REPLACE FUNCTION public.award_user_points(p_points INTEGER)
RETURNS TABLE(new_points INTEGER, new_badge TEXT) AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_pts INTEGER;
  v_badge TEXT;
BEGIN
  IF v_uid IS NULL OR p_points <= 0 OR p_points > 50 THEN
    RAISE EXCEPTION 'Invalid points request';
  END IF;

  UPDATE public.users
  SET points = COALESCE(points, 0) + p_points
  WHERE id = v_uid
  RETURNING points INTO v_pts;

  v_badge := CASE
    WHEN v_pts >= 200 THEN 'سفير وارجلان'
    WHEN v_pts >= 100 THEN 'مكتشف التراث'
    WHEN v_pts >= 30 THEN 'حاضر نشط'
    ELSE 'عضو نشط'
  END;

  UPDATE public.users SET badge = v_badge WHERE id = v_uid;

  RETURN QUERY SELECT v_pts, v_badge;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.award_user_points(INTEGER) TO authenticated;
