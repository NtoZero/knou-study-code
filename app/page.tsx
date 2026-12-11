import Link from "next/link";
import FinalWorkspace from "@/components/examPrep/FinalWorkspace";
import { semesters } from "@/lib/semesters";

export default function Home() {
  return (
    <main>
      <FinalWorkspace />
      <details id="archive" className="mx-auto mb-10 max-w-5xl border-t border-gray-300 px-6 py-4">
        <summary className="cursor-pointer font-semibold">지난 학기 학습 자료</summary>
        {semesters.filter(semester => semester.id !== "26-2").map(semester => (
          <section key={semester.id} className="my-4">
            <h2 className="font-semibold">{semester.label}</h2>
            <ul>{semester.subjects.map(subject => (
              <li key={subject.slug} className="flex flex-wrap gap-x-5 border-b border-gray-200 py-2">
                <Link href={subject.href} className="font-medium underline">{subject.title}</Link>
                {subject.pastExamHref && <Link href={subject.pastExamHref}>기출 풀이</Link>}
                {subject.studyHubHref && <Link href={subject.studyHubHref}>딥스터디</Link>}
              </li>
            ))}</ul>
          </section>
        ))}
        <Link href="/official-exercises" className="underline">2026-1학기 공식 연습문제</Link>
      </details>
    </main>
  );
}
