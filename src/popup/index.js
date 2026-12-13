import { element } from "./dom.js";
import { renderIgnored as renderIgnoredView } from "./ignored.js";
import { renderRules as renderRulesView } from "./rules.js";
import { renderUsage } from "./usage.js";

import { emptySite, validateBackup } from "../shared/validation.js";
import { sendMessage } from "../shared/messaging.js";
import { CONTENT_SCRIPTS } from "../shared/constants.js";
let tab;
let activeHost;
let host;
let site = emptySite();
let limit = 50;
let granted = false;

const send = (type, values = {}) => sendMessage(type, { host, ...values });

const notice = (message) => {
  element("notice").textContent = message;
  element("notice").hidden = !message;
};

const action = (callback) => async (event) => {
  try {
    notice("");
    await callback(event);
  } catch (error) {
    notice(error.message);
  }
};

const mutate = async (type, values) => {
  site = await send(type, values);
  await render();
};

const renderIgnored = () =>
  renderIgnoredView({
    site,
    query: element("search").value.toLowerCase(),
    limit,
    onRestore: (key) => action(() => mutate("restore", { key }))(),
  });

const renderRules = () =>
  renderRulesView({
    site,
    action,
    onSave: async (rule) => {
      await mutate("saveRule", { rule });
      notice("Pattern updated. Matching pages will refresh automatically.");
    },
    onDelete: (id) => action(() => mutate("deleteRule", { id }))(),
  });

const renderHeader = () => {
  element("hostname").textContent = host || "Your shortlist, lighter.";
  element("pause").hidden = !host || !site.rules.length;
  element("pause").textContent = site.paused ? "Resume" : "Pause";
  element("pick").disabled = !activeHost || activeHost !== host;
  element("pick").textContent = granted
    ? "＋ Choose an item pattern"
    : "＋ Enable here & pick an item";
};

const siteSummary = () => {
  if (!host) {
    return "Open a website to choose your first item pattern.";
  }
  if (site.paused) {
    return "Paused. All listings are visible again.";
  }
  return `${site.rules.length} saved ${site.rules.length === 1 ? "pattern" : "patterns"} · ${site.ignored.length} ignored ${site.ignored.length === 1 ? "listing" : "listings"}`;
};

const renderStatus = async () => {
  let status = siteSummary();
  if (host === activeHost && granted && !site.paused) {
    try {
      const current = await chrome.tabs.sendMessage(tab.id, { type: "status" });
      status = `${current.hidden} hidden on this page · ${site.ignored.length} remembered`;
      if (current.errors?.length) notice(current.errors.join(" "));
    } catch {
      if (site.rules.length) status += " · reload the page to apply";
    }
  }
  element("status").textContent = status;
};

const renderSites = async () => {
  const data = await send("export");
  element("sites").replaceChildren();
  for (const saved of Object.keys(data.sites)) {
    const button = document.createElement("button");
    button.textContent = saved;
    button.onclick = action(async () => {
      host = saved;
      site = await send("get");
      element("search").value = "";
      await render();
    });
    element("sites").append(button);
  }
  if (activeHost && !Object.hasOwn(data.sites, activeHost)) {
    const button = document.createElement("button");
    button.textContent = `Current: ${activeHost}`;
    button.onclick = action(async () => {
      host = activeHost;
      site = await send("get");
      await render();
    });
    element("sites").append(button);
  }
};

const render = async () => {
  renderHeader();
  await renderStatus();
  renderIgnored();
  renderRules();
  await renderSites();
  await renderUsage();
};

element("pick").onclick = action(async () => {
  const origin = `${new URL(tab.url).protocol}//${activeHost}/*`;
  const allowed = await chrome.permissions.request({ origins: [origin] });
  if (!allowed) {
    notice("Site access is needed to find and hide listings here.");
    return;
  }
  granted = true;
  await send("enable");
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: CONTENT_SCRIPTS,
  });
  await chrome.tabs.sendMessage(tab.id, { type: "pick" });
  window.close();
});
element("pause").onclick = action(() =>
  mutate("pause", { value: !site.paused }),
);
element("undo").onclick = action(() => mutate("undo"));
element("clear").onclick = action(async () => {
  if (
    confirm(`Restore all ${site.ignored.length} ignored listings on ${host}?`)
  )
    await mutate("clear");
});
element("search").oninput = () => {
  limit = 50;
  renderIgnored();
};
element("more").onclick = () => {
  limit += 50;
  renderIgnored();
};
element("export").onclick = action(async () => {
  const data = await send("export");
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "seen-it-backup.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
element("import").onclick = () => element("file").click();
element("file").onchange = action(async () => {
  const file = element("file").files[0];
  if (!file) return;
  try {
    if (file.size > 4_000_000)
      throw new Error("Choose a backup smaller than 4 MB.");
    const data = validateBackup(JSON.parse(await file.text()));
    for (const saved of Object.values(data.sites))
      for (const rule of saved.rules) {
        document.querySelector(rule.selector);
        if (rule.mode === "link")
          document.querySelector(rule.linkSelector || "a[href]");
      }
    await send("import", { data });
    if (host) site = await send("get");
    await render();
    notice(
      "Backup merged. Enable each imported site to grant access if needed.",
    );
  } finally {
    element("file").value = "";
  }
});
action(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ? new URL(tab.url) : null;
  if (
    url &&
    ["http:", "https:"].includes(url.protocol) &&
    /^[a-z0-9.-]+$/.test(url.hostname)
  ) {
    activeHost = host = url.hostname;
    granted = await chrome.permissions.contains({
      origins: [`${url.protocol}//${host}/*`],
    });
    site = await send("get");
  }
  await render();
})();
