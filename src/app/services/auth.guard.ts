import { Injector, effect, inject, untracked } from '@angular/core';
import { CanActivateChildFn, RedirectCommand, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';

export const authGuard: CanActivateChildFn = (route, state) => {
  if (route.firstChild) return true;
  const auth = inject(AuthService);
  const router = inject(Router);
  const injector = inject(Injector);
  const navigationState = router.getCurrentNavigation()?.extras.state;
  auth.refresh();
  return new Observable<boolean | RedirectCommand>((subscriber) => {
    const watcher = effect(
      () => {
        if (auth.isLoading()) return;
        const active = auth.currentUser()?.isActive;
        untracked(() => {
          subscriber.next(
            active
              ? true
              : new RedirectCommand(
                  router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
                  navigationState ? { state: navigationState } : undefined,
                ),
          );
          subscriber.complete();
        });
      },
      { injector },
    );
    return () => watcher.destroy();
  });
};
