import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Receipts } from "@/components/Receipts";

const api = vi.hoisted(() => ({
  listReceipts: vi.fn(),
  uploadReceipt: vi.fn(),
  fetchReceipt: vi.fn(),
  deleteReceipt: vi.fn(),
}));
vi.mock("@/lib/receipts.functions", () => api);
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));

it("anexa, visualiza e pede confirmação para remover o comprovante", async () => {
  const receipt = { name: "1777777777777-11111111-2222-3333-4444-555555555555.jpg", size: 1000 };
  api.listReceipts.mockResolvedValue([]);
  api.uploadReceipt.mockResolvedValue({ receipt });
  api.fetchReceipt.mockResolvedValue({
    ok: true,
    blob: async () => new Blob(["test"], { type: "image/jpeg" }),
  });
  api.deleteReceipt.mockResolvedValue({ ok: true });
  URL.createObjectURL = vi.fn(() => "blob:local");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  const { unmount } = render(<Receipts clientId="cliente" />);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Anexar comprovante" })).toBeEnabled(),
  );
  const file = new File(["test"], "exemplo.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Selecionar comprovante"), { target: { files: [file] } });
  await screen.findByText("Comprovante anexado.");
  const form = api.uploadReceipt.mock.calls[0]![0].data as FormData;
  expect(form.get("file")).toBe(file);
  expect(form.get("clientId")).toBe("cliente");
  fireEvent.click(screen.getByText("Abrir"));
  expect(await screen.findByRole("img")).toHaveAttribute("src", "blob:local");
  expect(screen.getByText("Baixar comprovante")).toHaveAttribute("download");
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local"));
  const erase = screen.getByRole("button", { name: /Excluir comprovante/ });
  fireEvent.click(erase);
  expect(api.deleteReceipt).not.toHaveBeenCalled();
  fireEvent.click(erase);
  await screen.findByText("Comprovante excluído.");
  expect(api.deleteReceipt).toHaveBeenCalledWith({
    data: { clientId: "cliente", name: receipt.name },
  });
  expect(screen.queryByText("Abrir")).toBeNull();
  unmount();
  vi.restoreAllMocks();
});
