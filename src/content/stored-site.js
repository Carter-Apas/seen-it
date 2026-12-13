import { ignoredChunkKey, siteStorageKey } from "../shared/constants.js";

export const applyStorageChanges = (stored, changes, host) => {
  const chunkPrefix = ignoredChunkKey(host, "");
  let changed = false;
  const meta = changes[siteStorageKey(host)];
  if (meta) {
    const value = meta.newValue || { paused: false, rules: [], chunks: 0 };
    stored.paused = value.paused;
    stored.rules = value.rules;
    stored.chunks.length = Math.min(stored.chunks.length, value.chunks);
    changed = true;
  }
  for (const [key, change] of Object.entries(changes)) {
    if (!key.startsWith(chunkPrefix)) continue;
    const index = Number(key.slice(chunkPrefix.length));
    if (change.newValue) stored.chunks[index] = change.newValue;
    else if (index < stored.chunks.length) stored.chunks[index] = [];
    changed = true;
  }
  return changed;
};
