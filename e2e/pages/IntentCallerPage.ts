import type { Page } from "@playwright/test";

import { USERS } from "../helpers/config";
import { expect, escapeRegExp } from "../helpers/fixtures";

export interface IntentRequest {
  action: "OPEN" | "LOOKUP";
  data: Record<string, unknown>;
}

export interface LookupReference {
  type: "io.cozy.files";
  id: string;
}

export interface LookupResult {
  files: Record<string, { fileId: string } | null>;
}

/** A caller page on Alice's instance that starts intents the way another app
 * does: it creates the intent over HTTP, opens the service in a frame and
 * posts the data once the service is ready. */
export class IntentCallerPage {
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
  }

  async open(): Promise<void> {
    await this.#page.goto(USERS.alice.appUrl);
    await this.#page.locator("[data-cozy]").waitFor({ state: "attached" });
  }

  /** Starts an OPEN intent: the service opens in a frame of this page. */
  async openFile(fileId: string): Promise<void> {
    await this.#run({ action: "OPEN", data: { id: fileId } }, false);
  }

  /** Checks the frame of the OPEN intent shows `name`, and not `other`. */
  async expectFrameShows(name: string, other: string): Promise<void> {
    const frame = this.#page.frameLocator('[data-testid="intent-service"]');
    await expect(
      frame.getByRole("heading", { name: new RegExp(escapeRegExp(name)) }),
    ).toBeVisible({ timeout: 25_000 });
    await expect(
      frame.getByRole("heading", { name: new RegExp(escapeRegExp(other)) }),
    ).toHaveCount(0);
  }

  /** Starts a LOOKUP intent and resolves with what the service sends back. */
  async lookup(references: LookupReference[]): Promise<LookupResult> {
    const result = await this.#run(
      { action: "LOOKUP", data: { references } },
      true,
    );
    return result as LookupResult;
  }

  async #run(intent: IntentRequest, waitForResult: boolean): Promise<unknown> {
    return this.#page.evaluate(
      async ({ intent, waitForResult, instance }) => {
        const cozy = JSON.parse(
          document.querySelector("[data-cozy]")!.getAttribute("data-cozy")!,
        );
        const response = await fetch(`http://${instance}/intents`, {
          method: "POST",
          credentials: "include",
          headers: {
            Authorization: `Bearer ${cozy.token}`,
            "Content-Type": "application/vnd.api+json",
          },
          body: JSON.stringify({
            data: {
              type: "io.cozy.intents",
              attributes: {
                action: intent.action,
                type: "io.cozy.files",
                data: intent.data,
              },
            },
          }),
        });
        if (!response.ok)
          throw new Error(
            `Intent creation failed: ${response.status}: ${await response.text()}`,
          );
        const { data: created } = await response.json();
        const service = created.attributes.services.find(
          (entry: { slug: string }) => entry.slug === "drive",
        );
        if (!service) throw new Error(`No ${intent.action} service registered`);
        const frame = document.createElement("iframe");
        frame.dataset.testid = "intent-service";
        const origin = new URL(service.href).origin;
        const result = new Promise((resolve) => {
          const handleMessage = (event: MessageEvent): void => {
            if (event.origin !== origin || event.source !== frame.contentWindow)
              return;
            if (event.data.type === `intent-${created.id}:ready`) {
              frame.contentWindow!.postMessage(intent.data, origin);
            } else if (event.data.type === `intent-${created.id}:done`) {
              window.removeEventListener("message", handleMessage);
              resolve(event.data);
            }
          };
          window.addEventListener("message", handleMessage);
        });
        frame.src = service.href;
        document.body.append(frame);
        return waitForResult ? result : undefined;
      },
      { intent, waitForResult, instance: USERS.alice.instance },
    );
  }
}
