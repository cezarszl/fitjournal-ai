import { describe, expect, it } from "vitest";
import { adaptWeightForm } from "./form-adapter";

describe("weight form adapter", () => {
  it("creates and edits the selected day without a client user ID", () => {
    expect(adaptWeightForm({ date: "2026-07-08", weightKg: "72.50", notes: "  after run " })).toMatchObject({ ok: true, value: { weightKg: "72.50", notes: "after run" } });
    expect(adaptWeightForm({ id: "w1", date: "2026-07-08", weightKg: "72.40", notes: "" })).toMatchObject({ ok: true, value: { id: "w1", weightKg: "72.40", notes: null } });
  });
  it.each(["", "0", "-1", "abc", "72.999"])('rejects invalid weight "%s"', (weightKg) => {
    expect(adaptWeightForm({ date: "2026-07-08", weightKg, notes: "" }).ok).toBe(false);
  });
  it("rejects extra fields such as userId", () => {
    expect(adaptWeightForm({ date: "2026-07-08", weightKg: "72", notes: "", userId: "other" }).ok).toBe(false);
  });
  it("rejects an empty edit ID instead of treating it as a create", () => {
    expect(adaptWeightForm({ id: "", date: "2026-07-08", weightKg: "72", notes: "" }).ok).toBe(false);
  });
});
