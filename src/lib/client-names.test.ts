import { it } from "node:test";
import assert from "node:assert/strict";
import { candidateClientName } from "./client-names";

it("uses Private Family, Croydon instead of Jane Bower for candidates", () => {
  assert.equal(candidateClientName({ company_name: "Jane Bower", display_name: "Private Family, Croydon" }), "Private Family, Croydon");
});
it("falls back to Jane Bower when display name is unset", () => {
  assert.equal(candidateClientName({ company_name: "Jane Bower", display_name: null }), "Jane Bower");
});
it("falls back to Jane Bower when display name is empty", () => {
  assert.equal(candidateClientName({ company_name: "Jane Bower", display_name: "" }), "Jane Bower");
});
it("treats a whitespace-only display name as empty", () => {
  assert.equal(candidateClientName({ company_name: "Jane Bower", display_name: "   " }), "Jane Bower");
});
it("does not replace the internal company name", () => {
  const client = { company_name: "Jane Bower", display_name: "Private Family, Croydon" };
  candidateClientName(client);
  assert.equal(client.company_name, "Jane Bower");
});