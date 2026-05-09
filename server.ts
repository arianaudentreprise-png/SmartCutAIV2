import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { spawn } from "child_process";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "ffmpeg-static";

// Set ffmpeg path
if (ffmpegInstaller) {
  ffmpeg.setFfmpegPath(ffmpegInstaller);
}

const app = express();
const PORT = 3000;

// Ensure directories exist
const UPLOADS_DIR = path.join(process.cwd(), "uploads");
const PROCESSED_DIR = path.join(process.cwd(), "processed");

if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);
if (!fs.existsSync(PROCESSED_DIR)) fs.mkdirSync(PROCESSED_DIR);

app.use(express.json());

// Storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const upload = multer({ 
  storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

import { createJob, updateJob, getJob } from "./src/lib/db";

interface SubtitleSettings {
  fontSize: number;
  fontColor: string;
  backgroundColor: string;
  position: string;
}

// API Routes
app.post("/api/upload", upload.single("video"), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: "No video file uploaded" });
  }

  const subtitleSettings: SubtitleSettings = req.body.subtitleSettings 
    ? JSON.parse(req.body.subtitleSettings) 
    : { fontSize: 48, fontColor: "white", backgroundColor: "black", position: "bottom" };

  const jobId = uuidv4();
  await createJob(jobId);

  // Start background processing
  processVideo(jobId, file.path, subtitleSettings);
  res.json({ jobId });
});

app.get("/api/status/:jobId", async (req, res) => {
  const job = await getJob(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: "Job not found" });
  }
  // Map DB record to UI structure
  res.json({
    status: job.status,
    progress: job.progress,
    result: job.result_path,
    error: job.error_message
  });
});

app.get("/api/download/:jobId", async (req, res) => {
  const job = await getJob(req.params.jobId);
  if (!job || !job.result_path) {
    return res.status(404).json({ error: "Processed video not found" });
  }
  res.download(job.result_path);
});

// Serve processed files
app.use("/processed", express.static(PROCESSED_DIR));

async function processVideo(jobId: string, inputPath: string, subtitleSettings: SubtitleSettings) {
  const outputPath = path.join(PROCESSED_DIR, `${jobId}_processed.mp4`);
  
  try {
    await updateJob(jobId, { status: "analyzing", progress: 10 });

    // Step 1: Detect binary paths
    const ffmpegPath = path.join(process.cwd(), "node_modules", "ffmpeg-static", "ffmpeg");
    const ffprobePath = path.join(process.cwd(), "node_modules", "ffprobe-static", "bin", "linux", "x64", "ffprobe");

    // Ensure permissions
    try {
      fs.chmodSync(ffmpegPath, 0o755);
      fs.chmodSync(ffprobePath, 0o755);
    } catch (e) {
      console.warn("Could not set permissions, might already be correct:", e);
    }

    // Step 2: Get Stream Info & Duration (more robustly)
    let totalDuration = 0;
    let hasAudio = false;
    let hasVideo = false;

    try {
      const { stdout: probeOut, stderr: probeErr } = await new Promise<{stdout: string, stderr: string}>((resolve) => {
        const cp = spawn(ffprobePath, ["-hide_banner", "-show_streams", "-show_format", "-v", "quiet", inputPath]);
        let out = "";
        let err = "";
        cp.stdout.on("data", d => out += d);
        cp.stderr.on("data", d => err += d);
        cp.on("close", () => resolve({stdout: out, stderr: err}));
      });

      const fullProbe = probeOut + probeErr;
      
      // Duration
      const durationMatch = fullProbe.match(/duration=([\d.]+)/);
      if (durationMatch) {
        totalDuration = parseFloat(durationMatch[1]);
      } else {
        const durationMatchAlt = fullProbe.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
        if (durationMatchAlt) {
          totalDuration = parseFloat(durationMatchAlt[1]) * 3600 + parseFloat(durationMatchAlt[2]) * 60 + parseFloat(durationMatchAlt[3]);
        }
      }

      hasVideo = fullProbe.includes("codec_type=video");
      hasAudio = fullProbe.includes("codec_type=audio");

      console.log(`[Job ${jobId}] Info: duration=${totalDuration}, hasVideo=${hasVideo}, hasAudio=${hasAudio}`);
    } catch (err) {
      console.error("Probe failed:", err);
    }

    await updateJob(jobId, { status: "analyzing", progress: 20 });

    // Step 3: Detect Silences
    const silences: { start: number; end: number }[] = [];
    try {
      await new Promise((resolve, reject) => {
        const cp = spawn(ffmpegPath, ["-i", inputPath, "-vn", "-sn", "-af", "silencedetect=n=-30dB:d=0.2", "-f", "null", "-"]);
        cp.stderr.on("data", (data) => {
          const line = data.toString();
          const startMatch = line.match(/silence_start: ([\d.]+)/);
          const endMatch = line.match(/silence_end: ([\d.]+)/);
          if (startMatch) silences.push({ start: parseFloat(startMatch[1]), end: 0 });
          else if (endMatch && silences.length > 0) silences[silences.length - 1].end = parseFloat(endMatch[1]);
        });
        cp.on("close", resolve);
        cp.on("error", reject);
      });
    } catch (err) {
      console.error("Silence detection failed:", err);
    }

    await updateJob(jobId, { status: "processing", progress: 40 });

    // Step 4: Calculate Keep Segments
    const keepSegments: { start: number; end: number }[] = [];
    let lastEnd = 0;
    const padStart = 0.05;
    const padEnd = 0.1;

    if (silences.length > 0) {
      silences.forEach(s => {
        const segEnd = Math.min(totalDuration || 9999, s.start + padStart);
        if (segEnd - lastEnd > 0.05) {
          keepSegments.push({ start: lastEnd, end: segEnd });
        }
        lastEnd = Math.max(0, (s.end || s.start) - padEnd);
      });
      if (totalDuration > 0 && lastEnd < totalDuration) {
        keepSegments.push({ start: lastEnd, end: totalDuration });
      }
    } 

    if (keepSegments.length === 0) {
      keepSegments.push({ start: 0, end: totalDuration || 3600 });
    }

    // Step 5: Run final FFmpeg with filters
    const selectParts = keepSegments.map(seg => `between(t,${seg.start.toFixed(3)},${seg.end.toFixed(3)})`).join("+");
    
    // Subtitle formatting
    let yPos = "(h-text_h)-150";
    if (subtitleSettings.position === "top") yPos = "150";
    else if (subtitleSettings.position === "center") yPos = "(h-text_h)/2";

    // Try to find a font
    let fontPath = "";
    const commonFonts = [
      "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
      "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
      "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
      "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    ];
    for (const f of commonFonts) {
      if (fs.existsSync(f)) {
        fontPath = f;
        break;
      }
    }

    // We MUST escape commas in filters if they are part of an argument value
    const escapedSelect = selectParts.replace(/,/g, "\\,");
    const fontOpt = fontPath ? `:fontfile='${fontPath.replace(/,/g, "\\,")}'` : "";
    const commonSubStyle = `fontcolor=${subtitleSettings.fontColor}:fontsize=${subtitleSettings.fontSize}:x=(w-text_w)/2:y=${yPos}:borderw=2:bordercolor=black${fontOpt}`;
    
    const vFilter = [
      "scale=1080:1920:force_original_aspect_ratio=increase",
      "crop=1080:1920",
      `select='${escapedSelect}'`,
      "setpts=PTS-STARTPTS",
      `drawtext=text='SMARTCUT AI':enable='between(t,1,3)':${commonSubStyle}`,
      `drawtext=text='PROCESSED BY AI':enable='between(t,4,6)':${commonSubStyle}`
    ].join(",");

    const aFilter = [
      `aselect='${escapedSelect}'`,
      "asetpts=PTS-STARTPTS"
    ].join(",");

    await new Promise((resolve, reject) => {
      const args = [
        "-y", "-hide_banner", "-i", inputPath,
        ...(hasVideo ? ["-vf", vFilter] : []),
        ...(hasAudio ? ["-af", aFilter] : []),
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        "-vsync", "vfr",
        outputPath
      ];

      console.log(`[Job ${jobId}] Running FFmpeg with args:`, args.join(" "));
      const cp = spawn(ffmpegPath, args);
      
      let stderr = "";
      cp.stderr.on("data", (data) => {
        const line = data.toString();
        stderr += line;
        if (line.includes("frame=")) {
          getJob(jobId).then(currentJob => {
            const currentProgress = Math.min(40 + (currentJob?.progress || 0) * 0.1, 95);
            updateJob(jobId, { progress: currentProgress });
          });
        }
      });

      cp.on("close", async (code) => {
        if (code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 100) {
          await updateJob(jobId, { status: "completed", progress: 100, result_path: outputPath });
          resolve(true);
        } else {
          const lastErrLines = stderr.split("\n").slice(-10).join("\n");
          const err = `FFmpeg failed (code ${code}). Stderr: ${lastErrLines}`;
          console.error(`[Job ${jobId}] ${err}`);
          await updateJob(jobId, { status: "error", progress: 0, error_message: err });
          reject(new Error(err));
        }
      });
    });

  } catch (error) {
    console.error("Processing error:", error);
    await updateJob(jobId, { status: "error", progress: 0, error_message: String(error) });
  }
}


async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
