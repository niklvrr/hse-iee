import {defineConfig,devices} from '@playwright/test';
if(!process.env.DATABASE_TEST_URL)throw new Error('DATABASE_TEST_URL is required; never use the production database.');
export default defineConfig({
  testDir:'tests/cloud-e2e',workers:1,fullyParallel:false,timeout:45000,
  use:{baseURL:'http://127.0.0.1:4332',...devices['Desktop Chrome'],trace:'retain-on-failure',permissions:['microphone'],launchOptions:{args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']}},
  webServer:{command:'tsx tests/helpers/cloud-server.ts',url:'http://127.0.0.1:4332/api/health',env:{HSE_CLOUD_TEST_SERVER:'1'},reuseExistingServer:false,timeout:60000},
});
