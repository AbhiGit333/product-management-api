import {
  findAll,
  findById,
  findBySku,
  create,
  update,
  deleteById
} from '../models/product.js';

function successResponse(data, message = null) {
  const response = { success: true, data };
  if (message) response.message = message;
  return response;
}

function errorResponse(error) {
  return { success: false, error: error.message };
}

export async function getProducts(req, res, next) {
  try {
    const filters = {
      category: req.query.category,
      status: req.query.status,
      minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      search: req.query.search
    };

    Object.keys(filters).forEach(key => filters[key] === undefined && delete filters[key]);

    const products = findAll(filters);
    res.json(successResponse(products));
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req, res, next) {
  try {
    const product = findById(req.params.id);
    if (!product) {
      return res.status(404).json(errorResponse(new Error('Product not found')));
    }
    res.json(successResponse(product));
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const product = create(req.body);
    res.status(201).json(successResponse(product, 'Product created successfully'));
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json(errorResponse(err));
    }
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const product = update(req.params.id, req.body);
    res.json(successResponse(product, 'Product updated successfully'));
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json(errorResponse(err));
    }
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    deleteById(req.params.id);
    res.json(successResponse(null, 'Product deleted successfully'));
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json(errorResponse(err));
    }
    next(err);
  }
}