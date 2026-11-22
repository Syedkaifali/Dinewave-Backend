const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');
const indexFile = path.join(publicDir, 'index.html');
const indexHtml = fs.readFileSync(indexFile, 'utf8');

const cities = ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Pune', 'Chennai'];

cities.forEach(city => {
    let cityHtml = indexHtml;
    
    // Replace SEO Title
    cityHtml = cityHtml.replace(
        '<title>Digital QR Menu for Restaurants | DineWaves</title>', 
        `<title>Digital QR Menu for Restaurants in ${city} | DineWaves</title>`
    );
    
    // Replace H1
    cityHtml = cityHtml.replace(
        'Digital QR Menu <span class="text-primary block">for Restaurants</span>',
        `Digital QR Menu <span class="text-primary block">for Restaurants in ${city}</span>`
    );
    
    // Replace Hero text
    cityHtml = cityHtml.replace(
        'Built for restaurants across India',
        `Built for restaurants across ${city}`
    );
    
    // Replace canonical (if exists)
    cityHtml = cityHtml.replace(
        '<link rel="canonical" href="https://www.dinewaves.com/" />',
        `<link rel="canonical" href="https://www.dinewaves.com/${city.toLowerCase()}.html" />`
    );

    const outPath = path.join(publicDir, `${city.toLowerCase()}.html`);
    fs.writeFileSync(outPath, cityHtml, 'utf8');
    console.log(`Generated city page: ${city.toLowerCase()}.html`);
});
