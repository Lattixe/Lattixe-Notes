const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

// Kill any process running on port 3000
exec('npx kill-port 3000', (error) => {
  // Start Next.js dev server
  const nextDev = exec('next dev');
  
  // Forward stdout and stderr to the console
  nextDev.stdout.pipe(process.stdout);
  nextDev.stderr.pipe(process.stderr);
  
  console.log('Development server running on http://localhost:3000');
}); 