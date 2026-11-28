
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";

export default function RegisterPage() {
    const router = useRouter();
    const supabase = createClient();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setLoading(true);
        setError("");
        setMessage("");

        if (password.length < 8) {
            setError("Password must contain at least 8 characters.");
            setLoading(false);
            return;
        }

        const { data, error: signupError } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: name,
                },
                emailRedirectTo: `${window.location.origin}/auth/confirm?next=/`,
            },
        });

        if (signupError) {
            setError(signupError.message);
            setLoading(false);
            return;
        }

        if (data.session) {
            router.replace("/");
            router.refresh();
        } else {
            setMessage("Registration successful. Check your email to verify your account.");
        }

        setLoading(false);
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-[#080d18] px-4 py-10 text-white">
            <div className="w-full max-w-md">
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold tracking-wide">
                        LAUNCH<span className="text-blue-500">PAD</span>
                    </h1>
                    <p className="mt-2 text-sm text-slate-400">Create your trading platform account</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-[#111827] p-7 shadow-2xl">
                    <h2 className="text-2xl font-bold">Create account</h2>
                    <p className="mt-2 text-sm text-slate-400">
                        Get started with your LAUNCHPAD account.
                    </p>

                    <form onSubmit={handleRegister} className="mt-7 space-y-5">
                        <div>
                            <label className="mb-2 block text-sm text-slate-300">Full name</label>
                            <input
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Your full name"
                                className="w-full rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-3 text-sm outline-none focus:border-blue-500"
                            />
                        </div>

                        <div>
                            <label className="mb-2 block text-sm text-slate-300">Email address</label>
                            <input
                                required
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className="w-full rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-3 text-sm outline-none focus:border-blue-500"
                            />
                        </div>

                        <div>
                            <label className="mb-2 block text-sm text-slate-300">Password</label>
                            <div className="relative">
                                <input
                                    required
                                    minLength={8}
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="At least 8 characters"
                                    className="w-full rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-3 pr-12 text-sm outline-none focus:border-blue-500"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        {error && (
                            <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                                {error}
                            </p>
                        )}

                        {message && (
                            <p role="status" className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">
                                {message}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-semibold transition hover:bg-blue-500 disabled:opacity-60"
                        >
                            {loading && <Loader2 className="animate-spin" size={18} />}
                            {loading ? "Creating account..." : "Create account"}
                        </button>
                    </form>

                    <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <ShieldCheck size={15} />
                        Your credentials are managed by Supabase Auth.
                    </div>

                    <p className="mt-6 text-center text-sm text-slate-400">
                        Already registered?{" "}
                        <Link href="/login" className="font-medium text-blue-400 hover:text-blue-300">
                            Sign in
                        </Link>
                    </p>
                </div>
            </div>
        </main>
    );
}