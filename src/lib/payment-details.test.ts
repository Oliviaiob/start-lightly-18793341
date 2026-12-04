import { test } from "node:test";
import { strictEqual } from "node:assert";
import { getPaymentDetailsStatus } from "./payment-details";

test("shows Outstanding when the candidate has not submitted payment details", () => {
  strictEqual(getPaymentDetailsStatus(null), "Outstanding");
});

test("shows Submitted when the candidate app has saved payment details", () => {
  strictEqual(getPaymentDetailsStatus({ id: "payment-1" }), "Submitted");
});
