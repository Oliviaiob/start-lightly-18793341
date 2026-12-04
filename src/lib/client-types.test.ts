import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLIENT_TYPES, clientTypeLabel } from "./client-types";

describe("CLIENT_TYPES", () => {
  it("exposes the 9 expanded client types in order", () => {
    assert.deepEqual(
      CLIENT_TYPES.map((t) => t.label),
      [
        "Nursery & Early Years",
        "School",
        "SEND & Specialist Provision",
        "Private Family",
        "Tuition & Learning Centre",
        "Therapy & Wellbeing Practice",
        "Sports Club & Activity Camp",
        "Workshop & Training Provider",
        "Other",
      ],
    );
  });

  it("preserves backward-compatible keys and resolves labels", () => {
    assert.equal(clientTypeLabel("nursery"), "Nursery & Early Years");
    assert.equal(clientTypeLabel("school"), "School");
    assert.equal(clientTypeLabel("private_family"), "Private Family");
    assert.equal(clientTypeLabel("send_specialist"), "SEND & Specialist Provision");
    assert.equal(clientTypeLabel("workshop_training"), "Workshop & Training Provider");
    assert.equal(clientTypeLabel(null), "—");
    assert.equal(clientTypeLabel(null, "Other"), "Other");
  });
});