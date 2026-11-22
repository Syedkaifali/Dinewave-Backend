const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'routes', 'menu.js');
let content = fs.readFileSync(filePath, 'utf8');

// Add Meta Description after <title>
content = content.replace(/<title>\$\{escapeHtml\(restaurant\.name\)\} - Menu<\/title>/g, `<title>\${escapeHtml(restaurant.name)} - Menu</title>\n  <meta name="description" content="View the digital menu for \${escapeHtml(restaurant.name)} on DineWaves.">`);

// Add visually hidden H1 after <body>
content = content.replace(/<body>/g, `<body>\n  <h1 class="sr-only" style="display:none;">\${escapeHtml(restaurant.name)} Menu</h1>`);

fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed SEO in routes/menu.js');
