
"use client";

import { useState } from "react";
import {
    User,
    Shield,
    Bell,
    Palette,
    Globe,
    Lock,
    Smartphone,
    Mail,
    Monitor,
    Moon,
    Sun,
    Eye,
    EyeOff,
    Save,
    CheckCircle2,
    Settings as SettingsIcon,
    KeyRound,
    LogOut,
    ChevronRight,
    AlertTriangle,
} from "lucide-react";

type Tab = "Profile" | "Security" | "Notifications" | "Appearance" | "Preferences";

export default function SettingsPage() {
    const [activeTab, setActiveTab] = useState<Tab>("Profile");
    const [saved, setSaved] = useState(false);

    // Profile
    const [fullName, setFullName] = useState("Launchpad User");
    const [email, setEmail] = useState("user@example.com");
    const [username, setUsername] = useState("launchpad_user");
    const [phone, setPhone] = useState("");

    // Security
    const [twoFactor, setTwoFactor] = useState(false);
    const [loginAlerts, setLoginAlerts] = useState(true);
    const [sessionAlerts, setSessionAlerts] = useState(true);
    const [showPassword, setShowPassword] = useState(false);

    // Notifications
    const [emailNotifications, setEmailNotifications] = useState(true);
    const [tradeNotifications, setTradeNotifications] = useState(true);
    const [priceAlerts, setPriceAlerts] = useState(true);
    const [botNotifications, setBotNotifications] = useState(true);
    const [marketingNotifications, setMarketingNotifications] = useState(false);

    // Appearance and preferences
    const [theme, setTheme] = useState("Dark");
    const [currency, setCurrency] = useState("USD");
    const [language, setLanguage] = useState("English");
    const [timezone, setTimezone] = useState("Africa/Nairobi");
    const [compactMode, setCompactMode] = useState(false);

    const tabs: {
        name: Tab;
        icon: typeof User;
        description: string;
    }[] = [
            {
                name: "Profile",
                icon: User,
                description: "Personal account information",
            },
            {
                name: "Security",
                icon: Shield,
                description: "Password and account protection",
            },
            {
                name: "Notifications",
                icon: Bell,
                description: "Manage your alerts",
            },
            {
                name: "Appearance",
                icon: Palette,
                description: "Customize your interface",
            },
            {
                name: "Preferences",
                icon: Globe,
                description: "Language and regional settings",
            },
        ];

    const handleSave = () => {
        setSaved(true);
        window.setTimeout(() => setSaved(false), 3500);
    };

    const Toggle = ({
        enabled,
        onChange,
    }: {
        enabled: boolean;
        onChange: (value: boolean) => void;
    }) => (
        <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => onChange(!enabled)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition ${enabled ? "bg-blue-600" : "bg-slate-600"
                }`}
        >
            <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${enabled ? "left-6" : "left-1"
                    }`}
            />
        </button>
    );

    const SettingRow = ({
        title,
        description,
        enabled,
        onChange,
    }: {
        title: string;
        description: string;
        enabled: boolean;
        onChange: (value: boolean) => void;
    }) => (
        <div className="flex items-center justify-between gap-4 border-b border-white/5 py-5 last:border-0">
            <div>
                <p className="text-sm font-medium text-white">{title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                    {description}
                </p>
            </div>
            <Toggle enabled={enabled} onChange={onChange} />
        </div>
    );

    const InputField = ({
        label,
        value,
        onChange,
        placeholder,
        type = "text",
    }: {
        label: string;
        value: string;
        onChange: (value: string) => void;
        placeholder?: string;
        type?: string;
    }) => (
        <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
                {label}
            </label>
            <input
                type={type}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500"
            />
        </div>
    );

    const SelectField = ({
        label,
        value,
        onChange,
        options,
    }: {
        label: string;
        value: string;
        onChange: (value: string) => void;
        options: string[];
    }) => (
        <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
                {label}
            </label>
            <select
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
            >
                {options.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
        </div>
    );

    return (
        <main className="min-h-screen bg-[#080d18] p-4 text-white sm:p-6 lg:p-8">
            <div className="mx-auto max-w-7xl space-y-7">
                {/* Header */}
                <div>
                    <p className="mb-2 text-sm text-slate-400">
                        Account / Settings
                    </p>
                    <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
                    <p className="mt-2 text-sm text-slate-400">
                        Manage your account, security and platform preferences.
                    </p>
                </div>

                {/* Demo notice */}
                <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <AlertTriangle
                        size={19}
                        className="mt-0.5 shrink-0 text-amber-400"
                    />
                    <p className="text-sm text-amber-200/90">
                        Settings are currently stored in this page's temporary state.
                        Permanent account saving and authentication will be added
                        during backend integration.
                    </p>
                </div>

                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[270px_1fr]">
                    {/* Sidebar */}
                    <aside className="rounded-2xl border border-white/5 bg-[#111a2b] p-3">
                        <div className="border-b border-white/5 px-3 py-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600/20 text-lg font-bold text-blue-400">
                                    {fullName.charAt(0).toUpperCase() || "U"}
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{fullName}</p>
                                    <p className="truncate text-xs text-slate-500">
                                        {email}
                                    </p>
                                </div>
                            </div>
                            <span className="mt-4 inline-flex rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs text-blue-300">
                                Demo account
                            </span>
                        </div>

                        <nav className="mt-3 space-y-1">
                            {tabs.map((tab) => {
                                const Icon = tab.icon;
                                const selected = activeTab === tab.name;

                                return (
                                    <button
                                        key={tab.name}
                                        onClick={() => setActiveTab(tab.name)}
                                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${selected
                                                ? "bg-blue-600/15 text-blue-400"
                                                : "text-slate-400 hover:bg-white/5 hover:text-white"
                                            }`}
                                    >
                                        <Icon size={18} />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium">{tab.name}</p>
                                            <p className="mt-0.5 truncate text-[11px] opacity-60">
                                                {tab.description}
                                            </p>
                                        </div>
                                        <ChevronRight size={15} />
                                    </button>
                                );
                            })}
                        </nav>
                    </aside>

                    {/* Main settings panel */}
                    <section className="min-w-0 rounded-2xl border border-white/5 bg-[#111a2b] p-5 sm:p-7">
                        {/* PROFILE */}
                        {activeTab === "Profile" && (
                            <div>
                                <div className="mb-7">
                                    <h2 className="text-xl font-semibold">Profile information</h2>
                                    <p className="mt-2 text-sm text-slate-400">
                                        Update the personal information associated with your account.
                                    </p>
                                </div>

                                <div className="mb-7 flex flex-col gap-4 rounded-xl border border-white/5 bg-[#0c1423] p-5 sm:flex-row sm:items-center">
                                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600/20 text-2xl font-bold text-blue-400">
                                        {fullName.charAt(0).toUpperCase() || "U"}
                                    </div>
                                    <div>
                                        <p className="font-semibold">{fullName}</p>
                                        <p className="mt-1 text-xs text-slate-500">
                                            Profile avatar preview
                                        </p>
                                        <p className="mt-2 text-xs text-blue-400">
                                            Avatar upload will be available after storage integration.
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                                    <InputField
                                        label="Full name"
                                        value={fullName}
                                        onChange={setFullName}
                                        placeholder="Enter your full name"
                                    />
                                    <InputField
                                        label="Username"
                                        value={username}
                                        onChange={setUsername}
                                        placeholder="Choose a username"
                                    />
                                    <InputField
                                        label="Email address"
                                        value={email}
                                        onChange={setEmail}
                                        placeholder="Enter your email"
                                        type="email"
                                    />
                                    <InputField
                                        label="Phone number"
                                        value={phone}
                                        onChange={setPhone}
                                        placeholder="Enter your phone number"
                                    />
                                </div>

                                <div className="mt-6 rounded-xl border border-white/5 bg-[#0c1423] p-4">
                                    <div className="flex items-center gap-3">
                                        <Mail size={19} className="text-blue-400" />
                                        <div>
                                            <p className="text-sm font-medium">
                                                Email verification
                                            </p>
                                            <p className="mt-1 text-xs text-slate-500">
                                                Verification will be enabled when authentication is connected.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* SECURITY */}
                        {activeTab === "Security" && (
                            <div>
                                <div className="mb-7">
                                    <h2 className="text-xl font-semibold">Security settings</h2>
                                    <p className="mt-2 text-sm text-slate-400">
                                        Manage account protection and login preferences.
                                    </p>
                                </div>

                                <div className="mb-6 rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
                                    <div className="flex items-center gap-3">
                                        <Shield className="text-blue-400" size={22} />
                                        <div>
                                            <p className="text-sm font-semibold">
                                                Account protection
                                            </p>
                                            <p className="mt-1 text-xs text-slate-400">
                                                Security controls are interface previews until authentication is configured.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <SettingRow
                                    title="Two-factor authentication"
                                    description="Require an additional verification step when signing in."
                                    enabled={twoFactor}
                                    onChange={setTwoFactor}
                                />

                                <SettingRow
                                    title="Login alerts"
                                    description="Receive an alert when a new login is detected."
                                    enabled={loginAlerts}
                                    onChange={setLoginAlerts}
                                />

                                <SettingRow
                                    title="Session alerts"
                                    description="Receive notifications about account session activity."
                                    enabled={sessionAlerts}
                                    onChange={setSessionAlerts}
                                />

                                <div className="mt-7 border-t border-white/5 pt-6">
                                    <h3 className="mb-4 font-semibold">Change password</h3>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-2 block text-sm text-slate-300">
                                                New password
                                            </label>
                                            <div className="relative">
                                                <input
                                                    type={showPassword ? "text" : "password"}
                                                    placeholder="Enter new password"
                                                    className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 pr-12 text-sm outline-none focus:border-blue-500"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                                                    aria-label="Toggle password visibility"
                                                >
                                                    {showPassword ? (
                                                        <EyeOff size={17} />
                                                    ) : (
                                                        <Eye size={17} />
                                                    )}
                                                </button>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mb-2 block text-sm text-slate-300">
                                                Confirm password
                                            </label>
                                            <input
                                                type="password"
                                                placeholder="Confirm new password"
                                                className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none focus:border-blue-500"
                                            />
                                        </div>
                                    </div>

                                    <p className="mt-3 text-xs text-slate-500">
                                        Password changes will be connected to the authentication service later.
                                    </p>
                                </div>

                                <div className="mt-6 space-y-4 border-t border-white/5 pt-6">
                                    <div className="flex items-center gap-3">
                                        <Smartphone className="text-blue-400" size={20} />
                                        <div>
                                            <p className="text-sm font-medium">Trusted devices</p>
                                            <p className="mt-1 text-xs text-slate-500">
                                                Device management will be available after authentication setup.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <KeyRound className="text-blue-400" size={20} />
                                        <div>
                                            <p className="text-sm font-medium">API keys</p>
                                            <p className="mt-1 text-xs text-slate-500">
                                                Secure API key management will be implemented on the backend.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* NOTIFICATIONS */}
                        {activeTab === "Notifications" && (
                            <div>
                                <div className="mb-7">
                                    <h2 className="text-xl font-semibold">
                                        Notification preferences
                                    </h2>
                                    <p className="mt-2 text-sm text-slate-400">
                                        Choose which platform alerts you want to receive.
                                    </p>
                                </div>

                                <SettingRow
                                    title="Email notifications"
                                    description="Receive general account updates by email."
                                    enabled={emailNotifications}
                                    onChange={setEmailNotifications}
                                />

                                <SettingRow
                                    title="Trade notifications"
                                    description="Get notified when demo or live orders are executed."
                                    enabled={tradeNotifications}
                                    onChange={setTradeNotifications}
                                />

                                <SettingRow
                                    title="Price alerts"
                                    description="Receive alerts when tracked assets reach target prices."
                                    enabled={priceAlerts}
                                    onChange={setPriceAlerts}
                                />

                                <SettingRow
                                    title="Bot notifications"
                                    description="Receive updates when automated bots start, stop or encounter issues."
                                    enabled={botNotifications}
                                    onChange={setBotNotifications}
                                />

                                <SettingRow
                                    title="Product announcements"
                                    description="Receive platform news and optional product updates."
                                    enabled={marketingNotifications}
                                    onChange={setMarketingNotifications}
                                />
                            </div>
                        )}

                        {/* APPEARANCE */}
                        {activeTab === "Appearance" && (
                            <div>
                                <div className="mb-7">
                                    <h2 className="text-xl font-semibold">Appearance</h2>
                                    <p className="mt-2 text-sm text-slate-400">
                                        Customize how your LAUNCHPAD dashboard looks.
                                    </p>
                                </div>

                                <h3 className="mb-4 text-sm font-medium text-slate-300">
                                    Interface theme
                                </h3>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    {[
                                        { name: "Dark", icon: Moon },
                                        { name: "Light", icon: Sun },
                                        { name: "System", icon: Monitor },
                                    ].map((item) => {
                                        const Icon = item.icon;
                                        const selected = theme === item.name;

                                        return (
                                            <button
                                                key={item.name}
                                                onClick={() => setTheme(item.name)}
                                                className={`rounded-xl border p-5 text-left transition ${selected
                                                        ? "border-blue-500 bg-blue-500/10"
                                                        : "border-white/10 bg-[#0c1423] hover:border-white/20"
                                                    }`}
                                            >
                                                <Icon
                                                    size={23}
                                                    className={
                                                        selected ? "text-blue-400" : "text-slate-400"
                                                    }
                                                />
                                                <p className="mt-4 font-medium">{item.name}</p>
                                                <p className="mt-1 text-xs text-slate-500">
                                                    {selected ? "Selected" : "Choose theme"}
                                                </p>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="mt-8 border-t border-white/5 pt-6">
                                    <SettingRow
                                        title="Compact layout"
                                        description="Use reduced spacing for a denser dashboard."
                                        enabled={compactMode}
                                        onChange={setCompactMode}
                                    />
                                </div>

                                <p className="mt-5 text-xs text-slate-500">
                                    Theme selection is currently a preference preview. Applying it globally will be added later.
                                </p>
                            </div>
                        )}

                        {/* PREFERENCES */}
                        {activeTab === "Preferences" && (
                            <div>
                                <div className="mb-7">
                                    <h2 className="text-xl font-semibold">Regional preferences</h2>
                                    <p className="mt-2 text-sm text-slate-400">
                                        Configure your preferred language, currency and timezone.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                                    <SelectField
                                        label="Display currency"
                                        value={currency}
                                        onChange={setCurrency}
                                        options={["USD", "EUR", "GBP", "KES", "USDT"]}
                                    />

                                    <SelectField
                                        label="Language"
                                        value={language}
                                        onChange={setLanguage}
                                        options={["English", "French", "Spanish"]}
                                    />

                                    <div className="sm:col-span-2">
                                        <SelectField
                                            label="Timezone"
                                            value={timezone}
                                            onChange={setTimezone}
                                            options={[
                                                "Africa/Nairobi",
                                                "Africa/Lagos",
                                                "Africa/Johannesburg",
                                                "Europe/London",
                                                "Europe/Paris",
                                                "America/New_York",
                                                "Asia/Dubai",
                                                "Asia/Tokyo",
                                                "UTC",
                                            ]}
                                        />
                                    </div>
                                </div>

                                <div className="mt-7 rounded-xl border border-white/5 bg-[#0c1423] p-4">
                                    <div className="flex items-center gap-3">
                                        <Globe className="text-blue-400" size={20} />
                                        <div>
                                            <p className="text-sm font-medium">Regional settings</p>
                                            <p className="mt-1 text-xs text-slate-500">
                                                Selected currency: {currency} · Language: {language}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Save */}
                        <div className="mt-8 flex flex-col justify-between gap-4 border-t border-white/5 pt-6 sm:flex-row sm:items-center">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                                <SettingsIcon size={15} />
                                Changes are currently temporary.
                            </div>

                            <div className="flex items-center gap-3">
                                {saved && (
                                    <span className="flex items-center gap-1 text-xs text-emerald-400">
                                        <CheckCircle2 size={15} />
                                        Preview saved
                                    </span>
                                )}

                                <button
                                    onClick={handleSave}
                                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold transition hover:bg-blue-500"
                                >
                                    <Save size={17} />
                                    Save changes
                                </button>
                            </div>
                        </div>
                    </section>
                </div>

                {/* Account actions */}
                <section className="rounded-2xl border border-rose-500/10 bg-[#111a2b] p-5 sm:p-6">
                    <h2 className="font-semibold text-rose-300">Account actions</h2>
                    <p className="mt-2 text-sm text-slate-500">
                        Account session and account removal controls will be connected after authentication is implemented.
                    </p>

                    <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                        <button
                            disabled
                            className="flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm text-slate-500 opacity-60"
                        >
                            <LogOut size={16} />
                            Sign out (not connected)
                        </button>

                        <button
                            disabled
                            className="flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-rose-500/20 px-4 py-3 text-sm text-rose-400 opacity-50"
                        >
                            Delete account (not connected)
                        </button>
                    </div>
                </section>
            </div>
        </main>
    );
}
