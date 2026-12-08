import type { SupabaseClient } from "@supabase/supabase-js";

export const COMPLIANCE_DOC_COLUMNS = [
  "right_to_work",
  "proof_of_id",
  "proof_of_address_1",
  "proof_of_address_2",
  "passport_photo",
  "ni_number_check",
  "dbs_certificate",
  "dbs_update_service_check",
  "childrens_barred_list",
  "qualification_certificates",
  "paediatric_first_aid_cert",
  "safeguarding_training_cert",
  "work_reference_1",
  "work_reference_2",
  "character_reference",
] as const;

export type CandidateDocLite = {
  id?: string | null;
  candidate_id?: string | null;
  document_type: string | null;
  status: string | null;
  uploaded_at?: string | null;
};

export type ComplianceChecklistLite = {
  candidate_id: string | null;
  [key: string]: unknown;
};

export function documentTypeToChecklistColumn(documentType: string): string {
  return documentType === "qualification_certificate" ? "qualification_certificates" : documentType;
}

function toTimestamp(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Returns the set of document_type values (plus mapped checklist column names)
 * where a row with status === 'pending' exists AND at least one older row for
 * the same candidate_id + document_type exists with status === 'rejected'.
 */
export function getResubmittedDocumentTypes(docs: CandidateDocLite[]): Set<string> {
  const byGroup = new Map<string, CandidateDocLite[]>();
  for (const doc of docs) {
    if (!doc.document_type) continue;
    const key = `${doc.candidate_id ?? ""}::${doc.document_type}`;
    const list = byGroup.get(key);
    if (list) list.push(doc);
    else byGroup.set(key, [doc]);
  }

  const resubmitted = new Set<string>();
  for (const group of byGroup.values()) {
    const pendingRows = group.filter((d) => d.status === "pending");
    const rejectedRows = group.filter((d) => d.status === "rejected");
    if (pendingRows.length === 0 || rejectedRows.length === 0) continue;

    const hasOlderRejection = pendingRows.some((p) => {
      const pTime = toTimestamp(p.uploaded_at);
      return rejectedRows.some((r) => {
        const rTime = toTimestamp(r.uploaded_at);
        if (pTime !== null && rTime !== null) return rTime < pTime;
        return p.id !== r.id;
      });
    });

    if (hasOlderRejection) {
      const docType = group[0]?.document_type;
      if (docType) {
        resubmitted.add(docType);
        resubmitted.add(documentTypeToChecklistColumn(docType));
      }
    }
  }

  return resubmitted;
}

/**
 * Returns the set of candidate_ids that have at least one compliance_checklists
 * column set to 'pending' with a corresponding rejected candidate_documents row.
 */
export function getCandidatesWithResubmittedDocs(
  checklists: ComplianceChecklistLite[],
  rejectedDocs: Pick<CandidateDocLite, "candidate_id" | "document_type">[],
): Set<string> {
  const rejectedByCandidate = new Map<string, Set<string>>();
  for (const doc of rejectedDocs) {
    if (!doc.candidate_id || !doc.document_type) continue;
    const col = documentTypeToChecklistColumn(doc.document_type);
    let set = rejectedByCandidate.get(doc.candidate_id);
    if (!set) {
      set = new Set<string>();
      rejectedByCandidate.set(doc.candidate_id, set);
    }
    set.add(col);
  }

  const result = new Set<string>();
  for (const cl of checklists) {
    if (!cl.candidate_id) continue;
    const rejectedCols = rejectedByCandidate.get(cl.candidate_id);
    if (!rejectedCols || rejectedCols.size === 0) continue;
    for (const col of COMPLIANCE_DOC_COLUMNS) {
      if (cl[col] === "pending" && rejectedCols.has(col)) {
        result.add(cl.candidate_id);
        break;
      }
    }
  }

  return result;
}

/**
 * Queries Supabase for all candidate_ids with at least one re-submitted
 * document awaiting review (compliance_checklists column = 'pending' and a
 * corresponding rejected candidate_documents row).
 */
export async function fetchResubmittedCandidateIds(supabase: SupabaseClient<any>): Promise<Set<string>> {
  const { data: rejectedDocs, error: docErr } = await supabase
    .from("candidate_documents")
    .select("candidate_id, document_type")
    .eq("status", "rejected");

  if (docErr || !rejectedDocs || rejectedDocs.length === 0) {
    return new Set<string>();
  }

  const candidateIds = Array.from(
    new Set(
      (rejectedDocs as { candidate_id: string | null }[])
        .map((d) => d.candidate_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  if (candidateIds.length === 0) return new Set<string>();

  const { data: checklists, error: clErr } = await supabase
    .from("compliance_checklists")
    .select(`candidate_id,${COMPLIANCE_DOC_COLUMNS.join(",")},candidates!inner(archived_at)`)
    .is("candidates.archived_at", null)
    .in("candidate_id", candidateIds);

  if (clErr || !checklists) return new Set<string>();

  return getCandidatesWithResubmittedDocs(
    checklists as unknown as ComplianceChecklistLite[],
    rejectedDocs as Pick<CandidateDocLite, "candidate_id" | "document_type">[],
  );
}