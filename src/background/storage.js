import { emptySite } from "../shared/validation.js";
import {
  IGNORED_CHUNK_SIZE,
  ignoredChunkKey,
  siteStorageKey,
} from "../shared/constants.js";

const SITE_PREFIX = siteStorageKey("");
const LEGACY_KEY = "data";
const cache = new Map();

const range = (from, to) =>
  Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index);

const chunkList = (ignored) =>
  range(0, Math.ceil(ignored.length / IGNORED_CHUNK_SIZE)).map((index) =>
    ignored.slice(index * IGNORED_CHUNK_SIZE, (index + 1) * IGNORED_CHUNK_SIZE),
  );

const siteMeta = (entry) => ({
  paused: entry.paused,
  rules: entry.rules,
  chunks: entry.chunks.length,
});

const removeChunks = async (host, from, to) => {
  if (from < to)
    await chrome.storage.local.remove(
      range(from, to).map((index) => ignoredChunkKey(host, index)),
    );
};

const replaceSite = async (host, site, previousChunks) => {
  const entry = {
    paused: site.paused,
    rules: site.rules,
    chunks: chunkList(site.ignored),
  };
  await chrome.storage.local.set({
    [siteStorageKey(host)]: siteMeta(entry),
    ...Object.fromEntries(
      entry.chunks.map((chunk, index) => [ignoredChunkKey(host, index), chunk]),
    ),
  });
  await removeChunks(host, entry.chunks.length, previousChunks);
  cache.set(host, entry);
};

const migrateLegacyDatabase = async () => {
  const { [LEGACY_KEY]: legacy } = await chrome.storage.local.get(LEGACY_KEY);
  if (!legacy) return;
  for (const [host, site] of Object.entries(legacy.sites || {}))
    await replaceSite(host, site, 0);
  await chrome.storage.local.remove(LEGACY_KEY);
};

let migration;

const ready = () => {
  migration ??= migrateLegacyDatabase().catch((error) => {
    migration = null;
    throw error;
  });
  return migration;
};

const loadStoredSite = async (host) => {
  const key = siteStorageKey(host);
  const meta = (await chrome.storage.local.get(key))[key];
  if (!meta) return { paused: false, rules: [], chunks: [] };
  if (Array.isArray(meta.ignored)) {
    await replaceSite(host, meta, 0);
    return cache.get(host);
  }
  const keys = range(0, meta.chunks).map((index) =>
    ignoredChunkKey(host, index),
  );
  const stored = keys.length ? await chrome.storage.local.get(keys) : {};
  return {
    paused: meta.paused,
    rules: meta.rules,
    chunks: keys.map((chunkKey) => stored[chunkKey] || []),
  };
};

const loadSite = async (host) => {
  await ready();
  if (!cache.has(host)) cache.set(host, await loadStoredSite(host));
  return cache.get(host);
};

const siteView = (entry) => ({
  paused: entry.paused,
  rules: entry.rules,
  ignored: entry.chunks.flat(),
});

export const readSite = async (host) => siteView(await loadSite(host));

export const readStoredSite = async (host) => {
  const entry = await loadSite(host);
  return { ...siteMeta(entry), chunks: entry.chunks };
};

const storedKeys = async () =>
  chrome.storage.local.getKeys
    ? chrome.storage.local.getKeys()
    : Object.keys(await chrome.storage.local.get(null));

export const listHosts = async () => {
  await ready();
  return (await storedKeys())
    .filter((key) => key.startsWith(SITE_PREFIX))
    .map((key) => key.slice(SITE_PREFIX.length));
};

export const readDatabase = async () => {
  const sites = {};
  for (const host of await listHosts()) sites[host] = await readSite(host);
  return { version: 1, sites };
};

export const writeDatabase = async (data) => {
  for (const [host, site] of Object.entries(data.sites)) {
    const previous = await loadSite(host);
    await replaceSite(host, site, previous.chunks.length);
  }
};

const placeEntries = (previous, ignored) => {
  const placed = new Map();
  previous.chunks.forEach((chunk, index) =>
    chunk.forEach((entry) => placed.set(entry, index)),
  );
  const chunks = previous.chunks.map(() => []);
  for (const entry of ignored) {
    const index = placed.get(entry);
    if (index !== undefined) {
      chunks[index].push(entry);
      continue;
    }
    if (!chunks.length || chunks.at(-1).length >= IGNORED_CHUNK_SIZE)
      chunks.push([]);
    chunks.at(-1).push(entry);
  }
  while (chunks.length && !chunks.at(-1).length) chunks.pop();
  return chunks;
};

const sameChunk = (first = [], second = []) =>
  first.length === second.length &&
  first.every((entry, index) => entry === second[index]);

const needsCompaction = (chunks, ignored) =>
  chunks.length > Math.ceil(ignored.length / IGNORED_CHUNK_SIZE) + 1;

export const writeSite = async (host, site) => {
  const previous = await loadSite(host);
  const chunks = placeEntries(previous, site.ignored);
  if (needsCompaction(chunks, site.ignored)) {
    await replaceSite(host, site, previous.chunks.length);
    return;
  }
  const entry = { paused: site.paused, rules: site.rules, chunks };
  const changes = Object.fromEntries(
    chunks
      .map((chunk, index) => [index, chunk])
      .filter(([index, chunk]) => !sameChunk(chunk, previous.chunks[index]))
      .map(([index, chunk]) => [ignoredChunkKey(host, index), chunk]),
  );
  if (
    entry.paused !== previous.paused ||
    entry.rules !== previous.rules ||
    chunks.length !== previous.chunks.length
  )
    changes[siteStorageKey(host)] = siteMeta(entry);
  if (Object.keys(changes).length) await chrome.storage.local.set(changes);
  await removeChunks(host, chunks.length, previous.chunks.length);
  cache.set(host, entry);
};

export const getSite = (data, host) =>
  Object.hasOwn(data.sites, host) ? data.sites[host] : emptySite();

const mergeEntries = (previous, incoming, field) => [
  ...new Map(
    [...previous, ...incoming].map((entry) => [entry[field], entry]),
  ).values(),
];

export const mergeBackup = (data, imported) => {
  for (const [host, incoming] of Object.entries(imported.sites)) {
    const previous = getSite(data, host);
    data.sites[host] = {
      paused: incoming.paused,
      rules: mergeEntries(previous.rules, incoming.rules, "id"),
      ignored: mergeEntries(previous.ignored, incoming.ignored, "key").sort(
        (first, second) => first.at - second.at,
      ),
    };
  }
  return data;
};
