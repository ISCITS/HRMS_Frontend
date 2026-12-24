import { describe, expect, it } from "vitest";

import { getFromRunHref, readReportRunDeepLink } from "./reportRunDeepLink";

describe("report run deep link", () => {
  it("reads month, run id and run key", () => {
    expect(readReportRunDeepLink("?month=2026-10&run=66&runKey=Oct%202026%20(PR-10)")).toEqual({ strMonth: "2026-10", strRunID: "66", strRunKey: "Oct 2026 (PR-10)" });
  });
  it("ignores a bad month or run id", () => {
    expect(readReportRunDeepLink("?month=2026-13&run=66")).toBeNull();
    expect(readReportRunDeepLink("")).toBeNull();
    expect(readReportRunDeepLink("?month=2026-10&run=abc")).toEqual({ strMonth: "2026-10", strRunID: "", strRunKey: "" });
  });
  it("links back to the run only for a valid run id", () => {
    const strRunUUID = "3f2b8c1e-5a6d-4e7f-8a9b-0c1d2e3f4a5b";
    expect(getFromRunHref(strRunUUID)).toBe(`/payroll/runs/${strRunUUID}`);
    expect(getFromRunHref(null)).toBeNull();
    expect(getFromRunHref("//evil.example")).toBeNull();
  });
});
