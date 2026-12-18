import { SupabaseClient } from "@supabase/supabase-js";
import { Database } from "@/lib/types";
import crypto from "crypto";
import { getOrganizationSetting } from "@/lib/utils";

// Hosted Supabase serves resumable uploads from a dedicated storage hostname;
// self-hosted and local stacks serve them from the API URL itself.
function resumableUploadEndpoint(supabaseUrl: string) {
  const url = new URL(supabaseUrl);
  const hosted = url.hostname.match(/^([a-z0-9]+)\.supabase\.co$/);
  const origin = hosted ? `https://${hosted[1]}.storage.supabase.co` : url.origin;
  return `${origin}/storage/v1/upload/resumable`;
}

export enum ClientType {
  SERVER = "server",
  SPA = "spa",
}

export class SassClient {
  private client: SupabaseClient<Database, "public", "public">;
  private clientType: ClientType;

  constructor(
    client: SupabaseClient<Database, "public", "public">,
    clientType: ClientType
  ) {
    this.client = client;
    this.clientType = clientType;
  }

  private sanitizeFilename(filename: string) {
    return filename
      .trim()
      .replace(/[^0-9a-zA-Z!\-_. *'()]/g, "_")
      .replace(/\s+/g, "_");
  }

  async loginEmail(email: string, password: string) {
    return this.client.auth.signInWithPassword({
      email: email,
      password: password,
    });
  }

  async signInWithMagicLink(email: string, emailRedirectTo: string) {
    return this.client.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo,
      },
    });
  }

  async registerEmail(email: string, password: string) {
    return this.client.auth.signUp({
      email: email,
      password: password,
    });
  }

  async exchangeCodeForSession(code: string) {
    return this.client.auth.exchangeCodeForSession(code);
  }

  async resendVerificationEmail(email: string) {
    return this.client.auth.resend({
      email: email,
      type: "signup",
    });
  }

  async logout() {
    const { error } = await this.client.auth.signOut({
      scope: "local",
    });
    if (error) throw error;
    if (this.clientType === ClientType.SPA) {
      window.location.href = "/auth/login";
    }
  }

  async uploadFile(myId: string, filename: string, file: File) {
    filename = filename.replace(/[^0-9a-zA-Z!\-_.*'()]/g, "_");
    filename = myId + "/" + filename;
    return this.client.storage.from("files").upload(filename, file);
  }

  async getFiles(myId: string) {
    return this.client.storage.from("files").list(myId);
  }

  async deleteFile(myId: string, filename: string) {
    filename = myId + "/" + filename;
    return this.client.storage.from("files").remove([filename]);
  }

  async shareFile(
    myId: string,
    filename: string,
    timeInSec: number,
    forDownload: boolean = false
  ) {
    filename = myId + "/" + filename;
    return this.client.storage
      .from("files")
      .createSignedUrl(filename, timeInSec, {
        download: forDownload,
      });
  }

  async getMyTodoList(
    page: number = 1,
    pageSize: number = 100,
    order: string = "created_at",
    done: boolean | null = false
  ) {
    let query = this.client
      .from("todo_list")
      .select("*")
      .range(page * pageSize - pageSize, page * pageSize - 1)
      .order(order);
    if (done !== null) {
      query = query.eq("done", done);
    }
    return query;
  }

  async createTask(row: Database["public"]["Tables"]["todo_list"]["Insert"]) {
    return this.client.from("todo_list").insert(row);
  }

  async removeTask(id: number) {
    return this.client.from("todo_list").delete().eq("id", id);
  }

  async updateAsDone(id: number) {
    return this.client.from("todo_list").update({ done: true }).eq("id", id);
  }

  async getApplications(
    organizationId: string,
    page: number = 1,
    pageSize: number = 100
  ) {
    return this.client
      .from("applications")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .range(page * pageSize - pageSize, page * pageSize - 1);
  }

  async createApplication(
    row: Database["public"]["Tables"]["applications"]["Insert"]
  ) {
    return this.client.from("applications").insert(row).select("id").maybeSingle();
  }

  async getApplication(applicationId: string) {
    return this.client
      .from("applications")
      .select("*")
      .eq("id", applicationId)
      .maybeSingle();
  }

  async getApplicationWithOwner(applicationId: string) {
    const { data: app, error: appError } = await this.client
      .from("applications")
      .select("owner_id")
      .eq("id", applicationId)
      .maybeSingle();
    if (appError || !app?.owner_id) return { data: null, error: appError };
    const { data: owner, error: ownerError } = await this.client
      .from("profiles")
      .select("email, fistname, lastname")
      .eq("id", app.owner_id)
      .maybeSingle();
    if (ownerError) return { data: null, error: ownerError };
    return { data: { owner }, error: null };
  }

  async updateApplication(
    applicationId: string,
    updates: Database["public"]["Tables"]["applications"]["Update"]
  ) {
    return this.client
      .from("applications")
      .update(updates)
      .eq("id", applicationId)
      .select("*")
      .maybeSingle();
  }

  async deleteApplication(applicationId: string) {
    return this.client.from("applications").delete().eq("id", applicationId);
  }

  async getApplicationFiles(applicationId: string, folderId?: string | null) {
    let query = this.client
      .from("files")
      .select("*")
      .eq("application_id", applicationId);

    if (folderId !== undefined) {
      if (folderId === null) {
        query = query.is("folder_id", null);
      } else {
        query = query.eq("folder_id", folderId);
      }
    }

    return query.order("created_at", { ascending: false });
  }

  async getApplicationFolders(applicationId: string) {
    return this.client
      .from("folders")
      .select("*")
      .eq("application_id", applicationId)
      .order("created_at", { ascending: true });
  }

  async createFolder(
    applicationId: string,
    name: string,
    userId: string,
    parentId?: string | null,
    roomId?: string | null
  ) {
    return this.client
      .from("folders")
      .insert({
        application_id: applicationId,
        name: name,
        parent_id: parentId || null,
        room_id: roomId || null,
        created_by: userId,
      })
      .select("*")
      .maybeSingle();
  }

  async deleteFolder(folderId: string) {
    return this.client.from("folders").delete().eq("id", folderId);
  }

  async uploadApplicationFile(
    applicationId: string,
    userId: string,
    file: File,
    folderId?: string | null,
    roomId?: string | null,
    onProgress?: (percent: number) => void
  ) {
    const baseName = this.sanitizeFilename(file.name);
    const storagePath = `${userId}/${applicationId}/${Date.now()}-${baseName}`;

    let payload: File | Blob = file;
    let metadataOverride: { size?: number; type?: string; original_name?: string; encrypted?: boolean } | null = null;

    if (typeof window !== "undefined") {
      try {
        const { getEncryptionKey, importKey, encryptFile } = await import("@/lib/encryption");
        const key = await getEncryptionKey(applicationId);
        if (key) {
          const cryptoKey = await importKey(key);
          payload = await encryptFile(file, cryptoKey);
          metadataOverride = { size: file.size, type: file.type || undefined, original_name: file.name, encrypted: true };
        }
      } catch {
        metadataOverride = null;
      }
    }

    if (onProgress && typeof window !== "undefined") {
      const { Upload } = await import("tus-js-client");
      const { data: { session } } = await this.client.auth.getSession();
      if (!session?.access_token) {
        return { data: null, error: { message: "Not authenticated" } };
      }
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        return { data: null, error: { message: "Missing Supabase URL" } };
      }
      const tusEndpoint = resumableUploadEndpoint(supabaseUrl);

      try {
        await new Promise<void>((resolve, reject) => {
          const upload = new Upload(payload, {
            endpoint: tusEndpoint,
            retryDelays: [0, 3000, 5000, 10000, 20000],
            headers: {
              authorization: `Bearer ${session.access_token}`,
            },
            uploadDataDuringCreation: true,
            removeFingerprintOnSuccess: true,
            chunkSize: 6 * 1024 * 1024,
            metadata: {
              bucketName: "files",
              objectName: storagePath,
              contentType: metadataOverride ? "application/octet-stream" : (file.type || "application/octet-stream"),
            },
            onError: (err: Error) => reject(err),
            onProgress: (bytesUploaded: number, bytesTotal: number) => {
              if (bytesTotal > 0) {
                onProgress((bytesUploaded / bytesTotal) * 100);
              }
            },
            onSuccess: () => resolve(),
          });
          void upload.findPreviousUploads()
            .then((previousUploads) => {
              if (previousUploads.length) {
                upload.resumeFromPreviousUpload(previousUploads[0]);
              }
              upload.start();
            })
            .catch(() => upload.start());
        });
      } catch (err) {
        return { data: null, error: { message: err instanceof Error ? err.message : "Upload failed" } };
      }
    } else {
      const uploadResult = await this.client.storage
        .from("files")
        .upload(storagePath, payload, { upsert: false });

      if (uploadResult.error) {
        return { data: null, error: uploadResult.error };
      }
    }

    const fileMeta = metadataOverride ?? {
      size: file.size,
      type: file.type,
      original_name: file.name,
    };
    const { data, error } = await this.client
      .from("files")
      .insert({
        application_id: applicationId,
        file_name: file.name,
        file_path: storagePath,
        uploaded_by: userId,
        folder_id: folderId || null,
        room_id: roomId || null,
        metadata: fileMeta,
      })
      .select("*")
      .maybeSingle();

    if (error) {
      await this.client.storage.from("files").remove([storagePath]);
    }

    return { data, error };
  }

  async deleteApplicationFileRecord(fileId: string) {
    return this.client.from("files").delete().eq("id", fileId);
  }

  async deleteApplicationFileFromStorage(path: string) {
    return this.client.storage.from("files").remove([path]);
  }

  async createSignedUrlForApplicationFile(
    path: string,
    expiresIn: number = 60,
    download = false
  ) {
    return this.client.storage.from("files").createSignedUrl(path, expiresIn, {
      download,
    });
  }

  async getOrganizationFiles(organizationId: string) {
    return this.client
      .from("organization_files")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false });
  }

  async getOrganizationStorageUsedBytes(organizationId: string) {
    return this.client.rpc("organization_storage_used_bytes", {
      p_organization_id: organizationId,
    });
  }

  async uploadOrganizationFile(
    organizationId: string,
    userId: string,
    file: File,
    onProgress?: (percent: number) => void
  ) {
    const baseName = this.sanitizeFilename(file.name);
    const storagePath = `${userId}/org/${organizationId}/${Date.now()}-${baseName}`;

    if (onProgress && typeof window !== "undefined") {
      const { Upload } = await import("tus-js-client");
      const { data: { session } } = await this.client.auth.getSession();
      if (!session?.access_token) {
        return { data: null, error: { message: "Not authenticated" } };
      }
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        return { data: null, error: { message: "Missing Supabase URL" } };
      }
      const tusEndpoint = resumableUploadEndpoint(supabaseUrl);

      try {
        await new Promise<void>((resolve, reject) => {
          const upload = new Upload(file, {
            endpoint: tusEndpoint,
            retryDelays: [0, 3000, 5000, 10000, 20000],
            headers: {
              authorization: `Bearer ${session.access_token}`,
            },
            uploadDataDuringCreation: true,
            removeFingerprintOnSuccess: true,
            chunkSize: 6 * 1024 * 1024,
            metadata: {
              bucketName: "files",
              objectName: storagePath,
              contentType: file.type || "application/octet-stream",
            },
            onError: (err: Error) => reject(err),
            onProgress: (bytesUploaded: number, bytesTotal: number) => {
              if (bytesTotal > 0) {
                onProgress((bytesUploaded / bytesTotal) * 100);
              }
            },
            onSuccess: () => resolve(),
          });
          void upload.findPreviousUploads()
            .then((previousUploads) => {
              if (previousUploads.length) {
                upload.resumeFromPreviousUpload(previousUploads[0]);
              }
              upload.start();
            })
            .catch(() => upload.start());
        });
      } catch (err) {
        return { data: null, error: { message: err instanceof Error ? err.message : "Upload failed" } };
      }
    } else {
      const uploadResult = await this.client.storage
        .from("files")
        .upload(storagePath, file, { upsert: false });

      if (uploadResult.error) {
        return { data: null, error: uploadResult.error };
      }
    }

    const { data, error } = await this.client
      .from("organization_files")
      .insert({
        organization_id: organizationId,
        file_name: file.name,
        file_path: storagePath,
        uploaded_by: userId,
        metadata: {
          size: file.size,
          type: file.type,
          original_name: file.name,
        },
      })
      .select("*")
      .maybeSingle();

    if (error) {
      await this.client.storage.from("files").remove([storagePath]);
    }

    return { data, error };
  }

  async deleteOrganizationFileRecord(fileId: string) {
    return this.client.from("organization_files").delete().eq("id", fileId);
  }

  async getOrganization(organizationId: string) {
    return await this.client
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .maybeSingle();
  }

  async organizationRequiresMFAForUser(userId: string) {
    const { data: organizationProfiles } = await this.client
      .from("organization_profiles")
      .select("organization_id, role")
      .eq("profile_id", userId)
      .order("created_at", { ascending: true })
      .limit(1);

    if (!organizationProfiles || organizationProfiles.length === 0) {
      return false;
    }

    const orgProfile = organizationProfiles[0] as { organization_id: string; role: string };
    const organizationId = orgProfile.organization_id;
    const role = (orgProfile.role || "").toLowerCase();

    const { data: organization } = await this.getOrganization(organizationId);
    const mfaScope = getOrganizationSetting(organization?.settings, "mfaScope") as string | undefined;
    const legacyRequire = getOrganizationSetting(organization?.settings, "requireMFA");

    if (legacyRequire !== "true" && !mfaScope) return false;
    if (mfaScope === "none") return false;
    if (mfaScope === "both" || legacyRequire === "true") return true;
    if (mfaScope === "collaborators") return role === "admin" || role === "advisor";
    if (mfaScope === "clients") return role === "customer";
    return false;
  }

  async updateOrganization(
    organizationId: string,
    updates: Database["public"]["Tables"]["organizations"]["Update"]
  ) {
    return await this.client
      .from("organizations")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", organizationId)
      .select("*")
      .maybeSingle();
  }

  async getOrganizationUsers(organizationId: string) {
    const { data: orgProfiles, error: orgError } = await this.client
      .from("organization_profiles")
      .select("id, role, status, created_at, profile_id")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false });

    if (orgError || !orgProfiles) {
      return {
        data: null,
        error: orgError || { message: "Failed to fetch organization users" },
      };
    }

    const profileIds = orgProfiles.map((op) => op.profile_id);
    const { data: profiles, error: profilesError } = await this.client
      .from("profiles")
      .select("id, email, fistname, lastname")
      .in("id", profileIds);

    if (profilesError || !profiles) {
      return {
        data: null,
        error: profilesError || { message: "Failed to fetch user profiles" },
      };
    }

    const combinedData = orgProfiles.map((orgProfileItem) => {
      const profile = profiles.find((p) => p.id === orgProfileItem.profile_id);
      return {
        id: orgProfileItem.id,
        role: orgProfileItem.role,
        status: orgProfileItem.status,
        created_at: orgProfileItem.created_at,
        profile: profile || {
          id: orgProfileItem.profile_id,
          email: "Unknown",
          fistname: null,
          lastname: null,
        },
      };
    });

    return { data: combinedData, error: null };
  }

  async getOrganizationAdvisors(organizationId: string) {
    const { data: orgProfiles, error: orgError } = await this.client
      .from("organization_profiles")
      .select("id, role, created_at, profile_id")
      .eq("organization_id", organizationId)
      .eq("role", "advisor")
      .order("created_at", { ascending: false });

    if (orgError || !orgProfiles) {
      return {
        data: null,
        error: orgError || { message: "Failed to fetch organization advisors" },
      };
    }

    const profileIds = orgProfiles.map((op) => op.profile_id);
    if (profileIds.length === 0) {
      return { data: [], error: null };
    }

    const { data: profiles, error: profilesError } = await this.client
      .from("profiles")
      .select("id, email, fistname, lastname")
      .in("id", profileIds);

    if (profilesError || !profiles) {
      return {
        data: null,
        error: profilesError || { message: "Failed to fetch advisor profiles" },
      };
    }

    return { data: profiles, error: null };
  }

  async updateUserRole(
    organizationProfileId: string,
    newRole: "admin" | "advisor" | "customer"
  ) {
    return await this.client
      .from("organization_profiles")
      .update({ role: newRole })
      .eq("id", organizationProfileId);
  }

  async removeOrganizationUser(organizationProfileId: string) {
    return await this.client
      .from("organization_profiles")
      .delete()
      .eq("id", organizationProfileId);
  }

  async addOrganizationMember(
    organizationId: string,
    email: string,
    role: "admin" | "advisor" | "customer" = "customer"
  ) {
    const { data: profile } = await this.client
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (!profile) {
      return {
        data: null,
        error: {
          message: `User with email ${email} does not exist.`,
          code: "NOT_FOUND",
        },
      };
    }

    const { data: existingMember } = await this.client
      .from("organization_profiles")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (existingMember) {
      return {
        data: null,
        error: {
          message: `User with email ${email} is already a member of this organization.`,
          code: "ALREADY_EXISTS",
        },
      };
    }

    const { data, error } = await this.client
      .from("organization_profiles")
      .insert({
        organization_id: organizationId,
        profile_id: profile.id,
        role: role,
      })
      .select("*")
      .maybeSingle();

    return { data, error };
  }

  async inviteOrganizationMember(
    organizationId: string,
    email: string,
    role: "admin" | "advisor" | "customer" = "customer",
    expiresInDays: number = 7
  ) {
    const { data: existingInvitation } = await this.client
      .from("organization_invitations")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email)
      .is("accepted_at", null)
      .maybeSingle();

    if (existingInvitation) {
      return {
        data: null,
        error: {
          message: `An invitation has already been sent to ${email}.`,
          code: "ALREADY_EXISTS",
        },
      };
    }

    const {
      data: { user },
    } = await this.client.auth.getUser();

    if (!user) {
      return {
        data: null,
        error: {
          message: "User not authenticated.",
          code: "UNAUTHORIZED",
        },
      };
    }

    const token = crypto.randomBytes(32).toString("base64url");

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiresInDays);

    const { data, error } = await this.client
      .from("organization_invitations")
      .insert({
        organization_id: organizationId,
        email: email,
        role: role,
        invited_by: user.id,
        token: token,
        expires_at: expiresAt.toISOString(),
      })
      .select("*")
      .maybeSingle();

    return { data, error };
  }

  async getOrganizationInvitations(
    organizationId: string,
    role?: "admin" | "advisor" | "customer"
  ) {
    let query = this.client
      .from("organization_invitations")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false });

    if (role) {
      query = query.eq("role", role);
    }

    return await query;
  }

  async updateProfile(
    profileId: string,
    updates: Database["public"]["Tables"]["profiles"]["Update"]
  ) {
    return await this.client
      .from("profiles")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", profileId)
      .select("*")
      .maybeSingle();
  }

  async getProfile(profileId: string) {
    return await this.client
      .from("profiles")
      .select("*")
      .eq("id", profileId)
      .maybeSingle();
  }

  async getOrganizationContacts(organizationId: string) {
    const { data: orgContacts, error: orgContactsError } = await this.client
      .from("organization_contacts")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false });

    if (orgContactsError || !orgContacts) {
      return { data: null, error: orgContactsError };
    }

    const contactIds = orgContacts.map((oc) => oc.contact_id);
    
    if (contactIds.length === 0) {
      return { data: orgContacts.map(oc => ({ ...oc, contact: null })), error: null };
    }

    const { data: contacts, error: contactsError } = await this.client
      .from("contacts")
      .select("*")
      .in("id", contactIds);

    if (contactsError) {
      return { data: null, error: contactsError };
    }

    const contactsById = new Map(
      (contacts || []).map((c) => [c.id, c])
    );

    const result = orgContacts.map((oc) => ({
      ...oc,
      contact: contactsById.get(oc.contact_id) || null,
    }));

    return { data: result, error: null };
  }

  async getApplicationTypes(organizationId: string) {
    return this.client
      .from("application_types")
      .select("*")
      .eq("organization_id", organizationId)
      .order("category", { ascending: true })
      .order("name", { ascending: true });
  }

  async createApplicationType(
    type: Database["public"]["Tables"]["application_types"]["Insert"]
  ) {
    return this.client
      .from("application_types")
      .insert(type)
      .select("*")
      .maybeSingle();
  }

  async updateApplicationType(
    id: string,
    updates: Database["public"]["Tables"]["application_types"]["Update"]
  ) {
    return this.client
      .from("application_types")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .maybeSingle();
  }

  async deleteApplicationType(id: string) {
    return this.client.from("application_types").delete().eq("id", id);
  }

  async createContact(
    contact: Database["public"]["Tables"]["contacts"]["Insert"],
    organizationId: string
  ) {
    const { data: contactData, error: contactError } = await this.client
      .from("contacts")
      .insert(contact)
      .select("*")
      .single();

    if (contactError || !contactData) {
      return { data: null, error: contactError };
    }

    const { data: orgContactData, error: orgContactError } = await this.client
      .from("organization_contacts")
      .insert({
        organization_id: organizationId,
        contact_id: contactData.id,
      })
      .select("*")
      .single();

    if (orgContactError) {
      return { data: null, error: orgContactError };
    }

    return { data: { contact: contactData, organizationContact: orgContactData }, error: null };
  }

  async updateContact(
    contactId: string,
    updates: Database["public"]["Tables"]["contacts"]["Update"]
  ) {
    return await this.client
      .from("contacts")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", contactId)
      .select("*")
      .maybeSingle();
  }

  async deleteContact(contactId: string, organizationId: string) {
    const { error: orgContactError } = await this.client
      .from("organization_contacts")
      .delete()
      .eq("contact_id", contactId)
      .eq("organization_id", organizationId);

    if (orgContactError) {
      return { data: null, error: orgContactError };
    }

    const { data: otherOrgs } = await this.client
      .from("organization_contacts")
      .select("id")
      .eq("contact_id", contactId)
      .limit(1);

    if (!otherOrgs || otherOrgs.length === 0) {
      const { error: contactError } = await this.client
        .from("contacts")
        .delete()
        .eq("id", contactId);

      if (contactError) {
        return { data: null, error: contactError };
      }
    }

    return { data: { success: true }, error: null };
  }

  async getApplicationParticipants(applicationId: string) {
    const { data: invitations, error: invitationsError } = await this.client
      .from("application_invitations")
      .select("*")
      .eq("application_id", applicationId)
      .order("created_at", { ascending: false });

    if (invitationsError || !invitations) {
      return { data: null, error: invitationsError };
    }

    const profileIds = invitations
      .map((inv) => inv.profile_id)
      .filter((id): id is string => Boolean(id));
    const contactIds = invitations
      .map((inv) => inv.contact_id)
      .filter((id): id is string => Boolean(id));

    const [profilesResult, contactsResult] = await Promise.all([
      profileIds.length > 0
        ? this.client
            .from("profiles")
            .select("id, email, fistname, lastname")
            .in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      contactIds.length > 0
        ? this.client
            .from("contacts")
            .select("id, email, firstname, lastname, phone")
            .in("id", contactIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profilesResult.error || contactsResult.error) {
      return {
        data: null,
        error: profilesResult.error || contactsResult.error,
      };
    }

    const profilesById = new Map(
      (profilesResult.data || []).map((p) => [p.id, p])
    );
    const contactsById = new Map(
      (contactsResult.data || []).map((c) => [c.id, c])
    );

    const result = invitations.map((inv) => ({
      ...inv,
      profile: inv.profile_id ? profilesById.get(inv.profile_id) || null : null,
      contact: inv.contact_id ? contactsById.get(inv.contact_id) || null : null,
    }));

    return { data: result, error: null };
  }

  async getApplicationRooms(applicationId: string) {
    return this.client
      .from("rooms")
      .select("*")
      .eq("application_id", applicationId)
      .order("created_at", { ascending: true });
  }

  async getRequiredDocumentSlotsByApplicationType(applicationTypeId: string) {
    return this.client
      .from("required_document_slots")
      .select("*")
      .eq("application_type_id", applicationTypeId)
      .order("created_at", { ascending: true });
  }

  async getRequiredDocumentSlots(applicationId: string) {
    const { data: application } = await this.getApplication(applicationId);
    if (!application || !application.application_type_id) {
      return { data: [], error: null };
    }
    return this.getRequiredDocumentSlotsByApplicationType(application.application_type_id);
  }

  async createRequiredDocumentSlot(
    slot: Database["public"]["Tables"]["required_document_slots"]["Insert"]
  ) {
    return this.client
      .from("required_document_slots")
      .insert(slot)
      .select("*")
      .maybeSingle();
  }

  async updateRequiredDocumentSlot(
    slotId: string,
    updates: Database["public"]["Tables"]["required_document_slots"]["Update"]
  ) {
    return this.client
      .from("required_document_slots")
      .update(updates)
      .eq("id", slotId)
      .select("*")
      .maybeSingle();
  }

  async deleteRequiredDocumentSlot(slotId: string) {
    return this.client.from("required_document_slots").delete().eq("id", slotId);
  }

  async getRequiredDocuments(applicationId: string) {
    const { data: application } = await this.getApplication(applicationId);
    if (!application || !application.application_type_id) {
      return { data: [], error: null };
    }

    const { data: slots } = await this.getRequiredDocumentSlotsByApplicationType(application.application_type_id);
    if (!slots || slots.length === 0) {
      return { data: [], error: null };
    }

    return this.client
      .from("required_documents")
      .select("*")
      .eq("application_id", applicationId)
      .in("slot_id", slots.map((s) => s.id))
      .order("created_at", { ascending: true });
  }

  async createRequiredDocument(
    document: Database["public"]["Tables"]["required_documents"]["Insert"]
  ) {
    return this.client
      .from("required_documents")
      .insert(document)
      .select("*")
      .maybeSingle();
  }

  async updateRequiredDocument(
    documentId: string,
    updates: Database["public"]["Tables"]["required_documents"]["Update"]
  ) {
    return this.client
      .from("required_documents")
      .update(updates)
      .eq("id", documentId)
      .select("*")
      .maybeSingle();
  }

  getSupabaseClient() {
    return this.client;
  }

  async getUserOrganizationMemberships(profileId: string) {
    return this.client
      .from("organization_profiles")
      .select("role, organization_id, organizations(id, name, settings)")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: true });
  }

  async getOrganizationProfileStatus(organizationId: string, profileId: string) {
    return this.client
      .from("organization_profiles")
      .select("status")
      .eq("organization_id", organizationId)
      .eq("profile_id", profileId)
      .maybeSingle();
  }

  async getLatestActivityLog(applicationId: string) {
    return this.client
      .from("activity_logs")
      .select("action, created_at, metadata")
      .eq("application_id", applicationId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
  }

  async getActivityLogs(applicationId: string, limit = 50) {
    return this.client
      .from("activity_logs")
      .select("id, actor_id, actor_role, participant_type, action, metadata, created_at")
      .eq("application_id", applicationId)
      .order("created_at", { ascending: false })
      .limit(limit);
  }

}
