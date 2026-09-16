export const emptySite = () => ({ paused: false, rules: [], ignored: [] });

export const validateHost = (host) => {
  if (
    !host ||
    !/^[a-z0-9.-]+$/.test(host) ||
    ["__proto__", "constructor", "prototype"].includes(host)
  ) {
    throw new Error("Invalid site name. Open a regular website first.");
  }
};

const validateRuleIdentity = (rule) => {
  if (!rule || typeof rule.id !== "string" || !rule.id) {
    throw new Error("Each rule needs an ID.");
  }
  if (
    typeof rule.selector !== "string" ||
    !rule.selector.trim() ||
    rule.selector.length > 2000
  ) {
    throw new Error("Each rule needs a card selector.");
  }
};

export const validateRule = (rule) => {
  validateRuleIdentity(rule);
  if (!["link", "attribute", "text"].includes(rule.mode)) {
    throw new Error("Unknown matching mode.");
  }
  if (rule.mode === "attribute" && !/^[\w:-]+$/.test(rule.attribute || "")) {
    throw new Error("Enter a valid attribute name.");
  }
  if (
    typeof rule.linkSelector !== "string" ||
    rule.linkSelector.length > 2000 ||
    typeof rule.name !== "string"
  ) {
    throw new Error("Invalid rule fields.");
  }
  return {
    id: rule.id,
    name: rule.name.slice(0, 120),
    selector: rule.selector,
    linkSelector: rule.linkSelector,
    mode: rule.mode,
    attribute: rule.attribute || "",
  };
};

const validateIgnoredItem = (item) => {
  if (
    !item ||
    typeof item.key !== "string" ||
    !item.key ||
    typeof item.title !== "string" ||
    !Number.isFinite(item.at)
  ) {
    throw new Error("Invalid ignored listing.");
  }
  return { key: item.key, title: item.title.slice(0, 180), at: item.at };
};

const validateSite = (site) => {
  if (
    !site ||
    typeof site.paused !== "boolean" ||
    !Array.isArray(site.rules) ||
    !Array.isArray(site.ignored)
  ) {
    throw new Error("Invalid site data.");
  }
  const rules = site.rules.map(validateRule);
  if (new Set(rules.map((rule) => rule.id)).size !== rules.length) {
    throw new Error("Duplicate rule IDs.");
  }
  const ignored = site.ignored.map(validateIgnoredItem);
  return {
    paused: site.paused,
    rules,
    ignored: [...new Map(ignored.map((item) => [item.key, item])).values()],
  };
};

export const validateBackup = (data) => {
  if (
    data?.version !== 1 ||
    !data.sites ||
    typeof data.sites !== "object" ||
    Array.isArray(data.sites)
  ) {
    throw new Error("This is not a Seen It backup.");
  }
  const sites = {};
  for (const [host, site] of Object.entries(data.sites)) {
    validateHost(host);
    sites[host] = validateSite(site);
  }
  return { version: 1, sites };
};
