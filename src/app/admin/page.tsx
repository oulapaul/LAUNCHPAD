
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import AdminDashboard from "./AdminDashboard";

export const instant = false;

export default async function AdminPage() {
    // Prevent request-dependent authentication from running during prerendering.
    await connection();

    const supabase = await createClient();

    const {
        data: { user },
        error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
        redirect("/login");
    }

    const { data: roleRecord, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

    if (roleError || roleRecord?.role !== "admin") {
        redirect("/");
    }

    return <AdminDashboard />;
}
