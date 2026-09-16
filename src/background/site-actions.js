import { registerSite } from "./registration.js";

import { validateRule } from "../shared/validation.js";

const ignore = (site, message) => {
  if (
    typeof message.key !== "string" ||
    !message.key ||
    typeof message.title !== "string"
  ) {
    throw new Error("Invalid listing.");
  }
  site.ignored = [
    ...site.ignored.filter((item) => item.key !== message.key),
    { key: message.key, title: message.title.slice(0, 180), at: Date.now() },
  ];
};

const saveRule = (site, message) => {
  const rule = validateRule(message.rule);
  site.rules = [...site.rules.filter((item) => item.id !== rule.id), rule];
};

const actions = {
  enable: (_site, _message, host) => registerSite(host),
  pause: (site, message) => {
    site.paused = Boolean(message.value);
  },
  saveRule,
  deleteRule: (site, message) => {
    site.rules = site.rules.filter((rule) => rule.id !== message.id);
  },
  ignore,
  restore: (site, message) => {
    site.ignored = site.ignored.filter((item) => item.key !== message.key);
  },
  undo: (site) => {
    site.ignored.pop();
  },
  clear: (site) => {
    site.ignored = [];
  },
};

export const applySiteAction = async (site, message, host) => {
  if (!Object.hasOwn(actions, message.type)) {
    throw new Error("Unknown request.");
  }
  await actions[message.type](site, message, host);
};
