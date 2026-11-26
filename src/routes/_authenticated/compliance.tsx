import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/compliance")({
  head: () => brandHead("Compliance"),
  component: () => <Outlet />,
});
