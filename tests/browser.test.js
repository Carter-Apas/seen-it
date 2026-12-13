import { chromium, expect } from "@playwright/test";

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { startDemo } from "../demo/server.js";

test(
  "unpacked extension: item patterns across containers, dynamic cards, persistence, undo, and backups",
  { timeout: 90000 },
  async () => {
    const temporary = await mkdtemp(join(tmpdir(), "seen-it-test-"));
    const root = fileURLToPath(new URL("../", import.meta.url));
    const server = await startDemo(0);
    let context;
    try {
      const manifest = JSON.parse(
        await readFile(join(root, "manifest.json"), "utf8"),
      );
      manifest.host_permissions = ["http://127.0.0.1/*"];
      await writeFile(
        join(temporary, "manifest.json"),
        JSON.stringify(manifest),
      );
      for (const directory of ["dist", "public"])
        await cp(join(root, directory), join(temporary, directory), {
          recursive: true,
        });
      context = await chromium.launchPersistentContext(
        join(temporary, "profile"),
        {
          channel: "chromium",
          headless: true,
          args: [
            `--disable-extensions-except=${temporary}`,
            `--load-extension=${temporary}`,
          ],
        },
      );
      context.setDefaultTimeout(10000);
      const worker =
        context.serviceWorkers()[0] ||
        (await context.waitForEvent("serviceworker"));
      const extensionId = new URL(worker.url()).host;
      const page = await context.newPage();
      const failures = [];
      page.on("pageerror", (error) => failures.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      await page.evaluate(() => {
        const listings = document.getElementById("listings");
        const secondRow = document.createElement("section");
        secondRow.id = "another-container";
        secondRow.style.cssText =
          "display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:24px";
        secondRow.append(...[...listings.children].slice(3));
        listings.after(secondRow);
        const unrelated = listings.firstElementChild.cloneNode(true);
        unrelated.id = "unrelated";
        unrelated.dataset.id = "help";
        unrelated.querySelector("a").href = "/help/1";
        unrelated.querySelector("h2").textContent = "Help with buying";
        secondRow.after(unrelated);
      });
      const originalCard = await page
        .locator("article")
        .first()
        .evaluate((card) => card.outerHTML);
      await worker.evaluate(async () => {
        const tab = (await chrome.tabs.query({})).find((tab) =>
          tab.url?.startsWith("http://127.0.0.1"),
        );
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["dist/content.js"],
        });
        await chrome.tabs.sendMessage(tab.id, { type: "pick" });
      });
      const ui = page.locator("dom-ignorer-ui");
      await page.locator("article h2").first().click();
      await expect(ui.locator("#count")).toContainText(
        "6 cards · 6 distinct identities",
      );
      await expect(
        page.locator('#another-container [data-dom-ignorer-preview="true"]'),
      ).toHaveCount(3);
      await expect(page.locator("#unrelated")).not.toHaveAttribute(
        "data-dom-ignorer-preview",
        "true",
      );
      await ui.getByRole("button", { name: "Use this pattern" }).click();
      const dismissButtons = page.locator("dom-ignorer-control .dismiss");
      await expect(dismissButtons).toHaveCount(6);
      assert.equal(
        await page
          .locator("article")
          .first()
          .evaluate((card) => card.outerHTML),
        originalCard,
      );
      await expect(page.locator("article").first()).toHaveCSS(
        "position",
        "static",
      );
      assert.match(
        await dismissButtons
          .first()
          .evaluate((button) => getComputedStyle(button).fontFamily),
        /Segoe UI/,
      );
      const scrolling = await page.evaluate(() => {
        const card = document.querySelector("article");
        const control = document
          .querySelector("dom-ignorer-controls")
          .shadowRoot.querySelector("dom-ignorer-control");
        const button = control.shadowRoot.querySelector("button");

        const offset = () => {
          const cardRect = card.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          return {
            top: buttonRect.top - cardRect.top,
            right: cardRect.right - buttonRect.right,
            buttonTop: buttonRect.top,
          };
        };

        const before = offset();
        window.scrollTo(0, card.getBoundingClientRect().top + 50);
        const down = offset();
        window.scrollTo(0, 20);
        const up = offset();
        window.scrollTo(0, 0);
        const container = document.getElementById("listings");
        container.style.height = "140px";
        container.style.overflow = "auto";
        container.style.gridAutoRows = "280px";
        container.scrollTop = 60;
        const nestedScroll = container.scrollTop;
        container.dispatchEvent(new Event("scroll"));
        const hiddenDuringScroll =
          getComputedStyle(control).visibility === "hidden";
        return {
          before,
          down,
          up,
          nestedScroll,
          hiddenDuringScroll,
          sameButton: control.shadowRoot.querySelector("button") === button,
        };
      });
      for (const position of [scrolling.down, scrolling.up]) {
        assert.equal(position.top, scrolling.before.top);
        assert.equal(position.right, scrolling.before.right);
      }
      assert.ok(
        scrolling.down.buttonTop < 0,
        "button must scroll offscreen with the top of its card",
      );
      assert.equal(scrolling.nestedScroll, 60);
      assert.equal(
        scrolling.hiddenDuringScroll,
        true,
        "controls must not trail items during nested scrolling",
      );
      assert.equal(scrolling.sameButton, true);
      await expect(page.locator("dom-ignorer-control").first()).toHaveCSS(
        "visibility",
        "visible",
      );
      assert.equal(
        await page.evaluate(() => {
          const overlay = document.querySelector("dom-ignorer-controls");
          const button = overlay.shadowRoot
            .querySelector("dom-ignorer-control")
            .shadowRoot.querySelector("button");
          const rect = button.getBoundingClientRect();
          return (
            document.elementFromPoint(rect.left + 10, rect.top + 10) !== overlay
          );
        }),
        true,
        "controls must remain clipped to the nested scroll container",
      );
      await page.evaluate(() => {
        const container = document.getElementById("listings");
        container.scrollTop = 0;
        container.style.removeProperty("height");
        container.style.removeProperty("overflow");
        container.style.removeProperty("grid-auto-rows");
      });
      await expect(page.locator("dom-ignorer-control").first()).toHaveCSS(
        "visibility",
        "visible",
      );
      const underHeader = await page.evaluate(async () => {
        const frame = () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );

        const header = document.querySelector("header");
        header.style.cssText =
          "position:sticky;top:0;z-index:10;background:#fff;max-width:none";
        const card = document.querySelector("article");
        const overlay = document.querySelector("dom-ignorer-controls");
        const button = overlay.shadowRoot
          .querySelector("dom-ignorer-control")
          .shadowRoot.querySelector("button");

        const buttonPoint = () => {
          const rect = button.getBoundingClientRect();
          return [rect.left + rect.width / 2, rect.top + rect.height / 2];
        };

        window.scrollTo(
          0,
          scrollY +
            card.getBoundingClientRect().top -
            header.getBoundingClientRect().height +
            30,
        );
        await frame();
        const [x, y] = buttonPoint();
        const covered = document.elementFromPoint(x, y);
        const result = {
          buttonUnderHeader: y < header.getBoundingClientRect().bottom,
          headerOnTop: covered !== overlay && header.contains(covered),
        };
        window.scrollTo(0, scrollY + card.getBoundingClientRect().top - 200);
        await frame();
        result.visibleBelowHeader =
          document.elementFromPoint(...buttonPoint()) === overlay;
        header.style.cssText = "";
        window.scrollTo(0, 0);
        await frame();
        return result;
      });
      assert.equal(underHeader.buttonUnderHeader, true);
      assert.equal(
        underHeader.headerOnTop,
        true,
        "controls must pass behind sticky page headers",
      );
      assert.equal(
        underHeader.visibleBelowHeader,
        true,
        "controls must reappear once their card clears the header",
      );
      await page.getByRole("button", { name: /Ignore .*Yamaha/ }).click();
      await expect(page.locator('article[data-id="1"]')).toBeHidden();
      await page
        .getByRole("button", { name: "Repeat the first listing" })
        .click();
      await page.evaluate(() => {
        const newContainer = document.createElement("section");
        newContainer.id = "loaded-later";
        newContainer.append(
          document.getElementById("listings").lastElementChild,
        );
        document.querySelector("main").append(newContainer);
      });
      await expect(
        page.locator('article[data-id="1"][data-dom-ignorer-hidden="true"]'),
      ).toHaveCount(2);
      await expect(page.locator("#loaded-later article")).toBeHidden();
      await page
        .getByRole("button", { name: "Replace first card’s listing" })
        .click();
      await expect(page.locator("article").first()).toBeVisible();
      await page.getByRole("button", { name: "Load more listings" }).click();
      await expect(page.locator("article")).toHaveCount(11);
      await expect(page.locator("#unrelated")).not.toHaveAttribute(
        "data-dom-ignorer-hidden",
        "true",
      );

      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${extensionId}/public/popup.html`);
      await popup.getByText("Saved sites", { exact: true }).click();
      await popup
        .getByRole("button", { name: "127.0.0.1", exact: true })
        .click();
      await expect(popup.locator("#count")).toHaveText("1");
      await expect(popup.locator("#usage")).toHaveText(
        /^Stored on this device: \d+(\.\d)? (bytes|KB)$/,
      );
      await popup.getByRole("button", { name: "Pause", exact: true }).click();
      await expect(page.locator('article[data-id="1"]')).toBeVisible();
      await expect(dismissButtons).toHaveCount(0);
      await expect(
        page.locator('[data-dom-ignorer-positioned="true"]'),
      ).toHaveCount(0);
      await popup.getByRole("button", { name: "Resume", exact: true }).click();
      await expect(page.locator('article[data-id="1"]')).toBeHidden();
      await popup.evaluate(async () => {
        await chrome.runtime.sendMessage({ type: "enable", host: "127.0.0.1" });
        await chrome.runtime.sendMessage({
          type: "saveRule",
          host: "127.0.0.1",
          rule: {
            id: "broad-pattern",
            name: "Broad pattern regression",
            selector: "main, article.listing",
            mode: "link",
            linkSelector: 'a[href*="/item/"]',
            attribute: "",
          },
        });
      });
      await page.reload();
      await expect(page.locator('article[data-id="1"]')).toBeHidden();
      await expect(page.locator('article[data-id="2"]')).toBeVisible();
      await expect(page.locator("main")).not.toHaveAttribute(
        "data-dom-ignorer-hidden",
        "true",
      );

      await page.evaluate(() => {
        history.pushState({}, "", "/?q=different-motors");
        const template = document.querySelector('article[data-id="2"]');
        const replacements = [1, 201, 202].map((id) => {
          const card = template.cloneNode(true);
          card.dataset.id = String(id);
          card.querySelector("a").href = `/item/${id}`;
          card.querySelector("h2").textContent = `Changed query result ${id}`;
          return card;
        });
        document.getElementById("listings").replaceChildren(...replacements);
      });
      await expect(page.locator('article[data-id="1"]')).toBeHidden();
      await expect(page.locator('article[data-id="201"]')).toBeVisible();
      await expect(page.locator('article[data-id="202"]')).toBeVisible();
      await expect(page.locator("main")).not.toHaveAttribute(
        "data-dom-ignorer-hidden",
        "true",
      );
      await expect(dismissButtons).toHaveCount(2);
      await expect(page.locator("article dom-ignorer-control")).toHaveCount(0);

      await popup.getByRole("button", { name: "Undo last" }).click();
      await expect(page.locator('article[data-id="1"]')).toBeVisible();
      const responses = await popup.evaluate(async () =>
        Promise.all(
          Array.from({ length: 12 }, (_, index) =>
            chrome.runtime.sendMessage({
              type: "ignore",
              host: "127.0.0.1",
              key: `test:${index}`,
              title: `Test ${index}`,
            }),
          ),
        ),
      );
      assert.ok(responses.every((response) => response.ok));
      const backup = await popup.evaluate(
        async () =>
          (await chrome.runtime.sendMessage({ type: "export" })).value,
      );
      assert.equal(backup.sites["127.0.0.1"].ignored.length, 12);
      const imported = await popup.evaluate(
        async (data) => chrome.runtime.sendMessage({ type: "import", data }),
        backup,
      );
      assert.equal(imported.ok, true);
      const invalid = await popup.evaluate(async () =>
        chrome.runtime.sendMessage({ type: "import", data: { version: 77 } }),
      );
      assert.equal(invalid.ok, false);
      await popup.reload();
      await popup.getByText("Saved sites", { exact: true }).click();
      await popup
        .getByRole("button", { name: "127.0.0.1", exact: true })
        .click();
      await expect(popup.locator("#count")).toHaveText("12");
      await popup.locator("#search").fill("Test 11");
      await expect(popup.locator("#ignored li")).toHaveCount(1);
      await popup
        .getByRole("button", { name: "Restore Test 11", exact: true })
        .click();
      await expect(popup.locator("#count")).toHaveText("11");
      assert.deepEqual(failures, []);
    } catch (error) {
      for (const [index, page] of (context?.pages() || []).entries()) {
        await page
          .screenshot({
            path: join(root, `test-results/failure-${index}.png`),
            fullPage: true,
          })
          .catch(() => {});
      }
      throw error;
    } finally {
      await context?.close();
      await new Promise((resolve) => server.close(resolve));
      await rm(temporary, { recursive: true, force: true });
    }
  },
);
