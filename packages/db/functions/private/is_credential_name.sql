-- True when a name says it holds a lawyer's own credential (parity ID-058): a password, a PIN, a one-time code or its
-- seed, a certificate or a private key. The same rule as isCredentialName of @onejur/connectors: camelCase is split
-- first, so pinCode reads as pin_code, and a word that merely contains one of these (shipping, certidao) is not one.
create or replace function private.is_credential_name(p_name text) returns boolean
language sql immutable
as $$
  select lower(regexp_replace(coalesce(p_name, ''), '([a-z0-9])([A-Z])', '\1_\2', 'g'))
    ~ '(^|[^a-z0-9])(senha|password|passwd|passphrase|pin|otp|totp|mfa|2fa|seed|semente|certificado|certificate|cert|pfx|p12|pkcs12|private_?key|chave_?privada)([^a-z0-9]|$)'
$$;
