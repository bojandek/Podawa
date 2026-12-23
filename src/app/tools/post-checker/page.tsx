import type { Metadata } from "next";
import { Site } from "@/components/site";
import { LiveCoach } from "@/components/tools";

export const metadata: Metadata = { title: "LinkedIn post checker", description: "Paste a draft. Anything worth a second look gets a pencil mark." };
export default function Page() {
  return (
    <Site stock="bg-paper-yellow" top={<>
        <h1 className="text-4xl font-black tracking-[-0.03em] sm:text-7xl">LinkedIn post checker</h1>
        <p className="mt-6 max-w-xl text-lg">Paste a draft. Anything worth a second look gets a pencil mark.</p>
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
        <LiveCoach />
      </div>
    </Site>
  );
}
