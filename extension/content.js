(() => {
  if (window.__pufferAiInjected) return;
  window.__pufferAiInjected = true;

  let state = {
    promptSelector: "",
    autoSearch: false,
    lastPrompt: "",
    shownAnswers: [],
    picking: false
  };

  let activePort = null;
  const promptCache = new Map();

  const IGNORED_PATTERNS = [
    /^[\d\s.:\/,%+-]+(s|sec|secs|ms|pt|pts)?$/i,
    /^round\s+\d+(\s*(\/|of)\s*\d+)?$/i,
    /[∞⟲→←↻★🏆]/,
    /\bpass\s+the\s+puffer\b/i,
    /\bdon'?t\s+let\s+it\s+pop\b/i,
    /\blast\s+one\s+floating\b/i,
    /\bkeep\s+diving\b/i,
    /\bthemed\s+packs\b/i,
    /\bwins?\s+(the\s+)?round\b/i,
    /\bwon\s+(the\s+)?round\b/i,
    /\b(new|next)\s+category\b/i,
    /\b(next|final)\s+round\b/i,
    /\bround\s+(over|ended|complete|starting)\b/i,
    /\btime'?s\s+up\b/i,
    /\bout\s+of\s+time\b/i,
    /\bwaiting\s+for\b/i,
    /\bget\s+ready\b/i,
    /\bstarting\s+in\b/i,
    /\bgame\s+over\b/i,
    /\bno\s+winner\b/i,
    /\beveryone\s+(passed|eliminated)\b/i,
    /\b(play\s+again|back\s+to\s+lobby|join\s+room|create\s+room)\b/i,
    /^(loading|ready|pass|passed|tie|draw|boom|exploded)\W*$/i
  ];

  function isLikelyCategoryPrompt(el, cleanText) {
    if (!cleanText || cleanText.length < 2 || cleanText.length > 1200) return false;
    if (el.querySelectorAll("a, button").length > 1) return false;


    if (!/[a-zA-Z]{2,}/.test(cleanText)) return false;

    return !IGNORED_PATTERNS.some((rx) => rx.test(cleanText));
  }

  const host = document.createElement("div");
  host.id = "puffer-ai-host";
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      :host{all:initial;position:fixed;top:12px;right:12px;z-index:2147483647;
        font:13px/1.4 system-ui,sans-serif;color:#f3f8ff;color-scheme:dark}
      *{box-sizing:border-box}
      #panel{width:min(372px,calc(100vw - 24px));max-height:calc(100dvh - 24px);
        display:flex;flex-direction:column;background:#101d30;border:1px solid #364963;
        border-radius:18px;box-shadow:0 16px 44px #00102845;overflow:hidden}
      #panel.hidden,[hidden]{display:none!important}
      header,.row,.item{display:flex;align-items:center;gap:8px}
      header{padding:10px 13px;background:linear-gradient(115deg,#193853,#152438);cursor:move}
      strong{font-size:15px;flex:1}small,.note,#status{font-size:12px;color:#b7cbe1}
      svg{color:#68ebd0}
      #panelBody{display:flex;flex-direction:column;min-height:0;overflow:auto;padding:12px;gap:9px}
      button,textarea{font:inherit;color:inherit;border:1px solid transparent;border-radius:9px}
      button{cursor:pointer;background:#243953;padding:7px 10px;font-weight:600}
      button:hover{background:#314965}
      button:disabled{opacity:.5;cursor:default}
      button:focus-visible,textarea:focus{outline:2px solid #68ebd0;outline-offset:-2px}
      #toggleMin{font-size:18px;padding:0 7px}
      textarea{width:100%;flex:none;padding:10px;background:#0a1627;border-color:#384e69;
        font-size:14px;resize:none;overflow:hidden;overflow-wrap:anywhere}
      #searchBtn,.active{background:#68ebd0;color:#102536;flex:1}
      #searchBtn:hover,.active:hover{background:#94f5de}
      label{display:flex;align-items:center;margin-left:auto;gap:4px;font-size:12px}
      input{accent-color:#68ebd0}
      #status{flex:1;overflow-wrap:anywhere}
      #status.error{color:#ffb4ac}
      #undo{color:#68ebd0;background:none;padding:0 3px}
      #results{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;flex:1 1 auto;min-height:0}
      #results:not(:empty){min-height:48px}
      .item{border-top:1px solid #293c53;min-height:45px}
      .copy{flex:1;text-align:left;min-width:0;display:flex;justify-content:space-between;
        align-items:center;gap:6px;background:none;padding:5px 6px;overflow-wrap:anywhere;font-size:14px}
      .note{display:block;font-weight:400}
      .badge{flex:none;font-size:11px;border-radius:6px;color:#91ccff;background:#193958;padding:3px 6px}
      .Ultra-Rare{color:#dfbdff;background:#3b2856}
      .Deep{color:#77ead4;background:#123e43}
      .used{background:none;color:#a9c2dc;padding:4px 7px;font-size:16px}
      .used:hover{color:#68ebd0}
      @media(max-height:780px){.note{display:none}.item{min-height:36px}}
    </style>
    <section id="panel" aria-label="Puffer Party suggestions">
      <header id="dragHandle">
        <svg width="30" height="30" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
          <path d="M9 12 2 8v16l7-4a11 11 0 1 0 0-8"/>
          <circle cx="22" cy="13" r="2" fill="#102536"/>
          <path d="M18 20q3 3 6 0" fill="none" stroke="#102536" stroke-width="2"/>
          <circle cx="28" cy="3" r="2"/>
        </svg>
        <strong>Puffer Party</strong><small>Alt + Q</small>
        <button id="toggleMin" aria-label="Toggle panel" aria-expanded="true">−</button>
      </header>
      <div id="panelBody">
        <div class="row">
          <button id="pickPromptBtn">Pick question</button>
          <label><input type="checkbox" id="autoToggle">Auto-search</label>
        </div>
        <textarea id="manualPrompt" rows="1" aria-label="Question" placeholder="Type a question or pick it on the page"></textarea>
        <div class="row">
          <button id="searchBtn">Find answers</button>
          <button id="moreBtn" disabled>+ 10 more</button>
        </div>
        <div class="row"><span id="status" role="status">Ready</span><button id="undo" hidden>Undo</button></div>
        <div id="results"></div>
      </div>
    </section>
  `;
  const panel = shadow.getElementById("panel");
  const panelBody = shadow.getElementById("panelBody");
  const dragHandle = shadow.getElementById("dragHandle");
  const toggleMin = shadow.getElementById("toggleMin");
  const pickPromptBtn = shadow.getElementById("pickPromptBtn");
  const manualPrompt = shadow.getElementById("manualPrompt");
  const searchBtn = shadow.getElementById("searchBtn");
  const moreBtn = shadow.getElementById("moreBtn");
  const autoToggle = shadow.getElementById("autoToggle");
  const statusEl = shadow.getElementById("status");
  const resultsEl = shadow.getElementById("results");

  const undo = shadow.getElementById("undo");
  const keyOf = value => value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const restored = new Set();
  const history = [];
  let question = "";
  let busy = false;

  function fit() {
    if (panelBody.hidden || panel.classList.contains("hidden")) return;
    manualPrompt.style.height = "auto";
    manualPrompt.style.height = manualPrompt.scrollHeight + 2 + "px";
    host.style.top = Math.max(0, Math.min(parseFloat(host.style.top || 12),
      innerHeight - host.offsetHeight - 8)) + "px";
    host.style.right = Math.max(0, Math.min(parseFloat(host.style.right || 12),
      innerWidth - host.offsetWidth)) + "px";
  }
  window.addEventListener("resize", fit);
  new ResizeObserver(fit).observe(panel);

  function update() {
    undo.hidden = !history.length;
    moreBtn.disabled = busy || !state.shownAnswers.length || keyOf(manualPrompt.value) !== question;
    const count = resultsEl.childElementCount;
    if (busy) setStatus(`Finding answers · ${count} available`);
    else if (count) setStatus(`${count} left · Click to copy · ✓ to hide`);
    else if (history.length) setStatus("All used · Request more or undo");
    else setStatus("No answers yet");
  }

  function hide(card) {
    const key = keyOf(card.dataset.answer);
    restored.delete(key);
    history.push({ card, next: card.nextElementSibling });
    card.remove();
    update();
  }
  undo.onclick = () => {
    const entry = history.pop();
    if (!entry) return;
    const {card, next} = entry;
    const key = keyOf(card.dataset.answer);
    restored.add(key);
    resultsEl.insertBefore(card, next);
    update();
    card.scrollIntoView({block:"nearest"});
  };

  function clearResults(nextQuestion) {
    activePort?.disconnect();
    activePort = null;
    busy = false;
    question = nextQuestion;
    state.shownAnswers = [];
    history.length = 0;
    accepted.clear();
    restored.clear();
    resultsEl.replaceChildren();
    update();
  }

  function createCard(item) {
    const card = document.createElement("div");
    card.className = "item";
    card.dataset.answer = item.answer;
    card.innerHTML = `<button class="copy"><span><span class="name"></span><span class="note"></span></span>
      <span class="badge"></span></button><button class="used">✓</button>`;
    const copy = card.querySelector(".copy");
    copy.title = [item.note, "Click to copy"].filter(Boolean).join(" · ");
    card.querySelector(".name").textContent = item.answer;
    card.querySelector(".note").textContent = item.note || "";
    const badge = card.querySelector(".badge");
    badge.textContent = item.rarity;
    badge.classList.add(item.rarity.split(" ")[0]);
    const used = card.querySelector(".used");
    used.title = "Hide " + item.answer;
    used.setAttribute("aria-label", used.title);
    used.onclick = () => hide(card);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(item.answer);
        setStatus("Copied " + item.answer);
      } catch { setStatus("Clipboard blocked", true); }
    };
    return card;
  }

  // The game renders the canonical pass in our own speech bubble.
  // Never infer success from Enter, input clearing, or a partial match.
  const accepted = new Set();
  function checkAccepted(bubble) {
    if (!question) return;
    if (!bubble?.matches(".pf-seat.me .pf-say.ok")) return;
    const key = keyOf(bubble.textContent);
    if (!key || accepted.has(key)) return;
    accepted.add(key);
    for (const card of resultsEl.children) {
      if (keyOf(card.dataset.answer) === key) {
        hide(card);
        break;
      }
    }
  }

  function runSearch(promptText, { bypassCache = false, isMore = false } = {}) {
    const key = keyOf(promptText);
    if (!key) return;
    if (key !== question) {
      clearResults(key);
      isMore = false;
    }
    activePort?.disconnect();
    activePort = null;
    busy = false;
    if (!isMore) {
      resultsEl.replaceChildren();
      state.shownAnswers = history.map(entry => entry.card.dataset.answer);
      for (const entry of history) entry.next = null;
    }
    const seen = new Set(state.shownAnswers.map(keyOf));
    function append(item, before) {
      const id = keyOf(item.answer);
      if (seen.has(id)) return;
      seen.add(id);
      state.shownAnswers.push(item.answer);
      const card = createCard(item);
      resultsEl.insertBefore(card, before);
      if (accepted.has(id) && !restored.has(id)) hide(card);
    }
    if (!bypassCache && promptCache.has(key)) {
      for (const item of promptCache.get(key)) append(item, null);
      update();
      return;
    }
    let previous = resultsEl.firstElementChild;
    resultsEl.scrollTop = 0;
    const items = [];
    const port = chrome.runtime.connect({ name: "puffer-stream" });
    activePort = port;
    busy = true;
    update();
    function finish(error) {
      if (port !== activePort) return;
      activePort = null;
      busy = false;
      port.disconnect();
      update();
      if (error) setStatus(error, true);
      else if (!items.length) setStatus("No new answers found");
    }
    port.onDisconnect.addListener(() => finish("Disconnected. Try again."));
    port.onMessage.addListener(msg => {
      if (activePort !== port) return;
      if (msg.type === "item") {
        items.push(msg.item);
        if (previous && !previous.isConnected) {
          previous = [...resultsEl.children].find(row => !items.some(item => item.answer === row.dataset.answer)) || null;
        }
        append(msg.item, previous);
        update();
      } else if (msg.type === "done") {
        if (!isMore && items.length && !history.length) {
          if (promptCache.size >= 50) promptCache.delete(promptCache.keys().next().value);
          promptCache.set(key, items);
        }
        finish();
      } else if (msg.type === "error") finish(msg.error);
    });
    port.postMessage({ type: "START_SEARCH", payload: {
      promptText, excludeAnswers: [...state.shownAnswers], isMore
    }});
  }
  chrome.storage.local.get(
    { promptSelector: "", autoSearch: false },
    (saved) => {
      state.promptSelector = saved.promptSelector;
      state.autoSearch = saved.autoSearch;
      autoToggle.checked = saved.autoSearch;
      if (state.promptSelector) {
        setStatus("Watching prompt element.");
        checkPromptChange(false);
      } else {
        setStatus('Click "Pick question" directly on the question text.');
      }
    }
  );

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.model || changes.apiKey) promptCache.clear();
    if (changes.autoSearch) {
      state.autoSearch = changes.autoSearch.newValue;
      autoToggle.checked = state.autoSearch;
    }
  });

  toggleMin.addEventListener("click", () => {
    const collapsed = panelBody.hidden;
    panelBody.hidden = !collapsed;
    toggleMin.setAttribute("aria-expanded", String(collapsed));
    fit();
    toggleMin.textContent = collapsed ? "–" : "+";
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.picking) {
      stopPicking();
      setStatus("Picker cancelled.");
    } else if (e.altKey && e.key.toLowerCase() === "q") {
      panel.classList.toggle("hidden");
      fit();
    }
  });

  let dragging = false, startX = 0, startY = 0, origRight = 16, origTop = 16;
  dragHandle.addEventListener("mousedown", (e) => {
    if (e.target.tagName === "BUTTON") return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = host.getBoundingClientRect();
    origRight = window.innerWidth - rect.right;
    origTop = rect.top;
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    host.style.right = `${Math.max(0, origRight - (e.clientX - startX))}px`;
    host.style.top = `${Math.max(0, origTop + (e.clientY - startY))}px`;
    fit();
  });
  window.addEventListener("mouseup", () => { dragging = false; });

  autoToggle.addEventListener("change", () => {
    state.autoSearch = autoToggle.checked;
    chrome.storage.local.set({ autoSearch: state.autoSearch });
  });

  searchBtn.addEventListener("click", () => {
    const text = manualPrompt.value.trim();
    if (text) runSearch(text, { bypassCache: true, isMore: false });
  });

  moreBtn.addEventListener("click", () => {
    const text = (manualPrompt.value.trim() || state.lastPrompt).trim();
    if (text) runSearch(text, { bypassCache: true, isMore: true });
  });

  manualPrompt.addEventListener("input", () => {
    fit();
    moreBtn.disabled = busy || !state.shownAnswers.length || keyOf(manualPrompt.value) !== question;
  });
  manualPrompt.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      const text = manualPrompt.value.trim();
      if (text) runSearch(text, { bypassCache: true, isMore: false });
    }
  });

  let hoveredEl = null;
  let prevOutline = "";

  function startPicking() {
    if (state.picking) {
      stopPicking();
      return;
    }
    state.picking = true;
    pickPromptBtn.classList.add("active");
    setStatus("Click directly on the prompt text (Esc to cancel)...");
  }

  function stopPicking() {
    state.picking = false;
    pickPromptBtn.classList.remove("active");
    if (hoveredEl) {
      hoveredEl.style.outline = prevOutline;
      hoveredEl = null;
    }
  }

  pickPromptBtn.addEventListener("click", startPicking);

  document.addEventListener(
    "mouseover",
    (e) => {
      if (!state.picking || e.target === host || host.contains(e.target)) return;
      if (hoveredEl) hoveredEl.style.outline = prevOutline;
      hoveredEl = e.target;
      prevOutline = hoveredEl.style.outline;
      hoveredEl.style.outline = "2px solid #38bdf8";
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      if (!state.picking) return;
      if (e.target === host || host.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();

      const selector = buildUniqueSelector(e.target);
      const raw = e.target.innerText || e.target.textContent || "";
      const clean = raw.replace(/\s+/g, " ").trim();

      stopPicking();

      if (!selector || !isLikelyCategoryPrompt(e.target, clean)) {
        setStatus("Pick the question text itself or type it here.", true);
      } else {
        state.promptSelector = selector;
        chrome.storage.local.set({ promptSelector: selector });
        checkPromptChange(true);
      }
    },
    true
  );

  function buildUniqueSelector(el) {
    if (el.id && !/\d{4,}/.test(el.id)) {
      return `#${CSS.escape(el.id)}`;
    }
    const parts = [];
    let current = el;
    while (current && current.nodeType === Node.ELEMENT_NODE && current !== document.body) {
      let selector = current.tagName.toLowerCase();
      if (current.id && !/\d{4,}/.test(current.id)) {
        parts.unshift(`#${CSS.escape(current.id)}`);
        break;
      }
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(
          (child) => child.tagName === current.tagName
        );
        if (siblings.length > 1) {
          selector += `:nth-of-type(${siblings.indexOf(current) + 1})`;
        }
      }
      parts.unshift(selector);
      current = parent;
    }
    return parts.join(" > ");
  }

  let scheduled = false;
  const observer = new MutationObserver(records => {
    for (const record of records) {
      const target = record.target;
      checkAccepted(target.nodeType === 1 ? target : target.parentElement);
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        checkAccepted(node);
        node.querySelectorAll(".pf-say.ok").forEach(checkAccepted);
      }
    }
    if (!state.promptSelector || scheduled || !records.some(r => r.type !== "attributes")) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      checkPromptChange();
    }, 60);
  });
  observer.observe(document.body, {
    childList: true, subtree: true, characterData: true, attributeFilter: ["class"]
  });

  function checkPromptChange(force = false) {
    if (!state.promptSelector) return;
    const el = document.querySelector(state.promptSelector);
    if (!el) return;

    const rawText = el.innerText || el.textContent || "";
    const cleanText = rawText.replace(/\s+/g, " ").trim();

    if (!isLikelyCategoryPrompt(el, cleanText)) {
      if (state.lastPrompt && /^(?:next category|new category|round (?:over|ended|complete)|game over|time.?s up|next round|round \d+)\b/i.test(cleanText)) {
        state.lastPrompt = "";
        clearResults("");
        manualPrompt.value = "";
        fit();
        setStatus("Waiting for the next question");
      }
      return;
    }
    if (!force && cleanText === state.lastPrompt) return;

    state.lastPrompt = cleanText;
    manualPrompt.value = cleanText;
    fit();
    if (question !== keyOf(cleanText)) clearResults(keyOf(cleanText));
    setStatus("Question detected");

    if (state.autoSearch || force) {
      runSearch(cleanText, { bypassCache: false, isMore: false });
    }
  }

  function setStatus(msg, isError = false) {
    statusEl.textContent = msg;
    statusEl.classList.toggle("error", isError);
  }
})();
