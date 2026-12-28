import type { Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import {
  PrintFormatError,
  PrintFormatService,
  type OrganizationPrintFormats,
} from '../services/printFormatService.js';
import { isPrintDocumentKey, type PrintDocumentKey } from '../services/printFormatSettings.js';

/** Administrators choose the organization; everyone else gets their own. */
function organizationFor(req: CustomRequest): string {
  if (req.userRole === 'administrator') return String(req.query.organization_id ?? '');
  return (req.userRole === 'organization' ? req.userId : req.organizationId) ?? '';
}

function documentKeyOf(req: CustomRequest): PrintDocumentKey {
  const key = req.params.documentKey;
  if (!isPrintDocumentKey(key)) throw new PrintFormatError('Unknown document', 400);
  return key;
}

async function respond(res: Response, load: () => Promise<OrganizationPrintFormats>): Promise<void> {
  try {
    res.json({ success: true, data: await load() });
  } catch (error) {
    if (!(error instanceof PrintFormatError)) console.error('[printFormats]', error);
    res.status(error instanceof PrintFormatError ? error.status : 500).json({
      success: false,
      error: error instanceof PrintFormatError ? error.message : 'Could not load the print format',
    });
  }
}

function requireOrganization(req: CustomRequest): string {
  const id = organizationFor(req);
  if (!id) throw new PrintFormatError('Choose an organization', 400);
  return id;
}

export class PrintFormatController {
  static get = (req: CustomRequest, res: Response) =>
    respond(res, async () => {
      const id = organizationFor(req);
      return id ? PrintFormatService.get(id) : { organization: null, formats: {}, ready: true };
    });

  static save = (req: CustomRequest, res: Response) =>
    respond(res, async () =>
      PrintFormatService.save(
        requireOrganization(req),
        documentKeyOf(req),
        req.body?.settings,
        req.userId ?? ''
      )
    );

  static reset = (req: CustomRequest, res: Response) =>
    respond(res, async () => PrintFormatService.reset(requireOrganization(req), documentKeyOf(req)));
}
