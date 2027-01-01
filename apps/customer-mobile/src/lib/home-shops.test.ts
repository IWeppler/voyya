import { describe, expect, it } from "vitest";

import { boostedFirst, homeShops } from "./home-shops";

const shop = (id: string, extra: Partial<Parameters<typeof homeShops>[0][number]> = {}) => ({ id, openNow: true, coverUrl: "c.webp", logoUrl: null, popularRank: null, featuredRank: null, ...extra });
const ids = (list: { id: string }[]) => list.map((m) => m.id);

describe("comercios del inicio (ADR 0140)", () => {
  it("con ranking, los populares abiertos en su orden", () => {
    const list = [shop("c", { popularRank: 2 }), shop("x"), shop("a", { popularRank: 0 }), shop("cerrado", { popularRank: 1, openNow: false }), shop("d", { popularRank: 3 })];
    expect(homeShops(list, [], "2027-01-01")).toMatchObject({ kind: "popular", merchants: [{ id: "a" }, { id: "c" }, { id: "d" }] });
  });

  it("sin ranking, los del día: mismo orden todo el día, otro al siguiente, sin cerrados ni potenciados", () => {
    const list = [..."abcdefghij"].map((id) => shop(id));
    const closed = shop("cerrado", { openNow: false });
    const today = homeShops([...list, closed], [list[0]!], "2027-01-01")!;
    expect(today.kind).toBe("today");
    expect(today.merchants).toHaveLength(8);
    expect(ids(today.merchants)).not.toContain("a");
    expect(ids(today.merchants)).not.toContain("cerrado");
    expect(ids(homeShops([closed, ...list].reverse(), [list[0]!], "2027-01-01")!.merchants)).toEqual(ids(today.merchants));
    expect(ids(homeShops(list, [list[0]!], "2027-01-02")!.merchants)).not.toEqual(ids(today.merchants));
  });

  it("con pocos comercios entran también los potenciados; con menos de tres no hay sección", () => {
    const list = [shop("a"), shop("b"), shop("c")];
    expect(homeShops(list, [list[0]!], "2027-01-01")!.merchants).toHaveLength(3);
    expect(homeShops(list.slice(1), [], "2027-01-01")).toBeNull();
    expect(homeShops([...list.slice(1), shop("sin foto", { coverUrl: null })], [], "2027-01-01")).toBeNull();
  });

  it("dos potenciados arriba; si hay más, se turnan por hora y ninguno se pierde", () => {
    const list = [shop("x"), shop("a", { featuredRank: 1 }), shop("b", { featuredRank: 0 }), shop("c", { featuredRank: 2 })];
    expect(ids(boostedFirst(list, 0).boosted)).toEqual(["b", "a"]);
    expect(ids(boostedFirst(list, 1).boosted)).toEqual(["a", "c"]);
    expect(ids(boostedFirst(list, 2).boosted)).toEqual(["c", "b"]);
    expect(ids(boostedFirst(list, 1).rest)).toEqual(["x", "b"]);
    expect(ids(boostedFirst(list.slice(0, 3), 5).boosted)).toEqual(["b", "a"]);
    expect(boostedFirst([shop("x")], 3)).toEqual({ boosted: [], rest: [expect.objectContaining({ id: "x" })] });
  });
});
