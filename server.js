const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ENV_FILE = path.join(__dirname, ".env");
if (fs.existsSync(ENV_FILE) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(ENV_FILE);
}

const PORT = Number(process.argv[2] || process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Request is too large.");
  }
  return JSON.parse(body || "{}");
}

function requireAzureChatConfig() {
  if (fs.existsSync(ENV_FILE) && typeof process.loadEnvFile === "function") process.loadEnvFile(ENV_FILE);
  const url = process.env.AZURE_OPENAI_CHAT_URL;
  if (!url || !process.env.AZURE_OPENAI_API_KEY) {
    const error = new Error(
      "Azure OpenAI chat is not configured. Set AZURE_OPENAI_CHAT_URL and AZURE_OPENAI_API_KEY, then restart the server."
    );
    error.status = 503;
    throw error;
  }
  return { url, key: process.env.AZURE_OPENAI_API_KEY };
}

function requireAzureImageConfig() {
  if (fs.existsSync(ENV_FILE) && typeof process.loadEnvFile === "function") process.loadEnvFile(ENV_FILE);
  const url = process.env.AZURE_OPENAI_IMAGE_URL;
  if (!url || !process.env.AZURE_OPENAI_IMAGE_API_KEY) {
    const error = new Error(
      "Azure OpenAI image generation is not configured. Set AZURE_OPENAI_IMAGE_URL and AZURE_OPENAI_IMAGE_API_KEY, then restart the server."
    );
    error.status = 503;
    throw error;
  }
  return { url, key: process.env.AZURE_OPENAI_IMAGE_API_KEY };
}

async function handleChat(req, res) {
  const { messages } = await readJson(req);
  if (!Array.isArray(messages) || !messages.length) {
    return sendJson(res, 400, { error: "Please enter a message." });
  }
  const input = messages.slice(-20).map(({ role, content }) => ({
    role: role === "assistant" ? "assistant" : "user",
    content: String(content || "").slice(0, 12000),
  }));
  const { url, key } = requireAzureChatConfig();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "api-key": key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: [
        { role: "system", content: "You are Canvas, a helpful, warm, concise AI assistant. Use Markdown when it improves clarity." },
        ...input,
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.message || "The Azure OpenAI chat request failed.");
    error.status = response.status;
    throw error;
  }
  const text = data.choices?.[0]?.message?.content;
  sendJson(res, 200, { text: text || "I couldn't produce a text response." });
}

async function handleImage(req, res) {
  const { prompt, size = "1024x1024", quality = "medium" } = await readJson(req);
  if (!prompt || !String(prompt).trim()) {
    return sendJson(res, 400, { error: "Describe the image you want to create." });
  }
  const { url, key } = requireAzureImageConfig();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "api-key": key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: String(prompt).trim().slice(0, 8000),
      size,
      quality,
      output_format: "png",
      n: 1,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.message || "The Azure OpenAI image request failed.");
    error.status = response.status;
    throw error;
  }
  const image = data.data?.[0];
  if (!image) throw new Error("No image was returned.");
  sendJson(res, 200, {
    image: image.b64_json ? `data:image/png;base64,${image.b64_json}` : image.url,
    revisedPrompt: image.revised_prompt || null,
  });
}

function serveStatic(req, res) {
  const urlPath = req.url === "/" ? "/index.html" : req.url.split("?")[0];
  const filePath = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: "Forbidden" });
  fs.readFile(filePath, (error, content) => {
    if (error) return sendJson(res, error.code === "ENOENT" ? 404 : 500, { error: "Not found" });
    res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/health") {
      return sendJson(res, 200, { status: "ok" });
    }
    if (req.method === "POST" && req.url === "/api/chat") return await handleChat(req, res);
    if (req.method === "POST" && req.url === "/api/image") return await handleImage(req, res);
    if (req.method === "GET") return serveStatic(req, res);
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error) {
    console.error(error);
    sendJson(res, error.status || 500, { error: error.message || "Something went wrong." });
  }
});

server.listen(PORT, () => console.log(`Canvas AI is running at http://localhost:${PORT}`));
