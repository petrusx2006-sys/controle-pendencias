import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { afterEach, expect, it, vi } from "vitest";
import { Settings } from "@/components/Settings";
import { OrganizerMenu } from "@/components/OrganizerMenu";
import { routeTree } from "@/routeTree.gen";
import { Route } from "@/routes/index";

const api = vi.hoisted(() => ({
  changeOrganizerPassword: vi.fn(),
  getOrganizerAccess: vi.fn(),
  getOrganizerState: vi.fn(),
  getOrganizerContacts: vi.fn(),
  loginOrganizer: vi.fn(),
  logoutOrganizer: vi.fn(),
  getPersonalLink: vi.fn(),
  revokePersonalLink: vi.fn(),
  saveOrganizerContacts: vi.fn(),
  saveOrganizerState: vi.fn(),
  deleteOrganizerClientData: vi.fn(),
}));
vi.mock("@/lib/organizer.functions", () => api);
vi.mock("@tanstack/react-start", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-start")>()),
  useServerFn: (fn: unknown) => fn,
}));
afterEach(() => {
  vi.restoreAllMocks();
});

it("apagar /pedido e visitar / sem sessão exibe só o login, sem requisitar dados privados", async () => {
  const queryClient = new QueryClient();
  const router = createRouter({ routeTree, context: { queryClient } });
  expect(router.matchRoutes("/pedido").at(-1)?.routeId).toBe("/pedido");
  expect(router.matchRoutes("/").at(-1)?.routeId).toBe("/");
  api.getOrganizerAccess.mockResolvedValue({ authenticated: false });
  vi.spyOn(Route, "useLoaderData").mockReturnValue({ authenticated: false });
  const Root = Route.options.component!;
  render(
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("heading", { name: "Acesso do organizador" })).toBeInTheDocument();
  expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
  expect(screen.queryByRole("navigation", { name: "Menu lateral" })).toBeNull();
  api.loginOrganizer.mockResolvedValue({ ok: false, limited: true });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "exemplo" } });
  fireEvent.submit(screen.getByLabelText("Senha").closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("15 minutos");
  expect(api.getOrganizerState).not.toHaveBeenCalled();
  expect(api.getOrganizerContacts).not.toHaveBeenCalled();
});

it("abre Configurações pelo menu e exige confirmação antes de salvar", async () => {
  const open = vi.fn();
  render(
    <OrganizerMenu
      onOrders={vi.fn()}
      onProducts={vi.fn()}
      onAddClient={vi.fn()}
      onSettings={open}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Configurações" }));
  expect(open).toHaveBeenCalledOnce();
  render(<Settings />);
  const current = screen.getByLabelText("Senha atual");
  const next = screen.getByLabelText("Nova senha");
  const confirmation = screen.getByLabelText("Confirmar nova senha");
  const save = screen.getByRole("button", { name: "Salvar nova senha" });
  fireEvent.change(current, { target: { value: "teste anterior" } });
  fireEvent.change(next, { target: { value: "segunda senha fictícia" } });
  fireEvent.change(confirmation, { target: { value: "outra" } });
  fireEvent.click(save);
  expect(screen.getByRole("alert")).toHaveTextContent("confirmação");
  expect(api.changeOrganizerPassword).not.toHaveBeenCalled();
  api.changeOrganizerPassword.mockResolvedValue({ error: null });
  fireEvent.change(confirmation, { target: { value: "segunda senha fictícia" } });
  fireEvent.click(save);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Senha alterada"));
  expect(api.changeOrganizerPassword).toHaveBeenCalledOnce();
  for (const input of [current, next, confirmation]) expect(input).toHaveValue("");
});
