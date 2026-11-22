const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');

function getHtmlFiles(dir, fileList = []) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        if (file.includes('portal')) continue;
        const filePath = path.join(dir, file);
        if (fs.statSync(filePath).isDirectory()) {
            getHtmlFiles(filePath, fileList);
        } else if (filePath.endsWith('.html')) {
            fileList.push(filePath);
        }
    }
    return fileList;
}

const allFiles = getHtmlFiles(publicDir);

allFiles.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // Trim titles longer than 60 characters
    const titleMatch = content.match(/<title>(.*?)<\/title>/i);
    if (titleMatch && titleMatch[1].length > 60) {
        let newTitle = titleMatch[1]
            .replace(' - DineWaves Insights', ' | DineWaves')
            .replace(' - DineWaves', '');
            
        if (newTitle.length > 60) {
            newTitle = newTitle.substring(0, 57) + '...';
        }
        
        content = content.replace(`<title>${titleMatch[1]}</title>`, `<title>${newTitle}</title>`);
        
        // Also update OG and Twitter titles to match
        content = content.replace(new RegExp(`content="${titleMatch[1].replace(/[.*+?^$\/{}()|\[\]\\]/g, '\\$&')}"`, 'g'), `content="${newTitle}"`);
        
        fs.writeFileSync(file, content, 'utf8');
    }
});

console.log('Title length optimization complete.');
