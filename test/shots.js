'use strict';

const path = require('path');
const fs = require('fs');
const { _electron: electron } = require('playwright-core');

(async () => {
  const root = path.resolve(__dirname, '..');
  const out = path.join(root, 'test', '.tmp', 'shots');
  fs.mkdirSync(out, { recursive: true });
  const dataDir = path.join(root, 'test', '.tmp', 'shots-data');
  fs.rmSync(dataDir, { recursive: true, force: true });

  const app = await electron.launch({
    executablePath: require('electron'),
    args: [root, `--data-dir=${dataDir}`, '--dev', '--open-panel'],
    cwd: root,
  });
  const page = await app.firstWindow();
  // First run: choose subject (生物) → 8 PhET biology built-ins imported, drawer opens filtered.
  await page.waitForSelector('.modal.subject-modal', { timeout: 20000 });
  await page.waitForTimeout(420);
  await page.screenshot({ path: path.join(out, 'onboarding.png') });
  await page.click('.subject-option[data-subject="biology"]');
  await page.waitForTimeout(180);
  await page.screenshot({ path: path.join(out, 'onboarding-selected.png') });
  await page.click('.subject-modal .modal-actions .btn.primary');
  await page.waitForFunction(() => window.__labfloatState().subject === 'biology' && window.__labfloatState().drawerOpen, null, { timeout: 10000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, 'drawer-phet.png') });
  await page.click('#subjectBar .subject-chip[data-subject="all"]');
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(out, 'drawer-phet-all.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(out, 'panel-clean.png') });

  for (const [btn, name] of [['#btnSize', 'size'], ['#btnOpacity', 'opacity'], ['#btnMore', 'more'], ['#btnLabSwitch', 'switch']]) {
    await page.click(btn);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(out, `pop-${name}.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);
  }

  await page.click('#btnLibrary');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, 'drawer.png') });
  await page.click('#labList .lab-item [data-action="rename"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, 'modal-rename.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.click('#labList .lab-item [data-action="remove"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, 'modal-remove.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  await page.click('#btnSize');
  await page.waitForTimeout(350);
  await page.click('#sizeList [data-preset="compact"]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, 'compact.png') });

  // restore standard and switch to anaerobic for an alternate visual state
  await page.click('#btnSize');
  await page.waitForTimeout(350);
  await page.click('#sizeList [data-preset="standard"]');
  await page.waitForTimeout(600);
  const frame = page.frames().find((f) => f.url().startsWith('lab://'));
  if (frame) {
    await frame.click('.segmented button[data-mode="anaerobic"]');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, 'panel-anaerobic.png') });
  }

  await app.close();
})().catch((err) => { console.error(err); process.exit(1); });
