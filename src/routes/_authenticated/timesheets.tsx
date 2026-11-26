import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/timesheets")({
  head: () => brandHead("Timesheets"),
  component: () => <Outlet />,
});
