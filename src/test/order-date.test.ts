import { describe, expect, it } from "vitest";
import { groupOrdersByDate, orderCalendarDate } from "@/lib/order-date";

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
});
