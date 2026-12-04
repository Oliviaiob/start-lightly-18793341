ALTER TABLE public.clients
DROP CONSTRAINT IF EXISTS clients_client_type_check;

ALTER TABLE public.clients
ADD CONSTRAINT clients_client_type_check
CHECK (
  client_type = ANY (ARRAY[
    'nursery'::text,
    'school'::text,
    'send_specialist'::text,
    'private_family'::text,
    'tuition_learning'::text,
    'therapy_wellbeing'::text,
    'sports_activity'::text,
    'workshop_training'::text,
    'other'::text
  ])
);