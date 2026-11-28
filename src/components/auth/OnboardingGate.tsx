import { router, usePathname, useSegments } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/context/AuthContext';
import { rememberAuthReturnTo } from '@/lib/auth/return-to';

export function OnboardingGate() {
  const auth = useAuth();
  const segments = useSegments() as string[];
  const pathname = usePathname();

  useEffect(() => {
    if (auth.status !== 'authenticated' || !auth.needsOnboarding) return;
    const onOnboarding = segments[0] === 'auth' && segments[1] === 'onboarding';
    if (onOnboarding) return;

    // If auth has already reached the intended screen, keep that destination
    // for the end of onboarding. Auth screens themselves preserve the original
    // returnTo from their route params.
    if (segments[0] !== 'auth') rememberAuthReturnTo(pathname);
    router.replace('/auth/onboarding');
  }, [auth.status, auth.needsOnboarding, pathname, segments]);

  return null;
}
