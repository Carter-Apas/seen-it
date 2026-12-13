import {
  mergeBackup,
  readDatabase,
  readSite,
  readStoredSite,
  writeDatabase,
  writeSite,
} from "./storage.js";
import { reconcileSites } from "./registration.js";
import { applySiteAction } from "./site-actions.js";

import { validateBackup, validateHost } from "../shared/validation.js";

const PAGE_REQUESTS = ["load", "saveRule", "ignore", "restore"];

const isOwnPage = (sender) =>
  Boolean(sender.url?.startsWith(chrome.runtime.getURL("")));

const resolveHost = (message, sender) => {
  if (isOwnPage(sender)) {
    return message.host;
  }
  if (!sender.tab || !PAGE_REQUESTS.includes(message.type)) {
    throw new Error("Unsupported page request.");
  }
  return new URL(sender.url).hostname;
};

export const handleMessage = async (message, sender) => {
  const host = resolveHost(message, sender);
  if (message.type === "export") {
    return readDatabase();
  }
  if (message.type === "import") {
    const backup = validateBackup(message.data);
    await writeDatabase(mergeBackup(await readDatabase(), backup));
    await reconcileSites();
    return true;
  }
  validateHost(host);
  if (message.type === "load") {
    return readStoredSite(host);
  }
  const site = await readSite(host);
  if (message.type === "get") {
    return site;
  }
  await applySiteAction(site, message, host);
  await writeSite(host, site);
  return isOwnPage(sender) ? site : { paused: site.paused, rules: site.rules };
};
