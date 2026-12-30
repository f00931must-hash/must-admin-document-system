// Offline prototype only. Inputs must come from trusted server adapters before deployment.
// Never pass browser-supplied identity, roles, workspace, or document metadata here.
export function resolveWorkspace(identity, access, assistant) {
  if (!identity || typeof identity.uid !== 'string' || !identity.uid ||
      typeof identity.email !== 'string' || !identity.email) return null;
  const email = identity.email.toLowerCase();
  const base = Object.hasOwn(access?.users || {}, email) ? access.users[email] : null;
  const baseActive = base?.enabled === true;
  const assistantActive = assistant?.enabled === true;
  if (!baseActive && !assistantActive) return null;
  const role = assistantActive ? 'assistant' : base.role;
  const ownerEmail = assistantActive ? assistant.ownerEmail :
    role === 'assistant' ? base.ownerEmail : email;
  // Reject malformed metadata rather than guessing a workspace.
  if (typeof ownerEmail !== 'string' || !ownerEmail || ownerEmail !== ownerEmail.trim().toLowerCase()) return null;
  return Object.freeze({ uid: identity.uid, email, role, ownerEmail });
}

export function canAccessAttachment(principal, action, document) {
  if (!principal || !document || typeof document.ownerEmail !== 'string' ||
      document.ownerEmail !== principal.ownerEmail) return false;
  if (action === 'read' || action === 'create' || action === 'update') return true;
  if (action === 'delete') return principal.role !== 'assistant' && document.ownerEmail === principal.email;
  return false;
}
