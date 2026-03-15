// @ts-nocheck
cube(`Deals`, {
  sql: `SELECT * FROM public.leads WHERE is_deal = true`,

  joins: {
    Users: {
      relationship: `belongsTo`,
      sql: `${Deals}.assigned_to = ${Users}.id`
    }
  },

  measures: {
    count: {
      type: `count`
    },

    totalValue: {
      sql: `deal_value`,
      type: `sum`,
      format: `currency`
    },

    averageValue: {
      sql: `deal_value`,
      type: `avg`,
      format: `currency`
    },

    wonCount: {
      type: `count`,
      filters: [{ sql: `${CUBE}.deal_stage = 'Closed Won'` }]
    },

    winRate: {
      type: `number`,
      sql: `100.0 * ${wonCount} / NULLIF(${count}, 0)`,
      format: `percent`
    }
  },

  dimensions: {
    id: {
      sql: `id`,
      type: `string`,
      primaryKey: true
    },

    stage: {
      sql: `deal_stage`,
      type: `string`
    },

    value: {
      sql: `deal_value`,
      type: `number`
    },

    closed_at: {
      sql: `deal_end_date`,
      type: `time`
    },

    created_at: {
      sql: `deal_start_date`,
      type: `time`
    }
  },

  preAggregations: {
    revenueByMonth: {
      measures: [Deals.totalValue],
      timeDimension: Deals.closed_at,
      granularity: `month`,
      filters: [{ sql: `${CUBE}.deal_stage = 'Closed Won'` }]
    },
    dealsByStage: {
      measures: [Deals.count, Deals.totalValue],
      dimensions: [Deals.stage],
      timeDimension: Deals.created_at,
      granularity: `day`
    }
  }
});
