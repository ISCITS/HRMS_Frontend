import SalaryStructureEditorPage from "@/features/salary-structures/components/SalaryStructureEditorPage";

export default async function AddSalaryStructurePage({ searchParams }: { searchParams: Promise<{ backRoute?: string }> }) {
  const { backRoute } = await searchParams;
  return <SalaryStructureEditorPage strMode="add" strBackRoute={backRoute} />;
}
