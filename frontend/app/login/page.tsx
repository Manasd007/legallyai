import type { Metadata } from "next";
import { SignIn } from "@/components/site/SignIn";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to assess a case and come back to the matters you have saved.",
};

export default function Login() {
  return <SignIn />;
}
