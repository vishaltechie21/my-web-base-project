// @ts-nocheck
cube(`Activities`, {
  sql: `SELECT * FROM public.timeline_events`,

  joins: {
    Users: {
      relationship: `belongsTo`,
      sql: `${Activities}.agent_id = ${Users}.id`
    },
    Leads: {
      relationship: `belongsTo`,
      sql: `${Activities}.lead_id = ${Leads}.id`
    }
  },

  measures: {
    count: {
      type: `count`
    },

    averageDuration: {
      sql: `duration`,
      type: `avg`,
      filters: [{ sql: `${CUBE}.event_type = 'call'` }]
    }
  },

  dimensions: {
    id: {
      sql: `id`,
      type: `string`,
      primaryKey: true
    },

    type: {
      sql: `event_type`,
      type: `string`
    },

    subtype: {
      sql: `event_subtype`,
      type: `string`
    },

    outcome: {
      sql: `outcome`,
      type: `string`
    },

    event_date: {
      sql: `event_date`,
      type: `time`
    }
  },

  preAggregations: {
    activitiesByType: {
      measures: [Activities.count],
      dimensions: [Activities.type],
      timeDimension: Activities.event_date,
      granularity: `day`
    }
  }
});
