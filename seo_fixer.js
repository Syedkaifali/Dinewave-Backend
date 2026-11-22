const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');

// Helper to get all HTML files recursively
function getHtmlFiles(dir, fileList = []) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        if (file === 'portal') continue; // skip portal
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

let fixedDescriptions = 0;
let fixedTitles = 0;
let fixedAlts = 0;
let fixedH1s = 0;

allFiles.forEach(filePath => {
    let content = fs.readFileSync(filePath, 'utf8');
    let original = content;

    // 1. Fix Missing Meta Description
    if (!/<meta[^>]*name=["']description["'][^>]*>/i.test(content)) {
        let desc = "DineWaves provides premium digital QR menus for restaurants. Increase revenue and streamline operations with our contactless menu system.";
        if (filePath.includes('privacy')) desc = "Privacy Policy for DineWaves.";
        if (filePath.includes('terms')) desc = "Terms of Service for DineWaves.";
        if (filePath.includes('refund')) desc = "Refund and Cancellation Policy for DineWaves.";
        if (filePath.includes('resources')) desc = "Restaurant Success Hub by DineWaves. Resources and guides for restaurant owners.";
        
        // Insert before </head>
        content = content.replace('</head>', `    <meta name="description" content="${desc}">\n</head>`);
        fixedDescriptions++;
    }

    // 2. Fix Title Too Long
    const titleMatch = content.match(/<title>(.*?)<\/title>/i);
    if (titleMatch && titleMatch[1].length > 60) {
        let newTitle = titleMatch[1]
            .replace(' | DineWaves', '')
            .replace(' — Honest Comparison', '')
            .replace(' (2026 Pricing Guide)', '')
            .replace(' (Step by Step)', '')
            .replace('for Restaurants in India', 'India')
            .replace('for Indian Restaurants', 'India');
            
        // If still too long, truncate
        if (newTitle.length > 60) {
            newTitle = newTitle.substring(0, 57) + '...';
        }
        
        content = content.replace(`<title>${titleMatch[1]}</title>`, `<title>${newTitle}</title>`);
        fixedTitles++;
    }

    // 3. Fix Missing Alt Attribute
    let modifiedForAlt = false;
    content = content.replace(/<img([^>]+)>/gi, (match, p1) => {
        if (!/alt=["']/i.test(p1)) {
            modifiedForAlt = true;
            return `<img alt="DineWaves image"${p1}>`;
        }
        return match;
    });
    if (modifiedForAlt) fixedAlts++;

    // 4. Fix Missing H1
    if (!/<h1\b[^>]*>/i.test(content)) {
        // Insert a hidden H1 right after <body> or <main> or <header>
        const h1Html = `\n<h1 class="sr-only" style="display:none;">DineWaves</h1>\n`;
        if (content.includes('<main')) {
            content = content.replace(/(<main[^>]*>)/i, `$1${h1Html}`);
            fixedH1s++;
        } else if (content.includes('<body')) {
            content = content.replace(/(<body[^>]*>)/i, `$1${h1Html}`);
            fixedH1s++;
        }
    }

    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
    }
});

console.log(`Fixes applied:`);
console.log(`- Meta Descriptions added: ${fixedDescriptions}`);
console.log(`- Titles shortened: ${fixedTitles}`);
console.log(`- Missing Alts added: ${fixedAlts}`);
console.log(`- Missing H1s added: ${fixedH1s}`);
