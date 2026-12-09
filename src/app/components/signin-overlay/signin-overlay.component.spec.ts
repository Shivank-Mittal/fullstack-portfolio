import { TestBed } from '@angular/core/testing';
import { SigninOverlayComponent } from './signin-overlay.component';
import { AuthService } from '../../service/auth-service/auth.service';
import { SUPERBASE_CLIENT } from '../../../superbase/superbase.provider';
import { supabaseMock } from '../../../testing/supabase-mock';

describe('SigninOverlayComponent', () => {
  it('shows a spinner only while signing in', async () => {
    await TestBed.configureTestingModule({
      imports: [SigninOverlayComponent],
      providers: [{ provide: SUPERBASE_CLIENT, useValue: supabaseMock }],
    }).compileComponents();
    const fixture = TestBed.createComponent(SigninOverlayComponent);
    const auth = TestBed.inject(AuthService);
    const el = fixture.nativeElement as HTMLElement;

    fixture.detectChanges();
    expect(el.querySelector('[role=status]')).toBeNull();

    auth.signingIn.set(true);
    fixture.detectChanges();
    expect(el.querySelector('[role=status]')?.textContent).toContain('Signing you in…');
    expect(el.querySelector('.signin-spinner')).not.toBeNull();

    auth.signingIn.set(false);
    fixture.detectChanges();
    expect(el.querySelector('[role=status]')).toBeNull();
  });
});
