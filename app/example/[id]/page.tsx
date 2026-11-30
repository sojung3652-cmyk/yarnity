// 예시 도안 · 도안 보기 (Kim): the pattern sheet of an example, read-only, at an address of its own - never the app's
// active work (that would send 도안 보기 / 따라 뜨기 to 새 도안, and tie the AI's chat to it). Built once per file.
import { notFound } from "next/navigation";
import { PatternScreen } from "@/app/pattern/page";
import { loadExamples } from "@/lib/examplesServer";

export const dynamicParams = false;
export function generateStaticParams() { return loadExamples().map(e => ({ id: e.id })); }

export default async function ExamplePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, e = loadExamples().find(x => x.id === id);
  if (!e) notFound();
  return <PatternScreen example={e} />;
}
