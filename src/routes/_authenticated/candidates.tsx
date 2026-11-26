import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/candidates")({
  head: () => brandHead("Candidates"),
  component: CandidatesLayout,
});

function CandidatesLayout() {
  return <Outlet />;
}
