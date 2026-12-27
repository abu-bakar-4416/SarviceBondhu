-- ServiceBondhu 0013: persist shop email and preserve logo on profile save.
-- The settings UI already collects an email address; previously it was
-- silently discarded in live mode, and every profile save cleared logo_url.

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_email_chk;

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_email_chk
  CHECK (
    email IS NULL
    OR (
      length(email) <= 254
      AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    )
  );

DROP FUNCTION IF EXISTS public.rpc_update_shop_profile(uuid, text, text, text, text, text, text);

CREATE FUNCTION public.rpc_update_shop_profile(
  p_organization_id     uuid,
  p_name                text,
  p_phone               text,
  p_address             text DEFAULT NULL,
  p_area                text DEFAULT NULL,
  p_logo_url            text DEFAULT NULL,
  p_invoice_footer_note text DEFAULT NULL,
  p_email               text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid        uuid;
  v_member_id  uuid;
  v_shop_phone text;
  v_email      text;
  v_old_org    public.organizations%ROWTYPE;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL OR NOT private.has_org_role(p_organization_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Only an active Shop Owner can update shop profile.' USING ERRCODE = '42501';
  END IF;

  v_member_id := private.get_org_member_id(p_organization_id);
  v_shop_phone := private.normalize_bd_mobile(p_phone);
  v_email := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_email, ''))), '');

  IF v_email IS NOT NULL AND (
    length(v_email) > 254
    OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ) THEN
    RAISE EXCEPTION 'Valid shop email address is required.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_old_org
  FROM public.organizations o
  WHERE o.id = p_organization_id
  FOR UPDATE;

  UPDATE public.organizations
  SET name                = pg_catalog.btrim(p_name),
      phone               = v_shop_phone,
      email               = v_email,
      address             = NULLIF(pg_catalog.btrim(COALESCE(p_address, '')), ''),
      area                = NULLIF(pg_catalog.btrim(COALESCE(p_area, '')), ''),
      -- NULL means "not editing the logo" in the current UI, so preserve it.
      logo_url            = COALESCE(
                              NULLIF(pg_catalog.btrim(COALESCE(p_logo_url, '')), ''),
                              v_old_org.logo_url
                            ),
      invoice_footer_note = NULLIF(pg_catalog.btrim(COALESCE(p_invoice_footer_note, '')), '')
  WHERE id = p_organization_id;

  PERFORM private.write_audit_log(
    p_organization_id,
    v_uid,
    v_member_id,
    'owner',
    'organization',
    p_organization_id::text,
    'shop_profile_updated',
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', v_old_org.name,
      'phone', v_old_org.phone,
      'email', v_old_org.email,
      'address', v_old_org.address,
      'area', v_old_org.area
    )),
    private.sanitize_audit_jsonb(jsonb_build_object(
      'name', pg_catalog.btrim(p_name),
      'phone', v_shop_phone,
      'email', v_email,
      'address', p_address,
      'area', p_area
    )),
    NULL,
    NULL,
    NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_update_shop_profile(uuid, text, text, text, text, text, text, text) TO service_role;
