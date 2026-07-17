export default async function handler(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const { model, message } = req.body || {};
  const key = process.env.OPENROUTER_API_KEY;

  if (!key) {
    res.write(`data: ${JSON.stringify({ error: "OPENROUTER_API_KEY not set on server" })}\n\n`);
    return res.end();
  }
  if (!message) {
    res.write(`data: ${JSON.stringify({ error: "No message" })}\n\n`);
    return res.end();
  }

  try {
    const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        "HTTP-Referer": "https://ai-arena.vercel.app",
        "X-Title": "AI Arena — MRPRODUCTION",
      },
      body: JSON.stringify({
        model: model || "qwen/qwen3-235b-a22b:free",
        messages: [{ role: "user", content: message }],
        stream: true,
        max_tokens: 1024,
      }),
    });

    if (!upstream.ok) {
      const err = await upstream.text();
      res.write(`data: ${JSON.stringify({ error: `OpenRouter ${upstream.status}: ${err}` })}\n\n`);
      return res.end();
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6);
          if (data === "[DONE]") { res.write(`data: ${JSON.stringify({ done: true })}\n\n`); continue; }
          try {
            const parsed = JSON.parse(data);
            const text = parsed.choices?.[0]?.delta?.content || "";
            if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
          } catch {}
        }
      }
    }
  } catch (e) {
    res.write(`data: ${JSON.stringify({ error: e.message })}\n\n`);
  }
  res.end();
}
