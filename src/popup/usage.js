import { element } from "./dom.js";

export const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? "byte" : "bytes"}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const renderUsage = async () => {
  const bytes = await chrome.storage.local.getBytesInUse(null);
  element("usage").textContent = `Stored on this device: ${formatBytes(bytes)}`;
};
