import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/jobs")({
  head: () => brandHead("Jobs"),
  component: JobsLayout,
});

function JobsLayout() {
  return <Outlet />;
}
