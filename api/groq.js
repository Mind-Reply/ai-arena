export default async function handler(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  let body = req.body;
  if (!body && req.method === "POST") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { body = {}; }
  }
  const { model, message } = body || {};
  const key = process.env.GROQ_API_KEY;

  if (!key) { res.write(`data: ${JSON.stringify({ error: "GROQ_API_KEY not set" })}\n\n`); return res.end(); }
  if (!message) { res.write(`data: ${JSON.stringify({ error: "No message" })}\n\n`); return res.end(); }

  try {
    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({ model: model || "meta-llama/llama-4-scout-17b-16e-instruct", messages: [{ role: "user", content: message }], stream: true, max_tokens: 1024 }),
    });
    if (!upstream.ok) { const e = await upstream.text(); res.write(`data: ${JSON.stringify({ error: "Groq " + upstream.status + ": " + e })}\n\n`); return res.end(); }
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
          try { const p = JSON.parse(data); const t = p.choices?.[0]?.delta?.content || ""; if (t) res.write(`data: ${JSON.stringify({ text: t })}\n\n`); } catch {}
        }
      }
    }
  } catch (e) { res.write(`data: ${JSON.stringify({ error: e.message })}\n\n`); }
  res.end();
}
