import { test } from "node:test";
import { strictEqual } from "node:assert";
import { formatBookingLocation } from "./booking-location";

test("a client with multiple settings shows branch name and postcode", () => {
  strictEqual(formatBookingLocation("Croydon Nursery", "CR2 0DH", 2), "Croydon Nursery, CR2 0DH");
});

test("a client with one setting shows only its postcode", () => {
  strictEqual(formatBookingLocation("Croydon Nursery", "CR2 0DH", 1), "CR2 0DH");
});
