const messagesEl = document.getElementById('messages');
const inputEl = document.getElementById('input');
const sendBtn = document.getElementById('sendBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const regenerateBtn = document.getElementById('regenerateBtn');
const newChatBtn = document.getElementById('newChatBtn');

let conversation = [];
let isGenerating = false;
let currentAbort = null;

function saveConversation() {
  try { localStorage.setItem('thunder-convo', JSON.stringify(conversation)); } catch {}
}
function loadConversation() {
  try {
    const raw = localStorage.getItem('thunder-convo');
    if (raw) conversation = JSON.parse(raw);
  } catch {}
}

function createMessageElement(role, text) {
  const tpl = document.getElementById('messageTemplate');
  const node = tpl.content.cloneNode(true);
  const msg = node.querySelector('.message');
  msg.classList.add(role);
  node.querySelector('.bubble-content').textContent = text || '';
  const copyBtn = node.querySelector('.tool-btn.copy');
  copyBtn.addEventListener('click', () => {
    const content = msg.querySelector('.bubble-content').textContent;
    navigator.clipboard.writeText(content).catch(() => {});
    copyBtn.textContent = 'Copied';
    setTimeout(() => (copyBtn.textContent = 'Copy'), 1200);
  });
  return node;
}

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function render() {
  messagesEl.innerHTML = '';
  for (const m of conversation) {
    const node = createMessageElement(m.role, m.content);
    messagesEl.appendChild(node);
  }
  scrollToBottom();
}

async function streamGenerate() {
  if (isGenerating) return;
  const text = inputEl.value.trim();
  if (!text) return;

  conversation.push({ role: 'user', content: text });
  inputEl.value = '';
  render();

  isGenerating = true;
  stopBtn.disabled = false;

  const controller = new AbortController();
  currentAbort = controller;

  const assistant = { role: 'assistant', content: '' };
  conversation.push(assistant);
  const assistantIndex = conversation.length - 1;
  render();

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: conversation }),
      signal: controller.signal,
    });

    if (!res.ok) throw new Error('Request failed');

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      assistant.content += chunk;
      // Update only the last rendered assistant node efficiently
      messagesEl.lastElementChild.querySelector('.bubble-content').textContent = assistant.content;
      scrollToBottom();
    }

    saveConversation();
  } catch (err) {
    if (err.name !== 'AbortError') {
      assistant.content += '\n\n[Generation stopped due to an error]';
    }
  } finally {
    isGenerating = false;
    currentAbort = null;
    stopBtn.disabled = true;
    render();
    saveConversation();
  }
}

function stopGeneration() {
  if (currentAbort) currentAbort.abort();
}

function clearConversation() {
  conversation = [];
  saveConversation();
  render();
}

function regenerateLast() {
  if (isGenerating) return;
  // Find last user message
  for (let i = conversation.length - 1; i >= 0; i--) {
    if (conversation[i].role === 'user') {
      // Remove any trailing assistant message (the answer to regenerate)
      if (i < conversation.length - 1 && conversation[conversation.length - 1].role === 'assistant') {
        conversation.pop();
      }
      inputEl.value = conversation[i].content;
      break;
    }
  }
  streamGenerate();
}

sendBtn.addEventListener('click', streamGenerate);
stopBtn.addEventListener('click', stopGeneration);
clearBtn.addEventListener('click', clearConversation);
regenerateBtn.addEventListener('click', regenerateLast);
newChatBtn.addEventListener('click', clearConversation);

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    streamGenerate();
  }
});

loadConversation();
render();