import type { Metadata } from "next";
import { Site } from "@/components/site";
import { FoldTool } from "@/components/tools";

export const metadata: Metadata = { title: "LinkedIn fold preview", description: "See which words people read before they have to press “more”." };
export default function Page() {
  return (
    <Site>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <h1 className="text-4xl font-extrabold sm:text-5xl">LinkedIn fold preview</h1>
        <p className="mb-8 mt-3 max-w-xl text-lg text-soft">See which words people read before they have to press “more”.</p>
        <FoldTool />
      </div>
    </Site>
  );
}
