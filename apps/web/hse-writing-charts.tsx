import {Bar,BarChart,CartesianGrid,Cell,Legend,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import type {HseWritingCharts as ChartData} from '../../content/hse-samples';

const barColors=['#3655d6','#59a18b','#bd6836'];
const pieColors=['#3655d6','#59a18b','#bd6836','#8c68ad'];

export function HseWritingCharts({data}:{data:ChartData}){
  const rows=data.categories.map((name,index)=>({
    name,
    ...Object.fromEntries(data.series.map(series=>[series.name,series.values[index]])),
  }));
  return <div lang="en">
    <figure className="chart hse-writing-chart">
      <figcaption>{data.title} · {data.unit}</figcaption>
      <ResponsiveContainer width="100%" height={data.categories.length*58+56}>
        <BarChart data={rows} layout="vertical">
          <CartesianGrid horizontal={false} stroke="var(--border)"/>
          <XAxis type="number" domain={[0,data.maximum]} tickFormatter={String}/>
          <YAxis type="category" dataKey="name" width={104} tick={{fontSize:11}}/>
          <Legend/>
          <Tooltip/>
          {data.series.map((series,index)=><Bar key={series.name} dataKey={series.name} fill={barColors[index]} isAnimationActive={false}/>)}
        </BarChart>
      </ResponsiveContainer>
      <details>
        <summary>Values (approximate)</summary>
        <table>
          <thead><tr><th scope="col">Category</th>{data.series.map(series=><th key={series.name} scope="col">{series.name}</th>)}</tr></thead>
          <tbody>{data.categories.map((name,index)=><tr key={name}>
            <th scope="row">{name}</th>{data.series.map(series=><td key={series.name}>{series.values[index]}</td>)}
          </tr>)}</tbody>
        </table>
      </details>
    </figure>
    {data.ageGroups&&<figure className="chart hse-writing-chart">
      <figcaption>Age distribution of cinema audiences, 2018</figcaption>
      <ResponsiveContainer width="100%" height={245}>
        <PieChart>
          <Pie data={data.ageGroups} dataKey="value" nameKey="name" outerRadius={78} label={({value})=>`${value}%`} isAnimationActive={false}>
            {data.ageGroups.map((group,index)=><Cell key={group.name} fill={pieColors[index]}/>)}
          </Pie>
          <Legend/>
          <Tooltip formatter={value=>`${value}%`}/>
        </PieChart>
      </ResponsiveContainer>
      <details>
        <summary>Values</summary>
        <table>
          <thead><tr><th scope="col">Age group</th><th scope="col">Share</th></tr></thead>
          <tbody>{data.ageGroups.map(group=><tr key={group.name}><th scope="row">{group.name}</th><td>{group.value}%</td></tr>)}</tbody>
        </table>
      </details>
    </figure>}
  </div>;
}
