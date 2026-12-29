import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import ParcelTrackerApp from "@/components/ParcelTrackerApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authed = await isAuthenticated();
  if (!authed) {
    redirect("/login");
  }
  return <ParcelTrackerApp />;
}
