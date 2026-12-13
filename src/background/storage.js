import { emptySite } from "../shared/validation.js";

export const readDatabase = async () =>
  (await chrome.storage.local.get("data")).data || { version: 1, sites: {} };

export const writeDatabase = (data) => chrome.storage.local.set({ data });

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
