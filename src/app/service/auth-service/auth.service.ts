import { inject, Injectable, signal } from '@angular/core';
import { SUPERBASE_CLIENT } from '../../../superbase/superbase.provider';
import { environment } from '../../../environments/environment';

// Read when the bundle loads, before Supabase reads the Google sign-in result from the URL and
// tidies it away: a code or token there means the visitor is coming back from Google.
const RETURNING_FROM_SIGN_IN =
  typeof window !== 'undefined' && /[?#&](code|access_token)=/.test(window.location.href);

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly superbaseClient = inject(SUPERBASE_CLIENT);

  /** True from the Google button until the page leaves, and on return until the session is read. */
  readonly signingIn = signal(false);
  readonly returningFromSignIn = RETURNING_FROM_SIGN_IN;

  async signInWithGoogle() {
    if (!this.superbaseClient) return;
    this.signingIn.set(true);
    // On success the browser leaves for Google, so signingIn stays on until then.
    const { error } = await this.superbaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        scopes:
          'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/gmail.readonly',
        queryParams: {
          access_type: 'offline',
        },
        redirectTo: environment.authRedirectUrl,
      },
    });
    if (error) {
      this.signingIn.set(false);
      throw error;
    }
  }

  async fetchUser() {
    return this.superbaseClient?.auth.getUser();
  }

  async fetchSession() {
    return this.superbaseClient?.auth.getSession();
  }

  async signOut() {
    await this.superbaseClient?.auth.signOut();
  }

  async upsert() {
    if (!this.superbaseClient) return;
    const result = await this.fetchSession();
    const session = result?.data?.session;
    if (!session) return;

    if (session.provider_refresh_token) {
      // First-time auth or re-authorization: store the new refresh token
      await this.superbaseClient.from('user_integrations').upsert({
        user_id: session.user.id,
        google_refresh_token: session.provider_refresh_token,
      });
    } else {
      // Subsequent logins: ensure the row exists without overwriting the stored token
      await this.superbaseClient
        .from('user_integrations')
        .upsert({ user_id: session.user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
    }
  }
}
