const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export async function mountProjectsWorkspace({ supabase, workspaceId, role, host }) {
  if (!host) return;
  const canWrite = ['owner','admin','member'].includes(role);
  const canDelete = ['owner','admin'].includes(role);

  async function render() {
    host.innerHTML = '<p>Loading projects and tasks…</p>';
    const [projectsResult, tasksResult] = await Promise.all([
      supabase.from('projects').select('id,name,description,status,priority,start_date,due_date,created_at').eq('workspace_id', workspaceId).order('updated_at',{ascending:false}),
      supabase.from('project_tasks').select('id,project_id,title,status,priority,due_date').eq('workspace_id', workspaceId).order('created_at',{ascending:false})
    ]);
    if (projectsResult.error || tasksResult.error) {
      host.innerHTML = '<div class="busicare-info-card"><b>Projects could not be loaded</b><span>' + escapeHtml(projectsResult.error?.message || tasksResult.error?.message) + '</span></div>';
      return;
    }
    const projects = projectsResult.data || [];
    const tasks = tasksResult.data || [];
    host.innerHTML = `
      <div class="busicare-info-card"><b>Project workspace</b><span>Track project status, priority, deadlines and task progress. Records are scoped to the selected workspace.</span><span><strong>${projects.length}</strong> projects · <strong>${tasks.filter(t=>t.status==='Done').length}</strong> of ${tasks.length} tasks completed</span></div>
      ${canWrite ? `<form id="bk-project-create" class="busicare-invite-form">
        <h3>Create project</h3>
        <input name="name" maxlength="160" required placeholder="Project name">
        <textarea name="description" maxlength="4000" placeholder="Project description"></textarea>
        <div class="busicare-form-row"><select name="priority"><option>Normal</option><option>Low</option><option>High</option><option>Urgent</option></select><input name="due_date" type="date" aria-label="Project due date"></div>
        <button type="submit">Create project</button>
      </form>
      <form id="bk-task-create" class="busicare-invite-form">
        <h3>Add task</h3>
        <select name="project_id" required ${projects.length ? '' : 'disabled'}><option value="">Select project</option>${projects.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}</select>
        <input name="title" maxlength="200" required placeholder="Task title">
        <input name="due_date" type="date" aria-label="Task due date">
        <button type="submit" ${projects.length ? '' : 'disabled'}>Add task</button>
      </form>` : '<p>Viewer access: read-only.</p>'}
      <h3>Projects</h3>
      ${projects.length ? projects.map(p=>`
        <article class="busicare-info-card" style="margin:12px 0">
          <b>${escapeHtml(p.name)}</b>
          <span>${escapeHtml(p.description)}</span>
          <span>Status: <select data-project-status="${escapeHtml(p.id)}" ${canWrite?'':'disabled'}>${['Planning','Active','On hold','Completed','Cancelled'].map(s=>`<option ${p.status===s?'selected':''}>${s}</option>`).join('')}</select></span>
          <span>Priority: ${escapeHtml(p.priority)} · Due: ${escapeHtml(p.due_date || 'Not set')}</span>
          <span>Tasks: ${tasks.filter(t=>t.project_id===p.id && t.status==='Done').length}/${tasks.filter(t=>t.project_id===p.id).length} complete</span>
          ${canDelete ? `<button type="button" data-delete-project="${escapeHtml(p.id)}">Delete project</button>` : ''}
          <div>${tasks.filter(t=>t.project_id===p.id).map(t=>`
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:7px 0;border-top:1px solid #e6ebf1">
              <span>${escapeHtml(t.title)}</span>
              <select data-task-status="${escapeHtml(t.id)}" ${canWrite?'':'disabled'}>${['To do','In progress','Blocked','Done'].map(s=>`<option ${t.status===s?'selected':''}>${s}</option>`).join('')}</select>
              <small>${escapeHtml(t.due_date || '')}</small>
              ${canDelete ? `<button type="button" data-delete-task="${escapeHtml(t.id)}">Delete</button>` : ''}
            </div>`).join('') || '<span>No tasks yet.</span>'}
          </div>
        </article>`).join('') : '<p>No projects yet. Create the first project above.</p>'}
      <p data-project-note role="status" aria-live="polite"></p>`;
    const note = (message, isError=false) => {
      const node = host.querySelector('[data-project-note]');
      if (node) { node.textContent = message; node.style.color = isError ? '#b42318' : '#176b3a'; }
    };
    const projectForm = host.querySelector('#bk-project-create');
    if (projectForm) projectForm.onsubmit = async event => {
      event.preventDefault();
      const form = new FormData(projectForm);
      const payload = {workspace_id:workspaceId,name:String(form.get('name')||'').trim(),description:String(form.get('description')||'').trim(),priority:String(form.get('priority')||'Normal'),due_date:form.get('due_date')||null,created_by:(await supabase.auth.getUser()).data.user?.id};
      if (!payload.created_by) return note('Authentication required.',true);
      const result = await supabase.from('projects').insert(payload);
      if (result.error) return note(result.error.message,true);
      await render();
    };
    const taskForm = host.querySelector('#bk-task-create');
    if (taskForm) taskForm.onsubmit = async event => {
      event.preventDefault();
      const form = new FormData(taskForm);
      const payload = {workspace_id:workspaceId,project_id:String(form.get('project_id')||''),title:String(form.get('title')||'').trim(),due_date:form.get('due_date')||null,created_by:(await supabase.auth.getUser()).data.user?.id};
      if (!payload.created_by) return note('Authentication required.',true);
      const result = await supabase.from('project_tasks').insert(payload);
      if (result.error) return note(result.error.message,true);
      await render();
    };
    host.querySelectorAll('[data-project-status]').forEach(select => select.onchange = async () => {
      const result = await supabase.from('projects').update({status:select.value}).eq('id',select.dataset.projectStatus).eq('workspace_id',workspaceId);
      if (result.error) note(result.error.message,true); else await render();
    });
    host.querySelectorAll('[data-task-status]').forEach(select => select.onchange = async () => {
      const result = await supabase.from('project_tasks').update({status:select.value}).eq('id',select.dataset.taskStatus).eq('workspace_id',workspaceId);
      if (result.error) note(result.error.message,true); else await render();
    });
    host.querySelectorAll('[data-delete-project]').forEach(button => button.onclick = async () => {
      if (!confirm('Delete this project and its tasks?')) return;
      const result = await supabase.from('projects').delete().eq('id',button.dataset.deleteProject).eq('workspace_id',workspaceId);
      if (result.error) note(result.error.message,true); else await render();
    });
    host.querySelectorAll('[data-delete-task]').forEach(button => button.onclick = async () => {
      if (!confirm('Delete this task?')) return;
      const result = await supabase.from('project_tasks').delete().eq('id',button.dataset.deleteTask).eq('workspace_id',workspaceId);
      if (result.error) note(result.error.message,true); else await render();
    });
  }
  await render();
}
