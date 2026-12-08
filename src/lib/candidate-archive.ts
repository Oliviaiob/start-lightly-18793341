import { z } from "zod";

export const candidateArchiveInput = z.object({ id: z.string().uuid(), archive: z.boolean() });

/** Archiving changes visibility only, never candidate workflow or related history. */
export function candidateArchiveValues(archive: boolean, now: string) {
  return { archived_at: archive ? now : null };
}
