import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rulesPath = path.resolve(process.cwd(), "firestore.rules");
const draftPath = path.resolve(process.cwd(), "DRAFT_firestore.rules");

function loadActiveRules(): string {
  if (fs.existsSync(rulesPath)) return fs.readFileSync(rulesPath, "utf-8");
  return fs.readFileSync(draftPath, "utf-8");
}

describe("Firestore security rules structural verification (Dirty Dozen guards)", () => {
  const rules = loadActiveRules();

  it("enforces global default-deny catch-all and rules_version 2", () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain("match /{document=**}");
    expect(rules).toContain("allow read, write: if false;");
  });

  it("requires verified authentication and valid IDs", () => {
    expect(rules).toContain("request.auth.token.email_verified == true");
    expect(rules).toContain("function isValidId(id)");
    expect(rules).toContain("^[a-zA-Z0-9_\\\\-]+$");
  });

  it("enforces schema blueprint validation on every collection create and update", () => {
    for (const helper of [
      "isValidUserProfile",
      "isValidUserPrivateInfo",
      "isValidCategory",
      "isValidPaymentMethod",
      "isValidTransaction",
      "isValidBudget",
      "isValidGoal",
      "isValidRecurring",
    ]) {
      expect(rules).toContain(`function ${helper}(data)`);
    }
  });

  it("prevents client timestamp forgery and immutable owner tampering", () => {
    expect(rules).toContain("incoming().createdAt == request.time");
    expect(rules).toContain("incoming().updatedAt == request.time");
    expect(rules).toContain("incoming().createdAt == existing().createdAt");
    expect(rules).toContain("incoming().userId == existing().userId");
  });

  it("protects list queries explicitly with resource.data ownership checks and avoids blanket reads", () => {
    expect(rules).toContain("resource.data.userId == request.auth.uid");
    expect(rules).not.toMatch(/allow\s+read\s*:\s*if\s+isSignedIn\(\)\s*;/);
    expect(rules).not.toMatch(/allow\s+list\s*:\s*if\s+isSignedIn\(\)\s*;/);
  });
});
