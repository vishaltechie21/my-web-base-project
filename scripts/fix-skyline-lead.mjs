#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase environment variables');
  console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function fixSkylineLead() {
  console.log('🔧 Fixing Skyline lead...');
  
  try {
    // Find the lead with Facebook lead ID 1166942602019330
    const { data: lead, error: findError } = await supabase
      .from('leads')
      .select('*')
      .eq('ad_lead_id', '1166942602019330')
      .single();

    if (findError) {
      console.error('❌ Error finding lead:', findError);
      return;
    }

    if (!lead) {
      console.log('⚠️ Lead not found with ad_lead_id: 1166942602019330');
      return;
    }

    console.log('📋 Found lead:', {
      id: lead.id,
      full_name: lead.full_name,
      industry: lead.industry,
      ad_lead_id: lead.ad_lead_id
    });

    // Update the industry field to "Skyline"
    const { data: updatedLead, error: updateError } = await supabase
      .from('leads')
      .update({ 
        industry: 'Skyline',
        updated_at: new Date().toISOString()
      })
      .eq('ad_lead_id', '1166942602019330')
      .select()
      .single();

    if (updateError) {
      console.error('❌ Error updating lead:', updateError);
      return;
    }

    console.log('✅ Lead updated successfully!');
    console.log('📋 Updated lead:', {
      id: updatedLead.id,
      full_name: updatedLead.full_name,
      industry: updatedLead.industry,
      ad_lead_id: updatedLead.ad_lead_id
    });

  } catch (error) {
    console.error('❌ Unexpected error:', error);
  }
}

// Run the fix
fixSkylineLead();
