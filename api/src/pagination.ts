import { Request, Response } from 'express';

export interface ParsedPagination {
  page: number;
  pageSize: number;
  offset: number;
}

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

/**
 * Parses `page`/`pageSize` query params per the locked PageParam/
 * PageSizeParam definitions in docs/contracts/openapi.yaml:
 *   page:     integer, minimum 1, default 1
 *   pageSize: integer, minimum 1, maximum 200, default 50
 * Returns null (and writes a 400 ErrorResponse) if the supplied values
 * are present but invalid.
 */
export function parsePagination(req: Request, res: Response): ParsedPagination | null {
  const rawPage = req.query.page;
  const rawPageSize = req.query.pageSize;

  let page = DEFAULT_PAGE;
  if (rawPage !== undefined) {
    const parsed = Number(rawPage);
    if (!Number.isInteger(parsed) || parsed < 1) {
      res.status(400).json({ error: 'page must be an integer >= 1' });
      return null;
    }
    page = parsed;
  }

  let pageSize = DEFAULT_PAGE_SIZE;
  if (rawPageSize !== undefined) {
    const parsed = Number(rawPageSize);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_PAGE_SIZE) {
      res.status(400).json({ error: `pageSize must be an integer between 1 and ${MAX_PAGE_SIZE}` });
      return null;
    }
    pageSize = parsed;
  }

  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function buildPaginationEnvelope(page: number, pageSize: number, totalItems: number) {
  return {
    page,
    pageSize,
    totalItems,
    totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
  };
}
