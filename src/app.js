import express from 'express';
import productRoutes from './routes/products.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(express.json());

  app.use('/products', productRoutes);
  // app.use('/mcp', createMcpRouter()); // Disabled: MCP SDK requires Node 18+

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}