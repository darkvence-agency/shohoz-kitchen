/**
 * Migration: take the SKU out of product links.
 *
 * Every product whose slug ends in its SKU ("non-stick-fry-pan-26cm-nf01") gets the
 * slug built from its name ("non-stick-fry-pan-26cm"); two products with one name get
 * -2, -3… The slug it replaces goes into `legacySlugs`, so old links keep working.
 * Oldest products go first. Soft-deleted products are included: they keep their slug
 * in the unique index. The rules are the app's own (app/modules/product/product.sku.ts).
 *
 *   node dist/src/scripts/migrate-slug-no-sku.js                  show the plan, write nothing
 *   node dist/src/scripts/migrate-slug-no-sku.js --apply <file>   save every slug to <file>, then apply
 *   node dist/src/scripts/migrate-slug-no-sku.js --restore <file> put slug / legacySlugs back from it
 *
 * Connects to DATABASE_URL. Exits non-zero on any failure.
 */
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import config from '../app/config';
import { buildProductSlug, mergeLegacySlugs } from '../app/modules/product/product.sku';

const USAGE = 'Usage: node dist/src/scripts/migrate-slug-no-sku.js | --apply <backupFile> | --restore <backupFile>';

type Row = {
    _id: mongoose.Types.ObjectId;
    name?: string;
    sku?: string | null;
    slug?: string | null;
    legacySlugs?: string[] | null;
};
type Step = { row: Row; slug: string };
// null = the field was not set on the product.
type BackupRow = { _id: string; slug: string | null; legacySlugs: string[] | null };

// The raw collection: no soft-delete filter and no model hooks.
const products = () => mongoose.connection.collection('products');

async function loadProducts(): Promise<Row[]> {
    return (await products()
        .find({}, { projection: { name: 1, sku: 1, slug: 1, legacySlugs: 1 } })
        .sort({ createdAt: 1, _id: 1 })
        .toArray()) as unknown as Row[];
}

/** Does this slug end in the product's SKU? */
function holdsSku(row: Row): boolean {
    const sku = String(row.sku ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    return Boolean(sku) && String(row.slug ?? '').endsWith(`-${sku}`);
}

/** The new slug of every product that needs one, oldest first. */
function planSteps(rows: Row[]): Step[] {
    // Every slug in use, old links included, is taken from the start: a new slug never
    // lands on one, whichever product holds it.
    const taken = new Set<string>();
    for (const row of rows) {
        if (row.slug) taken.add(row.slug);
        for (const old of row.legacySlugs ?? []) taken.add(old);
    }
    const steps: Step[] = [];
    for (const row of rows.filter(holdsSku)) {
        const base = buildProductSlug(row.name || '');
        let slug = base;
        for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
        taken.add(slug);
        steps.push({ row, slug });
    }
    return steps;
}

async function apply(steps: Step[], rows: Row[], file: string): Promise<void> {
    const backup: BackupRow[] = rows.map((r) => ({ _id: String(r._id), slug: r.slug ?? null, legacySlugs: r.legacySlugs ?? null }));
    fs.writeFileSync(file, JSON.stringify(backup, null, 2));
    console.log(`Backup of ${backup.length} products: ${file}`);
    for (const { row, slug } of steps) {
        await products().updateOne(
            { _id: row._id },
            { $set: { slug, legacySlugs: mergeLegacySlugs(row.legacySlugs, row.slug, slug) } }
        );
    }
    console.log(`Applied: ${steps.length} products have a link without the SKU.`);
}

async function restore(file: string): Promise<void> {
    const backup = JSON.parse(fs.readFileSync(file, 'utf8')) as BackupRow[];
    for (const row of backup) {
        const set = { slug: row.slug, legacySlugs: row.legacySlugs ?? [] };
        await products().updateOne({ _id: new mongoose.Types.ObjectId(row._id) }, { $set: set });
    }
    console.log(`Restored ${backup.length} products from ${file}.`);
}

async function main(): Promise<void> {
    const [mode, fileArg] = process.argv.slice(2);
    if (mode && mode !== '--apply' && mode !== '--restore') throw new Error(USAGE);
    if (mode && !fileArg) throw new Error(USAGE);
    const file = fileArg ? path.resolve(fileArg) : '';
    if (mode === '--apply' && fs.existsSync(file)) throw new Error(`${file} already exists; it may be the backup of an earlier run.`);

    await mongoose.connect(config.database_url);
    try {
        if (mode === '--restore') return await restore(file);
        const rows = await loadProducts();
        const steps = planSteps(rows);
        for (const { row, slug } of steps) console.log(`${row.slug}  →  ${slug}`);
        console.log(`\n${steps.length} of ${rows.length} products would change.`);
        if (mode === '--apply') await apply(steps, rows, file);
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
});
