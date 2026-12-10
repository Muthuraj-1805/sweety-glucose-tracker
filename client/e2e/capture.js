// Normalize scroll/focus so full-page captures don't paint fixed navigation at
// its previous scroll offset. Composited WebGL overviews use viewport captures.
export async function capture(page, options) {
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
  await page.screenshot(options);
}
