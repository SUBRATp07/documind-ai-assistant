import { useEffect, useState } from "react";
import { FileText, MessageSquare, Cpu, DollarSign, Sparkles } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import api from "../api/axios";

export default function Analytics() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/metrics/")
      .then((res) => setMetrics(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex-1 bg-[#07060B] p-6 md:p-8 flex items-center justify-center text-slate-400 text-sm">
        Loading usage analytics...
      </div>
    );
  }

  if (!metrics) return null;

  const cards = [
    {
      label: "Documents Indexed",
      value: metrics.total_documents,
      icon: FileText,
      iconBg: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    },
    {
      label: "Questions Asked",
      value: metrics.total_queries,
      icon: MessageSquare,
      iconBg: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
    },
    {
      label: "Total Tokens Processed",
      value: metrics.total_tokens.toLocaleString(),
      icon: Cpu,
      iconBg: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    },
    {
      label: "Estimated API Cost",
      value: "$0.00 (Free Tier)",
      icon: DollarSign,
      iconBg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    },
  ];

  return (
    <div className="flex-1 bg-[#07060B] overflow-y-auto h-full relative">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute -top-24 right-1/4 w-96 h-96 rounded-full bg-purple-700/15 blur-3xl" />

      <div className="p-4 sm:p-6 md:p-8 max-w-6xl mx-auto space-y-6 md:space-y-8 relative z-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white tracking-tight">
              Usage & Token Analytics
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Real-time tracking of indexed documents and Gemini API token consumption.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
            <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
            Live Telemetry
          </span>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-[#13111C] border border-white/10 hover:border-purple-500/35 rounded-2xl p-5 shadow-lg shadow-black/30 transition"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-slate-400">{card.label}</span>
                  <div className={`p-2 rounded-xl border ${card.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-white tracking-tight">{card.value}</div>
              </div>
            );
          })}
        </div>

        {/* 7-Day Token Usage Bar Chart */}
        <div className="bg-[#13111C] border border-white/10 rounded-2xl p-5 md:p-6 shadow-lg shadow-black/30">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-bold text-white">
              Daily Token Consumption (Last 7 Days)
            </h3>
            <span className="text-[11px] text-slate-400">Tokens / Day</span>
          </div>
          <div className="h-64">
            {metrics.daily_usage.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.daily_usage}>
                  <defs>
                    <linearGradient id="purpleTokenGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#c026d3" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#7e22ce" stopOpacity={0.85} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(168, 85, 247, 0.08)" }}
                    contentStyle={{
                      backgroundColor: "#0B0A10",
                      borderColor: "rgba(168, 85, 247, 0.35)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#f8fafc",
                    }}
                  />
                  <Bar
                    dataKey="tokens"
                    fill="url(#purpleTokenGradient)"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 text-center px-4">
                Ask a question in the Workspace to generate token usage metrics.
              </div>
            )}
          </div>
        </div>

        {/* Indexed Documents Table */}
        <div className="bg-[#13111C] border border-white/10 rounded-2xl overflow-hidden shadow-lg shadow-black/30">
          <div className="px-5 md:px-6 py-4 border-b border-white/10 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Indexed Knowledge Base</h3>
            <span className="text-[11px] text-slate-400">
              {metrics.top_documents.length} files
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[520px]">
              <thead className="bg-[#0B0A10] text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Document Title</th>
                  <th className="px-6 py-3.5">Format</th>
                  <th className="px-6 py-3.5">Word Count</th>
                  <th className="px-6 py-3.5">Chat Sessions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {metrics.top_documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-white/[0.03] transition">
                    <td className="px-6 py-3.5 font-semibold text-white">{doc.title}</td>
                    <td className="px-6 py-3.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-white/[0.06] text-slate-300 border border-white/10">
                        {doc.file_type}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-slate-300">
                      {doc.word_count.toLocaleString()} words
                    </td>
                    <td className="px-6 py-3.5 text-purple-300 font-semibold">
                      {doc.chat_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}