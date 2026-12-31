"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { WorkspaceLoading } from "@/components/WorkspaceShell";

export default function WorkspaceIndex() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <Redirect />
    </Suspense>
  );
}

function Redirect() {
  const router = useRouter();
  const params = useSearchParams();
  useEffect(() => {
    const asked = params.get("tab");
    const tab = asked === "ask" || asked === "law" ? asked : "assess";
    const session = params.get("session");
    router.replace(`/workspace/${tab}${session ? `?session=${session}` : ""}`);
  }, [router, params]);
  return <WorkspaceLoading />;
}
