import { supabase } from '../config/database.js';

export interface DatabaseStudioFilter {
  column: string;
  operator: 'contains' | 'starts' | 'ends' | 'eq' | 'neq' | 'gt' | 'lt' | 'is_null' | 'is_not_null';
  value: any;
}

export class DatabaseStudioService {
  /**
   * Fetch schema metadata including tables, views, routines, enums, policies, and extensions
   */
  static async getMetadata(): Promise<any> {
    const query = `
      SELECT json_build_object(
        'tables', (
          SELECT json_agg(t) FROM (
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
            ORDER BY table_name
          ) t
        ),
        'views', (
          SELECT json_agg(v) FROM (
            SELECT table_name as view_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_type = 'VIEW'
            ORDER BY table_name
          ) v
        ),
        'functions', (
          SELECT json_agg(f) FROM (
            SELECT routine_name as function_name, routine_definition
            FROM information_schema.routines
            WHERE routine_schema = 'public'
            ORDER BY routine_name
          ) f
        ),
        'enums', (
          SELECT json_agg(e_t) FROM (
            SELECT t.typname as enum_name, array_agg(e.enumlabel ORDER BY e.enumsortorder) as enum_values
            FROM pg_type t 
            JOIN pg_enum e ON t.oid = e.enumtypid
            JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
            WHERE n.nspname = 'public'
            GROUP BY enum_name
            ORDER BY enum_name
          ) e_t
        ),
        'policies', (
          SELECT json_agg(p) FROM (
            SELECT tablename, policyname, cmd, roles, qual, with_check
            FROM pg_policies
            WHERE schemaname = 'public'
            ORDER BY tablename, policyname
          ) p
        ),
        'extensions', (
          SELECT json_agg(ext) FROM (
            SELECT extname, extversion
            FROM pg_extension
            ORDER BY extname
          ) ext
        )
      ) as metadata
    `;

    const { data, error } = await supabase.rpc('exec_sql', { query_text: query });
    if (error) {
      throw error;
    }

    if (data && data.success === false) {
      throw new Error(data.error || 'Failed to fetch database schema metadata');
    }

    const rows = data.data || [];
    return rows[0]?.metadata || { tables: [], views: [], functions: [], enums: [], policies: [], extensions: [] };
  }

  /**
   * Fetch table-specific schema columns, unique constraints, and estimated row count
   */
  static async getTableSchema(tableName: string): Promise<any> {
    if (!/^[a-zA-Z0-9_]+$/.test(tableName)) {
      throw new Error('Invalid table name format');
    }

    const query = `
      SELECT json_build_object(
        'estimated_count', (
          SELECT COALESCE(reltuples::bigint, 0)
          FROM pg_class 
          WHERE oid = ('public.' || '${tableName}')::regclass
        ),
        'columns', (
          SELECT json_agg(col) FROM (
            SELECT 
              c.column_name, 
              c.data_type, 
              c.column_default, 
              c.is_nullable,
              (
                SELECT tc.constraint_type 
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu 
                  ON tc.constraint_name = kcu.constraint_name 
                  AND tc.table_schema = kcu.table_schema
                WHERE tc.table_schema = 'public' 
                  AND tc.table_name = '${tableName}' 
                  AND kcu.column_name = c.column_name
                LIMIT 1
              ) as constraint_type
            FROM information_schema.columns c
            WHERE c.table_schema = 'public' 
              AND c.table_name = '${tableName}'
            ORDER BY c.ordinal_position
          ) col
        )
      ) as schema
    `;

    const { data, error } = await supabase.rpc('exec_sql', { query_text: query });
    if (error) throw error;
    if (data && data.success === false) throw new Error(data.error || 'Failed to fetch table schema');
    return data.data?.[0]?.schema || { estimated_count: 0, columns: [] };
  }

  /**
   * Fetch paginated and filtered table rows
   */
  static async getTableData(
    tableName: string,
    limit = 100,
    offset = 0,
    sortColumn?: string,
    sortOrder: 'ASC' | 'DESC' = 'ASC',
    filters?: DatabaseStudioFilter[]
  ): Promise<any[]> {
    if (!/^[a-zA-Z0-9_]+$/.test(tableName)) {
      throw new Error('Invalid table name format');
    }

    let query = `SELECT * FROM public."${tableName}"`;

    const whereClauses: string[] = [];
    if (filters && filters.length > 0) {
      for (const filter of filters) {
        if (!/^[a-zA-Z0-9_]+$/.test(filter.column)) continue;
        
        let escapedValue = '';
        if (filter.value === null) {
          escapedValue = 'NULL';
        } else if (typeof filter.value === 'string') {
          escapedValue = `'${filter.value.replace(/'/g, "''")}'`;
        } else {
          escapedValue = String(filter.value);
        }

        let op = '=';
        if (filter.operator === 'contains') {
          op = 'ILIKE';
          escapedValue = `'%${String(filter.value).replace(/'/g, "''")}%'`;
        } else if (filter.operator === 'starts') {
          op = 'ILIKE';
          escapedValue = `'${String(filter.value).replace(/'/g, "''")}%'`;
        } else if (filter.operator === 'ends') {
          op = 'ILIKE';
          escapedValue = `'%${String(filter.value).replace(/'/g, "''")}'`;
        } else if (filter.operator === 'gt') {
          op = '>';
        } else if (filter.operator === 'lt') {
          op = '<';
        } else if (filter.operator === 'eq') {
          op = '=';
        } else if (filter.operator === 'neq') {
          op = '<>';
        } else if (filter.operator === 'is_null') {
          op = 'IS';
          escapedValue = 'NULL';
        } else if (filter.operator === 'is_not_null') {
          op = 'IS NOT';
          escapedValue = 'NULL';
        }

        whereClauses.push(`"${filter.column}" ${op} ${escapedValue}`);
      }
    }

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    if (sortColumn && /^[a-zA-Z0-9_]+$/.test(sortColumn)) {
      const order = sortOrder === 'DESC' ? 'DESC' : 'ASC';
      query += ` ORDER BY "${sortColumn}" ${order}`;
    }

    query += ` LIMIT ${Number(limit)} OFFSET ${Number(offset)}`;

    const { data, error } = await supabase.rpc('exec_sql', { query_text: query });
    if (error) throw error;
    if (data && data.success === false) throw new Error(data.error || 'Failed to query table rows');
    return data.data || [];
  }

  /**
   * Execute raw SQL statements securely
   */
  static async executeQuery(
    sqlQuery: string,
    callerId: string,
    callerEmail: string,
    clientIp?: string
  ): Promise<any> {
    const queryUpper = sqlQuery.toUpperCase().trim();
    let opType = 'SELECT';
    if (queryUpper.startsWith('UPDATE')) opType = 'UPDATE';
    else if (queryUpper.startsWith('DELETE')) opType = 'DELETE';
    else if (queryUpper.startsWith('INSERT')) opType = 'INSERT';
    else if (queryUpper.startsWith('DROP')) opType = 'DROP';
    else if (queryUpper.startsWith('ALTER')) opType = 'ALTER';
    else if (queryUpper.startsWith('TRUNCATE')) opType = 'TRUNCATE';
    else if (queryUpper.startsWith('CREATE')) opType = 'CREATE';

    // Log destructive commands to the audit table
    if (opType !== 'SELECT') {
      try {
        await supabase.from('database_studio_audit_logs').insert({
          user_id: callerId,
          user_email: callerEmail,
          operation_type: opType,
          executed_sql: sqlQuery,
          client_ip: clientIp || null,
        });
      } catch (logErr) {
        console.error('Failed to insert audit log for database query:', logErr);
      }
    }

    const { data, error } = await supabase.rpc('exec_sql', { query_text: sqlQuery });
    if (error) throw error;
    return data;
  }
}
