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

const globalSchema = `
    <!-- Global Structured Data -->
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": "https://www.dinewaves.com/#website",
          "url": "https://www.dinewaves.com/",
          "name": "DineWaves",
          "description": "Premium Digital QR Menu Platform for Restaurants in India",
          "publisher": {
            "@id": "https://www.dinewaves.com/#organization"
          }
        },
        {
          "@type": "Organization",
          "@id": "https://www.dinewaves.com/#organization",
          "name": "DineWaves",
          "url": "https://www.dinewaves.com/",
          "logo": {
            "@type": "ImageObject",
            "url": "https://www.dinewaves.com/favicon.png"
          },
          "contactPoint": {
            "@type": "ContactPoint",
            "telephone": "+91-7387340003",
            "contactType": "customer support",
            "areaServed": "IN",
            "availableLanguage": ["English", "Hindi"]
          },
          "sameAs": [
            "https://www.instagram.com/dinewaves/"
          ]
        },
        {
          "@type": "SoftwareApplication",
          "@id": "https://www.dinewaves.com/#software",
          "name": "DineWaves Digital Menu",
          "applicationCategory": "BusinessApplication",
          "operatingSystem": "Web",
          "offers": {
            "@type": "Offer",
            "price": "750",
            "priceCurrency": "INR"
          }
        }
      ]
    }
    </script>
`;

allFiles.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // Base SEO info based on file path
    let title = "DineWaves | Digital QR Menu Platform for Restaurants";
    let desc = "Replace your paper menus with a dynamic, premium digital QR menu. Increase table turnover and order value instantly with DineWaves.";
    const fileName = path.basename(file, '.html');
    
    if (fileName === 'index') {
        title = "DineWaves - Platform for Premium Digital QR Menus";
        desc = "The leading web-app platform for restaurants to develop digital menus, capture customer orders, and integrate live kitchen display systems.";
    } else if (file.includes('/blog/')) {
        const readableName = fileName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        title = `${readableName} - DineWaves Insights`;
        desc = `Read our comprehensive guide on ${readableName}. Learn how digital QR menus and technology are transforming the restaurant industry in India.`;
    } else if (fileName !== 'index' && fileName !== 'index-old') {
        const readableName = fileName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        title = `${readableName} - DineWaves`;
    }

    // Replace <title>
    if (/<title>.*?<\/title>/si.test(content)) {
        content = content.replace(/<title>.*?<\/title>/si, `<title>${title}</title>`);
    } else {
        content = content.replace('<head>', `<head>\n    <title>${title}</title>`);
    }

    // Replace or Insert <meta name="description">
    if (/<meta[^>]*name=["']description["'][^>]*>/i.test(content)) {
        content = content.replace(/<meta[^>]*name=["']description["'][^>]*>/i, `<meta name="description" content="${desc}" />`);
    } else {
        content = content.replace('</title>', `</title>\n    <meta name="description" content="${desc}" />`);
    }

    // Replace or Insert OG and Twitter tags
    const ogTags = `
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="DineWaves" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:url" content="https://www.dinewaves.com/" />
    <meta property="og:image" content="https://www.dinewaves.com/images/og-social.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="https://www.dinewaves.com/images/og-social.png" />`;

    // Remove old OG tags
    content = content.replace(/<meta property="og:[^>]+>/gi, '');
    content = content.replace(/<meta name="twitter:[^>]+>/gi, '');

    // Insert new OG tags
    content = content.replace('</title>', `</title>\n${ogTags}`);

    // Remove old structured data to avoid duplication
    content = content.replace(/<script type="application\/ld\+json">.*?<\/script>/gis, '');
    
    // Inject unified schema before </head>
    content = content.replace('</head>', `${globalSchema}\n</head>`);

    // Basic cleanup of multiple blank lines that might occur
    content = content.replace(/\n\s*\n\s*\n/g, '\n\n');

    fs.writeFileSync(file, content, 'utf8');
});

console.log('Complete Sitewide SEO and Schema implementation applied to ' + allFiles.length + ' files.');