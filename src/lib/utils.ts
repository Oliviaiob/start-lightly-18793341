import { BOOKING_ROLE_OPTIONS } from "./booking-roles";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fmtQual(q: string | null | undefined): string {
  if (!q || q === "__none__") return "—";
  const role = BOOKING_ROLE_OPTIONS.find((option) => option.value === q);
  if (role) return role.label;
  return q.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
