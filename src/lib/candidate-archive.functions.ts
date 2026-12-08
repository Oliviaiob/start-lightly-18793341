import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { candidateArchiveInput, candidateArchiveValues } from "./candidate-archive";

export const setCandidateArchived = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => candidateArchiveInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Only CRM administrators can archive or restore candidates.");
    const { data: candidate, error } = await context.supabase.from("candidates")
      .update(candidateArchiveValues(data.archive, new Date().toISOString()))
      .eq("id", data.id).select("id,archived_at").single();
    if (error || !candidate) throw new Error("The candidate could not be updated. Please try again.");
    return candidate;
  });
