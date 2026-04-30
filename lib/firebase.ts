import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, UserCredential } from 'firebase/auth';
import { getFirestore, doc, setDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase only once
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

/**
 * Sign in with Google and request Google Drive permissions.
 * We must use signInWithPopup because we are inside an iframe preview environment.
 */
export async function signInWithGoogleAndDrive(): Promise<{ credential: UserCredential, driveToken: string | null }> {
  try {
    const provider = new GoogleAuthProvider();
    // Request Drive AppData or File scope to store user's markdown/json dumps safely
    provider.addScope('https://www.googleapis.com/auth/drive.file');
    
    // Custom parameters to ensure we always get a refreshable session
    provider.setCustomParameters({
      prompt: 'consent'
    });

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const driveToken = credential?.accessToken || null;

    // Check & create user profile in Firestore
    if (result.user) {
       const userRef = doc(db, 'users', result.user.uid);
       const snap = await getDoc(userRef);
       if (!snap.exists()) {
          await setDoc(userRef, {
             email: result.user.email,
             plan: 'free',
             createdAt: Date.now()
          });
       }
    }

    return { credential: result, driveToken };
  } catch (error) {
    console.error("Firebase Login Error:", error);
    throw error;
  }
}
