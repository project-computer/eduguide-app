import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('renders the app shell and reaches sign-in', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('พื้นที่การเรียนรู้')).toBeVisible();
    await expect(page.getByText('หน้าแรก', { exact: true })).toBeVisible();
    await expect(page.getByText('โปรไฟล์', { exact: true })).toBeVisible();

    await page.goto('/sign-in');

    await expect(page.getByText('เข้าสู่ระบบ').first()).toBeVisible();
    await expect(page.getByLabel('อีเมล', { exact: true })).toBeVisible();
    await expect(page.getByLabel('รหัสผ่าน', { exact: true })).toBeVisible();
  });
});
