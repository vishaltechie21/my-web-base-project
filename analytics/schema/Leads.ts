// @ts-nocheck
cube(`Leads`, {
  sql: `SELECT * FROM public.leads WHERE is_deal = false`,

  joins: {
    Users: {
      relationship: `belongsTo`,
      sql: `${Leads}.assigned_to = ${Users}.id`
    }
  },

  measures: {
    count: {
      type: `count`,
      drillMembers: [`id`, `full_name`, `email`, `status`, `source`, `created_at`]
    },

    convertedCount: {
      type: `count`,
      filters: [{ sql: `${CUBE}.status = 'Converted'` }]
    },

    conversionRate: {
      type: `number`,
      sql: `100.0 * ${convertedCount} / NULLIF(${count}, 0)`,
      format: `percent`
    }
  },

  dimensions: {
    id: {
      sql: `id`,
      type: `string`,
      primaryKey: true
    },

    full_name: {
      sql: `full_name`,
      type: `string`
    },

    email: {
      sql: `email`,
      type: `string`
    },

    status: {
      sql: `status`,
      type: `string`
    },

    source: {
      sql: `ad_platform`,
      type: `string`
    },

    organization_id: {
      sql: `organization_id`,
      type: `string`
    },

    created_at: {
      sql: `created_at`,
      type: `time`
    }
  },

  preAggregations: {
    leadsByStatus: {
      measures: [Leads.count],
      dimensions: [Leads.status],
      timeDimension: Leads.created_at,
      granularity: `day`
    },
    leadsBySource: {
      measures: [Leads.count],
      dimensions: [Leads.source],
      timeDimension: Leads.created_at,
      granularity: `day`
    }
  }
});
