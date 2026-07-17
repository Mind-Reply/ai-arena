import { useState, useRef, useEffect } from "react";

const MODELS = [
  { id: "groq-llama4", name: "Llama 4 Scout", provider: "Groq", icon: "⚡", color: "#f55036", endpoint: "/api/groq", model: "meta-llama/llama-4-scout-17b-16e-instruct" },
  { id: "openrouter-qwen", name: "Qwen3 235B", provider: "OpenRouter", icon: "🌐", color: "#4a9eff", endpoint: "/api/openrouter", model: "qwen/qwen3-235b-a22b:free" },
  { id: "openrouter-deepseek", name: "DeepSeek R1", provider: "OpenRouter", icon: "🧠", color: "#7c3aed", endpoint: "/api/openrouter", model: "deepseek/deepseek-r1:free" },
  { id: "openrouter-gptoss", name: "GPT-OSS 120B", provider: "OpenRouter", icon: "🤖", color: "#10a37f", endpoint: "/api/openrouter", model: "openai/gpt-oss-120b:free" },
  { id: "openrouter-mistral", name: "Mistral Small", provider: "OpenRouter", icon: "🇪🇺", color: "#ff7000", endpoint: "/api/openrouter", model: "mistralai/mistral-small-3.2-24b-instruct:free" },
];

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [responses, setResponses] = useState({});
  const [loading, setLoading] = useState(false);
  const [votes, setVotes] = useState({});
  const [round, setRound] = useState(1);
  const scrollRefs = useRef({});

  useEffect(() => {
    Object.values(scrollRefs.current).forEach((el) => {
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, [responses]);

  async function streamModel(model, userPrompt) {
    const startTime = performance.now();
    setResponses((r) => ({ ...r, [model.id]: { text: "", status: "thinking", time: 0, tokens: 0, tps: 0 } }));
    try {
      const res = await fetch(model.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: model.model, message: userPrompt }),
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      let tokens = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        chunk.split("\n").forEach((line) => {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.text) { text += data.text; tokens++; }
              if (data.error) text = "Error: " + data.error;
            } catch {}
          }
        });
        const elapsed = (performance.now() - startTime) / 1000;
        const tps = tokens > 0 ? (tokens / elapsed).toFixed(1) : 0;
        setResponses((r) => ({ ...r, [model.id]: { text, status: "thinking", time: elapsed.toFixed(2), tokens, tps } }));
      }
      const elapsed = (performance.now() - startTime) / 1000;
      setResponses((r) => ({ ...r, [model.id]: { text, status: "done", time: elapsed.toFixed(2), tokens, tps: tokens > 0 ? (tokens / elapsed).toFixed(1) : 0 } }));
    } catch (e) {
      setResponses((r) => ({ ...r, [model.id]: { text: "Connection error: " + e.message, status: "error", time: 0, tokens: 0, tps: 0 } }));
    }
  }

  async function run() {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setVotes({});
    await Promise.all(MODELS.map((m) => streamModel(m, prompt)));
    setLoading(false);
  }

  function vote(modelId) {
    setVotes((v) => ({ ...v, [modelId]: !v[modelId] }));
  }

  const doneCount = Object.values(responses).filter((r) => r.status === "done").length;
  const fastest = Object.entries(responses).filter(([, r]) => r.status === "done").sort((a, b) => a[1].time - b[1].time)[0];
  const fastestId = fastest?.[0];

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <div className="logo">⚔️</div>
          <div>
            <div className="brand">AI Arena</div>
            <div className="brand-sub">5 models compete live · Round {round}</div>
          </div>
        </div>
        <div className="owner-badge">
          <span className="dot"></span>
          <span>Owner:</span>
          <span className="owner-name">Angel Krastev</span>
        </div>
      </header>

      <div className="stats">
        <div className="stat"><span className="stat-val accent">{MODELS.length}</span><span className="stat-label">Models</span></div>
        <div className="stat"><span className="stat-val green">{doneCount}/{MODELS.length}</span><span className="stat-label">Responded</span></div>
        <div className="stat"><span className="stat-val gold">{Object.keys(votes).filter(k => votes[k]).length}</span><span className="stat-label">Your Votes</span></div>
        {fastestId && <div className="stat"><span className="stat-val green">{responses[fastestId]?.time}s</span><span className="stat-label">Fastest: {MODELS.find(m => m.id === fastestId)?.name}</span></div>}
      </div>

      <div className="arena">
        {MODELS.map((m) => {
          const r = responses[m.id] || { text: "", status: "idle", time: 0, tokens: 0, tps: 0 };
          return (
            <div key={m.id} className={`model-card ${r.status === "thinking" ? "streaming" : ""} ${fastestId === m.id && r.status === "done" ? "winner" : ""}`}>
              <div className="model-header">
                <div className="model-info">
                  <div className="model-icon" style={{ background: m.color + "22" }}>{m.icon}</div>
                  <div>
                    <div className="model-name">{m.name}</div>
                    <div className="model-provider">{m.provider}</div>
                  </div>
                </div>
                <div className={`model-status ${r.status}`}>{r.status}</div>
              </div>
              <div className={`model-body ${!r.text ? "empty" : ""}`} ref={(el) => (scrollRefs.current[m.id] = el)}>
                {r.text || (r.status === "thinking" ? <span className="typing"></span> : "Awaiting prompt...")}
              </div>
              <div className="model-footer">
                <span className="model-tokens">{r.tokens} tok · {r.tps} t/s</span>
                <span>{r.time}s</span>
                <button className={`rate-btn ${votes[m.id] ? "voted" : ""}`} onClick={() => vote(m.id)} disabled={r.status !== "done"}>
                  {votes[m.id] ? "★ Voted" : "Vote"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="input-area">
        <div className="input-wrap">
          <textarea
            rows={2}
            placeholder="Ask all 5 models the same question — they race live..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); run(); } }}
          />
          <button className="send-btn" onClick={run} disabled={loading || !prompt.trim()}>
            {loading ? "Racing..." : "Run Arena ⚡"}
          </button>
        </div>
        <div className="hint">Enter to race · Shift+Enter for newline · All 5 answer simultaneously · Vote your winner</div>
      </div>
    </div>
  );
}
