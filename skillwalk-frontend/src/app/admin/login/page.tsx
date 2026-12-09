"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, ArrowRight } from "lucide-react";
import { authService } from "@/services/admin.service";
import { SkillwalkLogo } from "@/components/ui/SkillwalkLogo";
import { useToast } from "@/components/ui/ToastProvider";

const loginSchema = z.object({
  email: z.string().email("Enter a valid administrator email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function AdminLoginPage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      await authService.login(values.email, values.password);
      pushToast({ type: "success", title: "Welcome back to Skillwalk Admin" });
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid email or password";
      setServerError(msg);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-light px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-brand-border bg-white p-8 shadow-editorial">
        <div className="flex flex-col items-center text-center">
          <SkillwalkLogo variant="light" showTagline href="/" />
          <div className="mt-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-navy text-brand-yellow">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-brand-ink">
            Administrator Sign In
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Secure role-based access to the Skillwalk operations portal.
          </p>
        </div>

        {serverError && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="sw-label">Work Email</label>
            <input
              type="email"
              autoComplete="email"
              placeholder="admin@skillwalk.com"
              className="sw-input"
              {...register("email")}
            />
            {errors.email && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="sw-label">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="sw-input"
              {...register("password")}
            />
            {errors.password && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{errors.password.message}</p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="sw-btn-primary mt-2 w-full py-3">
            {isSubmitting ? "Signing In..." : "Sign In to Admin Portal"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
