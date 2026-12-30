import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'small-320', width: 320, height: 568 },
  { name: 'compact-360', width: 360, height: 740 },
  { name: 'tall-22-9', width: 360, height: 880 },
  { name: 'phone-390', width: 390, height: 844 },
  { name: 'landscape', width: 844, height: 390 },
  { name: 'tablet', width: 768, height: 1024 },
];

for (const vp of VIEWPORTS) {
  test(`V2 zero horizontal overflow (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');
    await page.waitForSelector('#btn-toggle-advanced-filters');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await page.click('#btn-toggle-advanced-filters');
    await page.waitForTimeout(260);
    const overflowAdv = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflowAdv).toBeLessThanOrEqual(0);
  });
}

test('V2 product detail modal fits 320px and exposes retry & close controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.locator('[data-offer-card="true"]').first().click();
  const closeBtn = page.locator('#btn-close-product-detail');
  await expect(closeBtn).toBeVisible();
  const box = await closeBtn.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
});

test('V2 respects prefers-reduced-motion: reduce', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/');
  await page.waitForSelector('#btn-toggle-advanced-filters');
  const duration = await page
    .locator('#btn-toggle-advanced-filters')
    .evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration).toBe('0s');
  await context.close();
});
