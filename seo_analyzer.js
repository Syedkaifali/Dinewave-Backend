const fs = require('fs');
const path = require('path');

function analyzeFiles(dir) {
    const files = fs.readdirSync(dir);
    
    files.forEach(file => {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        
        if (stat.isDirectory()) {
            if (file !== 'portal' && file !== 'images' && file !== 'video') {
                analyzeFiles(fullPath);
            }
        } else if (file.endsWith('.html')) {
            const content = fs.readFileSync(fullPath, 'utf8');
            
            // 1. Missing Meta Description
            if (!/<meta[^>]*name=["']description["'][^>]*>/i.test(content)) {
                console.log(`[Missing Description] ${fullPath}`);
            }
            
            // 2. Title too long (> 60 chars)
            const titleMatch = content.match(/<title>(.*?)<\/title>/i);
            if (titleMatch) {
                if (titleMatch[1].length > 60) {
                    console.log(`[Title Too Long (${titleMatch[1].length})] ${fullPath} -> ${titleMatch[1]}`);
                }
            } else {
                console.log(`[Missing Title] ${fullPath}`);
            }
            
            // 3. Missing Alt Attribute
            const imgRegex = /<img([^>]+)>/gi;
            let imgMatch;
            while ((imgMatch = imgRegex.exec(content)) !== null) {
                if (!/alt=["']/i.test(imgMatch[1])) {
                    console.log(`[Missing Alt] ${fullPath} -> ${imgMatch[0]}`);
                }
            }
            
            // 4. Missing H1
            if (!/<h1\b[^>]*>/i.test(content)) {
                console.log(`[Missing H1] ${fullPath}`);
            }
        }
    });
}

analyzeFiles(path.join(__dirname, 'public'));
