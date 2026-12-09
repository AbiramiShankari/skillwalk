import React from "react";
import { requireAdminSession } from "@/lib/auth-server";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdminSession();
  return <AdminShell user={user}>{children}</AdminShell>;
}
