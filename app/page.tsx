import RecruiterView from "@/components/dom/RecruiterView";
import SemanticContent from "@/components/dom/SemanticContent";
import Experience from "@/components/Experience";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  if (sp.view === "recruiter") return <RecruiterView />;
  return (
    <>
      <SemanticContent />
      <Experience />
    </>
  );
}
