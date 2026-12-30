import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveWorkspace, canAccessAttachment } from './policy.mjs';
const teacher = { uid: 'teacher-a', email: 'a@example.invalid' };
const helper = { uid: 'helper-a', email: 'helper@example.invalid' };
const access = { users: {
  [teacher.email]: { enabled: true, role: 'teacher' },
  'admin@example.invalid': { enabled: true, role: 'admin' }
} };
const assignment = { enabled: true, role: 'assistant', ownerEmail: teacher.email };
const own = { ownerEmail: teacher.email, ownerUid: helper.uid };
const other = { ownerEmail: 'b@example.invalid', ownerUid: teacher.uid };

test('teacher can use own workspace; creator UID does not select workspace', () => {
  const p = resolveWorkspace(teacher, access, null);
  for (const action of ['read', 'create', 'update', 'delete']) assert.equal(canAccessAttachment(p, action, own), true);
});
test('teacher cannot access another teacher even with matching creator UID', () => {
  const p = resolveWorkspace(teacher, access, null);
  for (const action of ['read', 'create', 'update', 'delete']) assert.equal(canAccessAttachment(p, action, other), false);
});
test('assistant can read and write assigned workspace but cannot delete', () => {
  const p = resolveWorkspace(helper, access, assignment);
  for (const action of ['read', 'create', 'update']) assert.equal(canAccessAttachment(p, action, own), true);
  assert.equal(canAccessAttachment(p, 'delete', own), false);
});
test('assistant cannot access own email or another teacher workspace', () => {
  const p = resolveWorkspace(helper, access, assignment);
  for (const document of [other, { ownerEmail: helper.email }])
    for (const action of ['read', 'create', 'update', 'delete']) assert.equal(canAccessAttachment(p, action, document), false);
});
test('missing and disabled authorization deny access', () => {
  assert.equal(resolveWorkspace(teacher, {}, null), null);
  assert.equal(resolveWorkspace(teacher, { users: { [teacher.email]: { role: 'teacher' } } }, null), null);
  assert.equal(resolveWorkspace(helper, access, { ...assignment, enabled: false }), null);
});
test('active assistant assignment takes precedence over base admin role like Firestore rules', () => {
  const p = resolveWorkspace({ uid: 'admin', email: 'admin@example.invalid' }, access, assignment);
  assert.equal(p.role, 'assistant');
  assert.equal(p.ownerEmail, teacher.email);
  assert.equal(canAccessAttachment(p, 'delete', own), false);
});
test('disabled base record does not cancel separate active assistant assignment under current rules', () => {
  const p = resolveWorkspace(helper, { users: { [helper.email]: { enabled: false } } }, assignment);
  assert.equal(p.role, 'assistant');
});
test('legacy base assistant assignment selects ownerEmail', () => {
  const p = resolveWorkspace(helper, { users: { [helper.email]: assignment } }, null);
  assert.equal(p.ownerEmail, teacher.email);
});
test('admin has no blanket cross-teacher attachment access under current rules', () => {
  const p = resolveWorkspace({ uid: 'admin', email: 'admin@example.invalid' }, access, null);
  assert.equal(canAccessAttachment(p, 'read', own), false);
});
test('revoking or reassigning helper affects next authorization decision', () => {
  assert.equal(resolveWorkspace(helper, access, { ...assignment, enabled: false }), null);
  const p = resolveWorkspace(helper, access, { ...assignment, ownerEmail: other.ownerEmail });
  assert.equal(canAccessAttachment(p, 'read', own), false);
  assert.equal(canAccessAttachment(p, 'read', other), true);
});
test('missing identity, missing owner and malformed owner deny access', () => {
  for (const identity of [null, {}, { email: teacher.email }]) assert.equal(resolveWorkspace(identity, access, null), null);
  assert.equal(resolveWorkspace(helper, access, { ...assignment, ownerEmail: '' }), null);
  assert.equal(resolveWorkspace(helper, access, { ...assignment, ownerEmail: 'A@example.invalid' }), null);
});
test('unknown actions and missing documents deny access', () => {
  const p = resolveWorkspace(teacher, access, null);
  assert.equal(canAccessAttachment(p, 'move', own), false);
  assert.equal(canAccessAttachment(p, 'read', null), false);
  assert.equal(canAccessAttachment(null, 'read', own), false);
});
