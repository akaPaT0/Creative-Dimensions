import { redirect } from "next/navigation";
import AdminShell from "../AdminShell";
import FilamentsManager from "./FilamentsManager";
import { getSupabaseUserFromCookies, isShopAdmin } from "@/app/lib/supabase/auth-server";

export default async function AdminFilamentsPage() {
  const auth = await getSupabaseUserFromCookies();
  if ("response" in auth) redirect("/sign-in");
  const userEmail = auth.email;

  if (!isShopAdmin(auth.user)) redirect("/admin");

  return (
    <AdminShell active="filaments" email={userEmail}>
      <FilamentsManager />
    </AdminShell>
  );
}
