import { signInWithGoogle } from "@/lib/firebase";

export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

export const startLogin = async () => {
  await signInWithGoogle();
};
