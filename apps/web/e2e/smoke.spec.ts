import { test, expect } from '@playwright/test';

test.describe('Marketplace Smoke & Safety Flow', () => {
  test('renders landing page with service disclaimer and crisis helplines', async ({ page }) => {
    await page.goto('/');

    // Check crisis helplines in top banner
    await expect(page.getByText('Tele-MANAS: 14416')).toBeVisible();

    // Check heading
    await expect(page.getByRole('heading', { name: /Talk to someone who listens/i })).toBeVisible();

    // Check 18+ age gate requirement
    const submitBtn = page.getByRole('button', { name: /Request a listener/i });
    await expect(submitBtn).toBeDisabled();

    // Check crisis page link
    await page.getByRole('link', { name: /Emergency & Crisis Help/i }).click();
    await expect(page).toHaveURL('/crisis');
    await expect(page.getByRole('heading', { name: /Emergency & Crisis Resources/i })).toBeVisible();
    await expect(page.getByText('14416 / 1800 891 4416')).toBeVisible();
  });

  test('crisis page lists only current resources and makes no unbacked verification claim', async ({
    page,
  }) => {
    await page.goto('/crisis');

    // Reachable without sign-in.
    await expect(page).toHaveURL('/crisis');
    await expect(page.getByRole('heading', { name: /Emergency & Crisis Resources/i })).toBeVisible();

    const main = page.locator('main');
    await expect(main.getByText('14416 / 1800 891 4416')).toBeVisible();
    await expect(main.getByRole('link', { name: /^📞 112$/ })).toBeVisible();

    // KIRAN was merged into Tele-MANAS (PIB PRID 2006265); its number must not be offered.
    await expect(page.getByText(/KIRAN/i)).toHaveCount(0);
    await expect(page.getByText(/599[-\s]?0019/)).toHaveCount(0);

    // No verification date may be shown until docs/crisis-resources.md has a real log entry.
    await expect(page.getByText(/Last verified/i)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Verified Crisis Resources/i })).toHaveCount(0);
    await expect(page.getByText(/pending first clinical verification/i)).toBeVisible();
  });

  test('shows the complete public walkthrough without sign-in or live data', async ({
    page,
  }) => {
    await page.goto('/how-it-works');

    await expect(page).toHaveURL('/how-it-works');
    await expect(
      page.getByRole('heading', { name: /See the whole Venterr journey/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/Public walkthrough · no sign-in required/i),
    ).toBeVisible();
    await expect(page.getByRole('img')).toHaveCount(2);
    await expect(
      page.getByRole('heading', {
        name: /What the protected operations team sees/i,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(/No live data · no personal details/i),
    ).toBeVisible();
    await expect(page.getByText(/never a shared password/i)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /sign in|send code/i }),
    ).toHaveCount(0);
  });
});
