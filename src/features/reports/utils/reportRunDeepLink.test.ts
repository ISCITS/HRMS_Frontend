import { describe, expect, it } from "vitest";

import { readReportRunDeepLink } from "./reportRunDeepLink";

describe("report run deep link", () => {
  it("reads month, run id and run key", () => {
    expect(readReportRunDeepLink("?month=2026-10&run=66&runKey=Oct%202026%20(PR-10)")).toEqual({ strMonth: "2026-10", strRunID: "66", strRunKey: "Oct 2026 (PR-10)" });
  });
  it("ignores a bad month or run id", () => {
    expect(readReportRunDeepLink("?month=2026-13&run=66")).toBeNull();
    expect(readReportRunDeepLink("")).toBeNull();
    expect(readReportRunDeepLink("?month=2026-10&run=abc")).toEqual({ strMonth: "2026-10", strRunID: "", strRunKey: "" });
  });
});
