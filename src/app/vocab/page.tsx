import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { VocabClient } from "@/components/vocab/VocabClient";
import type { SavedVocabItem } from "@/types/vocab";

async function VocabContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: items, error } = await supabase
    .from("saved_vocab")
    .select(
      "id, user_id, word, phonetic, meaning_vi, context_sentence, interval_days, next_review_at"
    )
    .eq("user_id", user.id)
    .order("next_review_at", { ascending: true })
    .returns<SavedVocabItem[]>();

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar userEmail={user.email ?? ""} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {error ? (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <p>Không thể tải sổ từ vựng: {error.message}</p>
          </div>
        ) : (
          <VocabClient initialItems={items ?? []} />
        )}
      </main>
    </div>
  );
}

export default function VocabPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải sổ từ vựng SRS...</span>
          </div>
        </div>
      }
    >
      <VocabContent />
    </Suspense>
  );
}
