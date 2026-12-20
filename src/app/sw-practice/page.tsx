import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { SwPracticeClient } from "@/components/sw/SwPracticeClient";

async function SwPracticeContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar userEmail={user.email ?? ""} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <SwPracticeClient />
      </main>
    </div>
  );
}

export default function SwPracticePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải phòng luyện Speaking &amp; Writing...</span>
          </div>
        </div>
      }
    >
      <SwPracticeContent />
    </Suspense>
  );
}
