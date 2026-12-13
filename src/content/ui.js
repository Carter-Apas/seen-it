import styles from "./ui.css";

export const createUI = ({ onRestore }) => {
  let toastTimer;
  const host = document.createElement("dom-ignorer-ui");
  host.style.cssText =
    "all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>${styles}</style><div id="outline"></div><section id="panel" hidden aria-label="Choose an item pattern"></section><div id="toast" role="status" hidden></div>`;
  const sheet = document.createElement("style");
  sheet.textContent =
    '[data-dom-ignorer-hidden="true"] { display:none!important; } [data-dom-ignorer-preview="true"] { outline:2px dashed #35674b!important; outline-offset:-2px!important; }';
  document.documentElement.append(sheet, host);
  const panel = shadow.getElementById("panel");
  const outline = shadow.getElementById("outline");
  const toast = shadow.getElementById("toast");

  const notify = (message, undoKey) => {
    clearTimeout(toastTimer);
    toast.replaceChildren(document.createTextNode(message));
    if (undoKey) {
      const button = document.createElement("button");
      button.textContent = "Undo";
      button.onclick = async () => {
        try {
          await onRestore(undoKey);
          toast.hidden = true;
        } catch (error) {
          notify(error.message);
        }
      };
      toast.append(button);
    }
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 7000);
  };

  return { host, sheet, panel, outline, notify };
};
