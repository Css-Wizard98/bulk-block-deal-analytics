import express, { Request, Response } from 'express';

const app = express();
const port = process.env.PORT ? Number(process.env.PORT) : 3000;

app.use(express.json());

// Health-check route. Endpoint implementations for the routes in
// docs/contracts/openapi.yaml (PRD §10) are built in Phase 1 (Agent 2),
// against this same locked contract + the schema in
// infra/db/migrations/0001_init.sql. Nothing beyond a health check is
// implemented here in Track B — this is scaffolding only.
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on port ${port}`);
});
