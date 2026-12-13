import { handleMessage } from "./messages.js";
import { reconcileSites } from "./registration.js";

let queue = Promise.resolve();

const reconcile = () => reconcileSites().catch(console.error);

chrome.runtime.onInstalled.addListener(reconcile);
chrome.runtime.onStartup.addListener(reconcile);
chrome.permissions.onRemoved.addListener(reconcile);

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const pending = queue.then(() => handleMessage(message, sender));
  queue = pending.catch(() => {});
  pending.then(
    (value) => reply({ ok: true, value }),
    (error) => reply({ ok: false, error: error.message }),
  );
  return true;
});
