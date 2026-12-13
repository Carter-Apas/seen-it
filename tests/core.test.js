import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { canonicalURL, identity } from "../src/shared/identity.js";
import { validateBackup } from "../src/shared/validation.js";
import { mergeBackup } from "../src/background/storage.js";
import { applySiteAction } from "../src/background/site-actions.js";
import { formatBytes } from "../src/popup/usage.js";
import { applyStorageChanges } from "../src/content/stored-site.js";
test("tracking is removed while query-based listing IDs are preserved", () => {
  assert.equal(
    canonicalURL(
      "/view?utm_source=feed&id=12&fbclid=abc#details",
      "https://example.com",
    ),
    "https://example.com/view?id=12",
  );
  assert.notEqual(
    canonicalURL("https://example.com/view?id=12"),
    canonicalURL("https://example.com/view?id=13"),
  );
  assert.equal(canonicalURL("javascript:alert(1)"), null);
});
test("known listing routes keep the same identity across URL variants", () => {
  assert.equal(
    canonicalURL("https://www.facebook.com/marketplace/item/123/?ref=search"),
    "facebook.com/marketplace/123",
  );
  assert.equal(
    canonicalURL("https://www.trademe.co.nz/a/motors/foo/listing/123?bof=test"),
    "trademe.co.nz/listing/123",
  );
  assert.equal(
    canonicalURL("https://www.seek.co.nz/job/123?type=standard"),
    "seek.co.nz/job/123",
  );
  assert.equal(
    canonicalURL("https://fakefacebook.com/marketplace/item/123/?ref=search"),
    "https://fakefacebook.com/marketplace/item/123?ref=search",
  );
});
test("explicit text and attribute identities avoid empty matches", () => {
  const card = {
    textContent: "  Motor\n  15hp ",
    getAttribute: (attr) => (attr === "data-id" ? "42" : null),
  };
  assert.equal(identity(card, { mode: "text" }), "text:Motor 15hp");
  assert.equal(
    identity(card, { mode: "attribute", attribute: "data-id" }),
    "attr:data-id:42",
  );
  assert.equal(
    identity(card, { mode: "attribute", attribute: "missing" }),
    null,
  );
});
test("a group containing multiple listings cannot inherit the first listing identity", () => {
  const link = (href) => ({ getAttribute: () => href });

  const card = {
    matches: () => false,
    querySelectorAll: () => [link("/item/1"), link("/item/2")],
  };
  assert.equal(identity(card, { mode: "link" }, "https://example.com"), null);
  card.querySelectorAll = () => [
    link("/item/1?utm_source=image"),
    link("/item/1?utm_source=title"),
  ];
  assert.equal(
    identity(card, { mode: "link" }, "https://example.com"),
    "url:https://example.com/item/1",
  );
});
test("backup rejects malformed data and prototype keys", () => {
  assert.throws(() => validateBackup({ version: 2, sites: {} }));
  assert.throws(() =>
    validateBackup(JSON.parse('{"version":1,"sites":{"__proto__":{}}}')),
  );
  assert.throws(() =>
    validateBackup({
      version: 1,
      sites: {
        "example.com": {
          paused: false,
          rules: [],
          ignored: [{ key: "url:x", title: "x", at: "yesterday" }],
        },
      },
    }),
  );
  assert.deepEqual(validateBackup({ version: 1, sites: {} }), {
    version: 1,
    sites: {},
  });
});

test("an import keeps ignored listings in the order they were ignored", async () => {
  const data = {
    version: 1,
    sites: {
      "example.com": {
        paused: false,
        rules: [],
        ignored: [
          { key: "url:old", title: "Old", at: 1000 },
          { key: "url:both", title: "Both, earlier", at: 2000 },
          { key: "url:newest", title: "Newest", at: 9000 },
        ],
      },
    },
  };
  const backup = validateBackup({
    version: 1,
    sites: {
      "example.com": {
        paused: false,
        rules: [],
        ignored: [
          { key: "url:from-backup", title: "From backup", at: 500 },
          { key: "url:both", title: "Both, from backup", at: 5000 },
        ],
      },
    },
  });
  const site = mergeBackup(data, backup).sites["example.com"];

  assert.deepEqual(
    site.ignored.map((item) => item.key),
    ["url:from-backup", "url:old", "url:both", "url:newest"],
  );
  assert.equal(
    site.ignored.find((item) => item.key === "url:both").title,
    "Both, from backup",
  );
  await applySiteAction(site, { type: "undo" }, "example.com");
  assert.equal(
    site.ignored.some((item) => item.key === "url:newest"),
    false,
  );
});

test("storage use is shown in readable units", () => {
  assert.equal(formatBytes(1), "1 byte");
  assert.equal(formatBytes(900), "900 bytes");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5.0 MB");
});

test("the extension is not limited by the local storage quota", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../manifest.json", import.meta.url), "utf8"),
  );
  assert.ok(manifest.permissions.includes("unlimitedStorage"));
});

const fakeStorage = (initial = {}) => {
  const store = structuredClone(initial);
  const writes = [];

  const keysOf = (keys) => [keys].flat();

  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) =>
          keys === null
            ? structuredClone(store)
            : Object.fromEntries(
                keysOf(keys)
                  .filter((key) => Object.hasOwn(store, key))
                  .map((key) => [key, structuredClone(store[key])]),
              ),
        set: async (values) => {
          writes.push(...Object.keys(values));
          Object.assign(store, structuredClone(values));
        },
        remove: async (keys) => {
          for (const key of keysOf(keys)) {
            writes.push(`-${key}`);
            delete store[key];
          }
        },
      },
    },
  };
  return { store, writes };
};

let storageInstance = 0;

const freshStorage = () =>
  import(`../src/background/storage.js?instance=${storageInstance++}`);

const listing = (index) => ({
  key: `url:${index}`,
  title: `L${index}`,
  at: index,
});

const listings = (count) =>
  Array.from({ length: count }, (_, index) => listing(index));

test("legacy and per-site data migrate to chunked storage", async () => {
  const { store } = fakeStorage({
    data: {
      version: 1,
      sites: {
        "a.com": { paused: false, rules: [], ignored: listings(2) },
      },
    },
    "site:b.com": { paused: true, rules: [], ignored: listings(501) },
  });
  const storage = await freshStorage();

  assert.deepEqual((await storage.readSite("a.com")).ignored, listings(2));
  assert.deepEqual((await storage.readSite("b.com")).ignored, listings(501));
  assert.deepEqual(Object.keys(store).sort(), [
    "ignored:a.com:0",
    "ignored:b.com:0",
    "ignored:b.com:1",
    "site:a.com",
    "site:b.com",
  ]);
  assert.deepEqual(store["site:b.com"], { paused: true, rules: [], chunks: 2 });
  assert.deepEqual(Object.keys((await storage.readDatabase()).sites).sort(), [
    "a.com",
    "b.com",
  ]);
  delete globalThis.chrome;
});

test("site actions write only the chunks they change", async () => {
  const { store, writes } = fakeStorage({
    "site:big.com": { paused: false, rules: [], ignored: listings(1200) },
  });
  const storage = await freshStorage();

  const act = async (message) => {
    const site = await storage.readSite("big.com");
    await applySiteAction(site, message, "big.com");
    writes.length = 0;
    await storage.writeSite("big.com", site);
    return [...writes];
  };

  assert.deepEqual(
    await act({ type: "ignore", key: "url:new", title: "New" }),
    ["ignored:big.com:2"],
  );
  assert.deepEqual(await act({ type: "restore", key: "url:3" }), [
    "ignored:big.com:0",
  ]);
  assert.deepEqual(await act({ type: "undo" }), ["ignored:big.com:2"]);
  assert.deepEqual(await act({ type: "pause", value: true }), ["site:big.com"]);

  const reloaded = await (await freshStorage()).readSite("big.com");

  assert.deepEqual(
    reloaded.ignored,
    listings(1200).filter((item) => item.key !== "url:3"),
  );
  assert.equal(reloaded.paused, true);
  assert.deepEqual(await act({ type: "clear" }), [
    "site:big.com",
    "-ignored:big.com:0",
    "-ignored:big.com:1",
    "-ignored:big.com:2",
  ]);
  assert.deepEqual(Object.keys(store), ["site:big.com"]);
  delete globalThis.chrome;
});

test("a site whose chunks empty out is rewritten compactly", async () => {
  const { store } = fakeStorage({
    "site:big.com": { paused: false, rules: [], ignored: listings(1500) },
  });
  const storage = await freshStorage();
  const site = await storage.readSite("big.com");

  site.ignored = site.ignored.slice(1000);
  await storage.writeSite("big.com", site);

  assert.equal(store["site:big.com"].chunks, 1);
  assert.deepEqual(store["ignored:big.com:0"], listings(1500).slice(1000));
  assert.equal(Object.hasOwn(store, "ignored:big.com:1"), false);
  assert.deepEqual(
    (await (await freshStorage()).readSite("big.com")).ignored,
    listings(1500).slice(1000),
  );
  delete globalThis.chrome;
});

test("pages follow chunk changes for their own site only", () => {
  const stored = {
    paused: false,
    rules: [],
    chunks: [listings(2), [listing(2)]],
  };

  assert.equal(
    applyStorageChanges(
      stored,
      { "ignored:other.com:0": { newValue: [] } },
      "big.com",
    ),
    false,
  );
  applyStorageChanges(
    stored,
    { "ignored:big.com:1": { newValue: [listing(2), listing(3)] } },
    "big.com",
  );
  assert.deepEqual(stored.chunks.flat(), listings(4));
  applyStorageChanges(
    stored,
    {
      "site:big.com": { newValue: { paused: true, rules: [], chunks: 1 } },
      "ignored:big.com:1": { oldValue: [] },
    },
    "big.com",
  );
  assert.equal(stored.paused, true);
  assert.deepEqual(stored.chunks, [listings(2)]);
});
