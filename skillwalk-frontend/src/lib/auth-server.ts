import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerApiBase } from "@/lib/api/client";
import type { ApiEnvelope, AuthUser } from "@/types/api";

export async function getCurrentAdminSession(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");

  if (!cookieHeader.includes("skillwalk_access=")) {
    return null;
  }

  try {
    const res = await fetch(`${getServerApiBase()}/auth/me`, {
      headers: {
        Cookie: cookieHeader,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as ApiEnvelope<AuthUser>;
    return body.data;
  } catch {
    return null;
  }
}

export async function requireAdminSession(): Promise<AuthUser> {
  const user = await getCurrentAdminSession();
  if (!user) {
    redirect("/admin/login");
  }
  return user;
}
