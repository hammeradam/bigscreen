import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
const file = "native/CineSphere.Direct/res/provider-input.js";
test("native provider cursor maps view coordinates and clicks real DOM controls", async ({
  page,
}) => {
  await page.setContent(
    '<button style="position:fixed;left:100px;top:100px;width:200px;height:100px" onclick="this.dataset.clicked=\'yes\'"><span>Resume</span></button>',
  );
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  const result = await page.evaluate(
    ({ source }) => {
      const click = Function("return " + source)();
      return click(200, 150, innerWidth, innerHeight);
    },
    { source },
  );
  expect(result).toBe("Selected: Resume");
  await expect(page.locator("button")).toHaveAttribute("data-clicked", "yes");
});
test("native provider cursor does not claim to click inaccessible cross-origin frames", async ({
  page,
}) => {
  await page.route("https://other.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<button>Play</button>" }),
  );
  await page.goto("/");
  await page.setContent(
    '<iframe src="https://other.test/player" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>',
  );
  await expect(
    page.frameLocator("iframe").getByRole("button", { name: "Play" }),
  ).toBeVisible();
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  const result = await page.evaluate(
    ({ source }) =>
      Function("return " + source)()(100, 100, innerWidth, innerHeight),
    { source },
  );
  expect(result).toContain("Cross-origin frame");
});

test("native cursor movement reveals player controls through mousemove", async ({
  page,
}) => {
  await page.setContent(
    '<div id="player" style="position:fixed;inset:0" onmousemove="this.dataset.hovered=event.clientX+\',\'+event.clientY"></div>',
  );
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  const result = await page.evaluate(
    ({ source }) =>
      Function("return " + source)()(300, 250, innerWidth, innerHeight, "move"),
    { source },
  );
  expect(result).toBe("Cursor moved");
  await expect(page.locator("#player")).toHaveAttribute(
    "data-hovered",
    "300,250",
  );
});

test("native cursor movement crosses an open shadow root exactly once", async ({
  page,
}) => {
  await page.setContent(
    '<div id="host" style="position:fixed;left:100px;top:100px;width:200px;height:100px"></div>',
  );
  await page.evaluate(() => {
    const host = document.getElementById("host")!;
    const root = host.attachShadow({ mode: "open" });
    const button = document.createElement("button");
    button.textContent = "Play";
    button.style.cssText =
      "position:absolute;left:100px;top:100px;width:200px;height:100px";
    root.append(button);
    const events = { pointer: 0, mouse: 0, innerPointer: 0, innerMouse: 0 };
    host.addEventListener("pointermove", () => events.pointer++);
    host.addEventListener("mousemove", () => events.mouse++);
    button.addEventListener("pointermove", () => events.innerPointer++);
    button.addEventListener("mousemove", () => events.innerMouse++);
    (window as unknown as { shadowEvents: typeof events }).shadowEvents =
      events;
  });
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  const result = await page.evaluate(
    ({ source }) =>
      Function("return " + source)()(300, 250, innerWidth, innerHeight, "move"),
    { source },
  );
  expect(result).toBe("Cursor moved");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { shadowEvents: Record<string, number> })
            .shadowEvents,
      ),
    )
    .toEqual({ pointer: 1, mouse: 1, innerPointer: 1, innerMouse: 1 });
});

test("native cursor supplies coordinates for custom seek controls", async ({
  page,
}) => {
  await page.setContent(
    '<div id="seek" style="position:fixed;left:100px;top:100px;width:300px;height:100px" onclick="this.dataset.x=event.clientX">Seek</div>',
  );
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  await page.evaluate(
    ({ source }) =>
      Function("return " + source)()(250, 150, innerWidth, innerHeight),
    { source },
  );
  await expect(page.locator("#seek")).toHaveAttribute("data-x", "250");
});
test("native cursor sets a range at the pointed value and fires input/change", async ({
  page,
}) => {
  await page.setContent(
    '<input id="range" type="range" min="0" max="100" step="10" value="0" style="position:fixed;left:100px;top:100px;width:200px;height:50px;margin:0" oninput="this.dataset.input=\'yes\'" onchange="this.dataset.changed=\'yes\'">',
  );
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  await page.evaluate(
    ({ source }) =>
      Function("return " + source)()(250, 125, innerWidth, innerHeight),
    { source },
  );
  await expect(page.locator("#range")).toHaveValue("80");
  await expect(page.locator("#range")).toHaveAttribute("data-input", "yes");
  await expect(page.locator("#range")).toHaveAttribute("data-changed", "yes");
});
test("native cursor toggles checkboxes once", async ({ page }) => {
  await page.setContent(
    '<input id="toggle" type="checkbox" style="position:fixed;left:100px;top:100px;width:100px;height:100px;margin:0">',
  );
  const source = (await readFile(file, "utf8")).trim().replace(/;$/, "");
  await page.evaluate(
    ({ source }) =>
      Function("return " + source)()(150, 150, innerWidth, innerHeight),
    { source },
  );
  await expect(page.locator("#toggle")).toBeChecked();
});
