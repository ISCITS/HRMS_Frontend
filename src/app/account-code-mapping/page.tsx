import { redirect } from "next/navigation";

/** The screen moved to Settings; old links still open it. */
export default function AccountCodeMappingPage() {
  redirect("/settings?tab=account-entries");
}
