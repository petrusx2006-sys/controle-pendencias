import { describe, expect, it } from "vitest";
import { groupOrdersByDate, orderCalendarDate, orderDeadline } from "@/lib/order-date";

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

  it("conta a partir do dia seguinte, excluindo fim de semana e feriado nacional", () => {
    const result = orderDeadline("2027-04-20T15:00:00Z", 2, new Date("2027-04-22T15:00:00Z"));
    expect(result).toEqual({ dueDate: "2027-04-23", elapsed: 1, remaining: 1, overdue: false });
    expect(orderDeadline("2027-04-20T15:00:00Z", 2, new Date("2027-04-26T15:00:00Z"))?.overdue).toBe(true);
    expect(orderDeadline("2027-04-20T15:00:00Z", 0)).toBeNull();
    expect(orderDeadline("2027-03-25T15:00:00Z", 1, new Date("2027-03-25T15:00:00Z"))?.dueDate).toBe("2027-03-29");
  });
});
