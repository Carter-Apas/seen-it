import { createUI } from "./ui.js";
import { createControls } from "./controls.js";
import { createPicker } from "./picker.js";
import { applyHidden, collectMatches } from "./matching.js";
import { applyStorageChanges } from "./stored-site.js";

import { sendMessage } from "../shared/messaging.js";

export const startContent = () => {
  let stored = { paused: false, rules: [], chunks: [] };
  let site = { paused: false, rules: [], ignored: [] };
  let timer;
  let frame;
  let result = { matches: [], hidden: new Set(), errors: [] };

  const refreshSite = () => {
    site = {
      paused: stored.paused,
      rules: stored.rules,
      ignored: stored.chunks.flat(),
    };
  };

  const mutateSite = async (type, values) => {
    const settings = await sendMessage(type, values);
    stored = { ...stored, paused: settings.paused, rules: settings.rules };
    refreshSite();
    scan();
    return settings;
  };

  const ui = createUI({ onRestore: (key) => mutateSite("restore", { key }) });
  const controls = createControls({
    onIgnore: async (key, title) => {
      await mutateSite("ignore", { key, title });
      ui.notify("Listing ignored on this site.", key);
    },
    onRefresh: () => scan(),
    notify: ui.notify,
  });
  const picker = createPicker({
    ui,
    onChange: () => scan(),
    onSave: (rule) => mutateSite("saveRule", { rule }),
  });

  const observe = () =>
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });

  const schedule = () => {
    if (!timer) {
      timer = setTimeout(scan, 100);
    }
  };

  const observer = new MutationObserver(schedule);

  const scan = () => {
    clearTimeout(timer);
    timer = null;
    observer.disconnect();
    const next =
      site.paused || picker.isActive()
        ? { matches: [], hidden: new Set(), errors: [] }
        : collectMatches(site, [
            document.documentElement,
            document.body,
            ui.host,
            ui.sheet,
            controls.host,
          ]);
    applyHidden(result.hidden, next.hidden);
    result = next;
    for (const element of [ui.host, ui.sheet, controls.host]) {
      if (!element.isConnected) {
        document.documentElement.append(element);
      }
    }
    controls.render(result.matches);
    observe();
  };

  const reposition = () => {
    if (frame) {
      return;
    }
    frame = requestAnimationFrame(() => {
      frame = null;
      if (picker.isActive()) {
        picker.updateOutline();
      } else {
        controls.layout();
      }
    });
  };

  addEventListener(
    "scroll",
    (event) => {
      if (
        event.target !== document &&
        event.target !== document.documentElement &&
        !ui.host.contains(event.target)
      ) {
        controls.pauseForScroll();
      }
      reposition();
    },
    true,
  );
  addEventListener("resize", reposition);
  document.addEventListener("load", reposition, true);
  addEventListener("popstate", schedule);
  addEventListener("hashchange", schedule);
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message.type === "pick") {
      picker.start();
      reply({ ok: true });
    }
    if (message.type === "status") {
      reply({
        hidden: result.hidden.size,
        matched: result.matches.length,
        errors: result.errors,
      });
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (
      area === "local" &&
      applyStorageChanges(stored, changes, location.hostname)
    ) {
      refreshSite();
      schedule();
    }
  });
  sendMessage("load")
    .then((value) => {
      stored = value;
      refreshSite();
      scan();
    })
    .catch((error) => ui.notify(error.message));
};
