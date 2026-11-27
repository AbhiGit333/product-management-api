import { v4 as uuidv4 } from 'uuid';

/**
 * Valid product categories allowed in the system.
 * @type {string[]}
 * @readonly
 */
const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];

/**
 * Valid product statuses allowed in the system.
 * @type {string[]}
 * @readonly
 */
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

// Primary index: id -> product (for O(1) findById)
const productsById = new Map();
// Secondary index: sku -> product (for O(1) findBySku)
const productsBySku = new Map();
// Category index: category -> Set of product IDs (for O(1) category filter)
const productsByCategory = new Map();
// Status index: status -> Set of product IDs (for O(1) status filter)
const productsByStatus = new Map();

/**
 * Initializes the category and status index Maps with empty Sets for all valid values.
 * Called once at module load to ensure all categories/statuses have entries.
 */
function initIndexes() {
  for (const category of VALID_CATEGORIES) {
    productsByCategory.set(category, new Set());
  }
  for (const status of VALID_STATUSES) {
    productsByStatus.set(status, new Set());
  }
}

// Initialize indexes on module load
initIndexes();

/**
 * Validates product data for create or update operations.
 * @param {Object} data - Product data to validate.
 * @param {boolean} [isUpdate=false] - Whether this is an update (partial data allowed).
 * @returns {string[]} Array of validation error messages (empty if valid).
 */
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

  if (!isUpdate) {
    if (!data.price || typeof data.price !== 'number' || data.price <= 0 || !Number.isFinite(data.price)) {
      errors.push('price is required and must be a positive number');
    } else if (Math.abs(Math.round(data.price * 100) - data.price * 100) > 1e-9) {
      errors.push('price must have at most 2 decimal places');
    }
  } else if (data.price !== undefined) {
    if (typeof data.price !== 'number' || data.price <= 0 || !Number.isFinite(data.price)) {
      errors.push('price must be a positive number');
    } else if (Math.abs(Math.round(data.price * 100) - data.price * 100) > 1e-9) {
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

/**
 * Checks if a product is active (not soft-archived).
 * @param {Object|null} product - Product object to check.
 * @returns {boolean} True if product exists and is not archived.
 */
function isActive(product) {
  return product && product.archivedAt === null;
}

/**
 * Retrieves all active products with optional filtering.
 * Filters are applied in order of selectivity for performance:
 * category/status (exact match) → price range → inStock → search (substring).
 * Soft-archived products (archivedAt !== null) are always excluded.
 * @param {Object} [filters={}] - Filter criteria.
 * @param {string} [filters.category] - Filter by category (exact match).
 * @param {string} [filters.status] - Filter by status (exact match).
 * @param {number} [filters.minPrice] - Minimum price (inclusive).
 * @param {number} [filters.maxPrice] - Maximum price (inclusive).
 * @param {boolean|string} [filters.inStock] - true/'true' for stock > 0, false/'false' for stock === 0.
 * @param {string} [filters.search] - Case-insensitive substring match on name, sku, or description.
 * @returns {Object[]} Array of active product objects matching all filters.
 */
function findAll(filters = {}) {
  // Early-exit: if no filters, return all active products directly
  if (Object.keys(filters).length === 0) {
    return Array.from(productsById.values()).filter(isActive);
  }

  // Use indexed lookup for category and/or status if provided
  let candidateIds;

  if (filters.category && filters.status) {
    // Both category and status provided - intersect the two index sets
    const categoryIds = productsByCategory.get(filters.category) || new Set();
    const statusIds = productsByStatus.get(filters.status) || new Set();
    // Use the smaller set as base for intersection
    candidateIds = categoryIds.size <= statusIds.size ? categoryIds : statusIds;
    candidateIds = new Set([...candidateIds].filter(id =>
      (categoryIds.has(id) && statusIds.has(id))
    ));
  } else if (filters.category) {
    // Only category provided - use category index
    candidateIds = productsByCategory.get(filters.category) || new Set();
  } else if (filters.status) {
    // Only status provided - use status index
    candidateIds = productsByStatus.get(filters.status) || new Set();
  } else {
    // No category/status filter - fall back to scanning all active products
    return applyRemainingFilters(Array.from(productsById.values()).filter(isActive), filters);
  }

  // Fetch products from IDs and apply remaining filters
  const candidates = [];
  for (const id of candidateIds) {
    const product = productsById.get(id);
    if (isActive(product)) {
      candidates.push(product);
    }
  }

  return applyRemainingFilters(candidates, filters);
}

/**
 * Applies remaining filters (price, inStock, search) to a candidate array.
 * @param {Object[]} candidates - Product objects to filter.
 * @param {Object} filters - Filter criteria (minPrice, maxPrice, inStock, search).
 * @returns {Object[]} Filtered products.
 */
function applyRemainingFilters(candidates, filters) {
  let result = candidates;

  // Price range filters
  if (filters.minPrice !== undefined) {
    result = result.filter(p => p.price >= filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    result = result.filter(p => p.price <= filters.maxPrice);
  }

  // inStock is boolean, moderately selective
  if (filters.inStock !== undefined) {
    const inStock = filters.inStock === 'true' || filters.inStock === true;
    result = result.filter(p => inStock ? p.stock > 0 : p.stock === 0);
  }

  // Search is least selective (string contains), apply last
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

/**
 * Finds an active product by its UUID.
 * Returns null for unknown IDs or soft-archived products.
 * @param {string} id - Product UUID.
 * @returns {Object|null} Product object if found and active, otherwise null.
 */
function findById(id) {
  const product = productsById.get(id);
  if (!isActive(product)) {
    return null;
  }
  return product;
}

/**
 * Finds an active product by its SKU.
 * Returns null for unknown SKUs or soft-archived products.
 * @param {string} sku - Product SKU (case-sensitive).
 * @returns {Object|null} Product object if found and active, otherwise null.
 */
function findBySku(sku) {
  const product = productsBySku.get(sku);
  if (!isActive(product)) {
    return null;
  }
  return product;
}

/**
 * Creates a new product with validation.
 * SKU must be unique across all products (including archived ones).
 * Price is normalized to 2 decimal places.
 * Default status is 'active', category defaults to 'other'.
 * @param {Object} data - Product data.
 * @param {string} data.name - Product name (required, non-empty).
 * @param {string} data.sku - Stock Keeping Unit (required, non-empty, unique).
 * @param {string} [data.description=''] - Product description.
 * @param {string} [data.category='other'] - Must be one of VALID_CATEGORIES.
 * @param {number} data.price - Positive number, max 2 decimal places.
 * @param {number} [data.stock=0] - Non-negative integer.
 * @param {string} [data.status='active'] - Must be one of VALID_STATUSES.
 * @returns {Object} Created product with generated UUID, timestamps, and archivedAt: null.
 * @throws {Error} Validation failed (statusCode: 400) - if required fields missing or invalid.
 * @throws {Error} SKU already exists (statusCode: 409) - if SKU conflicts with existing product.
 */
function create(data) {
  const errors = validateProduct(data, false);
  if (errors.length > 0) {
    const error = new Error('Validation failed');
    error.statusCode = 400;
    error.errors = errors;
    throw error;
  }

  const sku = data.sku.trim();
  if (productsBySku.has(sku)) {
    const error = new Error('SKU already exists');
    error.statusCode = 409;
    throw error;
  }

  const now = new Date();
  const product = {
    id: uuidv4(),
    name: data.name.trim(),
    sku,
    description: data.description ? data.description.trim() : '',
    category: data.category || 'other',
    price: Number(data.price.toFixed(2)),
    stock: data.stock || 0,
    status: data.status || 'active',
    createdAt: now,
    archivedAt: null
  };

  productsById.set(product.id, product);
  productsBySku.set(product.sku, product);
  // Add to category and status indexes
  productsByCategory.get(product.category).add(product.id);
  productsByStatus.get(product.status).add(product.id);
  return product;
}

/**
 * Updates an existing active product with partial data.
 * Does not allow modifying id or createdAt (ignored if provided).
 * SKU can be changed but must remain unique (updates secondary index).
 * Only provided fields are updated; others remain unchanged.
 * Soft-archived products cannot be updated (returns 404).
 * @param {string} id - Product UUID.
 * @param {Object} patch - Partial product data to update.
 * @param {string} [patch.name] - New name (non-empty string).
 * @param {string} [patch.sku] - New SKU (non-empty string, must be unique).
 * @param {string} [patch.description] - New description (string).
 * @param {string} [patch.category] - New category (from VALID_CATEGORIES).
 * @param {number} [patch.price] - New price (positive, max 2 decimals).
 * @param {number} [patch.stock] - New stock (non-negative integer).
 * @param {string} [patch.status] - New status (from VALID_STATUSES).
 * @returns {Object} Updated product object.
 * @throws {Error} Product not found (statusCode: 404) - if ID unknown or product archived.
 * @throws {Error} Validation failed (statusCode: 400) - if any provided field invalid.
 * @throws {Error} SKU already exists (statusCode: 409) - if new SKU conflicts.
 */
function update(id, patch) {
  const product = productsById.get(id);
  if (!isActive(product)) {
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

  // Handle SKU change: update secondary index
  if (patch.sku && patch.sku !== product.sku) {
    const newSku = patch.sku.trim();
    if (productsBySku.has(newSku)) {
      const error = new Error('SKU already exists');
      error.statusCode = 409;
      throw error;
    }
    productsBySku.delete(product.sku);
    productsBySku.set(newSku, product);
  }

  const updated = { ...product };
  const oldCategory = product.category;
  const oldStatus = product.status;

  if (patch.name !== undefined) updated.name = patch.name.trim();
  if (patch.sku !== undefined) updated.sku = patch.sku.trim();
  if (patch.description !== undefined) updated.description = patch.description ? patch.description.trim() : '';
  if (patch.category !== undefined) updated.category = patch.category;
  if (patch.price !== undefined) updated.price = Number(patch.price.toFixed(2));
  if (patch.stock !== undefined) updated.stock = patch.stock;
  if (patch.status !== undefined) updated.status = patch.status;

  // Update category index if changed
  if (patch.category !== undefined && patch.category !== oldCategory) {
    productsByCategory.get(oldCategory).delete(id);
    productsByCategory.get(patch.category).add(id);
  }
  // Update status index if changed
  if (patch.status !== undefined && patch.status !== oldStatus) {
    productsByStatus.get(oldStatus).delete(id);
    productsByStatus.get(patch.status).add(id);
  }

  productsById.set(id, updated);
  return updated;
}

/**
 * Soft-archives a product by setting archivedAt timestamp.
 * Product remains in storage but is excluded from findAll, findById, findBySku.
 * Does not remove from SKU index (preserves SKU uniqueness for restores).
 * @param {string} id - Product UUID.
 * @returns {boolean} True if archived successfully.
 * @throws {Error} Product not found (statusCode: 404) - if ID unknown or already archived.
 */
function deleteById(id) {
  const product = productsById.get(id);
  if (!isActive(product)) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }
  // Remove from category and status indexes (archived products excluded from findAll)
  productsByCategory.get(product.category).delete(id);
  productsByStatus.get(product.status).delete(id);
  product.archivedAt = new Date();
  productsById.set(id, product);
  return true;
}

/**
 * Restores a soft-archived product by clearing archivedAt.
 * Product reappears in findAll, findById, findBySku.
 * @param {string} id - Product UUID.
 * @returns {Object} Restored product with archivedAt: null.
 * @throws {Error} Product not found (statusCode: 404) - if ID unknown.
 * @throws {Error} Product is not archived (statusCode: 400) - if archivedAt already null.
 */
function restore(id) {
  const product = productsById.get(id);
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
  // Add back to category and status indexes
  productsByCategory.get(product.category).add(id);
  productsByStatus.get(product.status).add(id);
  productsById.set(id, product);
  return product;
}

/**
 * Clears all products from both indexes (test utility).
 * @returns {void}
 */
function clearAll() {
  productsById.clear();
  productsBySku.clear();
  // Clear category and status indexes by reinitializing
  productsByCategory.clear();
  productsByStatus.clear();
  initIndexes();
}

/**
 * Finds a product by ID including soft-archived ones.
 * Used by tests to inspect archived state.
 * @param {string} id - Product UUID.
 * @returns {Object|null} Product object if found (any state), otherwise null.
 */
function findByIdIncludingArchived(id) {
  return productsById.get(id) || null;
}

/**
 * Soft-archives all active products matching the given status.
 * Products are excluded from listings but retained in storage (SKU preserved).
 * @param {string} status - Product status to match (must be one of VALID_STATUSES).
 * @returns {number} Number of products archived.
 * @throws {Error} Invalid status (statusCode: 400) - if status not in VALID_STATUSES.
 */
function deleteByStatus(status) {
  if (!VALID_STATUSES.includes(status)) {
    const error = new Error(`Invalid status: must be one of ${VALID_STATUSES.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const statusIds = productsByStatus.get(status) || new Set();
  let archivedCount = 0;

  for (const id of statusIds) {
    const product = productsById.get(id);
    if (isActive(product)) {
      // Remove from category and status indexes
      productsByCategory.get(product.category).delete(id);
      productsByStatus.get(product.status).delete(id);
      product.archivedAt = new Date();
      productsById.set(id, product);
      archivedCount++;
    }
  }

  return archivedCount;
}

/**
 * Creates multiple products atomically (all-or-nothing).
 * Validates all products first, then creates them.
 * If any product is invalid or has a duplicate SKU (within batch or existing),
 * no products are created and an error is thrown.
 * Maximum batch size: 100 products.
 * @param {Object[]} productsArray - Array of product data objects.
 * @returns {Object[]} Array of created product objects.
 * @throws {Error} Validation failed (statusCode: 400) - if any product data invalid or batch exceeds 100.
 * @throws {Error} SKU already exists (statusCode: 409) - if any SKU conflicts with existing or within batch.
 * @throws {Error} Empty batch (statusCode: 400) - if productsArray is empty.
 */
function bulkCreate(productsArray) {
  if (!Array.isArray(productsArray) || productsArray.length === 0) {
    const error = new Error('Request body must be a non-empty array of products');
    error.statusCode = 400;
    throw error;
  }

  if (productsArray.length > 100) {
    const error = new Error('Batch size cannot exceed 100 products');
    error.statusCode = 400;
    throw error;
  }

  // SKU format regex: uppercase letters, numbers, hyphens, 3-20 chars
  const skuRegex = /^[A-Z0-9-]{3,20}$/;

  // Phase 1: Validate all products
  const allErrors = [];
  const skusInBatch = new Set();

  for (let i = 0; i < productsArray.length; i++) {
    const data = productsArray[i];
    const errors = validateProduct(data, false);
    if (errors.length > 0) {
      errors.forEach(e => allErrors.push(`Product at index ${i}: ${e}`));
    }
    // Check SKU format
    if (data.sku && typeof data.sku === 'string') {
      const sku = data.sku.trim();
      if (!skuRegex.test(sku)) {
        allErrors.push(`Product at index ${i}: sku must match format /^[A-Z0-9-]{3,20}$/`);
      }
      // Check for duplicate SKUs within the batch
      if (skusInBatch.has(sku)) {
        allErrors.push(`Product at index ${i}: duplicate SKU '${sku}' in batch`);
      } else {
        skusInBatch.add(sku);
      }
    }
  }

  if (allErrors.length > 0) {
    const error = new Error('Validation failed');
    error.statusCode = 400;
    error.errors = allErrors;
    throw error;
  }

  // Phase 2: Check SKU conflicts with existing products
  for (const data of productsArray) {
    const sku = data.sku.trim();
    if (productsBySku.has(sku)) {
      const error = new Error(`SKU '${sku}' already exists`);
      error.statusCode = 409;
      throw error;
    }
  }

  // Phase 3: Create all products (atomic - all succeed or none)
  const now = new Date();
  const createdProducts = [];

  for (const data of productsArray) {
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
    productsById.set(product.id, product);
    productsBySku.set(product.sku, product);
    // Add to category and status indexes
    productsByCategory.get(product.category).add(product.id);
    productsByStatus.get(product.status).add(product.id);
    createdProducts.push(product);
  }

  return createdProducts;
}

export {
  findAll,
  findById,
  findByIdIncludingArchived,
  findBySku,
  create,
  bulkCreate,
  update,
  deleteById,
  deleteByStatus,
  restore,
  clearAll,
  VALID_CATEGORIES,
  VALID_STATUSES
};