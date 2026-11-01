import { expect, test } from "@playwright/test";

test("focus restoration uses the same modal scope and eligibility as movement", async ({
  page,
}) => {
  // Keep the app bootstrap out of this isolated focus-helper check.
  await page.route("**/src/main.tsx*", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  await page.goto("/");
  const result = await page.evaluate(async () => {
    document.body.innerHTML = `
      <button data-focus="outside">outside</button>
      <section data-focus-scope>
        <button data-focus="disabled" disabled>disabled</button>
        <button data-focus="inside">inside</button>
      </section>`;
    const modulePath = "/src/lib/" + "remote.ts";
    const { focusById } = (await import(modulePath)) as {
      focusById: (id?: string) => void;
    };
    focusById("disabled");
    const ineligible = document.activeElement?.getAttribute("data-focus");
    focusById("inside");
    focusById("outside");
    const scoped = document.activeElement?.getAttribute("data-focus");
    return { ineligible, scoped };
  });
  expect(result).toEqual({ ineligible: null, scoped: "inside" });
});
