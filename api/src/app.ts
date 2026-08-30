// Must be imported before any router that defines async handlers: it
// patches Express 4's route/param handling so a rejected promise inside an
// async handler is forwarded to the error middleware below instead of
// becoming an unhandled rejection. See express-async-errors README
// (node_modules/express-async-errors/README.md): "require or import this
// module in order to augment Express Router".
import 'express-async-errors';

import express, { NextFunction, Request, Response } from 'express';
import dealsRouter from './routes/deals';
import investorsRouter from './routes/investors';
import stocksRouter from './routes/stocks';
import homeRouter from './routes/home';

export function createApp() {
  const app = express();

  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api', dealsRouter);
  app.use('/api', investorsRouter);
  app.use('/api', stocksRouter);
  app.use('/api', homeRouter);

  // 404 fallback for anything under /api not matched above.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Centralized error handler. Any thrown/rejected error from a route
  // handler (sync or async, thanks to express-async-errors above) lands
  // here rather than leaking a stack trace or hanging the request.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
