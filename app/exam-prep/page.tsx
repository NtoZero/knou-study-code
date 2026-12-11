import type { Metadata } from "next";
import FinalWorkspace from "@/components/examPrep/FinalWorkspace";

export const metadata: Metadata = {
  title: "기말시험 학습실 · KNOU 인터랙티브 학습",
  description: "2026년 2학기 과목별 시험 범위, 교재 개념과 문항 풀이",
};

export default function ExamPrepPage() {
  return (
    <main>
      <FinalWorkspace />
      <a href="/#archive" className="mx-auto mb-8 block max-w-5xl px-6 text-sm underline">지난 학기 학습 자료</a>
    </main>
  );
}
