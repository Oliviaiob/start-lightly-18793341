import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import {
  getCandidatesWithResubmittedDocs,
  getResubmittedDocumentTypes,
} from "./resubmitted-documents";

test("flags a document type when a pending upload is newer than a rejected upload for the same candidate", () => {
  const result = getResubmittedDocumentTypes([
    { id: "1", candidate_id: "c1", document_type: "proof_of_id", status: "rejected", uploaded_at: "2026-12-01T10:00:00Z" },
    { id: "2", candidate_id: "c1", document_type: "proof_of_id", status: "pending", uploaded_at: "2026-12-02T10:00:00Z" },
  ]);
  strictEqual(result.has("proof_of_id"), true);
});

test("does not flag a document type when the rejected row is newer than the pending row", () => {
  const result = getResubmittedDocumentTypes([
    { id: "1", candidate_id: "c1", document_type: "proof_of_id", status: "pending", uploaded_at: "2026-12-01T10:00:00Z" },
    { id: "2", candidate_id: "c1", document_type: "proof_of_id", status: "rejected", uploaded_at: "2026-12-02T10:00:00Z" },
  ]);
  strictEqual(result.has("proof_of_id"), false);
});

test("does not flag a document type with only a pending upload and no prior rejection", () => {
  const result = getResubmittedDocumentTypes([
    { id: "1", candidate_id: "c1", document_type: "dbs_certificate", status: "pending", uploaded_at: "2026-12-02T10:00:00Z" },
  ]);
  strictEqual(result.has("dbs_certificate"), false);
});

test("counts candidates whose compliance checklist has a pending column with a corresponding rejected document", () => {
  const result = getCandidatesWithResubmittedDocs(
    [
      { candidate_id: "c1", proof_of_id: "pending", dbs_certificate: "approved" },
      { candidate_id: "c2", proof_of_id: "approved", dbs_certificate: "rejected" },
      { candidate_id: "c3", qualification_certificates: "pending" },
    ],
    [
      { candidate_id: "c1", document_type: "proof_of_id" },
      { candidate_id: "c2", document_type: "dbs_certificate" },
      { candidate_id: "c3", document_type: "qualification_certificate" },
    ],
  );
  deepStrictEqual(Array.from(result).sort(), ["c1", "c3"]);
});