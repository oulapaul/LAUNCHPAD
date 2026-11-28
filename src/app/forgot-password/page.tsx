
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
    const supabase = createClient();

    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setLoading(true);
        setMessage("");
        setError("");

        try {
            const { error } = await supabase.auth.resetPasswordForEmail(
                email.trim(),
                {
                    redirectTo: `${window.location.origin}/auth/confirm?next=/reset-password`,
                }
            );

            if (error) {
                setError(error.message);
            } else {
                setMessage(
                    "If an account exists for this email, a password recovery link will be sent. Check your inbox."
                );
            }
        } catch {
            setError("Unable to request a password reset. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-[#080d18] px-4 py-10 text-white">
            <div className="w-full max-w-md">
                <div className="mb-8 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600">
                        <Mail size={27} />
                    </div>
                    <h1 className="text-3xl font-bold">Reset your password</h1>
                    <p className="mt-2 text-sm text-slate-400">
                        We&apos;ll send you a secure password recovery link.
                    </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#101827] p-7">
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            <label className="mb-2 block text-sm text-slate-300">
                                Email address
                            </label>
                            <input
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="you@example.com"
                                className="w-full rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-3 text-sm outline-none focus:border-blue-500"
                            />
                        </div>

                        {message && (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
                                {message}
                            </div>
                        )}

                        {error && (
                            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-semibold hover:bg-blue-500 disabled:opacity-60"
                        >
                            {loading && <Loader2 size={18} className="animate-spin" />}
                            {loading ? "Sending..." : "Send recovery link"}
                        </button>
                    </form>

                    <Link
                        href="/login"
                        className="mt-6 flex items-center justify-center gap-2 text-sm text-blue-400 hover:text-blue-300"
                    >
                        <ArrowLeft size={16} />
                        Back to login
                    </Link>
                </div>
            </div>
        </main>
    );
}