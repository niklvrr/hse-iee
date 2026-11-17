import {test,expect} from '@playwright/test';

test('first run, settings, plan and real materials',async({page})=>{
  await page.goto('/');await expect(page.getByRole('heading',{name:/Всё начинается с практики/})).toBeVisible();
  await page.getByRole('link',{name:'Настройки',exact:true}).click();
  await page.getByLabel('Имя',{exact:true}).fill('Роман');await page.getByRole('button',{name:'Сохранить настройки'}).click();await expect(page.getByRole('status')).toContainText('Настройки сохранены');
  await page.goto('/plan/1');await expect(page.getByRole('heading',{name:'Диагностика и знакомство с НЭ'})).toBeVisible();
  await page.getByLabel('reading выполнено',{exact:true}).check();await expect(page.getByLabel('reading выполнено',{exact:true})).toBeChecked();
  await page.reload();await expect(page.getByLabel('reading выполнено',{exact:true})).toBeChecked();
  await page.goto('/materials');await expect(page.getByRole('heading',{name:'Полезные материалы',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Listening на максимум.pdf'})).toBeVisible();
});
test('public cloud materials show the bundled PDFs without login',async({page})=>{
  await page.route('**/api/auth/session',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({mode:'cloud',authenticated:false,telegramConfigured:false})}));
  await page.goto('/materials');
  await expect(page.getByRole('heading',{name:'Полезные материалы'})).toBeVisible();
  await expect(page.locator('.material-grid article')).toHaveCount(9);
  const link=page.getByRole('link',{name:'Открыть файл'}).first();
  const response=await page.request.get(new URL(await link.getAttribute('href')??'',page.url()).href);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect((await response.body()).subarray(0,5).toString()).toBe('%PDF-');
});
test('reading save, reload, grading and error queue',async({page})=>{
  await page.goto('/skills/reading');await page.getByRole('button',{name:'Начать практику'}).first().click();
  const first=page.locator('fieldset').first();await first.getByRole('radio',{name:'FALSE',exact:true}).check();
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(page.getByRole('status')).toContainText('Ответ сохранён');
  await page.reload();await expect(page.locator('fieldset').first().getByRole('radio',{name:'FALSE',exact:true})).toBeChecked();
  await expect(page.getByText('Ключ:',{exact:false})).toHaveCount(0);
  await page.getByRole('button',{name:'Завершить попытку'}).click();await expect(page.getByRole('heading',{name:'1 / 6 · 17%'})).toBeVisible();
  await page.goto('/review');await expect(page.getByRole('heading',{name:'Libraries beyond books'}).first()).toBeVisible();
});
test('writing autosave, ChatGPT export and assessment import',async({page})=>{
  await page.goto('/skills/writing');await page.getByRole('button',{name:'Начать практику'}).last().click();
  await page.getByLabel('Ваш письменный ответ').fill('AI can support learning, but students must evaluate its claims independently. A tool is not a substitute for evidence.');
  await expect(page.getByText('Сохранено на компьютере',{exact:true})).toBeVisible({timeout:10000});
  const url=page.url();await page.reload();await expect(page.getByLabel('Ваш письменный ответ')).toHaveValue(/AI can support/);
  await page.getByRole('button',{name:'Завершить попытку'}).click();await expect(page.getByRole('heading',{name:'Ожидает проверки',exact:true})).toBeVisible();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Подготовить для проверки в ChatGPT'}).click();expect((await download).suggestedFilename()).toMatch(/job-.*\.md/);
  const state=await page.request.get('/api/state').then(r=>r.json());const submissionId=url.split('/').pop();const jobRow=state.jobs.find((j:any)=>j.submission_id===submissionId);const {job}=await page.request.get(`/api/jobs/${jobRow.id}/export`).then(r=>r.json());
  const result={schemaVersion:'1.0',jobId:job.jobId,submissionId,contextHash:job.contextHash,section:'writing',status:'completed',audioAnalyzed:false,assessment:{overall:5,criteria:['content','coherence','lexical_range','grammar'].map(name=>({name,status:'assessed',score:5,feedback:'Synthetic E2E fixture; not a real assessment.'})),strengths:['Clear position'],issues:['Needs development'],recommendations:['Add an example'],improvedExample:null,confidence:null,limitations:['Synthetic test fixture only.']},reviewer:{type:'human',model:null}};
  await page.goto('/checks');await page.getByLabel('JSON оценки').fill(JSON.stringify(result));await page.getByRole('button',{name:'Проверить и импортировать'}).click();await expect(page.getByRole('status')).toContainText('Оценка импортирована');
  await page.goto(url);await expect(page.getByRole('heading',{name:/Версия 1 · 5/})).toBeVisible();
});
test('microphone records real browser container using fake test device',async({page})=>{
  await page.goto('/skills/speaking');await page.getByRole('button',{name:'Начать практику'}).last().click();
  await page.getByRole('button',{name:'Начать запись',exact:true}).click();await expect(page.getByRole('heading',{name:'Идёт запись'})).toBeVisible();
  await expect(page.locator('.recorder p').first()).not.toHaveText('0:00',{timeout:10000});
  await page.getByRole('button',{name:'Остановить запись'}).click();await page.getByRole('button',{name:'Сохранить аудио на компьютер'}).click();await expect(page.getByRole('status')).toContainText('Аудио сохранено');
  await page.reload();await expect(page.locator('audio')).toHaveAttribute('src',/\/api\/attempts\/.+\/audio/);
  await page.getByLabel('Транскрипт',{exact:true}).fill('Remote graduates need mentoring and clear working hours.');
  await page.getByRole('button',{name:'Завершить попытку'}).click();await expect(page.getByRole('heading',{name:'Ожидает проверки',exact:true})).toBeVisible();
});
test('listening offers audio practice while full simulation reports content blocker',async({page})=>{
  await page.goto('/skills/listening');
  await expect(page.getByRole('heading',{name:'Как тренироваться'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Слушать и выполнить задания'})).toHaveCount(5);
  await expect(page.getByRole('link',{name:/Официальная демоверсия ВШЭ/})).toHaveAttribute('href','https://lang.hse.ru/ciele/demo');
  await expect(page.getByText('Результаты не сохраняются в истории приложения',{exact:false})).toBeVisible();
  await page.goto('/exams');await expect(page.getByRole('heading',{name:'0 из 30 полных вариантов готовы'})).toBeVisible();await expect(page.getByRole('button',{name:/Начать экзамен/})).toHaveCount(0);
});
test('full Writing and Speaking sections work inside the platform',async({page})=>{
  await page.goto('/skills/writing');
  await expect(page.getByRole('link',{name:/Открыть секцию/})).toHaveCount(30);
  await page.getByRole('link',{name:/Открыть секцию/}).first().click();
  await expect(page.getByRole('heading',{name:'Urban mobility'})).toBeVisible();
  await expect(page.locator('.recharts-line')).toHaveCount(2);
  await page.getByLabel('Ваш ответ на Task 1').fill('Public transport increased after 2020, while car use fell.');
  await page.getByLabel('Ваш ответ на Task 2').fill('Cities should compare the costs and benefits of several transport policies.');
  await expect(page.getByText('Ответы сохраняются автоматически',{exact:false})).toBeVisible();
  await page.waitForTimeout(500);await page.reload();
  await expect(page.getByLabel('Ваш ответ на Task 1')).toHaveValue(/Public transport increased/);
  await expect(page.getByLabel('Ваш ответ на Task 2')).toHaveValue(/Cities should compare/);
  await page.goto('/skills/speaking');
  await expect(page.getByRole('link',{name:/Открыть секцию/})).toHaveCount(30);
  await page.getByRole('link',{name:/Открыть секцию/}).first().click();
  await expect(page.locator('main .section-practice .panel').filter({has:page.getByText('SPEAKING · 1 / 8')})).toBeVisible();
  await page.getByRole('button',{name:'Записать ответ'}).first().click();
  await page.getByRole('button',{name:/Остановить/}).click();
  await expect(page.getByLabel('Прослушать ответ 1')).toBeVisible();
  await page.reload();await expect(page.getByLabel('Прослушать ответ 1')).toBeVisible();
});
test('a complete Reading section saves answers and reveals evidence after submission',async({page})=>{
  await page.goto('/skills/reading');
  await page.getByRole('link',{name:'Открыть Reading'}).click();
  await expect(page.getByText('PASSAGE 3')).toBeVisible();
  await expect(page.locator('fieldset')).toHaveCount(30);
  await page.locator('fieldset').first().getByRole('radio',{name:'FALSE'}).check();
  await page.waitForTimeout(350);await page.reload();
  await expect(page.locator('fieldset').first().getByRole('radio',{name:'FALSE'})).toBeChecked();
  await page.getByRole('button',{name:'Завершить и проверить ответы'}).click();
  await expect(page.getByRole('heading',{name:'Результат: 1 / 30'})).toBeVisible();
  await expect(page.locator('fieldset').first().locator('blockquote')).toHaveText('Infiltrated water does not necessarily arrive at a deep groundwater store immediately.');
});
test('backup download, verification and restore with confirmation',async({page})=>{
  await page.goto('/settings');const event=page.waitForEvent('download');await page.getByRole('link',{name:'Весь прогресс с аудио'}).click();const backup=await event;const file=await backup.path();
  await page.locator('input[type=file]').setInputFiles(file!);page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Проверить и восстановить'}).click();await expect(page.getByRole('status')).toContainText('Прогресс восстановлен');
  await page.getByRole('button',{name:'Проверить целостность'}).click();await expect(page.locator('pre[role=status]')).toContainText('"ok": true');
});
test('desktop, dark theme, mobile navigation and no overflow',async({page})=>{
  await page.goto('/');await page.screenshot({path:'test-results/dashboard-desktop.png',fullPage:true});
  await page.getByRole('button',{name:'Переключить тему',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');await page.screenshot({path:'test-results/dashboard-dark.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Меню',exact:true}).click();await page.getByRole('link',{name:'План подготовки',exact:true}).click();await expect(page.getByRole('heading',{name:'14 дней осмысленной подготовки'})).toBeVisible();
  await expect(page.locator('.sidebar')).toBeHidden();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/plan-mobile.png',fullPage:true});
});
test('all navigation pages render without runtime errors and private development files are denied',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  for(const url of ['/','/plan/4','/skills/reading','/skills/writing','/skills/listening','/skills/speaking','/exams','/theory','/materials','/review','/analytics','/checks','/settings']){
    await page.goto(url);await expect(page.locator('main h1')).toBeVisible();
  }
  expect(errors).toEqual([]);
  for(const file of ['/data/database.sqlite','/content/practice.json','/apps/server/store.ts','/@fs'+process.cwd()+'/data/database.sqlite']){
    const response=await page.request.get(file);expect(response.status()).toBe(403);
  }
});
