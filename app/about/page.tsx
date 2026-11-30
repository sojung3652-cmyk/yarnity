// About (Kim): what Yarnity is - its film, what it does, the way in. Web and phones alike.
import type { Metadata } from "next";
import { About } from "@/components/about/About";

export const metadata: Metadata = { title: "About · Yarnity" };

export default function AboutPage() { return <About />; }
