"use client";

import { useState } from "react";
import { Mic, PenLine } from "lucide-react";
import { WritingPracticeTab } from "@/components/sw/WritingPracticeTab";
import { SpeakingPracticeTab } from "@/components/sw/SpeakingPracticeTab";
import type { SwSkill } from "@/types/sw";

export function SwPracticeClient() {
  const [activeSkill, setActiveSkill] = useState<SwSkill>("writing");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Phòng luyện TOEIC Speaking &amp; Writing
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tạo đề sát chuẩn ETS bằng AI, làm bài trực tiếp và nhận điểm chấm chi tiết thang 0–200.
        </p>
      </div>

      {/* 2 Tabs: Writing & Speaking */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveSkill("writing")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeSkill === "writing"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <PenLine className="h-4 w-4" />
          <span>TOEIC Writing</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSkill("speaking")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeSkill === "speaking"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Mic className="h-4 w-4" />
          <span>TOEIC Speaking</span>
        </button>
      </div>

      {activeSkill === "writing" ? (
        <WritingPracticeTab />
      ) : (
        <SpeakingPracticeTab />
      )}
    </div>
  );
}
