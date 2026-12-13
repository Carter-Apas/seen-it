import {
  mergeBackup,
  readDatabase,
  readSite,
  writeDatabase,
  writeSite,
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
  const site = await readSite(host);
  if (message.type === "get") {
    return site;
  }
  await applySiteAction(site, message, host);
  await writeSite(host, site);
  return site;
};
