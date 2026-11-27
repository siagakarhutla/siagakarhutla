/**
 * PM2 Ecosystem Configuration for SiagaKarhutla Backend
 *
 * CRITICAL: Must run in `fork` mode with `instances: 1` (single process) so all
 * HTTP requests share the exact same in-memory singleton data structures
 * (Stack, Queue, Doubly Circular Linked List, RegionTree, and RouteGraph).
 */
module.exports = {
  apps: [
    {
      name: 'siagakarhutla-backend',
      cwd: './backend',
      script: 'dist/index.js',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
    },
  ],
};
