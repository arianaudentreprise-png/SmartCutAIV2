/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Upload, 
  Zap, 
  Trash2, 
  CheckCircle, 
  AlertCircle, 
  Scissors, 
  Type, 
  Smartphone, 
  Play, 
  RotateCcw,
  Download,
  Loader2,
  Video
} from "lucide-react";
import { GoogleGenAI } from "@google/genai";

// UI Utilities
function cn(...classes: string[]) {
  return classes.filter(Boolean).join(" ");
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("idle"); // idle, uploading, processing, completed, error
  const [progress, setProgress] = useState(0);
  const [resultVideoUrl, setResultVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Subtitle Settings
  const [subtitleSettings, setSubtitleSettings] = useState({
    fontSize: 48,
    fontColor: "white",
    backgroundColor: "black",
    position: "bottom",
  });
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Poll status when processing
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (jobId && (status === "processing" || status === "uploading" || status === "analyzing")) {
      interval = setInterval(async () => {
        try {
          const res = await fetch(`/api/status/${jobId}`);
          const text = await res.text();
          
          if (text === "Rate exceeded.") {
            console.warn("Rate limited, skipping update...");
            return;
          }

          if (!res.ok) {
            console.error(`API Error ${res.status}:`, text.slice(0, 200));
            // If job not found, might be server restart
            if (res.status === 404) {
              setStatus("error");
              setError("Session expired or job not found. Please try uploading again.");
            }
            return;
          }

          try {
            const data = JSON.parse(text);
            setStatus(data.status);
            setProgress(data.progress || 0);
            if (data.status === "completed") {
              setResultVideoUrl(`/processed/${jobId}_processed.mp4`);
              clearInterval(interval);
            }
            if (data.status === "error") {
              setError(data.error || "An unknown error occurred during processing.");
              clearInterval(interval);
            }
          } catch (jsonErr) {
            console.error("Failed to parse status JSON. Response was:", text.slice(0, 100));
          }
        } catch (err) {
          console.error("Status check failed:", err);
        }
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [jobId, status]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setStatus("uploading");
    setProgress(10);
    setError(null);

    const formData = new FormData();
    formData.append("video", file);
    formData.append("subtitleSettings", JSON.stringify(subtitleSettings));

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const text = await res.text();

      if (!res.ok) {
        throw new Error(text.includes("<!doctype") ? "Server error (HTML returned)" : text || "Upload failed");
      }

      try {
        const data = JSON.parse(text);
        setJobId(data.jobId);
        setStatus("processing");
      } catch (jsonErr) {
        console.error("Upload response parse fail:", text.slice(0, 100));
        throw new Error("Invalid response from server");
      }
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const reset = () => {
    setFile(null);
    setJobId(null);
    setStatus("idle");
    setProgress(0);
    setResultVideoUrl(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#fcfcf9] text-[#1a1a1a] font-sans selection:bg-orange-100">
      {/* Header */}
      <nav className="border-b border-[#1a1a1a]/10 px-8 py-6 flex justify-between items-center bg-white/50 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-orange-600 rounded-xl flex items-center justify-center text-white">
            <Scissors size={22} strokeWidth={2.5} />
          </div>
          <span className="font-bold text-xl tracking-tight">SmartCut<span className="text-orange-600">AI</span></span>
        </div>
        <div className="flex items-center gap-6 text-sm font-medium">
          <a href="#" className="hover:text-orange-600 transition-colors">How it works</a>
          <a href="#" className="hover:text-orange-600 transition-colors">Pricing</a>
          <button className="bg-[#1a1a1a] text-white px-5 py-2.5 rounded-full hover:bg-orange-600 transition-all font-semibold active:scale-95">
            Get Started
          </button>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-8 py-16">
        <AnimatePresence mode="wait">
          {status === "idle" && (
            <motion.div 
              key="landing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid lg:grid-cols-12 gap-16 items-center"
            >
              <div className="lg:col-span-7 space-y-8">
                <div className="inline-flex items-center gap-2 bg-orange-100 text-orange-700 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest">
                  <Zap size={14} /> New: Auto-Subtitles Beta
                </div>
                <h1 className="text-7xl font-semibold leading-[0.9] tracking-tighter">
                  From Raw Video to <span className="text-orange-600 italic">Viral Hits</span> in Seconds.
                </h1>
                <p className="text-xl text-[#1a1a1a]/60 leading-relaxed max-w-xl">
                  Stop wasting hours on manual edits. SmartCut AI automatically removes silences, adds dynamic captions, and formats your video for TikTok, Reels & Shorts.
                </p>
                <div className="flex flex-wrap gap-4 pt-4">
                  <div className="flex items-center gap-2 text-sm text-[#1a1a1a]/70">
                    <CheckCircle size={18} className="text-green-500" />
                    No software to install
                  </div>
                  <div className="flex items-center gap-2 text-sm text-[#1a1a1a]/70">
                    <CheckCircle size={18} className="text-green-500" />
                    AI Silence Removal
                  </div>
                  <div className="flex items-center gap-2 text-sm text-[#1a1a1a]/70">
                    <CheckCircle size={18} className="text-green-500" />
                    9:16 Auto-Framing
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 relative">
                <div className="aspect-[4/5] bg-white border-2 border-[#1a1a1a] rounded-3xl p-4 shadow-[12px_12px_0px_rgba(26,26,26,0.1)] relative z-10 overflow-hidden flex flex-col">
                  <div className="border-b border-[#1a1a1a]/5 pb-4 mb-4 flex justify-between items-center">
                    <span className="text-xs font-bold uppercase tracking-widest opacity-40">Drop Video Here</span>
                    <Video size={16} className="opacity-20" />
                  </div>
                  
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "flex-1 border-2 border-dashed border-[#1a1a1a]/10 rounded-2xl flex flex-col items-center justify-center gap-4 transition-all cursor-pointer group hover:border-orange-500 hover:bg-orange-50/30",
                      file ? "bg-orange-50/50 border-orange-500/50" : ""
                    )}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileChange} 
                      className="hidden" 
                      accept="video/*" 
                    />
                    {file ? (
                      <div className="text-center p-6">
                        <div className="w-16 h-16 bg-white border border-[#1a1a1a]/10 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
                          <CheckCircle className="text-green-500" size={32} />
                        </div>
                        <p className="font-bold text-sm truncate max-w-[200px] mb-1">{file.name}</p>
                        <p className="text-[10px] uppercase tracking-tighter opacity-40">{(file.size / (1024 * 1024)).toFixed(2)} MB • READY</p>
                      </div>
                    ) : (
                      <>
                        <div className="w-16 h-16 bg-white border border-[#1a1a1a]/10 rounded-2xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                          <Upload className="text-orange-600" size={32} />
                        </div>
                        <div className="text-center">
                          <p className="font-bold">Choose a file</p>
                          <p className="text-xs opacity-40">or drag & drop it here</p>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Subtitle Settings UI */}
                  {file && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      className="mt-6 pt-6 border-t border-[#1a1a1a]/5 space-y-4"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold uppercase tracking-widest opacity-40">Subtitle Styling</span>
                        <Type size={14} className="opacity-40" />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-tighter opacity-60">Size</label>
                          <select 
                            value={subtitleSettings.fontSize}
                            onChange={(e) => setSubtitleSettings(prev => ({ ...prev, fontSize: Number(e.target.value) }))}
                            className="w-full bg-[#fcfcf9] border border-[#1a1a1a]/10 rounded-lg px-2 py-1.5 text-xs font-semibold focus:outline-none focus:border-orange-500"
                          >
                            <option value="32">Small</option>
                            <option value="48">Medium</option>
                            <option value="64">Large</option>
                            <option value="80">Extra Large</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-tighter opacity-60">Color</label>
                          <div className="flex gap-2">
                            {["white", "yellow", "orange"].map(color => (
                              <button
                                key={color}
                                onClick={() => setSubtitleSettings(prev => ({ ...prev, fontColor: color }))}
                                className={cn(
                                  "w-6 h-6 rounded-full border border-[#1a1a1a]/10 transition-transform",
                                  subtitleSettings.fontColor === color ? "scale-125 border-orange-500 border-2" : "",
                                  color === "white" ? "bg-white" : color === "yellow" ? "bg-yellow-400" : "bg-orange-500"
                                )}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-tighter opacity-60">Position</label>
                        <div className="grid grid-cols-3 gap-2">
                          {["top", "center", "bottom"].map(pos => (
                            <button
                              key={pos}
                              onClick={() => setSubtitleSettings(prev => ({ ...prev, position: pos }))}
                              className={cn(
                                "py-1.5 rounded-lg border text-[10px] font-bold uppercase tracking-widest transition-colors",
                                subtitleSettings.position === pos 
                                  ? "bg-[#1a1a1a] text-white border-[#1a1a1a]" 
                                  : "bg-white text-[#1a1a1a]/40 border-[#1a1a1a]/10 hover:border-orange-500"
                              )}
                            >
                              {pos}
                            </button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <button 
                    disabled={!file}
                    onClick={handleUpload}
                    className="mt-6 w-full bg-[#1a1a1a] text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-orange-600 transition-colors disabled:opacity-20 disabled:cursor-not-allowed group"
                  >
                    <Zap size={18} className="group-hover:scale-125 transition-transform" />
                    Process Now
                  </button>
                </div>
                
                {/* Decorative Elements */}
                <div className="absolute -top-10 -right-10 w-40 h-40 bg-orange-200 rounded-full blur-[80px] -z-10" />
                <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-orange-100 rounded-full blur-[80px] -z-10" />
              </div>
            </motion.div>
          )}

          {(status === "uploading" || status === "processing" || status === "analyzing") && (
            <motion.div 
              key="processing"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="max-w-2xl mx-auto text-center"
            >
              <div className="mb-12">
                <div className="w-32 h-32 bg-white border-2 border-[#1a1a1a] rounded-3xl mx-auto flex items-center justify-center relative shadow-[8px_8px_0px_rgba(26,26,26,0.1)]">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                  >
                    <Loader2 size={48} className="text-orange-600" />
                  </motion.div>
                </div>
              </div>
              
              <h2 className="text-4xl font-bold mb-4">Magic in progress...</h2>
              <p className="text-lg text-[#1a1a1a]/60 mb-12">
                We're analyzing your audio, detecting silences, and generating your viral cut.
              </p>

              <div className="space-y-6 max-w-md mx-auto">
                <div className="h-4 w-full bg-[#1a1a1a]/5 rounded-full overflow-hidden border border-[#1a1a1a]/10">
                  <motion.div 
                    className="h-full bg-orange-600" 
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ type: "spring", bounce: 0, duration: 1 }}
                  />
                </div>
                <div className="flex justify-between text-xs font-bold uppercase tracking-wider opacity-60 px-1">
                  <span>{status === "uploading" ? "Uploading" : "Processing"}</span>
                  <span>{progress}%</span>
                </div>
              </div>

              <div className="mt-16 grid grid-cols-3 gap-8">
                {[
                  { icon: Scissors, label: "Silences Removed" },
                  { icon: Type, label: "Subtitles Added" },
                  { icon: Smartphone, label: "Vertical Format" }
                ].map((item, i) => (
                  <div key={i} className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center border border-[#1a1a1a]/5 shadow-sm">
                      <item.icon size={20} className={progress > (33 * (i + 1)) ? "text-green-500" : "text-[#1a1a1a]/20"} />
                    </div>
                    <span className={cn("text-[10px] font-bold uppercase tracking-widest", progress > (33 * (i + 1)) ? "opacity-100" : "opacity-30")}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {status === "completed" && (
            <motion.div 
              key="completed"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid lg:grid-cols-2 gap-16 items-start"
            >
              <div className="space-y-8">
                <div>
                  <div className="inline-flex items-center gap-2 bg-green-100 text-green-700 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest mb-4">
                    <CheckCircle size={14} /> Ready to Export
                  </div>
                  <h2 className="text-5xl font-bold tracking-tight">Your video is optimized and polished.</h2>
                </div>

                <div className="bg-white p-8 border-2 border-[#1a1a1a] rounded-3xl space-y-6 shadow-[12px_12px_0px_rgba(26,26,26,0.1)]">
                  <div className="space-y-4">
                    <h3 className="font-bold flex items-center gap-2">
                       <Zap className="text-orange-600" size={20} /> SmartCut Results
                    </h3>
                      <div className="space-y-3">
                      {[
                        "Standard 3.2s of silence removed",
                        "Added dynamic orange captions",
                        "Reformated to 9:16 Ultra HD",
                        "Audio enhanced for clarity"
                      ].map((item, i) => (
                        <div key={i} className="flex items-center gap-3 text-sm">
                          <CheckCircle className="text-green-500 shrink-0" size={16} />
                          <span className="opacity-70">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-orange-600 mb-2">AI Transcription Preview</p>
                    <p className="text-xs italic opacity-60 leading-relaxed">
                      "Hey everyone! Welcome back to my channel. Today we're looking at how SmartCut AI can save you hours of editing..."
                    </p>
                  </div>

                  <div className="pt-6 border-t border-[#1a1a1a]/5 flex gap-4">
                    <a 
                      href={resultVideoUrl || "#"} 
                      download 
                      className="flex-1 bg-orange-600 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-orange-700 transition-colors shadow-lg shadow-orange-600/20"
                    >
                      <Download size={20} /> Download Final
                    </a>
                    <button 
                      onClick={reset}
                      className="w-16 bg-white border border-[#1a1a1a]/10 rounded-2xl flex items-center justify-center hover:bg-gray-50 transition-colors"
                    >
                      <RotateCcw size={20} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative group">
                <div className="aspect-[9/16] max-h-[700px] w-full bg-black border-4 border-[#1a1a1a] rounded-[2.5rem] shadow-[24px_24px_0px_rgba(26,26,26,0.05)] overflow-hidden relative">
                  <video 
                    src={resultVideoUrl || ""} 
                    controls 
                    className="w-full h-full object-cover"
                    autoPlay
                    loop
                  />
                  {!resultVideoUrl && <div className="w-full h-full flex items-center justify-center text-white opacity-20"><Play size={64} /></div>}
                </div>
                {/* iPhone style notch */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-[#1a1a1a] rounded-b-2xl z-20" />
              </div>
            </motion.div>
          )}

          {status === "error" && (
            <motion.div 
              key="error"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-md mx-auto text-center py-20"
            >
              <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mx-auto mb-8 text-red-600">
                <AlertCircle size={40} />
              </div>
              <h2 className="text-3xl font-bold mb-4">Editing failed</h2>
              <p className="text-[#1a1a1a]/60 mb-8">{error}</p>
              <button 
                onClick={reset}
                className="bg-[#1a1a1a] text-white px-8 py-3 rounded-full hover:bg-orange-600 transition-colors font-bold"
              >
                Try Again
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Details */}
      <footer className="mt-20 border-t border-[#1a1a1a]/5 px-8 py-12 bg-white">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between gap-12">
          <div className="space-y-4 max-w-sm">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-orange-600 rounded-lg flex items-center justify-center text-white">
                <Scissors size={18} strokeWidth={2.5} />
              </div>
              <span className="font-bold tracking-tight">SmartCut<span className="text-orange-600">AI</span></span>
            </div>
            <p className="text-sm opacity-40 leading-relaxed">
              We empower creators by automating the tedious parts of video editing, allowing focus on storytelling and strategy.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-12">
            <div className="space-y-4">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-30">Product</p>
              <nav className="flex flex-col gap-2 text-sm font-medium">
                <a href="#" className="hover:text-orange-600">Changelog</a>
                <a href="#" className="hover:text-orange-600">API</a>
                <a href="#" className="hover:text-orange-600">Status</a>
              </nav>
            </div>
            <div className="space-y-4">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-30">Legal</p>
              <nav className="flex flex-col gap-2 text-sm font-medium">
                <a href="#" className="hover:text-orange-600">Privacy</a>
                <a href="#" className="hover:text-orange-600">Terms</a>
              </nav>
            </div>
            <div className="space-y-4">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-30">Social</p>
              <nav className="flex flex-col gap-2 text-sm font-medium">
                <a href="#" className="hover:text-orange-600">Twitter</a>
                <a href="#" className="hover:text-orange-600">LinkedIn</a>
              </nav>
            </div>
          </div>
        </div>
        <div className="max-w-6xl mx-auto mt-12 pt-8 border-t border-[#1a1a1a]/5 flex justify-between items-center text-[10px] uppercase font-bold tracking-widest opacity-20">
          <span>© 2026 SmartCut AI Inc.</span>
          <span>Made in AI Studio</span>
        </div>
      </footer>
    </div>
  );
}
