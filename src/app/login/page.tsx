
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setLoading(true);

        const supabase = createClient();

        try {
            const { data, error: loginError } =
                await supabase.auth.signInWithPassword({
                    email: email.trim(),
                    password,
                });

            if (loginError) {
                setError(loginError.message);
                return;
            }

            if (!data.user) {
                setError("Unable to verify your account. Please try again.");
                await supabase.auth.signOut();
                return;
            }

            const { data: roleRecord, error: roleError } = await supabase
                .from("user_roles")
                .select("role")
                .eq("user_id", data.user.id)
                .maybeSingle();

            if (roleError) {
                console.error("Role verification failed:", roleError.message);

                setError(
                    "Unable to verify your account permissions. Please try again."
                );

                await supabase.auth.signOut();
                return;
            }

            const destination =
                roleRecord?.role === "admin" ? "/admin" : "/";

            window.location.replace(destination);
        } catch (error) {
            console.error("Login error:", error);
            setError("Unable to sign in. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-[#080d18] px-4 py-10 text-white">
            <div className="w-full max-w-md">
                <div className="mb-8 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600">
                        <ShieldCheck size={28} />
                    </div>

                    <h1 className="text-3xl font-bold tracking-tight">
                        LAUNCHPAD
                    </h1>

                    <p className="mt-2 text-sm text-slate-400">
                        Sign in to your trading workspace
                    </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#101827] p-7 shadow-2xl">
                    <h2 className="text-xl font-semibold">Welcome back</h2>

                    <p className="mt-1 text-sm text-slate-400">
                        Enter your account details to continue.
                    </p>

                    <form onSubmit={handleLogin} className="mt-7 space-y-5">
                        <div>
                            <label className="mb-2 block text-sm text-slate-300">
                                Email address
                            </label>

                            <input
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(event) =>
                                    setEmail(event.target.value)
                                }
                                placeholder="you@example.com"
                                className="w-full rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-3 text-sm outline-none transition focus:border-blue-500"
                            />
                        </div>

                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <label className="text-sm text-slate-300">
                                    Password
                                </label>

                                <Link
                                    href="/forgot-password"
                                    className="text-xs text-blue-400 hover:text-blue-300"
                                >
                                    Forgot password?
                                </Link>
                            </div>

                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    required
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(event) =>
                                        setPassword(event.target.value)
                                    }
                                    placeholder="Enter your password"
                                    className="w-full rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-3 pr-12 text-sm outline-none transition focus:border-blue-500"
                                />

                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowPassword(!showPassword)
                                    }
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                                    aria-label={
                                        showPassword
                                            ? "Hide password"
                                            : "Show password"
                                    }
                                >
                                    {showPassword ? (
                                        <EyeOff size={18} />
                                    ) : (
                                        <Eye size={18} />
                                    )}
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div
                                role="alert"
                                className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
                            >
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-semibold transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {loading && (
                                <Loader2
                                    size={18}
                                    className="animate-spin"
                                />
                            )}

                            {loading ? "Signing in..." : "Sign in"}
                        </button>
                    </form>

                    <p className="mt-6 text-center text-sm text-slate-400">
                        Don&apos;t have an account?{" "}
                        <Link
                            href="/register"
                            className="font-semibold text-blue-400 hover:text-blue-300"
                        >
                            Create account
                        </Link>
                    </p>
                </div>

                <p className="mt-6 text-center text-xs text-slate-500">
                    Protected access to your LAUNCHPAD account.
                </p>
            </div>
        </main>
    );
}
