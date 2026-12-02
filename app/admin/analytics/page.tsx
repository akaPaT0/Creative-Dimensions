import { redirect } from "next/navigation";
import AdminShell from "../AdminShell";
import AnalyticsDashboard from "./AnalyticsDashboard";
import { asView } from "./views";
import { getSupabaseUserFromCookies, isShopAdmin } from "@/app/lib/supabase/auth-server";

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const auth = await getSupabaseUserFromCookies();
  if ("response" in auth) redirect("/sign-in");
  if (!isShopAdmin(auth.user)) redirect("/admin");
  const sp = await searchParams;

  return (
    <AdminShell active="analytics" email={auth.email}>
      <AnalyticsDashboard initialView={asView(sp?.view)} />
    </AdminShell>
  );
}
