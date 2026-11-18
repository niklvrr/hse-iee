import {defineConfig,devices} from '@playwright/test';
import path from 'node:path';
export default defineConfig({
  testDir:'tests/e2e',fullyParallel:false,workers:1,timeout:45000,
  use:{baseURL:'http://127.0.0.1:4330',trace:'retain-on-failure',...devices['Desktop Chrome'],permissions:['microphone'],launchOptions:{args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',...(process.env.HSE_VOA_AUDIO_IP?[`--host-resolver-rules=MAP voa-audio.voanews.eu ${process.env.HSE_VOA_AUDIO_IP}`]:[])]}},
  webServer:{command:'npm run dev',url:'http://127.0.0.1:4330/api/state',reuseExistingServer:false,timeout:60000,env:{PORT:'4330',HSE_DATA_DIR:path.resolve('data/e2e-'+Date.now())}},
});
