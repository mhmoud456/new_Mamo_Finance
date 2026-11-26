import fs from "node:fs";
import path from "node:path";
import type { Request } from "express";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import bundledConfig from "../../firebase-applet-config.json" with { type: "json" };

function readProjectId(): string | null {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;

  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      const projectId =
        typeof raw?.projectId === "string" ? raw.projectId.trim() : "";
      if (projectId && projectId !== "remixed-project-id") return projectId;
    }
  } catch {
    // fall through to bundled config
  }

  const bundledId =
    typeof bundledConfig?.projectId === "string"
      ? bundledConfig.projectId.trim()
      : "";
  if (bundledId && bundledId !== "remixed-project-id") return bundledId;
  return null;
}

function getFirebaseAdminAuth() {
  const projectId = readProjectId();
  if (!projectId) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
}

export async function verifyFirebaseBearerToken(
  req: Request
): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded?.uid || decoded.email_verified !== true) {
      return null;
    }
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
    };
  } catch {
    return null;
  }
}
