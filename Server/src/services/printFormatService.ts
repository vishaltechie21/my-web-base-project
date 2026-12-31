import { supabase } from '../config/database.js';
import { TtlCache } from '../utils/ttlCache.js';
import {
  cleanPrintSettings,
  type PrintDocumentKey,
  type PrintFormatSettings,
} from './printFormatSettings.js';

export interface PrintOrganization {
  id: string;
  name: string | null;
  address: string;
  logoUrl: string | null;
}

export interface OrganizationPrintFormats {
  organization: PrintOrganization | null;
  /** Only documents that have been changed. */
  formats: Partial<Record<PrintDocumentKey, PrintFormatSettings>>;
  /** False until the print_formats table exists. */
  ready: boolean;
}

export class PrintFormatError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const TABLE = 'print_formats';
const NOT_READY = 'Print formats are not set up yet. Run migrations_old/101_print_formats.sql in Supabase first.';

function isMissingTable(error: { code?: string }): boolean {
  return error.code === '42P01' || error.code === 'PGRST205';
}

export class PrintFormatService {
  private static cache = new TtlCache<OrganizationPrintFormats>(60 * 1000);

  static get(organizationId: string): Promise<OrganizationPrintFormats> {
    return this.cache.get(organizationId, () => this.load(organizationId), (value) => value.ready);
  }

  private static async load(organizationId: string): Promise<OrganizationPrintFormats> {
    const [organization, rows] = await Promise.all([
      supabase
        .from('users')
        .select('id, name, address, city, state, profile_image')
        .eq('id', organizationId)
        .eq('role', 'organization')
        .maybeSingle(),
      supabase.from(TABLE).select('document_key, settings').eq('organization_id', organizationId),
    ]);

    if (organization.error) throw new PrintFormatError(organization.error.message, 500);
    if (rows.error && !isMissingTable(rows.error)) throw new PrintFormatError(rows.error.message, 500);

    const formats: OrganizationPrintFormats['formats'] = {};
    for (const row of rows.data ?? []) {
      formats[row.document_key as PrintDocumentKey] = cleanPrintSettings(row.settings);
    }
    const found = organization.data;
    return {
      organization: found && {
        id: found.id,
        name: found.name,
        address: [found.address, found.city, found.state].filter(Boolean).join(', '),
        logoUrl: found.profile_image,
      },
      formats,
      ready: !rows.error,
    };
  }

  static async save(
    organizationId: string,
    documentKey: PrintDocumentKey,
    settings: unknown,
    actorId: string
  ): Promise<OrganizationPrintFormats> {
    const current = await this.get(organizationId);
    if (!current.organization) throw new PrintFormatError('Organization not found', 404);

    const { error } = await supabase.from(TABLE).upsert(
      {
        organization_id: organizationId,
        document_key: documentKey,
        settings: cleanPrintSettings(settings),
        updated_by: actorId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,document_key' }
    );
    return this.afterWrite(organizationId, error);
  }

  static async reset(
    organizationId: string,
    documentKey: PrintDocumentKey
  ): Promise<OrganizationPrintFormats> {
    const { error } = await supabase
      .from(TABLE)
      .delete()
      .eq('organization_id', organizationId)
      .eq('document_key', documentKey);
    return this.afterWrite(organizationId, error);
  }

  private static afterWrite(
    organizationId: string,
    error: { code?: string; message: string } | null
  ): Promise<OrganizationPrintFormats> {
    if (error) {
      throw isMissingTable(error)
        ? new PrintFormatError(NOT_READY, 503)
        : new PrintFormatError(error.message, 500);
    }
    this.cache.delete(organizationId);
    return this.get(organizationId);
  }
}
