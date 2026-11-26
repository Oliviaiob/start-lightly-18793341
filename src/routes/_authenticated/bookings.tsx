import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/bookings")({
  head: () => brandHead("Bookings"),
  component: () => <Outlet />,
});
