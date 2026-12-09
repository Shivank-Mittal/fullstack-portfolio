import { Component, inject } from '@angular/core';
import { AuthService } from '../../service/auth-service/auth.service';

/** Covers the page with a spinner while a Google sign-in is under way, leaving or coming back. */
@Component({
  selector: 'app-signin-overlay',
  template: `
    @if (authService.signingIn()) {
      <div class="signin-overlay" role="status" aria-live="polite">
        <span class="signin-spinner" aria-hidden="true"></span>
        <span class="signin-text">Signing you in…</span>
      </div>
    }
  `,
  styles: `
    .signin-overlay {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--space-md, 1rem);
      background: rgba(10, 10, 20, 0.72);
      backdrop-filter: blur(4px);
      color: var(--color-text-primary, #fff);
      font-size: var(--text-body, 1rem);
    }

    .signin-spinner {
      width: 40px;
      height: 40px;
      border: 3px solid rgba(255, 255, 255, 0.2);
      border-top-color: var(--color-primary, #6366f1);
      border-radius: 50%;
      animation: signin-spin 0.8s linear infinite;
    }

    @keyframes signin-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .signin-spinner {
        animation-duration: 2.4s;
      }
    }
  `,
})
export class SigninOverlayComponent {
  protected readonly authService = inject(AuthService);
}
