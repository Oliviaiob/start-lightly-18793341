CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;
ALTER FUNCTION public.invite_candidate_to_booking(uuid,uuid) SET SCHEMA private;
CREATE FUNCTION public.invite_candidate_to_booking(p_booking_id uuid,p_candidate_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT private.invite_candidate_to_booking(p_booking_id,p_candidate_id);
$$;
REVOKE ALL ON FUNCTION public.invite_candidate_to_booking(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.invite_candidate_to_booking(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION private.invite_candidate_to_booking(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.invite_candidate_to_booking(uuid,uuid) TO authenticated;