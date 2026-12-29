import { describe, expect, it } from "vitest";
import { groupOrdersByDate, orderCalendarDate, orderDateOf, orderDateTimestamp, orderDeadline } from "@/lib/order-date";

describe("datas de pedidos", () => {
  it("usa o calendário de São Paulo mesmo perto da meia-noite UTC", () => {
    expect(orderCalendarDate("2027-02-01T01:00:00.000Z")).toBe("2027-01-31");
    expect(orderCalendarDate("2027-02-01T03:00:00.000Z")).toBe("2027-02-01");
    expect(orderCalendarDate("inválida")).toBeNull();
  });

  it("agrupa por dia e preserva registros antigos sem data", () => {
    const orders = [{ createdAt: "2027-02-01T12:00:00Z" }, {}, { createdAt: "2027-01-31T23:00:00Z" }];
    expect([...groupOrdersByDate(orders).keys()]).toEqual(["2027-02-01", "2027-01-31", "sem-data"]);
  });

  it("ordena pendentes do pedido mais antigo para o mais recente, com sem data ao final", () => {
    const orders = [
      { name: "Novo", orderDate: "2026-12-20", createdAt: "2026-12-20T12:00:00Z" },
      { name: "Sem data" },
      { name: "Antigo", orderDate: "2026-09-25", createdAt: "2026-12-29T12:00:00Z" },
      { name: "Intermediário", orderDate: "2026-10-01" },
    ];
    const grouped = groupOrdersByDate(orders, "asc");
    expect([...grouped.keys()]).toEqual(["2026-09-25", "2026-10-01", "2026-12-20", "sem-data"]);
    expect([...grouped.values()].flat().map((item) => item.name)).toEqual(["Antigo", "Intermediário", "Novo", "Sem data"]);
  });

  it("usa a data do pedido escolhida, sem substituir a data de cadastro", () => {
    const order = { createdAt: "2027-02-01T15:00:00Z", orderDate: "2026-12-15" };
    expect(orderDateOf(order)).toBe("2026-12-15");
    expect([...groupOrdersByDate([order]).keys()]).toEqual(["2026-12-15"]);
    expect(orderCalendarDate(orderDateTimestamp(order.orderDate)!)).toBe("2026-12-15");
    expect(orderDeadline(orderDateTimestamp("2027-04-20")!, 2, new Date("2027-04-22T15:00:00Z"))?.dueDate).toBe("2027-04-23");
    expect(orderDateTimestamp("2026-02-30")).toBeNull();
  });

  it("conta a partir do dia seguinte, excluindo fim de semana e feriado nacional", () => {
    const result = orderDeadline("2027-04-20T15:00:00Z", 2, new Date("2027-04-22T15:00:00Z"));
    expect(result).toEqual({ dueDate: "2027-04-23", elapsed: 1, remaining: 1, overdue: false });
    expect(orderDeadline("2027-04-20T15:00:00Z", 2, new Date("2027-04-26T15:00:00Z"))?.overdue).toBe(true);
    expect(orderDeadline("2027-04-20T15:00:00Z", 0)).toBeNull();
    expect(orderDeadline("2027-03-25T15:00:00Z", 1, new Date("2027-03-25T15:00:00Z"))?.dueDate).toBe("2027-03-29");
  });
});
