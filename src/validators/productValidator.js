import { body, query, param, validationResult } from 'express-validator';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

function validateBulkProduct(index, value) {
  const errors = [];
  if (!value || typeof value !== 'object') {
    errors.push(`Product at index ${index}: must be an object`);
    return errors;
  }
  if (!value.name || typeof value.name !== 'string' || value.name.trim() === '') {
    errors.push(`Product at index ${index}: name is required and must be a non-empty string`);
  }
  if (!value.sku || typeof value.sku !== 'string' || value.sku.trim() === '') {
    errors.push(`Product at index ${index}: sku is required and must be a non-empty string`);
  }
  if (value.description !== undefined && value.description !== null && typeof value.description !== 'string') {
    errors.push(`Product at index ${index}: description must be a string`);
  }
  if (value.category !== undefined && !VALID_CATEGORIES.includes(value.category)) {
    errors.push(`Product at index ${index}: category must be one of: ${VALID_CATEGORIES.join(', ')}`);
  }
  if (!value.price || typeof value.price !== 'number' || value.price <= 0 || !Number.isFinite(value.price)) {
    errors.push(`Product at index ${index}: price is required and must be a positive number`);
  } else if (Math.abs(Math.round(value.price * 100) - value.price * 100) > 1e-9) {
    errors.push(`Product at index ${index}: price must have at most 2 decimal places`);
  }
  if (value.stock !== undefined && (!Number.isInteger(value.stock) || value.stock < 0)) {
    errors.push(`Product at index ${index}: stock must be a non-negative integer`);
  }
  if (value.status !== undefined && !VALID_STATUSES.includes(value.status)) {
    errors.push(`Product at index ${index}: status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  return errors;
}

function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const error = new Error('Validation failed');
    error.statusCode = 422;
    error.errors = errors.array().map(e => e.msg);
    return next(error);
  }
  next();
}

export const validateCreate = [
  body('name')
    .exists().withMessage('name is required')
    .isString().withMessage('name must be a string')
    .trim()
    .notEmpty().withMessage('name cannot be empty'),
  body('sku')
    .exists().withMessage('sku is required')
    .isString().withMessage('sku must be a string')
    .trim()
    .notEmpty().withMessage('sku cannot be empty'),
  body('description')
    .optional()
    .isString().withMessage('description must be a string'),
  body('category')
    .optional()
    .isIn(VALID_CATEGORIES).withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),
  body('price')
    .exists().withMessage('price is required')
    .isFloat({ gt: 0 }).withMessage('price must be a positive number')
    .custom(value => {
      if (Math.round(value * 100) !== value * 100) {
        throw new Error('price must have at most 2 decimal places');
      }
      return true;
    }),
  body('stock')
    .optional()
    .isInt({ min: 0 }).withMessage('stock must be a non-negative integer'),
  body('status')
    .optional()
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  handleValidationErrors
];

export const validateUpdate = [
  param('id').isUUID().withMessage('id must be a valid UUID'),
  body().custom((value, { req }) => {
    const allowedFields = ['name', 'sku', 'description', 'category', 'price', 'stock', 'status'];
    const providedFields = Object.keys(req.body).filter(key => allowedFields.includes(key));
    if (providedFields.length === 0) {
      throw new Error('At least one field must be provided for update');
    }
    return true;
  }),
  body('name')
    .optional()
    .isString().withMessage('name must be a string')
    .trim()
    .notEmpty().withMessage('name cannot be empty'),
  body('sku')
    .optional()
    .isString().withMessage('sku must be a string')
    .trim()
    .notEmpty().withMessage('sku cannot be empty'),
  body('description')
    .optional()
    .isString().withMessage('description must be a string'),
  body('category')
    .optional()
    .isIn(VALID_CATEGORIES).withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),
  body('price')
    .optional()
    .isFloat({ gt: 0 }).withMessage('price must be a positive number')
    .custom(value => {
      if (Math.round(value * 100) !== value * 100) {
        throw new Error('price must have at most 2 decimal places');
      }
      return true;
    }),
  body('stock')
    .optional()
    .isInt({ min: 0 }).withMessage('stock must be a non-negative integer'),
  body('status')
    .optional()
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  handleValidationErrors
];

export const validateFilters = [
  query('category')
    .optional()
    .isIn(VALID_CATEGORIES).withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),
  query('status')
    .optional()
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  query('minPrice')
    .optional()
    .isFloat({ min: 0 }).withMessage('minPrice must be a non-negative number'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 }).withMessage('maxPrice must be a non-negative number'),
  query('inStock')
    .optional()
    .isBoolean().withMessage('inStock must be a boolean'),
  query('search')
    .optional()
    .isString().withMessage('search must be a string'),
  handleValidationErrors
];

export const validateBulkCreate = [
  body()
    .custom((value) => {
      if (!Array.isArray(value) || value.length === 0) {
        throw new Error('Request body must be a non-empty array');
      }
      if (value.length > 100) {
        throw new Error('Batch size cannot exceed 100 products');
      }
      const allErrors = [];
      // SKU format regex: uppercase letters, numbers, hyphens, 3-20 chars
      const skuRegex = /^[A-Z0-9-]{3,20}$/;
      for (let i = 0; i < value.length; i++) {
        const errors = validateBulkProduct(i, value[i]);
        allErrors.push(...errors);
        // Check SKU format
        const data = value[i];
        if (data && data.sku && typeof data.sku === 'string') {
          const sku = data.sku.trim();
          if (!skuRegex.test(sku)) {
            allErrors.push(`Product at index ${i}: sku must match format /^[A-Z0-9-]{3,20}$/`);
          }
        }
      }
      // Check for duplicate SKUs within the batch
      const skusInBatch = new Set();
      for (let i = 0; i < value.length; i++) {
        const data = value[i];
        if (data && data.sku && typeof data.sku === 'string') {
          const sku = data.sku.trim();
          if (skusInBatch.has(sku)) {
            allErrors.push(`Product at index ${i}: duplicate SKU '${sku}' in batch`);
          } else {
            skusInBatch.add(sku);
          }
        }
      }
      if (allErrors.length > 0) {
        throw new Error(allErrors.join('; '));
      }
      return true;
    }),
  handleValidationErrors
];

export const validateDeleteByStatus = [
  query('status')
    .exists().withMessage('status query parameter is required')
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  handleValidationErrors
];