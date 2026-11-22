import os
import re
from bs4 import BeautifulSoup
import shutil

blog_dir = r"d:\MenuCraft-Backend\public\blog"
author_dir = os.path.join(blog_dir, "author")
if not os.path.exists(author_dir):
    os.makedirs(author_dir)

# 1. Move author file
src_author = os.path.join(blog_dir, "author-syed-kaif.html")
dst_author = os.path.join(author_dir, "syed-kaif.html")
if os.path.exists(src_author):
    shutil.move(src_author, dst_author)
    print("Moved author-syed-kaif.html to author/syed-kaif.html")

# 2. Get bio snippet and replace linkedin link
snippet_path = os.path.join(blog_dir, "author-bio-snippet.html")
with open(snippet_path, 'r', encoding='utf-8') as f:
    bio_snippet = f.read()
# Replace linkedin link
bio_snippet = bio_snippet.replace("https://linkedin.com/in/syedkaif", "https://linkedin.com/in/syedkaifali")

# 3. Read schemas
schema_path = os.path.join(blog_dir, "article-schema-all-posts.html")
with open(schema_path, 'r', encoding='utf-8') as f:
    schemas_content = f.read()

# We will just parse the file and extract script tags
schema_soup = BeautifulSoup(schemas_content, 'html.parser')
schema_scripts = schema_soup.find_all('script')

# Build a mapping from URL slug to schema block
schema_map = {}
for script in schema_scripts:
    content = script.string
    if content and "https://www.dinewaves.com/blog/" in content and "ARTICLE-SLUG" not in content:
        # Find the URL to map it
        match = re.search(r'"url":\s*"https://www.dinewaves.com/blog/([^"]+)"', content)
        if match:
            slug = match.group(1).replace('.html', '')
            schema_map[slug] = str(script)

# 4. Process all blog posts
files = [f for f in os.listdir(blog_dir) if f.endswith('.html') and f not in ['index.html', 'author-bio-snippet.html', 'article-schema-all-posts.html', 'author-syed-kaif.html']]

for file in files:
    slug = file.replace('.html', '')
    filepath = os.path.join(blog_dir, file)
    with open(filepath, 'r', encoding='utf-8') as f:
        html = f.read()
        
    soup = BeautifulSoup(html, 'html.parser')
    
    # Replace Article Schema
    if slug in schema_map:
        for s in soup.find_all('script'):
            if s.string and '"@type": "Article"' in s.string:
                new_script = BeautifulSoup(schema_map[slug], 'html.parser')
                s.replace_with(new_script)
                break
    else:
        print(f"Warning: No schema found for {slug}")

    # Inject Bio Snippet before CTA
    cta = soup.find('div', class_=re.compile(r'mt-20 bg-primary text-on-primary rounded-3xl'))
    if cta:
        snippet_soup = BeautifulSoup(bio_snippet, 'html.parser')
        cta.insert_before(snippet_soup)
    else:
        print(f"Warning: CTA not found in {file}")

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(str(soup))
    print(f"Updated {file}")

# Clean up raw snippets
if os.path.exists(snippet_path):
    os.remove(snippet_path)
if os.path.exists(schema_path):
    os.remove(schema_path)
print("Finished applying author updates.")
