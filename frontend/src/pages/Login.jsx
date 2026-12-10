import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, User, Mail, Lock, ArrowRight, FileText, Zap, ShieldCheck } from "lucide-react";
import api from "../api/axios";

export default function Login() {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const saveSessionAndRedirect = (data, fallbackUsername) => {
    localStorage.setItem("access_token", data.access);
    localStorage.setItem("refresh_token", data.refresh);
    localStorage.setItem("username", data.username || fallbackUsername);
    navigate("/");
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    setError("");
    try {
      const res = await api.post("/auth/demo-login/");
      saveSessionAndRedirect(res.data, "demo_client");
    } catch {
      setError("Demo login failed. Ensure the Django server is running.");
    } finally {
      setDemoLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (isRegister) {
        await api.post("/auth/register/", { username, email, password });
      }
      const loginRes = await api.post("/auth/login/", { username, password });
      saveSessionAndRedirect(loginRes.data, username);
    } catch (err) {
      setError(
        err.response?.data?.detail || "Authentication failed. Check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#07060B] text-white flex items-center justify-center p-4 md:p-8 selection:bg-purple-500/30 selection:text-purple-100 relative overflow-hidden">
      {/* Deep Obsidian Ambient Violet & Fuchsia Glow Orbs */}
      <div className="pointer-events-none absolute -top-36 -left-36 w-[32rem] h-[32rem] rounded-full bg-purple-700/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-36 -right-36 w-[32rem] h-[32rem] rounded-full bg-fuchsia-700/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[44rem] h-[44rem] rounded-full bg-indigo-950/30 blur-3xl" />

      {/* Split Dark Glass Studio Card */}
      <div className="w-full max-w-5xl bg-[#13111C]/95 backdrop-blur-xl rounded-3xl shadow-2xl shadow-black/70 border border-purple-500/20 overflow-hidden grid grid-cols-1 lg:grid-cols-12 relative z-10">
        
        {/* LEFT SIDE: Dark Obsidian Brand & Custom Logo Showcase */}
        <div className="lg:col-span-6 bg-[#0B0A10] text-white p-7 sm:p-10 flex flex-col justify-between relative overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10">
          <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-fuchsia-600/15 blur-3xl" />

          {/* Top Tag */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/5 text-purple-200 border border-white/15">
              <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
              Enterprise Knowledge Studio
            </span>
          </div>

          {/* Center Custom Logo Image */}
          <div className="relative z-10 my-6 lg:my-8 flex flex-col items-center text-center">
            <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-3xl overflow-hidden border border-purple-500/30 shadow-2xl shadow-purple-600/30 bg-[#0B0A10]">
              <img
                src="/logo.png"
                alt="DocuMind AI by Subrat Pani"
                className="w-full h-full object-cover"
              />
            </div>

            <p className="text-xs sm:text-sm text-slate-300 max-w-sm mt-5 leading-relaxed">
              Upload PDFs, reports, or SOPs and get instant, source-grounded answers powered by Google Gemini.
            </p>
          </div>

          {/* Bottom Compact Feature Highlights */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5 pt-4 border-t border-white/10 text-left">
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10">
              <FileText className="w-4 h-4 text-purple-400 mb-1" />
              <div className="text-[11px] font-semibold text-white">PDF & Notes</div>
              <div className="text-[10px] text-slate-400">Instant indexing</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10">
              <Zap className="w-4 h-4 text-fuchsia-400 mb-1" />
              <div className="text-[11px] font-semibold text-white">Gemini Flash</div>
              <div className="text-[10px] text-slate-400">Multi-model AI</div>
            </div>
            <div className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1" />
              <div className="text-[11px] font-semibold text-white">Token Stats</div>
              <div className="text-[10px] text-slate-400">Live usage audit</div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Deep Midnight Slate Login / Demo Form */}
        <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center bg-[#13111C]">
          <div className="max-w-sm w-full mx-auto">
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {isRegister ? "Create an account" : "Welcome back"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              {isRegister
                ? "Sign up to index your own documents and start chatting."
                : "Try the pre-seeded workspace with one click or sign in below."}
            </p>

            {/* One-Click Live Demo Button */}
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={demoLoading || loading}
              className="w-full mt-6 py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/25 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{demoLoading ? "Waking up server..." : "Launch Live Client Demo"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="relative flex py-5 items-center">
              <div className="flex-grow border-t border-white/10" />
              <span className="flex-shrink mx-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                or continue with email
              </span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="johndoe"
                    className="w-full bg-white/[0.05] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-base md:text-sm text-white placeholder-slate-500 focus:bg-white/[0.08] focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition"
                  />
                </div>
              </div>

              {isRegister && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full bg-white/[0.05] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-base md:text-sm text-white placeholder-slate-500 focus:bg-white/[0.08] focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-white/[0.05] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-base md:text-sm text-white placeholder-slate-500 focus:bg-white/[0.08] focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/20 transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || demoLoading}
                className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-lg shadow-purple-700/35 transition cursor-pointer"
              >
                {loading
                  ? "Signing in..."
                  : isRegister
                  ? "Create Account"
                  : "Sign In"}
              </button>
            </form>

            <p className="text-xs text-slate-400 text-center mt-6">
              {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setError("");
                }}
                className="text-purple-400 hover:text-purple-300 font-semibold cursor-pointer"
              >
                {isRegister ? "Sign In" : "Sign Up"}
              </button>
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}