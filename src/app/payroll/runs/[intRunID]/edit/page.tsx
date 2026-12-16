import PayrollRunEditorPage from "@/features/payroll/components/PayrollRunEditorPage";

type PayrollRunEditRouteProps = {
  params: Promise<{ intRunID: string }>;
};

export default async function PayrollRunEditRoute({ params }: PayrollRunEditRouteProps) {
  const { intRunID } = await params;
  return <PayrollRunEditorPage strRunID={intRunID} />;
}
