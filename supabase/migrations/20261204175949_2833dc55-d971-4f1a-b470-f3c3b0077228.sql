GRANT SELECT ON public.candidate_payment_details TO authenticated;

CREATE POLICY staff_read_payment_details
ON public.candidate_payment_details
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));