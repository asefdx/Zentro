import type { Category, ImageCredit, Product } from "./types";
import productImages from "./product-images.json";

// TEMPORARY mock data for Phase 2. Replaced by real API data in Phase 11.
// Photos come from Pexels via `npm run images:fetch` (see docs/IMAGE_SOURCES.md).
// Products without a fetched photo show a local placeholder. Production images move to Supabase Storage.

type FetchedImage = ImageCredit & { url: string };
const fetchedImages = productImages as Record<string, FetchedImage[]>;
const PLACEHOLDER = "/placeholder-product.svg";

export const categories: Category[] = [
  { id: "c1", name: "Electronics", slug: "electronics", description: "Phones, audio, and smart gadgets." },
  { id: "c2", name: "Fashion", slug: "fashion", description: "Clothing and footwear for everyone." },
  { id: "c3", name: "Home & Living", slug: "home-living", description: "Furniture, kitchen, and decor." },
  { id: "c4", name: "Beauty", slug: "beauty", description: "Skincare, makeup, and grooming." },
  { id: "c5", name: "Sports", slug: "sports", description: "Fitness and outdoor equipment." },
  { id: "c6", name: "Grocery", slug: "grocery", description: "Daily essentials and staples." },
  { id: "c7", name: "Accessories", slug: "accessories", description: "Bags, watches, and more." },
  { id: "c8", name: "Books", slug: "books", description: "Novels, textbooks, and learning." },
];

// [name, categorySlug, price, compareAtPrice | 0, stock, rating, reviews, description]
type Row = [string, string, number, number, number, number, number, string];

const rows: Row[] = [
  ["Redmi Note 13 (8/128GB)", "electronics", 24999, 27999, 35, 4.5, 412, "6.67-inch AMOLED display, 108MP camera and 5000mAh battery with fast charging."],
  ["Wireless Bluetooth Earbuds", "electronics", 1499, 2499, 120, 4.2, 860, "Low-latency earbuds with touch controls and a 24-hour charging case."],
  ["Smart Watch Series 5", "electronics", 3999, 5499, 48, 4.3, 275, "Heart-rate, sleep tracking and 7-day battery. Water resistant."],
  ["20000mAh Power Bank", "electronics", 2299, 0, 75, 4.6, 530, "Dual USB output with 22.5W fast charging and LED indicator."],
  ["Men's Cotton Panjabi", "fashion", 1850, 2400, 60, 4.4, 198, "Soft embroidered cotton panjabi, ideal for Eid and festive wear."],
  ["Women's Printed Three-Piece", "fashion", 3200, 3900, 40, 4.5, 322, "Lightweight printed three-piece set with matching dupatta."],
  ["Men's Running Sneakers", "fashion", 2450, 3200, 55, 4.1, 144, "Breathable mesh upper with cushioned sole for daily comfort."],
  ["Classic Denim Jacket", "fashion", 2799, 0, 22, 4.0, 87, "Durable mid-weight denim with a relaxed modern fit."],
  ["Non-Stick Cookware Set (5 pcs)", "home-living", 4290, 5200, 30, 4.4, 211, "Induction-friendly non-stick pans and pots with heat-proof handles."],
  ["Electric Rice Cooker 1.8L", "home-living", 3490, 3990, 44, 4.5, 390, "Automatic keep-warm function with removable inner pot."],
  ["Memory Foam Pillow", "home-living", 1250, 1650, 90, 4.2, 156, "Ergonomic pillow that supports neck and shoulders."],
  ["LED Table Lamp", "home-living", 899, 0, 70, 4.3, 98, "Touch-dimmable desk lamp with three colour modes."],
  ["Vitamin C Face Serum 30ml", "beauty", 950, 1300, 100, 4.4, 480, "Brightening serum that helps even skin tone and texture."],
  ["Matte Lipstick Set (4 shades)", "beauty", 1100, 1500, 65, 4.2, 267, "Long-lasting, non-drying matte finish in everyday shades."],
  ["Herbal Hair Oil 200ml", "beauty", 380, 450, 150, 4.6, 720, "Traditional blend of coconut, amla and hibiscus for stronger hair."],
  ["Electric Beard Trimmer", "beauty", 1790, 2300, 52, 4.3, 173, "Rechargeable trimmer with 10 length settings and steel blades."],
  ["Yoga Mat 6mm", "sports", 1150, 1500, 80, 4.4, 205, "Anti-slip, sweat-resistant mat with carry strap."],
  ["Adjustable Dumbbell Set 20kg", "sports", 4800, 5600, 25, 4.5, 132, "Chrome-plated adjustable dumbbells for home workouts."],
  ["Football (Size 5)", "sports", 1350, 0, 66, 4.1, 94, "Machine-stitched match ball with durable outer layer."],
  ["Badminton Racket Pair", "sports", 1690, 2100, 38, 4.2, 119, "Lightweight aluminium rackets with shuttlecocks and bag."],
  ["Miniket Rice 25kg", "grocery", 1850, 0, 200, 4.5, 640, "Premium polished miniket rice, clean and fragrant."],
  ["Pure Mustard Oil 5L", "grocery", 1180, 1290, 140, 4.4, 512, "Cold-pressed mustard oil with a strong, authentic flavour."],
  ["Loose Tea Leaves 1kg", "grocery", 720, 800, 110, 4.6, 388, "Strong and aromatic Sylhet tea leaves."],
  ["Mixed Nuts & Dates Pack 500g", "grocery", 890, 1050, 85, 4.3, 154, "Almonds, cashews, raisins and Medjool dates in one pack."],
  ["Leather Backpack", "accessories", 2650, 3400, 34, 4.3, 143, "Water-resistant backpack with a padded 15.6-inch laptop sleeve."],
  ["Men's Analog Wrist Watch", "accessories", 1950, 2600, 58, 4.2, 207, "Stainless-steel case with a genuine leather strap."],
  ["Polarized Sunglasses", "accessories", 790, 1100, 95, 4.0, 121, "UV400 polarized lenses in a lightweight frame."],
  ["Women's Handbag", "accessories", 2250, 2900, 28, 4.4, 189, "Spacious faux-leather handbag with removable shoulder strap."],
  ["Bangla Classic Novels Collection", "books", 1450, 1900, 40, 4.7, 233, "A boxed set of beloved classics from Bengali literature."],
  ["Spoken English Guide", "books", 320, 400, 120, 4.2, 305, "Practical guide to build confidence in everyday English."],
  ["Programming for Beginners", "books", 650, 800, 70, 4.5, 176, "Step-by-step introduction to coding with practical projects."],
  ["Kids Story Book Bundle (10 books)", "books", 780, 990, 55, 4.6, 140, "Colourful illustrated stories for ages 4-8."],
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export const products: Product[] = rows.map(
  ([name, categorySlug, price, compare, stock, rating, reviewCount, description], i) => {
    const slug = slugify(name);
    const photos = fetchedImages[slug] ?? [];
    return {
      id: `p${i + 1}`,
      name,
      slug,
      description,
      price,
      compareAtPrice: compare || undefined,
      stock,
      categorySlug,
      rating,
      reviewCount,
      images: photos.length ? photos.map((p) => p.url) : [PLACEHOLDER],
      imageCredits: photos.map(({ photographer, photographerUrl, sourceUrl }) => ({
        photographer,
        photographerUrl,
        sourceUrl,
      })),
    };
  },
);

export function getCategoryBySlug(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug);
}

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getRelatedProducts(product: Product, limit = 4): Product[] {
  return products
    .filter((p) => p.categorySlug === product.categorySlug && p.id !== product.id)
    .slice(0, limit);
}
