import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { leads, organization_id, owner_id } = await req.json()
    
    // Validate required fields
    if (!leads || !Array.isArray(leads) || leads.length === 0) {
      throw new Error('Leads data is required and must be a non-empty array')
    }

    if (!organization_id || !owner_id) {
      throw new Error('Organization ID and Owner ID are required')
    }

    // Create Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    )

    // Validate user authentication
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !user) {
      throw new Error('User not authenticated')
    }

    // Transform leads data to match database schema
    const transformedLeads = leads.map(lead => ({
      company: lead.company || '',
      first_name: lead.first_name || '',
      last_name: lead.last_name || '',
      title: lead.title || '',
      email: lead.email || '',
      phone: lead.phone || '',
      website: lead.website || '',
      street: lead.street || '',
      city: lead.city || '',
      state: lead.state || '',
      zip: lead.zip || '',
      country: lead.country || '',
      description: lead.description || '',
      organization_id: organization_id,
      owner_id: owner_id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }))

    // Insert leads into database
    const { data, error } = await supabaseClient
      .from('leads')
      .insert(transformedLeads)
      .select()

    if (error) {
      console.error('Database error:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Successfully imported ${transformedLeads.length} leads`,
        data: data,
        count: transformedLeads.length
      }), 
      {
        headers: { 
          'Content-Type': 'application/json',
          ...corsHeaders
        },
        status: 200
      }
    )
  } catch (error) {
    console.error('Import leads error:', error)
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message || 'Failed to import leads'
      }), 
      {
        status: 400,
        headers: { 
          'Content-Type': 'application/json',
          ...corsHeaders
        }
      }
    )
  }
})
