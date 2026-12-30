import { expect, test, type Page } from "@playwright/test";

const PUBLIC_ROUTES = [
  "/",
  "/menu",
  "/events",
  "/merch",
  "/register",
  "/login",
] as const;

const PROTECTED_ROUTES = [
  "/club",
  "/club/card",
  "/club/wallet",
  "/club/bookings",
  "/club/profile",
  "/staff/scan",
  "/staff/check-in",
  "/admin",
  "/admin/members",
  "/admin/catalog",
  "/admin/events",
  "/admin/audit",
  "/admin/settings",
  "/protected",
] as const;

const FORBIDDEN_D007_TEXT =
  /\b(apple\s*pay|google\s*pay|add\s+to\s+apple\s+wallet|save\s+to\s+google\s+wallet|ships\s+across\s+morocco|order\s*ahead|snag\s*drop|demo\s+paid|proceed\s+to\s+checkout|add\s+to\s+cart)\b|\+\s*add\b/i;

const FORBIDDEN_D007_CONTROL =
  /\b(apple\s*pay|google\s*pay|apple\s*wallet|google\s*wallet|checkout|shipping|delivery|livraison|panier|cart|order\s*ahead|snag\s*drop)\b|\+\s*add\b/i;

async function assertNoHorizontalOverflow(page: Page, label: string) {
  await expect
    .poll(
      async () =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      {
        message: `Expected no horizontal overflow at ${label}`,
      },
    )
    .toBe(true);
}

async function assertLogoAIntegrity(page: Page, route: string) {
  const logoImages = page.locator('img[src*="frog-"]');
  const count = await logoImages.count();
  expect(count, `Expected Logo A image(s) on ${route}`).toBeGreaterThan(0);

  for (let idx = 0; idx < count; idx += 1) {
    const img = logoImages.nth(idx);
    if (!(await img.isVisible())) {
      continue;
    }

    await img.scrollIntoViewIfNeeded();

    await expect
      .poll(
        async () =>
          img.evaluate((el: HTMLImageElement) => ({
            complete: el.complete,
            naturalWidth: el.naturalWidth,
            naturalHeight: el.naturalHeight,
          })),
        { message: `Logo A #${idx} on ${route} must finish loading` },
      )
      .toMatchObject({ complete: true });

    const metrics = await img.evaluate((el: HTMLImageElement) => {
      const rect = el.getBoundingClientRect();
      return {
        complete: el.complete,
        naturalWidth: el.naturalWidth,
        naturalHeight: el.naturalHeight,
        renderedWidth: rect.width,
        renderedHeight: rect.height,
      };
    });

    expect(metrics.complete).toBe(true);
    expect(metrics.naturalWidth).toBeGreaterThan(0);
    expect(metrics.naturalHeight).toBeGreaterThan(0);
    expect(metrics.renderedWidth).toBeGreaterThan(0);
    expect(metrics.renderedHeight).toBeGreaterThan(0);

    const naturalRatio = metrics.naturalWidth / metrics.naturalHeight;
    const renderedRatio = metrics.renderedWidth / metrics.renderedHeight;
    const ratioDelta = Math.abs(naturalRatio - renderedRatio) / naturalRatio;

    expect(
      ratioDelta,
      `Logo A #${idx} on ${route} aspect ratio distorted (natural=${naturalRatio.toFixed(3)}, rendered=${renderedRatio.toFixed(3)})`,
    ).toBeLessThan(0.08);
  }
}

async function switchLocale(page: Page, target: "fr" | "en") {
  const label = target.toUpperCase();
  const visibleGroupButton = page
    .locator(
      '[role="group"][aria-label="Langue"]:visible, [role="group"][aria-label="Language"]:visible',
    )
    .getByRole("button", { name: label, exact: true });

  if ((await visibleGroupButton.count()) > 0) {
    await visibleGroupButton.first().click();
  } else {
    const openMenuButton = page.getByRole("button", {
      name: /Ouvrir le menu|Open navigation menu/i,
    });
    await expect(openMenuButton).toBeVisible();
    await openMenuButton.click();

    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", target);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    return;
  }

  await expect(page.locator("html")).toHaveAttribute("lang", target);
}

test.describe("FROG Coffee Club MVP — E2E, Responsive, Security & Accessibility", () => {
  test("1. Public pages render cleanly with zero console errors, smooth scroll, single main, responsive parity & Logo A integrity", async ({
    page,
  }, testInfo) => {
    const isMobileProject = testInfo.project.name === "mobile-chrome";

    for (const route of PUBLIC_ROUTES) {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      const onConsole = (msg: { type: () => string; text: () => string }) => {
        if (msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      };
      const onPageError = (err: Error) => {
        pageErrors.push(err.message);
      };

      page.on("console", onConsole);
      page.on("pageerror", onPageError);

      try {
        const response = await page.goto(route, { waitUntil: "domcontentloaded" });
        expect(response, `Expected HTTP response for ${route}`).not.toBeNull();
        expect(
          response!.status(),
          `Expected HTTP < 400 on ${route}`,
        ).toBeLessThan(400);

        await expect(page.locator("html")).toHaveAttribute(
          "data-scroll-behavior",
          "smooth",
        );

        await expect(page.locator("h1").first()).toBeVisible();
        await expect(
          page.locator('main, [role="main"]'),
          `Expected exactly one <main> landmark on ${route}`,
        ).toHaveCount(1);

        if (isMobileProject) {
          await page.setViewportSize({ width: 390, height: 844 });
          await assertNoHorizontalOverflow(page, `${route} @ 390x844`);

          await page.setViewportSize({ width: 320, height: 568 });
          await assertNoHorizontalOverflow(page, `${route} @ 320x568`);

          await page.setViewportSize({ width: 390, height: 844 });
        } else {
          await page.setViewportSize({ width: 1440, height: 900 });
          await assertNoHorizontalOverflow(page, `${route} @ 1440x900`);

          await page.setViewportSize({ width: 768, height: 1024 });
          await assertNoHorizontalOverflow(page, `${route} @ 768x1024`);

          await page.setViewportSize({ width: 1440, height: 900 });
        }

        if (
          route === "/" ||
          route === "/menu" ||
          route === "/events" ||
          route === "/merch" ||
          route === "/register"
        ) {
          await assertLogoAIntegrity(page, route);
        }

        if (route === "/menu" || route === "/events" || route === "/merch") {
          await expect(
            page.locator("main"),
            `D007 counter-only violation in text on ${route}`,
          ).not.toContainText(FORBIDDEN_D007_TEXT);
          await expect(
            page.locator("main a, main button").filter({
              hasText: FORBIDDEN_D007_CONTROL,
            }),
            `D007 forbidden checkout/cart/shipping control on ${route}`,
          ).toHaveCount(0);
        }

        if (route === "/menu") {
          const searchInput = page.locator("#menu-search");
          await expect(searchInput).toBeVisible();
          await searchInput.fill("Matcha");
          await expect(searchInput).toHaveValue("Matcha");
          await searchInput.fill("");

          const filterButtons = page.locator(
            '[role="group"] button[aria-pressed]',
          );
          if ((await filterButtons.count()) > 1) {
            const secondFilter = filterButtons.nth(1);
            await secondFilter.click();
            await expect(secondFilter).toHaveAttribute("aria-pressed", "true");
            await filterButtons.first().click();
            await expect(filterButtons.first()).toHaveAttribute(
              "aria-pressed",
              "true",
            );
          } else {
            await expect(page.locator('[aria-live="polite"] h2')).toBeVisible();
          }
        }

        if (route === "/events") {
          const viewGroup = page.getByRole("group", {
            name: /Workshop display mode|Mode d'affichage des ateliers/i,
          });
          const viewButtons = viewGroup.locator("button[aria-pressed]");
          await expect(viewButtons).toHaveCount(2);

          const listButton = viewButtons.nth(0);
          const calendarButton = viewButtons.nth(1);
          await expect(listButton).toHaveAttribute("aria-pressed", "true");
          await expect(calendarButton).toHaveAttribute("aria-pressed", "false");

          await calendarButton.click();
          await expect(calendarButton).toHaveAttribute("aria-pressed", "true");
          await expect(listButton).toHaveAttribute("aria-pressed", "false");
          await assertNoHorizontalOverflow(page, `${route} (calendar view)`);

          const pricingGroup = page.getByRole("group", {
            name: /Filter workshops by pricing|Filtrer les ateliers par tarif/i,
          });
          const pricingButtons = pricingGroup.locator("button[aria-pressed]");
          await expect(pricingButtons).toHaveCount(3);

          const allButton = pricingButtons.nth(0);
          const freeButton = pricingButtons.nth(1);
          const paidButton = pricingButtons.nth(2);

          await expect(allButton).toHaveAttribute("aria-pressed", "true");

          await freeButton.click();
          await expect(freeButton).toHaveAttribute("aria-pressed", "true");
          await expect(allButton).toHaveAttribute("aria-pressed", "false");

          await paidButton.click();
          await expect(paidButton).toHaveAttribute("aria-pressed", "true");
          await expect(freeButton).toHaveAttribute("aria-pressed", "false");

          await listButton.click();
          await expect(listButton).toHaveAttribute("aria-pressed", "true");
          await expect(calendarButton).toHaveAttribute("aria-pressed", "false");

          await allButton.click();
          await expect(allButton).toHaveAttribute("aria-pressed", "true");
          await expect(paidButton).toHaveAttribute("aria-pressed", "false");

          await assertNoHorizontalOverflow(page, `${route} (after toggles)`);

          const cards = page.locator("main article");
          if ((await cards.count()) === 0) {
            await expect(page.locator("#events-empty-heading")).toBeVisible();
          } else {
            await expect(cards.first()).toBeVisible();
          }
        }

        if (route === "/merch") {
          const cards = page.locator("main article");
          if ((await cards.count()) === 0) {
            await expect(page.locator("#merch-empty-heading")).toBeVisible();
          } else {
            await expect(cards.first()).toBeVisible();
          }
        }

        expect(
          consoleErrors,
          `Unexpected console errors on ${route}: ${consoleErrors.join(" | ")}`,
        ).toEqual([]);
        expect(
          pageErrors,
          `Unexpected page errors on ${route}: ${pageErrors.join(" | ")}`,
        ).toEqual([]);
      } finally {
        page.off("console", onConsole);
        page.off("pageerror", onPageError);
      }
    }
  });

  test("2. Bilingual FR <-> EN switcher updates html[lang] and visible UI copy on / and /register", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const initialLang =
      (await page.locator("html").getAttribute("lang")) === "en" ? "en" : "fr";
    const toggledLang = initialLang === "fr" ? "en" : "fr";

    await expect(
      page.getByRole("link", {
        name: initialLang === "fr" ? /Rejoindre le Club/i : /Join the Club/i,
      }).first(),
    ).toBeVisible();

    await switchLocale(page, toggledLang);
    await expect(
      page.getByRole("link", {
        name: toggledLang === "en" ? /Join the Club/i : /Rejoindre le Club/i,
      }).first(),
    ).toBeVisible();

    await switchLocale(page, initialLang);
    await expect(
      page.getByRole("link", {
        name: initialLang === "fr" ? /Rejoindre le Club/i : /Join the Club/i,
      }).first(),
    ).toBeVisible();

    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("lang", initialLang);
    await expect(page.locator("h1")).toContainText(
      initialLang === "fr" ? "Bienvenue dans le Pond." : "Welcome to the Pond.",
    );

    await switchLocale(page, toggledLang);
    await expect(page.locator("h1")).toContainText(
      toggledLang === "en" ? "Welcome to the Pond." : "Bienvenue dans le Pond.",
    );

    await switchLocale(page, initialLang);
    await expect(page.locator("h1")).toContainText(
      initialLang === "fr" ? "Bienvenue dans le Pond." : "Welcome to the Pond.",
    );
  });

  test("3. Protected member/staff/admin routes redirect unauthenticated requests to /login and auth forms validate client-side", async ({
    page,
  }) => {
    for (const route of PROTECTED_ROUTES) {
      const response = await page.request.get(route, { maxRedirects: 0 });
      expect(
        response.status(),
        `Expected server redirect for unauthenticated ${route}`,
      ).toBeGreaterThanOrEqual(300);
      expect(response.status()).toBeLessThan(400);

      const location = response.headers()["location"] ?? "";
      expect(
        location.endsWith("/login"),
        `Expected ${route} redirect location to end with /login, got "${location}"`,
      ).toBe(true);
    }

    for (const spotCheckRoute of ["/club", "/staff/scan", "/admin"]) {
      await page.goto(spotCheckRoute, { waitUntil: "domcontentloaded" });
      expect(new URL(page.url()).pathname).toBe("/login");
    }

    const authRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (url.includes("/auth/v1/") || url.includes("supabase")) {
        authRequests.push(url);
      }
    });

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const loginForm = page.locator('form[method="post"]');
    await expect(loginForm).toBeVisible();
    const loginSubmit = loginForm.locator('button[type="submit"]');
    await expect(loginSubmit).toBeEnabled();
    await loginSubmit.click();

    await expect(
      loginForm.getByText("Please enter a valid email address"),
    ).toBeVisible();
    await expect(loginForm.getByText("Password is required")).toBeVisible();
    expect(authRequests).toEqual([]);

    await page.goto("/register", { waitUntil: "domcontentloaded" });
    const registerForm = page.locator('form[method="post"]');
    await expect(registerForm).toBeVisible();
    const registerSubmit = registerForm.locator('button[type="submit"]');
    await expect(registerSubmit).toBeEnabled();
    await registerSubmit.click();

    await expect(
      registerForm.getByText("Full name must be at least 2 characters"),
    ).toBeVisible();
    await expect(
      registerForm.getByText("Please enter a valid email address"),
    ).toBeVisible();
    await expect(
      registerForm.getByText("Password must be at least 8 characters"),
    ).toBeVisible();
    await expect(
      registerForm.getByText("You must accept the Privacy Policy and Terms"),
    ).toBeVisible();
    expect(authRequests).toEqual([]);

    await expect(registerForm.getByText("+212", { exact: true })).toBeVisible();
    const phoneInput = registerForm.locator("#phone");
    await phoneInput.fill("0612345678");
    await expect(phoneInput).toHaveValue("6 12 34 56 78");

    await phoneInput.fill("0912345678");
    await expect(registerForm.locator('[role="alert"]')).toContainText("+212");
    expect(authRequests).toEqual([]);
  });

  test("4. Open-redirect defense on /auth/confirm and error sanitization on /auth/error", async ({
    page,
  }) => {
    await page.goto("/auth/confirm?next=https://evil.example", {
      waitUntil: "domcontentloaded",
    });

    const redirectedUrl = new URL(page.url());
    expect(redirectedUrl.hostname).not.toContain("evil.example");
    expect(redirectedUrl.pathname).toBe("/auth/error");
    expect(redirectedUrl.searchParams.get("code")).toBe("missing_token");
    await expect(
      page.getByText(
        "Verification details are missing. Please restart the authentication process.",
      ),
    ).toBeVisible();

    await page.goto("/auth/error?error=spoofed_attacker_text", {
      waitUntil: "domcontentloaded",
    });

    await expect(page.locator("body")).not.toContainText(
      "spoofed_attacker_text",
    );
    await expect(
      page.getByText("An authentication error occurred. Please try again."),
    ).toBeVisible();
  });

  test("5. Baseline accessibility: landmarks, html[lang], accessible names & keyboard Tab navigation on / and /register", async ({
    page,
  }) => {
    for (const route of ["/", "/register"] as const) {
      await page.goto(route, { waitUntil: "domcontentloaded" });

      const htmlLang = await page.locator("html").getAttribute("lang");
      expect(htmlLang === "fr" || htmlLang === "en").toBe(true);

      if (route === "/") {
        await expect(page.locator("header").first()).toBeVisible();
        await expect(page.locator("main").first()).toBeVisible();
        await expect(page.locator("footer").first()).toBeVisible();
      } else {
        await expect(
          page.locator("header, main, footer, nav").first(),
        ).toBeVisible();
      }

      const unnamedControls = await page.evaluate(() => {
        const controls = Array.from(
          document.querySelectorAll<HTMLElement>("a, button"),
        );
        const failures: string[] = [];

        for (const el of controls) {
          const style = window.getComputedStyle(el);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            el.closest('[aria-hidden="true"]') !== null
          ) {
            continue;
          }

          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) {
            continue;
          }

          const ariaLabel = el.getAttribute("aria-label")?.trim() ?? "";
          const labelledBy = el.getAttribute("aria-labelledby");
          const labelledByText = labelledBy
            ? labelledBy
                .split(/\s+/)
                .map((id) => document.getElementById(id)?.textContent ?? "")
                .join(" ")
                .trim()
            : "";
          const textContent = el.textContent?.trim() ?? "";
          const imgAlt =
            el.querySelector("img[alt]")?.getAttribute("alt")?.trim() ?? "";
          const title = el.getAttribute("title")?.trim() ?? "";

          const accessibleName =
            ariaLabel || labelledByText || textContent || imgAlt || title;

          if (!accessibleName) {
            failures.push(el.outerHTML.slice(0, 120));
          }
        }

        return failures;
      });

      expect(
        unnamedControls,
        `Interactive controls on ${route} missing accessible names: ${unnamedControls.join("\n")}`,
      ).toEqual([]);

      await page.keyboard.press("Tab");
      const activeTag = await page.evaluate(
        () => document.activeElement?.tagName ?? "",
      );
      expect(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA"]).toContain(
        activeTag,
      );
    }
  });
});
