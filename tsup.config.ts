import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  target: 'node18',
  platform: 'node',
  clean: true,
  // 依赖全部内联，安装后不需要 node_modules
  noExternal: ['lz-string', 'fuse.js'],
  dts: false,
  sourcemap: false,
  banner: { js: '#!/usr/bin/env node' },
});
