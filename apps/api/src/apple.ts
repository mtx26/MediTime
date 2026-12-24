import { importPKCS8, SignJWT } from "jose";

/**
 * Client secret of Sign in with Apple, signed at start-up. Apple accepts six months at
 * most: a server that runs longer without a restart must be restarted.
 */
export async function appleClientSecret({ clientId, teamId, keyId, privateKey }: { clientId: string; teamId: string; keyId: string; privateKey: string }) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(teamId).setSubject(clientId).setAudience("https://appleid.apple.com")
    .setIssuedAt().setExpirationTime("180d")
    .sign(await importPKCS8(privateKey, "ES256"));
}
