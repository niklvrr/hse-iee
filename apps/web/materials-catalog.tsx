import React,{useState} from 'react';
import {ArrowRight,FileText} from 'lucide-react';

export const bundledMaterials=[
  {name:'Listening на максимум.pdf',file:'listening.pdf',bytes:128242},
  {name:'Reading checklist: как сдать на максимум.pdf',file:'reading-checklist.pdf',bytes:139906},
  {name:'Speaking_checklist:_как_успешно_рассказать_тему.pdf',file:'speaking-checklist.pdf',bytes:105049},
  {name:'Writing_checklist:_как_написать_эссе_на_экзамене.pdf',file:'writing-checklist.pdf',bytes:229249},
  {name:'Вводные слова: Writing + Speaking.pdf',file:'linking-words.pdf',bytes:127294},
  {name:'Времена_в_английском:_кратко_и_понятно.pdf',file:'tenses.pdf',bytes:478775},
  {name:'Памятка синонимов .pdf',file:'synonyms.pdf',bytes:60938},
  {name:'Предлоги.pdf',file:'prepositions.pdf',bytes:113651},
  {name:'Устойчивые выражения .pdf',file:'expressions.pdf',bytes:76208},
].map(item=>({...item,id:'bundled-'+item.file,type:'pdf',folder:'Учебные материалы',url:'/pdf/'+item.file,tags:'',favorite:false,studied:false,description:'PDF из учебной подборки приложения.',bundled:true}));

export function PublicMaterials(){
  const [query,setQuery]=useState('');
  return <main className="public-materials"><div className="page-heading"><div><div className="eyebrow">УЧЕБНАЯ ПОДБОРКА</div><h1>Полезные материалы</h1><p>PDF для подготовки к независимому экзамену.</p></div><a className="button" href="/">На главную</a></div><div className="toolbar"><input aria-label="Поиск материалов" placeholder="Название…" value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="material-grid">{bundledMaterials.filter(m=>m.name.toLowerCase().includes(query.toLowerCase())).map(m=><article className="panel material" key={m.id}><span className="file-icon"><FileText size={24}/></span><h3>{m.name}</h3><small>PDF · {Math.round(m.bytes/1024)} KB</small><p>{m.description}</p><a className="button" href={m.url} target="_blank" rel="noreferrer">Открыть файл <ArrowRight size={15}/></a></article>)}</div></main>;
}
