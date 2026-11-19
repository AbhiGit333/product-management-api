import { v4 as uuidv4 } from 'uuid';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

const products = new Map();

function validateProduct(data, isUpdate = false) {
  const errors = [];

  if (!isUpdate) {
    if (!data.name || typeof data.name !== 'string' || data.name.trim() === '') {
      errors.push('name is required and must be a non-empty string');
    }
    if (!data.sku || typeof data.sku !== 'string' || data.sku.trim() === '') {
      errors.push('sku is required and must be a non-empty string');
    }
  } else {
    if (data.name !== undefined && (typeof data.name !== 'string' || data.name.trim() === '')) {
      errors.push('name must be a non-empty string');
    }
    if (data.sku !== undefined && (typeof data.sku !== 'string' || data.sku.trim() === '')) {
      errors.push('sku must be a non-empty string');
    }
  }

  if (data.description !== undefined && data.description !== null && typeof data.description !== 'string') {
    errors.push('description must be a string');
  }

  if (data.category !== undefined) {
    if (!VALID_CATEGORIES.includes(data.category)) {
      errors.push(`category must be one of: ${VALID_CATEGORIES.join(', ')}`);
    }
  }

  if (data.price !== undefined) {
    if (typeof data.price !== 'number' || data.price <= 0 || !Number.isFinite(data.price)) {
      errors.push('price must be a positive number');
    } else if (Math.round(data.price * 100) !== data.price * 100) {
      errors.push('price must have at most 2 decimal places');
    }
  }

  if (data.stock !== undefined) {
    if (!Number.isInteger(data.stock) || data.stock < 0) {
      errors.push('stock must be a non-negative integer');
    }
  }

  if (data.status !== undefined) {
    if (!VALID_STATUSES.includes(data.status)) {
      errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
    }
  }

  return errors;
}

function findAll(filters = {}) {
  let result = Array.from(products.values()).filter(p => p.archivedAt === null);

  if (filters.category) {
    result = result.filter(p => p.category === filters.category);
  }
  if (filters.status) {
    result = result.filter(p => p.status === filters.status);
  }
  if (filters.minPrice !== undefined) {
    result = result.filter(p => p.price >= filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    result = result.filter(p => p.price <= filters.maxPrice);
  }
  if (filters.inStock !== undefined) {
    const inStock = filters.inStock === 'true' || filters.inStock === true;
    result = result.filter(p => inStock ? p.stock > 0 : p.stock === 0);
  }
  if (filters.search) {
    const searchLower = filters.search.toLowerCase();
    result = result.filter(p =>
      p.name.toLowerCase().includes(searchLower) ||
      p.sku.toLowerCase().includes(searchLower) ||
      (p.description && p.description.toLowerCase().includes(searchLower))
    );
  }

  return result;
}

function findById(id) {
  const product = products.get(id);
  if (!product || product.archivedAt !== null) {
    return null;
  }
  return product;
}

function findBySku(sku) {
  for (const product of products.values()) {
    if (product.sku === sku && product.archivedAt === null) {
      return product;
    }
  }
  return null;
}

function create(data) {
  const errors = validateProduct(data, false);
  if (errors.length > 0) {
    const error = new Error('Validation failed');
    error.statusCode = 400;
    error.errors = errors;
    throw error;
  }

  if (findBySku(data.sku)) {
    const error = new Error('SKU already exists');
    error.statusCode = 409;
    throw error;
  }

  const now = new Date();
  const product = {
    id: uuidv4(),
    name: data.name.trim(),
    sku: data.sku.trim(),
    description: data.description ? data.description.trim() : '',
    category: data.category || 'other',
    price: Number(data.price.toFixed(2)),
    stock: data.stock || 0,
    status: data.status || 'active',
    createdAt: now,
    archivedAt: null
  };

  products.set(product.id, product);
  return product;
}

function update(id, patch) {
  const product = findById(id);
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }

  const errors = validateProduct(patch, true);
  if (errors.length > 0) {
    const error = new Error('Validation failed');
    error.statusCode = 400;
    error.errors = errors;
    throw error;
  }

  if (patch.sku && patch.sku !== product.sku) {
    const existing = findBySku(patch.sku);
    if (existing && existing.id !== id) {
      const error = new Error('SKU already exists');
      error.statusCode = 409;
      throw error;
    }
  }

  const updated = { ...product };
  if (patch.name !== undefined) updated.name = patch.name.trim();
  if (patch.sku !== undefined) updated.sku = patch.sku.trim();
  if (patch.description !== undefined) updated.description = patch.description ? patch.description.trim() : '';
  if (patch.category !== undefined) updated.category = patch.category;
  if (patch.price !== undefined) updated.price = Number(patch.price.toFixed(2));
  if (patch.stock !== undefined) updated.stock = patch.stock;
  if (patch.status !== undefined) updated.status = patch.status;

  products.set(id, updated);
  return updated;
}

function deleteById(id) {
  const product = findById(id);
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }
  product.archivedAt = new Date();
  products.set(id, product);
  return true;
}

function restore(id) {
  const product = products.get(id);
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }
  if (product.archivedAt === null) {
    const error = new Error('Product is not archived');
    error.statusCode = 400;
    throw error;
  }
  product.archivedAt = null;
  products.set(id, product);
  return product;
}

function clearAll() {
  products.clear();
}

export {
  findAll,
  findById,
  findBySku,
  create,
  update,
  deleteById,
  restore,
  clearAll,
  VALID_CATEGORIES,
  VALID_STATUSES
};