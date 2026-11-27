import { Router } from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  bulkCreateProducts,
  updateProduct,
  deleteProduct,
  deleteProductsByStatus,
  restoreProduct
} from '../controllers/productController.js';
import { validateCreate, validateUpdate, validateFilters, validateBulkCreate, validateDeleteByStatus } from '../validators/productValidator.js';

const router = Router();

router.get('/', validateFilters, getProducts);
router.get('/:id', getProductById);
router.post('/', validateCreate, createProduct);
router.post('/bulk', validateBulkCreate, bulkCreateProducts);
router.patch('/:id', validateUpdate, updateProduct);
router.delete('/', validateDeleteByStatus, deleteProductsByStatus);
router.delete('/:id', deleteProduct);
router.delete('/:id/restore', restoreProduct);

export default router;