import { render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { expect, it } from "vitest";
import { Route as admin } from "@/routes/admin.$";
import { Route as dashboard } from "@/routes/dashboard.$";
import { Route as details } from "@/routes/rooms.$";
import { Route as rooms } from "@/routes/rooms.index";

it.each([
  "/rooms",
  "/rooms/new",
  "/rooms/72412cc6-7d74-4e6f-a231-07449f9589d1/edit",
  "/dashboard/rooms?tab=received",
  "/admin/rooms",
])("shows only the coming-soon page for %s without requiring sign-in", async (path) => {
  const root = createRootRoute();
  const getParentRoute = () => root;
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute, path: "/rooms/", component: rooms.options.component }),
      createRoute({ getParentRoute, path: "/rooms/$", component: details.options.component }),
      createRoute({ getParentRoute, path: "/dashboard/$", component: dashboard.options.component }),
      createRoute({ getParentRoute, path: "/admin/$", component: admin.options.component }),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(<RouterProvider router={router} />);
  expect(await screen.findByRole("heading", { name: "Room sharing is coming soon" })).toBeVisible();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
