const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function isValidSeoPageUrl(value) {
 try {
  const url = new URL(String(value ?? '').trim());
  return (url.protocol === 'http:' || url.protocol === 'https:') &&
   Boolean(url.hostname) && !url.username && !url.password;
 } catch { return false; }
}
export async function mountSeoWorkspace({supabase,workspaceId,role,host}) {
 if(!host)return; const canWrite=['owner','admin','member'].includes(role), canDelete=['owner','admin'].includes(role);
 const note=(m,e=false)=>{const n=host.querySelector('[data-seo-note]');if(n){n.textContent=m;n.style.color=e?'#b42318':'#176b3a';}};
 async function render(){
  host.innerHTML='<p>Loading SEO records…</p>';
  const r=await supabase.from('seo_pages').select('id,page_url,page_title,meta_title,meta_description,focus_keyword,status,notes').eq('workspace_id',workspaceId).order('updated_at',{ascending:false});
  if(r.error){host.textContent='SEO records unavailable: '+r.error.message;return;} const rows=r.data||[];
  host.innerHTML='<div class="busicare-info-card"><b>SEO Growth Workspace</b><span>Track page metadata, focus keywords and manual review status. No website crawling, Google data retrieval or publishing is performed.</span><span>'+rows.length+' tracked pages · '+rows.filter(x=>x.status==='Optimized').length+' optimized</span></div>'+
  (canWrite?'<form id="bk-seo-create" class="busicare-invite-form"><h3>Add page for SEO review</h3><input name="page_url" type="url" maxlength="2048" required placeholder="https://example.com/page"><input name="page_title" maxlength="200" placeholder="Page title"><input name="meta_title" maxlength="200" placeholder="Meta title"><textarea name="meta_description" maxlength="500" placeholder="Meta description"></textarea><input name="focus_keyword" maxlength="160" placeholder="Focus keyword"><textarea name="notes" maxlength="4000" placeholder="Review notes"></textarea><button type="submit">Add SEO page</button></form>':'<p>Viewer access: read-only.</p>')+
  '<h3>Tracked pages</h3>'+(rows.length?rows.map(x=>'<article class="busicare-info-card" style="margin:12px 0"><b>'+esc(x.page_title||x.page_url)+'</b><span><a href="'+esc(x.page_url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.page_url)+'</a></span><span>Meta title: '+esc(x.meta_title||'Not set')+'</span><span>Meta description: '+esc(x.meta_description||'Not set')+'</span><span>Focus keyword: '+esc(x.focus_keyword||'Not set')+'</span><label>Status <select data-seo-status="'+esc(x.id)+'" '+(canWrite?'':'disabled')+'>'+['Needs review','Optimized','Monitoring','Blocked'].map(s=>'<option '+(x.status===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label><span>Notes: '+esc(x.notes||'—')+'</span>'+(canDelete?'<button type="button" data-seo-delete="'+esc(x.id)+'">Delete record</button>':'')+'</article>').join(''):'<p>No SEO pages tracked yet.</p>')+'<p data-seo-note role="status" aria-live="polite"></p>';
  const form=host.querySelector('#bk-seo-create'); if(form)form.onsubmit=async e=>{e.preventDefault();const f=new FormData(form),url=String(f.get('page_url')||'').trim();if(!isValidSeoPageUrl(url))return note('Enter a valid HTTP or HTTPS URL without embedded credentials.',true);const u=await supabase.auth.getUser();if(!u.data.user)return note('Authentication required.',true);const p={workspace_id:workspaceId,page_url:url,page_title:String(f.get('page_title')||'').trim(),meta_title:String(f.get('meta_title')||'').trim(),meta_description:String(f.get('meta_description')||'').trim(),focus_keyword:String(f.get('focus_keyword')||'').trim(),notes:String(f.get('notes')||'').trim(),created_by:u.data.user.id};const z=await supabase.from('seo_pages').insert(p);if(z.error)return note(z.error.message,true);await render();};
  host.querySelectorAll('[data-seo-status]').forEach(s=>s.onchange=async()=>{const z=await supabase.from('seo_pages').update({status:s.value}).eq('id',s.dataset.seoStatus).eq('workspace_id',workspaceId);if(z.error)note(z.error.message,true);else await render();});
  host.querySelectorAll('[data-seo-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this SEO record?'))return;const z=await supabase.from('seo_pages').delete().eq('id',b.dataset.seoDelete).eq('workspace_id',workspaceId);if(z.error)note(z.error.message,true);else await render();});
 }
 await render();
}
