import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { Sparkles, MessageSquare, BarChart3, LogOut, Menu, X } from "lucide-react";
import Login from "./pages/Login";
import Workspace from "./pages/Workspace";
import Analytics from "./pages/Analytics";

function ProtectedLayout({ children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const token = localStorage.getItem("access_token");
  const username = localStorage.getItem("username") || "User";
  const location = useLocation();
  const navigate = useNavigate();

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
  };

  return (
    <div className="h-dvh flex flex-col md:flex-row bg-[#07060B] text-slate-100 selection:bg-purple-500/30 selection:text-purple-100 overflow-hidden relative">
      {/* Mobile Backdrop Overlay */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Mobile Top App Bar (visible only on < 768px) */}
      <div className="md:hidden h-13 bg-[#0B0A10] border-b border-white/10 px-3.5 flex items-center justify-between shrink-0 z-20">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="p-2 -ml-1.5 rounded-xl text-slate-300 hover:bg-white/10 transition cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link to="/" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-600 to-fuchsia-600 flex items-center justify-center shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="font-bold text-sm tracking-tight text-white">DocuMind</span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">
            PRO
          </span>
        </Link>

        <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-purple-600 to-fuchsia-500 text-white flex items-center justify-center text-[11px] font-bold uppercase">
          {username.slice(0, 2)}
        </div>
      </div>

      {/* Left Navigation Rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0B0A10] border-r border-white/10 flex flex-col justify-between shrink-0 transition-transform duration-200 md:static md:translate-x-0 ${
          mobileNavOpen ? "translate-x-0 shadow-2xl shadow-black" : "-translate-x-full"
        }`}
      >
        <div>
          {/* Brand Logo */}
          <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
            <Link
              to="/"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center gap-2.5 group"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 flex items-center justify-center shadow-md shadow-purple-600/30 group-hover:scale-105 transition">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm tracking-tight text-white">DocuMind</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    PRO
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 block leading-none mt-0.5">
                  AI Knowledge Studio
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white md:hidden cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Navigation */}
          <div className="p-3 space-y-1">
            <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Menu
            </div>
            <Link
              to="/"
              onClick={() => setMobileNavOpen(false)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition ${
                location.pathname === "/"
                  ? "bg-purple-600/20 text-purple-200 border border-purple-500/35 shadow-xs"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <MessageSquare
                className={`w-4 h-4 ${
                  location.pathname === "/" ? "text-purple-400" : "text-slate-500"
                }`}
              />
              AI Chat Workspace
            </Link>

            <Link
              to="/analytics"
              onClick={() => setMobileNavOpen(false)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition ${
                location.pathname === "/analytics"
                  ? "bg-purple-600/20 text-purple-200 border border-purple-500/35 shadow-xs"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <BarChart3
                className={`w-4 h-4 ${
                  location.pathname === "/analytics" ? "text-purple-400" : "text-slate-500"
                }`}
              />
              Usage & Token Analytics
            </Link>
          </div>
        </div>

        {/* Bottom User Profile Card */}
        <div className="p-3 border-t border-white/10">
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-600 to-fuchsia-500 text-white flex items-center justify-center text-xs font-bold uppercase shrink-0 shadow-xs">
                {username.slice(0, 2)}
              </div>
              <div className="truncate">
                <div className="text-xs font-semibold text-white truncate">{username}</div>
                <div className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Online
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden flex flex-col min-w-0">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <ProtectedLayout>
              <Workspace />
            </ProtectedLayout>
          }
        />
        <Route
          path="/analytics"
          element={
            <ProtectedLayout>
              <Analytics />
            </ProtectedLayout>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}