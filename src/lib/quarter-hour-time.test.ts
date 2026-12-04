import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { QUARTER_HOUR_MINUTES, updateQuarterHourTime } from "./quarter-hour-time";

test("start and end times offer only 00, 15, 30 and 45 minutes", () => {
  deepStrictEqual([...QUARTER_HOUR_MINUTES], ["00", "15", "30", "45"]);
  for (const minute of QUARTER_HOUR_MINUTES) {
    strictEqual(updateQuarterHourTime("08:00", "minute", minute), `08:${minute}`);
    strictEqual(updateQuarterHourTime("18:00", "minute", minute), `18:${minute}`);
  }
  strictEqual(updateQuarterHourTime("18:00", "minute", "44"), "18:00");
});

test("hour selections retain chosen minutes and empty times get a valid default", () => {
  strictEqual(updateQuarterHourTime("08:45", "hour", "18"), "18:45");
  strictEqual(updateQuarterHourTime("", "hour", "08"), "08:00");
  strictEqual(updateQuarterHourTime("", "minute", "15"), "00:15");
});