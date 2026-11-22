const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'public');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));

const citiesBlock = `
            <div>
                <h5 class="font-label-bold text-label-bold text-on-surface mb-6">Cities</h5>
                <ul class="space-y-4">
                    <li><a class="text-on-surface-variant hover:text-primary transition-colors" href="/mumbai.html">Mumbai</a></li>
                    <li><a class="text-on-surface-variant hover:text-primary transition-colors" href="/delhi.html">Delhi</a></li>
                    <li><a class="text-on-surface-variant hover:text-primary transition-colors" href="/bangalore.html">Bangalore</a></li>
                    <li><a class="text-on-surface-variant hover:text-primary transition-colors" href="/hyderabad.html">Hyderabad</a></li>
                    <li><a class="text-on-surface-variant hover:text-primary transition-colors" href="/pune.html">Pune</a></li>
                    <li><a class="text-on-surface-variant hover:text-primary transition-colors" href="/chennai.html">Chennai</a></li>
                </ul>
            </div>`;

let count = 0;
files.forEach(f => {
    let html = fs.readFileSync(path.join(dir, f), 'utf8');
    
    // Check if Company block exists in footer
    if (html.includes('>Company</h5>') || html.includes('>Company</h3>')) {
        if (!html.includes('>Cities</h5>') && !html.includes('>Cities</h3>')) {
            html = html.replace(/lg:grid-cols-4/g, 'lg:grid-cols-5');
            
            const companyIndex = Math.max(html.indexOf('>Company</h5>'), html.indexOf('>Company</h3>'));
            if (companyIndex > -1) {
                const ulEndIndex = html.indexOf('</ul>', companyIndex) + 5;
                const divEndIndex = html.indexOf('</div>', ulEndIndex) + 6;
                html = html.slice(0, divEndIndex) + '\n' + citiesBlock + html.slice(divEndIndex);
                
                fs.writeFileSync(path.join(dir, f), html);
                count++;
            }
        }
    }
});
console.log(`Updated footers in ${count} files.`);
