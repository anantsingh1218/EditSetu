import { expect, test, type Page } from '@playwright/test';

// Deterministic job description response so E2E tests never call the real Gemini API.
const MOCK_DESCRIPTION = {
  details: {
    transcript: 'I need a fast street food reel with quick cuts and bold captions.',
    language: 'English',
    niche: 'street food',
    styles: ['quick cuts', 'bold captions'],
    pacing: 'fast',
    length: null,
    platform: null,
    deadline: null,
    languages: null,
  },
  texts: {
    askLength: 'How long should the video be?',
    askPlatform: 'Where will you post the video?',
    askDeadline: 'When do you need the video?',
    seconds15: '15 seconds',
    seconds30: '30 seconds',
    seconds60: '60 seconds',
    tomorrow: 'Tomorrow',
    inThreeDays: 'In 3 days',
    inOneWeek: 'In 1 week',
    orType: 'Or type your answer',
    orPickDate: 'Or pick a date',
    next: 'Next',
    skip: 'Skip',
  },
};

async function mockDescribe(page: Page) {
  await page.route('**/api/jobs/describe', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_DESCRIPTION),
    });
  });
}

test('style filter persists across reload and can be cleared', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Find your editor by their real work' })).toBeVisible();

  await page.getByRole('button', { name: 'bold captions' }).click();
  await expect(page).toHaveURL(/style=bold\+captions/);

  await page.reload();
  await expect(page).toHaveURL(/style=bold\+captions/);

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('describe job, answer follow-ups, clear with undo, open profile, hire, and editor accept', async ({ page }) => {
  await mockDescribe(page);
  await page.goto('/');

  // Open AI Match from Explore (voice/text job flow).
  await page.getByLabel('Search edits, styles, software, or editors').fill('I need a fast street food edit with bold captions.');
  await page.getByRole('button', { name: 'AI Match' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Answer the 3 follow-up questions.
  await page.getByRole('button', { name: '30 seconds' }).click();
  await page.getByRole('button', { name: 'Instagram Reels' }).click();
  await page.getByRole('button', { name: 'In 3 days' }).click();

  // Save job and land on the ranked Explore grid.
  await page.getByRole('button', { name: 'Find editors' }).click();
  await expect(page).toHaveURL(/\/$/);

  // Clear job and restore with Undo.
  await page.getByRole('button', { name: 'Clear job' }).click();
  await expect(page.getByText('Job cleared from ranking.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Clear job' })).toBeVisible();

  // Open Swipe view, open an editor profile, and go back.
  await page.getByRole('button', { name: 'Swipe view' }).click();
  await expect(page).toHaveURL(/view=swipe/);
  const firstProfileButton = page.locator('[data-open-profile]').first();
  const editorName = (await firstProfileButton.textContent())?.trim() ?? '';
  await firstProfileButton.click();
  await expect(page).toHaveURL(/screen=editor/);
  await expect(page.getByRole('heading', { name: editorName })).toBeVisible();
  await page.getByRole('button', { name: 'Back to edits' }).click();
  await expect(page).toHaveURL(/view=swipe/);

  // Hire the editor.
  await page.getByRole('button', { name: 'Hire this editor' }).first().click();
  await expect(page).toHaveURL(/screen=hire/);
  await page.getByLabel('Your offer (₹)').fill('1500');
  await page.getByLabel('Number of revisions').fill('2');
  await page.getByRole('button', { name: 'Approve and send' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`Sent to ${editorName}`) })).toBeVisible();

  // Switch to Editor role, pick that editor, open the request detail page, and accept.
  await page.getByRole('button', { name: 'Editor', exact: true }).click();
  await page.getByLabel('Acting as').selectOption({ label: editorName });
  await page.getByRole('button', { name: 'Requests' }).first().click();
  await expect(page).toHaveURL(/tab=requests/);
  await page.getByRole('button', { name: /Open request/i }).first().click();
  await page.getByRole('button', { name: 'Accept' }).first().click();
  await expect(page.getByText('Accepted').first()).toBeVisible();
});
