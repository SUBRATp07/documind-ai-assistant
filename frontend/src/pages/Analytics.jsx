import { useEffect, useState } from "react";
import { FileText, MessageSquare, Cpu, DollarSign } from "lucide-react";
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
    return <div className="p-8 text-slate-400 text-sm">Loading usage analytics...</div>;
  }

  if (!metrics) return null;

  const cards = [
    {
      label: "Documents Indexed",
      value: metrics.total_documents,
      icon: FileText,
      color: "text-blue-400",
    },
    {
      label: "Questions Asked",
      value: metrics.total_queries,
      icon: MessageSquare,
      color: "text-emerald-400",
    },
    {
      label: "Total Tokens Processed",
      value: metrics.total_tokens.toLocaleString(),
      icon: Cpu,
      color: "text-indigo-400",
    },
    {
      label: "Estimated API Cost",
      value: "$0.00 (Free Tier)",
      icon: DollarSign,
      color: "text-amber-400",
    },
  ];

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto space-y-8 overflow-y-auto h-full">
      <div>
        <h2 className="text-xl font-bold text-slate-100">Usage & Token Analytics</h2>
        <p className="text-sm text-slate-400">
          Real-time tracking of indexed documents and Gemini API token consumption.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-slate-900 border border-slate-800 rounded-xl p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <div className="text-2xl font-bold text-slate-100">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* 7-Day Token Usage Bar Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-200 mb-4">
          Daily Token Consumption (Last 7 Days)
        </h3>
        <div className="h-64">
          {metrics.daily_usage.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.daily_usage}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="tokens" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              Ask a question in the Workspace to generate token usage metrics.
            </div>
          )}
        </div>
      </div>

      {/* Indexed Documents Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-slate-200">Indexed Knowledge Base</h3>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase">
            <tr>
              <th className="px-6 py-3">Document Title</th>
              <th className="px-6 py-3">Format</th>
              <th className="px-6 py-3">Word Count</th>
              <th className="px-6 py-3">Chat Sessions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {metrics.top_documents.map((doc) => (
              <tr key={doc.id} className="hover:bg-slate-800/40">
                <td className="px-6 py-3.5 font-medium text-slate-200">{doc.title}</td>
                <td className="px-6 py-3.5 uppercase text-xs text-slate-400">{doc.file_type}</td>
                <td className="px-6 py-3.5 text-slate-300">{doc.word_count} words</td>
                <td className="px-6 py-3.5 text-indigo-400 font-medium">{doc.chat_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}