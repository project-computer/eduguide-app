import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('renders the app shell and reaches sign-in', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('Learning Workspace')).toBeVisible();
    await expect(page.getByText('Home', { exact: true })).toBeVisible();
    await expect(page.getByText('Library', { exact: true })).toBeVisible();

    await page.goto('/sign-in');

    await expect(page.getByText('Welcome back')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
  });
});
