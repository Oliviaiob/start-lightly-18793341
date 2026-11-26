import { test } from "node:test";
import { deepStrictEqual } from "node:assert";
import { CANDIDATE_SECTORS } from "./candidate-sectors";

test("candidate sector choices contain the exact requested values in order", () => {
  deepStrictEqual([...CANDIDATE_SECTORS], [
    "Early Years & Childcare",
    "Schools & Education",
    "SEND & Additional Needs",
    "Nannies & Private Childcare",
    "Tutors & Learning Support",
    "Pastoral Care & Wellbeing",
    "Children's Health & Therapy",
    "Sports & Enrichment",
    "Specialists & Consultants",
    "Workshops & Training",
    "Other",
  ]);
});