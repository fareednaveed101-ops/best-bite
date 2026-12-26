# Coffee Club SEO work plan

Site: https://coffeeclub-seven.vercel.app/
Review date: 25 December 2026
All implementation uses existing hosting and free tools. No paid subscriptions or ads were purchased.

## Completed implementation

- [x] Descriptive homepage title, description and main heading
- [x] Render menu items in the initial HTML
- [x] Separate crawlable /menu page with categories and prices
- [x] Add /coffee-pickup and /book-a-table service guides
- [x] Link the menu and service guides from the homepage
- [x] Unique titles, descriptions and canonical URLs for service pages
- [x] Sitemap includes all four public pages
- [x] Robots instructions and sitemap location
- [x] Structured data for website, menu and service breadcrumbs
- [x] Social sharing metadata and favicon
- [x] Optimized homepage hero image, eager-loaded above-the-fold hero images and lazy-loaded menu images
- [x] Missing page handling and /index.html redirect

## Ranking observations

Two browser passes on 25 December 2026. Google displayed Faisalabad, Pakistan as its IP location. Searches used English and the Pakistan country parameter. Results vary by location, time, device and Google layout. The review covers linked organic headings on the first four result pages; it does not establish a universal numerical rank.

| Query | Pass 1 | Pass 2 |
| --- | --- | --- |
| coffee website | Not found on pages 1–4 | Not found on pages 1–4 |
| coffee Pakistan | Not found on pages 1–3; page 4 timed out | Not found on pages 1–4 |
| coffee Faisalabad | Not found on pages 1–4 | Not found on pages 1–4 |
| coffee club Faisalabad | Not found on pages 1–4 | Not found on pages 1–4 |
| Coffee Club coffeeclub-seven.vercel.app | Homepage and menu on page 1 | Homepage and menu on page 1 |

The domain-containing query is a navigational check, not evidence of ranking for general coffee searches. Search results are not a substitute for Search Console performance data.

## Search research and page mapping

Observed for coffee website: [Costa Coffee](https://www.costacoffee.pk/), [Coffee Bean Pakistan](https://www.coffeebean.pk/) and [Second Cup](https://secondcup.pk/). For coffee Faisalabad, results included [Tripadvisor](https://www.tripadvisor.com/Restaurants-g304030-c8-Faisalabad_Punjab_Province.html) and [Foodpanda](https://www.foodpanda.pk/city/faisalabad/cuisine/tea-and-coffee). These are established brands or directories. Search volume and keyword difficulty were not verified.

| Page | Topic to evaluate | Intent |
| --- | --- | --- |
| / | Coffee Club | Find the business |
| /menu | Coffee menu and prices | Browse menu |
| /coffee-pickup | Coffee pickup orders | Order for collection |
| /book-a-table | Coffee Club table booking | Reserve a table |

## Free ongoing work

- [x] Search Console ownership previously verified
- [x] Previous sitemap submission accepted
- [x] Submit the updated sitemap after deployment; Google confirmed submission
- [ ] Inspect new URLs in Search Console and request indexing when quota permits (pickup request reached the daily quota)
- [ ] Confirm whether this is a real cafe or a demo
- [ ] If real, confirm name, address, phone, hours and currency before targeting a city
- [ ] If eligible, create or update the real Google Business Profile
- [x] Measure mobile performance with PageSpeed Insights; review real-user Core Web Vitals when available
- [ ] Review Search Console queries, pages, clicks, impressions and CTR weekly
- [ ] Improve pages based on actual queries and customer needs
- [ ] Seek relevant genuine coverage and links where appropriate

## Limitations

No one can guarantee a first-page or first-position ranking. The current configured address, phone, email and currency appear to be sample values. Do not publish local business claims or create a business profile without confirmation. Google indexing and ranking are separate from technical implementation. Search Console metrics can be delayed or unavailable for low-traffic sites. No paid tools or link purchases are required.

## Official references

- https://developers.google.com/search/docs/fundamentals/seo-starter-guide
- https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl
- https://developers.google.com/search/docs/appearance/structured-data/sd-policies
- https://web.dev/articles/vitals