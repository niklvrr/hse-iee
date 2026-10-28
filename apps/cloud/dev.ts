import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import {createCloudApp} from './app';
import {loadConfig} from './config';
const config=loadConfig(),{app,db}=createCloudApp(config);
if(process.env.NODE_ENV==='production'){app.use(express.static(path.resolve('dist/web')));app.get('/{*path}',(_r,s)=>s.sendFile(path.resolve('dist/web/index.html')));}
else{const {createServer}=await import('vite');const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);}
const port=Number(new URL(config.APP_URL).port||4311);
const server=app.listen(port,'127.0.0.1',()=>console.log(`Cloud development: ${config.APP_URL}`));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>db.close().then(()=>process.exit(0))));
