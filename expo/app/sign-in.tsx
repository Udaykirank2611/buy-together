import { useEffect } from "react";
import { AccountPage, back, Page } from "@/market/navigation";
import { useSession } from "@/market/session";

export default function SignIn() {
  const { profile } = useSession();
  useEffect(() => {
    if (profile?.complete) back();
  }, [profile?.complete]);
  return <Page><AccountPage /></Page>;
}
