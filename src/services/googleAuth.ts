import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();

let isSigningIn = false;

export function initAuth(
  onAuthSuccess?: (user: User) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onAuthSuccess?.(user);
    } else if (!isSigningIn) {
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    return { user: result.user };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignOut(): Promise<void> {
  await signOut(auth);
}
