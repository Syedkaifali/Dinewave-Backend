const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'public', 'resources.html');

const newContent = `<!DOCTYPE html>
<html class="light" lang="en">
<head>
    <link rel="icon" type="image/png" href="/favicon.png" />
    <meta charset="utf-8"/>
    <meta content="width=device-width, initial-scale=1.0" name="viewport"/>
    <title>Restaurant Success Hub | DineWaves Resources</title>
    <!-- Google Fonts -->
    <link href="https://fonts.googleapis.com" rel="preconnect"/>
    <link crossorigin="" href="https://fonts.gstatic.com" rel="preconnect"/>
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet"/>
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" rel="stylesheet"/>
    <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
    <script>
        tailwind.config = {
            darkMode: "class",
            theme: {
                extend: {
                    "colors": {
                        "primary": "#a62900",
                        "background": "#f9f9f9",
                        "surface": "#ffffff",
                        "on-surface": "#1a1c1c",
                        "on-surface-variant": "#59413b"
                    },
                    "fontFamily": {
                        "body": ["DM Sans"],
                        "display": ["Playfair Display"]
                    }
                }
            }
        }
    </script>
</head>
<body class="bg-background text-on-surface font-body">
    <!-- Header -->
    <header class="bg-white border-b border-gray-100 py-6">
        <div class="max-w-7xl mx-auto px-6 flex justify-between items-center">
            <a href="/" class="flex items-center gap-2">
                <span class="material-symbols-outlined text-primary text-2xl">restaurant_menu</span>
                <span class="font-display text-xl font-bold text-primary">DineWaves</span>
            </a>
            <nav class="hidden md:flex gap-8 items-center font-bold text-sm">
                <a href="/" class="hover:text-primary">Home</a>
                <a href="/features.html" class="hover:text-primary">Features</a>
                <a href="/pricing.html" class="hover:text-primary">Pricing</a>
                <a href="/blog/" class="hover:text-primary text-primary">Blog</a>
            </nav>
        </div>
    </header>

    <main class="py-20">
        <div class="max-w-7xl mx-auto px-6">
            <div class="mb-16">
                <h1 class="font-display text-5xl font-bold mb-4">Restaurant Success Hub</h1>
                <p class="text-xl text-on-surface-variant max-w-2xl">Insights, guides, city pages, and tools to help you run a more profitable restaurant in India.</p>
            </div>

            <!-- Blog Posts -->
            <div class="mb-16">
                <h2 class="text-3xl font-display font-bold mb-8 border-b border-gray-200 pb-4">Restaurant Strategy & Guides</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <a href="/blog/best-qr-code-menu-restaurants-india-2026.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">Best QR Code Menus for Indian Restaurants (2026)</a>
                    <a href="/blog/contactless-menu-setup-restaurants-india.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">Contactless Menu Setup Guide</a>
                    <a href="/blog/convert-paper-menu-to-digital-menu-india.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">How to Convert Paper Menus to Digital</a>
                    <a href="/blog/digital-menu-cost-india-2026.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">Digital Menu Costs in India (2026 Guide)</a>
                    <a href="/blog/digital-menu-fine-dining-restaurants-india.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">Digital Menus for Fine Dining</a>
                    <a href="/blog/digital-menu-increase-restaurant-revenue-india.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">How Digital Menus Increase Revenue</a>
                    <a href="/blog/fssai-compliance-digital-menu-india.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">FSSAI Compliance for Digital Menus</a>
                    <a href="/blog/qr-menu-vs-paper-menu-india.html" class="p-6 bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-gray-100 font-bold hover:text-primary">QR Menu vs Paper Menu: The Ultimate Comparison</a>
                </div>
            </div>

            <!-- City Landing Pages -->
            <div class="mb-16">
                <h2 class="text-3xl font-display font-bold mb-8 border-b border-gray-200 pb-4">Local Digital Menu Services</h2>
                <div class="flex flex-wrap gap-4">
                    <a href="/mumbai.html" class="px-6 py-3 bg-gray-100 rounded-full font-bold hover:bg-primary hover:text-white transition-colors">Mumbai</a>
                    <a href="/delhi.html" class="px-6 py-3 bg-gray-100 rounded-full font-bold hover:bg-primary hover:text-white transition-colors">Delhi</a>
                    <a href="/bangalore.html" class="px-6 py-3 bg-gray-100 rounded-full font-bold hover:bg-primary hover:text-white transition-colors">Bangalore</a>
                    <a href="/hyderabad.html" class="px-6 py-3 bg-gray-100 rounded-full font-bold hover:bg-primary hover:text-white transition-colors">Hyderabad</a>
                    <a href="/pune.html" class="px-6 py-3 bg-gray-100 rounded-full font-bold hover:bg-primary hover:text-white transition-colors">Pune</a>
                    <a href="/chennai.html" class="px-6 py-3 bg-gray-100 rounded-full font-bold hover:bg-primary hover:text-white transition-colors">Chennai</a>
                </div>
            </div>
            
            <!-- Case Studies Placeholder -->
            <div class="mb-16">
                <h2 class="text-3xl font-display font-bold mb-8 border-b border-gray-200 pb-4">Customer Case Studies</h2>
                <div class="p-8 bg-surface-container rounded-2xl text-center text-on-surface-variant">
                    <span class="material-symbols-outlined text-4xl mb-2 opacity-50">article</span>
                    <p>New case studies coming soon as we onboard more partner restaurants across India.</p>
                </div>
            </div>

        </div>
    </main>

    <footer class="py-12 bg-white border-t border-gray-100 text-center">
        <p class="text-sm text-gray-400">© 2026 DineWaves. Helping restaurants thrive.</p>
    </footer>
</body>
</html>`;

fs.writeFileSync(filePath, newContent, 'utf8');
console.log('Successfully updated resources.html');
