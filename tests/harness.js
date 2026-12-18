// For headless shells without extension support. Run the real worker against a local stream.
const saved = JSON.parse(localStorage.getItem("settings") || "{}");
const eventHook = () => {
  const handlers = [];
  return { addListener: fn => handlers.push(fn), emit: msg => handlers.forEach(fn => fn(msg)) };
};
const onConnect = eventHook();
window.chrome = window.chrome || {};
chrome.storage = {
  local: {
    async get(defaults, callback) {
      const result = {...defaults, ...saved};
      callback?.(result);
      return result;
    },
    async set(data) {
      Object.assign(saved, data);
      localStorage.setItem("settings", JSON.stringify(saved));
    },
    async remove(name) {
      delete saved[name];
      localStorage.setItem("settings", JSON.stringify(saved));
    }
  }, onChanged:eventHook()
};
chrome.runtime = {
  onConnect,
  connect({name}) {
    const requests = eventHook(), replies = eventHook(), onDisconnect = eventHook();
    const common = {name, onDisconnect, disconnect: () => onDisconnect.emit()};
    onConnect.emit({...common, onMessage: requests, postMessage: replies.emit});
    return {...common, onMessage: replies, postMessage: requests.emit};
  }
};
