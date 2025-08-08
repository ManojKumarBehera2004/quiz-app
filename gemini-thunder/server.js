const express = require('express');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';

async function fetchOpenAIChatResponse(messages) {
  const body = {
    model: 'gpt-4o-mini',
    messages,
    temperature: 0.7
  };

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || '';
  return content.trim();
}

function generateOfflineReply(userMessage, history) {
  const canned = [
    "I’m an offline assistant right now. Here’s a helpful, concise answer based on your message.",
    "I can’t reach the AI API at the moment, so I’ll provide an outline you can refine.",
    "While the live model isn’t available, here’s a best-effort response."
  ];

  const prefix = canned[Math.floor(Math.random() * canned.length)];
  const summary = userMessage.length > 240 ? userMessage.slice(0, 240) + '…' : userMessage;
  return `${prefix}\n\nYou asked: \n"${summary}"\n\nResponse: \n- Key points to consider\n- Practical steps\n- Example if relevant\n\nWhen an API key is provided, you’ll get full model answers.`;
}

app.post('/api/generate', async (req, res) => {
  try {
    const { messages } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages array is required' });
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Transfer-Encoding', 'chunked');

    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const userText = lastUser?.content || '';

    let fullText = '';
    if (OPENAI_API_KEY) {
      try {
        fullText = await fetchOpenAIChatResponse(messages);
      } catch (err) {
        fullText = generateOfflineReply(userText, messages);
      }
    } else {
      fullText = generateOfflineReply(userText, messages);
    }

    const encoder = new TextEncoder();

    const streamText = async (text) => {
      const chunkSize = 8; // characters per chunk
      for (let i = 0; i < text.length; i += chunkSize) {
        const chunk = text.slice(i, i + chunkSize);
        res.write(encoder.encode(chunk));
        await new Promise(r => setTimeout(r, 20));
      }
      res.end();
    };

    streamText(fullText);
  } catch (error) {
    try {
      res.status(500).end('Server error');
    } catch (_) {
      // ignore
    }
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});