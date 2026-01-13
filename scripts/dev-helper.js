#!/usr/bin/env node
const { execSync } = require('child_process');
const { join } = require('path');

try {
  // Kill all existing Next.js development servers
  console.log('Cleaning up existing Next.js instances...');
  execSync('npx kill-port 3000 3001 3002 3003 3004 3005 3006 3007 3008 3009 3010');
  console.log('All ports cleared!');
  
  // Start Next.js with a clean environment
  console.log('Starting Next.js development server on port 3000...');
  require(join(process.cwd(), 'node_modules/.bin/next'));
} catch (error) {
  if (!error.message.includes('ENOENT')) {
    console.error('Error cleaning up ports:', error.message);
  }
  // Continue with Next
} 