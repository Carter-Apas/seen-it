import { startContent } from "./engine.js";

if (!globalThis.__domIgnorerLoaded) {
  globalThis.__domIgnorerLoaded = true;
  startContent();
}
