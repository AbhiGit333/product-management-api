import { create, clearAll } from './src/models/product.js';

clearAll();

const products = [
  { name: 'Laptop', sku: 'LAP-001', category: 'electronics', price: 999.99, stock: 10 },
  { name: 'T-Shirt', sku: 'TSH-001', category: 'clothing', price: 19.99, stock: 50 },
  { name: 'Headphones', sku: 'HDP-001', category: 'electronics', price: 149.99, stock: 0 },
  { name: 'Bread', sku: 'BRD-001', category: 'food', price: 2.99, stock: 100 },
  { name: 'Smartphone', sku: 'SPH-001', category: 'electronics', price: 699.99, stock: 5 },
];

for (const p of products) {
  try {
    const created = create(p);
    console.log('Created:', created.name, created.sku, created.category, created.price);
  } catch (err) {
    console.log('FAILED:', p.name, p.sku, err.message, err.errors);
  }
}