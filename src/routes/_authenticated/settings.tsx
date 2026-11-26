import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => brandHead("Settings"),
  component: () => <Outlet />,
});
