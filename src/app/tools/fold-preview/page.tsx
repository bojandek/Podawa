import type { Metadata } from "next";
import { Site } from "@/components/site";
import { FoldTool } from "@/components/tools";

export const metadata: Metadata = { title: "LinkedIn fold preview", description: "See which words people read before they have to press “more”." };
export default function Page() {
  return (
    <Site stock="bg-paper-yellow" top={<>
        <h1 className="text-4xl font-black tracking-[-0.03em] sm:text-7xl">LinkedIn fold preview</h1>
        <p className="mt-6 max-w-xl text-lg">See which words people read before they have to press “more”.</p>
    </>}>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
        <FoldTool />
      </div>
    </Site>
  );
}
