import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import { TestLibraryClient } from "@/components/home/TestLibraryClient";
import type { RecentAttemptItem, TestLibraryItem } from "@/types/toeic";

interface TestWithNestedRow {
  id: string;
  title: string;
  year: number | null;
  test_type: string | null;
  created_at: string;
  question_groups: Array<{
    part_number: number;
    questions: Array<{ id: string }> | null;
  }> | null;
}

interface AttemptWithTestRow {
  id: string;
  test_id: string;
  mode: string;
  selected_parts: number[] | null;
  listening_score: number;
  reading_score: number;
  total_score: number;
  duration_seconds: number | null;
  completed_at: string;
  tests: { title: string } | Array<{ title: string }> | null;
}

function HomeSkeleton() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        <span>Đang tải kho đề luyện thi...</span>
      </div>
    </div>
  );
}

async function HomeContent() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [testsResult, attemptsResult] = await Promise.all([
    supabase
      .from("tests")
      .select(
        `
        id,
        title,
        year,
        test_type,
        created_at,
        question_groups (
          part_number,
          questions ( id )
        )
      `
      )
      .order("created_at", { ascending: false })
      .returns<TestWithNestedRow[]>(),
    supabase
      .from("user_attempts")
      .select(
        `
        id,
        test_id,
        mode,
        selected_parts,
        listening_score,
        reading_score,
        total_score,
        duration_seconds,
        completed_at,
        tests ( title )
      `
      )
      .eq("user_id", user.id)
      .order("completed_at", { ascending: false })
      .limit(15)
      .returns<AttemptWithTestRow[]>(),
  ]);

  const testsError = testsResult.error;
  const attemptsError = attemptsResult.error;

  const libraryTests: TestLibraryItem[] = (testsResult.data ?? []).map((t) => {
    const groups = t.question_groups ?? [];
    let questionCount = 0;
    const partSet = new Set<number>();

    for (const g of groups) {
      partSet.add(g.part_number);
      questionCount += g.questions?.length ?? 0;
    }

    return {
      id: t.id,
      title: t.title,
      test_type: t.test_type,
      year: t.year,
      created_at: t.created_at,
      question_count: questionCount,
      parts: Array.from(partSet).sort((a, b) => a - b),
    };
  });

  const recentAttempts: RecentAttemptItem[] = (attemptsResult.data ?? []).map(
    (a) => {
      const testObj = Array.isArray(a.tests) ? a.tests[0] : a.tests;
      return {
        id: a.id,
        test_id: a.test_id,
        test_title: testObj?.title ?? "Đề thi TOEIC",
        mode: a.mode,
        selected_parts: Array.isArray(a.selected_parts) ? a.selected_parts : [],
        listening_score: a.listening_score ?? 0,
        reading_score: a.reading_score ?? 0,
        total_score: a.total_score ?? 0,
        duration_seconds: a.duration_seconds,
        completed_at: a.completed_at,
      };
    }
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar userEmail={user.email ?? ""} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {testsError ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">Truy vấn bảng tests thất bại</p>
              <p className="mt-1 text-red-700">
                Chi tiết lỗi: {testsError.message}
              </p>
            </div>
          </div>
        ) : (
          <TestLibraryClient
            tests={libraryTests}
            attempts={recentAttempts}
            attemptsError={attemptsError?.message ?? null}
          />
        )}
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50">
          <HomeSkeleton />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
