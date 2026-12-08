ALTER TABLE public.candidates ADD COLUMN archived_at timestamptz;
CREATE INDEX candidates_unarchived_idx ON public.candidates (id) WHERE archived_at IS NULL;
CREATE OR REPLACE FUNCTION public.guard_candidate_archive() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.archived_at IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.archived_at IS DISTINCT FROM OLD.archived_at) THEN
    IF current_user <> 'service_role' AND NOT coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
      RAISE EXCEPTION 'Only CRM administrators can archive or restore candidates' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_candidate_archive BEFORE INSERT OR UPDATE ON public.candidates FOR EACH ROW EXECUTE FUNCTION public.guard_candidate_archive();