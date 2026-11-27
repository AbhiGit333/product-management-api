# Product Management API

A RESTful API for managing products with full CRUD operations, soft-archive/restore, and powerful query filtering. Built with Express.js (ES Modules), in-memory storage with dual Map indexes for O(1) lookups, and comprehensive test coverage.

## Prerequisites

- **Node.js** v12 or higher (tested on v12.22.9, v18+, v20+)
- **npm** v6 or higher

## Installation

```bash
git clone <repository-url>
cd product-management-api
npm install
```

## Running the Server

```bash
# Development (auto-reload on changes)
npm run dev

# Production
npm start
```

Server starts on **http://localhost:3000** by default (configurable via `PORT` env var).

## Running Tests

```bash
# Run all tests (137 tests: 74 model unit + 58 API integration + 5 middleware)
npm test

# Run tests with coverage report
npm run test:coverage
```

Current coverage: **97.3%** statements, **92.5%** branches, **100%** functions.

## API Endpoints

| Method | Path | Description | Success | Errors | Example curl |
|--------|------|-------------|---------|--------|--------------|
| GET | `/products` | List all products with optional filters | 200 | 400, 422, 500 | `curl "http://localhost:3000/products"` |
| GET | `/products/:id` | Get a single product by UUID | 200 | 404, 500 | `curl "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000"` |
| POST | `/products` | Create a new product | 201 | 400, 409, 422, 500 | `curl -X POST http://localhost:3000/products -H "Content-Type: application/json" -d '{"name":"Laptop","sku":"LAP-001","category":"electronics","price":999.99,"stock":10}'` |
| POST | `/products/bulk` | Create multiple products atomically | 201 | 400, 409, 422, 500 | `curl -X POST http://localhost:3000/products/bulk -H "Content-Type: application/json" -d '[{"name":"Laptop","sku":"LAP-001","price":999.99},{"name":"Mouse","sku":"MOU-001","price":29.99}]'` |
| PATCH | `/products/:id` | Partially update a product | 200 | 400, 404, 409, 422, 500 | `curl -X PATCH http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000 -H "Content-Type: application/json" -d '{"price":899.99,"stock":8}'` |
| DELETE | `/products/:id` | Soft-archive a product (sets `archivedAt`) | 204 | 404, 500 | `curl -X DELETE http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000` |
| DELETE | `/products/:id/restore` | Restore a soft-archived product | 200 | 400, 404, 500 | `curl -X DELETE http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000/restore` |

**Error codes:** `400` = Bad Request, `404` = Not Found, `409` = Conflict (duplicate SKU), `422` = Validation Failed, `500` = Server Error

## Query Parameters for GET /products

| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `category` | string | Filter by category (exact match). One of: `electronics`, `clothing`, `food`, `books`, `other` | `?category=electronics` |
| `status` | string | Filter by status (exact match). One of: `active`, `inactive`, `discontinued` | `?status=active` |
| `minPrice` | number | Minimum price (inclusive, ≥ 0) | `?minPrice=100` |
| `maxPrice` | number | Maximum price (inclusive, ≥ 0) | `?maxPrice=500` |
| `inStock` | string \| boolean | `true`/`"true"` for stock > 0, `false`/`"false"` for stock === 0 | `?inStock=true` |
| `search` | string | Case-insensitive substring match on name, SKU, or description | `?search=laptop` |

**Combine multiple filters:** `?category=electronics&minPrice=100&maxPrice=500&inStock=true`

All filters are combined with AND logic. Only non-archived products are returned.

## Product Schema

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `id` | string (UUID v4) | Auto-generated | — | Unique identifier |
| `name` | string | **Yes** (create) | 1–255 chars | Product name (non-empty) |
| `sku` | string | **Yes** (create) | 1–64 chars, pattern `^[A-Z0-9-]+$`, unique | Stock Keeping Unit |
| `description` | string | No | 0–2000 chars | Product description (default: `""`) |
| `category` | string | No | Enum: `electronics`, `clothing`, `food`, `books`, `other` | Category (default: `"other"`) |
| `price` | number | **Yes** (create) | > 0, max 2 decimals | Price in currency units |
| `stock` | integer | No | ≥ 0 | Stock quantity (default: `0`) |
| `status` | string | No | Enum: `active`, `inactive`, `discontinued` | Status (default: `"active"`) |
| `createdAt` | string (ISO 8601) | Auto-generated | — | Creation timestamp |
| `archivedAt` | string (ISO 8601) or null | Auto-managed | — | Soft-archive timestamp (null = active) |

**SKU uniqueness:** Enforced across all products (including soft-archived). Restoring a product preserves its SKU.

**Response envelope (all endpoints):**
```json
{
  "success": true,
  "data": { ... } | [ ... ],
  "message": "optional success message"
}
```

**Example success response (GET /products/:id):**
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Laptop",
    "sku": "LAP-001",
    "description": "High-performance laptop",
    "category": "electronics",
    "price": 999.99,
    "stock": 10,
    "status": "active",
    "createdAt": "2026-01-15T10:30:00.000Z",
    "archivedAt": null
  }
}
```

**Example success response (GET /products):**
```json
{
  "success": true,
  "data": [
    { "id": "...", "name": "Laptop", "sku": "LAP-001", "price": 999.99, ... },
    { "id": "...", "name": "Mouse", "sku": "MOU-001", "price": 29.99, ... }
  ]
}
```

**Error envelope:**
```json
{
  "success": false,
  "error": "Human-readable error message",
  "details": ["validation error 1", "validation error 2"]  // optional
}
```

**Example error responses:**
```json
// 404 Not Found
{ "success": false, "error": "Product not found" }

// 409 Conflict (duplicate SKU)
{ "success": false, "error": "SKU already exists" }

// 422 Validation Failed
{ "success": false, "error": "Validation failed", "details": ["name is required", "price must be a positive number"] }
```

## Project Structure

```
product-management-api/
├── src/
│   ├── index.js              # Entry point, creates Express app, listens on PORT
│   ├── app.js                # Express app factory, middleware, routes
│   ├── mcp.js                # MCP HTTP endpoint (disabled: requires Node 18+)
│   ├── controllers/
│   │   └── productController.js  # Request handlers (wrapped with catchAsync)
│   ├── models/
│   │   └── product.js            # In-memory store, indexed Maps, all business logic
│   ├── routes/
│   │   └── products.js           # Router with validators per endpoint
│   ├── middleware/
│   │   ├── catchAsync.js         # Higher-order fn to catch async errors
│   │   └── errorHandler.js       # Global error handler + 404 handler
│   └── validators/
│       └── productValidator.js   # express-validator chains (create, update, filters, bulk)
├── tests/
│   ├── product.model.test.js        # 74 unit tests for model layer
│   ├── products.api.test.js         # 58 integration tests for all endpoints
│   └── middleware.errorHandler.test.js  # 5 error handler tests
├── docs/
│   └── openapi.yaml            # OpenAPI 3.1 specification
├── package.json
└── README.md
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | Environment mode (`development` \| `production`) |

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Write tests for new functionality
4. Ensure all tests pass (`npm test`) and coverage stays above 90%
5. Submit a pull request with a clear description

## License

MIT License - see [LICENSE](LICENSE) for details.