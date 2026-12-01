export const hsePdf = 'https://lang.hse.ru/mirror/pubs/share/890247944';
export const hsePdfPage = (page:number) => `${hsePdf}#page=${page}`;

type HseSample = {
  id:string;
  theme:string;
  reading:[{page:number; keys:string[]},{page:number; keys:string[]},{page:number; keys:string[]}];
  chartPage:number;
  task1:{prompt:string};
  task2:string;
  speaking:{page:number; warmup:[]; monologue:string; discussion:[string,string,string,string]};
};

export const hseSamples:HseSample[] = [
  {
    id:'hse-2024-1',
    theme:'Демоверсия ВШЭ 2024 · Вариант 1',
    reading:[
      {page:2,keys:['VIII','IV','VII','I','VI','II','False','True','Not Given','False']},
      {page:6,keys:['C','C','B','C','A','Yes','Yes','No','No','Not Given']},
      {page:10,keys:['D','A','A','C','B','B','visual elements','insight/insights','probability','analytical thinkers']},
    ],
    chartPage:15,
    task1:{prompt:'Compare the research expenditure of five pharmaceutical firms in 2012 and 2018 and their projected expenditure in 2022. Summarize the main patterns and highlight significant differences.'},
    task2:'Does a strongly competitive atmosphere help people at school and at work? Explain your view, weighing the advantages and disadvantages and supporting your arguments with evidence.',
    speaking:{
      page:20,
      warmup:[],
      monologue:'Describe something you saw on television or a streaming platform that stayed with you. Explain how it affected you.',
      discussion:[
        'What influences school leavers when they decide which university course to apply for?',
        'What difficulties do students typically face when they first enter university?',
        'Which three abilities should students develop before graduating from university, and why?',
        'What might put new graduates off moving to the countryside to take a job?',
      ],
    },
  },
  {
    id:'hse-2024-2',
    theme:'Демоверсия ВШЭ 2024 · Вариант 2',
    reading:[
      {page:22,keys:['VIII','III','IV','II','V','VI','B','B','C','C']},
      {page:25,keys:['Not Given','Yes','Yes','No','No','No','A','B','D','C']},
      {page:29,keys:['True','False','True','Not Given','True','False','surface area/surface','human-specific sequence/human-specific gene','replicate','abnormal mutation/mutation/disease']},
    ],
    chartPage:32,
    task1:{prompt:'Summarize how cinema attendance in 2018 differed by gender and film genre. Use the pie chart to describe the age distribution of the audience and compare the most important figures.'},
    task2:'Why might science, technology, engineering and mathematics be attracting more secondary-school and university students? Develop your explanation and support it with relevant evidence.',
    speaking:{
      page:40,
      warmup:[],
      monologue:'Describe a song that had a strong emotional effect on you when you first heard it. Explain what made that experience memorable.',
      discussion:[
        'What difficulties can students run into when they take classes remotely?',
        'How valuable is joining university clubs or attending campus events for students? Explain your view.',
        'Which three habits should students steer clear of when revising for a major test, and why?',
        'How could your profession encourage more young people to join it in the coming years?',
      ],
    },
  },
];
