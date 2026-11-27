import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight, Lock, User, Mail, FileText, Zap, ShieldCheck } from "lucide-react";
import api from "../api/axios";

export default function Login() {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const saveSessionAndRedirect = (data, fallbackUsername) => {
    localStorage.setItem("access_token", data.access);
    localStorage.setItem("refresh_token", data.refresh);
    localStorage.setItem("username", data.username || fallbackUsername);
    navigate("/");
  };

  const handleDemoLogin = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.post("/auth/demo-login/");
      saveSessionAndRedirect(res.data, "demo_client");
    } catch {
      setError("Demo login failed. Ensure the Django server is running.");
    } finally {
      setLoading(false);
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
    <div className="min-h-screen bg-[#F8F9FC] text-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Soft Purple Ambient Orbs */}
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-purple-300/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-fuchsia-300/25 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-xl shadow-purple-950/5 relative z-10">
        {/* Left Feature Showcase */}
        <div className="p-8 md:p-10 bg-gradient-to-br from-purple-700 via-purple-600 to-fuchsia-600 text-white flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-white text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" /> DocuMind AI Studio
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight leading-snug mb-3">
              Chat with your documents in seconds.
            </h1>
            <p className="text-sm text-purple-100 leading-relaxed mb-8">
              Upload PDFs, reports, or SOPs and get instant, source-grounded answers powered by Google Gemini.
            </p>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-white/15 text-white mt-0.5">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">Smart PDF & Note Indexing</h3>
                  <p className="text-xs text-purple-200">Automatic text extraction and instant context switching.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-white/15 text-white mt-0.5">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">High-Availability Multi-Model Routing</h3>
                  <p className="text-xs text-purple-200">Seamless failover across Gemini Flash models.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-white/15 text-white mt-0.5">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">Real-Time Token Analytics</h3>
                  <p className="text-xs text-purple-200">Full visibility into prompt and completion token usage.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-white/15 text-[11px] text-purple-200">
            Enterprise Knowledge Assistant · Portfolio Edition
          </div>
        </div>

        {/* Right Sign-in Card */}
        <div className="p-8 md:p-10 flex flex-col justify-center bg-white">
          <h2 className="text-xl font-bold text-slate-900 mb-1">
            {isRegister ? "Create an account" : "Welcome back"}
          </h2>
          <p className="text-xs text-slate-500 mb-6">
            Try the pre-seeded workspace with one click or sign in below.
          </p>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="w-full py-3 px-4 mb-6 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-md shadow-purple-600/20"
          >
            <Sparkles className="w-4 h-4" />
            Launch Live Client Demo
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="relative flex py-2 items-center mb-5">
            <div className="flex-grow border-t border-slate-200" />
            <span className="flex-shrink mx-3 text-[11px] text-slate-400 uppercase font-medium">
              or continue with email
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="johndoe"
                  className="w-full pl-10 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15 transition"
                />
              </div>
            </div>

            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-10 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15 transition"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/15 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              {loading ? "Signing in..." : isRegister ? "Create Account" : "Sign In"}
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 mt-5">
            {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
            <button
              type="button"
              onClick={() => setIsRegister(!isRegister)}
              className="text-purple-600 hover:underline font-semibold cursor-pointer"
            >
              {isRegister ? "Sign In" : "Sign Up"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}