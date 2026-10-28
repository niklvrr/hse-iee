import type {IncomingMessage,ServerResponse} from 'node:http';
import {createCloudApp} from '../apps/cloud/app.js';
import {loadConfig} from '../apps/cloud/config.js';
let app:ReturnType<typeof createCloudApp>['app']|undefined;
export default function handler(req:IncomingMessage,res:ServerResponse){
  try{
    if(!app)app=createCloudApp(loadConfig()).app;
    const url=new URL(req.url??'/','https://function.invalid');
    const route=url.searchParams.get('__path');
    if(route!==null){url.searchParams.delete('__path');req.url='/api/'+route+(url.searchParams.size?'?'+url.searchParams.toString():'');}
    return app(req,res);
  }catch{
    res.statusCode=503;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify({error:'Cloud environment is not configured',code:'configuration_missing'}));
  }
}
