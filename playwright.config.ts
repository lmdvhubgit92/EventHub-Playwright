import { defineConfig } from '@playwright/test';
import * as dotenv from 'dotenv';

dotenv.config();

export default defineConfig({
  testDir: './tests/api',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.API_BASE_URL || 'https://api.eventhub.rahulshettyacademy.com/api',
    extraHTTPHeaders: {
      Accept: 'application/json',
    },
  },
});