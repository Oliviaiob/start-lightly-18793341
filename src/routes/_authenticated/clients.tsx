import { brandHead } from "@/lib/brand";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/clients")({
  head: () => brandHead("Clients"),
  component: ClientsLayout,
});

function ClientsLayout() {
  return <Outlet />;
}
