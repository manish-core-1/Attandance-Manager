import fs from 'fs';
import path from 'path';

const pages = [
  'Dashboard', 'Subjects', 'Timetable', 'History', 'Statistics', 'Calculator', 'Settings'
];

const pagesDir = path.join(process.cwd(), 'src', 'pages');
const uiDir = path.join(process.cwd(), 'src', 'components', 'ui');
const componentsDir = path.join(process.cwd(), 'src', 'components');

fs.mkdirSync(pagesDir, { recursive: true });
fs.mkdirSync(uiDir, { recursive: true });
fs.mkdirSync(componentsDir, { recursive: true });

pages.forEach(page => {
  const content = `import React from 'react';

export default function ${page}() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">${page}</h1>
      <p className="text-muted-foreground">This is the ${page} page.</p>
    </div>
  );
}
`;
  fs.writeFileSync(path.join(pagesDir, `${page}.tsx`), content);
});

console.log("Stubs created.");
