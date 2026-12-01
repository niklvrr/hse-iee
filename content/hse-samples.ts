import {hseReading,type HseReadingPassage} from './hse-reading.js';

export const hsePdf = 'https://lang.hse.ru/mirror/pubs/share/890247944';
export const hsePdfPage = (page:number) => `${hsePdf}#page=${page}`;

export type HseWritingCharts = {
  title:string;
  unit:string;
  maximum:number;
  categories:string[];
  series:{name:string;values:number[]}[];
  ageGroups?:{name:string;value:number}[];
};

type HseSample = {
  id:string;
  theme:string;
  reading:[HseReadingPassage,HseReadingPassage,HseReadingPassage];
  writingCharts:HseWritingCharts;
  task1:{prompt:string};
  task2:string;
  speaking:{page:number; warmup:[]; monologue:string; discussion:[string,string,string,string]};
};

export const hseSamples:HseSample[] = [
  {
    id:'hse-2024-1',
    theme:'Демоверсия ВШЭ 2024 · Вариант 1',
    reading:hseReading['hse-2024-1'],
    writingCharts:{
      title:'Pharmaceutical research spending',
      unit:'USD billions',
      maximum:60,
      categories:['Novas','Fleming','Biopharm','Avicenna','Pharm'],
      series:[
        {name:'2012',values:[2.9,5.2,0.3,2.5,9.4]},
        {name:'2018',values:[16.1,14.1,6,10.5,12.4]},
        {name:'2022 (estimated)',values:[56.9,30.9,24.6,23,21.9]},
      ],
    },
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
    reading:hseReading['hse-2024-2'],
    writingCharts:{
      title:'Cinema attendance by genre and gender, 2018',
      unit:'Millions of people',
      maximum:50,
      categories:['Action','Romcom','Historical drama','Western'],
      series:[
        {name:'Men',values:[46,38,24,5]},
        {name:'Women',values:[29,27,31,8]},
      ],
      ageGroups:[
        {name:'18–25',value:31},
        {name:'26–44',value:38},
        {name:'45–55',value:25},
        {name:'56 and over',value:6},
      ],
    },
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
