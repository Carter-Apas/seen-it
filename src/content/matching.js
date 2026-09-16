import { identity } from "../shared/identity.js";

const matchRule = (rule, excluded) => {
  const entries = [];
  let missingIdentity = false;
  for (const card of document.querySelectorAll(rule.selector)) {
    if (
      excluded.some((element) => card === element || card.contains(element))
    ) {
      continue;
    }
    const key = identity(card, rule, location.href);
    if (key) {
      entries.push({ card, key, rule });
    } else {
      missingIdentity = true;
    }
  }
  return { entries, missingIdentity };
};

export const collectMatches = (site, excluded) => {
  const matches = new Map();
  const hidden = new Set();
  const errors = [];
  const ignored = new Set(site.ignored.map((item) => item.key));
  for (const rule of site.rules) {
    try {
      const result = matchRule(rule, excluded);
      if (result.missingIdentity) {
        errors.push(
          `“${rule.name}”: some matches have missing or multiple identities and were left visible. Check the item and link selectors.`,
        );
      }
      for (const entry of result.entries) {
        if (ignored.has(entry.key)) {
          hidden.add(entry.card);
        } else if (!matches.has(entry.card)) {
          matches.set(entry.card, entry);
        }
      }
    } catch {
      errors.push(`“${rule.name}” has an invalid selector.`);
    }
  }
  return { matches: [...matches.values()], hidden, errors };
};

export const applyHidden = (previous, next) => {
  for (const card of previous) {
    if (!next.has(card)) {
      card.removeAttribute("data-dom-ignorer-hidden");
    }
  }
  for (const card of next) {
    if (card.getAttribute("data-dom-ignorer-hidden") !== "true") {
      card.setAttribute("data-dom-ignorer-hidden", "true");
    }
  }
};
