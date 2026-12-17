import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

// Development-only seed. Safe to re-run (uses upsert by slug / email).
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL }),
});

const categories = [
  { name: "Electronics", slug: "electronics", description: "Phones, audio, and smart gadgets." },
  { name: "Fashion", slug: "fashion", description: "Clothing and footwear for everyone." },
  { name: "Home & Living", slug: "home-living", description: "Furniture, kitchen, and decor." },
  { name: "Beauty", slug: "beauty", description: "Skincare, makeup, and grooming." },
  { name: "Sports", slug: "sports", description: "Fitness and outdoor equipment." },
  { name: "Grocery", slug: "grocery", description: "Daily essentials and staples." },
  { name: "Accessories", slug: "accessories", description: "Bags, watches, and more." },
  { name: "Books", slug: "books", description: "Novels, textbooks, and learning." },
];

// [name, categorySlug, price (BDT), compareAtPrice (0 = none), stock, description]
type Row = [string, string, number, number, number, string];
const products: Row[] = [
  ["Redmi Note 13 (8/128GB)", "electronics", 24999, 27999, 35, "6.67-inch AMOLED display, 108MP camera and 5000mAh battery with fast charging."],
  ["Wireless Bluetooth Earbuds", "electronics", 1499, 2499, 120, "Low-latency earbuds with touch controls and a 24-hour charging case."],
  ["Smart Watch Series 5", "electronics", 3999, 5499, 48, "Heart-rate, sleep tracking and 7-day battery. Water resistant."],
  ["20000mAh Power Bank", "electronics", 2299, 0, 75, "Dual USB output with 22.5W fast charging and LED indicator."],
  ["Men's Cotton Panjabi", "fashion", 1850, 2400, 60, "Soft embroidered cotton panjabi, ideal for Eid and festive wear."],
  ["Women's Printed Three-Piece", "fashion", 3200, 3900, 40, "Lightweight printed three-piece set with matching dupatta."],
  ["Men's Running Sneakers", "fashion", 2450, 3200, 55, "Breathable mesh upper with cushioned sole for daily comfort."],
  ["Classic Denim Jacket", "fashion", 2799, 0, 22, "Durable mid-weight denim with a relaxed modern fit."],
  ["Non-Stick Cookware Set (5 pcs)", "home-living", 4290, 5200, 30, "Induction-friendly non-stick pans and pots with heat-proof handles."],
  ["Electric Rice Cooker 1.8L", "home-living", 3490, 3990, 44, "Automatic keep-warm function with removable inner pot."],
  ["Memory Foam Pillow", "home-living", 1250, 1650, 90, "Ergonomic pillow that supports neck and shoulders."],
  ["LED Table Lamp", "home-living", 899, 0, 70, "Touch-dimmable desk lamp with three colour modes."],
  ["Vitamin C Face Serum 30ml", "beauty", 950, 1300, 100, "Brightening serum that helps even skin tone and texture."],
  ["Matte Lipstick Set (4 shades)", "beauty", 1100, 1500, 65, "Long-lasting, non-drying matte finish in everyday shades."],
  ["Herbal Hair Oil 200ml", "beauty", 380, 450, 150, "Traditional blend of coconut, amla and hibiscus for stronger hair."],
  ["Electric Beard Trimmer", "beauty", 1790, 2300, 52, "Rechargeable trimmer with 10 length settings and steel blades."],
  ["Yoga Mat 6mm", "sports", 1150, 1500, 80, "Anti-slip, sweat-resistant mat with carry strap."],
  ["Adjustable Dumbbell Set 20kg", "sports", 4800, 5600, 25, "Chrome-plated adjustable dumbbells for home workouts."],
  ["Football (Size 5)", "sports", 1350, 0, 66, "Machine-stitched match ball with durable outer layer."],
  ["Badminton Racket Pair", "sports", 1690, 2100, 38, "Lightweight aluminium rackets with shuttlecocks and bag."],
  ["Miniket Rice 25kg", "grocery", 1850, 0, 200, "Premium polished miniket rice, clean and fragrant."],
  ["Pure Mustard Oil 5L", "grocery", 1180, 1290, 140, "Cold-pressed mustard oil with a strong, authentic flavour."],
  ["Loose Tea Leaves 1kg", "grocery", 720, 800, 110, "Strong and aromatic Sylhet tea leaves."],
  ["Mixed Nuts & Dates Pack 500g", "grocery", 890, 1050, 85, "Almonds, cashews, raisins and Medjool dates in one pack."],
  ["Leather Backpack", "accessories", 2650, 3400, 34, "Water-resistant backpack with a padded 15.6-inch laptop sleeve."],
  ["Men's Analog Wrist Watch", "accessories", 1950, 2600, 58, "Stainless-steel case with a genuine leather strap."],
  ["Polarized Sunglasses", "accessories", 790, 1100, 95, "UV400 polarized lenses in a lightweight frame."],
  ["Women's Handbag", "accessories", 2250, 2900, 28, "Spacious faux-leather handbag with removable shoulder strap."],
  ["Bangla Classic Novels Collection", "books", 1450, 1900, 40, "A boxed set of beloved classics from Bengali literature."],
  ["Spoken English Guide", "books", 320, 400, 120, "Practical guide to build confidence in everyday English."],
  ["Programming for Beginners", "books", 650, 800, 70, "Step-by-step introduction to coding with practical projects."],
  ["Kids Story Book Bundle (10 books)", "books", 780, 990, 55, "Colourful illustrated stories for ages 4-8."],
];

const slugify = (t: string) =>
  t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password || password === "change-me" || password.length < 8) {
    console.log("Skipping admin: set SEED_ADMIN_EMAIL and a strong SEED_ADMIN_PASSWORD (8+ chars) in .env");
    return;
  }
  const hash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { role: "ADMIN" },
    create: { name: "ZENTRO Admin", email, password: hash, role: "ADMIN" },
  });
  console.log(`Admin ready: ${email}`);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run the development seed when NODE_ENV=production.");
  }

  const bySlug = new Map<string, string>();
  for (const c of categories) {
    const cat = await prisma.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
    bySlug.set(c.slug, cat.id);
  }

  for (const [name, categorySlug, price, compare, stock, description] of products) {
    const slug = slugify(name);
    await prisma.product.upsert({
      where: { slug },
      update: {},
      create: {
        name,
        slug,
        description,
        price,
        compareAtPrice: compare || null,
        stock,
        categoryId: bySlug.get(categorySlug)!,
      },
    });
  }
  console.log(`Seeded ${categories.length} categories and ${products.length} products.`);
  await seedAdmin();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
