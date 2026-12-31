import PayrollRunLogPage from "@/features/payroll-process-logs/components/PayrollRunLogPage";

type PayrollProcessLogRunPageProps = {
  params: Promise<{ runId: string }>;
};

export default async function PayrollProcessLogRunPage({ params }: PayrollProcessLogRunPageProps) {
  const { runId } = await params;
  return <PayrollRunLogPage strRunRecordUUID={runId} />;
}
