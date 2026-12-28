# Chuzhou Taiyuan Intelligent Machinery

GitHub Pages serves this static site from the root of main at https://cncshaft.com/. The source was the public site at www.taiyuanai.com. The 420 published pages include both catalog pages, 16 products, company information, news, categories and tags across ten languages.

## Maintenance

- Edit the appropriate index.html for each route. English is at the root. Translated pages are in ar, cs, de, es, fr, it, nl, ru and tr. They are independent files.
- Replace gallery photos under images/catalog/ and banners, featured products, the logo and news photos under images/site/. Preserve names, capitalization and aspect ratios when replacing files.
- The original page styles and fonts are in assets/css/ and assets/fonts/. Shared adjustments are in style.css. Navigation, galleries, tabs and email handling are in script.js. The carousels use Swiper 8.4.5.
- Inquiries are submitted through FormSubmit to yczhanb@gmail.com. The recipient must activate the form using the confirmation email. If submission cannot be confirmed, the page preserves the fields and offers a direct email link. Without JavaScript, the form falls back to the local email app.
- Run python -m http.server 8000 --bind 127.0.0.1 at the repository root to preview the site. Open http://127.0.0.1:8000/. Page links and assets use root-relative paths.
- Update sitemap.xml when adding routes. If the domain changes, update CNAME, canonical and alternate links, structured metadata, robots.txt and sitemap.xml together.
