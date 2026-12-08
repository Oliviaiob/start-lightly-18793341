import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { candidateArchiveInput, candidateArchiveValues } from "../lib/candidate-archive";

test("archiving changes visibility only and retains workflow and history", () => {
  deepStrictEqual(candidateArchiveValues(true, "2026-12-08T21:48:00.000Z"), { archived_at: "2026-12-08T21:48:00.000Z" });
});
test("restoring removes the archive marker", () => {
  deepStrictEqual(candidateArchiveValues(false, "2026-12-08T21:48:00.000Z"), { archived_at: null });
});
test("archive requests require a candidate UUID and an explicit decision", () => {
  strictEqual(candidateArchiveInput.safeParse({ id: "not-an-id", archive: true }).success, false);
  strictEqual(candidateArchiveInput.safeParse({ id: "f0b2c6c9-d8bd-43e5-acb3-bbbd23898fb8", archive: "true" }).success, false);
  strictEqual(candidateArchiveInput.safeParse({ id: "f0b2c6c9-d8bd-43e5-acb3-bbbd23898fb8", archive: true }).success, true);
});
