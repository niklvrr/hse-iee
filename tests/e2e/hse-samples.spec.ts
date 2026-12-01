import {expect,test} from '@playwright/test';

test('both HSE samples expose two assignments per skill and keep answers separate',async({page})=>{
  await page.goto('/exams');
  const catalog=page.locator('section.section-library').filter({has:page.getByRole('heading',{name:'Демоверсия ВШЭ 2024'})});
  await expect(catalog.getByRole('link',{name:'Открыть вариант'})).toHaveCount(2);
  await catalog.getByRole('link',{name:'Открыть вариант'}).first().click();

  const nav=page.getByRole('navigation',{name:'Разделы варианта'});
  await expect(nav.getByRole('link')).toHaveCount(3);
  await expect(page.getByRole('heading',{name:/Задание [12]$/})).toHaveCount(2);
  await expect(page.getByRole('link',{name:/Вопросы 21–30/})).toHaveAttribute('href',/#page=10$/);
  await page.getByLabel('Ответ на вопрос 1',{exact:true}).selectOption('VIII');
  await page.getByLabel('Ответ на вопрос 28',{exact:true}).fill('Insights');
  await page.getByRole('button',{name:'Завершить и проверить ответы'}).click();
  await expect(page.getByRole('heading',{name:'Результат: 2 / 30'})).toBeVisible();

  await nav.getByRole('link',{name:'Writing'}).click();
  await expect(page.getByRole('link',{name:/графики в PDF/})).toHaveAttribute('href',/#page=15$/);
  await page.getByLabel('Ваш ответ на Task 1').fill('Research spending rose.');
  await page.getByLabel('Ваш ответ на Task 2').fill('Competition has benefits and drawbacks.');
  await nav.getByRole('link',{name:'Speaking'}).click();
  await expect(page.getByRole('heading',{name:/Задание [12] ·/})).toHaveCount(2);
  await expect(page.getByRole('button',{name:'Записать ответ'})).toHaveCount(5);
  await page.getByRole('button',{name:'Записать ответ'}).first().click();
  await page.getByRole('button',{name:/Остановить/}).click();
  await expect(page.getByLabel('Прослушать ответ 1')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Прослушать ответ 1')).toBeVisible();
  await nav.getByRole('link',{name:'Writing'}).click();
  await expect(page.getByLabel('Ваш ответ на Task 1')).toHaveValue('Research spending rose.');
  await expect(page.getByLabel('Ваш ответ на Task 2')).toHaveValue('Competition has benefits and drawbacks.');

  await page.goto('/skills/reading');
  await page.getByRole('link',{name:'Решать Reading'}).last().click();
  await expect(page.getByRole('heading',{name:'Демоверсия ВШЭ 2024 · Вариант 2'})).toBeVisible();
  await expect(page.getByLabel('Ответ на вопрос 1',{exact:true})).toHaveValue('');
  await expect(page.getByRole('link',{name:/Вопросы 21–30/})).toHaveAttribute('href',/#page=29$/);
  await page.getByLabel('Ответ на вопрос 7',{exact:true}).selectOption('B');
  await page.getByLabel('Ответ на вопрос 27',{exact:true}).fill('surface');
  await page.getByRole('button',{name:'Завершить и проверить ответы'}).click();
  await expect(page.getByRole('heading',{name:'Результат: 2 / 30'})).toBeVisible();
  await nav.getByRole('link',{name:'Writing'}).click();
  await expect(page.getByRole('link',{name:/графики в PDF/})).toHaveAttribute('href',/#page=32$/);
  await expect(page.getByLabel('Ваш ответ на Task 1')).toHaveValue('');
  await nav.getByRole('link',{name:'Speaking'}).click();
  await expect(page.getByRole('button',{name:'Записать ответ'})).toHaveCount(5);
});
