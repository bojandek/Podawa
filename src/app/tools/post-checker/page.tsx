import type { Metadata } from "next";
import { Site } from "@/components/site";
import { LiveCoach } from "@/components/tools";

export const metadata: Metadata = { title: "LinkedIn post checker", description: "Paste a draft. Anything worth a second look gets a highlighter mark." };
export default function Page() {
  return (
    <Site>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <h1 className="text-4xl font-extrabold sm:text-5xl">LinkedIn post checker</h1>
        <p className="mb-8 mt-3 max-w-xl text-lg text-soft">Paste a draft. Anything worth a second look gets a highlighter mark.</p>
        <LiveCoach />
      </div>
    </Site>
  );
}
