import { readDatabase } from "./storage.js";

import { CONTENT_SCRIPTS } from "../shared/constants.js";

export const registerSite = async (host) => {
  const matches = [`http://${host}/*`, `https://${host}/*`];
  const permitted = [];
  for (const match of matches) {
    if (await chrome.permissions.contains({ origins: [match] })) {
      permitted.push(match);
    }
  }
  const id = `site-${host}`;
  const exists = (
    await chrome.scripting.getRegisteredContentScripts({ ids: [id] })
  ).length;
  if (!permitted.length) {
    if (exists) {
      await chrome.scripting.unregisterContentScripts({ ids: [id] });
    }
    return;
  }
  const script = {
    id,
    matches: permitted,
    js: CONTENT_SCRIPTS,
    runAt: "document_idle",
    persistAcrossSessions: true,
  };
  if (exists) {
    await chrome.scripting.updateContentScripts([script]);
  } else {
    await chrome.scripting.registerContentScripts([script]);
  }
};

export const reconcileSites = async () => {
  const data = await readDatabase();
  for (const host of Object.keys(data.sites)) {
    await registerSite(host);
  }
};
