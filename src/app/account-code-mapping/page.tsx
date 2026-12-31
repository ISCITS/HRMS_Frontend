import { redirect } from "next/navigation";

/** The screen is now Account Configuration; old links still open it. */
export default function AccountCodeMappingPage() {
  redirect("/account-configuration");
}
