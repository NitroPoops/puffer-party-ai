const form = document.querySelector("form");
const model = document.querySelector("#model");
const custom = document.querySelector("#custom");
const key = document.querySelector("#apiKey");
const statusEl = document.querySelector("output");

function showCustom() {
  custom.hidden = Boolean(model.value);
  custom.required = !custom.hidden;
  statusEl.textContent = "";
}
model.onchange = showCustom;
chrome.storage.local.get({ provider: "openai", apiKey: "", model: "" }).then(saved => {
  if (saved.provider === "openai") {
    key.value = saved.apiKey;
    model.value = saved.model || "gpt-6.1-terra";
    if (!model.value) {
      model.value = "";
      custom.value = saved.model;
    }
  }
  showCustom();
  form.querySelector("button").disabled = false;
});
form.oninput = () => { statusEl.textContent = ""; };
form.onsubmit = async event => {
  event.preventDefault();
  const id = model.value || custom.value.trim();
  if (!id) return;
  await chrome.storage.local.set({ provider: "openai", model: id, apiKey: key.value.trim() });
  statusEl.textContent = "Settings saved";
};
document.querySelector("#clear").onclick = async () => {
  await chrome.storage.local.remove("apiKey");
  key.value = "";
  statusEl.textContent = "Key removed";
};
