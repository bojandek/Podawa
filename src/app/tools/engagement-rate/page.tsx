import type { Metadata } from "next";
import { Site } from "@/components/site";
import { RateTool } from "@/components/tools";

export const metadata: Metadata = { title: "Engagement rate calculator", description: "Copy the four numbers from your post's analytics on LinkedIn." };
export default function Page() {
  return (
    <Site>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <h1 className="text-4xl font-extrabold sm:text-5xl">Engagement rate calculator</h1>
        <p className="mb-8 mt-3 max-w-xl text-lg text-soft">Copy the four numbers from your post's analytics on LinkedIn.</p>
        <RateTool />
      </div>
    </Site>
  );
}
