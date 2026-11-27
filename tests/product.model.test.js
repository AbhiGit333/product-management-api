import { describe, it as test, beforeEach, after } from 'mocha';
import assert from 'assert';
import * as productModel from '../src/models/product.js';

const {
  findAll,
  findById,
  findByIdIncludingArchived,
  findBySku,
  create,
  bulkCreate,
  update,
  deleteById,
  restore,
  clearAll,
  VALID_CATEGORIES,
  VALID_STATUSES
} = productModel;

describe('Product Model', () => {
  beforeEach(() => {
    clearAll();
  });

  after(() => {
    clearAll();
  });

  describe('create()', () => {
    test('returns a product with all required fields including a uuid id', () => {
      const product = create({
        name: 'Test Product',
        sku: 'TEST-001',
        description: 'A test product',
        category: 'electronics',
        price: 99.99,
        stock: 10,
        status: 'active'
      });

      assert.ok(product.id);
      assert.match(product.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      assert.equal(product.name, 'Test Product');
      assert.equal(product.sku, 'TEST-001');
      assert.equal(product.description, 'A test product');
      assert.equal(product.category, 'electronics');
      assert.equal(product.price, 99.99);
      assert.equal(product.stock, 10);
      assert.equal(product.status, 'active');
      assert.ok(product.createdAt instanceof Date);
      assert.equal(product.archivedAt, null);
    });

    test('sets status to "active" and archivedAt to null by default', () => {
      const product = create({
        name: 'Minimal Product',
        sku: 'MIN-001',
        price: 50
      });

      assert.equal(product.status, 'active');
      assert.equal(product.archivedAt, null);
      assert.equal(product.category, 'other');
      assert.equal(product.stock, 0);
      assert.equal(product.description, '');
    });

    test('throws if name is missing', () => {
      assert.throws(
        () => create({ sku: 'TEST-002', price: 10 }),
        (err) => err.statusCode === 400 && err.message === 'Validation failed'
      );
    });

    test('throws if sku is missing', () => {
      assert.throws(
        () => create({ name: 'Test', price: 10 }),
        (err) => err.statusCode === 400 && err.message === 'Validation failed'
      );
    });

    test('throws if price is zero or negative', () => {
      assert.throws(
        () => create({ name: 'Test', sku: 'TEST-003', price: 0 }),
        (err) => err.statusCode === 400 && err.message === 'Validation failed'
      );
      assert.throws(
        () => create({ name: 'Test', sku: 'TEST-004', price: -5 }),
        (err) => err.statusCode === 400 && err.message === 'Validation failed'
      );
    });

    test('throws if a product with the same sku already exists', () => {
      create({ name: 'Product 1', sku: 'DUP-001', price: 10 });
      assert.throws(
        () => create({ name: 'Product 2', sku: 'DUP-001', price: 20 }),
        (err) => err.statusCode === 409 && err.message === 'SKU already exists'
      );
    });
  });

  describe('findAll({})', () => {
    test('returns all non-archived products', () => {
      create({ name: 'Product 1', sku: 'SKU-1', price: 10 });
      create({ name: 'Product 2', sku: 'SKU-2', price: 20 });

      const products = findAll({});
      assert.equal(products.length, 2);
    });

    test('returns empty array when the store is empty', () => {
      const products = findAll({});
      assert.deepEqual(products, []);
    });
  });

  describe('findAll({ category })', () => {
    test('returns only products matching the category', () => {
      create({ name: 'Electronics', sku: 'ELEC-1', price: 100, category: 'electronics' });
      create({ name: 'Clothing', sku: 'CLOTH-1', price: 50, category: 'clothing' });
      create({ name: 'Food', sku: 'FOOD-1', price: 20, category: 'food' });

      const electronics = findAll({ category: 'electronics' });
      assert.equal(electronics.length, 1);
      assert.equal(electronics[0].category, 'electronics');
      assert.equal(electronics[0].sku, 'ELEC-1');
    });
  });

  describe('findAll({ status })', () => {
    test('returns only products matching the status', () => {
      create({ name: 'Active', sku: 'ACT-1', price: 100, status: 'active' });
      create({ name: 'Inactive', sku: 'INA-1', price: 50, status: 'inactive' });
      create({ name: 'Discontinued', sku: 'DIS-1', price: 20, status: 'discontinued' });

      const active = findAll({ status: 'active' });
      assert.equal(active.length, 1);
      assert.equal(active[0].status, 'active');
      assert.equal(active[0].sku, 'ACT-1');
    });
  });

  describe('findAll({ minPrice })', () => {
    test('returns products with price >= minPrice', () => {
      create({ name: 'Cheap', sku: 'CHEAP-1', price: 5 });
      create({ name: 'Mid', sku: 'MID-1', price: 50 });
      create({ name: 'Expensive', sku: 'EXP-1', price: 200 });

      const results = findAll({ minPrice: 50 });
      assert.equal(results.length, 2);
      assert.ok(results.every(p => p.price >= 50));
    });
  });

  describe('findAll({ maxPrice })', () => {
    test('returns products with price <= maxPrice', () => {
      create({ name: 'Cheap', sku: 'CHEAP-1', price: 5 });
      create({ name: 'Mid', sku: 'MID-1', price: 50 });
      create({ name: 'Expensive', sku: 'EXP-1', price: 200 });

      const results = findAll({ maxPrice: 50 });
      assert.equal(results.length, 2);
      assert.ok(results.every(p => p.price <= 50));
    });
  });

  describe('findAll({ inStock: "false" })', () => {
    test('returns only products with stock === 0', () => {
      create({ name: 'In Stock', sku: 'IN-1', price: 10, stock: 5 });
      create({ name: 'Out of Stock', sku: 'OUT-1', price: 20, stock: 0 });
      create({ name: 'Also Out', sku: 'OUT-2', price: 30, stock: 0 });

      const outOfStock = findAll({ inStock: 'false' });
      assert.equal(outOfStock.length, 2);
      assert.ok(outOfStock.every(p => p.stock === 0));
    });
  });

  describe('findAll({ search }) edge cases', () => {
    test('search matches in sku', () => {
      create({ name: 'Product', sku: 'ABC-123', price: 10 });
      create({ name: 'Another', sku: 'XYZ-789', price: 20 });

      const results = findAll({ search: 'ABC' });
      assert.equal(results.length, 1);
      assert.equal(results[0].sku, 'ABC-123');
    });

    test('returns empty array when no match', () => {
      create({ name: 'Product', sku: 'ABC-123', price: 10 });
      const results = findAll({ search: 'nomatch' });
      assert.deepEqual(results, []);
    });
  });

  describe('findAll({ minPrice, maxPrice })', () => {
    test('returns products with price within the range (inclusive)', () => {
      create({ name: 'Cheap', sku: 'CHEAP-1', price: 5 });
      create({ name: 'Mid', sku: 'MID-1', price: 50 });
      create({ name: 'Expensive', sku: 'EXP-1', price: 200 });
      create({ name: 'Boundary', sku: 'BOUND-1', price: 100 });

      const inRange = findAll({ minPrice: 10, maxPrice: 100 });
      assert.equal(inRange.length, 2);
      assert.ok(inRange.every(p => p.price >= 10 && p.price <= 100));
      assert.ok(inRange.some(p => p.sku === 'MID-1'));
      assert.ok(inRange.some(p => p.sku === 'BOUND-1'));
    });
  });

  describe('findAll({ inStock: "true" })', () => {
    test('returns only products with stock > 0', () => {
      create({ name: 'In Stock', sku: 'IN-1', price: 10, stock: 5 });
      create({ name: 'Out of Stock', sku: 'OUT-1', price: 20, stock: 0 });
      create({ name: 'Also In Stock', sku: 'IN-2', price: 30, stock: 1 });

      const inStock = findAll({ inStock: 'true' });
      assert.equal(inStock.length, 2);
      assert.ok(inStock.every(p => p.stock > 0));
    });
  });

  describe('findAll({ search: "wireless" })', () => {
    test('returns products whose name or description contains the term', () => {
      create({ name: 'Wireless Headphones', sku: 'WH-1', price: 100, description: 'Bluetooth wireless' });
      create({ name: 'Wired Keyboard', sku: 'WK-1', price: 50, description: 'USB wired' });
      create({ name: 'Wireless Mouse', sku: 'WM-1', price: 30, description: '2.4GHz wireless' });

      const results = findAll({ search: 'wireless' });
      assert.equal(results.length, 2);
      assert.ok(results.every(p => p.name.toLowerCase().includes('wireless') || p.description.toLowerCase().includes('wireless')));
    });

    test('search is case-insensitive', () => {
      create({ name: 'Wireless Headphones', sku: 'WH-1', price: 100 });

      const results = findAll({ search: 'WIRELESS' });
      assert.equal(results.length, 1);
    });

    test('search matches in description', () => {
      create({ name: 'Product A', sku: 'PA-1', price: 10, description: 'This has wireless technology' });
      create({ name: 'Product B', sku: 'PB-1', price: 20, description: 'No wireless here' });

      const results = findAll({ search: 'wireless' });
      assert.equal(results.length, 2);
    });
  });

  describe('findById(id)', () => {
    test('returns the correct product', () => {
      const created = create({ name: 'Test', sku: 'FIND-1', price: 10 });
      const found = findById(created.id);

      assert.ok(found);
      assert.equal(found.id, created.id);
      assert.equal(found.name, 'Test');
      assert.equal(found.sku, 'FIND-1');
    });

    test('returns null for unknown id', () => {
      const found = findById('00000000-0000-0000-0000-000000000000');
      assert.equal(found, null);
    });

    test('returns null for an archived product id', () => {
      const created = create({ name: 'Test', sku: 'FIND-2', price: 10 });
      deleteById(created.id);

      const found = findById(created.id);
      assert.equal(found, null);
    });
  });

  describe('findBySku(sku)', () => {
    test('returns the correct product', () => {
      create({ name: 'Test', sku: 'SKU-FIND', price: 10 });
      const found = findBySku('SKU-FIND');

      assert.ok(found);
      assert.equal(found.sku, 'SKU-FIND');
      assert.equal(found.name, 'Test');
    });

    test('returns null for unknown sku', () => {
      const found = findBySku('NONEXISTENT');
      assert.equal(found, null);
    });

    test('excludes archived products', () => {
      const p = create({ name: 'Test', sku: 'SKU-ARCH', price: 10 });
      deleteById(p.id);

      const found = findBySku('SKU-ARCH');
      assert.equal(found, null);
    });
  });

  describe('update(id, patch)', () => {
    test('updates only the provided fields', () => {
      const created = create({ name: 'Original', sku: 'UPD-1', price: 10, stock: 5, category: 'electronics' });
      const updated = update(created.id, { name: 'Updated', price: 20 });

      assert.equal(updated.name, 'Updated');
      assert.equal(updated.price, 20);
      assert.equal(updated.sku, 'UPD-1'); // unchanged
      assert.equal(updated.stock, 5); // unchanged
      assert.equal(updated.category, 'electronics'); // unchanged
      assert.equal(updated.id, created.id); // id preserved
      assert.equal(updated.createdAt.getTime(), created.createdAt.getTime()); // createdAt preserved
    });

    test('does not allow overwriting id or createdAt', () => {
      const created = create({ name: 'Original', sku: 'UPD-2', price: 10 });
      const originalId = created.id;
      const originalCreatedAt = created.createdAt;

      // Attempt to overwrite id and createdAt (should be ignored)
      const updated = update(created.id, {
        id: '00000000-0000-0000-0000-000000000000',
        createdAt: new Date('2020-01-01'),
        name: 'Updated'
      });

      assert.equal(updated.id, originalId);
      assert.equal(updated.createdAt.getTime(), originalCreatedAt.getTime());
      assert.equal(updated.name, 'Updated');
    });

    test('allows changing sku if new sku is unique', () => {
      const created = create({ name: 'Original', sku: 'UPD-3', price: 10 });
      const updated = update(created.id, { sku: 'NEW-SKU-001' });
      assert.equal(updated.sku, 'NEW-SKU-001');

      // Old sku should not be findable
      assert.equal(findBySku('UPD-3'), null);
      // New sku should be findable
      assert.ok(findBySku('NEW-SKU-001'));
    });

    test('throws 409 when changing to existing sku', () => {
      create({ name: 'Product 1', sku: 'SKU-1', price: 10 });
      const product2 = create({ name: 'Product 2', sku: 'SKU-2', price: 20 });

      assert.throws(
        () => update(product2.id, { sku: 'SKU-1' }),
        (err) => err.statusCode === 409 && err.message === 'SKU already exists'
      );
    });

    test('throws 404 when updating non-existent product', () => {
      assert.throws(
        () => update('00000000-0000-0000-0000-000000000000', { name: 'Updated' }),
        (err) => err.statusCode === 404 && err.message === 'Product not found'
      );
    });

    test('throws 404 when updating archived product', () => {
      const created = create({ name: 'Test', sku: 'UPD-4', price: 10 });
      deleteById(created.id);

      assert.throws(
        () => update(created.id, { name: 'Updated' }),
        (err) => err.statusCode === 404 && err.message === 'Product not found'
      );
    });

    test('throws validation error for invalid price in update', () => {
      const created = create({ name: 'Test', sku: 'UPD-5', price: 10 });
      assert.throws(
        () => update(created.id, { price: -5 }),
        (err) => err.statusCode === 400 && err.message === 'Validation failed'
      );
    });
  });

  describe('delete(id)', () => {
    test('sets archivedAt (soft archive, record is kept)', () => {
      const created = create({ name: 'Test', sku: 'DEL-1', price: 10 });
      const result = deleteById(created.id);

      assert.equal(result, true);

      const archived = findByIdIncludingArchived(created.id);
      assert.ok(archived);
      assert.ok(archived.archivedAt instanceof Date, 'archivedAt should be a Date');
    });

    test('archived product excluded from findAll()', () => {
      const p1 = create({ name: 'Product 1', sku: 'SKU-1', price: 10 });
      create({ name: 'Product 2', sku: 'SKU-2', price: 20 });
      deleteById(p1.id);

      const products = findAll({});
      assert.equal(products.length, 1);
      assert.equal(products[0].sku, 'SKU-2');
    });

    test('throws 404 when deleting non-existent product', () => {
      assert.throws(
        () => deleteById('00000000-0000-0000-0000-000000000000'),
        (err) => err.statusCode === 404 && err.message === 'Product not found'
      );
    });

    test('throws 404 when deleting already archived product', () => {
      const created = create({ name: 'Test', sku: 'DEL-2', price: 10 });
      deleteById(created.id);

      assert.throws(
        () => deleteById(created.id),
        (err) => err.statusCode === 404 && err.message === 'Product not found'
      );
    });
  });

  describe('restore(id)', () => {
    test('clears archivedAt', () => {
      const created = create({ name: 'Test', sku: 'RES-1', price: 10 });
      deleteById(created.id);

      // Verify archived before restore
      const beforeRestore = findByIdIncludingArchived(created.id);
      assert.ok(beforeRestore.archivedAt instanceof Date);

      const restored = restore(created.id);
      assert.equal(restored.archivedAt, null);
    });

    test('restored product reappears in findAll()', () => {
      const created = create({ name: 'Test', sku: 'RES-2', price: 10 });
      deleteById(created.id);

      assert.equal(findAll({}).length, 0);

      restore(created.id);

      const products = findAll({});
      assert.equal(products.length, 1);
      assert.equal(products[0].sku, 'RES-2');
    });

    test('throws 404 when restoring non-existent product', () => {
      assert.throws(
        () => restore('00000000-0000-0000-0000-000000000000'),
        (err) => err.statusCode === 404 && err.message === 'Product not found'
      );
    });

    test('throws 400 when restoring non-archived product', () => {
      const created = create({ name: 'Test', sku: 'RES-3', price: 10 });

      assert.throws(
        () => restore(created.id),
        (err) => err.statusCode === 400 && err.message === 'Product is not archived'
      );
    });
  });

  describe('VALID_CATEGORIES and VALID_STATUSES', () => {
    test('exports valid categories', () => {
      assert.deepEqual(VALID_CATEGORIES, ['electronics', 'clothing', 'food', 'books', 'other']);
    });

    test('exports valid statuses', () => {
      assert.deepEqual(VALID_STATUSES, ['active', 'inactive', 'discontinued']);
    });
  });

  describe('bulkCreate(productsArray)', () => {
    beforeEach(() => {
      clearAll();
      // Pre-seed for conflict tests
      create({ name: 'Existing', sku: 'EXIST-001', category: 'electronics', price: 100, stock: 5 });
    });

    test('creates multiple products and returns array of created products', () => {
      const payload = [
        { name: 'Product 1', sku: 'BULK-001', category: 'electronics', price: 199.99, stock: 10 },
        { name: 'Product 2', sku: 'BULK-002', category: 'clothing', price: 29.99, stock: 50 },
        { name: 'Product 3', sku: 'BULK-003', category: 'food', price: 5.99, stock: 100 }
      ];

      const products = bulkCreate(payload);

      assert.equal(products.length, 3);
      assert.ok(products.every(p => p.id && p.createdAt && p.archivedAt === null));
      assert.equal(products[0].sku, 'BULK-001');
      assert.equal(products[1].sku, 'BULK-002');
      assert.equal(products[2].sku, 'BULK-003');
    });

    test('creates single product in array', () => {
      const products = bulkCreate([{ name: 'Single', sku: 'SINGLE-001', price: 99.99 }]);

      assert.equal(products.length, 1);
      assert.equal(products[0].sku, 'SINGLE-001');
    });

    test('throws 400 for empty array', () => {
      assert.throws(
        () => bulkCreate([]),
        (err) => err.statusCode === 400 && err.message === 'Request body must be a non-empty array of products'
      );
    });

    test('throws 400 when input is not an array', () => {
      assert.throws(
        () => bulkCreate('not an array'),
        (err) => err.statusCode === 400 && err.message === 'Request body must be a non-empty array of products'
      );
    });

    test('throws 400 with validation errors for missing required fields', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { sku: 'MISSING-NAME', price: 50 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('name'))
      );
    });

    test('throws 400 with validation errors for invalid price', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { name: 'Bad Price', sku: 'BAD-PRICE', price: -10 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('price'))
      );
    });

    test('throws 400 with validation errors for price with > 2 decimal places', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { name: 'Bad Decimal', sku: 'BAD-DEC', price: 10.123 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('decimal'))
      );
    });

    test('throws 400 with validation errors for invalid category', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { name: 'Bad Category', sku: 'BAD-CAT', price: 50, category: 'invalid' }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('category'))
      );
    });

    test('throws 400 with validation errors for invalid status', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { name: 'Bad Status', sku: 'BAD-STA', price: 50, status: 'invalid' }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('status'))
      );
    });

    test('throws 400 with validation errors for negative stock', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { name: 'Bad Stock', sku: 'BAD-STK', price: 50, stock: -1 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('stock'))
      );
    });

    test('throws 400 with validation errors for non-integer stock', () => {
      const payload = [
        { name: 'Valid', sku: 'VALID-001', price: 50 },
        { name: 'Bad Stock', sku: 'BAD-STK', price: 50, stock: 1.5 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('stock'))
      );
    });

    test('throws 409 when any SKU in batch conflicts with existing product', () => {
      const payload = [
        { name: 'New Product', sku: 'NEW-001', price: 50 },
        { name: 'Conflict', sku: 'EXIST-001', price: 75 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 409 && err.message === "SKU 'EXIST-001' already exists"
      );
    });

    test('throws 409 when batch contains duplicate SKUs', () => {
      const payload = [
        { name: 'Product 1', sku: 'DUPLICATE-001', price: 50 },
        { name: 'Product 2', sku: 'DUPLICATE-001', price: 75 }
      ];

      assert.throws(
        () => bulkCreate(payload),
        (err) => err.statusCode === 400 && err.message === 'Validation failed' && err.errors.some(e => e.includes('duplicate SKU'))
      );
    });

    test('atomic: no products created when batch has validation error', () => {
      const payload = [
        { name: 'Valid', sku: 'ATOMIC-001', price: 50 },
        { name: 'Invalid', sku: 'ATOMIC-002', price: -10 }
      ];

      assert.throws(() => bulkCreate(payload));

      // Verify no products were created
      const products = findAll({});
      assert.equal(products.length, 1); // only pre-seeded 'Existing'
      assert.equal(products[0].sku, 'EXIST-001');
    });

    test('atomic: no products created when batch has SKU conflict with existing', () => {
      const payload = [
        { name: 'New 1', sku: 'NEW-001', price: 50 },
        { name: 'Conflict', sku: 'EXIST-001', price: 75 }
      ];

      assert.throws(() => bulkCreate(payload));

      // Verify no products were created
      const products = findAll({});
      assert.equal(products.length, 1);
      assert.equal(products[0].sku, 'EXIST-001');
    });

    test('creates products with all optional fields', () => {
      const payload = [
        {
          name: 'Full Product',
          sku: 'FULL-001',
          description: 'A complete product',
          category: 'books',
          price: 24.99,
          stock: 5,
          status: 'inactive'
        }
      ];

      const products = bulkCreate(payload);

      assert.equal(products[0].description, 'A complete product');
      assert.equal(products[0].category, 'books');
      assert.equal(products[0].status, 'inactive');
      assert.equal(products[0].stock, 5);
    });

    test('defaults category to other and status to active when omitted', () => {
      const payload = [{ name: 'Minimal', sku: 'MIN-001', price: 10 }];
      const products = bulkCreate(payload);

      assert.equal(products[0].category, 'other');
      assert.equal(products[0].status, 'active');
      assert.equal(products[0].stock, 0);
    });

    test('price is normalized to 2 decimal places', () => {
      const products = bulkCreate([{ name: 'Test', sku: 'PRICE-001', price: 10.5 }]);
      assert.equal(products[0].price, 10.50);
    });
  });

  describe('findAll() indexed lookups (category/status optimization)', () => {
    beforeEach(() => {
      clearAll();
      // Seed products across multiple categories and statuses
      create({ name: 'Electronics Active 1', sku: 'EA-1', category: 'electronics', price: 100, stock: 10, status: 'active' });
      create({ name: 'Electronics Active 2', sku: 'EA-2', category: 'electronics', price: 200, stock: 5, status: 'active' });
      create({ name: 'Electronics Inactive', sku: 'EI-1', category: 'electronics', price: 150, stock: 0, status: 'inactive' });
      create({ name: 'Clothing Active', sku: 'CA-1', category: 'clothing', price: 50, stock: 20, status: 'active' });
      create({ name: 'Clothing Discontinued', sku: 'CD-1', category: 'clothing', price: 30, stock: 10, status: 'discontinued' });
      create({ name: 'Food Active', sku: 'FA-1', category: 'food', price: 10, stock: 100, status: 'active' });
      create({ name: 'Books Active', sku: 'BA-1', category: 'books', price: 25, stock: 15, status: 'active' });
      create({ name: 'Other Active', sku: 'OA-1', category: 'other', price: 5, stock: 50, status: 'active' });
    });

    test('category filter uses index - returns only matching category', () => {
      const electronics = findAll({ category: 'electronics' });
      assert.equal(electronics.length, 3);
      assert.ok(electronics.every(p => p.category === 'electronics'));
      assert.ok(electronics.some(p => p.sku === 'EA-1'));
      assert.ok(electronics.some(p => p.sku === 'EA-2'));
      assert.ok(electronics.some(p => p.sku === 'EI-1'));
    });

    test('status filter uses index - returns only matching status', () => {
      const active = findAll({ status: 'active' });
      assert.equal(active.length, 6); // EA-1, EA-2, CA-1, FA-1, BA-1, OA-1
      assert.ok(active.every(p => p.status === 'active'));
    });

    test('combined category + status uses index intersection', () => {
      const electronicsActive = findAll({ category: 'electronics', status: 'active' });
      assert.equal(electronicsActive.length, 2);
      assert.ok(electronicsActive.every(p => p.category === 'electronics' && p.status === 'active'));
      assert.ok(electronicsActive.some(p => p.sku === 'EA-1'));
      assert.ok(electronicsActive.some(p => p.sku === 'EA-2'));
    });

    test('category filter excludes archived products', () => {
      // Archive one electronics product
      const allElectronics = findAll({ category: 'electronics' });
      const toArchive = allElectronics.find(p => p.sku === 'EA-1');
      deleteById(toArchive.id);

      const electronics = findAll({ category: 'electronics' });
      assert.equal(electronics.length, 2); // EA-2 and EI-1 (EI-1 is inactive but not archived)
      assert.ok(!electronics.some(p => p.sku === 'EA-1'));
    });

    test('status filter excludes archived products', () => {
      // Archive an active product
      const allActive = findAll({ status: 'active' });
      const toArchive = allActive.find(p => p.sku === 'EA-1');
      deleteById(toArchive.id);

      const active = findAll({ status: 'active' });
      assert.equal(active.length, 5); // EA-2, CA-1, FA-1, BA-1, OA-1
      assert.ok(!active.some(p => p.sku === 'EA-1'));
    });

    test('combined category + status excludes archived products', () => {
      // Archive an electronics active product
      const electronicsActive = findAll({ category: 'electronics', status: 'active' });
      const toArchive = electronicsActive.find(p => p.sku === 'EA-1');
      deleteById(toArchive.id);

      const result = findAll({ category: 'electronics', status: 'active' });
      assert.equal(result.length, 1); // Only EA-2
      assert.equal(result[0].sku, 'EA-2');
    });

    test('index works with additional filters (minPrice, maxPrice, inStock, search)', () => {
      // Create fresh products for this test to avoid pollution from other tests
      clearAll();
      create({ name: 'Electronics 100', sku: 'E-100', category: 'electronics', price: 100, stock: 10, status: 'active' });
      create({ name: 'Electronics 200', sku: 'E-200', category: 'electronics', price: 200, stock: 5, status: 'active' });
      create({ name: 'Cheap Electronics', sku: 'CHEAP-E', category: 'electronics', price: 10, stock: 5, status: 'active' });
      create({ name: 'Expensive Electronics', sku: 'EXP-E', category: 'electronics', price: 500, stock: 2, status: 'active' });
      create({ name: 'Out of Stock Electronics', sku: 'OOS-E', category: 'electronics', price: 100, stock: 0, status: 'active' });

      // Category + minPrice
      const priceFiltered = findAll({ category: 'electronics', minPrice: 50 });
      assert.ok(priceFiltered.every(p => p.price >= 50));
      assert.ok(priceFiltered.some(p => p.sku === 'E-100')); // 100 >= 50
      assert.ok(priceFiltered.some(p => p.sku === 'E-200')); // 200
      assert.ok(priceFiltered.some(p => p.sku === 'EXP-E')); // 500
      assert.ok(priceFiltered.some(p => p.sku === 'OOS-E')); // 100 >= 50
      assert.ok(!priceFiltered.some(p => p.sku === 'CHEAP-E')); // 10 < 50

      // Category + inStock
      const inStock = findAll({ category: 'electronics', inStock: true });
      assert.ok(inStock.every(p => p.stock > 0));
      assert.ok(!inStock.some(p => p.sku === 'OOS-E'));

      // Category + search
      const searchResults = findAll({ category: 'electronics', search: 'cheap' });
      assert.equal(searchResults.length, 1);
      assert.equal(searchResults[0].sku, 'CHEAP-E');
    });

    test('empty category returns empty array (index returns empty set)', () => {
      const result = findAll({ category: 'electronics' });
      // Archive all electronics
      result.forEach(p => deleteById(p.id));

      const empty = findAll({ category: 'electronics' });
      assert.deepEqual(empty, []);
    });

    test('restore adds product back to indexes', () => {
      const electronics = findAll({ category: 'electronics' });
      const toArchive = electronics.find(p => p.sku === 'EA-1');
      deleteById(toArchive.id);

      // Verify removed from index
      let afterDelete = findAll({ category: 'electronics', status: 'active' });
      assert.equal(afterDelete.length, 1); // Only EA-2

      // Restore
      restore(toArchive.id);

      // Verify added back to index
      const afterRestore = findAll({ category: 'electronics', status: 'active' });
      assert.equal(afterRestore.length, 2);
      assert.ok(afterRestore.some(p => p.sku === 'EA-1'));
    });

    test('update category moves product between indexes', () => {
      const clothing = findAll({ category: 'clothing' });
      const toUpdate = clothing.find(p => p.sku === 'CA-1');
      const originalId = toUpdate.id;

      // Update category from clothing to electronics
      update(originalId, { category: 'electronics' });

      // Verify moved in indexes
      const electronics = findAll({ category: 'electronics' });
      const clothingAfter = findAll({ category: 'clothing' });
      assert.equal(electronics.length, 4); // EA-1, EA-2, EI-1, CA-1 (now electronics)
      assert.equal(clothingAfter.length, 1); // CD-1 only
      assert.ok(electronics.some(p => p.sku === 'CA-1'));
    });

    test('update status moves product between indexes', () => {
      const active = findAll({ status: 'active' });
      const toUpdate = active.find(p => p.sku === 'EA-1');
      const originalId = toUpdate.id;

      // Update status from active to inactive
      update(originalId, { status: 'inactive' });

      // Verify moved in indexes
      const activeAfter = findAll({ status: 'active' });
      const inactiveAfter = findAll({ status: 'inactive' });
      assert.equal(activeAfter.length, 5); // EA-2, CA-1, FA-1, BA-1, OA-1
      assert.equal(inactiveAfter.length, 2); // EI-1, EA-1 (now inactive)
      assert.ok(inactiveAfter.some(p => p.sku === 'EA-1'));
    });

    test('bulkCreate adds all products to indexes', () => {
      const initialCount = findAll({}).length;
      const newProducts = bulkCreate([
        { name: 'Bulk Electronics', sku: 'BE-1', category: 'electronics', price: 100, stock: 5 },
        { name: 'Bulk Clothing', sku: 'BC-1', category: 'clothing', price: 50, stock: 10, status: 'inactive' },
        { name: 'Bulk Food', sku: 'BF-1', category: 'food', price: 10, stock: 20 }
      ]);

      assert.equal(newProducts.length, 3);

      // Verify all in indexes
      const electronics = findAll({ category: 'electronics' });
      const clothing = findAll({ category: 'clothing' });
      const food = findAll({ category: 'food' });
      const inactive = findAll({ status: 'inactive' });

      // Original seed: EA-1, EA-2, EI-1 (3 electronics), CA-1, CD-1 (2 clothing), FA-1 (1 food), BA-1 (1 books), OA-1 (1 other)
      // bulkCreate adds: BE-1 (electronics), BC-1 (clothing, inactive), BF-1 (food)
      assert.equal(electronics.length, 4); // 3 original + BE-1
      assert.equal(clothing.length, 3); // 2 original (CA-1, CD-1) + BC-1
      assert.equal(food.length, 2); // 1 original (FA-1) + BF-1
      // Inactive: EI-1 (electronics, inactive), BC-1 (clothing, inactive) - CD-1 is 'discontinued', not 'inactive'
      assert.equal(inactive.length, 2);
    });

    test('clearAll clears all indexes', () => {
      assert.ok(findAll({}).length > 0);
      clearAll();
      assert.deepEqual(findAll({}), []);
      assert.deepEqual(findAll({ category: 'electronics' }), []);
      assert.deepEqual(findAll({ status: 'active' }), []);
    });
  });
});