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
    const fileName = path.basename(file, '.html');
    let modified = false;

    // 1. Fix Missing Alt Attributes Intelligently
    content = content.replace(/<img([^>]+)>/gi, (match, p1) => {
        if (!/alt=["'][^"']*["']/i.test(p1) && !/alt=""/i.test(p1)) {
            modified = true;
            // Guess alt based on src
            let altText = "DineWaves Digital Menu Feature";
            if (p1.includes('qr-stand')) altText = "Custom QR code standee for restaurant tables";
            if (p1.includes('scanning')) altText = "Customer scanning a DineWaves digital menu QR code";
            if (p1.includes('hero')) altText = "DineWaves restaurant digital menu interface showcase";
            if (p1.includes('blog-')) altText = "DineWaves blog illustration on restaurant management";
            
            // If it's a general Unsplash image, use a descriptive dining term
            if (p1.includes('unsplash')) altText = "Restaurant dining and food experience";
            
            return `<img alt="${altText}"${p1}>`;
        }
        return match;
    });

    // 2. LocalBusiness Localized SEO for City Pages
    const cities = ['bangalore', 'chennai', 'delhi', 'hyderabad', 'mumbai', 'pune'];
    if (cities.includes(fileName)) {
        const cityTitleCase = fileName.charAt(0).toUpperCase() + fileName.slice(1);
        const citySchema = `
    <!-- Local SEO Structured Data for ${cityTitleCase} -->
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      "name": "DineWaves ${cityTitleCase}",
      "image": "https://www.dinewaves.com/images/og-social.png",
      "url": "https://www.dinewaves.com/${fileName}.html",
      "telephone": "+91-7387340003",
      "priceRange": "₹₹",
      "areaServed": {
        "@type": "City",
        "name": "${cityTitleCase}",
        "addressCountry": "IN"
      },
      "description": "Get the best digital QR menu for your restaurant in ${cityTitleCase}. DineWaves helps local restaurants improve operations and increase revenue."
    }
    </script>
`;
        if (!content.includes(`LocalBusiness`)) {
            content = content.replace('</head>', `${citySchema}</head>`);
            modified = true;
        }

        // Make City Page Titles better
        const localTitle = `QR Code Menu for Restaurants in ${cityTitleCase} | DineWaves`;
        content = content.replace(/<title>.*?<\/title>/si, `<title>${localTitle}</title>`);
    }

    if (modified) {
        fs.writeFileSync(file, content, 'utf8');
    }
});

console.log('Advanced Alt-Tag & Local SEO City Schema generation complete.');
