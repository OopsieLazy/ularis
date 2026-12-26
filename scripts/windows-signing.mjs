/**
 * Optional Windows Authenticode signing config for Tauri builds.
 *
 * Nothing here stores a certificate. The release operator either imports a
 * code-signing certificate into the Windows certificate store and sets
 * `WINDOWS_CERTIFICATE_THUMBPRINT`, or supplies a custom signer command in
 * `WINDOWS_SIGN_COMMAND` (for example Azure Artifact Signing / cloud HSM).
 * Without either variable builds remain unsigned, as before.
 */
export function windowsSigningArgs(env = process.env) {
  const thumbprint = (env.WINDOWS_CERTIFICATE_THUMBPRINT ?? '').trim();
  const signCommand = (env.WINDOWS_SIGN_COMMAND ?? '').trim();
  if (!thumbprint && !signCommand) {
    return [];
  }

  const windows = {};
  if (thumbprint) {
    windows.certificateThumbprint = thumbprint;
    windows.digestAlgorithm = (env.WINDOWS_DIGEST_ALGORITHM ?? 'sha256').trim() || 'sha256';
    windows.timestampUrl =
      (env.WINDOWS_TIMESTAMP_URL ?? 'http://timestamp.digicert.com').trim() ||
      'http://timestamp.digicert.com';
    if (env.WINDOWS_CERTIFICATE_TSP === '1') {
      windows.tsp = true;
    }
  }
  if (signCommand) {
    windows.signCommand = signCommand;
  }

  console.log(
    `[signing] Windows Authenticode signing enabled via ${
      signCommand ? 'custom sign command' : 'certificate thumbprint'
    }.`,
  );
  return ['--config', JSON.stringify({ bundle: { windows } })];
}
