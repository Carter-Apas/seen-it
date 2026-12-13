const cleanText = (value) =>
  String(value || "")
    .replace(/\s+/g, " ")
    .trim();

const canonicalURL = (value, base) => {
  try {
    const url = new URL(value, base);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const host = url.hostname.replace(/^www\./, "");
    const patterns = [
      [/(^|\.)facebook\.com$/, /\/marketplace\/item\/(\d+)/, "marketplace"],
      [/(^|\.)trademe\.co\.nz$/, /\/listing\/(\d+)/, "listing"],
      [/(^|\.)seek\.(co\.nz|com\.au)$/, /\/job\/(\d+)/, "job"],
    ];
    for (const [domain, pattern, kind] of patterns) {
      const match = url.pathname.match(pattern);
      if (domain.test(host) && match) return `${host}/${kind}/${match[1]}`;
    }
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|msclkid|mc_cid|mc_eid)$/i.test(key))
        url.searchParams.delete(key);
    }
    url.searchParams.sort();
    url.pathname = url.pathname.replace(/\/$/, "") || "/";
    return url.href;
  } catch {
    return null;
  }
};

const linkIdentity = (card, rule, base) => {
  const selector = rule.linkSelector || "a[href]";
  const links = card.matches(selector)
    ? [card]
    : [...card.querySelectorAll(selector)];
  const values = new Set();
  for (const link of links) {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) continue;
    const value = canonicalURL(href, base);
    if (value) values.add(value);
    if (values.size > 1) return null;
  }
  return values.size === 1 ? `url:${[...values][0]}` : null;
};

const identity = (card, rule, base) => {
  if (rule.mode === "attribute") {
    const value = card.getAttribute(rule.attribute);
    return value ? `attr:${rule.attribute}:${value}` : null;
  }
  if (rule.mode === "text") {
    const value = cleanText(card.textContent);
    return value ? `text:${value}` : null;
  }
  return linkIdentity(card, rule, base);
};

export { cleanText, canonicalURL, identity };
