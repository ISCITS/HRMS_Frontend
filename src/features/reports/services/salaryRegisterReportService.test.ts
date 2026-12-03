import { beforeEach, describe, expect, it, vi } from "vitest";
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/Common/utils/apiErrorHandler", () => ({ requestEncryptedApi: request }));
import { salaryRegisterReportService } from "./salaryRegisterReportService";
beforeEach(() => request.mockReset());
describe("Salary Register complete dataset", () => {
  it("loads additional pages before returning rows for grand totals and exports", async () => {
    request.mockResolvedValueOnce({ Data: { lstItems: [{ intEmployeeID: 1 }, { intEmployeeID: 2 }], intTotal: 3 } })
      .mockResolvedValueOnce({ Data: { lstItems: [{ intEmployeeID: 3 }], intTotal: 3 } });
    const result = await salaryRegisterReportService.getSalaryRegister({ year: "2026", month: "12" });
    expect(result.lstItems.map((row) => row.intEmployeeID)).toEqual([1, 2, 3]);
    expect(request.mock.calls[1][0].strPath).toContain("page=2");
  });
  it("does not silently show partial totals when a later page disappears", async () => {
    request.mockResolvedValueOnce({ Data: { lstItems: [{ intEmployeeID: 1 }], intTotal: 2 } })
      .mockResolvedValueOnce({ Data: { lstItems: [], intTotal: 2 } });
    await expect(salaryRegisterReportService.getSalaryRegister({})).rejects.toThrow("Please search again");
  });
});
