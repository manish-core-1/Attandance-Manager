const fs = require('fs');
const path = require('path');

const dir = './src';
const walk = (d) => {
  let results = [];
  const list = fs.readdirSync(d);
  list.forEach((file) => {
    file = path.join(d, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      results.push(file);
    }
  });
  return results;
};

const files = walk(dir);

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;
  
  content = content.replace(/useLiveQuery\(\(\) => db\.subjects\.toArray\(\)\)/g, "useLiveQuery<Subject>('subjects')");
  content = content.replace(/useLiveQuery\(\(\) => db\.attendance\.toArray\(\)\)/g, "useLiveQuery<AttendanceRecord>('attendance')");
  content = content.replace(/useLiveQuery\(\(\) => db\.timetable\.toArray\(\)\)/g, "useLiveQuery<TimetableEntry>('timetable')");
  content = content.replace(/useLiveQuery\(\(\) => db\.customNotifications\.toArray\(\)\)/g, "useLiveQuery<CustomNotification>('customNotifications')");

  if (content !== original) {
    // Add type imports if necessary
    const types = [];
    if (content.includes("useLiveQuery<Subject>") && !content.includes("Subject")) types.push("Subject");
    if (content.includes("useLiveQuery<AttendanceRecord>") && !content.includes("AttendanceRecord")) types.push("AttendanceRecord");
    if (content.includes("useLiveQuery<TimetableEntry>") && !content.includes("TimetableEntry")) types.push("TimetableEntry");
    if (content.includes("useLiveQuery<CustomNotification>") && !content.includes("CustomNotification")) types.push("CustomNotification");
    
    if (types.length > 0) {
        content = content.replace(/import \{.*?useLiveQuery.*?\} from '\.\.\/lib\/db'/, (match) => {
            return match.replace("useLiveQuery", `useLiveQuery, type ${types.join(", type ")}`);
        });
    }

    fs.writeFileSync(file, content);
    console.log("Updated", file);
  }
});
