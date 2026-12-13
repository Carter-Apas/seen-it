const isInvisible = (style) =>
  style.visibility === "hidden" ||
  style.visibility === "collapse" ||
  Number(style.opacity) === 0;

const clipToParent = (clipped, parent, style) => {
  const bounds = parent.getBoundingClientRect();
  if (/hidden|clip|auto|scroll/.test(style.overflowX)) {
    clipped.left = Math.max(clipped.left, bounds.left + parent.clientLeft);
    clipped.right = Math.min(
      clipped.right,
      bounds.left + parent.clientLeft + parent.clientWidth,
    );
  }
  if (/hidden|clip|auto|scroll/.test(style.overflowY)) {
    clipped.top = Math.max(clipped.top, bounds.top + parent.clientTop);
    clipped.bottom = Math.min(
      clipped.bottom,
      bounds.top + parent.clientTop + parent.clientHeight,
    );
  }
};

const clippingBounds = (card, rect) => {
  const clipped = {
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    left: rect.left,
  };
  let visible = true;
  for (
    let parent = card;
    parent && parent !== document.documentElement;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent);
    if (isInvisible(style)) {
      visible = false;
    }
    if (parent !== card) {
      clipToParent(clipped, parent, style);
    }
  }
  return { clipped, visible };
};

const isOwnUI = (element) => element.localName.startsWith("dom-ignorer-");

const pageElementAt = (x, y) =>
  document.elementsFromPoint(x, y).find((element) => !isOwnUI(element));

const occluder = (element, card) => {
  for (
    let node = element;
    node && !node.contains(card);
    node = node.parentElement
  ) {
    if (/fixed|sticky/.test(getComputedStyle(node).position)) return node;
  }
  return element;
};

const buttonProbe = (clipped) => {
  if (clipped.bottom <= clipped.top || clipped.right <= clipped.left)
    return null;
  const x = Math.min(
    Math.max(clipped.right - 12, clipped.left),
    innerWidth - 1,
  );
  const y = Math.max(clipped.top, 0) + 1;
  if (x < 0 || y >= innerHeight || y >= clipped.bottom) return null;
  return { x, y };
};

const clipToOccluders = (card, clipped) => {
  for (let attempt = 0; attempt < 4; attempt++) {
    const probe = buttonProbe(clipped);
    if (!probe) return;
    const top = pageElementAt(probe.x, probe.y);
    if (!top || card.contains(top) || top.contains(card)) return;
    const bottom = occluder(top, card).getBoundingClientRect().bottom;
    if (bottom <= clipped.top) return;
    clipped.top = bottom;
  }
};

export const controlGeometry = (card, scrolling) => {
  const rect = card.getBoundingClientRect();
  const { clipped, visible: ancestorsVisible } = clippingBounds(card, rect);
  if (ancestorsVisible && !scrolling) clipToOccluders(card, clipped);
  const visible =
    card.isConnected &&
    rect.width > 0 &&
    rect.height > 0 &&
    !scrolling &&
    ancestorsVisible &&
    clipped.right > clipped.left &&
    clipped.bottom > clipped.top;
  return {
    left: `${rect.left + scrollX}px`,
    top: `${rect.top + scrollY}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    visibility: visible ? "visible" : "hidden",
    "clip-path": `inset(${Math.max(0, clipped.top - rect.top)}px ${Math.max(0, rect.right - clipped.right)}px ${Math.max(0, rect.bottom - clipped.bottom)}px ${Math.max(0, clipped.left - rect.left)}px)`,
  };
};
