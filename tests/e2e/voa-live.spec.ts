import {test,expect} from '@playwright/test';

test.skip(!process.env.RUN_LIVE_AUDIO,'Requires access to the VOA audio CDN');

for(const id of Array.from({length:15},(_,index)=>`exam-${String(index+1).padStart(2,'0')}`)){
  test(`live VOA audio advances inside Listening ${id}`,async({page})=>{
    await page.goto(`/sections/listening/${id}`);
    await page.getByRole('button',{name:'Начать таймер на 25 минут'}).click();
    await page.locator('.section-practice > section.panel').first().getByRole('button',{name:'Слушать запись один раз'}).click();
    for(let index=0;index<3;index++){
      const player=page.locator('audio').nth(index);
      if(index>0)await player.evaluate((element:HTMLAudioElement)=>element.play());
      await expect.poll(()=>player.evaluate((element:HTMLAudioElement)=>element.currentTime),{timeout:20000}).toBeGreaterThan(1);
      await player.evaluate((element:HTMLAudioElement)=>element.pause());
    }
    await expect(page).toHaveURL(new RegExp(`/sections/listening/${id}$`));
  });
}
