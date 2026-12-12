import SalaryStructureEditorPage from "@/features/salary-structures/components/SalaryStructureEditorPage";

type EditSalaryStructurePageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{ backRoute?: string }>;
};

export default async function EditSalaryStructurePage({ params, searchParams }: EditSalaryStructurePageProps) {
  const [{ id }, { backRoute }] = await Promise.all([params, searchParams]);
  return <SalaryStructureEditorPage strMode="edit" strSalaryStructureID={id} strBackRoute={backRoute} />;
}
