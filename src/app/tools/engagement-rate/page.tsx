import type { Metadata } from "next";
import { Site } from "@/components/site";
import { RateTool } from "@/components/tools";

export const metadata: Metadata = { title: "Engagement rate calculator", description: "Copy the four numbers from your post's analytics on LinkedIn." };
export default function Page() {
  return (
    <Site stock="bg-paper-yellow" top={<>
        <h1 className="text-4xl font-black tracking-[-0.03em] sm:text-7xl">Engagement rate calculator</h1>
        <p className="mt-6 max-w-xl text-lg">Copy the four numbers from your post's analytics on LinkedIn.</p>
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
        <RateTool />
      </div>
    </Site>
  );
}
