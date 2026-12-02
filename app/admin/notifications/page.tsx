import { redirect } from "next/navigation";
import { getProducts } from "@/app/lib/products-db";
import { getSupabaseUserFromCookies, isShopAdmin } from "@/app/lib/supabase/auth-server";
import AdminShell from "../AdminShell";
import NotificationsManager from "./NotificationsManager";

export default async function AdminNotificationsPage() {
  const auth = await getSupabaseUserFromCookies();
  if ("response" in auth) redirect("/sign-in");
  if (!isShopAdmin(auth.user)) redirect("/admin");
  const products = (await getProducts()).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <AdminShell active="notifications" email={auth.email}>
      <NotificationsManager products={products} />
    </AdminShell>
  );
}
