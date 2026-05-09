const fs = require('fs');
const file = 'components/StarKBWizard.tsx';
let content = fs.readFileSync(file, 'utf8');

const search = `    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GITHUB_AUTH_SUCCESS') {`;

const replace = `    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'GITHUB_AUTH_SUCCESS') {`;

if (content.includes(search)) {
    content = content.replace(search, replace);
    fs.writeFileSync(file, content);
    console.log("Fix applied successfully.");
} else {
    console.log("Could not find the target code to replace.");
}
