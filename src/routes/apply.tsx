import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/apply")({
  head: () => brandHead("Apply"),
  component: () => <Outlet />,
});
