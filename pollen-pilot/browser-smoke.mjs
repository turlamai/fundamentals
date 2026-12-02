import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const browser = await chromium.launch({headless:true});
try {
  const staticPage = await browser.newPage({javaScriptEnabled:false});
  await staticPage.goto('http://127.0.0.1:8765/');
  assert.equal(await staticPage.locator('#book-toc a').count(),28,'Static homepage must expose all chapters without JavaScript');
  const staticLink = staticPage.locator('#book-toc a').first();
  await staticLink.click();
  assert.ok(await staticPage.locator('main h1').count());
  await staticPage.close();
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:8765/');
  const links = page.locator('#book-toc a');
  await links.first().waitFor();
  assert.equal(await links.count(),28);
  assert.equal(await page.evaluate(()=>document.characterSet),'UTF-8');
  assert.deepEqual(await page.locator('.reader-settings select').first().locator('option').allTextContents(), ['跟随系统','浅色','深色']);
  assert.deepEqual(await page.locator('.reader-settings select').nth(1).locator('option').allTextContents(), ['标准','大','特大']);
  assert.equal(await page.locator('#book-count').textContent(), '28 个章节');
  assert.equal(await page.locator(".reader-search-trigger").count(), 1);
  const firstTitle = await links.first().innerText();
  await page.locator('.reader-search-trigger').click();
  await page.locator('#book-search').fill(firstTitle);
  assert.ok(await page.locator('.reader-results a').count() > 0);
  assert.equal(await links.count(), 28, 'Search must not filter directory');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.reader-search-dialog').evaluate(el => el.open), false);
  await page.locator('.reader-settings select').first().selectOption('dark');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await links.first().click();
  await page.locator('#chapter-nav a').first().waitFor();
  assert.equal(await page.locator('.reader-layout .reader-sidebar').count(), 1);
  assert.equal(await page.locator('.reader-layout .reader-outline').count(), 1);
  await page.keyboard.press('Control+k');
  await page.locator('#book-search').fill(firstTitle);
  assert.ok(await page.locator('.reader-results a').count() > 0);
  await page.keyboard.press('Escape');
  await page.locator('.reader-focus').click();
  assert.equal(await page.locator('.reader-sidebar').isVisible(), false);
  await page.locator('.reader-focus').click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('.reader-menu').click();
  assert.equal(await page.locator('.reader-sidebar').isVisible(), true);
  await page.locator('.reader-sidebar-close').click();
  assert.equal(await page.locator('.reader-sidebar').isVisible(), false);
  await page.setViewportSize({width:1280,height:800});
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.ok(await page.locator('.book-feedback a').count() >= 2);
  await page.locator('.reader-settings select').nth(1).selectOption('large');
  assert.equal(await page.locator('html').getAttribute('data-size'),'large');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-size'),'large');
  await page.goto('http://127.0.0.1:8765/');
  await page.getByText('继续阅读：',{exact:false}).first().waitFor();
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  // Visit all published chapters on mobile and verify images actually load.
  const chapters = await page.evaluate(()=>window.BOOK_CHAPTERS);
  const failures = [];
  for (const chapter of chapters) {
    const response = await page.goto(new URL(chapter.url, 'http://127.0.0.1:8765/').href);
    if (!response?.ok()) failures.push(chapter.slug + ': HTTP ' + response?.status());
    const broken = await page.locator('main img').evaluateAll(async images => {
      await Promise.all(images.map(img => img.decode().catch(()=>{})));
      return images.filter(img => !img.complete || img.naturalWidth === 0).map(img => img.getAttribute('src'));
    });
    for (const src of broken) failures.push(chapter.slug + ': broken image ' + src);
    if (await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth)) {
      failures.push(chapter.slug + ': horizontal page overflow at mobile width');
    }
  }
  assert.deepEqual(failures, [], 'All chapters must load without broken images or mobile page overflow');
  assert.deepEqual(errors,[]);
  console.log('Reader browser smoke checks passed');

  // Capture reproducible visual review evidence on both supported themes.
  await mkdir('visual-review', { recursive: true });
  const reviewRoutes = [{name:'home', url:'/'}, {name:'chapter', url:chapters[1].url}];
  for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    for (const theme of ['light','dark']) {
      for (const route of reviewRoutes) {
        await page.goto(new URL(route.url,'http://127.0.0.1:8765/').href);
        await page.locator('.reader-settings select').first().selectOption(theme);
        await page.locator('.reader-settings select').nth(1).selectOption('normal').catch(async () => {
          const options = await page.locator('.reader-settings select').nth(1).locator('option').evaluateAll(os=>os.map(o=>o.value));
          await page.locator('.reader-settings select').nth(1).selectOption(options[0]);
        });
        assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
        await page.evaluate(async()=>{await document.fonts.ready;});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route.name+' '+theme+' '+viewport.width+' overflow');
        await page.screenshot({path:'visual-review/'+route.name+'-'+viewport.width+'-'+theme+'.png',animations:'disabled'});
      }
    }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
