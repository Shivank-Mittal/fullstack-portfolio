import { supabaseMock } from '../../../testing/supabase-mock';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { SUPERBASE_CLIENT } from '../../../superbase/superbase.provider';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: SUPERBASE_CLIENT, useValue: supabaseMock }],
    });
    service = TestBed.inject(AuthService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

describe('AuthService sign-in progress', () => {
  function setup(signInWithOAuth: () => Promise<unknown>) {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SUPERBASE_CLIENT,
          useValue: { ...supabaseMock, auth: { ...supabaseMock.auth, signInWithOAuth } },
        },
      ],
    });
    return TestBed.inject(AuthService);
  }

  it('stays signing in while the browser heads to Google', async () => {
    const service = setup(() => Promise.resolve({ data: {}, error: null }));
    expect(service.signingIn()).toBe(false);
    await service.signInWithGoogle();
    expect(service.signingIn()).toBe(true);
  });

  it('stops and rethrows when Google sign-in could not start', async () => {
    const service = setup(() => Promise.resolve({ data: null, error: new Error('offline') }));
    await expect(service.signInWithGoogle()).rejects.toThrow('offline');
    expect(service.signingIn()).toBe(false);
  });
});
