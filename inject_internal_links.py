import os
import re
from bs4 import BeautifulSoup, NavigableString

blog_dir = r"d:\MenuCraft-Backend\public\blog"

# Dictionary of keyword -> target URL
link_map = {
    # Main pages
    r"\bpricing plans?\b": "/pricing",
    r"\bfull concierge setup\b": "/features",
    r"\bconcierge setup\b": "/features",
    r"\b14-day free trial\b": "/pricing",
    
    # Blogs cross-linking
    r"\bFSSAI compliance\b": "/blog/fssai-compliance-digital-menu-india",
    r"\bconvert your paper menu\b": "/blog/convert-paper-menu-to-digital-menu-india",
    r"\bpaper menu\b": "/blog/convert-paper-menu-to-digital-menu-india",
    r"\bQR code menu for restaurants\b": "/blog/best-qr-code-menu-restaurants-india-2026",
    r"\bQR menus?\b": "/blog/best-qr-code-menu-restaurants-india-2026",
    r"\bincrease revenue\b": "/blog/digital-menu-increase-restaurant-revenue-india",
    r"\bcontactless menu\b": "/blog/contactless-menu-setup-restaurants-india",
    r"\bfine dining\b": "/blog/digital-menu-fine-dining-restaurants-india",
}

# Only do 1 replacement per keyword per file to avoid spamming
files = [f for f in os.listdir(blog_dir) if f.endswith('.html') and f not in ['index.html']]

def add_links_to_text(text, url_to_avoid):
    new_text = text
    for pattern, url in link_map.items():
        if url == url_to_avoid or url in url_to_avoid:
            continue
        # Search for keyword (case insensitive)
        match = re.search(pattern, new_text, re.IGNORECASE)
        if match:
            # Replace only the first occurrence in this chunk
            matched_text = match.group(0)
            replacement = f'<a href="{url}">{matched_text}</a>'
            new_text = re.sub(pattern, replacement, new_text, count=1, flags=re.IGNORECASE)
            # Remove from map temporarily for this file if we only want 1 link per keyword per file? 
            # We'll just let it replace the first it sees in this block.
    return new_text

for file in files:
    filepath = os.path.join(blog_dir, file)
    with open(filepath, 'r', encoding='utf-8') as f:
        html = f.read()
        
    soup = BeautifulSoup(html, 'html.parser')
    current_url_path = f"/blog/{file.replace('.html', '')}"

    article = soup.find('article')
    if not article:
        continue

    # We will modify text nodes inside p and li tags, ignoring existing a tags
    tags_to_check = article.find_all(['p', 'li'])
    
    # Keep track of what we linked in this file to avoid linking the same keyword twice
    linked_urls = set()
    
    for tag in tags_to_check:
        # Don't touch if it's already inside an a tag or has a child a tag (simplification to avoid messing up existing links)
        if tag.find('a'):
            continue
            
        original_html = tag.decode_contents()
        new_html = original_html
        
        for pattern, url in link_map.items():
            if url == current_url_path or url in linked_urls:
                continue
                
            # Find in HTML outside of tags
            match = re.search(pattern, new_html, re.IGNORECASE)
            if match:
                matched_text = match.group(0)
                # Ensure we don't accidentally link inside an HTML attribute
                new_html = re.sub(pattern, f'<a href="{url}" class="text-primary hover:underline">{matched_text}</a>', new_html, count=1, flags=re.IGNORECASE)
                linked_urls.add(url) # Only link this URL once per article
                
        if new_html != original_html:
            new_tag = BeautifulSoup(new_html, 'html.parser')
            tag.clear()
            for child in new_tag.contents:
                tag.append(child)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(str(soup))
        
    print(f"Added contextual links to {file}")

print("Contextual linking complete.")
