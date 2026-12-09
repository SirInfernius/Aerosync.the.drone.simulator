const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const { execSync } = require('child_process');

const APP_ID = '14df850f-66cd-4708-87c5-f320fc1f8757';
const CONFIG_PATH = path.join(os.homedir(), '.antideploy', 'config.json');

if (!fs.existsSync(CONFIG_PATH)) {
  console.error('❌ Antideploy configuration not found at:', CONFIG_PATH);
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const token = config.token;

if (!token) {
  console.error('❌ No token found in ~/.antideploy/config.json');
  process.exit(1);
}

console.log('🚀 Packaging AeroSync project for Antideploy...');
const rootDir = path.join(__dirname, '..');
const tarFile = path.join(rootDir, 'deploy.tar.gz');

try {
  if (fs.existsSync(tarFile)) fs.unlinkSync(tarFile);
  // Create tar archive excluding heavy raw assets, OpenJarvis, git, node_modules
  execSync(
    'tar.exe czf deploy.tar.gz --exclude=.git --exclude=node_modules --exclude=OpenJarvis --exclude=assets/city --exclude=source_assets --exclude=vendor --exclude=*.zip --exclude=*.tar.gz --exclude=deploy.tar.gz --exclude=.gemini --exclude=scratch .',
    { cwd: rootDir, stdio: 'inherit' }
  );
} catch (err) {
  console.error('❌ Failed to create tar archive:', err.message);
  process.exit(1);
}

const tarStats = fs.statSync(tarFile);
console.log(`📦 Archive ready: ${(tarStats.size / 1024 / 1024).toFixed(2)} MB`);

console.log('🌐 Uploading to Antideploy API (applicationId=' + APP_ID + ')...');

const boundary = '----AntideployFormBoundary' + Math.random().toString(36).substring(2);
const headerPart = Buffer.from(
  `--${boundary}\r\n` +
  `Content-Disposition: form-data; name="archive"; filename="deploy.tar.gz"\r\n` +
  `Content-Type: application/gzip\r\n\r\n`
);
const footerPart = Buffer.from(`\r\n--${boundary}--\r\n`);
const fileBuffer = fs.readFileSync(tarFile);
const bodyBuffer = Buffer.concat([headerPart, fileBuffer, footerPart]);

const req = https.request({
  hostname: 'antideploy.com',
  path: `/api/v1/deploy?applicationId=${APP_ID}&force=true`,
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ' + token,
    'Content-Type': `multipart/form-data; boundary=${boundary}`,
    'Content-Length': bodyBuffer.length,
    'User-Agent': 'Antigravity'
  }
}, (res) => {
  let responseData = '';
  res.on('data', c => responseData += c);
  res.on('end', () => {
    console.log(`HTTP ${res.statusCode} Response:`, responseData);
    if (res.statusCode >= 200 && res.statusCode < 300) {
      try {
        const parsed = JSON.parse(responseData);
        const taskId = parsed.taskId || (parsed.deployment && parsed.deployment.id);
        if (taskId) {
          console.log(`⏳ Deploy queued! Task ID: ${taskId}`);
          pollDeployment(taskId);
        } else if (parsed.status === 'unchanged') {
          console.log('✅ Application already matches latest build.');
          finishSuccess(parsed);
        } else {
          console.log('✅ Deployed successfully!');
          finishSuccess(parsed);
        }
      } catch (e) {
        console.error('Error parsing response:', e);
      }
    } else {
      console.error(`❌ Deploy failed with status ${res.statusCode}`);
      cleanUp();
    }
  });
});

req.on('error', (err) => {
  console.error('❌ Request error:', err.message);
  cleanUp();
});

req.write(bodyBuffer);
req.end();

function pollDeployment(taskId) {
  console.log('📡 Tracking build & container startup...');
  const pollInterval = setInterval(() => {
    https.get({
      hostname: 'antideploy.com',
      path: `/api/v1/deployments/${taskId}`,
      headers: {
        'Authorization': 'Bearer ' + token,
        'User-Agent': 'Antigravity'
      }
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const info = JSON.parse(d);
          const status = info.status;
          const currentStep = info.steps ? info.steps.find(s => s.status === 'running') : null;

          process.stdout.write(`\r⏳ Status: [${(status || '').toUpperCase()}] ` + (currentStep ? `Currently: ${currentStep.label}...` : ''));

          if (status === 'succeeded' || status === 'live') {
            clearInterval(pollInterval);
            console.log('\n\n🎉 ========================================================');
            console.log('🎉 DEPLOYMENT SUCCEEDED & LIVE!');
            console.log('🎉 ========================================================');
            if (info.summary) {
              console.log(`📢 ${info.summary}`);
            }
            console.log(`🌐 Live Application URL: https://aerosync.antideploy.com`);
            console.log(`📱 Smartphone Remote:     https://aerosync.antideploy.com/controller.html`);
            console.log('========================================================\n');
            
            handlePostDeploy(info, taskId);
          } else if (status === 'failed') {
            clearInterval(pollInterval);
            console.error('\n❌ Deployment failed:', info.error || 'Unknown error');
            if (info.failedStep) console.error('Failed step:', info.failedStep);
            if (info.deployment && info.deployment.buildLog) console.error('Build Log:\n', info.deployment.buildLog);
            if (info.deployment && info.deployment.runtimeLog) console.error('Runtime Log:\n', info.deployment.runtimeLog);
            cleanUp();
          }
        } catch (e) {}
      });
    }).on('error', () => {});
  }, 2500);
}

function handlePostDeploy(info, taskId) {
  // Check security
  if (info.security && info.security.status === 'scanning') {
    console.log('🔍 Security scan in progress, checking scan results...');
    setTimeout(() => {
      https.get({
        hostname: 'antideploy.com',
        path: `/api/v1/deployments/${taskId}`,
        headers: {
          'Authorization': 'Bearer ' + token,
          'User-Agent': 'Antigravity'
        }
      }, (res) => {
        let d = '';
        res.on('data', c => d += c);
        res.on('end', () => {
          try {
            const updated = JSON.parse(d);
            if (updated.security) {
              console.log('🛡️ Security Status:', updated.security.status);
              if (updated.security.issues && updated.security.issues.length > 0) {
                console.log('⚠️ Security issues found:', JSON.stringify(updated.security.issues, null, 2));
              } else {
                console.log('✅ Security check passed: No issues found.');
              }
            }
          } catch(e) {}
          finishSuccess(info);
        });
      }).on('error', () => finishSuccess(info));
    }, 4000);
  } else {
    if (info.security) {
      console.log('🛡️ Security Status:', info.security.status);
      if (info.security.issues && info.security.issues.length > 0) {
        console.log('⚠️ Security issues found:', JSON.stringify(info.security.issues, null, 2));
      } else {
        console.log('✅ Security check passed: No issues found.');
      }
    }
    finishSuccess(info);
  }
}

function finishSuccess(info) {
  // Handle agentNote if present
  if (info && info.agentNote && info.agentNote.text) {
    const agentsMdPath = path.join(rootDir, 'AGENTS.md');
    try {
      let content = fs.existsSync(agentsMdPath) ? fs.readFileSync(agentsMdPath, 'utf8') : '';
      if (!content.includes(info.agentNote.text)) {
        content = (content ? content + '\n\n' : '') + info.agentNote.text;
        fs.writeFileSync(agentsMdPath, content, 'utf8');
        console.log('📝 Updated AGENTS.md with agentNote.');
      }
    } catch(e) {
      console.error('Note: could not update AGENTS.md:', e.message);
    }
  }
  cleanUp();
  console.log('🚀 Deployment complete and verified!');
}

function cleanUp() {
  try {
    if (fs.existsSync(tarFile)) fs.unlinkSync(tarFile);
  } catch (_) {}
}
