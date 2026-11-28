import {test,expect} from '@playwright/test';
test('cloud login gate, Writing and pending MCP assessment job',async({page})=>{
  await page.goto('/');await expect(page.getByRole('link',{name:'Войти через Telegram'})).toHaveAttribute('href','/api/auth/login');
  await page.goto('/__test/login');await page.goto('/skills/writing');await page.getByRole('button',{name:'Начать практику'}).last().click();
  await page.getByLabel('Ваш письменный ответ').fill('Cloud writing test. AI can support learning, but students should explain their own ideas.');await expect(page.getByText('Синхронизировано с облаком',{exact:true})).toBeVisible({timeout:10000});
  await page.reload();await expect(page.getByLabel('Ваш письменный ответ')).toHaveValue(/Cloud writing test/);await page.getByRole('button',{name:'Завершить попытку'}).click();
  await page.getByRole('button',{name:/Подготовить для проверки/}).click();await expect(page.getByText(/Задание создано/)).toBeVisible();
  await page.goto('/checks');await expect(page.getByText('В очереди')).toBeVisible();
});
test('offline Writing outbox, reconnect sync and account cache isolation',async({page,context})=>{
  await page.goto('/__test/login');await page.goto('/skills/writing');await page.getByRole('button',{name:'Начать практику'}).first().click();await expect(page.getByLabel('Ваш письменный ответ')).toBeVisible();const url=page.url();
  await context.setOffline(true);await page.getByLabel('Ваш письменный ответ').fill('Offline text must not be lost.');await expect(page.getByRole('alert')).toContainText('Нет сети',{timeout:10000});
  await context.setOffline(false);await expect(page.getByText(/Очередь синхронизирована/).first()).toBeVisible({timeout:10000});
  await page.reload();await expect(page.getByLabel('Ваш письменный ответ')).toHaveValue('Offline text must not be lost.');
  await page.goto('/__test/login?account=B');await page.goto(url);await expect(page.getByRole('alert')).toContainText('Попытка не найдена');await expect(page.getByLabel('Ваш письменный ответ')).toHaveCount(0);
});
test('Speaking private direct upload with fake browser microphone',async({page})=>{
  await page.goto('/__test/login');await page.goto('/skills/speaking');await page.getByRole('button',{name:'Начать практику'}).last().click();await page.getByRole('button',{name:'Начать запись',exact:true}).click();await expect(page.getByRole('heading',{name:'Идёт запись'})).toBeVisible();
  await expect(page.locator('.recorder p').first()).not.toHaveText('0:00');await page.getByRole('button',{name:'Остановить запись'}).click();await page.getByRole('button',{name:'Сохранить аудио в облаке'}).click();await expect(page.getByRole('status').filter({hasText:'Аудио сохранено'})).toBeVisible();
  await page.reload();await expect(page.locator('audio')).toHaveAttribute('src',/\/api\/attempts\/.+\/audio/);
});
test('PWA manifest and public theory offline; no private API entries in cache',async({page,context})=>{
  await page.goto('/__test/login');await page.goto('/theory');await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await page.request.get('/api/public/study');await page.evaluate(()=>fetch('/api/public/study'));await page.waitForFunction(async()=>!!await caches.match('/api/public/study'));
  const cached=await page.evaluate(async()=>{const all=[];for(const name of await caches.keys())for(const r of await(await caches.open(name)).keys())all.push(new URL(r.url).pathname);return all;});
  expect(cached.filter(p=>p.startsWith('/api/')&&p!=='/api/public/study')).toEqual([]);
  const manifest=await page.request.get('/manifest.webmanifest').then(r=>r.json());expect(manifest.display).toBe('standalone');
  await context.setOffline(true);await page.reload();await expect(page.getByRole('heading',{name:'Загруженная теория · офлайн'})).toBeVisible({timeout:10000});
});
test('PWA update reloads the same page in either tab and regular reload fetches fresh HTML',async({page,context})=>{
  await page.request.get('/__test/login?account=PWAUpdate');
  await page.request.get('/__test/pwa/1');
  await page.goto('/theory?skill=writing');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const marker='meta[name="test-pwa-build"]';
  await expect(page.locator(marker)).toHaveAttribute('content','1');
  const second=await context.newPage();
  await second.goto(page.url());
  await expect(second.getByRole('heading',{name:'Теория, которая ведёт к практике'})).toBeVisible();

  await page.request.get('/__test/pwa/2');
  await page.evaluate(async()=>{const worker=await navigator.serviceWorker.ready;await worker.update();});
  await expect(page.getByText('Доступна новая версия.',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Обновить',exact:true}).click();
  await expect(page.locator(marker)).toHaveAttribute('content','2');
  await expect(page.getByRole('button',{name:'Обновить',exact:true})).toHaveCount(0);
  await expect(second.locator(marker)).toHaveAttribute('content','1');
  await second.getByRole('button',{name:'Обновить',exact:true}).click();
  await expect(second.locator(marker)).toHaveAttribute('content','2');
  expect(second.url()).toBe(page.url());

  await page.request.get('/__test/pwa/3');
  await page.reload();
  await expect(page.locator(marker)).toHaveAttribute('content','3');
  expect(new URL(page.url()).search).toBe('?skill=writing');
});
for(const viewport of [{width:390,height:844},{width:412,height:915}])test(`mobile layout ${viewport.width}: editor, bottom navigation, rotation`,async({page})=>{
  await page.setViewportSize(viewport);await page.goto('/__test/login');await page.goto('/');await expect(page.getByRole('navigation',{name:'Мобильная навигация'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.goto('/skills/writing');await page.getByRole('button',{name:'Начать практику'}).last().click();await page.getByLabel('Ваш письменный ответ').fill('Mobile test: this draft should survive rotation.');await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(page.getByText('Синхронизировано с облаком',{exact:true})).toBeVisible();await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`test-results/cloud-mobile-writing-${viewport.width}.png`,fullPage:true});
  await page.setViewportSize({width:viewport.height,height:viewport.width});await expect(page.getByLabel('Ваш письменный ответ')).toHaveValue(/Mobile test/);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('Urban mobility Task 1 and an individual Speaking answer enter the review queue',async({page})=>{
  await page.goto('/__test/login?account=FullSectionReviewer');
  await page.goto('/sections/writing/exam-01?scope=full');
  const task1=page.locator('section').filter({has:page.getByRole('heading',{name:'Описание данных',exact:true})});
  const answer='Public transport rose to 47% in 2025.';
  await task1.getByLabel('Ваш ответ на Task 1').fill(answer);
  await task1.getByRole('button',{name:'Отправить на ИИ-проверку'}).click();
  await expect(task1.getByText('Ответ в очереди.',{exact:false})).toBeVisible();
  const reportUrl=await task1.getByRole('link',{name:'Открыть проверку'}).getAttribute('href');
  await task1.getByRole('button',{name:'Отправить на ИИ-проверку'}).click();
  await expect(task1.getByRole('button',{name:'Отправить на ИИ-проверку'})).toBeEnabled();
  await expect(task1.getByRole('link',{name:'Открыть проверку'})).toHaveAttribute('href',reportUrl!);
  await task1.getByRole('link',{name:'Открыть проверку'}).click();
  await expect(page.getByLabel('Ваш письменный ответ')).toHaveValue(answer);
  await expect(page.getByRole('cell',{name:'47',exact:true})).toBeVisible();

  await page.goto('/sections/speaking/exam-01');
  const first=page.locator('section').filter({has:page.getByRole('heading',{name:'Разминка · вопрос 1',exact:true})});
  await first.getByRole('button',{name:'Записать ответ'}).click();
  await first.getByRole('button',{name:/Остановить · 0:0[1-9]/}).click();
  await first.getByRole('button',{name:'Отправить на ИИ-проверку'}).click();
  await first.getByRole('link',{name:'Открыть проверку'}).click();
  await expect(page.locator('audio')).toHaveAttribute('src',/\/api\/attempts\/.+\/audio/);
  await page.goto('/checks');
  await expect(page.locator('.check-row').filter({hasText:'В очереди'})).toHaveCount(2);
});
