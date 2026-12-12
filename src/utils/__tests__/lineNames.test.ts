import { describe, expect, it } from "vitest";
import { DEFAULT_CARRIER_NAMES } from "@/services/cfsm/mappers";
import {
  EMPTY_LINE_NAMES,
  normalizeLineNames,
  nodeLineNames,
  resolveNodeCarrierNames,
  withLineName,
} from "@/utils/lineNames";

describe("normalizeLineNames", () => {
  it("keeps per-node carrier names and trims them", () => {
    expect(
      normalizeLineNames({
        "node-a": { ct: " 沪电信 ", node_1: "东京 IIJ" },
        "node-b": { cu: "沪联通" },
      }),
    ).toEqual({
      "node-a": { ct: "沪电信", node_1: "东京 IIJ" },
      "node-b": { cu: "沪联通" },
    });
  });

  it("drops unknown carrier keys, empty names and empty nodes", () => {
    expect(
      normalizeLineNames({
        "node-a": { ct: "", bogus: "x", cm: 42 },
        "node-b": "not-an-object",
        "": { ct: "x" },
      }),
    ).toBe(EMPTY_LINE_NAMES);
    expect(normalizeLineNames(null)).toBe(EMPTY_LINE_NAMES);
    expect(normalizeLineNames("nope")).toBe(EMPTY_LINE_NAMES);
  });

  it("caps overly long names", () => {
    const names = normalizeLineNames({ "node-a": { ct: "长".repeat(40) } });
    expect(nodeLineNames(names, "node-a").ct).toHaveLength(24);
  });
});

describe("resolveNodeCarrierNames", () => {
  it("overrides only the renamed lines of that node", () => {
    const byNode = normalizeLineNames({ "node-a": { ct: "沪电信" } });
    const resolved = resolveNodeCarrierNames(DEFAULT_CARRIER_NAMES, byNode, "node-a");
    expect(resolved.ct).toBe("沪电信");
    expect(resolved.cu).toBe(DEFAULT_CARRIER_NAMES.cu);
  });

  it("returns the base names untouched for nodes without renames", () => {
    const byNode = normalizeLineNames({ "node-a": { ct: "沪电信" } });
    expect(resolveNodeCarrierNames(DEFAULT_CARRIER_NAMES, byNode, "node-b")).toBe(
      DEFAULT_CARRIER_NAMES,
    );
    expect(resolveNodeCarrierNames(DEFAULT_CARRIER_NAMES, EMPTY_LINE_NAMES, "node-a")).toBe(
      DEFAULT_CARRIER_NAMES,
    );
  });
});

describe("withLineName", () => {
  it("adds, updates and clears a rename", () => {
    const added = withLineName(EMPTY_LINE_NAMES, "node-a", "ct", "沪电信");
    expect(added).toEqual({ "node-a": { ct: "沪电信" } });

    const updated = withLineName(added, "node-a", "node_1", "东京 IIJ");
    expect(updated).toEqual({ "node-a": { ct: "沪电信", node_1: "东京 IIJ" } });

    const clearedOne = withLineName(updated, "node-a", "ct", "  ");
    expect(clearedOne).toEqual({ "node-a": { node_1: "东京 IIJ" } });

    expect(withLineName(clearedOne, "node-a", "node_1", "")).toBe(EMPTY_LINE_NAMES);
  });

  it("returns the same table when nothing changes", () => {
    const byNode = normalizeLineNames({ "node-a": { ct: "沪电信" } });
    expect(withLineName(byNode, "node-a", "ct", "沪电信")).toBe(byNode);
    expect(withLineName(byNode, "node-b", "ct", "")).toBe(byNode);
  });
});
