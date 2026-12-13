import { expect, test } from '@playwright/test';

test('sign in, create a lead, and see it in the list', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('الإيميل').fill('owner-a@example.com');
  await page.getByLabel('كلمة السر').fill('password123');
  await page.getByRole('button', { name: 'دخول' }).click();

  await expect(page).toHaveURL(/\/leads/);

  await page.getByRole('button', { name: 'إضافة ليد' }).click();
  await page.getByLabel('الاسم').fill('عميل تجريبي');
  await page.getByLabel('الموبايل').fill('+201099887766');
  await page.getByRole('button', { name: 'حفظ' }).click();

  await expect(page.getByText('عميل تجريبي')).toBeVisible();
});
