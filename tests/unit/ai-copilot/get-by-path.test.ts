import { describe, expect, it } from "vitest";
import { getByPath } from "@/domain/ai-copilot/get-by-path";

describe("getByPath", () => {
  it("중첩 객체 경로를 조회한다", () => {
    const source = { a: { b: { c: 42 } } };
    expect(getByPath(source, "a.b.c")).toBe(42);
  });

  it("배열 인덱스 경로를 조회한다", () => {
    const source = { list: [{ symbol: "AAPL" }, { symbol: "MSFT" }] };
    expect(getByPath(source, "list.1.symbol")).toBe("MSFT");
  });

  it("배열의 length 속성을 조회한다", () => {
    const source = { list: [1, 2, 3] };
    expect(getByPath(source, "list.length")).toBe(3);
  });

  it("존재하지 않는 경로는 undefined를 반환한다", () => {
    const source = { a: { b: 1 } };
    expect(getByPath(source, "a.x.y")).toBeUndefined();
  });

  it("실제 null 값은 undefined가 아니라 null을 그대로 반환한다", () => {
    const source = { a: null };
    expect(getByPath(source, "a")).toBeNull();
  });

  it("false 값도 정상적으로 반환한다(falsy이지만 유효한 값)", () => {
    const source = { flag: false };
    expect(getByPath(source, "flag")).toBe(false);
  });
});
