import { supabase } from './src/config/database.js';
async function run() {
    const { data } = await supabase.from('hrms_documents').select('id, title, document_type, mime_type, file_path').order('created_at', { ascending: false }).limit(2);
    console.dir(data, { depth: null });
}
run();
