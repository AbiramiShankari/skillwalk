"use client";

import React, { useCallback, useEffect, useState } from "react";
import { DatabaseBackup, Plus, Save, Tag, Trash2 } from "lucide-react";
import type { ApplicationSetting, Coupon } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminSettingsPage() {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<ApplicationSetting[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});

  // New coupon form
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState("percentage");
  const [discountValue, setDiscountValue] = useState("10");
  const [maxUses, setMaxUses] = useState("");
  const [validUntil, setValidUntil] = useState("");

  const load = useCallback(async () => {
    const [sRes, cRes] = await Promise.all([
      adminService.listSettings(),
      adminService.listCoupons(),
    ]);
    setSettings(sRes.data);
    setCoupons(cRes.data);
    const map: Record<string, string> = {};
    for (const s of sRes.data) {
      map[s.setting_key] = JSON.stringify(s.setting_value, null, 2);
    }
    setSettingDrafts(map);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSetting = async (s: ApplicationSetting) => {
    try {
      const parsed = JSON.parse(settingDrafts[s.setting_key] || "{}");
      await adminService.updateSetting(s.setting_key, parsed, s.description || undefined);
      pushToast({ type: "success", title: `Saved setting "${s.setting_key}"` });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Invalid JSON or save error",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminService.createCoupon({
        code: code.trim().toUpperCase(),
        discount_type: discountType,
        discount_value: Number.parseFloat(discountValue),
        max_uses: maxUses ? Number.parseInt(maxUses, 10) : null,
        valid_until: validUntil ? new Date(validUntil).toISOString() : null,
        is_active: true,
      });
      setCode("");
      setMaxUses("");
      setValidUntil("");
      pushToast({ type: "success", title: "Coupon created" });
      load();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Coupon error",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleBackupCheck = async () => {
    const res = await adminService.verifyBackup();
    pushToast({
      type: "success",
      title: "Backup policy verified",
      description: `Recorded at ${formatDate(res.data.verified_at)}`,
    });
    load();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-ink">Settings, Coupons & Backups</h1>
          <p className="text-sm text-brand-muted">
            Configure platform defaults, tax rules, promotional coupon codes, and database backup policy.
          </p>
        </div>
        <button type="button" onClick={handleBackupCheck} className="sw-btn-navy">
          <DatabaseBackup className="h-4 w-4" />
          Verify Database Backup
        </button>
      </div>

      {/* Coupons Management */}
      <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <Tag className="h-5 w-5 text-brand-navy" />
          <h2 className="text-lg font-extrabold text-brand-navy">Promotional Coupon Codes</h2>
        </div>

        <form onSubmit={handleCreateCoupon} className="grid gap-3 md:grid-cols-5">
          <input
            type="text"
            placeholder="Code (e.g. EARLY20)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="sw-input uppercase"
            required
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value)}
            className="sw-input"
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed Amount</option>
          </select>
          <input
            type="number"
            step="0.01"
            placeholder="Value"
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            className="sw-input"
            required
          />
          <input
            type="number"
            placeholder="Max uses (optional)"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            className="sw-input"
          />
          <button type="submit" className="sw-btn-primary">
            <Plus className="h-4 w-4" />
            Add Coupon
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-light font-extrabold uppercase text-brand-muted">
              <tr>
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Discount</th>
                <th className="px-3 py-2.5">Uses</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2.5 font-extrabold text-brand-navy">{c.code}</td>
                  <td className="px-3 py-2.5 font-semibold">
                    {c.discount_type === "percentage" ? `${c.discount_value}%` : c.discount_value}
                  </td>
                  <td className="px-3 py-2.5">
                    {c.used_count} / {c.max_uses ?? "∞"}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={c.is_active ? "active" : "closed"} />
                  </td>
                  <td className="px-3 py-2.5 text-right space-x-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminService.toggleCoupon(c.id);
                        load();
                      }}
                      className="font-bold text-brand-navy hover:underline"
                    >
                      {c.is_active ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminService.deleteCoupon(c.id);
                        load();
                      }}
                      className="text-rose-600"
                    >
                      <Trash2 className="inline h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Application Settings */}
      <div className="grid gap-5 md:grid-cols-2">
        {settings.map((s) => (
          <div key={s.id} className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy">
                  {s.category} · {s.setting_key}
                </span>
                {s.description && <p className="text-xs text-brand-muted">{s.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => handleSaveSetting(s)}
                className="sw-btn-primary px-3 py-1.5 text-xs"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
            </div>
            <textarea
              rows={5}
              className="sw-input font-mono text-xs"
              value={settingDrafts[s.setting_key] || ""}
              onChange={(e) =>
                setSettingDrafts((prev) => ({ ...prev, [s.setting_key]: e.target.value }))
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}
