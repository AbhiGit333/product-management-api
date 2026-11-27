# Research Notes: Code Patterns in Product Management API

## 1. Model Method Structure (src/models/product.js)

- **Function declarations** use the `function` keyword (not arrow functions)
- **JSDoc comments** on every exported function with `@param`, `@returns`, `@throws`
- **Error handling**: Throw `Error` instances with custom `statusCode` property (400, 404, 409)
- **Validation**: Internal `validateProduct(data, isUpdate)` helper reused by create/update/bulkCreate
- **Indexes**: Four Map-based indexes maintained for O(1) lookups:
  - `productsById` (primary)
  - `productsBySku` (secondary, preserves SKU uniqueness across archived products)
  - `productsByCategory` (category → Set of IDs)
  - `productsByStatus` (status → Set of IDs)
- **Module initialization**: `initIndexes()` called at module load to populate category/status Maps
- **Soft-delete pattern**: `archivedAt` timestamp; `isActive(product)` helper checks `archivedAt === null`
- **Exports**: Named exports at bottom of file (`export { findAll, findById, create, ... }`)

## 2. Validator Export/Import (src/validators/productValidator.js → src/routes/products.js)

- **Validators are arrays** of express-validator chains ending with `handleValidationErrors` middleware
- **Named exports**: `validateCreate`, `validateUpdate`, `validateFilters`, `validateBulkCreate`
- **Constants at module level**: `VALID_CATEGORIES`, `VALID_STATUSES` (duplicated from model)
- **handleValidationErrors**: Collects `validationResult(req)`, throws Error with `statusCode: 422` and `errors` array
- **Import in routes**: `import { validateCreate, validateUpdate, validateFilters, validateBulkCreate } from '../validators/productValidator.js'`

## 3. Controller → Model Calls (src/controllers/productController.js)

- **Named imports** from model: `import { findAll, findById, create, ... } from '../models/product.js'`
- **Helper functions**: `successResponse(data, message?)`, `errorResponse(error)` for envelope consistency
- **Handler pattern**: Async functions taking `(req, res, next)` — wrapped with `catchAsync` at export
- **Model calls**: Direct calls like `findAll(filters)`, `create(req.body)`, `update(id, updateData)`
- **Protected field stripping**: `const { id, sku, ...updateData } = req.body` before passing to model
- **Error propagation**: Model throws Error with statusCode; catchAsync forwards to errorHandler
- **Response codes**: `res.status(201).json(...)` for create, `res.status(204).send()` for delete

## 4. Route Imports (src/routes/products.js)

- **Router creation**: `const router = Router()` from express
- **Controller imports**: Named imports from `../controllers/productController.js`
- **Validator imports**: Named imports from `../validators/productValidator.js`
- **Route chaining**: Validators applied as middleware before controller:
  - `router.get('/', validateFilters, getProducts)`
  - `router.post('/', validateCreate, createProduct)`
  - `router.patch('/:id', validateUpdate, updateProduct)`
  - `router.post('/bulk', validateBulkCreate, bulkCreateProducts)`
- **No validator** on DELETE routes (deleteProduct, restoreProduct)
- **Default export**: `export default router`