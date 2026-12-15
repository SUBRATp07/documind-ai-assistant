import { useEffect, useState, useRef } from "react";
import {
  Plus,
  Send,
  FileText,
  Upload,
  Trash2,
  Bot,
  X,
  Sparkles,
  Copy,
  Check,
  Paperclip,
  BookOpen,
  ListChecks,
  MessageCircle,
  PanelRightClose,
  PanelRightOpen,
  FolderOpen,
  Image as ImageIcon,
  Globe,
  Wand2,
  Download,
  Mic,
  MicOff,
  Volume2,
  Square,
  Brain,
  FileDown,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import api from "../api/axios";

const FEATURE_CARDS = [
  {
    title: "Executive Summary",
    desc: "Condense your attached document into clear bullet takeaways",
    prompt: "Provide an executive summary of this document with key takeaways.",
    icon: BookOpen,
    color: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
  {
    title: "Generate AI Visual",
    desc: "Create custom illustrations or edit uploaded photos with Subrat AI",
    prompt: "Generate an image of a futuristic dark obsidian AI studio with glowing purple neural nodes",
    icon: Wand2,
    color: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
  },
  {
    title: "Browse Web Images",
    desc: "Find real-world reference photos directly inside the unified chat",
    prompt: "Show me a real photo of modern minimalist workspace setup",
    icon: Globe,
    color: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  {
    title: "Action Items & Next Steps",
    desc: "Identify tasks, deliverables, and responsibilities from your file",
    prompt: "List all action items, deliverables, or next steps mentioned in this document.",
    icon: ListChecks,
    color: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
];

const QUICK_CHIPS = [
  { label: "Summarize PDF", text: "Summarize the attached document in bullet points." },
  { label: "Quiz Me", text: "Create 5 practice questions based on my notes." },
  { label: "Generate Image", text: "Create an image of " },
  { label: "Find Web Photo", text: "Show me a real photo of " },
];

export default function Workspace() {
  const [documents, setDocuments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [memories, setMemories] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [question, setQuestion] = useState("");
  const [attachedImage, setAttachedImage] = useState("");
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [speakingId, setSpeakingId] = useState(null);
  const [listening, setListening] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);

  // Upload modal state
  const [showUpload, setShowUpload] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadText, setUploadText] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Memory modal state
  const [showMemoryModal, setShowMemoryModal] = useState(false);
  const [newMemoryFact, setNewMemoryFact] = useState("");

  const messagesEndRef = useRef(null);
  const imageInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const username = localStorage.getItem("username") || "there";

  const loadMemories = async () => {
    try {
      const memRes = await api.get("/memories/");
      setMemories(memRes.data);
    } catch {
      // Ignore if migration hasn't run yet
    }
  };

  const loadInitialData = async () => {
    const [docsRes, sessRes] = await Promise.all([
      api.get("/documents/"),
      api.get("/sessions/"),
    ]);
    setDocuments(docsRes.data);
    setSessions(sessRes.data);
    loadMemories();
    if (sessRes.data.length > 0 && !activeSession) {
      selectSession(sessRes.data[0].id);
    }
  };

  useEffect(() => {
    loadInitialData();
    return () => {
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const selectSession = async (sessionId) => {
    const res = await api.get(`/sessions/${sessionId}/`);
    setActiveSession(res.data);
    setMessages(res.data.messages || []);
    setSelectedDocId(res.data.document || "");
    setMobileSourcesOpen(false);
  };

  const handleNewChat = async (docIdOverride = null) => {
    const targetDocId = docIdOverride !== null ? docIdOverride : selectedDocId;
    const payload = targetDocId ? { document: targetDocId } : {};
    const res = await api.post("/sessions/", payload);
    setSessions([res.data, ...sessions]);
    setActiveSession(res.data);
    setMessages([]);
    if (docIdOverride !== null) setSelectedDocId(docIdOverride);
    setMobileSourcesOpen(false);
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setAttachedImage(reader.result);
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join("");
      setQuestion(transcript);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  };

  const toggleSpeak = (id, text) => {
    if (!window.speechSynthesis) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[#*_`>]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const exportChatMarkdown = () => {
    if (!messages.length) return;
    const title = activeSession?.title || "Subrat AI Conversation";
    const lines = [`# ${title}\n`];
    messages.forEach((m) => {
      const speaker = m.role === "user" ? `**${username}**` : "**Subrat AI**";
      lines.push(`### ${speaker}\n${m.content}\n`);
    });
    const blob = new Blob([lines.join("\n---\n\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "chat"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitQuestion = async (textToAsk) => {
    if ((!textToAsk.trim() && !attachedImage) || sending) return;

    let currentSession = activeSession;
    if (!currentSession) {
      const payload = selectedDocId ? { document: selectedDocId } : {};
      const created = await api.post("/sessions/", payload);
      currentSession = created.data;
      setActiveSession(currentSession);
      setSessions([currentSession, ...sessions]);
    }

    const outgoingImage = attachedImage;
    setQuestion("");
    setAttachedImage("");
    setSending(true);

    const tempUserId = Date.now();
    const tempBotId = Date.now() + 1;

    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: "user",
        content: textToAsk || "Analyze this uploaded image",
        image_url: outgoingImage || null,
        image_source: outgoingImage ? "upload" : "",
      },
    ]);

    try {
      const baseURL = (api.defaults.baseURL || "").replace(/\/$/, "");
      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("access") ||
        localStorage.getItem("token") ||
        "";

      const response = await fetch(`${baseURL}/sessions/${currentSession.id}/ask/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question: textToAsk,
          user_image: outgoingImage,
          stream: true,
        }),
      });

      const contentType = response.headers.get("content-type") || "";

      // Streaming NDJSON text path
      if (response.ok && contentType.includes("application/x-ndjson") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedText = "";

        setMessages((prev) => [
          ...prev,
          { id: tempBotId, role: "assistant", content: "" },
        ]);

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.trim()) continue;
            const evt = JSON.parse(line);
            if (evt.type === "user") {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempUserId ? evt.message : m))
              );
            } else if (evt.type === "chunk") {
              streamedText += evt.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempBotId ? { ...m, content: streamedText } : m
                )
              );
            } else if (evt.type === "done") {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempBotId ? evt.message : m))
              );
            } else if (evt.type === "error") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempBotId
                    ? { ...m, content: `⚠️ **Error:** ${evt.error}` }
                    : m
                )
              );
            }
          }
        }
      } else {
        // Standard JSON response (images, web search, or errors)
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || "Failed to process request.");
        }
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempUserId),
          data.user_message,
          data.assistant_message,
        ]);
      }

      const sessRes = await api.get("/sessions/");
      setSessions(sessRes.data);
      loadMemories();
    } catch (err) {
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempBotId),
        {
          id: Date.now() + 2,
          role: "assistant",
          content: `⚠️ **Error:** ${err.message || "Failed to process request."}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleAsk = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  const handleAddMemory = async (e) => {
    e.preventDefault();
    if (!newMemoryFact.trim()) return;
    const res = await api.post("/memories/", { fact: newMemoryFact.trim() });
    setMemories([res.data, ...memories]);
    setNewMemoryFact("");
  };

  const handleDeleteMemory = async (id) => {
    await api.delete(`/memories/${id}/`);
    setMemories(memories.filter((m) => m.id !== id));
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploading(true);
    try {
      const formData = new FormData();
      if (uploadTitle) formData.append("title", uploadTitle);
      if (uploadFile) {
        formData.append("file", uploadFile);
      } else {
        formData.append("text", uploadText);
      }

      const res = await api.post("/documents/", formData);
      setDocuments([res.data, ...documents]);
      setSelectedDocId(res.data.id);

      const newSess = await api.post("/sessions/", { document: res.data.id });
      setSessions([newSess.data, ...sessions]);
      setActiveSession(newSess.data);
      setMessages([]);

      setShowUpload(false);
      setMobileSourcesOpen(false);
      setUploadTitle("");
      setUploadText("");
      setUploadFile(null);
    } catch (err) {
      alert(err.response?.data?.error || "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteSession = async (e, id) => {
    e.stopPropagation();
    await api.delete(`/sessions/${id}/`);
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSession?.id === id) {
      setActiveSession(null);
      setMessages([]);
    }
  };

  const handleDeleteDoc = async (e, id) => {
    e.stopPropagation();
    await api.delete(`/documents/${id}/`);
    setDocuments(documents.filter((d) => d.id !== id));
    if (selectedDocId === id) setSelectedDocId("");
  };

  const copyMessage = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const selectedDocObj = documents.find((d) => d.id === selectedDocId);

  return (
    <div className="flex h-full overflow-hidden bg-[#07060B] relative">
      <div className="pointer-events-none absolute top-1/4 left-1/3 w-[28rem] h-[28rem] rounded-full bg-purple-700/10 blur-3xl" />

      {mobileSourcesOpen && (
        <div
          onClick={() => setMobileSourcesOpen(false)}
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Center Conversational Area */}
      <section className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top Header Bar */}
        <header className="h-14 md:h-16 bg-[#0B0A10]/85 backdrop-blur-md border-b border-white/10 px-3.5 md:px-6 flex items-center justify-between gap-2 shrink-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-sm font-bold text-white truncate">
              {activeSession?.title || "New AI Conversation"}
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30 shrink-0">
              <Sparkles className="w-3 h-3 text-fuchsia-400" />
              Subrat Studio
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMemoryModal(true)}
              title="Manage Saved Memories"
              className="px-2.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-purple-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Brain className="w-3.5 h-3.5 text-fuchsia-400" />
              <span className="hidden sm:inline">Memory</span>
              {memories.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-purple-600/40 text-[10px]">
                  {memories.length}
                </span>
              )}
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={exportChatMarkdown}
                title="Export conversation as Markdown"
                className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 transition cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNewChat()}
              className="px-3 md:px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-purple-600/30 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSourcesOpen(true)}
              className="md:hidden px-2.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              aria-label="Open Knowledge Sources"
            >
              <FolderOpen className="w-4 h-4 text-purple-400" />
              <span>Sources</span>
            </button>

            <button
              type="button"
              onClick={() => setRightPanelOpen(!rightPanelOpen)}
              title="Toggle Knowledge & History Panel"
              className="hidden md:inline-flex p-2 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 transition cursor-pointer"
            >
              {rightPanelOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Chat Feed */}
        <div className="flex-1 overflow-y-auto px-3.5 md:px-10 py-5 md:py-6">
          {messages.length === 0 ? (
            <div className="min-h-full flex flex-col items-center justify-center max-w-2xl mx-auto text-center py-4">
              <div className="w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shadow-purple-600/30 mb-4 md:mb-5">
                <Sparkles className="w-6 h-6 md:w-7 md:h-7" />
              </div>
              <h2 className="text-xl md:text-2xl font-bold text-white tracking-tight mb-2">
                Hello, {username}! How can I assist you?
              </h2>
              <p className="text-xs md:text-sm text-slate-400 max-w-md mb-6 md:mb-8">
                {selectedDocObj
                  ? `Connected to "${selectedDocObj.title}". Ask anything, attach photos to edit, or generate visuals in one unified chat.`
                  : "One unified workspace—ask questions, query documents, generate or edit images, and search web photos naturally."}
              </p>

              {/* 2x2 Feature Prompt Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-3.5 w-full text-left">
                {FEATURE_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => submitQuestion(card.prompt)}
                      className="p-3.5 md:p-4 rounded-2xl bg-[#13111C] hover:bg-[#191625] border border-white/10 hover:border-purple-500/40 shadow-md transition cursor-pointer group flex items-start gap-3.5"
                    >
                      <div className={`p-2.5 rounded-xl border shrink-0 ${card.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white group-hover:text-purple-300 transition">
                          {card.title}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          {card.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5 md:space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 md:gap-3.5 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role !== "user" && (
                    <div className="w-7 h-7 md:w-8 md:h-8 rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] md:max-w-[82%] rounded-2xl px-4 md:px-5 py-3 md:py-3.5 text-sm leading-relaxed break-words ${
                      msg.role === "user"
                        ? "bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-md shadow-purple-700/25 rounded-br-sm"
                        : "bg-[#13111C] border border-white/10 text-slate-200 shadow-md prose prose-invert prose-sm max-w-none rounded-bl-sm"
                    }`}
                  >
                    {msg.image_url && (
                      <div className="mb-2.5 relative group rounded-xl overflow-hidden border border-white/15 bg-black/50">
                        <img
                          src={msg.image_url}
                          alt={msg.content || "Workspace visual"}
                          onLoad={() =>
                            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
                          }
                          className="w-full max-h-96 object-contain mx-auto"
                        />
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-semibold uppercase tracking-wider text-purple-200 backdrop-blur-md">
                          {msg.image_source === "subrat" || msg.image_source === "gemini"
                            ? "Created by Subrat"
                            : msg.image_source === "web"
                            ? "Web Image"
                            : "Uploaded"}
                        </div>
                        <a
                          href={msg.image_url}
                          download={`subrat-ai-${msg.id}.png`}
                          target="_blank"
                          rel="noreferrer"
                          className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-black/75 hover:bg-purple-600 text-white text-[11px] font-semibold flex items-center gap-1 backdrop-blur-md opacity-0 group-hover:opacity-100 transition no-underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </a>
                      </div>
                    )}

                    {msg.role === "user" ? (
                      msg.content
                    ) : (
                      <>
                        <ReactMarkdown>{msg.content || "..."}</ReactMarkdown>
                        <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                          <div className="flex gap-3">
                            {msg.prompt_tokens > 0 && (
                              <span>Prompt: {msg.prompt_tokens} tok</span>
                            )}
                            {msg.completion_tokens > 0 && (
                              <span>Response: {msg.completion_tokens} tok</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSpeak(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-purple-300 font-medium transition cursor-pointer"
                            >
                              {speakingId === msg.id ? (
                                <>
                                  <Square className="w-3 h-3 text-fuchsia-400" />
                                  <span className="text-fuchsia-400">Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => copyMessage(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-purple-300 font-medium transition cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex gap-3 items-center">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="bg-[#13111C] border border-white/10 rounded-2xl px-4 py-3 shadow-xs flex items-center gap-2 text-xs text-slate-300">
                    <span className="w-2 h-2 rounded-full bg-purple-400 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 rounded-full bg-purple-400 animate-bounce" />
                    <span className="ml-1">Subrat is working on it...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Unified Single-Mode Prompt Composer */}
        <div className="px-3.5 md:px-10 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 bg-gradient-to-t from-[#07060B] via-[#07060B] to-transparent">
          <form onSubmit={handleAsk} className="max-w-3xl mx-auto">
            {/* Quick Prompt Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setQuestion(chip.text)}
                  className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-purple-500/20 border border-white/10 hover:border-purple-500/40 text-[11px] text-slate-300 hover:text-purple-200 whitespace-nowrap transition cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="bg-[#13111C] border border-white/15 focus-within:border-purple-400 focus-within:ring-4 focus-within:ring-purple-500/15 rounded-2xl p-2 md:p-2.5 shadow-2xl shadow-black/50 transition">
              {/* Top Context & Attachment Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 md:px-2 pb-2 mb-1.5 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="bg-purple-500/15 text-purple-200 font-semibold text-xs md:text-[11px] rounded-lg px-2.5 py-1 border border-purple-500/30 focus:outline-none cursor-pointer truncate max-w-[180px] sm:max-w-[240px]"
                  >
                    <option value="" className="bg-[#13111C] text-white">
                      General AI + Memory
                    </option>
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id} className="bg-[#13111C] text-white">
                        {doc.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    title="Attach an image to analyze or edit"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-fuchsia-300 transition cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Image</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowUpload(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-purple-300 transition cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>PDF / Note</span>
                  </button>
                </div>
              </div>

              {/* Attached Image Preview Strip */}
              {attachedImage && (
                <div className="px-2 pb-2 flex items-center gap-2">
                  <div className="relative inline-block">
                    <img
                      src={attachedImage}
                      alt="Attached preview"
                      className="h-16 w-16 object-cover rounded-xl border border-purple-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setAttachedImage("")}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Image ready — ask a question or describe an edit
                  </span>
                </div>
              )}

              {/* Unified Input Row */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title={listening ? "Stop voice input" : "Speak your prompt"}
                  className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                    listening
                      ? "bg-rose-600/20 border-rose-500 text-rose-400 animate-pulse"
                      : "bg-white/[0.04] hover:bg-white/10 border-white/10 text-slate-300"
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    selectedDocObj
                      ? `Ask about ${selectedDocObj.title}, attach a photo, or describe an image...`
                      : "Ask Subrat anything, attach a photo to edit, or describe an image to create..."
                  }
                  className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-base md:text-sm text-white placeholder-slate-500 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={sending || (!question.trim() && !attachedImage)}
                  className="px-3.5 md:px-4 py-2 bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-40 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-purple-600/30 transition cursor-pointer shrink-0"
                >
                  <span className="hidden sm:inline">Send</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Right Knowledge Sources & Chat History Panel */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 w-80 max-w-[85vw] bg-[#0B0A10] border-l border-white/10 flex flex-col shrink-0 transition-transform duration-200 md:static md:translate-x-0 ${
          mobileSourcesOpen ? "translate-x-0 shadow-2xl shadow-black" : "translate-x-full"
        } ${!rightPanelOpen ? "md:hidden" : ""}`}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-white">Knowledge Sources</h3>
            <p className="text-[11px] text-slate-400">{documents.length} indexed files</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="px-2.5 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Add
            </button>
            <button
              type="button"
              onClick={() => setMobileSourcesOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white md:hidden cursor-pointer"
              aria-label="Close Knowledge Sources"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          <div className="space-y-1.5">
            {documents.map((doc) => {
              const isSelected = selectedDocId === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => handleNewChat(doc.id)}
                  title="Click to chat with this document"
                  className={`group flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                    isSelected
                      ? "bg-purple-600/20 border-purple-500/40 text-purple-100"
                      : "bg-white/[0.03] hover:bg-white/[0.06] border-white/10 text-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected
                          ? "bg-purple-600 text-white"
                          : "bg-white/[0.06] text-purple-400 border border-white/10"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <div className="truncate">
                      <div className="font-semibold truncate">{doc.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {doc.word_count} words · {doc.file_type.toUpperCase()}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteDoc(e, doc.id)}
                    className="md:opacity-0 md:group-hover:opacity-100 text-slate-400 hover:text-rose-400 p-1 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div>
            <div className="px-1.5 mb-2 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Recent Chats ({sessions.length})
              </span>
            </div>
            <div className="space-y-1">
              {sessions.map((sess) => {
                const isActive = activeSession?.id === sess.id;
                return (
                  <div
                    key={sess.id}
                    onClick={() => selectSession(sess.id)}
                    className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-xs cursor-pointer transition ${
                      isActive
                        ? "bg-purple-600/20 text-white border border-purple-500/35 shadow-xs"
                        : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate pr-2">
                      <MessageCircle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? "text-fuchsia-400" : "text-slate-500"
                        }`}
                      />
                      <div className="truncate">
                        <div className="font-semibold truncate">{sess.title}</div>
                        <div className="text-[10px] truncate text-slate-500">
                          {sess.document_title}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, sess.id)}
                      className="md:opacity-0 md:group-hover:opacity-100 text-slate-400 hover:text-rose-400 p-1 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Persistent Memory Manager Modal */}
      {showMemoryModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#13111C] border border-purple-500/30 rounded-3xl w-full max-w-lg p-5 md:p-6 shadow-2xl shadow-black max-h-[85dvh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Brain className="w-5 h-5 text-fuchsia-400" />
                <div>
                  <h3 className="text-base font-bold text-white">Subrat AI Memory</h3>
                  <p className="text-xs text-slate-400">
                    Facts remembered across all conversations.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMemoryModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddMemory} className="flex gap-2 mb-4">
              <input
                type="text"
                value={newMemoryFact}
                onChange={(e) => setNewMemoryFact(e.target.value)}
                placeholder="Add a fact (e.g., Soumika is my close friend)..."
                className="flex-1 bg-white/[0.05] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-400"
              />
              <button
                type="submit"
                disabled={!newMemoryFact.trim()}
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </form>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {memories.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No saved memories yet. Tell Subrat AI about yourself or add one above.
                </p>
              ) : (
                memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-200"
                  >
                    <span>{mem.fact}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteMemory(mem.id)}
                      className="text-slate-400 hover:text-rose-400 p-1 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Document Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#13111C] border border-purple-500/30 rounded-3xl w-full max-w-lg p-5 md:p-6 shadow-2xl shadow-black max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-base font-bold text-white">Upload Knowledge Source</h3>
                <p className="text-xs text-slate-400">
                  Add a PDF, TXT, or Markdown file to query with Subrat AI.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Document Title (optional)
                </label>
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g., Product Roadmap 2026"
                  className="w-full bg-white/[0.05] border border-white/15 rounded-xl px-3.5 py-2.5 text-base md:text-sm text-white placeholder-slate-500 focus:bg-white/[0.08] focus:outline-none focus:border-purple-400"
                />
              </div>

              <label className="flex flex-col items-center justify-center border-2 border-dashed border-purple-500/35 hover:border-purple-400 rounded-2xl p-5 md:p-6 cursor-pointer bg-purple-500/10 transition">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center mb-2">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-white text-center">
                  {uploadFile ? uploadFile.name : "Click to choose a PDF, TXT, or MD file"}
                </span>
                <span className="text-[11px] text-slate-400 mt-1">
                  Text-based PDFs up to 10MB
                </span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  onChange={(e) => setUploadFile(e.target.files[0])}
                  className="hidden"
                />
              </label>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-white/10" />
                <span className="flex-shrink mx-3 text-[10px] font-semibold text-slate-500 uppercase">
                  or paste raw text
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <textarea
                rows="4"
                value={uploadText}
                onChange={(e) => setUploadText(e.target.value)}
                placeholder="Paste meeting notes, articles, or documentation..."
                className="w-full bg-white/[0.05] border border-white/15 rounded-xl p-3.5 text-base md:text-sm text-white placeholder-slate-500 focus:bg-white/[0.08] focus:outline-none focus:border-purple-400"
              />

              <button
                type="submit"
                disabled={uploading || (!uploadFile && !uploadText.trim())}
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-40 text-white rounded-xl text-xs font-semibold shadow-md shadow-purple-700/30 cursor-pointer transition"
              >
                {uploading ? "Extracting & Indexing..." : "Index Document & Start Chat"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}