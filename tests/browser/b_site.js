// The website in real Chrome: theme switch, open/close lists, course tabs and search, saved progress, the New project dialog,
// and no sideways scrolling on a phone. Not part of run-all.sh: it needs Chrome and playwright-core.
// Run:  npm i --no-save playwright-core && node tests/browser/b_site.js   (CHROME=/path/to/chrome if it is not /usr/bin/google-chrome)
const { chromium } = require('playwright-core'); const path = require('path'), cp = require('child_process'), http = require('http');
const root = path.resolve(__dirname, '../..'), PORT = 3800 + Math.floor(Math.random() * 400), U = p => `http://127.0.0.1:${PORT}${p}`;
let pass = 0, fail = 0; const ck = (n, c, d) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, d === undefined ? '' : JSON.stringify(d)); } };
(async () => {
  const srv = cp.spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await new Promise((r, j) => http.get({ port: PORT, path: '/api/health' }, x => { x.resume(); x.on('end', r); }).on('error', j)); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const errs = []; const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    const theme = () => pg.evaluate(() => document.documentElement.getAttribute('data-pf-theme'));
    const vis = s => pg.$$eval(s, xs => xs.filter(x => x.offsetParent !== null || getComputedStyle(x).display === 'contents' && !x.closest('[hidden]')).length);

    // theme: follows the system first, the toggle wins and is remembered on the next page
    await pg.goto(U('/')); ck('theme: light system setting -> light page', await theme() === 'light');
    await pg.click('[data-pf-toggle]'); ck('theme: toggle switches to dark', await theme() === 'dark');
    ck('theme: page background follows the theme', await pg.evaluate(() => getComputedStyle(document.body).backgroundColor) !== 'rgb(255, 255, 255)');
    await pg.goto(U('/courses/')); ck('theme: dark is remembered on the next page', await theme() === 'dark');
    ck('theme: the toggle says what it will do', /light/.test(await pg.getAttribute('[data-pf-toggle]', 'aria-label')));
    await pg.click('[data-pf-toggle]'); ck('theme: toggle back to light', await theme() === 'light');
    // a page viewer (like the claude.ai preview) that writes its own data-theme on every page must not undo the choice
    {
      const vctx = await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' }); await vctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
      await vctx.addInitScript(() => { const set = () => document.documentElement && document.documentElement.setAttribute('data-theme', 'light'); set(); document.addEventListener('DOMContentLoaded', set); });
      const vp = await vctx.newPage(); await vp.goto(U('/')); await vp.click('[data-pf-toggle]');
      await vp.goto(U('/courses/lpc1768/')); const t1 = await vp.evaluate(() => [document.documentElement.getAttribute('data-pf-theme'), getComputedStyle(document.body).backgroundColor]);
      await vp.goto(U('/simulator/')); const t2 = await vp.evaluate(() => [document.documentElement.getAttribute('data-pf-theme'), getComputedStyle(document.body).backgroundColor]);
      ck('theme: switched once on Home, still dark on a course page and in the simulator while a viewer sets data-theme="light"', t1[0] === 'dark' && t1[1] !== 'rgb(255, 255, 255)' && t2[0] === 'dark' && t2[1] === 'rgb(9, 9, 11)', { t1, t2 });
      await vctx.close();
    }

    // courses list: tabs and search
    const cards = () => pg.$$eval('[data-card]', xs => xs.filter(x => !x.hidden && x.offsetParent !== null).map(x => x.getAttribute('data-card')));
    ck('courses: 6 course cards', (await cards()).length === 6, await cards());
    await pg.click('.pf-tab[data-cat="lpc"]'); ck('courses: LPC1768 tab shows the LPC1768 course and hides the Blue Pill and Electronics ones', (await cards()).includes('lpc1768') && !(await cards()).includes('stm32-blue-pill') && !(await cards()).includes('electronics'), await cards());
    await pg.click('.pf-tab[data-cat="all"]'); ck('courses: All tab shows all 6 again', (await cards()).length === 6);
    await pg.fill('[data-search-input]', 'oled'); ck('courses: search "oled" finds the Projects course', JSON.stringify(await cards()) === '["projects"]', await cards());
    await pg.fill('[data-search-input]', 'zzzz'); ck('courses: a search with no match shows the "no results" line', (await cards()).length === 0 && await pg.$eval('[data-noresults]', x => !x.hidden));
    await pg.fill('[data-search-input]', '');
    ck('courses: no Continue banner before any lesson is done', await pg.$eval('[data-banner]', x => x.hidden));

    // Home: the course cards show the course images and open the courses
    await pg.goto(U('/'));
    const hc = await pg.$$eval('[data-home-course]', xs => xs.map(a => ({ slug: a.dataset.homeCourse, href: a.getAttribute('href'), img: a.querySelector('img').getAttribute('src'), ok: a.querySelector('img').naturalWidth > 0 })));
    ck('home: 3 course cards with their course images, each linked to its course', hc.length === 3 && hc.every(c => c.href === '/courses/' + c.slug + '/' && c.img === '/assets/img/course-' + c.slug + '.png' && c.ok), hc);
    await pg.goto(U('/courses/'));
    // course page: module 1 open, others closed, Expand all
    await pg.goto(U('/courses/lpc1768/'));
    const openIds = () => pg.$$eval('[data-acc]', xs => xs.filter(x => x.getAttribute('aria-expanded') === 'true').map(x => x.getAttribute('data-acc')));
    ck('course: only module 1 is open at first', JSON.stringify(await openIds()) === '["m1"]', await openIds());
    ck('course: progress reads 0 of 72', (await pg.textContent('[data-bar="course"] [data-text]')).trim() === '0 of 72 lessons done');
    await pg.click('[data-acc="m2"]'); ck('course: clicking module 2 opens it', (await openIds()).includes('m2'));
    ck('course: module 2 lists 8 lessons', await pg.$$eval('[data-open="m2"] [data-ls]', xs => xs.filter(x => x.offsetParent !== null).length) === 8);
    await pg.click('[data-acc-all]'); ck('course: Expand all opens all 10 modules', (await openIds()).length === 10);
    ck('course: the button now says Collapse all', /Collapse/.test(await pg.textContent('[data-acc-all]')));
    await pg.click('[data-acc-all]'); ck('course: Collapse all closes them', (await openIds()).length === 0);
    await pg.click('a[data-soon]'); await pg.waitForTimeout(100);
    ck('course: Unlock shows "Payments are not set up yet."', /Payments are not set up yet/.test(await pg.textContent('#pf-toast')));

    // lesson: Mark as done -> course and module pages count it
    await pg.goto(U('/courses/lpc1768/getting-started/1-1/'));
    await pg.click('[data-markdone]'); ck('lesson: Mark as done turns on', await pg.getAttribute('[data-markdone]', 'aria-pressed') === 'true');
    ck('lesson: the sidebar module count updates', /1 of 6/.test(await pg.textContent('[data-count="mod:1"]')));
    await pg.goto(U('/courses/lpc1768/'));
    ck('course: 1 of 72 after one lesson', (await pg.textContent('[data-bar="course"] [data-text]')).trim() === '1 of 72 lessons done');
    ck('course: the main button now says Continue lesson 1.2', /Continue lesson 1\.2/.test(await pg.textContent('[data-cont="course"]')));
    ck('course: lesson 1.1 shows done, 1.2 shows up next', await pg.$eval('[data-ls="1.1"] [data-st="done"]', x => !x.hidden) && await pg.$eval('[data-ls="1.2"] [data-st="next"]', x => !x.hidden));
    await pg.goto(U('/courses/'));
    ck('courses: the Continue banner appears and names lesson 1.2', await pg.$eval('[data-banner]', x => !x.hidden) && /1\.2/.test(await pg.textContent('[data-b="next"]')));
    // finish module 1 -> module 2 opens on the course page and module 1 shows Done
    await pg.evaluate(() => localStorage.setItem('pf-progress', JSON.stringify({ lpc1768: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '2.1', '2.2', '2.3'] })));
    await pg.goto(U('/courses/lpc1768/'));
    ck('course: with 2.1-2.3 done, module 2 opens by itself', JSON.stringify(await openIds()) === '["m2"]', await openIds());
    ck('course: 9 of 72 and 13 %', (await pg.textContent('[data-bar="course"] [data-text]')).trim() === '9 of 72 lessons done' && (await pg.textContent('[data-pct="course"]')).trim() === '13%');
    ck('course: module 1 shows Done, module 2 In progress', await pg.$eval('[data-mchip="1"] [data-v="done"]', x => !x.hidden) && await pg.$eval('[data-mchip="2"] [data-v="progress"]', x => !x.hidden));
    await pg.goto(U('/courses/lpc1768/gpio/'));
    ck('module: the step with lesson 2.4 (step 2) opens by itself', JSON.stringify(await openIds()) === '["s2"]', await openIds());
    ck('module: step 1 shows Done', await pg.$eval('[data-mchip^="ls:2.1"] [data-v="done"]', x => !x.hidden));
    ck('module: Previous card says module 1 is done', await pg.$eval('[data-mdone="1"]', x => !x.hidden));
    ck('module: Continue 2.4 goes to lesson 2.4', /2\.4/.test(await pg.textContent('[data-cont="mod:2"]')) && /\/gpio\/2-4\/$/.test(await pg.getAttribute('[data-cont="mod:2"]', 'href')));
    await pg.goto(U('/courses/lpc1768/gpio/2-3/')); await pg.click('[data-markdone]');
    ck('lesson: Mark as done again turns it off', await pg.getAttribute('[data-markdone]', 'aria-pressed') === 'false');
    await pg.evaluate(() => localStorage.removeItem('pf-progress'));

    // New project dialog
    await pg.goto(U('/simulator/new/'));
    const opts = () => pg.$$eval('[data-examples] option', xs => xs.map(o => o.value));
    ck('new: Blue Pill picked first, examples are Blue Pill ones (34, no blank)', await pg.getAttribute('[data-board="bluepill"]', 'aria-checked') === 'true' && (await opts()).length === 34 && !(await opts()).includes('blank'), (await opts()).length);
    ck('new: default example is irq', await pg.$eval('[data-examples]', s => s.value) === 'irq');
    await pg.click('[data-board="lpc1768"]');
    ck('new: picking LPC1768 lists the 26 LPC examples, lpc_start chosen', (await opts()).length === 26 && await pg.$eval('[data-examples]', s => s.value) === 'lpc_start', (await opts()).length);
    await pg.fill('#pn', 'my blinky');
    await pg.click('[data-create]'); await pg.waitForURL(/simulator\/\?/);
    const q = new URL(pg.url()).searchParams;
    ck('new: Create opens /simulator/?board=lpc1768&example=lpc_start&name=my blinky', q.get('board') === 'lpc1768' && q.get('example') === 'lpc_start' && q.get('name') === 'my blinky', pg.url());
    await pg.waitForTimeout(700);
    const sim = await pg.evaluate(() => ({ board: BRD.id, ex: EXS[+$('ex').value].id, name: $('pname').textContent, theme: document.documentElement.getAttribute('data-pf-theme') }));
    ck('simulator: opens on the LPC1768 with lpc_start, named "my blinky", in the theme picked on the website', sim.board === 'lpc1768' && sim.ex === 'lpc_start' && sim.name === 'my blinky' && sim.theme === 'light', sim);
    await pg.click('#thm'); await pg.goto(U('/courses/'));
    ck('simulator -> website: the theme switched in the simulator is kept on the website', await theme() === 'dark');
    await pg.click('[data-pf-toggle]');
    await pg.goto(U('/simulator/new/?example=lcd_clock'));
    ck('new: ?example=lcd_clock preselects Blue Pill and that example', await pg.getAttribute('[data-board="bluepill"]', 'aria-checked') === 'true' && await pg.$eval('[data-examples]', s => s.value) === 'lcd_clock');
    await pg.goto(U('/simulator/new/?example=lpc_spi_tft'));
    ck('new: ?example=lpc_spi_tft preselects LPC1768', await pg.getAttribute('[data-board="lpc1768"]', 'aria-checked') === 'true' && await pg.$eval('[data-examples]', s => s.value) === 'lpc_spi_tft');
    await pg.check('input[name="sf"][value="blank"]'); await pg.click('[data-create]'); await pg.waitForURL(/simulator\/\?/);
    ck('new: Blank project opens start=blank (no example)', new URL(pg.url()).searchParams.get('start') === 'blank' && !new URL(pg.url()).searchParams.get('example'), pg.url());

    // Problem mode: the starter fails, the reference solution passes, the lesson is marked done, the solution opens, the code is kept
    await pg.evaluate(() => { localStorage.removeItem('pf-progress'); localStorage.removeItem('pf-solved'); localStorage.removeItem('pf-code:lpc1768-2-7'); });
    await pg.goto(U('/simulator/?problem=lpc1768-2-7')); await pg.waitForTimeout(800);
    ck('lab: the panel shows the lab and its 3 checks, on the LPC1768 with the LED on P1.18', await pg.textContent('#prob h1') === 'Blink the LED on P1.18' && await pg.$$eval('#plist li', x => x.length) === 3 && await pg.evaluate(() => BRD.id === 'lpc1768' && wires.some(w => w[1] === 'lpc1768:P1.18')));
    const waitChecked = () => pg.waitForFunction(() => /passed|failed/.test($('pstat').textContent), null, { timeout: 60000 });
    await pg.click('#pcheck'); await waitChecked();
    ck('lab: Check my work on the starter: "0 of 3 passed", each with a message', await pg.textContent('#pstat') === '0 of 3 passed' && await pg.$$eval('#plist li.no p', x => x.length) === 3, await pg.textContent('#pstat'));
    const sol = require('fs').readFileSync(path.join(root, 'src/problems/lpc1768-2-7.c'), 'utf8');
    await pg.evaluate(v => { $('code').value = v; $('code').dispatchEvent(new Event('input', { bubbles: true })); }, sol);
    await pg.click('#pcheck'); await waitChecked();
    ck('lab: with the reference solution: "3 of 3 passed"', await pg.textContent('#pstat') === '3 of 3 passed', await pg.textContent('#pstat'));
    ck('lab: lesson 2.7 is saved as done and the lab as solved', await pg.evaluate(() => JSON.parse(localStorage.getItem('pf-progress')).lpc1768.includes('2.7') && JSON.parse(localStorage.getItem('pf-solved')).includes('lpc1768-2-7')));
    await pg.click('[data-pt="sol"]'); await pg.waitForFunction(() => $('prob').querySelector('.psol'), null, { timeout: 5000 }).catch(() => {});
    ck('lab: the Solution tab now shows the reference solution', /FIOSET/.test(await pg.evaluate(() => ($('prob').querySelector('.psol') || {}).textContent || '')));
    await pg.reload(); await pg.waitForTimeout(800);
    ck('lab: after a reload the student\'s code is still there', await pg.evaluate(() => $('code').value.includes('delay_ms(250)')));
    await pg.goto(U('/courses/lpc1768/gpio/'));
    ck('lab -> course: the GPIO module shows lab 2.7 as done', await pg.$eval('[data-ls="2.7"] [data-st="done"]', x => !x.hidden));
    await pg.goto(U('/simulator/?problem=nope')); await pg.waitForTimeout(500);
    ck('lab: an unknown lab id says so and keeps the normal simulator', /no lab called/.test(await pg.evaluate(() => ($('pfToast') || {}).textContent || '')) && !(await pg.$('#prob')));
    await pg.evaluate(() => { localStorage.removeItem('pf-progress'); localStorage.removeItem('pf-solved'); localStorage.removeItem('pf-code:lpc1768-2-7'); });
    ck('no script errors on any page', errs.length === 0, errs);
    await ctx.close();

    // a phone: nothing scrolls sideways
    const phone = await b.newContext({ viewport: { width: 390, height: 800 } }); await phone.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const wide = [];
    for (const p of ['/', '/courses/', '/courses/lpc1768/', '/courses/lpc1768/gpio/', '/courses/lpc1768/gpio/2-4/', '/courses/lpc1768/gpio/2-7/', '/community/', '/reference/', '/simulator/new/']) {
      const x = await phone.newPage(); await x.goto(U(p));
      const r = await x.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      if (r[0] > r[1]) wide.push(p + ' ' + r.join('>')); await x.close();
    }
    ck('phone (390 px): no page scrolls sideways', wide.length === 0, wide);
  } finally { await b.close(); srv.kill(); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed:', e.message); process.exit(1); });
