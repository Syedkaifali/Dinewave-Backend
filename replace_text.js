const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        file = path.join(dir, file);
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) { 
            results = results.concat(walk(file));
        } else {
            if (file.endsWith('.html') || file.endsWith('.js')) {
                results.push(file);
            }
        }
    });
    return results;
}

const files = walk(path.join(__dirname, 'public'));

let replacedCount = 0;

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let original = content;

    // 48 hours -> 2 minutes
    content = content.replace(/48 hours/gi, match => {
        if (match === '48 Hours') return '2 Minutes';
        return '2 minutes';
    });
    content = content.replace(/48 hrs/gi, '2 mins');
    
    // Trial strings
    content = content.replace(/Start your 14-day free trial today\.?/gi, 'Get started today.');
    content = content.replace(/Start Your 14-Day Free Trial/gi, 'Get Started Today');
    content = content.replace(/Start Free Trial/gi, 'Get Started');
    content = content.replace(/14-day free trial/gi, 'instant access');
    content = content.replace(/14-Day Free Trial/gi, 'Instant Access');
    content = content.replace(/14-day trial/gi, 'instant access');
    content = content.replace(/Free Trial/gi, 'Get Started');
    content = content.replace(/Free \/ Trial/gi, 'Free Tier');
    
    // Specific lines
    content = content.replace(/Get started with your 14-day trial/g, 'Get started today');

    if (content !== original) {
        fs.writeFileSync(file, content, 'utf8');
        replacedCount++;
        console.log('Updated:', file);
    }
});
console.log('Total files updated:', replacedCount);
