// Seeds demo users, demo agents, the brand catalog (live Shopify pull with snapshot fallback),
// sample inventory and sample sales. Idempotent: guarded by app_meta.seeded.
import bcrypt from 'bcryptjs';
import { fetchShopifyCatalog, snapshotCatalog, importCatalog, generateSales } from '../lib/brand.js';
import { DEMO_USERS, DEMO_AGENTS } from '../lib/demo-credentials.js';

export async function seedDatabase(db) {
  for (const u of DEMO_USERS) {
    await db.query(
      `INSERT INTO users (email,name,password_hash,role) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING`,
      [u.email, u.name, bcrypt.hashSync(u.password, 8), u.role]
    );
  }
  for (const a of DEMO_AGENTS) {
    await db.query(
      `INSERT INTO agents (name,client_id,secret_hash,role,created_by) VALUES ($1,$2,$3,$4,'seed') ON CONFLICT (client_id) DO NOTHING`,
      [a.name, a.client_id, bcrypt.hashSync(a.client_secret, 8), a.role]
    );
  }
  let catalog;
  const brandUrl = process.env.BRAND_URL || 'https://www.blackberrys.com';
  if (process.env.SEED_OFFLINE !== '1') {
    try {
      catalog = await fetchShopifyCatalog(brandUrl, Number(process.env.SEED_MAX_PRODUCTS || 60));
    } catch (e) {
      console.warn('[seed] live catalog pull failed, using bundled snapshot:', e.message);
    }
  }
  catalog = catalog || snapshotCatalog();
  const res = await importCatalog(db, catalog);
  const sales = await generateSales(db);
  await db.query(
    `INSERT INTO audit_log (actor_type,actor,action,channel,details) VALUES ('system','seed','seed.completed','system',$1)`,
    [JSON.stringify({ ...res, sales })]
  );
  await db.query(
    `INSERT INTO app_meta (key,value) VALUES ('seeded',$1),('brand',$2),('brand_source',$3)
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
    [new Date().toISOString(), catalog.brand, catalog.source]
  );
  console.log(`[seed] ${res.products} products / ${res.variants} variants / ${sales} sales from ${catalog.source}`);
}
