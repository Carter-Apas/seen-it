# Seen It

**Dismiss once. Browse fresh.**

Dismiss a listing once and hide it when it turns up again. A local-first Chrome extension for repeating cards: classifieds, jobs, search results, and other lists.

## Install

Requires Node.js 22 or newer to build and Chrome 105 or newer to run.

```sh
git clone https://github.com/Carter-Apas/seen-it.git
cd seen-it
nvm use
npm ci
npm run build
```

If you do not use nvm, use your installed Node.js 22+ and skip `nvm use`.

1. Open `chrome://extensions` and switch on **Developer mode**.
2. Choose **Load unpacked** and select this folder (the folder containing `manifest.json`).
3. Pin **Seen It** from Chrome’s extensions menu.
4. Open a listing page, open the extension, and select **Enable here & pick an item**. Grant access to that site.
5. Click one item. Use **Larger card** or **Smaller card** until the outline covers that whole item. Its structure becomes the pattern; dashed outlines preview matching items across the page, even in different rows or containers.
6. Check the card count and example identity, then select **Use this pattern**. Each matching item gets a **− Ignore** button, including items loaded later.

The build bundles the source modules into `dist/`. Load the **repository root**, not `dist/`, because `manifest.json` stays at the root. After changing source files, run `npm run build`, reload the extension in `chrome://extensions`, and refresh the website tabs.

Upgrading the original DOM Ignorer prototype in the same folder preserves the extension’s local data. Its existing backup files still import into Seen It. Export a backup before moving the extension to a different folder or reinstalling it, since Chrome can assign a different extension ID.

## Matching

Patterns belong to the exact hostname. They describe an item’s structure and listing-link format, without anchoring it to the selected item’s parent container. An ignored identity is shared by all patterns on that hostname, so the same listing can be hidden in multiple result layouts. Subdomains have separate settings.

Existing rules from the original set picker keep their saved selectors. Pick an item again to create a pattern that works across containers, then remove the old rule. Your ignored listings are retained.

- **Listing link** (default): remembers a normalized URL. Common tracking parameters and fragments are removed; other query parameters are retained because they may contain IDs.
- Facebook Marketplace `/marketplace/item/ID`, Trade Me `/listing/ID`, and Seek `/job/ID` URLs use their listing IDs. This is URL support, not a guarantee of compatibility with every live site layout.
- **Card attribute / ID**: remembers a chosen attribute on the card, such as `data-id`. Use a stable listing ID, not a position in the list.
- **Exact card text**: works without links. Any change in text creates a new identity; identical text is treated as the same item.

Use **Matching settings** in the picker to change the card or link selector. The popup’s **Item patterns** section lets you edit saved patterns. Prefer stable attributes and listing-link patterns. Automatically inferred selectors may need adjusting after a site redesign or when switching item layouts.

The preview displays distinct identities: if many unrelated cards share one identity, narrow the link selector to the listing link (rather than a seller or category link) before saving. Cards with no identity are left visible. Nothing is ignored until you click its Ignore button.

## Controls and data

- **Undo last**, individual **Restore**, and **Restore all** recover ignored listings.
- **Pause** reveals listings and removes Ignore controls for that site. Resume to reapply rules.
- Removing a pattern stops that rule; ignored identities remain available to other patterns.
- **Saved sites** lets you manage data for sites that are not currently open.
- Export/import backs up all rules and ignored identities. Import merges by rule ID and listing identity; incoming entries win conflicts. Access to new sites still needs to be granted from their tabs.

Data stays in `chrome.storage.local`: hostnames, selectors, listing identities, a short title, and the time ignored. No server, analytics, or third-party requests. Backups contain this same data. The extension requests `unlimitedStorage`, which shows no install warning, so a long ignored list never hits Chrome’s local storage quota (5 MB before Chrome 114, 10 MB after). The popup shows how much data is stored on this device. Write failures are still shown without hiding the listing. Uninstalling the extension removes its local data.

Site access uses [Chrome’s optional permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions) and [registered content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts). It is requested per site and persists for subsequent visits. Revoke access through Chrome’s extension settings; refresh existing tabs to remove already injected controls.

## Try locally

After building the extension:

```sh
npm run demo
```

Open `http://127.0.0.1:4173`, enable the extension there, and select a card. The demo can append cards, repeat an ignored identity, and recycle an existing DOM card for a new listing. Reload to check persistence.

## Development and checks

Vanilla JavaScript with ES modules, Manifest V3, and no runtime dependencies. esbuild bundles the background worker, content script, and popup separately. Generated bundles are ignored by Git.

| Location           | Responsibility                                                                |
| ------------------ | ----------------------------------------------------------------------------- |
| `src/shared/`      | Listing identities, backup validation, messages, and script paths             |
| `src/background/`  | Serialized message handling, site actions, storage, and script registration   |
| `src/content/`     | Pattern inference, picker, filtering, overlay controls, and clipping geometry |
| `src/popup/`       | Popup orchestration, ignored-list rendering, and rule editing                 |
| `public/`          | Popup HTML and CSS                                                            |
| `scripts/build.js` | Three browser bundles written to `dist/`                                      |
| `tests/`           | Identity/backup unit tests and unpacked-extension browser regressions         |
| `demo/`            | Local listing playground and server                                           |

Internal DOM attribute names retain the prototype prefix to keep saved selectors compatible. User-facing branding, package metadata, and new backup filenames use Seen It.

ESLint directly extends the JavaScript preset from [`Carter-Apas/eslint-config`](https://github.com/Carter-Apas/eslint-config), published as `@cartercree/eslint-config`. The local config only declares the Chrome global and generated-file exclusions; it does not weaken the preset’s rules. Prettier handles formatting, using the preset’s built-in Prettier compatibility.

| Command                | Purpose                                          |
| ---------------------- | ------------------------------------------------ |
| `npm run build`        | Bundle the extension                             |
| `npm run lint`         | Check all JavaScript with zero warnings allowed  |
| `npm run lint:fix`     | Apply available ESLint fixes                     |
| `npm run format`       | Format source, styles, markup, and documentation |
| `npm run format:check` | Verify formatting without writing files          |
| `npm test`             | Build and run unit and browser tests             |
| `npm run check`        | Lint, verify formatting, build, and test         |

Install the test browser once, then run the full checks:

```sh
npx playwright install chromium
npm run check
```

The tests cover identity normalization, backups, cross-container patterns, scrolling/clipping, persistence, query changes, and concurrent storage writes. They run a real unpacked extension against the local demo. The test copy of the manifest pre-grants access to the demo hostname; Chrome’s permission prompt is a manual check. They do not test logged-in Facebook, Trade Me, or Seek pages. GitHub Actions runs the same checks on pushes and pull requests.

## MVP boundaries

- Hides rendered elements with CSS; does not prevent fetching or initial rendering. A brief flash is possible.
- Watches DOM changes, including infinite scrolling and reused cards. Page layout may preserve blank grid slots depending on the container selected.
- Only the top-level document is supported. Iframes, shadow-root listings, browser pages, the Chrome Web Store, and file URLs are not supported.
- Matching is exact, not fuzzy. Relisted items with new IDs are new listings.
- Ignore buttons live in a separate overlay outside the site’s cards, without changing their children or CSS positioning. They scroll with the document; inside nested scrolling areas they disappear during scrolling and return once scrolling settles, clipped to the container.
- Link matching requires exactly one distinct listing URL per card. Containers holding multiple listing URLs are left visible, even if one contained listing is ignored. Use a more specific link selector if a card includes seller or category links.
- Picker inference is a starting point, not a universal site adapter. Check its preview before saving.
