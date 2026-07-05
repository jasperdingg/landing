import { defineConfig } from 'vite';

export default defineConfig({
  base: '/landing/',
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
  },
});
