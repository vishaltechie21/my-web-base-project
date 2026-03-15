// @ts-nocheck
cube(`Users`, {
  sql: `SELECT * FROM public.users`,

  joins: {
    Leads: {
      relationship: `hasMany`,
      sql: `${Users}.id = ${Leads}.assigned_to`
    },
    Activities: {
      relationship: `hasMany`,
      sql: `${Users}.id = ${Activities}.agent_id`
    }
  },

  measures: {
    count: {
      type: `count`,
      drillMembers: [id, name, email, role, created_at]
    },

    totalAgents: {
      type: `count`,
      filters: [{ sql: `${CUBE}.role = 'agent'` }]
    }
  },

  dimensions: {
    id: {
      sql: `id`,
      type: `string`,
      primaryKey: true
    },

    name: {
      sql: `name`,
      type: `string`
    },

    email: {
      sql: `email`,
      type: `string`
    },

    role: {
      sql: `role`,
      type: `string`
    },

    status: {
      sql: `status`,
      type: `string`
    },

    created_at: {
      sql: `created_at`,
      type: `time`
    }
  }
});
