import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Assess a case, ask about Indian law, or find the Acts that apply.",
  robots: { index: false },
};

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
