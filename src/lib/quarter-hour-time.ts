export const QUARTER_HOUR_MINUTES = ["00", "15", "30", "45"] as const;

export const TIME_HOURS = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, "0"),
);

export function updateQuarterHourTime(value: string, part: "hour" | "minute", next: string): string {
  const [hour = "", minute = ""] = value.split(":");
  if (part === "hour") {
    if (!TIME_HOURS.includes(next)) return value;
    return `${next}:${minute || "00"}`;
  }
  if (!QUARTER_HOUR_MINUTES.some((option) => option === next)) return value;
  return `${hour || "00"}:${next}`;
}