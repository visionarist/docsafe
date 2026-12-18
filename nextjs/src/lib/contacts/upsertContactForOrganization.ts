import type { ServerAdminClient } from "@/lib/supabase/serverAdminClient";

export type UpsertContactInput = {
  email: string;
  firstname: string | null;
  lastname: string | null;
  phone: string | null;
};

export type UpsertContactResult =
  | { ok: true; contact: unknown }
  | { ok: false; error: string };

export async function upsertContactForOrganization(
  adminClient: ServerAdminClient,
  organizationId: string,
  input: UpsertContactInput
): Promise<UpsertContactResult> {
  const email = input.email;
  const { firstname, lastname, phone } = input;

  const { data: existingContact } = await adminClient
    .from("contacts")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  let contactId: string;

  if (existingContact) {
    contactId = existingContact.id;
    const { data: existingOrgContact } = await adminClient
      .from("organization_contacts")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("contact_id", contactId)
      .maybeSingle();

    if (!existingOrgContact) {
      await adminClient.from("organization_contacts").insert({
        organization_id: organizationId,
        contact_id: contactId,
      });
    }

    const { data: updatedContact, error: updateError } = await (adminClient as any)
      .from("contacts")
      .update({
        firstname: firstname || null,
        lastname: lastname || null,
        phone: phone || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", contactId)
      .select("*")
      .single();

    if (updateError) {
      return { ok: false, error: "Failed to update contact" };
    }

    return { ok: true, contact: updatedContact };
  }

  const { data: newContact, error: contactError } = await (adminClient as any)
    .from("contacts")
    .insert({
      email: email,
      firstname: firstname || null,
      lastname: lastname || null,
      phone: phone || null,
    })
    .select("*")
    .single();

  if (contactError || !newContact) {
    return { ok: false, error: "Failed to create contact" };
  }

  contactId = newContact.id;

  const { error: orgContactError } = await adminClient
    .from("organization_contacts")
    .insert({
      organization_id: organizationId,
      contact_id: contactId,
    });

  if (orgContactError) {
    return { ok: false, error: "Failed to link contact to organization" };
  }

  return { ok: true, contact: newContact };
}
