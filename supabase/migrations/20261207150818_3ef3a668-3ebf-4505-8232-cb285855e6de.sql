CREATE POLICY "Owners can read agency settings"
ON public.agency_settings
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'owner'::public.app_role));

CREATE POLICY "Owners can read pay rates"
ON public.pay_rates
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'owner'::public.app_role));

CREATE POLICY "Owners and recruiters can read jobs"
ON public.jobs
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'owner'::public.app_role)
  OR public.has_role(auth.uid(), 'recruiter'::public.app_role)
);

CREATE POLICY "Owners can read company documents"
ON public.company_documents
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'owner'::public.app_role));

DROP POLICY IF EXISTS "company_docs_read" ON storage.objects;
CREATE POLICY "company_docs_read"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'company-docs'
  AND (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'owner'::public.app_role)
  )
);