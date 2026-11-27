import fs from 'fs';
import path from 'path';
import {describe, expect, it} from 'vitest';

const rulesPath = path.resolve(__dirname, '../firestore.rules');
const rules = fs.readFileSync(rulesPath, 'utf8');

describe('firestore.rules security invariants', () => {
  it('enforces a global default-deny safety net', () => {
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('supports guide and admin custom claims for role-based access', () => {
    expect(rules).toContain("request.auth.token.role == 'admin'");
    expect(rules).toContain("request.auth.token.role == 'guide'");
    expect(rules).toContain('request.auth.token.admin == true');
    expect(rules).toContain('request.auth.token.guide == true');
  });

  it('restricts users/{uid} reads and writes to owner, guide, and admin appropriately', () => {
    expect(rules).toMatch(/allow get: if isValidId\(uid\) && \(isOwner\(uid\) \|\| isGuide\(\) \|\| isAdmin\(\)\);/);
    expect(rules).toMatch(/allow list: if isGuide\(\) \|\| isAdmin\(\);/);
    expect(rules).toMatch(/allow delete: if isValidId\(uid\) && \(isOwner\(uid\) \|\| isAdmin\(\)\);/);
  });

  it('enforces 18+ DPDP consent and server timestamps on user creation', () => {
    expect(rules).toContain('c.isOver18 == true');
    expect(rules).toContain('c.acceptedDataUse == true');
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');
    expect(rules).toContain('incoming().consent.acceptedAt == request.time');
  });

  it('blocks privilege escalation and immutable field tampering on user updates', () => {
    expect(rules).toContain('incoming().uid == existing().uid');
    expect(rules).toContain('incoming().createdAt == existing().createdAt');
    expect(rules).toContain('incoming().consent == existing().consent');
    expect(rules).toContain('incoming().phone == existing().phone');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly([');
  });

  it('allows owner deletion across all user sub-collections for Delete my data', () => {
    for (const sub of ['consentLogs', 'dailyNotes', 'plans', 'asks']) {
      const subBlockRegex = new RegExp(`match /${sub}/\\{[^}]+\\}[\\s\\S]*?allow delete: if isValidId\\(uid\\) && isValidId\\([^)]+\\) && \\(isOwner\\(uid\\) \\|\\| isAdmin\\(\\)\\);`);
      expect(rules).toMatch(subBlockRegex);
    }
  });

  it('allows bounded signed-in reads on cities and admin-only writes', () => {
    expect(rules).toContain('allow list: if isSignedIn() && request.query.limit <= 20;');
    expect(rules).toContain('allow create: if isValidId(cityId) && isAdmin() && isValidCity(incoming());');
  });
});
