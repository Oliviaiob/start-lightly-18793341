DROP POLICY IF EXISTS "authenticated_read_agency" ON public.agency_settings;

DROP POLICY IF EXISTS "pay_rates_read" ON public.pay_rates;

DROP POLICY IF EXISTS "Anyone can read agent status" ON public.agent_status;
CREATE POLICY "Owners can read agent status"
ON public.agent_status
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'owner'::public.app_role));

DROP POLICY IF EXISTS "Anyone can read agent audit" ON public.agent_status_audit;
CREATE POLICY "Owners can read agent audit"
ON public.agent_status_audit
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'owner'::public.app_role));

DROP POLICY IF EXISTS "Authenticated can read all jobs" ON public.jobs;

DROP POLICY IF EXISTS "company_documents_read" ON public.company_documents;

DROP POLICY IF EXISTS "Anyone can submit an application" ON public.job_site_applications;
CREATE POLICY "Anyone can submit an application"
ON public.job_site_applications
FOR INSERT
TO anon, authenticated
WITH CHECK (
  source = 'jobs_site'
  AND status = 'new'
  AND candidate_id IS NULL
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
  AND opened_at IS NULL
  AND char_length(btrim(first_name)) BETWEEN 1 AND 100
  AND char_length(btrim(last_name)) BETWEEN 1 AND 100
  AND char_length(btrim(email)) BETWEEN 3 AND 320
  AND email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
);

DROP POLICY IF EXISTS "company_docs_read" ON storage.objects;
CREATE POLICY "company_docs_read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-docs'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Anon can upload to applications folder" ON storage.objects;