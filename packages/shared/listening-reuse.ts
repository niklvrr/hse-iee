export const uniqueListeningSections=15;

export function listeningSourceExamId(examId:string):string|null{
  const match=/^exam-(0[1-9]|[12][0-9]|30)$/.exec(examId);
  if(!match)return null;
  const number=Number(match[1]);
  const sourceNumber=((number-1)%uniqueListeningSections)+1;
  return `exam-${String(sourceNumber).padStart(2,'0')}`;
}
