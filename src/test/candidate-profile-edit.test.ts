import { test } from "node:test";
import { strictEqual, deepStrictEqual } from "node:assert";
import { profileEditValues } from "../lib/candidate-profile-edit";

test("maps editable candidate details to the existing stored fields", () => {
  const result = profileEditValues({ first_name: " Jake ", last_name: " Morrison ", email: " jake@example.com ", phone: "02012345678", town: "Croydon", postcode: "CR2 0DH", qualification_level: "level_3", qualifications_text: "Early Years" });
  strictEqual(result.first_name, "Jake");
  strictEqual(result.last_name, "Morrison");
  strictEqual(result.email, "jake@example.com");
  strictEqual(result.phone, "02012345678");
  strictEqual(result.town, "Croydon");
  strictEqual(result.postcode, "CR2 0DH");
  strictEqual(result.qualification_level, "level_3");
  strictEqual(result.qualifications_text, "Early Years");
});

test("clears blank optional fields and retains false and zero values", () => {
  const result = profileEditValues({ phone: "  ", drives: false, hourly_rate: 0, languages: [" English ", "", "French"] });
  strictEqual(result.phone, null);
  strictEqual(result.drives, false);
  strictEqual(result.hourly_rate, 0);
  deepStrictEqual(result.languages, ["English", "French"]);
});

test("does not include identifiers or workflow fields in a profile edit", () => {
  const candidate = { first_name: "Jake", id: "original-id", candidate_type: "temp", status_temp: "active", created_by: "recruiter" };
  const result = profileEditValues(candidate);
  for (const key of ["id", "candidate_type", "status_temp", "created_by"]) strictEqual(key in result, false);
});
