// Fetches relevant product photos from the Pexels API and writes src/lib/product-images.json.
// Usage:  npm run images:fetch        (needs PEXELS_API_KEY in frontend/.env.local)
// Only photo URLs and credit info are stored; no image files are downloaded.

import { writeFileSync } from "node:fs";

const API_KEY = process.env.PEXELS_API_KEY;
if (!API_KEY) {
  console.error("PEXELS_API_KEY is missing. Add it to frontend/.env.local (free key: https://www.pexels.com/api/).");
  process.exit(1);
}

const PER_PRODUCT = 3;

// [product name (must match src/lib/mock-data.ts), Pexels search query]
const PRODUCTS = [
  ["Redmi Note 13 (8/128GB)", "smartphone"],
  ["Wireless Bluetooth Earbuds", "wireless earbuds"],
  ["Smart Watch Series 5", "smartwatch"],
  ["20000mAh Power Bank", "power bank"],
  ["Men's Cotton Panjabi", "kurta men traditional"],
  ["Women's Printed Three-Piece", "salwar kameez women"],
  ["Men's Running Sneakers", "running sneakers"],
  ["Classic Denim Jacket", "denim jacket"],
  ["Non-Stick Cookware Set (5 pcs)", "cookware set pans"],
  ["Electric Rice Cooker 1.8L", "rice cooker"],
  ["Memory Foam Pillow", "pillow bed"],
  ["LED Table Lamp", "desk lamp"],
  ["Vitamin C Face Serum 30ml", "face serum bottle"],
  ["Matte Lipstick Set (4 shades)", "lipstick"],
  ["Herbal Hair Oil 200ml", "hair oil bottle"],
  ["Electric Beard Trimmer", "beard trimmer"],
  ["Yoga Mat 6mm", "yoga mat"],
  ["Adjustable Dumbbell Set 20kg", "dumbbells"],
  ["Football (Size 5)", "soccer ball"],
  ["Badminton Racket Pair", "badminton racket"],
  ["Miniket Rice 25kg", "rice grains sack"],
  ["Pure Mustard Oil 5L", "mustard oil bottle"],
  ["Loose Tea Leaves 1kg", "loose leaf tea"],
  ["Mixed Nuts & Dates Pack 500g", "mixed nuts dates"],
  ["Leather Backpack", "leather backpack"],
  ["Men's Analog Wrist Watch", "analog wrist watch"],
  ["Polarized Sunglasses", "sunglasses"],
  ["Women's Handbag", "women handbag"],
  ["Bangla Classic Novels Collection", "classic books stack"],
  ["Spoken English Guide", "english learning book"],
  ["Programming for Beginners", "programming book laptop"],
  ["Kids Story Book Bundle (10 books)", "children storybooks"],
];

const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function search(query) {
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=10&orientation=square`;
  const res = await fetch(url, { headers: { Authorization: API_KEY } });
  if (!res.ok) throw new Error(`Pexels search failed for "${query}": ${res.status}`);
  return (await res.json()).photos ?? [];
}

async function isReachable(url) {
  const res = await fetch(url, { method: "HEAD" });
  return res.ok && (res.headers.get("content-type") ?? "").startsWith("image/");
}

const used = new Set(); // never reuse the same photo for two products
const result = {};
const missing = [];

for (const [name, query] of PRODUCTS) {
  const picked = [];
  for (const photo of await search(query)) {
    if (picked.length === PER_PRODUCT) break;
    if (used.has(photo.id)) continue;
    const url = `${photo.src.large}`;
    if (!(await isReachable(url))) continue;
    used.add(photo.id);
    picked.push({
      url,
      photographer: photo.photographer,
      photographerUrl: photo.photographer_url,
      sourceUrl: photo.url,
    });
  }
  if (picked.length === 0) missing.push(name);
  result[slugify(name)] = picked;
  console.log(`${name}: ${picked.length} photos`);
}

writeFileSync(new URL("../src/lib/product-images.json", import.meta.url), JSON.stringify(result, null, 2) + "\n");
console.log(missing.length ? `\nNo photos found for: ${missing.join(", ")}` : "\nDone. All products have photos.");
