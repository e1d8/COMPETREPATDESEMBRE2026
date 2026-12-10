import { firebaseConfig } from './firebase-config.js?v=1';
import { eventId } from './scoring.js?v=1';

export class ConfigurationError extends Error {}

let connection;

export async function openFirestore() {
  if (!firebaseConfig?.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) {
    throw new ConfigurationError('Falta la configuració de l’aplicació web de Firebase.');
  }

  connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function connect() {
  const [{ initializeApp }, sdk] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-lite.js')
  ]);
  const app = initializeApp(firebaseConfig, eventId);
  return { db: sdk.getFirestore(app), sdk };
}
