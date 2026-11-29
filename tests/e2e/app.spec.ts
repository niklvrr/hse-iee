import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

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
test('thirty full practice exams and reusable Listening are available',async({page})=>{
  await page.goto('/skills/listening');
  await expect(page.getByRole('link',{name:'Слушать на сайте'})).toHaveCount(15);
  await expect(page.getByRole('link',{name:'Слушать у источника'})).toHaveCount(5);
  await expect(page.getByRole('link',{name:/Официальная демоверсия ВШЭ/})).toHaveAttribute('href','https://lang.hse.ru/ciele/demo');
  await page.goto('/exams');await expect(page.getByRole('heading',{name:'30 из 30 учебных полных вариантов готовы'})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 01/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 02/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 03/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 04/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 05/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 06/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 07/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 08/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 09/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 10/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 11/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 12/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 13/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 14/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 15/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 16/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 17/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 18/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 19/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 20/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 21/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 22/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 23/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 24/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 25/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 26/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 27/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 28/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 29/})).toBeVisible();await expect(page.getByRole('link',{name:/Начать вариант 30/})).toBeVisible();
  await page.goto('/exams/exam-02');await expect(page.getByText('Counting success on a restored reef')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-05');await expect(page.getByText('The planet hidden in a dip of light')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-06');await expect(page.getByText('A helicopter learns to fly on Mars')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-07');await expect(page.getByText('Bringing a small piece of an asteroid home')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-08');await expect(page.getByText('When the sea rises with a storm')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-09');await expect(page.getByText('Why the night sky sometimes glows')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-10');await expect(page.getByText('Reading the colour of the sea')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-11');await expect(page.getByText('Why a city stays warm after sunset')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-12');await expect(page.getByText('Who benefits from a heritage visit?')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-13');await expect(page.getByText('What an open research record includes')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-14');await expect(page.getByText('What does a rent figure leave out?')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-15');await expect(page.getByText('What a volunteer count misses')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-16');await expect(page.getByText('A park within reach')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-17');await expect(page.getByText('The discussion board that earns its place')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-18');await expect(page.getByText('A clean-looking sky can mislead')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-19');await expect(page.getByText('The farm inside the city')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-20');await expect(page.getByText('More than a room of objects')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-21');await expect(page.getByText('The bicycle lane that ends too soon')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-22');await expect(page.getByText('A website that waits for its user')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-23');await expect(page.getByText('Where a living shoreline belongs')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-24');await expect(page.getByText('Art outside the gallery door')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-25');await expect(page.getByText('The package that never existed')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-26');await expect(page.getByText('A job with a learning plan')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-27');await expect(page.getByText('Small green spaces can form a network')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-28');await expect(page.getByText('A headline is a starting point')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-29');await expect(page.getByText('An accessible bus begins before boarding')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/exams/exam-30');await expect(page.getByText('Learning after the school years')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);

  await page.goto('/sections/reading/exam-08');await expect(page.getByText('When the sea rises with a storm')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/sections/listening/exam-12');await expect(page.getByText('A Trip Around the World')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/sections/listening/exam-13');await expect(page.getByText('NASA Seeks Public Help to Train AI for Mars Rovers')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/sections/listening/exam-14');await expect(page.getByText('Proposed Living Space at California University Causes Big Debate')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/sections/listening/exam-15');await expect(page.getByText('English Professor in Panama City Helps Families, Schools')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
  await page.goto('/sections/listening/exam-16');await expect(page.getByText('Images can help you retain vocabulary')).toBeVisible();await expect(page.locator('fieldset')).toHaveCount(30);
});
test('Listening plays three recordings on site in sequence and reveals transcript after submission',async({page})=>{
  const samples=8000,pcm=Buffer.alloc(44+samples*2);pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVE',8);pcm.write('fmt ',12);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(8000,24);pcm.writeUInt32LE(16000,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(samples*2,40);
  await page.route('https://voa-audio.voanews.eu/**',route=>route.fulfill({status:200,contentType:'audio/wav',body:pcm}));
  await page.goto('/sections/listening/exam-01');
  await expect(page.locator('fieldset')).toHaveCount(30);
  await expect(page.locator('audio')).toHaveCount(3);
  await expect(page.getByText('The problem is that translating a word',{exact:false})).toHaveCount(0);
  await page.getByRole('button',{name:'Начать таймер на 25 минут'}).click();
  for(let index=0;index<3;index++){
    await page.locator('.section-practice > section.panel').nth(index).getByRole('button',{name:'Слушать запись один раз'}).click();
    await expect(page.getByRole('button',{name:'Прослушано'})).toHaveCount(index+1,{timeout:10000});
  }
  await page.getByRole('button',{name:'Завершить и проверить ответы'}).click();
  await expect(page.getByRole('heading',{name:'Результат: 0 / 30'})).toBeVisible();
  await page.getByText('Транскрипт записи · VOA Learning English').first().click();
  await expect(page.getByText('The problem is that translating a word',{exact:false})).toBeVisible();
});
test('the first full exam advances through all four sections',async({page})=>{
  const samples=4000,pcm=Buffer.alloc(44+samples*2);pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVE',8);pcm.write('fmt ',12);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(8000,24);pcm.writeUInt32LE(16000,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(samples*2,40);
  await page.route('https://voa-audio.voanews.eu/**',route=>route.fulfill({status:200,contentType:'audio/wav',body:pcm}));
  await page.goto('/exams/exam-01');
  await expect(page.getByRole('heading',{name:'Reading',exact:true})).toBeVisible();
  await page.locator('fieldset').first().getByRole('radio',{name:'FALSE'}).check();
  await page.getByRole('button',{name:'Завершить Reading и продолжить'}).click();
  await expect(page.getByRole('heading',{name:'Listening',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Начать таймер на 25 минут'}).click();
  for(let index=0;index<3;index++){
    await page.locator('.section-practice > section.panel').nth(index).getByRole('button',{name:'Слушать запись один раз'}).click();
    await expect(page.getByRole('button',{name:'Прослушано'})).toHaveCount(index+1);
  }
  await page.getByRole('button',{name:'Завершить Listening и продолжить'}).click();
  await expect(page.getByRole('heading',{name:'Writing',exact:true})).toBeVisible();
  await page.getByLabel('Ваш ответ на Task 1').fill('The share of public transport increased after 2020.');
  await page.getByLabel('Ваш ответ на Task 2').fill('A city should consider both public transport and cycle lanes.');
  await page.getByRole('button',{name:'Завершить Writing и продолжить'}).click();
  await expect(page.getByRole('heading',{name:'Speaking',exact:true})).toBeVisible();
  for(let index=0;index<8;index++){
    await page.getByRole('button',{name:'Записать ответ',exact:true}).first().click();
    await page.waitForTimeout(150);
    await page.getByRole('button',{name:/Остановить/}).click();
    await expect(page.getByLabel('Прослушать ответ '+(index+1))).toBeVisible();
  }
  await page.getByRole('button',{name:'Завершить Speaking и экзамен'}).click();
  await expect(page.getByRole('heading',{name:'Все четыре секции пройдены'})).toBeVisible();
  await expect(page.getByText('Reading: 1 / 30 · Listening: 0 / 30')).toBeVisible();
  await page.reload();await expect(page.getByRole('heading',{name:'Все четыре секции пройдены'})).toBeVisible();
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
  const stop=page.getByRole('button',{name:/Остановить · 0:0[1-9]/}).first();
  await stop.click();
  await expect(page.getByLabel('Прослушать ответ 1')).toBeVisible();
  await page.reload();await expect(page.getByLabel('Прослушать ответ 1')).toBeVisible();
});
test('a complete Reading section saves answers and reveals evidence after submission',async({page})=>{
  await page.goto('/skills/reading');
  await page.getByRole('link',{name:'Открыть Reading'}).first().click();
  await expect(page.getByText('PASSAGE 3')).toBeVisible();
  await expect(page.locator('fieldset')).toHaveCount(30);
  await page.locator('fieldset').first().getByRole('radio',{name:'FALSE'}).check();
  await page.waitForTimeout(350);await page.reload();
  await expect(page.locator('fieldset').first().getByRole('radio',{name:'FALSE'})).toBeChecked();
  await page.getByRole('button',{name:'Завершить и проверить ответы'}).click();
  await expect(page.getByRole('heading',{name:'Результат: 1 / 30'})).toBeVisible();
  await expect(page.locator('fieldset').first().locator('blockquote')).toHaveText('Infiltrated water does not necessarily arrive at a deep groundwater store immediately.');
});
for(const route of ['/sections/reading/exam-01','/exams/exam-01']){
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    test(`Reading layout at ${viewport.width}px on ${route}`,async({page})=>{
      await page.setViewportSize(viewport);
      await page.goto(route);
      const passages=page.locator('.section-practice .passage');
      await expect(passages).toHaveCount(3);
      for(const passage of await passages.all()){
        const questions=passage.locator('..').locator('fieldset');
        await questions.nth(4).locator('legend').evaluate(legend=>legend.scrollIntoView({block:'center',behavior:'instant'}));
        const passageBox=(await passage.boundingBox())!;
        const firstQuestionBox=(await questions.first().boundingBox())!;
        expect(passageBox.y+passageBox.height).toBeLessThanOrEqual(firstQuestionBox.y);
      }

      const question=page.locator('.section-practice fieldset').nth(5);
      const options=question.locator('label');
      const firstOption=(await options.nth(0).boundingBox())!;
      const secondOption=(await options.nth(1).boundingBox())!;
      expect(firstOption.y+firstOption.height).toBeLessThanOrEqual(secondOption.y);
      await options.first().getByRole('radio').check();
      const answer=page.getByRole('textbox',{name:'Ответ на вопрос 8',exact:true});
      await answer.fill('impermeable surfaces');
      await expect(answer).toHaveValue('impermeable surfaces');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    });
  }
}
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
  const probe=await fs.mkdtemp(path.resolve('data/deny-probe-'));
  try{
    const privateFile=path.join(probe,'database.sqlite');
    await fs.writeFile(privateFile,'Test file. This is not a database.');
    const relativeUrl='/data/'+path.basename(probe)+'/database.sqlite';
    for(const file of [relativeUrl,'/content/practice.json','/apps/server/store.ts','/@fs'+privateFile]){
      const response=await page.request.get(file);
      expect(response.status(),file).toBe(403);
    }
  }finally{await fs.rm(probe,{recursive:true,force:true});}
});
