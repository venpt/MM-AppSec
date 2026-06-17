let ws = null;
let isOpen = false;
const CHAT_STORAGE_KEY = "mengsk_widget_messages";

function saveMessages() {
  const container = document.getElementById("widget-chat-messages");
  const messages = [];
  container.querySelectorAll(".chat").forEach(chat => {
    const isUser = chat.classList.contains("chat-end");
    const text = chat.querySelector(".chat-bubble").innerHTML;
    messages.push({ isUser, text });
  });
  localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
}

function loadMessages() {
  const container = document.getElementById("widget-chat-messages");
  container.innerHTML = "";
  const saved = localStorage.getItem(CHAT_STORAGE_KEY);
  if (saved) {
    JSON.parse(saved).forEach(msg => {
      if (msg.isUser) addUserMessage(msg.text, false);
      else addBotMessage(msg.text, false);
    });
  }
}

function toggleChatWidget() {
  const widget = document.getElementById("chat-widget");
  const bubble = document.getElementById("chat-bubble");

  isOpen = !isOpen;

  if (isOpen) {
    widget.classList.remove("hidden");
    bubble.classList.add("hidden");
    loadMessages();
    connectChat();
  } else {
    widget.classList.add("hidden");
    bubble.classList.remove("hidden");
  }
}

function connectChat() {
  if (ws && ws.readyState === WebSocket.OPEN) {
    return;
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${window.location.host}/chat`);

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === "bot") {
      addBotMessage(data.content);
    }
  };

  ws.onerror = () => {
    addBotMessage("Connection error. Please try again.");
  };

  ws.onclose = () => {
    ws = null;
  };
}

window.addEventListener("message", function (event) {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "bot:external") {
    addBotMessage(data.content);
  }
});

function widgetSendMessage() {
  const input = document.getElementById("widget-chat-input");
  const message = input.value.trim();

  if (!message) return;

  if (!ws || ws.readyState !== WebSocket.OPEN) {
    connectChat();
    setTimeout(() => widgetSendMessage(), 500);
    return;
  }

  addUserMessage(message);
  input.value = "";

  ws.send(JSON.stringify({
    type: "chat",
    content: message
  }));
}

function addUserMessage(text, save = true) {
  const container = document.getElementById("widget-chat-messages");
  const div = document.createElement("div");
  div.className = "chat chat-end";

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble chat-bubble-neutral text-sm";
  bubble.textContent = text;

  div.appendChild(bubble);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  if (save) saveMessages();
}

function addBotMessage(text, save = true) {
  const container = document.getElementById("widget-chat-messages");
  const div = document.createElement("div");
  div.className = "chat chat-start";

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble chat-bubble-primary text-sm";
  bubble.style.whiteSpace = "pre-line";
  bubble.innerHTML = text;

  div.appendChild(bubble);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  if (save) saveMessages();
}
