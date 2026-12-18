const SYSTEM_PROMPT =
  "Puffer Party trivia helper. Output EXACTLY 10 lines, rarest valid real answers first, one per line, format:\n" +
  "Answer|U or D or R|2-4 word hint\n" +
  "Where U=Ultra-Rare, D=Deep Cut, R=Rare. No numbering, bullets, markdown, or extra text. Strictly obey all prompt constraints and exclude listed answers.";

const RARITY_MAP = {
  U: "Ultra-Rare",
  D: "Deep Cut",
  R: "Rare"
};

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "puffer-stream") return;

  let controller = null;
  let disconnected = false;

  const safePost = (msg) => {
    if (!disconnected) {
      try {
        port.postMessage(msg);
      } catch {
        disconnected = true;
      }
    }
  };

  port.onDisconnect.addListener(() => {
    disconnected = true;
    if (controller) controller.abort();
  });

  port.onMessage.addListener(async (msg) => {
    if (msg?.type !== "START_SEARCH") return;
    if (controller) controller.abort();
    controller = new AbortController();

    try {
      await streamSearch(msg.payload, controller.signal, safePost);
      safePost({ type: "done" });
    } catch (err) {
      if (err?.name === "AbortError" || disconnected) return;
      safePost({ type: "error", error: err.message || String(err) });
    }
  });
});

async function streamSearch({ promptText, excludeAnswers = [], isMore = false }, signal, safePost) {
  const settings = await chrome.storage.local.get({
    provider: "openai",
    apiKey: "",
    model: ""
  });

  if (settings.provider !== "openai" || !settings.apiKey?.trim() || /^AIza/.test(settings.apiKey)) {
    throw new Error("Missing API key. Click the extension icon to configure it.");
  }

  const cleanPrompt = (promptText || "").trim();
  if (!cleanPrompt) {
    throw new Error("Prompt text is empty.");
  }

  const excludeSet = new Set(
    excludeAnswers.map((a) => a.trim().toLowerCase()).filter(Boolean)
  );

  const userMessage =
    `Prompt: ${cleanPrompt}\n` +
    (excludeSet.size > 0
      ? `Exclude (DO NOT output any of these): ${Array.from(excludeSet).join(", ")}\n`
      : "") +
    (isMore ? "Give 10 completely different rare answers not listed above." : "");

  let lineBuffer = "";

  const pushChunk = (deltaText) => {
    if (!deltaText) return;
    lineBuffer += deltaText;
    const lines = lineBuffer.split(/\r?\n/);
    lineBuffer = lines.pop() || "";

    for (const rawLine of lines) {
      emitParsedLine(rawLine, excludeSet, safePost);
    }
  };

  const model = settings.model?.trim() || "gpt-6.1-terra";
  await streamOpenAI(settings.apiKey.trim(), model, userMessage, signal, pushChunk);

  if (lineBuffer.trim()) {
    emitParsedLine(lineBuffer, excludeSet, safePost);
  }
}

function emitParsedLine(rawLine, excludeSet, safePost) {
  const line = rawLine.trim().replace(/^[-*•]\s*/, "").replace(/^\d+[.)]\s*/, "");
  if (!line || /^```/.test(line)) return;

  const parts = line.split("|").map((p) => p.trim());
  const answer = (parts[0] || "").replace(/^["']|["']$/g, "").trim();
  if (!answer) return;

  const key = answer.toLowerCase();
  if (excludeSet.has(key)) return;
  excludeSet.add(key);

  const rCode = (parts[1] || "R").toUpperCase().charAt(0);
  const rarity = RARITY_MAP[rCode] || "Rare";
  const note = parts.slice(2).join(" - ").trim();

  safePost({
    type: "item",
    item: { answer, rarity, note }
  });
}

async function streamOpenAI(apiKey, model, userMessage, signal, onDelta) {
  const body = {
    model,
    instructions: SYSTEM_PROMPT,
    input: userMessage,
    store: false,
    max_output_tokens: 2048,
    stream: true
  };

  if (/^gpt-6.*(sol|astra)/i.test(model)) body.reasoning = { effort: "low" };
  if (model === "gpt-6.1-terra") body.reasoning = { effort: "none" };

  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errors = {
      401: "Check your OpenAI key in settings.",
      403: "Check model access in settings.",
      404: "Model unavailable. Try another model.",
      429: "Check API quota or try again later."
    };
    throw new Error(errors[res.status] || `OpenAI request failed (${res.status}).`);

  }

  await readSSEStream(res, signal, (event) => {
    if (event?.type === "response.output_text.delta" && typeof event.delta === "string") {
      onDelta(event.delta);
    } else if (["error", "response.failed", "response.incomplete"].includes(event?.type)) {
      throw new Error("Stream interrupted. Try again.");
    }
  });
}

async function readSSEStream(res, signal, onEventData) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) buffer += decoder.decode() + "\n";
      else buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let parsed;
        try {
          parsed = JSON.parse(payload);
        } catch {
          continue;
        }
        onEventData(parsed);
      }
      if (done) break;
    }
  } finally {
    if (signal.aborted) {
      reader.cancel().catch(() => {});
    }
  }
}
