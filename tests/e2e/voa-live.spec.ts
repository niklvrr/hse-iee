import {test,expect} from '@playwright/test';

test.skip(!process.env.RUN_LIVE_AUDIO,'Requires access to the VOA audio CDN');

test('live VOA audio advances inside the Listening page',async({page})=>{
  await page.goto('/sections/listening/exam-01');
  await page.getByRole('button',{name:'Начать таймер на 25 минут'}).click();
  await page.locator('.section-practice > section.panel').first().getByRole('button',{name:'Слушать запись один раз'}).click();
  await expect.poll(()=>page.locator('audio').first().evaluate((element:HTMLAudioElement)=>element.currentTime),{timeout:20000}).toBeGreaterThan(1);
  await expect(page).toHaveURL(/\/sections\/listening\/exam-01$/);
});
