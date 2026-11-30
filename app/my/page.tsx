// My Page · 나의 도안집 (components/my/MyHome.tsx): 예시 도안 are read here, on the server as the site is built.
import { MyHome } from "@/components/my/MyHome";
import { loadExamples } from "@/lib/examplesServer";

export default function Page() {
  return <MyHome examples={loadExamples()} />;
}
