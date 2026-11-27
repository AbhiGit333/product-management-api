import { create, clearAll } from './src/models/product.js';
clearAll();
try {
  const p = create({ name: 'Bread', sku: 'BRD-001', category: 'food', price: 2.99, stock: 100 });
  console.log('Success:', p.name, p.category, p.price);
} catch (err) {
  console.log('Error:', err.message);
  console.log('Errors:', err.errors);
}