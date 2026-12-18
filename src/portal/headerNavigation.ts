import { workspaceOrder } from '../domain/accountAccess.ts';
import type { AccountRole } from '../domain/accountAccess.ts';
import type { WorkspaceModule } from '../domain/workspaceModules.ts';

export type StaffView = 'login' | 'sales' | 'inventory' | 'workspace';
type Access = {role: AccountRole; modules: readonly WorkspaceModule[]};

export function headerNavigation(session: Access | null, staffView: StaffView | undefined, publicView: boolean) {
  // Administration has its own shell and uses the launcher instead of module tabs.
  const showWebsite = !publicView && (staffView !== undefined || session?.role === 'admin');
  const tabs = !publicView && session && session.role !== 'admin' && session.role !== 'customer'
    ? workspaceOrder(session).map(id => ({
        id,
        // Temporary Sales header restriction. Module access and routes stay unchanged.
        disabled: staffView === 'sales' && id === 'bank-loans',
      }))
    : [];
  return {showWebsite, tabs};
}
