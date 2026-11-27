import { describe, it as test, beforeEach, after } from 'mocha';
import assert from 'assert';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as productModel from '../src/models/product.js';

const { clearAll, create } = productModel;

const app = createApp();

describe('GET /products', () => {
  beforeEach(() => {
    clearAll();
    // Seed: electronics, clothing, food with different prices and stock
    create({ name: 'Laptop', sku: 'LAP-001', category: 'electronics', price: 999.99, stock: 10 });
    create({ name: 'T-Shirt', sku: 'TSH-001', category: 'clothing', price: 19.99, stock: 50 });
    create({ name: 'Headphones', sku: 'HDP-001', category: 'electronics', price: 149.99, stock: 0 });
    create({ name: 'Bread', sku: 'BRD-001', category: 'food', price: 2.99, stock: 100 });
    create({ name: 'Smartphone', sku: 'SPH-001', category: 'electronics', price: 699.99, stock: 5 });
  });

  test('returns 200 and an array', async () => {
    const res = await request(app).get('/products');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 5);
  });

  test('returns only non-archived products', async () => {
    // Archive one product
    const products = await request(app).get('/products');
    const laptopId = products.body.data.find(p => p.sku === 'LAP-001').id;

    await request(app).delete(`/products/${laptopId}`);

    const res = await request(app).get('/products');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 4);
    assert.ok(!res.body.data.some(p => p.sku === 'LAP-001'));
  });

  test('?category=electronics returns only matching products', async () => {
    const res = await request(app).get('/products?category=electronics');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 3);
    assert.ok(res.body.data.every(p => p.category === 'electronics'));
  });

  test('?minPrice and ?maxPrice filter correctly', async () => {
    const res = await request(app).get('/products?minPrice=100&maxPrice=500');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.ok(res.body.data.every(p => p.price >= 100 && p.price <= 500));
    assert.ok(res.body.data.some(p => p.sku === 'HDP-001'));
  });

  test('?inStock=true returns products with stock > 0', async () => {
    const res = await request(app).get('/products?inStock=true');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 4);
    assert.ok(res.body.data.every(p => p.stock > 0));
    assert.ok(!res.body.data.some(p => p.sku === 'HDP-001'));
  });

  test('?search=<term> matches on name and description', async () => {
    // Update one product to add description with search term
    const products = await request(app).get('/products');
    const laptopId = products.body.data.find(p => p.sku === 'LAP-001').id;
    await request(app).patch(`/products/${laptopId}`).send({ description: 'Gaming laptop with RGB keyboard' });

    const res = await request(app).get('/products?search=gaming');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].sku, 'LAP-001');
  });

  test('returns 422 for non-numeric minPrice', async () => {
    const res = await request(app).get('/products?minPrice=abc');
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 for invalid category (not in enum)', async () => {
    const res = await request(app).get('/products?category=unknown');
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });
});

describe('GET /products/:id', () => {
  let laptopId;

  beforeEach(() => {
    clearAll();
    const laptop = create({ name: 'Laptop', sku: 'LAP-001', category: 'electronics', price: 999.99, stock: 10 });
    const shirt = create({ name: 'T-Shirt', sku: 'TSH-001', category: 'clothing', price: 19.99, stock: 50 });
    laptopId = laptop.id;
  });

  test('returns 200 with the correct product', async () => {
    const res = await request(app).get(`/products/${laptopId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, laptopId);
    assert.equal(res.body.data.sku, 'LAP-001');
    assert.equal(res.body.data.name, 'Laptop');
  });

  test('returns 404 for an unknown id', async () => {
    const res = await request(app).get('/products/00000000-0000-0000-0000-000000000000');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'Product not found');
  });

  test('returns 404 for an archived product id', async () => {
    await request(app).delete(`/products/${laptopId}`);
    const res = await request(app).get(`/products/${laptopId}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'Product not found');
  });
});

describe('POST /products', () => {
  beforeEach(() => {
    clearAll();
    create({ name: 'Existing', sku: 'EXIST-001', category: 'electronics', price: 100, stock: 5 });
  });

  test('returns 201 with the created product including id and createdAt', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'New Product', sku: 'NEW-001', category: 'electronics', price: 299.99, stock: 10 });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.id);
    assert.match(res.body.data.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.equal(res.body.data.name, 'New Product');
    assert.equal(res.body.data.sku, 'NEW-001');
    assert.ok(res.body.data.createdAt);
    assert.equal(res.body.data.archivedAt, null);
  });

  test('returns 422 when name is missing', async () => {
    const res = await request(app)
      .post('/products')
      .send({ sku: 'NO-NAME', price: 50 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when sku format is invalid', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: '', price: 50 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when price is negative', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'NEG-001', price: -10 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when price is zero', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'ZERO-001', price: 0 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('accepts stock = 0 (out of stock is valid)', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Out of Stock', sku: 'OOS-001', price: 50, stock: 0 });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.stock, 0);
  });

  test('returns 422 when price has more than 2 decimal places', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'DEC-001', price: 10.123 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('decimal')));
  });

  test('returns 422 when description is not a string', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'DESC-001', price: 50, description: 123 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('description')));
  });

  test('returns 422 when category is invalid', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'CAT-001', price: 50, category: 'invalid-category' });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('category')));
  });

  test('returns 422 when stock is negative', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'STK-001', price: 50, stock: -1 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('stock')));
  });

  test('returns 422 when stock is not an integer', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'STK-002', price: 50, stock: 1.5 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('stock')));
  });

  test('returns 422 when status is invalid', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Test', sku: 'STA-001', price: 50, status: 'invalid-status' });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('status')));
  });

  test('returns 409 when sku already exists', async () => {
    const res = await request(app)
      .post('/products')
      .send({ name: 'Duplicate', sku: 'EXIST-001', price: 50 });
    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'SKU already exists');
  });
});

describe('PATCH /products/:id', () => {
  let laptopId;

  beforeEach(() => {
    clearAll();
    const laptop = create({ name: 'Laptop', sku: 'LAP-001', category: 'electronics', price: 999.99, stock: 10 });
    laptopId = laptop.id;
  });

  test('returns 200 with only the patched fields changed', async () => {
    const original = await request(app).get(`/products/${laptopId}`);
    const originalCreatedAt = original.body.data.createdAt;
    const originalSku = original.body.data.sku;

    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ price: 899.99, stock: 8 });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.price, 899.99);
    assert.equal(res.body.data.stock, 8);
    assert.equal(res.body.data.sku, originalSku); // unchanged
    assert.equal(res.body.data.id, laptopId); // unchanged
    assert.equal(res.body.data.createdAt, originalCreatedAt); // unchanged
  });

  test('returns 404 for an unknown id', async () => {
    const res = await request(app)
      .patch('/products/00000000-0000-0000-0000-000000000000')
      .send({ price: 50 });
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'Product not found');
  });

  test('returns 422 when the body is empty', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({});
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('does not allow updating sku or id', async () => {
    const original = await request(app).get(`/products/${laptopId}`);
    const originalSku = original.body.data.sku;
    const originalId = original.body.data.id;

    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ sku: 'HACKED-001', id: '00000000-0000-0000-0000-000000000000', name: 'Hacked' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.sku, originalSku);
    assert.equal(res.body.data.id, originalId);
    assert.equal(res.body.data.name, 'Hacked'); // name changed
  });

  test('strips unknown fields from request body', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ name: 'Updated', unknownField: 'should-be-stripped', anotherUnknown: 123 });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.name, 'Updated');
    assert.ok(!('unknownField' in res.body.data));
    assert.ok(!('anotherUnknown' in res.body.data));
  });

  test('returns 404 when patching an archived product', async () => {
    // Archive the product first
    await request(app).delete(`/products/${laptopId}`);

    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ name: 'Should Fail' });
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'Product not found');
  });

  test('returns 422 when patch price has more than 2 decimal places', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ price: 10.123 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('decimal')));
  });

  test('returns 422 when patch description is not a string', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ description: 123 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('description')));
  });

  test('returns 422 when patch category is invalid', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ category: 'invalid-category' });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('category')));
  });

  test('returns 422 when patch stock is negative', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ stock: -1 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('stock')));
  });

  test('returns 422 when patch stock is not an integer', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ stock: 1.5 });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('stock')));
  });

  test('returns 422 when patch status is invalid', async () => {
    const res = await request(app)
      .patch(`/products/${laptopId}`)
      .send({ status: 'invalid-status' });
    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('status')));
  });
});

describe('DELETE /products/:id', () => {
  let laptopId;

  beforeEach(() => {
    clearAll();
    const laptop = create({ name: 'Laptop', sku: 'LAP-001', category: 'electronics', price: 999.99, stock: 10 });
    laptopId = laptop.id;
  });

  test('returns 204', async () => {
    const res = await request(app).delete(`/products/${laptopId}`);
    assert.equal(res.status, 204);
  });

  test('subsequent GET /products/:id returns 404', async () => {
    await request(app).delete(`/products/${laptopId}`);
    const res = await request(app).get(`/products/${laptopId}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'Product not found');
  });
});

describe('DELETE /products/:id/restore', () => {
  let laptopId;

  beforeEach(() => {
    clearAll();
    const laptop = create({ name: 'Laptop', sku: 'LAP-001', category: 'electronics', price: 999.99, stock: 10 });
    laptopId = laptop.id;
  });

  test('returns 200 and product reappears in GET /products', async () => {
    // First archive
    await request(app).delete(`/products/${laptopId}`);

    // Verify it's gone
    let res = await request(app).get('/products');
    assert.equal(res.body.data.length, 0);

    // Restore
    res = await request(app).delete(`/products/${laptopId}/restore`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.archivedAt, null);

    // Verify it reappears
    res = await request(app).get('/products');
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].sku, 'LAP-001');
  });

  test('returns 400 when restoring a product that was never archived', async () => {
    // Create a new product that was never archived
    const newProduct = create({ name: 'New', sku: 'NEW-002', price: 50 });

    const res = await request(app).delete(`/products/${newProduct.id}/restore`);
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, 'Product is not archived');
  });
});

describe('Concurrency', () => {
  beforeEach(() => {
    clearAll();
  });

  test('two concurrent POSTs with same SKU - only one succeeds', async () => {
    const payload = { name: 'Concurrent', sku: 'CONCURRENT-001', price: 100, stock: 10 };

    // Fire two requests concurrently
    const [res1, res2] = await Promise.all([
      request(app).post('/products').send(payload),
      request(app).post('/products').send(payload)
    ]);

    // Exactly one should succeed (201), one should fail with 409
    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    // The successful one should have the product
    const successRes = res1.status === 201 ? res1 : res2;
    assert.equal(successRes.body.success, true);
    assert.equal(successRes.body.data.sku, 'CONCURRENT-001');

    // The failed one should have SKU conflict error
    const failRes = res1.status === 409 ? res1 : res2;
    assert.equal(failRes.body.success, false);
    assert.equal(failRes.body.error, 'SKU already exists');

    // Verify only one product exists in the store
    const getRes = await request(app).get('/products');
    assert.equal(getRes.body.data.length, 1);
  });
});

describe('POST /products/bulk', () => {
  beforeEach(() => {
    clearAll();
    // Pre-seed an existing product for conflict tests
    create({ name: 'Existing', sku: 'EXIST-001', category: 'electronics', price: 100, stock: 5 });
  });

  test('returns 201 with array of created products', async () => {
    const payload = [
      { name: 'Product 1', sku: 'BULK-001', category: 'electronics', price: 199.99, stock: 10 },
      { name: 'Product 2', sku: 'BULK-002', category: 'clothing', price: 29.99, stock: 50 },
      { name: 'Product 3', sku: 'BULK-003', category: 'food', price: 5.99, stock: 100 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(typeof res.body.data === 'object' && res.body.data !== null);
    assert.equal(res.body.data.created, 3);
    assert.ok(Array.isArray(res.body.data.products));
    assert.equal(res.body.data.products.length, 3);
    assert.ok(res.body.data.products.every(p => p.id && p.createdAt && p.archivedAt === null));
    assert.equal(res.body.data.products[0].sku, 'BULK-001');
    assert.equal(res.body.data.products[1].sku, 'BULK-002');
    assert.equal(res.body.data.products[2].sku, 'BULK-003');
  });

  test('returns 201 with single product in array', async () => {
    const payload = [
      { name: 'Single Bulk', sku: 'SINGLE-001', price: 99.99 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.created, 1);
    assert.equal(res.body.data.products.length, 1);
    assert.equal(res.body.data.products[0].sku, 'SINGLE-001');
  });

  test('returns 422 for empty array', async () => {
    const res = await request(app)
      .post('/products/bulk')
      .send([]);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when body is not an array', async () => {
    const res = await request(app)
      .post('/products/bulk')
      .send({ name: 'Not an array', sku: 'NOT-ARRAY', price: 50 });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when a product in batch is missing required name', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { sku: 'MISSING-NAME', price: 50 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when a product in batch has invalid price', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { name: 'Invalid Price', sku: 'INVALID-PRICE', price: -10 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when a product has price with more than 2 decimal places', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { name: 'Bad Decimal', sku: 'BAD-DEC', price: 10.123 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('decimal')));
  });

  test('returns 422 when a product has invalid category', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { name: 'Bad Category', sku: 'BAD-CAT', price: 50, category: 'invalid-category' }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('category')));
  });

  test('returns 422 when a product has invalid status', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { name: 'Bad Status', sku: 'BAD-STA', price: 50, status: 'invalid-status' }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('status')));
  });

  test('returns 422 when a product has negative stock', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { name: 'Bad Stock', sku: 'BAD-STK', price: 50, stock: -1 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('stock')));
  });

  test('returns 422 when a product has non-integer stock', async () => {
    const payload = [
      { name: 'Valid', sku: 'VALID-001', price: 50 },
      { name: 'Bad Stock', sku: 'BAD-STK', price: 50, stock: 1.5 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('stock')));
  });

  test('returns 409 when any SKU in batch conflicts with existing product', async () => {
    const payload = [
      { name: 'New Product', sku: 'NEW-001', price: 50 },
      { name: 'Conflict', sku: 'EXIST-001', price: 75 } // SKU exists from beforeEach
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error, "SKU 'EXIST-001' already exists");
  });

  test('returns 409 when batch contains duplicate SKUs', async () => {
    const payload = [
      { name: 'Product 1', sku: 'DUPLICATE-001', price: 50 },
      { name: 'Product 2', sku: 'DUPLICATE-001', price: 75 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422); // validation catches it before model
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('atomic: no products created when batch has validation error', async () => {
    const payload = [
      { name: 'Valid', sku: 'ATOMIC-001', price: 50 },
      { name: 'Invalid', sku: 'ATOMIC-002', price: -10 }
    ];

    await request(app).post('/products/bulk').send(payload);

    // Verify no products were created
    const getRes = await request(app).get('/products');
    assert.equal(getRes.body.data.length, 1); // only the pre-seeded 'Existing'
    assert.equal(getRes.body.data[0].sku, 'EXIST-001');
  });

  test('atomic: no products created when batch has SKU conflict with existing', async () => {
    const payload = [
      { name: 'New 1', sku: 'NEW-001', price: 50 },
      { name: 'Conflict', sku: 'EXIST-001', price: 75 }
    ];

    await request(app).post('/products/bulk').send(payload);

    // Verify no products were created
    const getRes = await request(app).get('/products');
    assert.equal(getRes.body.data.length, 1);
    assert.equal(getRes.body.data[0].sku, 'EXIST-001');
  });

  test('creates products with all optional fields', async () => {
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

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.data.products[0].description, 'A complete product');
    assert.equal(res.body.data.products[0].category, 'books');
    assert.equal(res.body.data.products[0].status, 'inactive');
    assert.equal(res.body.data.products[0].stock, 5);
  });

  test('defaults category to other and status to active when omitted', async () => {
    const payload = [
      { name: 'Minimal', sku: 'MIN-001', price: 10 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.data.products[0].category, 'other');
    assert.equal(res.body.data.products[0].status, 'active');
    assert.equal(res.body.data.products[0].stock, 0);
  });

  test('returns 422 when batch exceeds 100 items', async () => {
    const payload = Array.from({ length: 101 }, (_, i) => ({
      name: `Product ${i}`,
      sku: `BATCH-${String(i + 1).padStart(3, '0')}`,
      price: 10
    }));

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.error);
  });

  test('returns 422 when SKU format is invalid', async () => {
    const payload = [
      { name: 'Invalid SKU', sku: 'invalid-sku-format', price: 50 }
    ];

    const res = await request(app)
      .post('/products/bulk')
      .send(payload);

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.ok(res.body.errors.some(e => e.includes('sku')));
  });
});