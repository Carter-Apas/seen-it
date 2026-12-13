import { cardTitle } from "./patterns.js";
import { controlGeometry } from "./geometry.js";

import { identity } from "../shared/identity.js";

export const createControls = ({ onIgnore, onRefresh, notify }) => {
  const controls = new Map();
  let nestedScrollTimer;
  let nestedScrolling = false;
  const controlsHost = document.createElement("dom-ignorer-controls");
  controlsHost.style.cssText =
    "all:initial!important;position:absolute!important;top:0!important;left:0!important;width:0!important;height:0!important;overflow:visible!important;pointer-events:none!important;z-index:2147483646!important;";
  const controlsShadow = controlsHost.attachShadow({ mode: "open" });

  document.documentElement.append(controlsHost);

  const render = (matches) => {
    const active = new Set();
    for (const match of matches) {
      const { card } = match;
      if (card.closest('[data-dom-ignorer-hidden="true"]')) continue;
      active.add(card);
      let control = controls.get(card);
      if (control && control.host.parentNode !== controlsShadow) {
        control.host.remove();
        controls.delete(card);
        control = null;
      }
      if (!control) {
        const controlHost = document.createElement("dom-ignorer-control");
        controlHost.style.cssText =
          "all:initial!important;display:block!important;position:absolute!important;overflow:hidden!important;pointer-events:none!important;";
        const controlShadow = controlHost.attachShadow({ mode: "open" });
        controlShadow.innerHTML = `<style>
          .dismiss { position:absolute; top:4px; right:4px; pointer-events:auto; box-sizing:border-box; margin:0; padding:4px 8px; border:1px solid #283a3226; border-radius:4px; background:#35674b; color:#f8f7f2; font:12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; cursor:pointer; }
          .dismiss:hover { background:#283a32; } .dismiss:focus-visible { outline:2px solid #35674b; outline-offset:2px; } .dismiss:disabled { opacity:.45; cursor:default; }
        </style><button class="dismiss" type="button">− Ignore</button>`;
        const button = controlShadow.querySelector("button");
        control = { host: controlHost, button, match };
        button.addEventListener("pointerdown", (event) =>
          event.stopPropagation(),
        );
        button.onclick = async (event) => {
          event.preventDefault();
          event.stopPropagation();
          const key = identity(card, control.match.rule, location.href);
          if (!key) {
            onRefresh();
            return;
          }
          button.disabled = true;
          try {
            await onIgnore(key, cardTitle(card));
          } catch (error) {
            button.disabled = false;
            notify(error.message);
          }
        };
        controlsShadow.append(controlHost);
        controls.set(card, control);
      }
      control.match = match;
      const label = `Ignore ${cardTitle(card)}`;
      if (control.button.getAttribute("aria-label") !== label)
        control.button.setAttribute("aria-label", label);
    }
    for (const [card, control] of controls) {
      if (active.has(card)) continue;
      control.host.remove();
      controls.delete(card);
    }
    layoutControls();
  };

  const layoutControls = () => {
    for (const [card, control] of controls) {
      const properties = controlGeometry(card, nestedScrolling);
      for (const [property, value] of Object.entries(properties)) {
        if (control.host.style.getPropertyValue(property) !== value)
          control.host.style.setProperty(property, value, "important");
      }
    }
  };

  const pauseForScroll = () => {
    nestedScrolling = true;
    for (const control of controls.values())
      control.host.style.setProperty("visibility", "hidden", "important");
    clearTimeout(nestedScrollTimer);
    nestedScrollTimer = setTimeout(() => {
      nestedScrolling = false;
      layoutControls();
    }, 120);
  };

  return { host: controlsHost, render, layout: layoutControls, pauseForScroll };
};
