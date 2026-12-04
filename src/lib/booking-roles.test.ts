import { test } from "node:test";
import { strictEqual, throws } from "node:assert";
import { bookingRoleToStorage, BOOKING_ROLE_OPTIONS } from "./booking-roles";

test("Other saves the recruiter’s free text rather than the selector marker", () => {
  strictEqual(bookingRoleToStorage("__other__:  Play Therapist  "), "Play Therapist");
  throws(() => bookingRoleToStorage("__other__:  "), /Enter a role for Other/);
});

test("existing qualification keys and Any retain their saved values", () => {
  for (const key of ["level_2", "level_3", "room_leader", "deputy_manager", "manager", "unqualified"]) {
    strictEqual(BOOKING_ROLE_OPTIONS.some((option) => option.value === key), true);
    strictEqual(bookingRoleToStorage(key), key);
  }
  strictEqual(bookingRoleToStorage("__none__"), null);
});