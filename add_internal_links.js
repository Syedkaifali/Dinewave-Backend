const fs = require('fs');
const path = require('path');

const blogDir = path.join(__dirname, 'public', 'blog');
const files = fs.readdirSync(blogDir).filter(f => f.endsWith('.html') && f !== 'index.html');

const replacements = [
    { regex: /(?<!<[^>]*)\b(FSSAI)\b/i, replace: '<a href="/blog/fssai-compliance-digital-menu-india.html" class="text-primary underline font-medium hover:text-primary-container transition-colors">FSSAI</a>' },
    { regex: /(?<!<[^>]*)\b(concierge setup)\b/i, replace: '<a href="/features.html" class="text-primary underline font-medium hover:text-primary-container transition-colors">concierge setup</a>' },
    { regex: /(?<!<[^>]*)(₹999|₹750|₹600)\b/i, replace: '<a href="/pricing.html" class="text-primary underline font-medium hover:text-primary-container transition-colors">$1</a>' },
    { regex: /(?<!<[^>]*)\b(QR Code Menu)\b/i, replace: '<a href="/index.html" class="text-primary underline font-medium hover:text-primary-container transition-colors">QR Code Menu</a>' }
];

let updatedCount = 0;

files.forEach(file => {
    const filePath = path.join(blogDir, file);
    let content = fs.readFileSync(filePath, 'utf8');
    let original = content;

    // Only apply inside the <article> tag or main content area to avoid breaking headers/footers
    const articleMatch = content.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch) {
        let articleContent = articleMatch[1];
        
        replacements.forEach(r => {
            // Apply only once per post
            if (r.regex.test(articleContent)) {
                articleContent = articleContent.replace(r.regex, r.replace);
            }
        });
        
        content = content.replace(articleMatch[1], articleContent);
    } else {
        // Fallback if no <article> tag
        replacements.forEach(r => {
            if (r.regex.test(content)) {
                content = content.replace(r.regex, r.replace);
            }
        });
    }

    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf8');
        updatedCount++;
        console.log(`Updated internal links in: ${file}`);
    }
});

console.log(`\nSuccessfully added contextual internal links to ${updatedCount} blog posts.`);
