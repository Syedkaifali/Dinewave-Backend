const fs = require('fs');
const path = require('path');

const blogDir = path.join('d:', 'MenuCraft-Backend', 'public', 'blog');
const files = fs.readdirSync(blogDir).filter(f => f.endsWith('.html'));

for (const file of files) {
    const filePath = path.join(blogDir, file);
    let content = fs.readFileSync(filePath, 'utf8');

    // 1. Replace DineWaves with DineWaves (careful not to replace in URL dinewaves.com)
    // We can replace DineWaves with DineWaves globally, EXCEPT if it is preceded by www. or followed by .com
    // Regex: lookbehind for not "www.", lookahead for not ".com"
    // Since JavaScript regex lookbehinds are supported in modern Node:
    content = content.replace(/(?<!www\.)DineWaves(?!\.com)/g, 'DineWaves');

    // 2. Fix og:url .html extension
    // Matches <meta property="og:url" content="https://www.dinewaves.com/blog/something.html" />
    content = content.replace(/(<meta property="og:url" content="[^"]+)\.html(" \/>)/g, '$1$2');

    // Also fixing mainEntityOfPage in schema just in case
    content = content.replace(/("@id": "https:\/\/www\.dinewaves\.com\/blog\/[^"]+)\.html(")/g, '$1$2');

    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated ${file}`);
}
