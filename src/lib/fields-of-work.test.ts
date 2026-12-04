import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import {
  FIELDS_OF_WORK_LABELS,
  WORK_TYPE_FILTER_OPTIONS,
  fieldsOfWorkLabel,
} from "./fields-of-work";

test("the four new work types map to their requested labels", () => {
  strictEqual(FIELDS_OF_WORK_LABELS["tutoring"], "Tutoring");
  strictEqual(FIELDS_OF_WORK_LABELS["sports_enrichment"], "Sports & Enrichment");
  strictEqual(FIELDS_OF_WORK_LABELS["pastoral_behavioural"], "Pastoral & Behavioural");
  strictEqual(
    FIELDS_OF_WORK_LABELS["childrens_health_therapy"],
    "Children's Health & Therapy",
  );
});

test("the four new work types are offered in filters with snake_case values", () => {
  deepStrictEqual(WORK_TYPE_FILTER_OPTIONS, [
    { value: "tutoring", label: "Tutoring" },
    { value: "sports_enrichment", label: "Sports & Enrichment" },
    { value: "pastoral_behavioural", label: "Pastoral & Behavioural" },
    { value: "childrens_health_therapy", label: "Children's Health & Therapy" },
  ]);
});

test("values with no label keep the previous display treatment", () => {
  strictEqual(fieldsOfWorkLabel("supported_living"), "SUPPORTED LIVING");
  strictEqual(fieldsOfWorkLabel("tutoring"), "Tutoring");
});
