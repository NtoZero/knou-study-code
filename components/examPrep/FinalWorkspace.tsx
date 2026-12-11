import { readFileSync } from "node:fs";
import path from "node:path";
import Script from "next/script";

export default function FinalWorkspace() {
  // 파일로 여는 가이드와 홈이 같은 과목·장·문항 데이터를 사용한다.
  const guide = readFileSync(path.join(process.cwd(), "public/exam-prep/final/cram.html"), "utf8");
  const start = guide.indexOf("<exam-workspace>");
  const end = guide.indexOf("</exam-workspace>", start);
  const css = guide.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if (start < 0 || end < 0 || !css) throw new Error("기말시험 학습실을 생성해 주세요.");
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div dangerouslySetInnerHTML={{ __html: guide.slice(start, end + "</exam-workspace>".length) }} />
      <Script src="/exam-prep/final/workspace.js" strategy="afterInteractive" />
    </>
  );
}
