import {
  getSite,
  mergeBackup,
  readDatabase,
  writeDatabase,
} from "./storage.js";
import { reconcileSites } from "./registration.js";
import { applySiteAction } from "./site-actions.js";

import { validateBackup, validateHost } from "../shared/validation.js";

const resolveHost = (message, sender) => {
  const ownPage = sender.url?.startsWith(chrome.runtime.getURL(""));
  if (ownPage) {
    return message.host;
  }
  if (
    !sender.tab ||
    !["get", "saveRule", "ignore", "restore"].includes(message.type)
  ) {
    throw new Error("Unsupported page request.");
  }
  return new URL(sender.url).hostname;
};

export const handleMessage = async (message, sender) => {
  const host = resolveHost(message, sender);
  const data = await readDatabase();
  if (message.type === "export") {
    return data;
  }
  if (message.type === "import") {
    await writeDatabase(mergeBackup(data, validateBackup(message.data)));
    await reconcileSites();
    return true;
  }
  validateHost(host);
  const site = getSite(data, host);
  if (message.type === "get") {
    return site;
  }
  await applySiteAction(site, message, host);
  data.sites[host] = site;
  await writeDatabase(data);
  return site;
};
