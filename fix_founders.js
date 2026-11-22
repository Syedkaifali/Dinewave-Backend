
const fs = require("fs");
const path = require("path");

const searchDir = (dir) => {
    fs.readdirSync(dir).forEach(file => {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            searchDir(fullPath);
        } else if (fullPath.endsWith(".html")) {
            let content = fs.readFileSync(fullPath, "utf8");
            let updated = false;

            if (content.includes("Syed Kaif is the founder")) {
                content = content.replace(/Syed Kaif is the founder/g, "Syed Kaif and Aliza Qadri are the founders");
                updated = true;
            }
            if (content.includes("Founder &amp; Software Engineer, DineWaves")) {
                content = content.replace(/Founder &amp; Software Engineer, DineWaves/g, "Co-Founders, DineWaves");
                updated = true;
            }
            if (content.includes("Founder &amp; Software Engineer — DineWaves")) {
                content = content.replace(/Founder &amp; Software Engineer — DineWaves/g, "Co-Founders — DineWaves");
                updated = true;
            }
            if (content.includes("<div class=\"dw-author-name\" itemprop=\"name\">Syed Kaif</div>")) {
                content = content.replace(/<div class=\"dw-author-name\" itemprop=\"name\">Syed Kaif<\/div>/g, "<div class=\"dw-author-name\" itemprop=\"name\">Syed Kaif &amp; Aliza Qadri</div>");
                updated = true;
            }
            if (content.includes("<h1 class=\"author-name\">Syed Kaif</h1>")) {
                content = content.replace(/<h1 class=\"author-name\">Syed Kaif<\/h1>/g, "<h1 class=\"author-name\">Syed Kaif &amp; Aliza Qadri</h1>");
                updated = true;
            }
            if (content.includes("He built DineWaves")) {
                content = content.replace(/He built DineWaves/g, "They built DineWaves");
                updated = true;
            }
            if (content.includes("He writes about")) {
                content = content.replace(/He writes about/g, "They write about");
                updated = true;
            }

            if (updated) {
                fs.writeFileSync(fullPath, content);
                console.log("Updated: " + fullPath);
            }
        }
    });
};
searchDir("public/blog");

