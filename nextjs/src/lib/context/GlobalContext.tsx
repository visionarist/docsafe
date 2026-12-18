// src/lib/context/GlobalContext.tsx
'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { createSPASassClientAuthenticated as createSPASassClient } from '@/lib/supabase/client';
import { Database } from '@/lib/types';
import { getOrganizationSetting } from '@/lib/utils';

export type UserRole = 'admin' | 'advisor' | 'customer';

export const ROLES = {
    ADMIN: 'admin' as const,
    ADVISOR: 'advisor' as const,
    CUSTOMER: 'customer' as const,
} as const;

export type UserOrganization = {
    id: string;
    name: string;
    role: UserRole;
    logo?: string;
};

type User = {
    email: string;
    id: string;
    registered_at: Date;
    role?: UserRole;
    organization_id?: string;
};

type Organization = Database["public"]["Tables"]["organizations"]["Row"];

interface GlobalContextType {
    loading: boolean;
    user: User | null;
    organization: Organization | null;
    userOrganizations: UserOrganization[];
    switchOrganization: (organizationId: string) => Promise<void>;
    refreshOrganization: () => Promise<void>;
}

export const SELECTED_ORG_KEY = 'selected_organization_id';

const GlobalContext = createContext<GlobalContextType | undefined>(undefined);

export function GlobalProvider({ children }: { children: React.ReactNode }) {
    const [loading, setLoading] = useState(true);
    const [user, setUser] = useState<User | null>(null);
    const [organization, setOrganization] = useState<Organization | null>(null);
    const [userOrganizations, setUserOrganizations] = useState<UserOrganization[]>([]);

    const loadOrganization = async (organizationId: string) => {
        try {
            const supabase = await createSPASassClient();
            const { data } = await supabase.getOrganization(organizationId);
            setOrganization(data || null);
        } catch (error) {
            console.error('Error loading organization:', error);
            setOrganization(null);
        }
    };

    const refreshOrganization = async () => {
        if (user?.organization_id) {
            await loadOrganization(user.organization_id);
        } else {
            setOrganization(null);
        }
    };

    const switchOrganization = useCallback(async (organizationId: string) => {
        const org = userOrganizations.find((o) => o.id === organizationId);
        if (!org) return;
        setUser((prev) => (prev ? { ...prev, organization_id: organizationId, role: org.role } : null));
        await loadOrganization(organizationId);
        if (typeof window !== 'undefined') {
            localStorage.setItem(SELECTED_ORG_KEY, organizationId);
        }
    }, [userOrganizations]);

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true);
                const supabase = await createSPASassClient();
                const client = supabase.getSupabaseClient();

                const { data: { user } } = await client.auth.getUser();
                if (user) {
                    const { data: organizationProfiles, error: orgError } =
                        await supabase.getUserOrganizationMemberships(user.id);

                    const orgs: UserOrganization[] = [];
                    let role: UserRole | undefined;
                    let organization_id: string | undefined;

                    if (!orgError && organizationProfiles && organizationProfiles.length > 0) {
                        const orgList = organizationProfiles as unknown as Array<{
                            role: string;
                            organization_id: string;
                            organizations: { id: string; name: string; settings?: unknown } | null;
                        }>;
                        orgList.forEach((op) => {
                            const orgData = op.organizations;
                            if (orgData) {
                                const logo = getOrganizationSetting(orgData.settings as import("@/lib/types").Json, 'logo');
                                orgs.push({
                                    id: op.organization_id,
                                    name: orgData.name,
                                    role: op.role as UserRole,
                                    logo: logo || undefined,
                                });
                            }
                        });
                        setUserOrganizations(orgs);

                        const savedOrgId = typeof window !== 'undefined' ? localStorage.getItem(SELECTED_ORG_KEY) : null;
                        const preferredOrg = savedOrgId && orgs.some((o) => o.id === savedOrgId)
                            ? orgs.find((o) => o.id === savedOrgId)!
                            : orgs[0];
                        role = preferredOrg.role;
                        organization_id = preferredOrg.id;
                    }

                    setUser({
                        email: user.email!,
                        id: user.id,
                        registered_at: new Date(user.created_at),
                        role: role,
                        organization_id: organization_id,
                    });
                    if (organization_id) {
                        await loadOrganization(organization_id);
                    } else {
                        setOrganization(null);
                    }
                } else {
                    throw new Error('User not found');
                }

            } catch (error) {
                console.error('Error loading data:', error);
            } finally {
                setLoading(false);
            }
        }

        loadData();
    }, []);

    return (
        <GlobalContext.Provider value={{ loading, user, organization, userOrganizations, switchOrganization, refreshOrganization }}>
            {children}
        </GlobalContext.Provider>
    );
}

export const useGlobal = () => {
    const context = useContext(GlobalContext);
    if (context === undefined) {
        throw new Error('useGlobal must be used within a GlobalProvider');
    }
    return context;
};