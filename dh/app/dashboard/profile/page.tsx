import { ProfileForm } from "@/components/ProfileForm";
import { requireUser } from "@/lib/server/auth";
import { supabaseServer } from "@/lib/server/supabase";

export const metadata = { title: "Profile" };

export default async function Profile() {
  const s = await requireUser("/dashboard/profile");
  const { data } = await supabaseServer().from("profiles").select("full_name, company, phone, email").eq("id", s.id).single();
  return (
    <div className="mx-auto max-w-lg px-4 pt-12">
      <ProfileForm id={s.id} initial={{ full_name: data?.full_name ?? "", company: data?.company ?? "", phone: data?.phone ?? "" }} email={data?.email ?? ""} />
    </div>
  );
}
