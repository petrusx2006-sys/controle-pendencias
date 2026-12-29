import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrganizerMenu } from "@/components/OrganizerMenu";
import { saveProductCatalog } from "@/lib/product-catalog";

describe("menu e catálogo", () => {
  it("recolhe e expande e abre a opção selecionada", () => {
    const add = vi.fn();
    const products = vi.fn();
    render(<OrganizerMenu onOrders={vi.fn()} onAddClient={add} onProducts={products} />);
    const toggle = screen.getByRole("button", { name: "Expandir menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Recolher menu" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar clientes" }));
    expect(add).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Expandir menu" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tabela de produtos" }));
    expect(products).toHaveBeenCalledOnce();
  });

  it("permite cadastrar produtos antes de existir um cliente e preserva os demais catálogos", () => {
    const products = [{ id: "p", name: "Produto", price: 12 }];
    const initial = saveProductCatalog({ rounds: [] }, null, products);
    expect(initial.rounds[0]?.products).toEqual(products);
    expect(initial.rounds[0]?.clients).toEqual([]);
    const second = { id: "other", name: "Outro", products: [], clients: [] };
    const updated = saveProductCatalog({ rounds: [...initial.rounds, second] }, initial.rounds[0]!.id, []);
    expect(updated.rounds[0]?.products).toEqual([]);
    expect(updated.rounds[1]).toEqual(second);
  });
});
