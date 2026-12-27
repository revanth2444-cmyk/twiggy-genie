import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
export default defineConfig({
  testDir:'./browser-tests',
  use:{baseURL:'http://127.0.0.1:3229',channel:'msedge',headless:true},
  webServer:{
    command:'node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3229',
    url:'http://127.0.0.1:3229/api/health',
    env:{TWIGGY_DB_PATH:join(process.cwd(),'work','browser-test.sqlite')},
    reuseExistingServer:false,timeout:120000
  }
});
