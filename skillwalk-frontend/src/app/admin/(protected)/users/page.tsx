"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Shield, X } from "lucide-react";
import type {
  AdminUserSummary,
  AuditLog,
  Permission,
  RoleWithPermissions,
} from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminUsersAndRbacPage() {
  const { pushToast } = useToast();
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [roles, setRoles] = useState<RoleWithPermissions[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [activeTab, setActiveTab] = useState<"users" | "rbac" | "audit">("users");

  // Create user modal
  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");

  const load = useCallback(async () => {
    try {
      const [uRes, rRes, pRes, aRes] = await Promise.all([
        adminService.listUsers(),
        adminService.listRoles(),
        adminService.listPermissions(),
        adminService.listAuditLogs({ per_page: 40 }),
      ]);
      setUsers(uRes.data);
      setRoles(rRes.data);
      setPermissions(pRes.data);
      setAuditLogs(aRes.data.items);
      if (!roleId && rRes.data[0]) setRoleId(rRes.data[0].role.id);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Access restricted or load failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }, [roleId, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminService.createUser({
        full_name: fullName,
        email,
        password,
        role_id: roleId,
        is_active: true,
      });
      pushToast({ type: "success", title: "Admin user created" });
      setModalOpen(false);
      setFullName("");
      setEmail("");
      setPassword("");
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Create user failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const togglePermission = async (roleItem: RoleWithPermissions, permId: string) => {
    const exists = roleItem.permission_ids.includes(permId);
    const nextIds = exists
      ? roleItem.permission_ids.filter((id) => id !== permId)
      : [...roleItem.permission_ids, permId];
    await adminService.updateRolePermissions(roleItem.role.id, nextIds);
    pushToast({ type: "success", title: `Updated permissions for ${roleItem.role.name}` });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Users, RBAC & Audit Logs</h1>
          <p className="text-sm text-brand-muted">
            Manage administrator accounts, configurable role permissions, and immutable security audit logs.
          </p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="sw-btn-primary">
          <Plus className="h-4 w-4" />
          New Admin User
        </button>
      </div>

      <div className="flex gap-2">
        {(
          [
            { key: "users", label: `Admin Users (${users.length})` },
            { key: "rbac", label: "Role Permissions Matrix" },
            { key: "audit", label: "Audit Logs" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-xl px-4 py-2 text-xs font-bold ${
              activeTab === tab.key
                ? "bg-brand-navy text-white"
                : "border border-brand-border bg-white text-brand-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "users" && (
        <div className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-light text-xs font-extrabold uppercase tracking-wider text-brand-muted">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-brand-ink">{u.full_name}</p>
                      <p className="text-xs text-brand-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-brand-navy">
                      {u.role_name}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.is_active ? "active" : "inactive"} />
                    </td>
                    <td className="px-4 py-3 text-xs text-brand-muted">
                      {formatDate(u.last_login_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminService.updateUser(u.id, { is_active: !u.is_active });
                          load();
                        }}
                        className="sw-btn-outline px-3 py-1 text-xs"
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "rbac" && (
        <div className="overflow-x-auto rounded-2xl border border-brand-border bg-white p-4 shadow-xs">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-brand-border text-brand-muted">
                <th className="pb-3 pr-4 font-extrabold uppercase">Permission</th>
                {roles.map((r) => (
                  <th key={r.role.id} className="pb-3 px-2 text-center font-extrabold uppercase">
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5 text-brand-navy" />
                      {r.role.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {permissions.map((perm) => (
                <tr key={perm.id}>
                  <td className="py-2.5 pr-4">
                    <p className="font-bold text-brand-ink">{perm.name}</p>
                    <p className="text-[11px] text-brand-muted">{perm.code}</p>
                  </td>
                  {roles.map((r) => {
                    const checked =
                      r.role.code === "super_admin" || r.permission_ids.includes(perm.id);
                    return (
                      <td key={r.role.id} className="px-2 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={r.role.code === "super_admin"}
                          onChange={() => togglePermission(r, perm.id)}
                          className="h-4 w-4 accent-brand-navy"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "audit" && (
        <div className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-light font-extrabold uppercase text-brand-muted">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 text-brand-muted">{formatDate(log.created_at)}</td>
                    <td className="px-4 py-2.5 font-semibold">{log.actor_email || "System"}</td>
                    <td className="px-4 py-2.5 font-bold text-brand-navy">{log.action}</td>
                    <td className="px-4 py-2.5">{log.entity_type}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-brand-muted">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-ink/50 p-4">
          <form onSubmit={handleCreateUser} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-editorial space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-brand-navy">Create Admin User</h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="sw-label">Full Name *</label>
              <input className="sw-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div>
              <label className="sw-label">Email *</label>
              <input type="email" className="sw-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="sw-label">Password (min 10 chars) *</label>
              <input type="password" minLength={10} className="sw-input" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <div>
              <label className="sw-label">Role *</label>
              <select className="sw-input" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.role.id} value={r.role.id}>
                    {r.role.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="sw-btn-outline">
                Cancel
              </button>
              <button type="submit" className="sw-btn-primary">
                Create User
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
