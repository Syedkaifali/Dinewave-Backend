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
    let modified = false;

    // Remove any existing sr-only generic H1s to avoid duplicates
    content = content.replace(/<h1 class="sr-only"[^>]*>.*?<\/h1>/gi, '');

    const fileName = path.basename(file, '.html');
    
    // Inject a highly optimized Semantic SR-Only H1 directly after body tag
    let optimalH1 = "Premium Digital QR Menu Platform for Restaurants";
    if (fileName === 'index') {
        optimalH1 = "DineWaves: Premium Digital QR Menu Platform & Restaurant Management System";
    } else if (fileName.includes('bangalore') || fileName.includes('mumbai') || fileName.includes('delhi') || fileName.includes('pune') || fileName.includes('chennai') || fileName.includes('hyderabad')) {
        const city = fileName.charAt(0).toUpperCase() + fileName.slice(1);
        optimalH1 = `Best Digital QR Code Menu for Restaurants in ${city} | DineWaves`;
    } else if (file.includes('blog')) {
        optimalH1 = ""; // Blogs usually have their own visible H1s, skip injecting sr-only here
    } else {
        const readableName = fileName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        optimalH1 = `DineWaves - ${readableName}`;
    }

    if (optimalH1 && content.includes('<body')) {
        // Insert right after <body>
        content = content.replace(/(<body[^>]*>)/i, `$1\n    <h1 class="sr-only" style="position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border-width: 0;">${optimalH1}</h1>`);
        modified = true;
    }

    if (modified) {
        fs.writeFileSync(file, content, 'utf8');
    }
});

console.log('Semantic H1 Optimization Applied.');
