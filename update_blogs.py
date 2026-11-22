import os
import re
from bs4 import BeautifulSoup

blog_dir = r"d:\MenuCraft-Backend\public\blog"
template_path = r"d:\MenuCraft-Backend\public\blog\index.html"

# Read the template to extract head, header, footer
with open(template_path, 'r', encoding='utf-8') as f:
    template_html = f.read()

soup_template = BeautifulSoup(template_html, 'html.parser')

# Get standard parts
header_tag = soup_template.find('header')
footer_tag = soup_template.find('footer')
bottom_cta = soup_template.find('div', class_=re.compile("mt-20 bg-primary"))

# The tailwind config from template
tailwind_config = soup_template.find('script', id="tailwind-config").string
tailwind_script = '<script src="https://cdn.tailwindcss.com?plugins=forms,container-queries,typography"></script>'

# Map of files to their images and alt texts
blog_data = {
    "best-qr-code-menu-restaurants-india-2026.html": {
        "image": "/images/blog-qr-menu-comparison.png",
        "alt": "Comparison of the best QR code menu platforms for Indian restaurants in 2026"
    },
    "convert-paper-menu-to-digital-menu-india.html": {
        "image": "/images/blog-paper-to-digital.png",
        "alt": "Transformation from a traditional printed paper menu to a modern digital QR menu on a smartphone"
    },
    "digital-menu-cost-india-2026.html": {
        "image": "/images/blog-digital-menu-cost.png",
        "alt": "Cost breakdown and savings calculation for digital menus in India"
    },
    "fssai-compliance-digital-menu-india.html": {
        "image": "/images/blog-fssai-compliance.png",
        "alt": "FSSAI compliance with green and red veg/non-veg dots on a digital restaurant menu"
    },
    "digital-menu-increase-restaurant-revenue-india.html": {
        "image": "/images/blog-revenue-increase.png",
        "alt": "Upward trending revenue graph showing increased restaurant sales from digital menus"
    },
    "qr-menu-vs-paper-menu-india.html": {
        "image": "/images/blog-qr-vs-paper.png",
        "alt": "Side-by-side comparison of a worn paper menu and a clean digital QR menu"
    },
    "digital-menu-fine-dining-restaurants-india.html": {
        "image": "/images/blog-fine-dining.png",
        "alt": "Elegant fine dining table setting featuring a premium digital menu"
    },
    "contactless-menu-setup-restaurants-india.html": {
        "image": "/images/blog-contactless-setup.png",
        "alt": "Step-by-step setup of a contactless QR menu for restaurants"
    }
}

for filename, data in blog_data.items():
    filepath = os.path.join(blog_dir, filename)
    if not os.path.exists(filepath):
        print(f"Skipping {filename}, not found.")
        continue
        
    with open(filepath, 'r', encoding='utf-8') as f:
        html = f.read()
        
    soup = BeautifulSoup(html, 'html.parser')
    
    # Extract SEO meta
    title = soup.find('title').string if soup.find('title') else ""
    desc_meta = soup.find('meta', attrs={'name': 'description'})
    desc = desc_meta['content'] if desc_meta else ""
    canonical = soup.find('link', rel='canonical')
    canonical_url = canonical['href'] if canonical else ""
    
    # Extract scripts (JSON-LD, GA)
    scripts = soup.find_all('script')
    json_ld = ""
    for s in scripts:
        if s.get('type') == 'application/ld+json':
            json_ld += str(s) + "\n"
            
    # Extract article content
    # Remove breadcrumbs, old tags from the content if we can, or just keep it
    article = soup.find('article')
    if not article:
        article = soup.find('main')
    
    # We want to extract the main heading and the rest
    h1 = article.find('h1')
    h1_text = h1.text if h1 else title
    if h1:
        h1.extract()
        
    article_meta = article.find(class_=re.compile("article-meta|hero-meta"))
    if article_meta:
        article_meta.extract()
        
    breadcrumb = article.find(class_="breadcrumb")
    if breadcrumb:
        breadcrumb.extract()
        
    article_tag = article.find(class_="article-tag")
    if article_tag:
        article_tag.extract()

    # The rest of the content
    content_html = article.decode_contents()
    
    new_html = f"""<!DOCTYPE html>
<html class="light" lang="en">
<head>
    <link rel="icon" type="image/png" href="/favicon.png" />
    <meta charset="utf-8"/>
    <meta content="width=device-width, initial-scale=1.0" name="viewport"/>
    <title>{title}</title>
    <meta name="description" content="{desc}" />
    <link rel="canonical" href="{canonical_url}" />
    <meta name="robots" content="index,follow,max-image-preview:large" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="DineWave" />
    <meta property="og:title" content="{title}" />
    <meta property="og:description" content="{desc}" />
    <meta property="og:url" content="{canonical_url}" />
    <meta property="og:image" content="https://www.dinewaves.com{data['image']}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title}" />
    <meta name="twitter:description" content="{desc}" />
    <meta name="twitter:image" content="https://www.dinewaves.com{data['image']}" />

    {json_ld}

    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-1WKKLXP3HJ"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){{dataLayer.push(arguments);}}
      gtag('js', new Date());
      gtag('config', 'G-1WKKLXP3HJ');
    </script>

    <!-- Google Fonts -->
    <link href="https://fonts.googleapis.com" rel="preconnect"/>
    <link crossorigin="" href="https://fonts.gstatic.com" rel="preconnect"/>
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet"/>
    <!-- Material Symbols -->
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" rel="stylesheet"/>
    <!-- Tailwind CSS -->
    {tailwind_script}
    <script id="tailwind-config">
        {tailwind_config}
    </script>
    <style>
        html {{ scroll-behavior: smooth; }}
        .material-symbols-outlined {{ font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24; }}
        body {{ min-height: max(884px, 100dvh); }}
    </style>
</head>
<body class="bg-background text-on-background font-body-md overflow-x-hidden">
    {str(header_tag)}

    <main class="pt-32 pb-24">
        <div class="max-w-4xl mx-auto px-8 md:px-12">
            
            <nav class="flex items-center gap-2 text-sm text-on-surface-variant mb-8" aria-label="Breadcrumb">
                <a href="/" class="hover:text-primary transition-colors">Home</a>
                <span class="material-symbols-outlined text-sm">chevron_right</span>
                <a href="/blog" class="hover:text-primary transition-colors">Blog</a>
            </nav>

            <h1 class="font-display-lg-mobile md:font-display-lg text-4xl md:text-5xl text-on-surface mb-8 leading-tight">
                {h1_text}
            </h1>

            <div class="flex items-center gap-6 text-sm text-on-surface-variant border-b border-outline-variant/20 pb-8 mb-10">
                <span class="flex items-center gap-2"><span class="material-symbols-outlined text-lg">calendar_today</span> May 2026</span>
                <span class="flex items-center gap-2"><span class="material-symbols-outlined text-lg">person</span> DineWave Team</span>
            </div>

            <div class="rounded-2xl overflow-hidden mb-12 shadow-xl border border-outline-variant/20">
                <img src="{data['image']}" alt="{data['alt']}" class="w-full h-auto object-cover" />
            </div>

            <article class="prose prose-lg max-w-none prose-headings:font-headline-sm prose-headings:text-on-surface prose-h2:text-3xl prose-h2:mt-12 prose-h2:mb-6 prose-h3:text-2xl prose-a:text-primary hover:prose-a:text-primary-container prose-a:no-underline hover:prose-a:underline prose-img:rounded-xl prose-p:text-on-surface-variant prose-li:text-on-surface-variant">
                {content_html}
            </article>
            
            {str(bottom_cta)}
        </div>
    </main>

    {str(footer_tag)}

</body>
</html>"""

    # We need to make sure links inside the article point to correct paths.
    # Replace .html with clean urls for blog articles
    new_html = re.sub(r'href="(https://www.dinewaves.com)?/blog/([^"]+)\.html"', r'href="\1/blog/\2"', new_html)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(new_html)

print("All blog articles updated successfully!")
