import { emptySite } from "../shared/validation.js";
import { siteStorageKey } from "../shared/constants.js";

const SITE_PREFIX = siteStorageKey("");
const LEGACY_KEY = "data";

const siteEntries = (sites) =>
  Object.fromEntries(
    Object.entries(sites).map(([host, site]) => [siteStorageKey(host), site]),
  );

const migrateLegacyDatabase = async () => {
  const { [LEGACY_KEY]: legacy } = await chrome.storage.local.get(LEGACY_KEY);
  if (!legacy) return;
  await chrome.storage.local.set(siteEntries(legacy.sites || {}));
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

export const readDatabase = async () => {
  await ready();
  const stored = await chrome.storage.local.get(null);
  const sites = {};
  for (const [key, site] of Object.entries(stored)) {
    if (key.startsWith(SITE_PREFIX))
      sites[key.slice(SITE_PREFIX.length)] = site;
  }
  return { version: 1, sites };
};

export const writeDatabase = (data) =>
  chrome.storage.local.set(siteEntries(data.sites));

export const readSite = async (host) => {
  await ready();
  const key = siteStorageKey(host);
  return (await chrome.storage.local.get(key))[key] || emptySite();
};

export const writeSite = (host, site) =>
  chrome.storage.local.set({ [siteStorageKey(host)]: site });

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
