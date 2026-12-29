import { redirect } from "next/navigation";
import { isAuthenticated, isUsingDefaultPasscode } from "@/lib/auth";
import LoginForm from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const authed = await isAuthenticated();
  if (authed) {
    redirect("/");
  }

  const usingDefault = isUsingDefaultPasscode();
  return <LoginForm usingDefaultPasscode={usingDefault} />;
}
