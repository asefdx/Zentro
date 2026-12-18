# ZENTRO — Image Sources and Licensing

> **Status (Phase 11):** the shop pages read images only from the API (`ProductImage` rows). The Pexels script below is no longer used by the app, and no Pexels credits are shown. All products currently use the local placeholder until photos are uploaded through the admin pages.

## Current approach (development / demo)
- Product photos come from **Pexels** (https://www.pexels.com), chosen per product with a specific search query (see `frontend/scripts/fetch-product-images.mjs`). Each product gets its own photos; the script never reuses a photo across products and checks every URL returns an image.
- Run `npm run images:fetch` in `frontend/` (needs a free `PEXELS_API_KEY` in `frontend/.env.local`). It writes `frontend/src/lib/product-images.json` (URLs + photographer credit). No image files are downloaded or committed.
- Credits are shown on each product page and in the footer, as Pexels asks.
- Until the script is run (or for any product with no result) a local neutral placeholder (`public/placeholder-product.svg`) is shown. It is not a photo and is not AI-generated.
- Photos are served through the Next.js `<Image>` component (resizing, modern formats, lazy loading). Product cards use a fixed square aspect ratio.

## Licensing notes
- Pexels photos are free to use, including commercially, without required attribution (attribution is appreciated); they may not be sold unmodified, and identifiable people/brands in photos may carry additional rights. Review https://www.pexels.com/license/ before launch.
- Stock photos only approximate the product: they show a *kind* of product, not the exact item sold. Before real sales, replace them with your own photos or supplier-provided images you have rights to.
- No image in this project is AI-generated.

## Production plan
- Real product images are uploaded by admins to the Supabase Storage bucket `product-images` through backend endpoints (Phase 6) and stored in `ProductImage.url`.
- `next.config.ts` allows `next/image` to load only `https://*.supabase.co/storage/v1/object/public/product-images/**` (the Pexels host was removed in Phase 12). If you use a custom storage domain, add it there.
