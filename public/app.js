const state = { mode: "chat", busy: false, messages: [], conversations: JSON.parse(localStorage.getItem("canvas-history") || "[]") };
const $ = (selector) => document.querySelector(selector);
const promptInput = $("#prompt");
const messagesEl = $("#messages");
const welcomeEl = $("#welcome");

function saveHistory() {
  localStorage.setItem("canvas-history", JSON.stringify(state.conversations.slice(0, 8)));
  renderHistory();
}

function renderHistory() {
  const history = $("#history");
  history.innerHTML = state.conversations.length ? "" : '<div class="history-empty">Your conversations appear here</div>';
  state.conversations.forEach((conversation, index) => {
    const button = document.createElement("button");
    button.className = "history-item";
    button.textContent = conversation.title;
    button.onclick = () => loadConversation(index);
    history.appendChild(button);
  });
}

function setMode(mode) {
  state.mode = mode;
  $("#chatButton").classList.toggle("active", mode === "chat");
  $("#imageButton").classList.toggle("active", mode === "image");
  promptInput.placeholder = mode === "image" ? "Describe an image to create..." : "Message Canvas...";
  promptInput.focus();
}

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" })[char]);
}

function textMarkup(value) {
  return escapeHtml(value).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g,"<br>")}</p>`).join("");
}

function renderMessage(message) {
  const row = document.createElement("div");
  row.className = `message ${message.role}`;
  if (message.role === "assistant") row.innerHTML = '<div class="assistant-avatar">C</div>';
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = textMarkup(message.content || "");
  if (message.image) {
    const image = document.createElement("img");
    image.className = "generated-image";
    image.src = message.image;
    image.alt = message.content || "Generated image";
    bubble.appendChild(image);
    const actions = document.createElement("div");
    actions.className = "image-actions";
    actions.innerHTML = `<a href="${message.image}" download="canvas-ai-image.png">↓ Download</a>`;
    bubble.appendChild(actions);
  }
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  showMessages();
}

function showMessages() {
  welcomeEl.style.display = "none";
  messagesEl.style.display = "flex";
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
}

function showLoading(mode) {
  const row = document.createElement("div");
  row.id = "loading";
  row.className = "message assistant";
  row.innerHTML = `<div class="assistant-avatar">C</div><div class="bubble"><small>${mode === "image" ? "Creating your image" : "Thinking"}</small><div class="loading-dots"><i></i><i></i><i></i></div></div>`;
  messagesEl.appendChild(row);
  showMessages();
}

function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2400);
}

async function submit(mode = state.mode) {
  const content = promptInput.value.trim();
  if (!content || state.busy) return;
  state.busy = true; $("#sendButton").disabled = true; promptInput.value = ""; resizeInput();
  const userMessage = { role: "user", content, kind: mode };
  state.messages.push(userMessage); renderMessage(userMessage); showLoading(mode);
  try {
    let response;
    if (mode === "image") {
      response = await fetch("/api/image", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ prompt:content }) });
    } else {
      const chatMessages = state.messages.filter((m) => !m.image).map(({ role, content }) => ({ role, content }));
      response = await fetch("/api/chat", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ messages:chatMessages }) });
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    $("#loading")?.remove();
    const assistant = mode === "image"
      ? { role:"assistant", content:"Here’s the image I created for you.", image:data.image }
      : { role:"assistant", content:data.text };
    state.messages.push(assistant); renderMessage(assistant); persistConversation(content);
  } catch (error) {
    $("#loading")?.remove();
    renderMessage({ role:"assistant", content:`I couldn’t complete that request. ${error.message}` });
  } finally { state.busy = false; $("#sendButton").disabled = false; promptInput.focus(); }
}

function persistConversation(firstPrompt) {
  const existing = state.conversations.findIndex((c) => c.id === state.activeId);
  const conversation = { id:state.activeId || Date.now(), title:firstPrompt.slice(0,38), messages:state.messages };
  state.activeId = conversation.id;
  if (existing >= 0) state.conversations[existing] = conversation;
  else state.conversations.unshift(conversation);
  saveHistory();
}

function loadConversation(index) {
  const conversation = state.conversations[index];
  state.activeId = conversation.id; state.messages = conversation.messages || [];
  messagesEl.innerHTML = ""; state.messages.forEach(renderMessage); $("#sidebar").classList.remove("open");
}

function newConversation() {
  state.activeId = null; state.messages = []; messagesEl.innerHTML = ""; messagesEl.style.display = "none"; welcomeEl.style.display = "block"; promptInput.focus(); $("#sidebar").classList.remove("open");
}

function resizeInput() { promptInput.style.height = "auto"; promptInput.style.height = `${Math.min(promptInput.scrollHeight,150)}px`; }
$("#chatButton").onclick = () => setMode("chat");
$("#imageButton").onclick = () => setMode("image");
$("#sendButton").onclick = () => submit();
$("#newChat").onclick = newConversation;
$("#openSidebar").onclick = () => $("#sidebar").classList.add("open");
$("#closeSidebar").onclick = () => $("#sidebar").classList.remove("open");
$("#shareButton").onclick = async () => { await navigator.clipboard?.writeText(location.href); toast("Link copied"); };
promptInput.addEventListener("input", resizeInput);
promptInput.addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); } });
document.querySelectorAll("[data-prompt]").forEach((button) => button.onclick = () => { promptInput.value = button.dataset.prompt; if (button.textContent.includes("image")) setMode("image"); else setMode("chat"); resizeInput(); });
renderHistory();
