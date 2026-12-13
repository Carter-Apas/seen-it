import { cleanText, identity } from "../shared/identity.js";

const segment = (element) => {
  const tag = element.localName;
  for (const attr of ["data-testid", "data-test", "itemprop", "role"]) {
    const value = element.getAttribute(attr);
    if (value) return `${tag}[${attr}="${CSS.escape(value)}"]`;
  }
  const classes = [...element.classList]
    .filter(
      (name) =>
        /^[a-z][a-z_-]{2,40}$/i.test(name) && !/^x[a-z0-9]+$/.test(name),
    )
    .slice(0, 2);
  return tag + classes.map((name) => `.${CSS.escape(name)}`).join("");
};

const listingLink = (target) =>
  target.matches("a[href]")
    ? target
    : target.querySelector(
        'a[href*="/marketplace/item/"],a[href*="/listing/"],a[href*="/job/"]',
      ) || target.querySelector("a[href]");

const linkPattern = (link) => {
  let linkSelector = "a[href]";
  if (link) {
    const url = new URL(link.getAttribute("href"), location.href);
    const known = ["/marketplace/item/", "/listing/", "/job/"].find((prefix) =>
      url.pathname.includes(prefix),
    );
    const directory = url.pathname.slice(
      0,
      url.pathname.replace(/\/$/, "").lastIndexOf("/") + 1,
    );
    const prefix = known || (directory !== "/" ? directory : "");
    if (prefix) linkSelector = `a[href*="${CSS.escape(prefix)}"]`;
  }
  return linkSelector;
};

const learnPattern = (target) => {
  const link = listingLink(target);
  const linkSelector = linkPattern(link);
  let selector = segment(target);
  if (link === target) selector += linkSelector.slice(1);
  else if (link) {
    const steps = [linkSelector];
    for (
      let parent = link.parentElement;
      parent !== target;
      parent = parent.parentElement
    )
      steps.unshift(parent.localName);
    selector += `:has(> ${steps.join(" > ")})`;
  } else if (target.firstElementChild) {
    selector += `:has(> ${segment(target.firstElementChild)})`;
  }
  return { selector, linkSelector, mode: link ? "link" : "text" };
};

const inferCard = (target) => {
  let current = target.closest("a[href]") || target;
  for (
    let depth = 0;
    current?.parentElement && current !== document.body && depth < 10;
    depth++, current = current.parentElement
  ) {
    const peers = [...current.parentElement.children].filter((element) =>
      element.matches(segment(current)),
    );
    const keys = peers
      .map((peer) =>
        identity(
          peer,
          { mode: "link", linkSelector: "a[href]" },
          location.href,
        ),
      )
      .filter(Boolean);
    if (new Set(keys).size > 1) return current;
  }
  return (
    target.closest("article,li,[role=listitem]") ||
    target.closest("a[href]") ||
    target
  );
};

const cardTitle = (card) => {
  const heading = card.querySelector("h1,h2,h3,h4,[role=heading]");
  return (
    cleanText(heading?.textContent || card.textContent).slice(0, 180) ||
    card.querySelector("img")?.alt ||
    "Untitled listing"
  );
};

export { learnPattern, inferCard, cardTitle };
