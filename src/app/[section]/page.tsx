import { Suspense } from "react";
import { notFound } from "next/navigation";
import MilitarySecretary from "@/components/military-secretary";

type Section = "dashboard" | "schedule" | "growth" | "service" | "vacation" | "assets" | "community";

const sections: Section[] = ["dashboard", "schedule", "growth", "service", "vacation", "assets", "community"];

export function generateStaticParams() {
  return sections.map((section) => ({ section }));
}

async function SectionContent({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!sections.includes(section as Section)) notFound();
  return <MilitarySecretary initialSection={section as Section} />;
}

export default function SectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return (
    <Suspense fallback={<div className="route-fallback">군 비서를 준비하고 있어요...</div>}>
      <SectionContent params={params} />
    </Suspense>
  );
}
