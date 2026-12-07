DROP POLICY IF EXISTS "admins_manage_agency" ON public.agency_settings;
DROP POLICY IF EXISTS "Owners can read agency settings" ON public.agency_settings;
CREATE POLICY "Staff can read agency settings"
ON public.agency_settings FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'owner'::public.app_role)
);
CREATE POLICY "Admins can add agency settings"
ON public.agency_settings FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can edit agency settings"
ON public.agency_settings FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can remove agency settings"
ON public.agency_settings FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "pay_rates_admin_write" ON public.pay_rates;
DROP POLICY IF EXISTS "Owners can read pay rates" ON public.pay_rates;
CREATE POLICY "Staff can read pay rates"
ON public.pay_rates FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'owner'::public.app_role)
);
CREATE POLICY "Admins can add pay rates"
ON public.pay_rates FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can edit pay rates"
ON public.pay_rates FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can remove pay rates"
ON public.pay_rates FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "staff_all" ON public.jobs;
DROP POLICY IF EXISTS "Owners and recruiters can read jobs" ON public.jobs;
CREATE POLICY "Staff can read jobs"
ON public.jobs FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'owner'::public.app_role)
  OR public.has_role(auth.uid(), 'recruiter'::public.app_role)
);
CREATE POLICY "Admins can add jobs"
ON public.jobs FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can edit jobs"
ON public.jobs FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can remove jobs"
ON public.jobs FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "company_documents_admin_write" ON public.company_documents;
DROP POLICY IF EXISTS "Owners can read company documents" ON public.company_documents;
CREATE POLICY "Staff can read company documents"
ON public.company_documents FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'owner'::public.app_role)
);
CREATE POLICY "Admins can add company documents"
ON public.company_documents FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can edit company documents"
ON public.company_documents FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can remove company documents"
ON public.company_documents FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));