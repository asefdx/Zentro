# ZENTRO — Image Sources and Licensing

## Demo photos (live site)
- The 32 demo products have 61 photos from **Pixabay** (https://pixabay.com). Pixabay Content License: free for commercial use, no attribution required (see https://pixabay.com/service/license-summary/).
- They were found by keyword search and checked by eye. Each photo shows the *kind* of product, not the exact item sold (for example a generic Android phone for "Redmi Note 13"). Before real sales, replace them with your own photos or supplier images you have rights to.
- The source page of every photo is listed in [`IMAGE_CREDITS.txt`](IMAGE_CREDITS.txt).
- No image in this project is AI-generated.

## How images are stored and served
- Admins upload photos in `/admin/products/<id>`. The backend validates type (JPEG/PNG/WebP, 5 MB) and stores the file in the public Supabase Storage bucket `product-images` under `products/<productId>/<random-uuid>.<ext>`. The database keeps the public URL in `ProductImage.url` with a `sortOrder`.
- Only the backend can write to the bucket (service-role key, never sent to the browser).
- `frontend/next.config.ts` lets `next/image` load only `https://*.supabase.co/storage/v1/object/public/product-images/**`. For a custom storage domain, add it there.
- A product with no photo shows the neutral `frontend/public/placeholder-product.svg`.
