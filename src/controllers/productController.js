import {
  findAll,
  findById,
  findBySku,
  create,
  bulkCreate,
  update,
  deleteById,
  deleteByStatus,
  restore
} from '../models/product.js';

/**
 * Builds a successful response envelope.
 * @param {*} data - Response payload.
 * @param {string} [message] - Optional success message.
 * @returns {{success: true, data: *, message?: string}} Standard success envelope.
 */
function successResponse(data, message = null) {
  const response = { success: true, data };
  if (message) response.message = message;
  return response;
}

/**
 * Builds an error response envelope.
 * @param {Error} error - Error instance.
 * @returns {{success: false, error: string}} Standard error envelope.
 */
function errorResponse(error) {
  return { success: false, error: error.message };
}

/**
 * GET /products - List products with optional filters.
 * Query params: category, status, minPrice, maxPrice, inStock, search.
 * @param {import("express").Request} req - Express request with query filters.
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 200 and array of products.
 * @throws {Error} Passed to error handler (400/422 for invalid filters, 500 for server errors).
 */
async function getProductsHandler(req, res, next) {
  const filters = {
    category: req.query.category,
    status: req.query.status,
    minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
    maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
    inStock: req.query.inStock,
    search: req.query.search
  };

  Object.keys(filters).forEach(key => filters[key] === undefined && delete filters[key]);

  const products = findAll(filters);
  res.json(successResponse(products));
}

/**
 * GET /products/:id - Get a single product by ID.
 * @param {import("express").Request} req - Express request with params.id (UUID).
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 200 and product, or 404 if not found/archived.
 * @throws {Error} Passed to error handler (404 for unknown/archived ID, 500 for server errors).
 */
async function getProductByIdHandler(req, res, next) {
  const product = findById(req.params.id);
  if (!product) {
    return res.status(404).json(errorResponse(new Error('Product not found')));
  }
  res.json(successResponse(product));
}

/**
 * POST /products - Create a new product.
 * Body: { name, sku, description?, category?, price, stock?, status? }.
 * @param {import("express").Request} req - Express request with validated body.
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 201 and created product.
 * @throws {Error} Passed to error handler (422 for validation errors, 409 for duplicate SKU, 500 for server errors).
 */
async function createProductHandler(req, res, next) {
  const product = create(req.body);
  res.status(201).json(successResponse(product, 'Product created successfully'));
}

/**
 * PATCH /products/:id - Partially update a product.
 * Strips protected fields (id, sku) from request body before updating.
 * Body: { name?, sku?, description?, category?, price?, stock?, status? }.
 * @param {import("express").Request} req - Express request with params.id and body.
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 200 and updated product.
 * @throws {Error} Passed to error handler (404 if unknown/archived, 422 for validation, 409 for duplicate SKU, 500 for server errors).
 */
async function updateProductHandler(req, res, next) {
  // Strip protected fields that should not be updatable
  const { id, sku, ...updateData } = req.body;
  const product = update(req.params.id, updateData);
  res.json(successResponse(product, 'Product updated successfully'));
}

/**
 * DELETE /products/:id - Soft-archive a product.
 * Sets archivedAt timestamp; product excluded from listings but retained in storage.
 * @param {import("express").Request} req - Express request with params.id (UUID).
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 204 No Content.
 * @throws {Error} Passed to error handler (404 if unknown/already archived, 500 for server errors).
 */
async function deleteProductHandler(req, res, next) {
  deleteById(req.params.id);
  res.status(204).send();
}

/**
 * DELETE /products/:id/restore - Restore a soft-archived product.
 * Clears archivedAt; product reappears in listings.
 * @param {import("express").Request} req - Express request with params.id (UUID).
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 200 and restored product.
 * @throws {Error} Passed to error handler (404 if unknown, 400 if not archived, 500 for server errors).
 */
async function restoreProductHandler(req, res, next) {
  const product = restore(req.params.id);
  res.json(successResponse(product, 'Product restored successfully'));
}

/**
 * POST /products/bulk - Create multiple products atomically.
 * Body: Array of product objects [{ name, sku, description?, category?, price, stock?, status? }, ...].
 * All products are validated first; if any invalid, entire batch is rejected (no products created).
 * @param {import("express").Request} req - Express request with validated array body.
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 201 and { created: N, products: [...] }.
 * @throws {Error} Passed to error handler (400 for empty/invalid batch, 409 for duplicate SKU, 422 for validation, 500 for server errors).
 */
async function bulkCreateProductsHandler(req, res, next) {
  const products = bulkCreate(req.body);
  res.status(201).json(successResponse({ created: products.length, products }));
}

/**
 * DELETE /products - Soft-archive all products matching a status filter.
 * Query param: status (required) - must be one of: active, inactive, discontinued.
 * Only non-archived products are affected.
 * @param {import("express").Request} req - Express request with query.status.
 * @param {import("express").Response} res - Express response.
 * @param {import("express").NextFunction} next - Next middleware (for catchAsync).
 * @returns {Promise<void>} Responds with 200 and { archived: N }.
 * @throws {Error} Passed to error handler (400 for missing/invalid status, 422 for validation, 500 for server errors).
 */
async function deleteProductsByStatusHandler(req, res, next) {
  const archived = deleteByStatus(req.query.status);
  res.json(successResponse({ archived }, `${archived} product(s) archived successfully`));
}

import { catchAsync } from '../middleware/catchAsync.js';

export const getProducts = catchAsync(getProductsHandler);
export const getProductById = catchAsync(getProductByIdHandler);
export const createProduct = catchAsync(createProductHandler);
export const bulkCreateProducts = catchAsync(bulkCreateProductsHandler);
export const updateProduct = catchAsync(updateProductHandler);
export const deleteProduct = catchAsync(deleteProductHandler);
export const deleteProductsByStatus = catchAsync(deleteProductsByStatusHandler);
export const restoreProduct = catchAsync(restoreProductHandler);