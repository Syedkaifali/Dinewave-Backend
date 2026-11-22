const fs = require('fs');
const path = require('path');

const dir = 'd:/MenuCraft-Backend/public/blog';

function fixDir(d) {
    fs.readdirSync(d).forEach(f => {
        const fp = path.join(d, f);
        const stat = fs.statSync(fp);
        if (stat.isDirectory()) {
            fixDir(fp);
        } else if (f.endsWith('.html')) {
            let c = fs.readFileSync(fp, 'utf8');
            if (c.includes('material-icons')) {
                c = c.replace(/class="material-icons"/g, 'class="material-symbols-outlined"');
                fs.writeFileSync(fp, c, 'utf8');
                console.log('Fixed:', f);
            }
        }
    });
}

fixDir(dir);

// Also fix display=swap to display=block in blog font links
fs.readdirSync(dir).forEach(f => {
    const fp = path.join(dir, f);
    if (!f.endsWith('.html')) return;
    let c = fs.readFileSync(fp, 'utf8');
    if (c.includes('display=swap') && c.includes('Material+Symbols')) {
        c = c.replace(/Material\+Symbols\+Outlined([^"]*?)display=swap/g, 'Material+Symbols+Outlined$1display=block');
        fs.writeFileSync(fp, c, 'utf8');
        console.log('Fixed font-display:', f);
    }
});

console.log('Done.');
