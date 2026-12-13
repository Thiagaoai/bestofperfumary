const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium, webkit } = require(process.env.BOP_PLAYWRIGHT || 'playwright');

const origin = process.env.BOP_AUDIT_URL || 'http://127.0.0.1:4174';
const screenshotDirectory = process.env.BOP_RESPONSIVE_IMAGES;
const screens = [
  { name:'celular-compacto', width:320, height:568, touch:true },
  { name:'iphone-retrato', width:390, height:844, touch:true, capture:true },
  { name:'iphone-max', width:430, height:932, touch:true },
  { name:'iphone-paisagem', width:844, height:390, touch:true, capture:true },
  { name:'tablet-compacto', width:744, height:1133, touch:true },
  { name:'ipad-retrato', width:820, height:1180, touch:true, capture:true },
  { name:'ipad-paisagem', width:1024, height:768, touch:true, capture:true },
  { name:'tablet-largo', width:1180, height:820, touch:true },
  { name:'ipad-grande', width:1024, height:1366, touch:true },
  { name:'desktop-janela', width:960, height:740 },
  { name:'desktop', width:1440, height:900, capture:true },
  { name:'desktop-largo', width:1920, height:1080 },
];

async function assertLayout(page, label, selector) {
  await page.locator(selector).first().waitFor();
  const layout = await page.evaluate(selector => {
    const root = document.documentElement;
    const element = document.querySelector(selector);
    const box = element.getBoundingClientRect();
    const header = Array.from(document.querySelectorAll('.header .wordmark, .main-nav a, .header-actions button'))
      .map(el => el.getBoundingClientRect());
    const hasOverlap = header.some((a, index) => header.slice(index + 1).some(b =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
    return { scrollWidth:root.scrollWidth, width:root.clientWidth, left:box.left, right:box.right, headerOverlap:hasOverlap };
  }, selector);
  assert.ok(layout.scrollWidth <= layout.width + 1, label+' · overflow '+JSON.stringify(layout));
  assert.ok(layout.left >= -1 && layout.right <= layout.width + 1, label+' · outside viewport '+JSON.stringify(layout));
  assert.equal(layout.headerOverlap, false, label+' · overlapping header controls');
}

async function capture(page, engine, screen, section) {
  if (screenshotDirectory && engine === 'webkit' && screen.capture) {
    if(section==='ficha') await page.locator('.product-top img').evaluate(image=>image.decode());
    await page.screenshot({ path:join(screenshotDirectory,screen.name+'-'+section+'.jpg'), type:'jpeg', quality:82 });
  }
}

async function testScreen(browser, engine, screen) {
  const {name,width,height,touch=false} = screen;
  const message = engine+' · '+name+' '+width+'×'+height;
  const page = await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(origin+'/?lang=pt');
    await page.evaluate(async()=>{await document.fonts.ready;});
    await assertLayout(page,message+' home','.hero');
    await page.locator('.hero-image').evaluate(image=>image.decode());
    const hero = await page.locator('.hero-image').evaluate(image =>
      ({source:image.currentSrc,height:image.closest('.hero').offsetHeight}));
    assert.match(hero.source,width<=480 ? /hero-mobile\.webp$/ : /hero\.webp$/);
    if (height<=520) assert.ok(hero.height<=height, message+' · landscape hero too tall');
    if (width<=560) {
      for (const button of await page.locator('.header-actions button').all()) {
        const box = await button.boundingBox();
        assert.ok(box.width>=40&&box.height>=44,message+' · tap target too small');
      }
    }
    await capture(page,engine,screen,'home');

    await page.locator('[data-lang=en]').click();
    await page.locator('[data-theme-toggle]').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'en-US');
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await page.locator('.main-nav a[href="/decantes"]').click();
    await assertLayout(page,message+' decants','#catalog-grid');
    if (touch) {
      const fieldSize=await page.locator('#catalog-search').evaluate(input=>getComputedStyle(input).fontSize);
      assert.equal(fieldSize,'16px',message+' · mobile search font size');
    }
    await page.locator('#catalog-search').fill('Aventus');
    await page.locator('.card h3 a').click();
    await assertLayout(page,message+' product','.product-top');
    await assertLayout(page,message+' chart','.radar');
    const chartLabelsFit=await page.locator('.radar-wrap').evaluate(chart=>{
      const bounds=chart.getBoundingClientRect();
      return Array.from(chart.querySelectorAll('text')).every(label=>{
        const rect=label.getBoundingClientRect();
        return rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
      });
    });
    assert.ok(chartLabelsFit,message+' · chart labels clipped');
    await capture(page,engine,screen,'ficha');
    await page.locator('label:has(input[value="travel"])').click();
    assert.equal(await page.locator('input[value="travel"]').isChecked(),true);
    await page.locator('[data-detail]').click();
    await page.locator('.header [data-cart]').click();
    await assertLayout(page,message+' bag','#drawer[open]');
    assert.equal(await page.locator('#drawer').getByText('Travel size',{exact:false}).count(),1);
    await capture(page,engine,screen,'sacola');
    await page.locator('#drawer [data-demo-order]').click();
    await page.locator('#drawer [data-cart]').click();
    await page.locator('#drawer [data-close]').click();

    for (const route of ['/dupes','/nichos']) {
      await page.locator('.main-nav a[href="'+route+'"]').click();
      await assertLayout(page,message+' '+route,'#catalog-grid');
    }

    await page.locator('.header .wordmark').click();
    await page.locator('.hero [data-video]').click();
    await assertLayout(page,message+' video','#video-dialog[open]');
    await page.waitForFunction(()=>document.querySelector('#video-dialog video')?.readyState>=2,{},{timeout:8000});
    assert.equal(await page.locator('#video-dialog video').evaluate(video=>video.duration),20);
    const box = await page.locator('#video-dialog video').boundingBox();
    assert.ok(box.y>=0&&box.y+box.height<=height+1,message+' · video exceeds viewport '+JSON.stringify(box));
    assert.ok(box.x>=0&&box.x+box.width<=width+1,message+' · video wider than viewport');
    await capture(page,engine,screen,'video');
    await page.locator('#video-dialog [data-close]').click();
    await page.locator('#video-dialog video').waitFor({state:'detached'});
    assert.deepEqual(errors,[],message+' · browser errors');
    console.log('OK · '+message);
  } finally {
    await page.close();
  }
}

async function run() {
  for (const engine of [webkit,chromium]) {
    const browser = await engine.launch();
    try {
      for (const screen of screens) await testScreen(browser,engine.name(),screen);
    } finally {
      await browser.close();
    }
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
