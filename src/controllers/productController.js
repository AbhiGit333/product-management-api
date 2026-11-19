import {
  findAll,
  findById,
  findBySku,
  create,
  update,
  deleteById,
  restore
} from '../models/product.js';

function successResponse(data, message = null) {
  const response = { success: true, data };
  if (message) response.message = message;
  return response;
}

function errorResponse(error) {
  return { success: false, error: error.message };
}

async function getProductsHandler(req, res) {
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

async function getProductByIdHandler(req, res) {
  const product = findById(req.params.id);
  if (!product) {
    return res.status(404).json(errorResponse(new Error('Product not found')));
  }
  res.json(successResponse(product));
}

async function createProductHandler(req, res) {
  const product = create(req.body);
  res.status(201).json(successResponse(product, 'Product created successfully'));
}

async function updateProductHandler(req, res) {
  const product = update(req.params.id, req.body);
  res.json(successResponse(product, 'Product updated successfully'));
}

async function deleteProductHandler(req, res) {
  deleteById(req.params.id);
  res.json(successResponse(null, 'Product archived successfully'));
}

async function restoreProductHandler(req, res) {
  const product = restore(req.params.id);
  res.json(successResponse(product, 'Product restored successfully'));
}

import { catchAsync } from '../middleware/catchAsync.js';

export const getProducts = catchAsync(getProductsHandler);
export const getProductById = catchAsync(getProductByIdHandler);
export const createProduct = catchAsync(createProductHandler);
export const updateProduct = catchAsync(updateProductHandler);
export const deleteProduct = catchAsync(deleteProductHandler);
export const restoreProduct = catchAsync(restoreProductHandler);